<?php
/**
 * Datos de la portada (home.php): catálogo, cifras de la plataforma, Top 3 y analítica del alumno.
 * Todo sale del contenido y de MySQL; si la base no responde, la página se muestra sin esas cifras.
 * Este archivo solo define funciones.
 */
require_once __DIR__ . '/api/clasificacion.php';     // jugador.php y datos_clasificacion()
require_once __DIR__ . '/cursos/PrimerG/motor/catalogo.php';

/** Vista previa para visitantes. La página la rotula siempre como ejemplo. */
const ALUMNO_EJEMPLO = [
    'ejemplo' => true,
    'grado' => 1,
    'resueltos' => 23,
    'precision' => 82,
    'sectores' => [100, 100, 100, 100, 60, 0, 0, 0, 0, 0],
    'dias' => null,
    'racha' => 5,
    'bp' => 620,
    'posicion' => 4,
    'victorias' => 11,
    'xp' => 285,
];

function datos_portada(int $usuario): array
{
    $grados = [];
    foreach (GRADOS as $numero => $info) {
        $islas = cargar_catalogo($numero);
        $grados[$numero] = $info + [
            'islas' => $islas,
            'retos' => array_sum(array_map(fn($i) => count($i['retos']), $islas)),
            'hechos' => 0,
            'hechos_isla' => [],
        ];
    }

    $datos = [
        'grados' => $grados,
        'retos' => array_sum(array_column($grados, 'retos')),
        'xp' => null,
        'en_linea' => null,
        'duelos' => null,
        'jugadores' => null,
        'top' => null,
        'alumno' => $usuario ? null : ALUMNO_EJEMPLO,
    ];

    if (!($db = abrir_bd())) {
        return $datos;
    }

    // Cada bloque falla por separado: una tabla sin migrar no deja vacía toda la portada.
    $intentar = function (callable $bloque) {
        try {
            $bloque();
        } catch (Throwable $e) {
            error_log('portada: ' . $e->getMessage());
        }
    };

    $competitivo = null;
    $intentar(function () use ($db, $usuario, &$datos, &$competitivo) {
        $ranking = datos_clasificacion($db, $usuario);
        $datos['jugadores'] = $ranking['jugadores'];
        $competitivo = $ranking['yo'];
        // El #PF sirve para retar: solo se entrega a quien tiene sesión.
        $datos['top'] = array_map(fn($j) => [
            'username' => $j['username'],
            'bp' => $j['bp'],
            'yo' => $j['yo'],
        ] + ($usuario ? ['player_id' => $j['player_id']] : []), $ranking['podio']);
    });
    $intentar(function () use ($db, &$datos) {
        $datos['en_linea'] = (int) $db->query('SELECT COUNT(*) FROM usuarios_online
            WHERE ultima_actividad >= NOW() - INTERVAL ' . SEGUNDOS_ONLINE . ' SECOND')->fetch_row()[0];
        $datos['duelos'] = (int) $db->query("SELECT COUNT(*) FROM batallas_arena WHERE estado = 'finalizada'")->fetch_row()[0];
    });

    if ($usuario) {
        $intentar(function () use ($db, $usuario, &$datos, $competitivo) {
            $datos['xp'] = xp_mapa($db, $usuario);
            $datos['alumno'] = analitica_alumno($db, $usuario, $datos['grados'], $datos['xp'], $competitivo);
        });
    }

    $db->close();
    return $datos;
}

/** Cifras del Centro de Comando. También completa el avance de cada grado en $grados. */
function analitica_alumno(mysqli $db, int $usuario, array &$grados, int $xp, ?array $competitivo): array
{
    $q = $db->prepare('SELECT grado, isla_id, COUNT(*) AS hechos, SUM(GREATEST(intentos, 1)) AS intentos
                       FROM progreso_usuario WHERE usuario_id = ? GROUP BY grado, isla_id');
    $q->execute([$usuario]);
    $resueltos = $intentos = 0;
    foreach ($q->get_result() as $f) {
        $g = (int) $f['grado'];
        if (!isset($grados[$g])) {
            continue;
        }
        $grados[$g]['hechos'] += (int) $f['hechos'];
        $grados[$g]['hechos_isla'][(int) $f['isla_id']] = (int) $f['hechos'];
        $resueltos += (int) $f['hechos'];
        $intentos += (int) $f['intentos'];
    }

    $q = $db->prepare('SELECT dia FROM actividad_diaria WHERE usuario_id = ? ORDER BY dia DESC LIMIT 400');
    $q->execute([$usuario]);
    $dias = array_column($q->get_result()->fetch_all(MYSQLI_ASSOC), 'dia');

    $actual = grado_en_curso($grados, $xp);
    $sectores = array_map(function ($isla) use ($grados, $actual) {
        $total = count($isla['retos']);
        return $total ? min(100, (int) round(($grados[$actual]['hechos_isla'][$isla['id']] ?? 0) * 100 / $total)) : 0;
    }, $grados[$actual]['islas']);

    return [
        'ejemplo' => false,
        'grado' => $actual,
        'resueltos' => $resueltos,
        // Precisión: respuestas correctas entre todos los intentos hechos en los retos resueltos.
        'precision' => $intentos ? (int) round($resueltos * 100 / $intentos) : null,
        'sectores' => $sectores,
        'dias' => $dias,
        'racha' => null,             // la calcula el navegador con su fecha local (scripts/portada.js)
        'bp' => $competitivo['bp'] ?? null,
        'posicion' => $competitivo['posicion'] ?? null,
        'victorias' => $competitivo['victorias'] ?? null,
        'xp' => $xp,
    ];
}

/** Primer grado abierto con retos pendientes: es a donde lleva "Continuar Aventura". */
function grado_en_curso(array $grados, ?int $xp): int
{
    foreach ($grados as $numero => $g) {
        if (grado_abierto($numero, $xp) && $g['hechos'] < $g['retos']) {
            return $numero;
        }
    }
    return 1;
}
