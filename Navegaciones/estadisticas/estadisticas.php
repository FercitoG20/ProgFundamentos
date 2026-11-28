<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if (!isset($_SESSION['usuario_id'])) {
    header("Location: /AppCurso/Navegaciones/login/login.php");
    exit();
}

$pagina_actual = 'estadisticas';

include '../../conexion.php';
// Mismo cálculo de posición, BP, XP y rango que la Clasificación y los candados de grado.
require_once __DIR__ . '/../../api/clasificacion.php';
require_once __DIR__ . '/../../cursos/PrimerG/motor/catalogo.php';

$total_completados = 0;
$promedio_intentos = 0;

// Totales reales de cada grado según su catálogo de contenido.
$grados = [];
foreach (GRADOS as $numero => $info) {
    $islas = cargar_catalogo($numero);
    $grados[$numero] = $info + [
        'islas' => count($islas),
        'niveles' => array_sum(array_map(fn($i) => count($i['retos']), $islas)),
        'retos_por_isla' => array_combine(array_column($islas, 'id'), array_map(fn($i) => count($i['retos']), $islas)),
        'hechos' => 0, 'islas_completas' => 0, 'xp' => 0,
    ];
}
$total_juegos_global = array_sum(array_column($grados, 'niveles'));
$porcentaje_global = 0;
$porcentaje = fn(int $hechos, int $total) => $total ? min(100, (int) round($hechos * 100 / $total)) : 0;

$nombres_juegos = [];
$intentos_juegos = [];
$nombres_islas = [];
$conteo_islas = [];
$actividad_reciente = [];
$error_db = null;
$competitivo = null;   // posición, BP, victorias y rango de Arena
$xp_total = null;
$total_jugadores = 0;

if (isset($conexion)) {
    $usuario_id = intval($_SESSION['usuario_id']);

    try {
        $conexion->set_charset('utf8mb4');
        $xp_grados = xp_por_grado($conexion, $usuario_id);
        $xp_total = array_sum($xp_grados);
        foreach ($xp_grados as $numero => $xp) {
            $grados[$numero]['xp'] = $xp;
        }
        $ranking = datos_clasificacion($conexion, $usuario_id);
        $competitivo = $ranking['yo'];
        $total_jugadores = $ranking['jugadores'];
    } catch (Throwable $e) {
        error_log('estadisticas: ' . $e->getMessage());
    }
    
    $query_stats = "SELECT COUNT(*) as total, AVG(intentos) as promedio FROM progreso_usuario WHERE usuario_id = $usuario_id";
    $res_stats = mysqli_query($conexion, $query_stats);
    if($res_stats && $row = mysqli_fetch_assoc($res_stats)) {
        $total_completados = $row['total'];
        $promedio_intentos = round($row['promedio'] ?? 0, 1);
        
        $porcentaje_global = $porcentaje((int) $total_completados, $total_juegos_global);
    }

    $res_grados = mysqli_query($conexion, "SELECT grado, isla_id, COUNT(*) AS hechos FROM progreso_usuario WHERE usuario_id = $usuario_id GROUP BY grado, isla_id");
    while ($res_grados && $row = mysqli_fetch_assoc($res_grados)) {
        $numero = (int) $row['grado'];
        if (!isset($grados[$numero])) {
            continue;
        }
        $grados[$numero]['hechos'] += (int) $row['hechos'];
        $en_isla = $grados[$numero]['retos_por_isla'][(int) $row['isla_id']] ?? 0;
        if ($en_isla && (int) $row['hechos'] >= $en_isla) {
            $grados[$numero]['islas_completas']++;
        }
    }

    // Las 10 misiones más recientes, mostradas de la más antigua a la más nueva.
    $query_grafica1 = "SELECT nombre_juego, intentos FROM (SELECT id, nombre_juego, intentos, fecha_completado FROM progreso_usuario
        WHERE usuario_id = $usuario_id ORDER BY fecha_completado DESC, id DESC LIMIT 10) ultimas ORDER BY fecha_completado ASC, id ASC";
    $res_grafica1 = mysqli_query($conexion, $query_grafica1);
    if($res_grafica1) {
        while($row = mysqli_fetch_assoc($res_grafica1)) {
            $nombres_juegos[] = $row['nombre_juego'];
            $intentos_juegos[] = $row['intentos'];
        }
    }

    $query_grafica2 = "SELECT nombre_isla, COUNT(*) as cantidad FROM progreso_usuario WHERE usuario_id = $usuario_id GROUP BY nombre_isla";
    $res_grafica2 = mysqli_query($conexion, $query_grafica2);
    if($res_grafica2) {
        while($row = mysqli_fetch_assoc($res_grafica2)) {
            $nombres_islas[] = $row['nombre_isla'];
            $conteo_islas[] = $row['cantidad'];
        }
    }

    $query_recientes = "SELECT nombre_juego, nombre_isla, grado, intentos, fecha_completado FROM progreso_usuario WHERE usuario_id = $usuario_id ORDER BY fecha_completado DESC LIMIT 5";
    $res_recientes = mysqli_query($conexion, $query_recientes);
    if($res_recientes) {
        while($row = mysqli_fetch_assoc($res_recientes)) {
            $actividad_reciente[] = $row;
        }
    }
} else {
    $error_db = "Error crítico: No se encontró la conexión a la base de datos.";
}

