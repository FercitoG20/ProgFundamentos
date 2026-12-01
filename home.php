<?php
// La sesión se abre antes de enviar HTML (encabezado.php la reutiliza).
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/datos_portada.php';
$pagina_actual = 'home';

$usuario = (int) ($_SESSION['usuario_id'] ?? 0);
$d = datos_portada($usuario);
$xp = $d['xp'];
$alumno = $d['alumno'];
$yo = perfil_jugador();

$actual = grado_en_curso($d['grados'], $xp);
$mapa = fn(int $n) => "/AppCurso/cursos/{$d['grados'][$n]['carpeta']}/{$d['grados'][$n]['mapa']}";
$registro = '/AppCurso/Navegaciones/registro/registro.php';
$acceso = '/AppCurso/Navegaciones/login/login.php';
$e = fn($v) => htmlspecialchars((string) $v);
$n = fn($v) => $v === null ? '—' : number_format($v);

// Textos de la portada; las islas, los colores y las cantidades salen del contenido real.
$fichas = [
    1 => ['titulo' => 'Lógica y Algoritmos', 'icono' => 'ri-git-branch-line', 'rotulo' => 'if → else',
          'visual' => 'Árbol de decisión con compuertas lógicas y un pulso que recorre el flujo',
          'texto' => 'Los cimientos. Estructura tus ideas y descubre cómo piensan las computadoras: secuencias, decisiones, bucles y funciones.'],
    2 => ['titulo' => 'Estructuras y Datos', 'icono' => 'ri-stack-line', 'rotulo' => 'memoria[i]',
          'visual' => 'Matriz tridimensional de bloques de memoria, una pila y un arreglo conectados',
          'texto' => 'Toma el control. Arreglos, matrices, pilas, colas, diccionarios y conjuntos, además de buscar y ordenar datos.'],
    3 => ['titulo' => 'P.O.O. y Proyectos', 'icono' => 'ri-instance-line', 'rotulo' => 'class → objeto',
          'visual' => 'Clase base con subclases, cápsulas y módulos que se ensamblan',
          'texto' => 'Construye el futuro. Clases, herencia, polimorfismo y patrones de diseño hasta armar la arquitectura de un proyecto.'],
];

$datos_js = ['top' => $d['top'], 'dias' => $alumno['dias'] ?? null];
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>ProgFundamentos | Inicio</title>
  <meta name="description" content="Aprende fundamentos de programación con micro-retos, duelos 1v1 en tiempo real y un ranking con premios.">
  <?php include __DIR__ . '/cabeza.php'; ?>
  <link rel="stylesheet" href="/AppCurso/home.css">
  <link rel="stylesheet" href="/AppCurso/estilos/rangos.css">
  <link rel="stylesheet" href="/AppCurso/estilos/podio.css">
  <link rel="stylesheet" href="/AppCurso/estilos/portada.css">
  <script type="module" src="/AppCurso/scripts/portada.js"></script>
</head>
<body class="portada">
<div class="progress-container"><div class="progress-bar" id="scroll-bar"></div></div>

<?php include __DIR__ . '/encabezado.php'; ?>

