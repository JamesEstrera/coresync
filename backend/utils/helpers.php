
<?php


function set_json_headers() {

    header('Content-Type: application/json; charset=UTF-8');

    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';

    $allowed_origins = [
        'http://localhost',
        'http://127.0.0.1'

        // Examples if your frontend uses a port:
        // 'http://localhost:8080',
        // 'http://127.0.0.1:8080'
    ];

    if (in_array($origin, $allowed_origins, true)) {

        header("Access-Control-Allow-Origin: $origin");
        header('Vary: Origin');
    }

    header('Access-Control-Allow-Credentials: true');

    header(
        'Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS'
    );

    header(
        'Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-CSRF-Token'
    );

    // Handle browser preflight requests.
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {

        http_response_code(204);
        exit;
    }
}


/* =========================================================
   JSON RESPONSE
========================================================= */

function send_json($status_code, $data) {

    http_response_code($status_code);

    $json = json_encode(
        $data,
        JSON_UNESCAPED_UNICODE |
        JSON_INVALID_UTF8_SUBSTITUTE
    );

    if ($json === false) {

        http_response_code(500);

        echo '{"status":"error","message":"Unable to generate response."}';

        exit;
    }

    echo $json;
    exit;
}


/* =========================================================
   INPUT SANITIZATION
========================================================= */

function sanitize_input($data) {

    if (!is_string($data) && !is_numeric($data)) {
        return '';
    }

    return trim((string) $data);
}


/* =========================================================
   HTML OUTPUT ESCAPING
========================================================= */

function escape_html($data) {

    return htmlspecialchars(
        (string) $data,
        ENT_QUOTES | ENT_SUBSTITUTE,
        'UTF-8'
    );
}


/* =========================================================
   VALIDATION HELPERS
========================================================= */

function validate_required($value) {

    return is_string($value) &&
        trim($value) !== '';
}


function validate_email($email) {

    return is_string($email) &&
        filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}


function validate_length($value, $min, $max) {

    if (!is_string($value)) {
        return false;
    }

    $length = function_exists('mb_strlen')
        ? mb_strlen($value, 'UTF-8')
        : strlen($value);

    return $length >= $min && $length <= $max;
}


/* =========================================================
   CSRF TOKEN GENERATION
========================================================= */

function generate_csrf_token() {

    if (
        !isset($_SESSION['csrf_token']) ||
        !is_string($_SESSION['csrf_token']) ||
        strlen($_SESSION['csrf_token']) !== 64
    ) {

        $_SESSION['csrf_token'] = bin2hex(
            random_bytes(32)
        );
    }

    return $_SESSION['csrf_token'];
}


/* =========================================================
   CSRF TOKEN VALIDATION
========================================================= */

function verify_csrf_token($token) {

    $sessionToken = $_SESSION['csrf_token'] ?? '';

    if (
        !is_string($token) ||
        !is_string($sessionToken) ||
        $token === '' ||
        $sessionToken === '' ||
        !hash_equals($sessionToken, $token)
    ) {

        send_json(403, [
            'status' => 'error',
            'message' => 'Invalid or expired security token. Please refresh the page.'
        ]);
    }

    return true;
}


/* =========================================================
   AUTHENTICATION CHECK
========================================================= */

function check_auth() {

    if (empty($_SESSION['user_id'])) {

        send_json(401, [
            'status' => 'error',
            'message' => 'Unauthorized. Please log in.'
        ]);
    }

    // 30-minute inactivity timeout.
    $timeout_duration = 1800;

    $lastActivity = $_SESSION['last_activity'] ?? null;

    if (
        !is_numeric($lastActivity) ||
        (time() - (int) $lastActivity) > $timeout_duration
    ) {

        // Clear session information.
        $_SESSION = [];

        // Remove session cookie.
        if (ini_get('session.use_cookies')) {

            $params = session_get_cookie_params();

            setcookie(session_name(), '', [
                'expires' => time() - 42000,
                'path' => $params['path'],
                'domain' => $params['domain'],
                'secure' => $params['secure'],
                'httponly' => $params['httponly'],
                'samesite' => $params['samesite'] ?? 'Lax'
            ]);
        }

        session_destroy();

        send_json(401, [
            'status' => 'error',
            'message' => 'Session expired. Please log in again.'
        ]);
    }

    // Refresh last activity.
    $_SESSION['last_activity'] = time();
}


/* =========================================================
   ADMIN AUTHORIZATION
========================================================= */

function check_admin() {

    check_auth();

    if (($_SESSION['role'] ?? '') !== 'admin') {

        send_json(403, [
            'status' => 'error',
            'message' => 'Forbidden. Admin access required.'
        ]);
    }
}

?>
