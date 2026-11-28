<?php
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header("Location: ../../Navegaciones/login/login.php");
    exit();
}
require __DIR__ . '/motor/catalogo.php';

$nombre_completo = trim(
    ($_SESSION['usuario_nombre'] ?? '') . ' ' .
    ($_SESSION['usuario_paterno'] ?? '') . ' ' .
    ($_SESSION['usuario_materno'] ?? '')
);
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>Mapa 1 - Aventura de Programación</title>
    <link rel="manifest" href="/AppCurso/manifest.json">
    <meta name="theme-color" content="#020617">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="ProgFundamentos">
    <link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
    <link rel="icon" type="image/png" sizes="32x32" href="/AppCurso/imagenes/iconos/favicon-32.png">
    <link rel="stylesheet" href="motor/motor.css">
    <link rel="stylesheet" href="mapa1.css">
    <script type="module" src="mapa1.js"></script>
</head>
<body class="mapa" data-usuario="<?php echo (int) $_SESSION['usuario_id']; ?>">

    <header class="mapa-barra">
        <a class="btn-icono" href="../../home.php" aria-label="Volver al inicio">🏠</a>
        <span class="mapa-usuario"><?php echo htmlspecialchars($nombre_completo); ?></span>
        <div class="marcadores"><span id="racha" title="Racha diaria">🔥 0</span><span id="xp">0 XP</span></div>
    </header>

    <section class="mapa-titulo">
        <h1>Primer Curso de Programación</h1>
        <p>Núcleos de Lógica · Nivel Bachillerato</p>
        <div class="avance" title="Tu progreso en el 1er Grado">
            <div class="avance-pista"><div id="avance-relleno"></div></div>
            <span id="avance-texto">0%</span>
        </div>
        <p id="estado-sync" class="estado-sync"></p>
    </section>

    <!-- Vista vertical: teléfono, tableta y ventanas angostas -->
    <ol id="ruta" class="ruta"></ol>

    <!-- Vista 3D: escritorio -->
    <div id="mapa-3d" hidden>
        <canvas id="map-canvas"></canvas>
        <button id="reset-view-button" class="btn-icono" type="button">🌍 Vista general</button>
    </div>

    <div id="aviso" class="aviso panel" role="status" hidden></div>

    <script type="application/json" id="catalogo"><?php echo json_para_html(cargar_catalogo()); ?></script>
</body>
</html>
