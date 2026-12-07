
<?php
// backend/auth.php

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/utils/helpers.php';

set_json_headers();

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$action = $_GET['action'] ?? '';


// =========================================
// 1. JSON REQUEST VALIDATION
// =========================================

function get_request_data() {

    $raw_input = file_get_contents('php://input');
    $data = json_decode($raw_input);

    if (json_last_error() !== JSON_ERROR_NONE || !is_object($data)) {
        send_json(400, [
            'status' => 'error',
            'message' => 'Invalid JSON request.'
        ]);
    }

    return $data;
}


// =========================================
// 2. CSRF TOKEN VALIDATION
// =========================================

function validate_request_csrf() {

    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

    verify_csrf_token($token);
}


// =========================================
// 3. REGISTER
// =========================================

if ($method === 'POST' && $action === 'register') {

    $data = get_request_data();

    $full_name = sanitize_input($data->full_name ?? '');
    $email = strtolower(sanitize_input($data->email ?? ''));
    $password = $data->password ?? '';

    // Validate required fields
    if ($full_name === '' || $email === '' || $password === '') {
        send_json(422, [
            'status' => 'error',
            'message' => 'All fields are required.'
        ]);
    }

    // Validate full name
    $name_length = function_exists('mb_strlen')
        ? mb_strlen($full_name, 'UTF-8')
        : strlen($full_name);

    if ($name_length < 2 || $name_length > 100) {
        send_json(422, [
            'status' => 'error',
            'message' => 'Full name must be between 2 and 100 characters.'
        ]);
    }

    // Reject control characters in name
    if (preg_match('/[\x00-\x1F\x7F]/u', $full_name)) {
        send_json(422, [
            'status' => 'error',
            'message' => 'Full name contains invalid characters.'
        ]);
    }

    // Validate email
    if (
        strlen($email) > 254 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL)
    ) {
        send_json(422, [
            'status' => 'error',
            'message' => 'Please enter a valid email address.'
        ]);
    }

    // Validate password without modifying it
    if (!is_string($password) || strlen($password) < 8) {
        send_json(422, [
            'status' => 'error',
            'message' => 'Password must be at least 8 characters.'
        ]);
    }

    // Current PASSWORD_DEFAULT uses bcrypt on standard PHP installations.
    // Bcrypt supports a maximum of 72 password bytes.
    if (strlen($password) > 72) {
        send_json(422, [
            'status' => 'error',
            'message' => 'Password must not exceed 72 bytes.'
        ]);
    }

    try {

        // Check whether email already exists
        $stmt = $pdo->prepare(
            "SELECT id FROM users WHERE email = :email LIMIT 1"
        );

        $stmt->execute([
            ':email' => $email
        ]);

        if ($stmt->fetch()) {
            send_json(409, [
                'status' => 'error',
                'message' => 'Email is already registered.'
            ]);
        }

        // Secure password hashing
        $password_hash = password_hash(
            $password,
            PASSWORD_DEFAULT
        );

        if ($password_hash === false) {
            throw new RuntimeException('Password hashing failed.');
        }

        // Create user with default user role
        $stmt = $pdo->prepare(
            "INSERT INTO users
            (full_name, email, password_hash, role)
            VALUES (:full_name, :email, :password_hash, 'user')"
        );

        $stmt->execute([
            ':full_name' => $full_name,
            ':email' => $email,
            ':password_hash' => $password_hash
        ]);

        send_json(201, [
            'status' => 'success',
            'message' => 'Registration successful. Please log in.'
        ]);

    } catch (PDOException $e) {

        error_log('Registration Database Error: ' . $e->getMessage());

        // Handle duplicate email race conditions
        if ($e->getCode() === '23000') {
            send_json(409, [
                'status' => 'error',
                'message' => 'Email is already registered.'
            ]);
        }

        send_json(500, [
            'status' => 'error',
            'message' => 'Unable to complete registration. Please try again.'
        ]);

    } catch (Throwable $e) {

        error_log('Registration Error: ' . $e->getMessage());

        send_json(500, [
            'status' => 'error',
            'message' => 'An unexpected error occurred.'
        ]);
    }
}


