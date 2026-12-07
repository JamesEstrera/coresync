
<?php
// =========================================================
// CORESYNC - COMPONENT MANAGEMENT API
// File: backend/components.php
//
// Features:
// - Retrieve all components
// - Add components (Admin only)
// - Update components (Admin only)
// - Delete components (Admin only)
// - Validate all incoming data
// - Protect admin operations with CSRF
// - Prevent deletion of components used in saved builds
// =========================================================

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/utils/helpers.php';

set_json_headers();

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

// =========================================================
// HELPER: VALIDATE AND PREPARE COMPONENT INPUT
// =========================================================

$validateComponentInput = static function (array $data) {

    // Ensure text fields contain valid scalar values.
    $fields = [
        'category',
        'model_name',
        'specs',
        'socket_type',
        'ram_type',
        'description',
        'price'
    ];

    foreach ($fields as $field) {
        if (
            isset($data[$field]) &&
            !is_string($data[$field]) &&
            !is_numeric($data[$field])
        ) {
            send_json(400, [
                "status" => "error",
                "message" => "Invalid value for {$field}."
            ]);
        }
    }

    $category = sanitize_input((string) ($data['category'] ?? ''));
    $modelName = sanitize_input((string) ($data['model_name'] ?? ''));
    $specs = sanitize_input((string) ($data['specs'] ?? ''));
    $socketType = sanitize_input((string) ($data['socket_type'] ?? ''));
    $ramType = sanitize_input((string) ($data['ram_type'] ?? ''));
    $description = sanitize_input((string) ($data['description'] ?? ''));

    // Required fields.
    if ($category === '' || $modelName === '') {
        send_json(400, [
            "status" => "error",
            "message" => "Category and Model Name are required."
        ]);
    }

    // Length validation.
    if (
        strlen($category) > 100 ||
        strlen($modelName) > 150
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Category or Model Name is too long."
        ]);
    }

    // Validate wattage.
    $wattageValue = $data['wattage'] ?? 0;

    if (
        !is_int($wattageValue) &&
        !is_string($wattageValue)
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Wattage must be a valid integer."
        ]);
    }

    $wattage = filter_var(
        $wattageValue,
        FILTER_VALIDATE_INT
    );

    if ($wattage === false || $wattage < 0) {
        send_json(400, [
            "status" => "error",
            "message" => "Wattage must be a non-negative integer."
        ]);
    }

    // Validate numeric base price.
    // CoreSync stores one base price, not a price range.
    $price = trim((string) ($data['price'] ?? ''));

    if (
        $price === '' ||
        !preg_match('/^\d+(\.\d{1,2})?$/', $price) ||
        (float) $price <= 0 ||
        !is_finite((float) $price)
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Enter a valid positive base price with up to 2 decimal places."
        ]);
    }

    return [
        'category' => $category,
        'model_name' => $modelName,
        'specs' => $specs,
        'socket_type' => $socketType,
        'ram_type' => $ramType,
        'wattage' => $wattage,
        'price' => number_format((float) $price, 2, '.', ''),
        'description' => $description
    ];
};

// =========================================================
// HELPER: READ AND VALIDATE JSON REQUEST
// =========================================================

$readJsonBody = static function () {

    $rawInput = file_get_contents('php://input');

    if ($rawInput === false || trim($rawInput) === '') {
        send_json(400, [
            "status" => "error",
            "message" => "Request body is empty."
        ]);
    }

    $data = json_decode($rawInput, true);

    if (
        json_last_error() !== JSON_ERROR_NONE ||
        !is_array($data)
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Invalid JSON request data."
        ]);
    }

    return $data;
};

// =========================================================
// HELPER: VERIFY ADMIN AND CSRF
// =========================================================

$authorizeAdminAction = static function () {

    check_admin();

    $csrfToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

    if (
        !is_string($csrfToken) ||
        $csrfToken === '' ||
        !verify_csrf_token($csrfToken)
    ) {
        send_json(403, [
            "status" => "error",
            "message" => "Invalid or missing security token. Please refresh and try again."
        ]);
    }
};

// =========================================================
// 1. READ COMPONENTS (GET)
// GET components.php
// =========================================================

