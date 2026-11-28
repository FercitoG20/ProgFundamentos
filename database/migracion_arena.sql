-- Migración para la Arena 1v1. Se puede ejecutar más de una vez (MariaDB / MySQL 5.7+).
--   /opt/lampp/bin/mysql -u root AppCurso < database/migracion_arena.sql
-- Solo crea tablas nuevas: no modifica datos existentes.

-- 1) Presencia: en línea = actividad en los últimos 20 segundos.
CREATE TABLE IF NOT EXISTS usuarios_online (
    usuario_id       INT(11) NOT NULL,
    nombre           VARCHAR(160) NOT NULL,
    estado           ENUM('disponible','en_batalla') NOT NULL DEFAULT 'disponible',
    ultima_actividad DATETIME NOT NULL,
    PRIMARY KEY (usuario_id),
    KEY idx_online_actividad (ultima_actividad),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2) Batallas. Los tiempos son Unix en milisegundos, puestos por PHP.
CREATE TABLE IF NOT EXISTS batallas_arena (
    id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
    retador_id        INT(11) NOT NULL,
    retado_id         INT(11) NOT NULL,
    estado            ENUM('pendiente','rechazada','en_curso','finalizada') NOT NULL DEFAULT 'pendiente',
    retos_json        LONGTEXT NULL COMMENT '3 retos CON soluciones: nunca se envía tal cual',
    progreso_retador  LONGTEXT NULL COMMENT 'JSON: respuestas, puntaje y tiempo',
    progreso_retado   LONGTEXT NULL COMMENT 'JSON: respuestas, puntaje y tiempo',
    inicio_timestamp  BIGINT UNSIGNED NULL,
    duracion_segundos SMALLINT UNSIGNED NOT NULL DEFAULT 60,
    fuente_retos      VARCHAR(10) NULL COMMENT 'gemini | local',
    creada_ms         BIGINT UNSIGNED NOT NULL,
    aceptada_ms       BIGINT UNSIGNED NULL,
    finalizada_ms     BIGINT UNSIGNED NULL,
    ganador_id        INT(11) NULL COMMENT 'NULL en una batalla finalizada = empate',
    motivo_cierre     VARCHAR(20) NULL,
    PRIMARY KEY (id),
    KEY idx_batalla_retador (retador_id, estado),
    KEY idx_batalla_retado (retado_id, estado),
    KEY idx_batalla_estado (estado, creada_ms),
    FOREIGN KEY (retador_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (retado_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3) XP ganada en la Arena. La clave primaria impide premiar dos veces la misma batalla.
CREATE TABLE IF NOT EXISTS xp_arena (
    batalla_id INT UNSIGNED NOT NULL,
    usuario_id INT(11) NOT NULL,
    resultado  ENUM('victoria','empate','derrota') NOT NULL,
    xp         SMALLINT UNSIGNED NOT NULL,
    fecha      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (batalla_id, usuario_id),
    KEY idx_xp_usuario (usuario_id),
    FOREIGN KEY (batalla_id) REFERENCES batallas_arena(id) ON DELETE CASCADE,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
