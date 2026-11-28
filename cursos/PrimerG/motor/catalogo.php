<?php
/**
 * Catálogo de islas y retos del Primer Grado.
 * Única fuente de verdad: los archivos JSON de ../contenido/
 */
function cargar_catalogo(): array
{
    $dir   = __DIR__ . '/../contenido';
    $islas = json_decode((string) file_get_contents("$dir/islas.json"), true) ?: [];

    foreach ($islas as &$isla) {
        $isla['retos'] = [];
        $archivo = sprintf('%s/isla%02d.json', $dir, $isla['id']);
        if (!is_file($archivo)) {
            continue;
        }
        $datos = json_decode((string) file_get_contents($archivo), true);
        if (!is_array($datos) || empty($datos['retos'])) {
            error_log("Núcleos de Lógica: JSON inválido en $archivo");
            continue;
        }
        foreach ($datos['retos'] as $reto) {
            $isla['retos'][] = ['id' => (int) $reto['id'], 'titulo' => (string) $reto['titulo']];
        }
    }
    unset($isla);

    return $islas;
}

/** JSON seguro para incrustar dentro de una etiqueta <script>. */
function json_para_html($dato): string
{
    return json_encode($dato, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP);
}
