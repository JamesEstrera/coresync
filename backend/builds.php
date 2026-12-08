<?php
// =========================================================
// CORESYNC - BUILD MANAGEMENT API
// File: backend/builds.php
//
// Features:
// - Save a new PC build
// - Retrieve the logged-in user's builds
// - Retrieve a specific build and its components
// - Update a build (Rename or Edit Components)
// - Delete a saved build
// - CSRF protection for database modifications
// - User ownership verification
// =========================================================

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/utils/helpers.php';

set_json_headers();

// Handle browser preflight requests.
// If set_json_headers() already handles OPTIONS,
// this block is simply a fallback.
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

/*
|--------------------------------------------------------------------------
| AUTHENTICATION
|--------------------------------------------------------------------------
| All build operations require a logged-in user.
*/

check_auth();

$userId = (int) $_SESSION['user_id'];

/*
|--------------------------------------------------------------------------
| SAVE BUILD
|--------------------------------------------------------------------------
| POST builds.php?action=create
|
| Expected JSON:
| {
|   "build_name": "My Gaming PC",
|   "components": [
|     { "component_id": 1, "quantity": 1 },
|     { "component_id": 2, "quantity": 1 }
|   ]
| }
|
| Prices and wattage are calculated from the database.
*/

if ($method === 'POST' && $action === 'create') {

    // Verify CSRF token before processing the request.
    verify_csrf_token(
        $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''
    );

    // Read and validate JSON input.
    $rawInput = file_get_contents('php://input');

    $input = json_decode($rawInput, true);

    if (
        json_last_error() !== JSON_ERROR_NONE ||
        !is_array($input)
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Invalid request data."
        ]);
    }

    // Validate build name.
    $buildName = trim(strip_tags(
        $input['build_name'] ?? ''
    ));

    if (
        !is_string($input['build_name'] ?? null) ||
        $buildName === '' ||
        strlen($buildName) > 100 ||
        preg_match('/[\x00-\x1F\x7F]/', $buildName)
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Please enter a valid build name (maximum 100 characters)."
        ]);
    }

    // Validate selected components.
    $components = $input['components'] ?? [];

    if (
        !is_array($components) ||
        count($components) === 0
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Please select at least one component."
        ]);
    }

    if (count($components) > 50) {
        send_json(400, [
            "status" => "error",
            "message" => "Too many components were submitted."
        ]);
    }

    // Combine repeated component IDs into quantities.
    $componentQuantities = [];

    foreach ($components as $item) {

        if (!is_array($item)) {
            send_json(400, [
                "status" => "error",
                "message" => "Invalid component information."
            ]);
        }

        $componentId = filter_var(
            $item['component_id'] ?? null,
            FILTER_VALIDATE_INT
        );

        $quantity = filter_var(
            $item['quantity'] ?? 1,
            FILTER_VALIDATE_INT
        );

        if (
            $componentId === false ||
            $componentId < 1
        ) {
            send_json(400, [
                "status" => "error",
                "message" => "Invalid component ID."
            ]);
        }

        if (
            $quantity === false ||
            $quantity < 1 ||
            $quantity > 100
        ) {
            send_json(400, [
                "status" => "error",
                "message" => "Invalid component quantity."
            ]);
        }

        $componentQuantities[$componentId] =
            ($componentQuantities[$componentId] ?? 0) + $quantity;

        if ($componentQuantities[$componentId] > 100) {
            send_json(400, [
                "status" => "error",
                "message" => "Component quantity is too large."
            ]);
        }
    }

    try {

        $pdo->beginTransaction();

        // Retrieve actual component information and prices.
        $componentIds = array_keys($componentQuantities);

        $placeholders = implode(
            ',',
            array_fill(0, count($componentIds), '?')
        );

        $componentQuery = $pdo->prepare("
            SELECT
                id,
                category,
                model_name,
                wattage,
                price
            FROM components
            WHERE id IN ($placeholders)
        ");

        $componentQuery->execute($componentIds);

        $databaseComponents = $componentQuery->fetchAll();

        // Ensure all submitted component IDs exist.
        if (count($databaseComponents) !== count($componentIds)) {

            $pdo->rollBack();

            send_json(400, [
                "status" => "error",
                "message" => "One or more selected components do not exist."
            ]);
        }

        $totalWattage = 0;
        $totalPrice = 0;

        foreach ($databaseComponents as $component) {

            $componentId = (int) $component['id'];

            $quantity = $componentQuantities[$componentId];

            $category = strtolower(
                trim($component['category'])
            );

            // PSU capacity is not included in estimated consumption.
            $isPSU = (
                $category === 'psu' ||
                $category === 'power supply' ||
                strpos($category, 'power supply') !== false
            );

            if (!$isPSU) {

                $totalWattage +=
                    ((int) $component['wattage']) * $quantity;
            }

            // Store base prices only.
            // The frontend calculates the fixed ±5% estimate.
            $totalPrice +=
                ((float) $component['price']) * $quantity;
        }

        // Insert the main build.
        $buildQuery = $pdo->prepare("
            INSERT INTO builds (
                user_id,
                build_name,
                total_wattage,
                total_price
            )
            VALUES (?, ?, ?, ?)
        ");

        $buildQuery->execute([
            $userId,
            $buildName,
            $totalWattage,
            $totalPrice
        ]);

        $buildId = (int) $pdo->lastInsertId();

        // Insert selected components.
        $buildComponentQuery = $pdo->prepare("
            INSERT INTO build_components (
                build_id,
                component_id,
                quantity
            )
            VALUES (?, ?, ?)
        ");

        foreach ($componentQuantities as $componentId => $quantity) {

            $buildComponentQuery->execute([
                $buildId,
                $componentId,
                $quantity
            ]);
        }

        $pdo->commit();

        send_json(201, [
            "status" => "success",
            "message" => "Your PC build has been saved successfully.",
            "build_id" => $buildId,
            "build" => [
                "id" => $buildId,
                "build_name" => $buildName,
                "total_wattage" => $totalWattage,
                "total_price" => round($totalPrice, 2)
            ]
        ]);

    } catch (Throwable $e) {

        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        error_log(
            "Save Build Error: " . $e->getMessage()
        );

        send_json(500, [
            "status" => "error",
            "message" => "Unable to save your build. Please try again."
        ]);
    }
}

/*
|--------------------------------------------------------------------------
| GET SAVED BUILDS
|--------------------------------------------------------------------------
| GET builds.php
| GET builds.php?action=list
|
| Retrieves only the logged-in user's builds.
*/

if ($method === 'GET' && ($action === '' || $action === 'list')) {

    try {

        $query = $pdo->prepare("
            SELECT
                b.id,
                b.build_name,
                b.total_wattage,
                b.total_price,
                b.created_at,
                COALESCE(SUM(bc.quantity), 0) AS component_count
            FROM builds b
            LEFT JOIN build_components bc
                ON b.id = bc.build_id
            WHERE b.user_id = ?
            GROUP BY
                b.id,
                b.build_name,
                b.total_wattage,
                b.total_price,
                b.created_at
            ORDER BY b.created_at DESC
        ");

        $query->execute([$userId]);

        $builds = $query->fetchAll();

        send_json(200, [
            "status" => "success",
            "message" => "Builds retrieved successfully.",
            "data" => $builds
        ]);

    } catch (Throwable $e) {

        error_log(
            "Retrieve Builds Error: " . $e->getMessage()
        );

        send_json(500, [
            "status" => "error",
            "message" => "Unable to retrieve your saved builds."
        ]);
    }
}

/*
|--------------------------------------------------------------------------
| GET BUILD DETAILS
|--------------------------------------------------------------------------
| GET builds.php?action=details&id=1
|
| Retrieves a specific build and its components.
*/

if ($method === 'GET' && $action === 'details') {

    $buildId = filter_var(
        $_GET['id'] ?? null,
        FILTER_VALIDATE_INT
    );

    if (
        $buildId === false ||
        $buildId === null ||
        $buildId < 1
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Invalid build ID."
        ]);
    }

    try {

        // Verify that the build belongs to the logged-in user.
        $buildQuery = $pdo->prepare("
            SELECT
                id,
                build_name,
                total_wattage,
                total_price,
                created_at
            FROM builds
            WHERE id = ? AND user_id = ?
            LIMIT 1
        ");

        $buildQuery->execute([
            $buildId,
            $userId
        ]);

        $build = $buildQuery->fetch();

        if (!$build) {
            send_json(404, [
                "status" => "error",
                "message" => "Build not found."
            ]);
        }

        // Retrieve its selected components.
        // psu_wattage is preserved from your database schema.
        $componentsQuery = $pdo->prepare("
            SELECT
                c.id,
                c.category,
                c.model_name,
                c.specs,
                c.socket_type,
                c.ram_type,
                c.wattage,
                c.psu_wattage,
                c.price,
                bc.quantity
            FROM build_components bc
            INNER JOIN components c
                ON bc.component_id = c.id
            WHERE bc.build_id = ?
            ORDER BY c.category ASC, c.model_name ASC
        ");

        $componentsQuery->execute([$buildId]);

        $components = $componentsQuery->fetchAll();

        send_json(200, [
            "status" => "success",
            "message" => "Build details retrieved successfully.",
            "data" => [
                "build" => $build,
                "components" => $components
            ]
        ]);

    } catch (Throwable $e) {

        error_log(
            "Build Details Error: " . $e->getMessage()
        );

        send_json(500, [
            "status" => "error",
            "message" => "Unable to retrieve build details."
        ]);
    }
}

/*
|--------------------------------------------------------------------------
| DELETE BUILD
|--------------------------------------------------------------------------
| DELETE builds.php?action=delete&id=1
|
| Users can delete only their own builds.
*/

if ($method === 'DELETE' && $action === 'delete') {

    // Verify CSRF token before deleting anything.
    verify_csrf_token(
        $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''
    );

    $buildId = filter_var(
        $_GET['id'] ?? null,
        FILTER_VALIDATE_INT
    );

    if (
        $buildId === false ||
        $buildId === null ||
        $buildId < 1
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Invalid build ID."
        ]);
    }

    try {

        $query = $pdo->prepare("
            DELETE FROM builds
            WHERE id = ? AND user_id = ?
        ");

        $query->execute([
            $buildId,
            $userId
        ]);

        if ($query->rowCount() === 0) {
            send_json(404, [
                "status" => "error",
                "message" => "Build not found or already deleted."
            ]);
        }

        // Related build_components records should be deleted
        // automatically through ON DELETE CASCADE.
        send_json(200, [
            "status" => "success",
            "message" => "Build deleted successfully."
        ]);

    } catch (Throwable $e) {

        error_log(
            "Delete Build Error: " . $e->getMessage()
        );

        send_json(500, [
            "status" => "error",
            "message" => "Unable to delete this build."
        ]);
    }
}


/*
|--------------------------------------------------------------------------
| UPDATE BUILD
|--------------------------------------------------------------------------
| PUT builds.php?action=update
|
| Supports both:
| 1. Renaming only (sends just id and build_name)
| 2. Full edit (sends id, build_name, and components array)
*/

if ($method === 'PUT' && $action === 'update') {

    // Verify CSRF token before modifying anything.
    verify_csrf_token(
        $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''
    );

    // Read JSON input.
    $rawInput = file_get_contents('php://input');
    $input = json_decode($rawInput, true);

    if (json_last_error() !== JSON_ERROR_NONE || !is_array($input)) {
        send_json(400, [
            "status" => "error",
            "message" => "Invalid request data."
        ]);
    }

    // Validate Build ID
    $buildId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
    
    if ($buildId === false || $buildId === null || $buildId < 1) {
        send_json(400, [
            "status" => "error",
            "message" => "Invalid build ID."
        ]);
    }

    // Validate Build Name (same rules as create)
    $buildName = trim(strip_tags($input['build_name'] ?? ''));

    if (
        !is_string($input['build_name'] ?? null) ||
        $buildName === '' ||
        strlen($buildName) > 100 ||
        preg_match('/[\x00-\x1F\x7F]/', $buildName)
    ) {
        send_json(400, [
            "status" => "error",
            "message" => "Please enter a valid build name (maximum 100 characters)."
        ]);
    }

    // Determine if we are updating components or just renaming
    $hasComponents = isset($input['components']) && is_array($input['components']);

    try {

        // First, verify the build belongs to the user
        $checkQuery = $pdo->prepare("SELECT id FROM builds WHERE id = ? AND user_id = ?");
        $checkQuery->execute([$buildId, $userId]);
        
        if (!$checkQuery->fetch()) {
            send_json(404, [
                "status" => "error",
                "message" => "Build not found or you do not have permission to edit it."
            ]);
        }

        $pdo->beginTransaction();

        if ($hasComponents) {
            // ==========================================
            // FULL EDIT (Components + Name)
            // ==========================================
            $components = $input['components'];
            
            if (count($components) === 0) {
                $pdo->rollBack();
                send_json(400, [
                    "status" => "error",
                    "message" => "Please select at least one component."
                ]);
            }

            // Combine repeated component IDs into quantities.
            $componentQuantities = [];
            foreach ($components as $item) {
                $componentId = filter_var($item['component_id'] ?? null, FILTER_VALIDATE_INT);
                $quantity = filter_var($item['quantity'] ?? 1, FILTER_VALIDATE_INT);

                if ($componentId === false || $componentId < 1) {
                    $pdo->rollBack();
                    send_json(400, ["status" => "error", "message" => "Invalid component ID."]);
                }
                if ($quantity === false || $quantity < 1 || $quantity > 100) {
                    $pdo->rollBack();
                    send_json(400, ["status" => "error", "message" => "Invalid component quantity."]);
                }

                $componentQuantities[$componentId] = ($componentQuantities[$componentId] ?? 0) + $quantity;
            }

            // Retrieve actual component information (Wattage, Price)
            $componentIds = array_keys($componentQuantities);
            $placeholders = implode(',', array_fill(0, count($componentIds), '?'));
            
            $componentQuery = $pdo->prepare("
                SELECT id, category, wattage, price FROM components WHERE id IN ($placeholders)
            ");
            $componentQuery->execute($componentIds);
            $databaseComponents = $componentQuery->fetchAll();

            if (count($databaseComponents) !== count($componentIds)) {
                $pdo->rollBack();
                send_json(400, ["status" => "error", "message" => "One or more selected components do not exist."]);
            }

            $totalWattage = 0;
            $totalPrice = 0;

            foreach ($databaseComponents as $component) {
                $componentId = (int) $component['id'];
                $quantity = $componentQuantities[$componentId];
                $category = strtolower(trim($component['category']));
                
                $isPSU = ($category === 'psu' || $category === 'power supply' || strpos($category, 'power supply') !== false);

                if (!$isPSU) {
                    $totalWattage += ((int) $component['wattage']) * $quantity;
                }
                $totalPrice += ((float) $component['price']) * $quantity;
            }

            // Update the main build record
            $updateQuery = $pdo->prepare("
                UPDATE builds 
                SET build_name = ?, total_wattage = ?, total_price = ?
                WHERE id = ? AND user_id = ?
            ");
            $updateQuery->execute([$buildName, $totalWattage, $totalPrice, $buildId, $userId]);

            // Delete old components
            $deleteQuery = $pdo->prepare("DELETE FROM build_components WHERE build_id = ?");
            $deleteQuery->execute([$buildId]);

            // Insert new components
            $insertQuery = $pdo->prepare("
                INSERT INTO build_components (build_id, component_id, quantity) VALUES (?, ?, ?)
            ");
            foreach ($componentQuantities as $compId => $qty) {
                $insertQuery->execute([$buildId, $compId, $qty]);
            }

            $message = "Your PC build has been updated successfully!";

        } else {
            // ==========================================
            // RENAME ONLY (Name)
            // ==========================================
            $updateQuery = $pdo->prepare("
                UPDATE builds
                SET build_name = ?
                WHERE id = ? AND user_id = ?
            ");
            $updateQuery->execute([$buildName, $buildId, $userId]);
            
            $message = "Build name updated successfully.";
        }

        $pdo->commit();

        send_json(200, [
            "status" => "success",
            "message" => $message,
            "data" => [
                "id" => $buildId,
                "build_name" => $buildName
            ]
        ]);

    } catch (Throwable $e) {

        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        error_log("Update Build Error: " . $e->getMessage());

        send_json(500, [
            "status" => "error",
            "message" => "Unable to update your build. Please try again."
        ]);
    }
} 


/*
|--------------------------------------------------------------------------
| INVALID REQUEST
|--------------------------------------------------------------------------
*/

send_json(400, [
    "status" => "error",
    "message" => "Invalid build request."
]);

?>