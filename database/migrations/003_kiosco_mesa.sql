-- ============================================================================
-- Migración 003: Entorno 2 · Tablet de Mesa (Kiosco)
-- Marcador por sets (2 a 4 jugadores), tacadas, turnos y nuevas solicitudes.
-- ============================================================================

CREATE TABLE IF NOT EXISTS partidas_mesa (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sesion_id UUID NOT NULL REFERENCES sesiones_mesa(id) ON DELETE CASCADE,
    mesa_id UUID NOT NULL REFERENCES mesas(id) ON DELETE CASCADE,
    numero_set INT NOT NULL DEFAULT 1,
    num_jugadores INT NOT NULL CHECK (num_jugadores BETWEEN 2 AND 4),
    meta_carambolas INT,
    turno_posicion INT NOT NULL DEFAULT 1,
    estado VARCHAR(20) NOT NULL DEFAULT 'en_juego' CHECK (estado IN ('en_juego', 'finalizada')),
    ganador_posicion INT,
    creado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    finalizado_el TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS jugadores_partida (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partida_id UUID NOT NULL REFERENCES partidas_mesa(id) ON DELETE CASCADE,
    posicion INT NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    puntos INT NOT NULL DEFAULT 0,
    entradas INT NOT NULL DEFAULT 0,
    mayor_tacada INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_partidas_sesion ON partidas_mesa(sesion_id);

ALTER TABLE alertas_mesa DROP CONSTRAINT IF EXISTS alertas_mesa_tipo_check;
ALTER TABLE alertas_mesa ADD CONSTRAINT alertas_mesa_tipo_check
    CHECK (tipo IN ('llamado_mesero', 'solicitud_cuenta', 'alerta_tiempo', 'solicitud_tiempo', 'nuevo_set'));

INSERT INTO versiones_bd (version, nombre, descripcion)
SELECT '003', 'Entorno 2 - Tablet de Mesa', 'Marcador por sets de 2 a 4 jugadores, tacadas, turnos y solicitudes de tiempo / nuevo set'
WHERE NOT EXISTS (SELECT 1 FROM versiones_bd WHERE version = '003');
