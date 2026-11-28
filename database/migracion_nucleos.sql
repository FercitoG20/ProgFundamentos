-- Migración para los Núcleos de Lógica. Se puede ejecutar más de una vez (MariaDB).
--   /opt/lampp/bin/mysql -u root AppCurso < database/migracion_nucleos.sql

-- 1) Un solo registro por usuario, grado, isla y reto.
--    Si falla por duplicados, revísalos antes de continuar:
--    SELECT usuario_id, grado, isla_id, juego_id, COUNT(*) FROM progreso_usuario
--    GROUP BY usuario_id, grado, isla_id, juego_id HAVING COUNT(*) > 1;
ALTER TABLE progreso_usuario
    ADD UNIQUE KEY IF NOT EXISTS uq_progreso_reto (usuario_id, grado, isla_id, juego_id);

-- 2) Días con actividad, base de la racha diaria.
CREATE TABLE IF NOT EXISTS actividad_diaria (
    usuario_id INT(11) NOT NULL,
    dia DATE NOT NULL,
    PRIMARY KEY (usuario_id, dia),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;