<main>
    <!-- ================= Hero ================= -->
    <section id="hero" class="pt-hero" aria-labelledby="hero-titulo">
        <div class="pt-hero-texto glass-panel anim-on-scroll">
            <span class="badge code-font">&lt; INGENIERÍA EN SOFTWARE /&gt;</span>
            <h1 id="hero-titulo">Desbloquea tu <span class="outline">Futuro Digital.</span></h1>
            <?php if ($usuario): ?>
                <p>Qué gusto verte de nuevo, <strong><?php echo $e($_SESSION['usuario_nombre'] ?? ''); ?></strong>.
                    Tu siguiente reto está en <strong><?php echo $e($fichas[$actual]['titulo']); ?></strong><?php echo $xp !== null ? " y ya suman <strong>$xp XP de mapa</strong>" : ''; ?>.</p>
                <div class="pt-acciones">
                    <a class="btn-action primary" href="<?php echo $mapa($actual); ?>">Continuar Aventura <i class="ri-rocket-line" aria-hidden="true"></i></a>
                    <a class="btn-action" href="/AppCurso/Navegaciones/estadisticas/estadisticas.php"><i class="ri-line-chart-line" aria-hidden="true"></i> Mis estadísticas</a>
                    <a class="btn-action" href="/AppCurso/Navegaciones/compilador.php"><i class="ri-code-s-slash-line" aria-hidden="true"></i> Probar el Compilador</a>
                </div>
            <?php else: ?>
                <p>Una aventura de 3 grados para convertir tu curiosidad en una carrera: resuelve micro-retos, reta a otros en vivo y mide cuánto dominas el código.</p>
                <div class="pt-acciones">
                    <a class="btn-action primary" href="<?php echo $registro; ?>">Crear Cuenta Gratis <i class="ri-rocket-line" aria-hidden="true"></i></a>
                    <a class="btn-action" href="<?php echo $acceso; ?>"><i class="ri-login-box-line" aria-hidden="true"></i> Ya tengo cuenta</a>
                    <a class="btn-action" href="/AppCurso/Navegaciones/compilador.php"><i class="ri-code-s-slash-line" aria-hidden="true"></i> Probar el Compilador</a>
                </div>
            <?php endif; ?>
            <a class="pt-bajar scroll-to" href="#cursos"><i class="ri-arrow-down-line" aria-hidden="true"></i> Explorar la ruta</a>
        </div>

        <div class="pt-terminal glass-panel anim-on-scroll">
            <header>
                <span class="pt-puntos" aria-hidden="true"><i></i><i></i><i></i></span>
                <strong class="code-font">duelo_en_vivo.js</strong>
                <?php /* El estado lo actualiza scripts/portada.js con el mismo aviso que la barra. */ ?>
                <span id="pt-red" class="pt-red code-font" role="status">Online</span>
            </header>

            <figure class="pt-codigo">
                <figcaption><i class="ri-sword-line" aria-hidden="true"></i> Vista previa de un reto
                    <?php if ($d['en_linea'] !== null): ?><em class="pt-vivo"><?php echo $n($d['en_linea']); ?> en línea</em><?php endif; ?></figcaption>
<pre class="code-font" tabindex="0" aria-label="Código de ejemplo en JavaScript"><code><span class="c">// Reto: ¿cuántos números pares hay?</span>
<span class="k">function</span> <span class="f">contarPares</span>(numeros) {
  <span class="k">let</span> pares = <span class="n">0</span>;
  <span class="k">for</span> (<span class="k">const</span> n <span class="k">of</span> numeros) {
    <span class="k">if</span> (n % <span class="n">2</span> === <span class="n">0</span>) pares++;
  }
  <span class="k">return</span> pares;
}

