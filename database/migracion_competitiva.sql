-- Evolución competitiva: @username, #PF-XXXX, Puntos de Batalla (BP) y canjes.
-- Requiere migracion_arena.sql. Se puede ejecutar más de una vez (MariaDB 10.4+).
--   /opt/lampp/bin/mysql -u root AppCurso < database/migracion_competitiva.sql
-- No borra datos: agrega columnas y rellena las cuentas que ya existían.

SET NAMES utf8mb4;

-- 1) Identidad pública y economía de batalla. Primero admiten NULL para poder rellenarlas.
ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS username       VARCHAR(20) NULL AFTER apellido_materno,
    ADD COLUMN IF NOT EXISTS player_id      VARCHAR(8)  NULL AFTER username,
    ADD COLUMN IF NOT EXISTS puntos_batalla INT NOT NULL DEFAULT 0;

-- 2) @username por defecto: primer nombre sin acentos + "_" + id (el id evita repetidos).
UPDATE usuarios SET username = CONCAT(
    COALESCE(NULLIF(LEFT(REGEXP_REPLACE(
        REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
            LOWER(SUBSTRING_INDEX(TRIM(nombres), ' ', 1)),
        'á', 'a'), 'é', 'e'), 'í', 'i'), 'ó', 'o'), 'ú', 'u'), 'ü', 'u'), 'ñ', 'n'),
    '[^a-z0-9]', ''), 12), ''), 'jugador'),
    '_', id)
WHERE username IS NULL OR username = '';

-- 3) #PF-XXXX aleatorio y sin repetir para quien todavía no lo tenga.
DROP TEMPORARY TABLE IF EXISTS pf_libres, pf_pendientes;

-- Los códigos libres (0000-9999) en orden aleatorio.
CREATE TEMPORARY TABLE pf_libres (orden INT AUTO_INCREMENT PRIMARY KEY, codigo VARCHAR(8) NOT NULL);
INSERT INTO pf_libres (codigo)
WITH RECURSIVE n (v) AS (SELECT 0 UNION ALL SELECT v + 1 FROM n WHERE v < 9999)
SELECT CONCAT('#PF-', LPAD(v, 4, '0')) FROM n
WHERE CONCAT('#PF-', LPAD(v, 4, '0')) COLLATE utf8mb4_general_ci
      NOT IN (SELECT player_id FROM usuarios WHERE player_id IS NOT NULL)
ORDER BY RAND();

CREATE TEMPORARY TABLE pf_pendientes (orden INT AUTO_INCREMENT PRIMARY KEY, id INT NOT NULL);
INSERT INTO pf_pendientes (id) SELECT id FROM usuarios WHERE player_id IS NULL OR player_id = '' ORDER BY id;

UPDATE usuarios u
    JOIN pf_pendientes p ON p.id = u.id
    JOIN pf_libres l ON l.orden = p.orden
SET u.player_id = l.codigo;

DROP TEMPORARY TABLE pf_libres, pf_pendientes;

-- 4) Ya rellenas: obligatorias y únicas. (La colación ignora mayúsculas: Fer = fer.)
ALTER TABLE usuarios
    MODIFY username  VARCHAR(20) NOT NULL,
    MODIFY player_id VARCHAR(8)  NOT NULL;
ALTER TABLE usuarios
    ADD UNIQUE KEY IF NOT EXISTS uq_usuarios_username (username),
    ADD UNIQUE KEY IF NOT EXISTS uq_usuarios_player_id (player_id),
    ADD KEY IF NOT EXISTS idx_usuarios_bp (puntos_batalla);

-- 5) BP otorgados por batalla. La clave primaria (batalla, usuario) impide premiar dos veces.
--    La columna "xp" queda solo como historial de las batallas anteriores a los BP.
ALTER TABLE xp_arena
    ADD COLUMN IF NOT EXISTS bp SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER xp,
    MODIFY xp SMALLINT UNSIGNED NOT NULL DEFAULT 0;

-- "pollinations" no cabe en 10 caracteres.
ALTER TABLE batallas_arena
    MODIFY fuente_retos VARCHAR(20) NULL COMMENT 'pollinations | gemini | local';

-- 6) Canjes de licencias. (usuario_id, solicitud) evita cobrar dos veces el mismo clic.
CREATE TABLE IF NOT EXISTS canjes_licencias (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    folio      VARCHAR(32) NOT NULL,
    usuario_id INT(11) NOT NULL,
    licencia   VARCHAR(30) NOT NULL,
    nombre     VARCHAR(80) NOT NULL,
    costo_bp   INT UNSIGNED NOT NULL,
    saldo_bp   INT UNSIGNED NOT NULL COMMENT 'saldo que quedó tras el canje',
    solicitud  CHAR(32) NOT NULL COMMENT 'identificador de la petición del navegador',
    estado     ENUM('pendiente','entregada','cancelada') NOT NULL DEFAULT 'pendiente',
    fecha      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_canje_folio (folio),
    UNIQUE KEY uq_canje_solicitud (usuario_id, solicitud),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
