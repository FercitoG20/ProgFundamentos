<?php
/**
 * Motor Universal de Micro-Lecciones: nucleo.php?isla=N
 * El HTML es igual para todas las islas (así se puede usar sin conexión).
 */
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header('Location: ../../Navegaciones/login/login.php');
    exit();
}
require __DIR__ . '/motor/catalogo.php';
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>Núcleos de Lógica | ProgFundamentos</title>
    <link rel="manifest" href="/AppCurso/manifest.json">
    <meta name="theme-color" content="#020617">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="ProgFundamentos">
    <link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
    <link rel="icon" type="image/png" sizes="32x32" href="/AppCurso/imagenes/iconos/favicon-32.png">
    <link rel="stylesheet" href="motor/motor.css">
    <script type="module" src="motor/app.js"></script>
</head>
<body class="nucleo" data-usuario="<?php echo (int) $_SESSION['usuario_id']; ?>">

    <header class="hud columna">
        <div class="hud-fila">
            <a class="btn-icono" href="mapa1.php" aria-label="Volver al mapa">✕</a>
            <div id="celdas" class="celdas" role="img"></div>
            <div class="marcadores"><span id="racha" title="Racha diaria">🔥 0</span><span id="xp">0 XP</span></div>
            <button id="btn-silencio" class="btn-icono" type="button">🔊</button>
        </div>
        <p id="nombre-isla" class="nombre-isla">Núcleos de Lógica</p>
        <div id="pasos" class="pasos" aria-hidden="true"></div>
    </header>

    <main id="escena" class="escena columna"></main>

    <footer class="pie columna">
        <div id="acciones" class="acciones" hidden>
            <button id="btn-limpiar" class="btn secundario" type="button">Limpiar</button>
            <button id="btn-principal" class="btn primario" type="button" disabled>Sincronizar</button>
        </div>
        <section id="retro" class="retro" role="status" hidden>
            <h2 id="retro-titulo"></h2>
            <div id="retro-texto"></div>
            <button id="btn-retro" class="btn primario" type="button">Continuar</button>
        </section>
        <p id="estado-sync" class="estado-sync"></p>
    </footer>

    <script type="application/json" id="catalogo"><?php echo json_para_html(cargar_catalogo()); ?></script>
</body>
</html>
