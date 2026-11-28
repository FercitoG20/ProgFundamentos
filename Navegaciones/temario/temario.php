<?php
// La sesión se abre antes de enviar HTML (encabezado.php la reutiliza).
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/../../jugador.php';
require_once __DIR__ . '/../../cursos/PrimerG/motor/catalogo.php';
$pagina_actual = 'temario';
$xp = xp_de_sesion();
$bloqueado = (int) ($_GET['bloqueado'] ?? 0);
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Temario | ProgFundamentos</title>
    <?php include '../../cabeza.php'; ?>
    <link rel="stylesheet" href="../../home.css">
    <link rel="stylesheet" href="temario.css">
</head>
<body>
    <div class="progress-container"><div class="progress-bar" id="scroll-bar"></div></div>
    
    <?php include '../../encabezado.php'; ?>

    <main>
        <section class="section-container page-hero">
            <h1 class="anim-on-scroll">Ruta de <span class="outline">Aprendizaje</span></h1>
            <p class="anim-on-scroll">El desglose completo de tu viaje en la programación.</p>
            <p class="xp-resumen glass-panel anim-on-scroll">
                <i class="ri-flashlight-fill" aria-hidden="true"></i>
                <?php if ($xp !== null): ?><span>Tienes <b class="code-font"><?php echo $xp; ?> XP de mapa</b>.</span><?php endif; ?>
                <span>La XP se gana resolviendo núcleos en las islas y abre los siguientes grados. Los BP de la Arena no cuentan aquí.</span>
            </p>
            <?php if (isset(XP_REQUISITO[$bloqueado]) && !grado_abierto($bloqueado, $xp)): ?>
                <p class="aviso-bloqueo" role="alert"><i class="ri-lock-2-line" aria-hidden="true"></i>
                    El <?php echo $bloqueado; ?>º Grado aún está bloqueado: necesitas <?php echo XP_REQUISITO[$bloqueado]; ?> XP de mapa.</p>
            <?php endif; ?>
        </section>

        <section class="section-container temario">

            <article class="glass-panel accordion-item anim-on-scroll">
                <div class="accordion-header" role="button" tabindex="0" aria-expanded="false">
                    <span class="grado-icono"><i class="ri-gamepad-line" aria-hidden="true"></i></span>
                    <h2>1er Grado: Lógica y Algoritmos Creativos</h2>
                    <i class="ri-add-line accordion-icon" aria-hidden="true"></i>
                </div>
                <div class="accordion-content">
                    <ul>
                        <li><span class="unidad code-font">U1</span><span><strong>Unidad 1:</strong> Introducción al Pensamiento Computacional.</span></li>
                        <li><span class="unidad code-font">U2</span><span><strong>Unidad 2:</strong> ¿Qué es un Algoritmo?</span></li>
                        <li><span class="unidad code-font">U3</span><span><strong>Unidad 3:</strong> Variables y Constantes.</span></li>
                        <li class="proyecto"><span class="unidad"><i class="ri-focus-3-line" aria-hidden="true"></i></span><span><strong>Proyecto:</strong> Calculador de Promedios.</span></li>
                    </ul>
                </div>
                <div class="grado-pie">
                    <a class="btn-action primary" href="/AppCurso/cursos/PrimerG/mapa1.php"><i class="ri-map-2-line" aria-hidden="true"></i> Ir al mapa y ganar XP</a>
                </div>
            </article>

            <?php foreach ([2 => 'ri-settings-3-line', 3 => 'ri-rocket-line'] as $grado => $icono): $g = GRADOS[$grado]; ?>
            <article class="glass-panel accordion-item anim-on-scroll">
                <div class="accordion-header" role="button" tabindex="0" aria-expanded="false">
                    <span class="grado-icono"><i class="<?php echo $icono; ?>" aria-hidden="true"></i></span>
                    <h2><?php echo "{$g['ordinal']}: {$g['nombre']}"; ?></h2>
                    <i class="ri-add-line accordion-icon" aria-hidden="true"></i>
                </div>
                <div class="accordion-content">
                    <ul>
                        <?php foreach (cargar_catalogo($grado) as $isla): ?>
                        <li><span class="unidad code-font">U<?php echo (int) $isla['id']; ?></span><span><strong><?php echo htmlspecialchars($isla['titulo']); ?>:</strong> <?php echo htmlspecialchars($isla['descripcion']); ?></span></li>
                        <?php endforeach; ?>
                    </ul>
                </div>
                <div class="grado-pie">
                    <?php echo html_requisito($grado, $xp); ?>
                    <?php if (grado_abierto($grado, $xp)): ?>
                        <a class="btn-action primary" href="<?php echo "/AppCurso/cursos/{$g['carpeta']}/{$g['mapa']}"; ?>">Ver Módulo <i class="ri-arrow-right-line" aria-hidden="true"></i></a>
                    <?php else: ?>
                        <button class="btn-info modulo-bloqueado" type="button" disabled><i class="ri-lock-2-line" aria-hidden="true"></i> Bloqueado</button>
                    <?php endif; ?>
                </div>
            </article>
            <?php endforeach; ?>
        </section>
    </main>

    <?php include '../../pie-pagina.php'; ?>
    <script src="../../home.js"></script>
    <script src="temario.js" > </script>
</body>
</html>