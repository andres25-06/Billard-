# pyright: reportArgumentType=false, reportCallIssue=false, reportIndexIssue=false, reportOptionalSubscript=false, reportGeneralTypeIssues=false
import json
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, Dict, Any
from app.core.database import get_db

router = APIRouter(prefix="/api/configuracion", tags=["Configuracion"])

PERMISOS_ADMIN_DEFAULT = {
    "acciones": {"crear": True, "editar": True, "eliminar": True},
    "modulos": {
        "mesas": True,
        "pedidos": True,
        "jugadores": True,
        "inventario": True,
        "caja": True,
        "torneos": True,
        "reportes": True,
        "configuracion": True,
    },
}

PERMISOS_COMUN_DEFAULT = {
    "acciones": {"crear": True, "editar": False, "eliminar": False},
    "modulos": {
        "mesas": True,
        "pedidos": True,
        "jugadores": True,
        "inventario": False,
        "caja": True,
        "torneos": True,
        "reportes": False,
        "configuracion": False,
    },
}


def _normalizar_permisos(rol: str, raw: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if rol == "admin":
        return json.loads(json.dumps(PERMISOS_ADMIN_DEFAULT))
    base = json.loads(json.dumps(PERMISOS_COMUN_DEFAULT))
    if isinstance(raw, dict):
        acciones = raw.get("acciones")
        if isinstance(acciones, dict):
            for k in base["acciones"]:
                if k in acciones:
                    base["acciones"][k] = bool(acciones[k])
        modulos = raw.get("modulos")
        if isinstance(modulos, dict):
            for k in base["modulos"]:
                if k in modulos:
                    base["modulos"][k] = bool(modulos[k])
    return base


class ActualizarConfiguracionRequest(BaseModel):
    tarifa_tres_bandas: float
    tarifa_pool: float
    fraccion_minima: int = 1
    minutos_gracia: int = 5
    nombre_club: str
    nit_club: str
    direccion_club: str
    mensaje_ticket: str


class CrearUsuarioRequest(BaseModel):
    nombre: str
    rol: str = "comun"
    pin_acceso: str
    genero: str = "M"
    permisos: Optional[Dict[str, Any]] = None
    email: Optional[str] = None


class ActualizarUsuarioRequest(BaseModel):
    nombre: Optional[str] = None
    rol: Optional[str] = None
    pin_acceso: Optional[str] = None
    genero: Optional[str] = None
    permisos: Optional[Dict[str, Any]] = None
    activo: Optional[bool] = None


class ValidarPinRequest(BaseModel):
    pin: str
    tipo_rol: Optional[str] = None


def _asegurar_tabla_configuracion(cur):
    cur.execute("""
        ALTER TABLE usuarios
        ADD COLUMN IF NOT EXISTS genero VARCHAR(1) NOT NULL DEFAULT 'M';
    """)
    cur.execute("""
        ALTER TABLE usuarios
        ADD COLUMN IF NOT EXISTS permisos JSONB;
    """)
    cur.execute("""
        ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check;
        ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check
            CHECK (rol IN ('admin', 'comun', 'cajero', 'mesero'));
    """)
    cur.execute("""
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
    """)
    cur.execute("SELECT * FROM configuracion_club WHERE id = 1")
    row = cur.fetchone()
    if not row:
        # Leer tarifas iniciales desde mesas si ya existen
        cur.execute("SELECT tarifa_por_hora, tarifa_fraccion_minutos FROM mesas WHERE tipo = 'tres_bandas' LIMIT 1")
        tb = cur.fetchone()
        cur.execute("SELECT tarifa_por_hora FROM mesas WHERE tipo = 'pool' LIMIT 1")
        pl = cur.fetchone()

        t_tb = float(tb["tarifa_por_hora"]) if tb else 18000.0
        t_pl = float(pl["tarifa_por_hora"]) if pl else 14000.0
        frac = int(tb["tarifa_fraccion_minutos"]) if tb and tb.get("tarifa_fraccion_minutos") else 1

        cur.execute("""
            INSERT INTO configuracion_club (
                id, tarifa_tres_bandas, tarifa_pool, fraccion_minima, minutos_gracia
            ) VALUES (1, %s, %s, %s, 5)
            ON CONFLICT (id) DO NOTHING
        """, (t_tb, t_pl, frac))


@router.get("")
def obtener_configuracion():
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tabla_configuracion(cur)
            cur.execute("""
                SELECT
                    tarifa_tres_bandas,
                    tarifa_pool,
                    fraccion_minima,
                    minutos_gracia,
                    nombre_club,
                    nit_club,
                    direccion_club,
                    mensaje_ticket,
                    actualizado_el
                FROM configuracion_club
                WHERE id = 1
            """)
            config = cur.fetchone()

            cur.execute("""
                SELECT id, nombre, email, pin_acceso, rol, COALESCE(genero, 'M') AS genero, permisos, activo, creado_el
                FROM usuarios
                ORDER BY
                    CASE rol WHEN 'admin' THEN 0 ELSE 1 END,
                    creado_el ASC
            """)
            usuarios = []
            for u in cur.fetchall():
                u["permisos"] = _normalizar_permisos(u["rol"], u.get("permisos"))
                usuarios.append(u)

            return {
                "configuracion": {
                    "tarifa_tres_bandas": float(config["tarifa_tres_bandas"]),
                    "tarifa_pool": float(config["tarifa_pool"]),
                    "fraccion_minima": int(config["fraccion_minima"]),
                    "minutos_gracia": int(config["minutos_gracia"]),
                    "nombre_club": config["nombre_club"],
                    "nit_club": config["nit_club"],
                    "direccion_club": config["direccion_club"],
                    "mensaje_ticket": config["mensaje_ticket"],
                },
                "usuarios": usuarios,
            }


@router.put("")
def actualizar_configuracion(req: ActualizarConfiguracionRequest):
    if req.tarifa_tres_bandas <= 0 or req.tarifa_pool <= 0:
        raise HTTPException(status_code=400, detail="Las tarifas por hora deben ser mayores a 0")
    if req.fraccion_minima < 1 or req.fraccion_minima > 60:
        raise HTTPException(status_code=400, detail="La fracción mínima debe estar entre 1 y 60 minutos")
    if req.minutos_gracia < 0 or req.minutos_gracia > 30:
        raise HTTPException(status_code=400, detail="Los minutos de gracia deben estar entre 0 y 30")
    if not req.nombre_club.strip():
        raise HTTPException(status_code=400, detail="El nombre del club es obligatorio")

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tabla_configuracion(cur)
            cur.execute("""
                UPDATE configuracion_club
                SET
                    tarifa_tres_bandas = %s,
                    tarifa_pool = %s,
                    fraccion_minima = %s,
                    minutos_gracia = %s,
                    nombre_club = %s,
                    nit_club = %s,
                    direccion_club = %s,
                    mensaje_ticket = %s,
                    actualizado_el = CURRENT_TIMESTAMP
                WHERE id = 1
            """, (
                req.tarifa_tres_bandas,
                req.tarifa_pool,
                req.fraccion_minima,
                req.minutos_gracia,
                req.nombre_club.strip(),
                req.nit_club.strip(),
                req.direccion_club.strip(),
                req.mensaje_ticket.strip(),
            ))

            # Sincronizar tarifas y fracción en la tabla de mesas
            cur.execute("""
                UPDATE mesas
                SET tarifa_por_hora = %s, tarifa_fraccion_minutos = %s, actualizado_el = CURRENT_TIMESTAMP
                WHERE tipo = 'tres_bandas'
            """, (req.tarifa_tres_bandas, req.fraccion_minima))

            cur.execute("""
                UPDATE mesas
                SET tarifa_por_hora = %s, tarifa_fraccion_minutos = %s, actualizado_el = CURRENT_TIMESTAMP
                WHERE tipo = 'pool'
            """, (req.tarifa_pool, req.fraccion_minima))

            return {
                "ok": True,
                "mensaje": "Configuración y tarifas actualizadas correctamente",
            }


@router.post("/usuarios")
def crear_usuario(req: CrearUsuarioRequest):
    nombre = req.nombre.strip()
    pin = req.pin_acceso.strip()
    rol = req.rol.strip().lower()
    if rol in ("cajero", "mesero"):
        rol = "comun"
    genero = (req.genero or "M").strip().upper()
    if genero not in ("M", "F"):
        genero = "M"

    if len(nombre) < 2:
        raise HTTPException(status_code=400, detail="El nombre debe tener al menos 2 caracteres")
    if rol not in ("admin", "comun"):
        raise HTTPException(status_code=400, detail="Rol inválido (admin o comun)")
    if not pin.isdigit() or len(pin) != 4:
        raise HTTPException(status_code=400, detail="El PIN debe tener exactamente 4 dígitos numéricos")

    permisos_norm = _normalizar_permisos(rol, req.permisos)

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tabla_configuracion(cur)
            cur.execute("SELECT id, nombre FROM usuarios WHERE pin_acceso = %s LIMIT 1", (pin,))
            existente = cur.fetchone()
            if existente:
                raise HTTPException(
                    status_code=400,
                    detail=f"Ese PIN ya está asignado a {existente['nombre']}. Cada usuario debe tener un PIN único.",
                )
            cur.execute("""
                INSERT INTO usuarios (nombre, email, pin_acceso, rol, genero, permisos, activo)
                VALUES (%s, %s, %s, %s, %s, %s::jsonb, true)
                RETURNING id, nombre, email, pin_acceso, rol, COALESCE(genero, 'M') AS genero, permisos, activo, creado_el
            """, (nombre, req.email.strip() if req.email else None, pin, rol, genero, json.dumps(permisos_norm)))
            nuevo = cur.fetchone()
            nuevo["permisos"] = _normalizar_permisos(nuevo["rol"], nuevo.get("permisos"))
            return {"ok": True, "usuario": nuevo}


@router.put("/usuarios/{usuario_id}")
def actualizar_usuario(usuario_id: str, req: ActualizarUsuarioRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tabla_configuracion(cur)
            cur.execute(
                "SELECT id, nombre, rol, pin_acceso, COALESCE(genero, 'M') AS genero, permisos, activo FROM usuarios WHERE id = %s",
                (usuario_id,),
            )
            actual = cur.fetchone()
            if not actual:
                raise HTTPException(status_code=404, detail="Usuario no encontrado")

            nuevo_nombre = req.nombre.strip() if req.nombre is not None else actual["nombre"]
            nuevo_rol = req.rol.strip().lower() if req.rol is not None else actual["rol"]
            if nuevo_rol in ("cajero", "mesero"):
                nuevo_rol = "comun"
            nuevo_pin = req.pin_acceso.strip() if req.pin_acceso is not None else actual["pin_acceso"]
            nuevo_genero = req.genero.strip().upper() if req.genero is not None else actual["genero"]
            if nuevo_genero not in ("M", "F"):
                nuevo_genero = "M"
            nuevo_activo = req.activo if req.activo is not None else actual["activo"]

            if len(nuevo_nombre) < 2:
                raise HTTPException(status_code=400, detail="El nombre debe tener al menos 2 caracteres")
            if nuevo_rol not in ("admin", "comun"):
                raise HTTPException(status_code=400, detail="Rol inválido (admin o comun)")
            if not nuevo_pin.isdigit() or len(nuevo_pin) != 4:
                raise HTTPException(status_code=400, detail="El PIN debe tener exactamente 4 dígitos numéricos")

            cur.execute(
                "SELECT id, nombre FROM usuarios WHERE pin_acceso = %s AND id <> %s LIMIT 1",
                (nuevo_pin, usuario_id),
            )
            existente = cur.fetchone()
            if existente:
                raise HTTPException(
                    status_code=400,
                    detail=f"Ese PIN ya está asignado a {existente['nombre']}. Cada usuario debe tener un PIN único.",
                )

            # Evitar desactivar o quitar rol al último administrador activo
            if actual["rol"] == "admin" and (nuevo_rol != "admin" or not nuevo_activo):
                cur.execute(
                    "SELECT COUNT(*) AS admins FROM usuarios WHERE rol = 'admin' AND activo = true AND id <> %s",
                    (usuario_id,),
                )
                if cur.fetchone()["admins"] == 0:
                    raise HTTPException(
                        status_code=400,
                        detail="Debe permanecer al menos un administrador activo en el sistema",
                    )

            permisos_norm = _normalizar_permisos(
                nuevo_rol,
                req.permisos if req.permisos is not None else actual.get("permisos"),
            )

            cur.execute("""
                UPDATE usuarios
                SET nombre = %s, rol = %s, pin_acceso = %s, genero = %s, permisos = %s::jsonb, activo = %s, actualizado_el = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id, nombre, email, pin_acceso, rol, COALESCE(genero, 'M') AS genero, permisos, activo, creado_el
            """, (nuevo_nombre, nuevo_rol, nuevo_pin, nuevo_genero, json.dumps(permisos_norm), nuevo_activo, usuario_id))
            actualizado = cur.fetchone()
            actualizado["permisos"] = _normalizar_permisos(actualizado["rol"], actualizado.get("permisos"))
            return {"ok": True, "usuario": actualizado}


@router.delete("/usuarios/{usuario_id}")
def eliminar_usuario(usuario_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tabla_configuracion(cur)
            cur.execute("SELECT id, nombre, rol FROM usuarios WHERE id = %s", (usuario_id,))
            actual = cur.fetchone()
            if not actual:
                raise HTTPException(status_code=404, detail="Usuario no encontrado")

            if actual["rol"] == "admin":
                cur.execute(
                    "SELECT COUNT(*) AS admins FROM usuarios WHERE rol = 'admin' AND activo = true AND id <> %s",
                    (usuario_id,),
                )
                if cur.fetchone()["admins"] == 0:
                    raise HTTPException(
                        status_code=400,
                        detail="No puedes eliminar al último administrador activo del sistema",
                    )

            # Verificar si tiene historial en turnos o movimientos
            cur.execute("""
                SELECT
                    (SELECT COUNT(*) FROM turnos_caja WHERE usuario_id = %s) +
                    (SELECT COUNT(*) FROM movimientos_caja WHERE usuario_id = %s) +
                    (SELECT COUNT(*) FROM movimientos_inventario WHERE usuario_id = %s) AS refs
            """, (usuario_id, usuario_id, usuario_id))
            refs = cur.fetchone()["refs"]
            if refs > 0:
                cur.execute(
                    "UPDATE usuarios SET activo = false, actualizado_el = CURRENT_TIMESTAMP WHERE id = %s",
                    (usuario_id,),
                )
                return {
                    "ok": True,
                    "eliminado": False,
                    "archivado": True,
                    "mensaje": "El usuario tiene historial de caja/movimientos y fue desactivado para conservar los registros.",
                }

            cur.execute("DELETE FROM usuarios WHERE id = %s", (usuario_id,))
            return {"ok": True, "eliminado": True, "archivado": False, "mensaje": "Usuario eliminado correctamente"}


@router.post("/validar-pin")
def validar_pin(req: ValidarPinRequest):
    pin = req.pin.strip()
    if not pin:
        raise HTTPException(status_code=400, detail="PIN requerido")
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tabla_configuracion(cur)
            if req.tipo_rol == "admin":
                cur.execute("""
                    SELECT id, nombre, email, pin_acceso, rol, COALESCE(genero, 'M') AS genero, permisos, activo
                    FROM usuarios
                    WHERE pin_acceso = %s AND activo = true AND rol = 'admin'
                    LIMIT 1
                """, (pin,))
            elif req.tipo_rol == "comun":
                cur.execute("""
                    SELECT id, nombre, email, pin_acceso, rol, COALESCE(genero, 'M') AS genero, permisos, activo
                    FROM usuarios
                    WHERE pin_acceso = %s AND activo = true AND rol <> 'admin'
                    LIMIT 1
                """, (pin,))
            else:
                cur.execute("""
                    SELECT id, nombre, email, pin_acceso, rol, COALESCE(genero, 'M') AS genero, permisos, activo
                    FROM usuarios
                    WHERE pin_acceso = %s AND activo = true
                    LIMIT 1
                """, (pin,))
            usuario = cur.fetchone()
            if not usuario:
                raise HTTPException(status_code=401, detail="PIN incorrecto o usuario no autorizado para ese rol")
            usuario["permisos"] = _normalizar_permisos(usuario["rol"], usuario.get("permisos"))
            return {"ok": True, "usuario": usuario}