console.<span class="f">log</span>(<span class="f">contarPares</span>([<span class="n">4</span>, <span class="n">7</span>, <span class="n">10</span>, <span class="n">3</span>]));</code></pre>
                <p class="code-font"><span aria-hidden="true">›</span> Salida: <b>2</b></p>
            </figure>

            <ul class="pt-grados" aria-label="Los 3 grados">
                <?php foreach ($d['grados'] as $numero => $g):
                    $medible = $usuario && $xp !== null;
                    $avance = $medible && $g['retos'] ? (int) floor($g['hechos'] * 100 / $g['retos']) : 0;
                    $abierto = grado_abierto($numero, $xp); ?>
                    <li class="grado-<?php echo $numero; ?>">
                        <p><span><i class="<?php echo $abierto ? $fichas[$numero]['icono'] : 'ri-lock-2-line'; ?>" aria-hidden="true"></i><?php echo $e($g['ordinal']); ?></span>
                            <b class="code-font"><?php echo $medible ? "$avance%" : ($abierto ? "{$g['retos']} retos" : XP_REQUISITO[$numero] . ' XP'); ?></b></p>
                        <div class="requisito-barra" role="progressbar" aria-label="Progreso en <?php echo $e($g['ordinal']); ?>" aria-valuemin="0" aria-valuemax="100" aria-valuenow="<?php echo $avance; ?>"><span style="width: <?php echo $avance; ?>%"></span></div>
                    </li>
                <?php endforeach; ?>
            </ul>

            <footer>
                <a class="btn-action" href="/AppCurso/Navegaciones/compilador.php"><i class="ri-terminal-box-line" aria-hidden="true"></i> Abrir compilador</a>
                <?php if ($usuario): ?>
                    <button type="button" class="btn-action primary" data-abrir-arena><i class="ri-sword-line" aria-hidden="true"></i> Ir a la Arena</button>
                <?php else: ?>
                    <a class="btn-action primary scroll-to" href="#arena"><i class="ri-sword-line" aria-hidden="true"></i> Ver la Arena</a>
                <?php endif; ?>
            </footer>
        </div>

        <ul class="pt-metricas" aria-label="Cifras de la plataforma">
            <li class="glass-panel anim-on-scroll">
                <i class="ri-puzzle-2-line" aria-hidden="true"></i>
                <b class="code-font" data-contar="<?php echo $d['retos']; ?>"><?php echo $d['retos']; ?></b>
                <span>Micro-retos</span>
                <small>en <?php echo array_sum(array_map(fn($g) => count($g['islas']), $d['grados'])); ?> islas temáticas</small>
            </li>
            <li class="glass-panel anim-on-scroll">
                <i class="ri-graduation-cap-line" aria-hidden="true"></i>
                <b class="code-font" data-contar="<?php echo count($d['grados']); ?>"><?php echo count($d['grados']); ?></b>
                <span>Grados</span>
                <small>de la lógica a la P.O.O.</small>
            </li>
            <li class="glass-panel anim-on-scroll">
                <i class="ri-sword-line" aria-hidden="true"></i>
                <b class="code-font">1v1</b>
                <span>Duelos en tiempo real</span>
                <small><?php if ($d['en_linea'] !== null): ?>
                    <em class="pt-vivo"><?php echo $n($d['en_linea']); ?> en línea</em> · <?php echo $n($d['duelos']) . ($d['duelos'] === 1 ? ' duelo jugado' : ' duelos jugados'); ?>
                <?php else: ?>retos generados con IA<?php endif; ?></small>
            </li>
            <li class="glass-panel anim-on-scroll">
                <i class="ri-sparkling-2-line" aria-hidden="true"></i>
                <b class="code-font" data-contar="<?php echo count(LICENCIAS); ?>"><?php echo count(LICENCIAS); ?></b>
                <span>Licencias IA</span>
                <small>canjeables con tus BP</small>
            </li>
        </ul>
    </section>

    <!-- ================= Ruta de Aprendizaje ================= -->
    <section id="cursos" class="section-container" aria-labelledby="ruta-titulo">
        <header class="pt-cabeza anim-on-scroll">
            <h2 id="ruta-titulo" class="section-title">Ruta de <span class="outline">Aprendizaje</span></h2>
            <p>Tres grados, diez islas cada uno. La XP de mapa que ganas resolviendo núcleos abre el siguiente.</p>
        </header>

        <div class="services-grid">
            <?php foreach ($d['grados'] as $numero => $g):
                $ficha = $fichas[$numero];
                $abierto = grado_abierto($numero, $xp);
                $avance = $g['retos'] ? (int) floor($g['hechos'] * 100 / $g['retos']) : 0; ?>
            <article class="course-card glass-panel anim-on-scroll">
                <div class="card-visual grado-<?php echo $numero; ?>" data-visual="<?php echo $numero; ?>" role="img" aria-label="<?php echo $e($ficha['visual']); ?>">
                    <canvas aria-hidden="true"></canvas>
                    <i class="<?php echo $ficha['icono']; ?>" aria-hidden="true"></i>
                    <span class="code-font" aria-hidden="true"><?php echo $e($ficha['rotulo']); ?></span>
                </div>
                <div class="card-content">
                    <span class="card-year code-font"><?php echo $e(mb_strtoupper($g['ordinal'])); ?></span>
                    <h3><?php echo $e($ficha['titulo']); ?></h3>
                    <p><?php echo $e($ficha['texto']); ?></p>

                    <h4 class="pt-subtitulo code-font">Sus <?php echo count($g['islas']); ?> islas · <?php echo $g['retos']; ?> retos</h4>
                    <ol class="pt-islas">
                        <?php foreach ($g['islas'] as $isla):
                            $completa = $isla['retos'] && ($g['hechos_isla'][$isla['id']] ?? 0) >= count($isla['retos']); ?>
                            <li class="<?php echo $completa ? 'completa' : ''; ?>" style="--isla: <?php echo $e($isla['color'] ?? 'var(--accent)'); ?>">
                                <b class="code-font"><?php echo (int) $isla['id']; ?></b><span><?php echo $e($isla['titulo']); ?></span>
                                <?php if ($completa): ?><i class="ri-check-line" aria-label="Completada"></i><?php endif; ?>
                            </li>
                        <?php endforeach; ?>
                    </ol>

                    <?php if ($usuario && $xp !== null): ?>
                        <div class="pt-avance">
                            <p><span>Tu progreso</span><b class="code-font"><?php echo "{$g['hechos']}/{$g['retos']} · $avance%"; ?></b></p>
                            <div class="requisito-barra" role="progressbar" aria-label="Progreso en <?php echo $e($g['ordinal']); ?>" aria-valuemin="0" aria-valuemax="100" aria-valuenow="<?php echo $avance; ?>"><span style="width: <?php echo $avance; ?>%"></span></div>
                        </div>
                    <?php endif; ?>

                    <?php if (isset(XP_REQUISITO[$numero])): ?>
                        <?php echo html_requisito($numero, $xp); ?>
                    <?php else: ?>
                        <div class="requisito abierto"><p><i class="ri-lock-unlock-line" aria-hidden="true"></i><span>Abierto desde el inicio · sin requisito de XP</span></p></div>
                    <?php endif; ?>

                    <?php if ($abierto): ?>
                        <a class="btn-info" href="<?php echo $mapa($numero); ?>">Ver Módulo <i class="ri-arrow-right-line" aria-hidden="true"></i></a>
                    <?php else: ?>
                        <button class="btn-info" type="button" disabled><i class="ri-lock-2-line" aria-hidden="true"></i> Bloqueado</button>
                    <?php endif; ?>
                </div>
            </article>
            <?php endforeach; ?>
        </div>
    </section>

    <!-- ================= Arena 1v1 y Ranking 3D ================= -->
    <section id="arena" class="section-container" aria-labelledby="arena-titulo">
        <header class="pt-cabeza anim-on-scroll">
            <h2 id="arena-titulo" class="section-title">Arena 1v1 &amp; <span class="outline">Ranking 3D</span></h2>
            <p>Lo que aprendes se pone a prueba en vivo. Cada duelo suma Puntos de Batalla (BP).</p>
        </header>

        <div class="pt-division">
            <div class="pt-arena glass-panel anim-on-scroll">
                <h3><i class="ri-sword-fill" aria-hidden="true"></i> Cómo se juega una batalla</h3>
                <ol class="pt-pasos">
                    <li><i class="ri-user-search-line" aria-hidden="true"></i><div><strong>Reta a alguien en línea</strong>
                        <span>Búscalo por su <b class="code-font">@username</b> o su <b class="code-font">#PF-XXXX</b> y envía la invitación.</span></div></li>
                    <li><i class="ri-robot-2-line" aria-hidden="true"></i><div><strong><?php echo TOTAL_RETOS; ?> retos con IA en <?php echo DURACION_SEGUNDOS; ?> segundos</strong>
                        <span>La IA genera los retos para ambos; si no responde a tiempo, entra el banco local.</span></div></li>
                    <li><i class="ri-eye-off-line" aria-hidden="true"></i><div><strong>Niebla de guerra</strong>
                        <span>Ves cuánto avanza tu rival, pero no sus respuestas. El servidor califica y mide el tiempo.</span></div></li>
                </ol>

                <dl class="pt-premios" aria-label="Puntos de Batalla por resultado">
                    <div class="victoria"><dt>Victoria</dt><dd class="code-font">+<?php echo BP_ARENA['victoria']; ?> BP</dd></div>
                    <div><dt>Empate</dt><dd class="code-font">+<?php echo BP_ARENA['empate']; ?> BP</dd></div>
                    <div><dt>Participar</dt><dd class="code-font">+<?php echo BP_ARENA['derrota']; ?> BP</dd></div>
                </dl>

                <h3><i class="ri-gift-2-fill" aria-hidden="true"></i> Recompensas canjeables</h3>
                <ul class="pt-licencias">
                    <?php foreach (LICENCIAS as $clave => $l): ?>
                        <li class="<?php echo $clave; ?>">
                            <i class="<?php echo $l['icono']; ?>" aria-hidden="true"></i>
                            <div><strong><?php echo $e($l['nombre']); ?></strong><small><?php echo $e($l['proveedor']); ?></small></div>
                            <b class="code-font"><?php echo number_format($l['costo']); ?> BP</b>
                        </li>
                    <?php endforeach; ?>
                </ul>
                <p class="pt-nota">Solo se canjea con BP (la XP de mapa no cuenta). Cada canje genera un folio y queda pendiente de entrega.</p>

                <div class="pt-acciones">
                    <?php if ($usuario): ?>
                        <button type="button" class="btn-action primary" data-abrir-arena><i class="ri-sword-line" aria-hidden="true"></i> Entrar a la Arena</button>
                    <?php else: ?>
                        <a class="btn-action primary" href="<?php echo $registro; ?>"><i class="ri-sword-line" aria-hidden="true"></i> Quiero competir</a>
                    <?php endif; ?>
                </div>
            </div>

            <div class="pt-ranking glass-panel anim-on-scroll">
                <header>
                    <h3><i class="ri-trophy-fill" aria-hidden="true"></i> Podio global</h3>
                    <span class="code-font"><?php echo $d['jugadores'] === null ? 'sin conexión con el ranking'
                        : $n($d['jugadores']) . ($d['jugadores'] === 1 ? ' jugador' : ' jugadores'); ?></span>
                </header>
                <div id="podio" class="podio">
                    <canvas id="podio-canvas" aria-hidden="true"></canvas>
                    <ol id="podio-nombres" class="podio-nombres" aria-label="Los tres primeros lugares"></ol>
                </div>
                <footer>
                    <?php if ($usuario): ?>
                        <a class="btn-action" href="/AppCurso/clasificacion.php">Ver clasificación y bóveda <i class="ri-arrow-right-line" aria-hidden="true"></i></a>
                    <?php else: ?>
                        <a class="btn-action" href="<?php echo $acceso; ?>">Inicia sesión para ver la tabla completa <i class="ri-arrow-right-line" aria-hidden="true"></i></a>
                    <?php endif; ?>
                </footer>
            </div>
        </div>
    </section>

    <!-- ================= Analítica del estudiante ================= -->
    <section id="analitica" class="section-container" aria-labelledby="analitica-titulo">
        <header class="pt-cabeza anim-on-scroll">
            <h2 id="analitica-titulo" class="section-title">Tu <span class="outline">Centro de Comando</span></h2>
            <p>No contamos horas frente a la pantalla: medimos lo que de verdad resuelves.</p>
        </header>

        <div class="pt-division analitica">
            <ul class="pt-medidas">
                <li class="glass-panel anim-on-scroll"><i class="ri-map-2-line" aria-hidden="true"></i><div><h3>Progreso por sector</h3>
                    <p>Cada isla es un sector. Avanza solo cuando tu respuesta es correcta, y los retos van en orden.</p></div></li>
                <li class="glass-panel anim-on-scroll"><i class="ri-focus-3-line" aria-hidden="true"></i><div><h3>Precisión</h3>
                    <p>Retos resueltos entre intentos usados. Acertar a la primera además suma <?php echo XP_POR_RETO + XP_PRIMER_INTENTO; ?> XP en lugar de <?php echo XP_POR_RETO; ?>.</p></div></li>
                <li class="glass-panel anim-on-scroll"><i class="ri-fire-line" aria-hidden="true"></i><div><h3>Racha diaria</h3>
                    <p>Días seguidos resolviendo retos. Se mantiene viva si tu última actividad fue ayer.</p></div></li>
                <li class="glass-panel anim-on-scroll"><i class="ri-shield-star-line" aria-hidden="true"></i><div><h3>Rango competitivo</h3>
                    <p>De <?php echo implode(' a ', [RANGOS[count(RANGOS) - 1]['nombre'], RANGOS[0]['nombre']]); ?> según tus BP, con tu posición en la clasificación global.</p></div></li>
            </ul>

            <div class="pt-comando glass-panel anim-on-scroll">
                <header>
                    <span class="pt-puntos" aria-hidden="true"><i></i><i></i><i></i></span>
                    <strong class="code-font">centro_de_comando</strong>
                    <?php if ($alumno): ?>
                        <span class="badge code-font"><?php echo $alumno['ejemplo'] ? 'VISTA DE EJEMPLO' : 'TUS DATOS'; ?></span>
                    <?php endif; ?>
                </header>

                <?php if (!$alumno): ?>
                    <p class="pt-sin-datos">No pudimos leer tus estadísticas en este momento.</p>
                <?php else:
                    $rango = $alumno['bp'] === null ? null : rango_de($alumno['bp']);
                    $sector = $d['grados'][$alumno['grado']]; ?>
                    <div class="pt-kpis">
                        <div class="pt-kpi">
                            <h4>Racha diaria</h4>
                            <p class="pt-cifra code-font"><i class="ri-fire-fill" aria-hidden="true"></i><b id="racha-dias"><?php echo $alumno['racha'] ?? '—'; ?></b><small>días</small></p>
                            <ol id="racha-semana" class="pt-semana" aria-label="Actividad de los últimos 7 días" data-ejemplo="<?php echo (int) $alumno['racha']; ?>"></ol>
                        </div>
                        <div class="pt-kpi">
                            <h4>Precisión</h4>
                            <div class="pt-anillo" style="--valor: <?php echo (int) $alumno['precision']; ?>">
                                <b class="code-font"><?php echo $alumno['precision'] === null ? '—' : $alumno['precision'] . '%'; ?></b>
                            </div>
                            <small><?php echo $n($alumno['resueltos']) . ($alumno['resueltos'] === 1 ? ' reto resuelto' : ' retos resueltos'); ?></small>
                        </div>
                        <div class="pt-kpi">
                            <h4>Rango competitivo</h4>
                            <?php if ($rango): ?>
                                <span class="insignia <?php echo $rango['clave']; ?>"><i class="ri-shield-star-fill" aria-hidden="true"></i><?php echo $rango['nombre']; ?></span>
                                <p class="pt-cifra code-font"><b><?php echo $n($alumno['bp']); ?></b><small>BP</small></p>
                                <small>#<?php echo $n($alumno['posicion']); ?> global · <?php echo $n($alumno['victorias']) . ($alumno['victorias'] === 1 ? ' victoria' : ' victorias'); ?></small>
                            <?php else: ?>
                                <p class="pt-cifra code-font"><b>—</b></p>
                                <small>No disponible</small>
                            <?php endif; ?>
                        </div>
                    </div>

                    <div class="pt-sectores">
                        <h4><span>Progreso por sector · <?php echo $e($sector['ordinal']); ?></span><b class="code-font"><?php echo $n($alumno['xp']); ?> XP</b></h4>
                        <ol>
                            <?php foreach ($sector['islas'] as $i => $isla): $valor = $alumno['sectores'][$i] ?? 0; ?>
                                <li title="<?php echo $e($isla['titulo']) . ": $valor%"; ?>" aria-label="<?php echo $e($isla['titulo']) . ": $valor%"; ?>">
                                    <span class="pt-barra"><span style="height: <?php echo $valor; ?>%"></span></span>
                                    <small class="code-font" aria-hidden="true"><?php echo $e($isla['corto'] ?? $isla['id']); ?></small>
                                </li>
                            <?php endforeach; ?>
                        </ol>
                    </div>
                <?php endif; ?>

                <footer>
                    <?php if ($usuario): ?>
                        <a class="btn-action primary" href="/AppCurso/Navegaciones/estadisticas/estadisticas.php">Abrir mi Centro de Comando <i class="ri-arrow-right-line" aria-hidden="true"></i></a>
                    <?php else: ?>
                        <a class="btn-action primary" href="<?php echo $registro; ?>">Medir mi avance <i class="ri-arrow-right-line" aria-hidden="true"></i></a>
                    <?php endif; ?>
                </footer>
            </div>
        </div>
    </section>

    <!-- ================= Cierre ================= -->
    <section class="section-container" aria-labelledby="cta-titulo">
        <div class="pt-cierre glass-panel anim-on-scroll">
            <div>
                <?php if ($usuario): ?>
                    <h2 id="cta-titulo">Tu identidad ya está <span class="outline">en la Arena.</span></h2>
                    <p>Comparte tu <b class="code-font">@username</b> y tu <b class="code-font">#PF-XXXX</b> para que te reten, y sube en la clasificación.</p>
                    <div class="pt-acciones">
                        <a class="btn-action primary" href="<?php echo $mapa($actual); ?>">Continuar Aventura <i class="ri-rocket-line" aria-hidden="true"></i></a>
                        <a class="btn-action" href="/AppCurso/clasificacion.php"><i class="ri-trophy-line" aria-hidden="true"></i> Ver ranking</a>
                    </div>
                <?php else: ?>
                    <h2 id="cta-titulo">Elige tu <span class="outline">@username</span> y empieza a competir.</h2>
                    <p>Al registrarte recibes un ID de jugador <b class="code-font">#PF-XXXX</b> único. Con los dos te encuentran en la Arena.</p>
                    <div class="pt-acciones">
                        <a class="btn-action primary" href="<?php echo $registro; ?>">Crear Cuenta Gratis <i class="ri-arrow-right-line" aria-hidden="true"></i></a>
                        <a class="btn-action" href="<?php echo $acceso; ?>">Ya tengo cuenta</a>
                    </div>
                <?php endif; ?>
            </div>
            <div class="pt-credencial">
                <img src="/AppCurso/imagenes/iconos/icon-192.png" alt="" width="64" height="64" loading="lazy">
                <small class="code-font"><?php echo $yo ? 'TU CREDENCIAL' : 'ASÍ SE VERÁ TU CREDENCIAL'; ?></small>
                <strong><?php echo $yo ? $e('@' . $yo['username']) : '@tu_usuario'; ?></strong>
                <b class="code-font"><?php echo $yo ? $e($yo['player_id']) : '#PF-XXXX'; ?></b>
                <?php if ($yo): ?>
                    <button type="button" class="btn-action" data-copiar="<?php echo $e("@{$yo['username']} {$yo['player_id']}"); ?>">
                        <i class="ri-file-copy-line" aria-hidden="true"></i> Copiar mi ID
                    </button>
                <?php endif; ?>
            </div>
        </div>
    </section>
</main>

<?php include __DIR__ . '/pie-pagina.php'; ?>

<script type="application/json" id="portada-datos"><?php echo json_para_html($datos_js); ?></script>
<script src="/AppCurso/home.js"></script>
</body>
</html>
