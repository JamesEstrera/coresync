
<?php

if (session_status() === PHP_SESSION_NONE) {

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => false, 
        'httponly' => true,
        'samesite' => 'Lax'
    ]);

    session_start();
}


$host = 'localhost';
$dbname = 'coresync';
$username = 'root';
$password = '';

try {

    // Check PDO MySQL extension
    if (!extension_loaded('pdo_mysql')) {
        throw new RuntimeException(
            'PDO MySQL extension is not enabled.'
        );
    }

    // Establish PDO connection
    $pdo = new PDO(
        "mysql:host=$host;dbname=$dbname;charset=utf8mb4",
        $username,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]
    );

} catch (Throwable $e) {

    // Log technical error privately
    error_log('CoreSync Database Error: ' . $e->getMessage());

    // Return a generic error response
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code(500);
    }

    echo json_encode([
        'status' => 'error',
        'message' => 'Database connection failed. Please try again later.'
    ]);

    exit;
}
