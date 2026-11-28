<?php
/**
 * Alta de cuentas: nombre completo, @username, correo y contraseña.
 * Ni el username, ni el correo, ni el #PF-XXXX pueden repetirse (lo garantizan índices únicos).
 * Siempre redirige a registro.php; el resultado viaja en la sesión.
 */
ini_set('display_errors', '0');
session_start();

function volver(array $flash): void
{
    $_SESSION['registro'] = $flash;
    header('Location: registro.php', true, 303);
    exit;
}

/** "Ana María López Ruiz" -> [nombres, apellido paterno, apellido materno] */
function separar_nombre(string $completo): array
{
    $p = explode(' ', $completo);
    if (count($p) === 2) {
        return [$p[0], $p[1], ''];
    }
    $materno = array_pop($p);
    $paterno = array_pop($p);
    return [implode(' ', $p), $paterno, $materno];
}

/** #PF-XXXX libre, elegido al azar entre los 10 000 posibles. */
function player_id_libre(mysqli $db): ?string
{
    $ocupados = array_flip(array_column($db->query('SELECT player_id FROM usuarios')->fetch_all(MYSQLI_ASSOC), 'player_id'));
    if (count($ocupados) >= 10000) {
        return null;
    }
    do {
        $codigo = sprintf('#PF-%04d', random_int(0, 9999));
    } while (isset($ocupados[$codigo]));
    return $codigo;
}

/** Campos que ya están en uso por otra cuenta. */
function repetidos(mysqli $db, string $username, string $email): array
{
    $errores = [];
    foreach (['username' => $username, 'email' => $email] as $campo => $valor) {
        $q = $db->prepare("SELECT 1 FROM usuarios WHERE $campo = ? LIMIT 1");
        $q->execute([$valor]);
        if ($q->get_result()->num_rows) {
            $errores[] = "{$campo}_existe";
        }
    }
    return $errores;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: registro.php');
    exit;
}

$campo = fn(string $clave) => is_string($_POST[$clave] ?? null) ? $_POST[$clave] : '';
$nombre   = trim((string) preg_replace('/\s+/u', ' ', $campo('nombre')));
$username = strtolower(ltrim(trim($campo('username')), '@'));
$email    = trim($campo('email'));
$password = $campo('password');
$valores  = compact('nombre', 'username', 'email');

$errores = [];
if (mb_strlen($nombre) > 150 || !preg_match('/^[\p{L}\p{M}.\'’-]+( [\p{L}\p{M}.\'’-]+)+$/u', $nombre)
    || max(array_map('mb_strlen', separar_nombre($nombre))) > 100) {
    $errores[] = 'nombre_invalido';
}
if (!preg_match('/^[a-z][a-z0-9_]{2,19}$/D', $username)) {
    $errores[] = 'username_invalido';
}
if (mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errores[] = 'email_invalido';
}
// bcrypt ignora lo que pase de 72 bytes.
if (mb_strlen($password) < 6 || strlen($password) > 72) {
    $errores[] = 'password_invalido';
} elseif ($password !== $campo('confirmPassword')) {
    $errores[] = 'password_distinto';
}
if ($errores) {
    volver(['errores' => $errores, 'valores' => $valores]);
}

try {
    require __DIR__ . '/../../jugador.php';
    $db = abrir_bd() ?? throw new RuntimeException('sin base de datos');

    if ($errores = repetidos($db, $username, $email)) {
        volver(['errores' => $errores, 'valores' => $valores]);
    }

    [$nombres, $paterno, $materno] = separar_nombre($nombre);
    $hash = password_hash($password, PASSWORD_BCRYPT);
    $alta = $db->prepare("INSERT INTO usuarios
        (nombres, apellido_paterno, apellido_materno, username, player_id, email, password, rol)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'estudiante')");

    // Si otra alta gana la carrera, el índice único lo detecta (error 1062).
    for ($intento = 0; $intento < 10; $intento++) {
        $playerId = player_id_libre($db);
        if ($playerId === null) {
            volver(['errores' => ['player_id_agotado'], 'valores' => $valores]);
        }
        try {
            $alta->execute([$nombres, $paterno, $materno, $username, $playerId, $email, $hash]);
            volver(['exito' => ['username' => $username, 'player_id' => $playerId]]);
        } catch (mysqli_sql_exception $e) {
            if ($e->getCode() !== 1062) {
                throw $e;
            }
            if ($errores = repetidos($db, $username, $email)) {
                volver(['errores' => $errores, 'valores' => $valores]);
            }
            // El repetido era el #PF-XXXX: se sortea otro.
        }
    }
    volver(['errores' => ['player_id_existe'], 'valores' => $valores]);
} catch (Throwable $e) {
    error_log('registro: ' . $e->getMessage());
    volver(['errores' => ['base_de_datos'], 'valores' => $valores]);
}
