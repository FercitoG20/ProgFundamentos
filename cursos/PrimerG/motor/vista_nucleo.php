<?php
/**
 * Pantalla de retos de un grado. La incluyen nucleo.php, nucleo2.php y nucleo3.php con $grado definido.
 * El HTML es igual para todas las islas (así se puede usar sin conexión).
 */
require __DIR__ . '/acceso.php';
$g = GRADOS[$grado];
$motor = '/AppCurso/cursos/PrimerG';
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title><?php echo $g['nombre']; ?> | ProgFundamentos</title>
    <link rel="manifest" href="/AppCurso/manifest.json">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="ProgFundamentos">
    <link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
    <?php include __DIR__ . '/../../../cabeza.php'; ?>
    <link rel="stylesheet" href="<?php echo $motor; ?>/motor/motor.css">
    <script src="/AppCurso/librerias/three.min.js" defer></script>
    <script type="module" src="<?php echo $motor; ?>/motor/app.js"></script>
</head>
<body class="app nucleo"<?php echo atributos_grado($grado); ?>>

    <?php include __DIR__ . '/../../../encabezado.php'; ?>

    <header class="hud panel">
        <div class="hud-fila">
            <a class="btn-icono" href="<?php echo $g['mapa']; ?>" aria-label="Volver al mapa"><i class="ri-close-line" aria-hidden="true"></i></a>
            <div id="celdas" class="celdas" role="img"></div>
            <div class="marcadores">
                <span title="Racha diaria"><i class="ri-fire-fill" aria-hidden="true"></i><b id="racha">0</b></span>
                <span title="Experiencia"><b id="xp">0</b> XP</span>
            </div>
            <div class="hud-voz">
                <button id="btn-repetir" class="btn-icono" type="button" aria-label="Repetir lectura" title="Repetir lectura" disabled><i class="ri-repeat-line" aria-hidden="true"></i></button>
                <button id="btn-silencio" class="btn-icono" type="button"><i class="ri-volume-up-line" aria-hidden="true"></i></button>
            </div>
        </div>
        <p id="nombre-isla" class="nombre-isla"><?php echo $g['nombre']; ?></p>
        <div id="pasos" class="pasos" aria-hidden="true"></div>
    </header>

    <!-- Núcleo 3D: reacciona a aciertos, fallos y avance -->
    <div id="visor" class="visor panel" data-estado="estable">
        <canvas id="nucleo-canvas" aria-hidden="true"></canvas>
        <!-- Visualizador del narrador: ondas sobre el núcleo y barras de ecualizador -->
        <div class="voz" aria-hidden="true">
            <span class="voz-onda"></span><span class="voz-onda"></span><span class="voz-onda"></span>
            <span class="voz-barras"><?php echo str_repeat('<i></i>', 13); ?></span>
        </div>
        <button id="btn-escuchar" class="voz-invitacion" type="button" hidden><i class="ri-volume-up-line" aria-hidden="true"></i> <span></span></button>
        <p class="tel tel-nombre" aria-hidden="true"><i class="ri-cpu-line"></i> <span id="tel-isla">Núcleo</span></p>
        <p class="tel tel-estado" aria-hidden="true"></p>
        <p class="tel tel-datos" aria-hidden="true">
            <span><small>Avance</small> <b id="tel-avance">0%</b></span>
            <span><small>Integridad</small> <b id="tel-integridad">100%</b></span>
        </p>
    </div>

    <main id="escena" class="escena"></main>

    <!-- Zona del pulgar -->
    <div class="pie">
        <div id="acciones" class="acciones" hidden>
            <button id="btn-limpiar" class="btn secundario" type="button">Limpiar</button>
            <button id="btn-principal" class="btn primario" type="button" disabled>Sincronizar</button>
        </div>
        <section id="retro" class="retro" role="status" hidden>
            <h2 id="retro-titulo"></h2>
            <div id="retro-texto"></div>
            <div class="retro-botones">
                <a id="btn-retro-mapa" class="btn secundario" href="<?php echo $g['mapa']; ?>" hidden>Volver al mapa</a>
                <button id="btn-retro" class="btn primario" type="button">Continuar</button>
            </div>
        </section>
        <p id="estado-sync" class="estado-sync"></p>
    </div>

    <?php include __DIR__ . '/../../../pie-pagina.php'; ?>

    <script type="application/json" id="catalogo"><?php echo json_para_html(cargar_catalogo($grado)); ?></script>
</body>
</html>
