-- ============================================================================
-- Migración 002: Actualización Completa del Esquema (El Encuentro Tocano)
-- Incluye: Clientes, Proveedores, Métodos de Pago, Pedidos extendidos,
--          Usuarios con género/permisos/roles (admin/comun),
--          Configuración del Club, y Copias de Seguridad (Backups).
-- ============================================================================

-- 1. USUARIOS: Género, Permisos JSONB y Roles (admin / comun)
ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS genero VARCHAR(1) NOT NULL DEFAULT 'M',
    ADD COLUMN IF NOT EXISTS permisos JSONB;

ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check;
ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check
    CHECK (rol IN ('admin', 'comun', 'cajero', 'mesero'));

-- 2. CLIENTES / JUGADORES
CREATE TABLE IF NOT EXISTS clientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo VARCHAR(20),
    nombre VARCHAR(100) NOT NULL,
    apodo VARCHAR(100),
    referencia VARCHAR(150),
    telefono VARCHAR(50),
    visitas INT DEFAULT 1,
    activo BOOLEAN DEFAULT true,
    creado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE clientes
    ADD COLUMN IF NOT EXISTS codigo VARCHAR(20),
    ADD COLUMN IF NOT EXISTS referencia VARCHAR(150),
    ADD COLUMN IF NOT EXISTS activo BOOLEAN DEFAULT true;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'clientes_nombre_key'
    ) THEN
        ALTER TABLE clientes DROP CONSTRAINT clientes_nombre_key;
    END IF;
END $$;

-- 3. PROVEEDORES E INVENTARIO EXTENDIDO
CREATE TABLE IF NOT EXISTS proveedores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(120) NOT NULL UNIQUE,
    contacto VARCHAR(120),
    telefono VARCHAR(50),
    activo BOOLEAN DEFAULT true,
    creado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE productos
    ADD COLUMN IF NOT EXISTS proveedor VARCHAR(120);

ALTER TABLE movimientos_inventario
    ADD COLUMN IF NOT EXISTS costo_unitario NUMERIC(10,2) DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS costo_total NUMERIC(12,2) DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR(25) DEFAULT 'efectivo',
    ADD COLUMN IF NOT EXISTS registrar_egreso BOOLEAN DEFAULT true,
    ADD COLUMN IF NOT EXISTS movimiento_caja_id UUID;

-- 4. PEDIDOS EXTENDIDOS
ALTER TABLE pedidos
    ADD COLUMN IF NOT EXISTS deportista VARCHAR(150),
    ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR(50),
    ADD COLUMN IF NOT EXISTS monto_recibido NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS cambio NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS motivo_anulacion TEXT;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'pedidos_estado_check'
    ) THEN
        ALTER TABLE pedidos DROP CONSTRAINT pedidos_estado_check;
    END IF;
END $$;

ALTER TABLE pedidos
    ADD CONSTRAINT pedidos_estado_check
    CHECK (estado IN ('pendiente', 'en_preparacion', 'servido', 'pagado', 'cancelado', 'anulado'));

-- 5. MÉTODOS DE PAGO
CREATE TABLE IF NOT EXISTS metodos_pago (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(50) UNIQUE NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    descripcion VARCHAR(150),
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO metodos_pago (codigo, nombre, descripcion, activo)
VALUES
    ('efectivo', 'Efectivo', 'Caja física', TRUE),
    ('transferencia', 'Transferencia', 'Nequi / Banc.', TRUE)
ON CONFLICT (codigo) DO UPDATE SET
    nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    activo = TRUE;

-- 6. CONFIGURACIÓN DEL CLUB
CREATE TABLE IF NOT EXISTS configuracion_club (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    tarifa_tres_bandas NUMERIC(10,2) NOT NULL DEFAULT 18000.00,
    tarifa_pool NUMERIC(10,2) NOT NULL DEFAULT 14000.00,
    fraccion_minima INT NOT NULL DEFAULT 1,
    minutos_gracia INT NOT NULL DEFAULT 5,
    nombre_club VARCHAR(150) NOT NULL DEFAULT 'El Encuentro Tocano',
    nit_club VARCHAR(50) NOT NULL DEFAULT '900.824.112-1',
    direccion_club VARCHAR(200) NOT NULL DEFAULT 'Tocancipá, Cundinamarca',
    mensaje_ticket VARCHAR(255) NOT NULL DEFAULT '¡Gracias por su visita! Vuelva pronto.',
    actualizado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO configuracion_club (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 7. COPIAS DE SEGURIDAD (BACKUPS)
CREATE TABLE IF NOT EXISTS configuracion_backups (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    habilitado BOOLEAN NOT NULL DEFAULT false,
    frecuencia VARCHAR(20) NOT NULL DEFAULT 'diario',
    hora_ejecucion VARCHAR(5) NOT NULL DEFAULT '23:00',
    dia_semana INT NOT NULL DEFAULT 6,
    dia_mes_1 INT NOT NULL DEFAULT 1,
    dia_mes_2 INT NOT NULL DEFAULT 15,
    actualizado_el TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO configuracion_backups (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS copias_seguridad (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(20) NOT NULL DEFAULT 'manual',
    creado_el TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    creado_por VARCHAR(100) DEFAULT 'Administrador',
    resumen_tablas JSONB NOT NULL,
    contenido JSONB NOT NULL,
    tamano_kb NUMERIC(10,2) NOT NULL DEFAULT 0
);

-- 8. REGISTRO DE VERSIÓN DE MIGRACIÓN
INSERT INTO versiones_bd (version, nombre, descripcion)
SELECT '002', 'Actualización Completa - Ajustes, Roles y Backups', 'Actualización completa: roles, permisos, configuración del club, backups, clientes, proveedores y métodos de pago'
WHERE NOT EXISTS (SELECT 1 FROM versiones_bd WHERE version = '002');
