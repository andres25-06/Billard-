-- Migración 004: Campeonatos (Entorno 1 · Torneos y Entorno 3 · Smart TV)
-- Idempotente: segura para ejecutar múltiples veces sobre la base de datos Billard

CREATE TABLE IF NOT EXISTS torneos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(150) NOT NULL,
    modalidad VARCHAR(40) NOT NULL DEFAULT 'Tres Bandas',
    meta_carambolas INT NOT NULL DEFAULT 30,
    jugadores_por_grupo INT NOT NULL DEFAULT 3,
    clasifican_por_grupo INT NOT NULL DEFAULT 2,
    bolsa_premio NUMERIC(12,2) NOT NULL DEFAULT 0,
    estado VARCHAR(20) NOT NULL DEFAULT 'en_curso' CHECK (estado IN ('en_curso', 'finalizado')),
    campeon_nombre VARCHAR(100),
    creado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    actualizado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS torneo_grupos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    torneo_id UUID NOT NULL REFERENCES torneos(id) ON DELETE CASCADE,
    nombre VARCHAR(60) NOT NULL,
    mesa_numero INT,
    orden INT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS torneo_jugadores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    torneo_id UUID NOT NULL REFERENCES torneos(id) ON DELETE CASCADE,
    grupo_id UUID NOT NULL REFERENCES torneo_grupos(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL,
    pj INT NOT NULL DEFAULT 0,
    pg INT NOT NULL DEFAULT 0,
    puntos INT NOT NULL DEFAULT 0,
    carambolas INT NOT NULL DEFAULT 0,
    entradas INT NOT NULL DEFAULT 0,
    meta_carambolas INT NOT NULL DEFAULT 30,
    clasificado BOOLEAN NOT NULL DEFAULT FALSE,
    posicion INT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS torneo_partidas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    torneo_id UUID NOT NULL REFERENCES torneos(id) ON DELETE CASCADE,
    fase VARCHAR(30) NOT NULL DEFAULT 'grupos' CHECK (fase IN ('grupos', 'cuartos', 'semifinal', 'final')),
    grupo_id UUID REFERENCES torneo_grupos(id) ON DELETE SET NULL,
    ronda_label VARCHAR(80) NOT NULL,
    mesa_numero INT,
    jugador1_nombre VARCHAR(100) NOT NULL,
    jugador2_nombre VARCHAR(100) NOT NULL,
    puntos1 INT NOT NULL DEFAULT 0,
    puntos2 INT NOT NULL DEFAULT 0,
    entradas1 INT NOT NULL DEFAULT 0,
    entradas2 INT NOT NULL DEFAULT 0,
    meta1 INT NOT NULL DEFAULT 30,
    meta2 INT NOT NULL DEFAULT 30,
    meta_carambolas INT NOT NULL DEFAULT 30,
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_juego', 'finalizada')),
    ganador_nombre VARCHAR(100),
    orden INT NOT NULL DEFAULT 1,
    creado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_torneo_grupos_torneo ON torneo_grupos(torneo_id);
CREATE INDEX IF NOT EXISTS idx_torneo_jugadores_grupo ON torneo_jugadores(grupo_id);
CREATE INDEX IF NOT EXISTS idx_torneo_partidas_torneo ON torneo_partidas(torneo_id);

INSERT INTO versiones_bd (version, nombre, descripcion)
VALUES ('1.3.0', 'Campeonatos y Smart TV', 'Tablas torneos, torneo_grupos, torneo_jugadores y torneo_partidas')
ON CONFLICT (version) DO NOTHING;