if ($method === 'GET' && $action === '') {

    try {

        $stmt = $pdo->query("
            SELECT *
            FROM components
            ORDER BY category ASC, model_name ASC
        ");

        $components = $stmt->fetchAll();

        send_json(200, [
            "status" => "success",
            "data" => $components
        ]);

    } catch (PDOException $e) {

        error_log("Fetch Components Error: " . $e->getMessage());

        send_json(500, [
            "status" => "error",
            "message" => "Failed to fetch components."
        ]);
    }
}

// =========================================================
// 2. CREATE COMPONENT (POST)
// POST components.php?action=create
// Admin only
// =========================================================

if ($method === 'POST' && $action === 'create') {

    $authorizeAdminAction();

    $data = $readJsonBody();

    $component = $validateComponentInput($data);

    try {

        $stmt = $pdo->prepare("
            INSERT INTO components (
                category,
                model_name,
                specs,
                socket_type,
                ram_type,
                wattage,
                price,
                description
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");

        $stmt->execute([
            $component['category'],
            $component['model_name'],
            $component['specs'],
            $component['socket_type'],
            $component['ram_type'],
            $component['wattage'],
            $component['price'],
            $component['description']
        ]);

        $componentId = (int) $pdo->lastInsertId();

        send_json(201, [
            "status" => "success",
            "message" => "Component added successfully.",
            "component_id" => $componentId
        ]);

    } catch (PDOException $e) {

        error_log("Create Component Error: " . $e->getMessage());

        send_json(500, [
            "status" => "error",
            "message" => "Failed to add component."
        ]);
    }
}

// =========================================================
// 3. UPDATE COMPONENT (PUT)
// PUT components.php?action=update
// Admin only
// =========================================================

if ($method === 'PUT' && $action === 'update') {

    $authorizeAdminAction();

    $data = $readJsonBody();

    // Validate component ID.
    $id = filter_var(
        $data['id'] ?? null,
        FILTER_VALIDATE_INT
    );

    if ($id === false || $id === null || $id < 1) {
        send_json(400, [
            "status" => "error",
            "message" => "A valid Component ID is required."
        ]);
    }

    $component = $validateComponentInput($data);

    try {

        // Check whether the component exists.
        $checkStmt = $pdo->prepare("
            SELECT id
            FROM components
            WHERE id = ?
            LIMIT 1
        ");

        $checkStmt->execute([$id]);

        if (!$checkStmt->fetch()) {
            send_json(404, [
                "status" => "error",
                "message" => "Component not found."
            ]);
        }

        // Update component information.
        $stmt = $pdo->prepare("
            UPDATE components
            SET
                category = ?,
                model_name = ?,
                specs = ?,
                socket_type = ?,
                ram_type = ?,
                wattage = ?,
                price = ?,
                description = ?
            WHERE id = ?
        ");

        $stmt->execute([
            $component['category'],
            $component['model_name'],
            $component['specs'],
            $component['socket_type'],
            $component['ram_type'],
            $component['wattage'],
            $component['price'],
            $component['description'],
            $id
        ]);

        send_json(200, [
            "status" => "success",
            "message" => "Component updated successfully.",
            "component_id" => (int) $id
        ]);

    } catch (PDOException $e) {

        error_log("Update Component Error: " . $e->getMessage());

        send_json(500, [
            "status" => "error",
            "message" => "Failed to update component."
        ]);
    }
}

// =========================================================
// 4. DELETE COMPONENT (DELETE)
// DELETE components.php?action=delete&id=1
// Admin only
// =========================================================

if ($method === 'DELETE' && $action === 'delete') {

    $authorizeAdminAction();

    $id = filter_var(
        $_GET['id'] ?? null,
        FILTER_VALIDATE_INT
    );

    if ($id === false || $id === null || $id < 1) {
        send_json(400, [
            "status" => "error",
            "message" => "A valid Component ID is required."
        ]);
    }

    try {

        // Check whether the component exists.
        $checkStmt = $pdo->prepare("
            SELECT id
            FROM components
            WHERE id = ?
            LIMIT 1
        ");

        $checkStmt->execute([$id]);

        if (!$checkStmt->fetch()) {
            send_json(404, [
                "status" => "error",
                "message" => "Component not found."
            ]);
        }

        // Prevent deleting components used in saved builds.
        $usageStmt = $pdo->prepare("
            SELECT COUNT(*)
            FROM build_components
            WHERE component_id = ?
        ");

        $usageStmt->execute([$id]);

        $usageCount = (int) $usageStmt->fetchColumn();

        if ($usageCount > 0) {
            send_json(409, [
                "status" => "error",
                "message" => "This component is used in saved builds and cannot be deleted."
            ]);
        }

        // Delete the component.
        $deleteStmt = $pdo->prepare("
            DELETE FROM components
            WHERE id = ?
        ");

        $deleteStmt->execute([$id]);

        send_json(200, [
            "status" => "success",
            "message" => "Component deleted successfully."
        ]);

    } catch (PDOException $e) {

        error_log("Delete Component Error: " . $e->getMessage());

        send_json(500, [
            "status" => "error",
            "message" => "Failed to delete component."
        ]);
    }
}

// =========================================================
// INVALID REQUEST
// =========================================================

send_json(405, [
    "status" => "error",
    "message" => "Invalid request method or action."
]);

?>
