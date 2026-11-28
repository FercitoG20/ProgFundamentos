<?php
/**
 * Catálogo de islas y retos de cada grado. Los tres comparten motor, mapa y backend.
 * Única fuente de verdad del contenido: los archivos JSON de cursos/<carpeta>/contenido/
 */
const GRADOS = [
    1 => ['carpeta' => 'PrimerG',  'mapa' => 'mapa1.php', 'nucleo' => 'nucleo.php',
          'ordinal' => '1er Grado', 'nombre' => 'Núcleos de Lógica'],
    2 => ['carpeta' => 'SegundoG', 'mapa' => 'mapa2.php', 'nucleo' => 'nucleo2.php',
          'ordinal' => '2do Grado', 'nombre' => 'Estructuras y Datos'],
    3 => ['carpeta' => 'TercerG',  'mapa' => 'mapa3.php', 'nucleo' => 'nucleo3.php',
          'ordinal' => '3er Grado', 'nombre' => 'P.O.O. y Proyectos'],
];

function cargar_catalogo(int $grado = 1): array
{
    $dir   = __DIR__ . '/../../' . GRADOS[$grado]['carpeta'] . '/contenido';
    $islas = json_decode((string) file_get_contents("$dir/islas.json"), true) ?: [];

    foreach ($islas as &$isla) {
        $isla['retos'] = [];
        $archivo = sprintf('%s/isla%02d.json', $dir, $isla['id']);
        if (!is_file($archivo)) {
            continue;
        }
        $datos = json_decode((string) file_get_contents($archivo), true);
        if (!is_array($datos) || empty($datos['retos'])) {
            error_log("Catálogo: JSON inválido en $archivo");
            continue;
        }
        foreach ($datos['retos'] as $reto) {
            $isla['retos'][] = [
                'id'     => (int) $reto['id'],
                'titulo' => (string) $reto['titulo'],
                'tipo'   => (string) ($reto['tipo'] ?? ''),
            ];
        }
    }
    unset($isla);

    return $islas;
}

/** Atributos del <body> con los que el motor sabe en qué grado está. */
function atributos_grado(int $grado): string
{
    $g = GRADOS[$grado];
    $datos = ['usuario' => (int) $_SESSION['usuario_id'], 'grado' => $grado, 'mapa' => $g['mapa'],
              'nucleo' => $g['nucleo'], 'nombre' => $g['nombre']];
    $html = '';
    foreach ($datos as $clave => $valor) {
        $html .= " data-$clave=\"" . htmlspecialchars((string) $valor) . '"';
    }
    return $html;
}

/** JSON seguro para incrustar dentro de una etiqueta <script>. */
function json_para_html($dato): string
{
    return json_encode($dato, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP);
}
