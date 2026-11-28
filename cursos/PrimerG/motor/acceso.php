<?php
/**
 * Guardia común de las pantallas de curso. Espera $grado (1, 2 o 3) ya definido.
 * 2do y 3er Grado exigen su XP de mapa en el servidor: no basta con ocultar el botón.
 */
require_once __DIR__ . '/../../../jugador.php';
require_once __DIR__ . '/catalogo.php';

if (isset(XP_REQUISITO[$grado])) {
    exigir_grado($grado);
} else {
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    if (!isset($_SESSION['usuario_id'])) {
        header('Location: /AppCurso/Navegaciones/login/login.php');
        exit();
    }
}
