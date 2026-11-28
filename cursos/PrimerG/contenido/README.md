# Contenido de los Núcleos de Lógica

## Agregar una isla

1. Crea `islaNN.json` (por ejemplo `isla03.json`) con `{ "isla": 3, "retos": [ ... ] }`.
2. Listo. El mapa, el motor y el backend lo detectan solos.

Los títulos, el orden y los colores de las islas están en `islas.json`.

## Campos comunes de un reto

| Campo      | Descripción |
|------------|-------------|
| `id`       | Entero consecutivo (1, 2, 3…). Es el `juego_id` en la base de datos: **no lo cambies** cuando ya haya progreso guardado. Los retos nuevos van al final. |
| `tipo`     | `completar`, `ordenar`, `bug` o `salida` |
| `titulo`   | Máximo 100 caracteres |
| `consigna` | Qué debe lograr el estudiante |
| `exito`    | Una línea que se muestra al acertar |
| `fallo`    | Arreglo de 2 líneas que explican el porqué sin regalar la respuesta |

## Campos por tipo

| Tipo        | Campos |
|-------------|--------|
| `completar` | `codigo` (usa `___` por cada hueco), `fichas`, `respuestas` (en orden de los huecos) |
| `ordenar`   | `lineas`, escritas **en el orden correcto** (la app las desordena). Solo debe existir un orden válido. |
| `bug`       | `codigo` (4 o 5 líneas), `linea` (número de la línea errónea, empezando en 1) |
| `salida`    | `codigo`, `opciones` (3 textos, `\n` para saltos), `correcta` (índice empezando en 0) |

## Antes de publicar

Ejecuta cada fragmento de `salida` y comprueba que la opción correcta coincide con la consola.
Si cambias contenido sin conexión disponible, abre el mapa una vez en línea para actualizar la copia local.