// =========================================
// 4. LOGIN
// =========================================

if ($method === 'POST' && $action === 'login') {

    $data = get_request_data();

    $email = strtolower(sanitize_input($data->email ?? ''));
    $password = $data->password ?? '';

    if ($email === '' || !is_string($password) || $password === '') {
        send_json(422, [
            'status' => 'error',
            'message' => 'Email and password are required.'
        ]);
    }

    if (
        strlen($email) > 254 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL)
    ) {
        send_json(422, [
            'status' => 'error',
            'message' => 'Invalid email or password.'
        ]);
    }

    try {

        // Retrieve user account
        $stmt = $pdo->prepare(
            "SELECT id, full_name, email, password_hash, role
             FROM users
             WHERE email = :email
             LIMIT 1"
        );

        $stmt->execute([
            ':email' => $email
        ]);

        $user = $stmt->fetch();

        // Verify password
        if (
            !$user ||
            !password_verify($password, $user['password_hash'])
        ) {
            send_json(401, [
                'status' => 'error',
                'message' => 'Invalid email or password.'
            ]);
        }

        // Prevent session fixation
        if (!session_regenerate_id(true)) {
            throw new RuntimeException('Session regeneration failed.');
        }

        // Store authenticated user information
        $_SESSION['user_id'] = $user['id'];
        $_SESSION['full_name'] = $user['full_name'];
        $_SESSION['email'] = $user['email'];
        $_SESSION['role'] = $user['role'];
        $_SESSION['last_activity'] = time();

        // Generate CSRF token for authenticated requests
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        send_json(200, [
            'status' => 'success',
            'message' => 'Login successful.',
            'csrf_token' => $_SESSION['csrf_token'],
            'user' => [
                'id' => $user['id'],
                'name' => $user['full_name'],
                'email' => $user['email'],
                'role' => $user['role']
            ]
        ]);

    } catch (PDOException $e) {

        error_log('Login Database Error: ' . $e->getMessage());

        send_json(500, [
            'status' => 'error',
            'message' => 'Unable to process login. Please try again.'
        ]);

    } catch (Throwable $e) {

        error_log('Login Error: ' . $e->getMessage());

        send_json(500, [
            'status' => 'error',
            'message' => 'An unexpected error occurred.'
        ]);
    }
}


// =========================================
// 5. LOGOUT
// =========================================

if ($method === 'POST' && $action === 'logout') {

    // Verify CSRF token before destroying the session
    validate_request_csrf();

    // Clear all session data
    $_SESSION = [];

    // Remove session cookie
    if (ini_get('session.use_cookies')) {

        $params = session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            [
                'expires' => time() - 42000,
                'path' => $params['path'],
                'domain' => $params['domain'],
                'secure' => $params['secure'],
                'httponly' => $params['httponly'],
                'samesite' => $params['samesite'] ?? 'Lax'
            ]
        );
    }

    session_destroy();

    send_json(200, [
        'status' => 'success',
        'message' => 'Logged out successfully.'
    ]);
}


// =========================================
// 6. CHECK SESSION
// =========================================

if ($method === 'GET' && $action === 'check') {

    // Check authentication and session expiration
    check_auth();

    // Generate a token if one does not exist
    $csrf_token = generate_csrf_token();

    send_json(200, [
        'status' => 'success',
        'user' => [
            'id' => $_SESSION['user_id'],
            'name' => $_SESSION['full_name'] ?? '',
            'email' => $_SESSION['email'] ?? '',
            'role' => $_SESSION['role'] ?? 'user'
        ],
        'csrf_token' => $csrf_token
    ]);
}


// =========================================
// 7. INVALID REQUEST
// =========================================

send_json(400, [
    'status' => 'error',
    'message' => 'Invalid request.'
]);

?>