// Con avance en un solo grado la dona se reparte por islas; con varios, por grado (30 islas no caben).
$con_avance = array_filter($grados, fn($g) => $g['hechos'] > 0);
$dona_por_grado = count($con_avance) > 1;
if ($dona_por_grado) {
    $nombres_islas = array_values(array_map(fn($g) => "{$g['ordinal']} · {$g['nombre']}", $con_avance));
    $conteo_islas = array_values(array_column($con_avance, 'hechos'));
}
?>

<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ProgFundamentos | Mis Estadísticas</title>
    <?php include '../../cabeza.php'; ?>
    <link rel="stylesheet" href="../../home.css">
    <link rel="stylesheet" href="/AppCurso/estilos/rangos.css">
    <link rel="stylesheet" href="estadisticas.css">
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body class="estadisticas">
    
    <?php include '../../encabezado.php'; ?>

    <main class="dashboard-wrapper">
        <div class="dashboard-header">
            <h1 class="dashboard-title">Centro de <span class="highlight">Comando</span></h1>
            <p>Monitorea tu evolución, analiza tus intentos y domina el código.</p>
        </div>
        
        <?php if($error_db): ?>
            <div class="glass-panel error-db">
                <i class="ri-error-warning-line" aria-hidden="true"></i>
                <strong><?php echo $error_db; ?></strong>
            </div>
        <?php else: ?>
            
            <div class="progress-section glass-panel">
                <div class="progress-info">
                    <h3>Progreso Global (Todos los Cursos)</h3>
                    <span class="global"><?php echo $porcentaje_global; ?>%</span>
                </div>
                <div class="progress-track">
                    <div class="progress-fill global" style="width: <?php echo $porcentaje_global; ?>%;"></div>
                </div>
            </div>

            <section class="grados-grid" aria-label="Progreso por grado">
                <?php foreach ($grados as $numero => $g): $avance = $porcentaje($g['hechos'], $g['niveles']);
                    $abierto = grado_abierto($numero, $xp_total); ?>
                    <a class="grado-card glass-panel<?php echo $abierto ? '' : ' bloqueado'; ?>"
                       href="<?php echo $abierto ? "/AppCurso/cursos/{$g['carpeta']}/{$g['mapa']}" : "/AppCurso/Navegaciones/temario/temario.php?bloqueado=$numero"; ?>">
                        <p class="grado-ordinal code-font"><i class="<?php echo $abierto ? 'ri-map-2-line' : 'ri-lock-2-line'; ?>" aria-hidden="true"></i><?php echo $g['ordinal']; ?></p>
                        <h3><?php echo $g['nombre']; ?></h3>
                        <div class="progress-info"><small><?php echo "{$g['hechos']}/{$g['niveles']} niveles · {$g['islas_completas']}/{$g['islas']} islas"; ?></small><span><?php echo $avance; ?>%</span></div>
                        <div class="progress-track"><div class="progress-fill" style="width: <?php echo $avance; ?>%;"></div></div>
                        <p class="grado-xp"><b class="code-font"><?php echo number_format($g['xp']); ?> XP</b><?php echo $abierto ? '' : ' · se abre con ' . XP_REQUISITO[$numero] . ' XP de mapa'; ?></p>
                    </a>
                <?php endforeach; ?>
            </section>

            <div class="kpi-grid">
                <div class="kpi-card glass-panel">
                    <div class="kpi-icon"><i class="ri-trophy-fill"></i></div>
                    <div class="kpi-data">
                        <h4>Niveles Superados</h4>
                        <h2><?php echo $total_completados; ?></h2>
                    </div>
                </div>
                <div class="kpi-card glass-panel">
                    <div class="kpi-icon azul"><i class="ri-focus-3-line"></i></div>
                    <div class="kpi-data">
                        <h4>Promedio de Intentos</h4>
                        <h2><?php echo $promedio_intentos; ?></h2>
                    </div>
                </div>
                <div class="kpi-card glass-panel">
                    <div class="kpi-icon ambar"><i class="ri-medal-fill"></i></div>
                    <div class="kpi-data">
                        <h4>Rango Académico</h4>
                        <h2><?php echo ($total_completados > 10) ? 'Programador' : 'Novato'; ?></h2>
                    </div>
                </div>
            </div>

            <section class="competitivo" aria-labelledby="competitivo-titulo">
                <h3 id="competitivo-titulo"><i class="ri-sword-fill" aria-hidden="true"></i> Perfil Competitivo</h3>
                <div class="kpi-grid competitivo-grid">
                    <a class="kpi-card glass-panel" href="/AppCurso/clasificacion.php">
                        <div class="kpi-icon azul"><i class="ri-global-line" aria-hidden="true"></i></div>
                        <div class="kpi-data">
                            <h4>Clasificación Global</h4>
                            <h2><?php echo $competitivo ? '#' . number_format($competitivo['posicion']) . ' <small>Global</small>' : '—'; ?></h2>
                            <p><?php echo $competitivo ? 'de ' . number_format($total_jugadores) . ($total_jugadores === 1 ? ' jugador' : ' jugadores') : 'No disponible'; ?>
                                <span class="ver-ranking">Ver ranking <i class="ri-arrow-right-line" aria-hidden="true"></i></span></p>
                        </div>
                    </a>
                    <div class="kpi-card glass-panel">
                        <div class="kpi-icon"><i class="ri-flashlight-fill" aria-hidden="true"></i></div>
                        <div class="kpi-data">
                            <h4>XP de Mapa</h4>
                            <h2><?php echo $xp_total !== null ? number_format($xp_total) . ' <small>XP</small>' : '—'; ?></h2>
                            <p>Suma de los tres grados</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel">
                        <div class="kpi-icon ambar"><i class="ri-copper-coin-fill" aria-hidden="true"></i></div>
                        <div class="kpi-data">
                            <h4>Puntos de Batalla</h4>
                            <h2><?php echo $competitivo ? number_format($competitivo['bp']) . ' <small>BP</small>' : '—'; ?></h2>
                            <p>Saldo de Arena 1v1</p>
                        </div>
                    </div>
                    <?php $rango = $competitivo ? rango_de($competitivo['bp']) : null; ?>
                    <div class="kpi-card glass-panel">
                        <div class="kpi-icon rango <?php echo $rango['clave'] ?? ''; ?>"><i class="<?php echo ($rango['clave'] ?? '') === 'diamante' ? 'ri-vip-diamond-fill' : 'ri-shield-star-fill'; ?>" aria-hidden="true"></i></div>
                        <div class="kpi-data">
                            <h4>Rango de Arena</h4>
                            <?php if ($rango): ?>
                                <h2><span class="insignia <?php echo $rango['clave']; ?>"><?php echo $rango['nombre']; ?></span></h2>
                                <p><?php echo number_format($competitivo['victorias']) . ($competitivo['victorias'] === 1 ? ' victoria' : ' victorias'); ?></p>
                            <?php else: ?>
                                <h2>—</h2>
                                <p>No disponible</p>
                            <?php endif; ?>
                        </div>
                    </div>
                </div>
            </section>

            <?php if($total_completados > 0): ?>
                <div class="charts-grid">
                    <div class="chart-container glass-panel">
                        <h3>Evolución de Intentos</h3>
                        <div class="line-wrapper">
                            <canvas id="lineChart"></canvas>
                        </div>
                    </div>
                    <div class="chart-container glass-panel">
                        <h3>Misiones por <?php echo $dona_por_grado ? 'Grado' : 'Sector'; ?></h3>
                        <div class="doughnut-wrapper">
                            <canvas id="doughnutChart"></canvas>
                        </div>
                    </div>
                </div>

                <div class="activity-section glass-panel">
                    <h3><i class="ri-history-line"></i> Últimas Operaciones</h3>
                    <div class="table-responsive">
                        <table class="activity-table">
                            <thead>
                                <tr>
                                    <th>Misión</th>
                                    <th>Sector</th>
                                    <th>Intentos</th>
                                    <th>Fecha de Registro</th>
                                </tr>
                            </thead>
                            <tbody>
                                <?php foreach($actividad_reciente as $fila): ?>
                                    <tr>
                                        <td><strong><?php echo htmlspecialchars($fila['nombre_juego']); ?></strong></td>
                                        <td><?php echo htmlspecialchars($fila['nombre_isla']); ?></td>
                                        <td><span class="badge code-font"><?php echo $fila['intentos']; ?></span></td>
                                        <td class="code-font txt-muted"><?php echo date('d/m/Y H:i', strtotime($fila['fecha_completado'])); ?></td>
                                    </tr>
                                <?php endforeach; ?>
                            </tbody>
                        </table>
                    </div>
                </div>
            <?php else: ?>
                <div class="empty-state glass-panel">
                    <i class="ri-space-ship-line"></i>
                    <h2>Tu viaje apenas comienza</h2>
                    <p>Aún no has completado ninguna misión. ¡Ve al mapa y escribe tu primera línea de código!</p>
                </div>
            <?php endif; ?>

        <?php endif; ?>
    </main>

    <?php include '../../pie-pagina.php'; ?>

    <script>
        const chartData = {
            nombresJuegos: <?php echo json_encode($nombres_juegos); ?>,
            intentosJuegos: <?php echo json_encode($intentos_juegos); ?>,
            nombresIslas: <?php echo json_encode($nombres_islas); ?>,
            conteoIslas: <?php echo json_encode($conteo_islas); ?>
        };
    </script>
    <script src="estadisticas.js"></script>
</body>
</html>