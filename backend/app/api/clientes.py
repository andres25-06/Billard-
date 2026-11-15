from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from app.core.database import get_db

router = APIRouter(prefix="/api/clientes", tags=["Clientes"])


class ClienteCreateRequest(BaseModel):
    nombre: str
    apodo: Optional[str] = None
    referencia: Optional[str] = None
    telefono: Optional[str] = None
    forzar_homonimo: Optional[bool] = False


def _asegurar_esquema_clientes(cur: Any) -> None:
    cur.execute("""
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
    """)
    # Quitar restricción UNIQUE sobre nombre si existe para permitir homónimos diferenciados por código/referencia
    cur.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM pg_constraint
                WHERE conname = 'clientes_nombre_key'
            ) THEN
                ALTER TABLE clientes DROP CONSTRAINT clientes_nombre_key;
            END IF;
        END $$;
    """)
    # Asignar códigos secuenciales J-001, J-002... a quienes aún no tengan código
    cur.execute("""
        SELECT id, codigo FROM clientes ORDER BY creado_el ASC, id ASC
    """)
    filas: List[Dict[str, Any]] = [dict(r) for r in cur.fetchall()]
    max_num = 0
    for f in filas:
        cod = str(f.get("codigo") or "").strip()
        if cod.upper().startswith("J-") and cod[2:].isdigit():
            max_num = max(max_num, int(cod[2:]))

    for f in filas:
        cod = str(f.get("codigo") or "").strip()
        if not cod:
            max_num += 1
            nuevo_cod = f"J-{max_num:03d}"
            cur.execute("UPDATE clientes SET codigo = %s WHERE id = %s", (nuevo_cod, f["id"]))


def _siguiente_codigo_cliente(cur: Any) -> str:
    cur.execute("SELECT codigo FROM clientes WHERE codigo IS NOT NULL")
    filas: List[Dict[str, Any]] = [dict(r) for r in cur.fetchall()]
    max_num = 0
    for r in filas:
        cod = str(r.get("codigo") or "").strip()
        if cod.upper().startswith("J-") and cod[2:].isdigit():
            max_num = max(max_num, int(cod[2:]))
    return f"J-{max_num + 1:03d}"


def _enriquecer_clientes(clientes: List[Any]) -> List[Dict[str, Any]]:
    lista_dicts: List[Dict[str, Any]] = [dict(c) for c in clientes]
    conteo_nombres: Dict[str, int] = {}
    for c in lista_dicts:
        clave = str(c.get("nombre") or "").strip().lower()
        conteo_nombres[clave] = conteo_nombres.get(clave, 0) + 1

    resultado: List[Dict[str, Any]] = []
    for item in lista_dicts:
        clave = str(item.get("nombre") or "").strip().lower()
        tiene_homonimo = conteo_nombres.get(clave, 0) > 1
        item["tiene_homonimo"] = tiene_homonimo
        ref = str(item.get("referencia") or "").strip()
        apodo = str(item.get("apodo") or "").strip()
        cod = str(item.get("codigo") or "").strip()

        if tiene_homonimo:
            if ref:
                item["nombre_cuenta"] = f"{item['nombre']} ({ref})"
            elif apodo:
                item["nombre_cuenta"] = f"{item['nombre']} ({apodo})"
            elif cod:
                item["nombre_cuenta"] = f"{item['nombre']} (#{cod})"
            else:
                item["nombre_cuenta"] = item["nombre"]
        else:
            item["nombre_cuenta"] = item["nombre"]

        resultado.append(item)
    return resultado


def registrar_visita_cliente(cur: Any, nombre_cuenta: str) -> None:
    """Usado al abrir mesa o agregar cuenta rápida desde Mesa/Barra."""
    limpio = " ".join(p.capitalize() for p in (nombre_cuenta or "").strip().split())
    if not limpio or limpio.lower() == "mesa" or limpio.lower().startswith("cuenta "):
        return

    _asegurar_esquema_clientes(cur)
    cur.execute("""
        SELECT id, nombre, referencia, apodo, codigo
        FROM clientes
        WHERE activo = true
    """)
    todos = _enriquecer_clientes(cur.fetchall())
    for c in todos:
        if str(c["nombre_cuenta"]).lower() == limpio.lower() or str(c["nombre"]).lower() == limpio.lower():
            cur.execute("UPDATE clientes SET visitas = COALESCE(visitas, 0) + 1 WHERE id = %s", (c["id"],))
            return

    nuevo_cod = _siguiente_codigo_cliente(cur)
    cur.execute("""
        INSERT INTO clientes (codigo, nombre, visitas, activo)
        VALUES (%s, %s, 1, true)
    """, (nuevo_cod, limpio))


@router.get("")
def listar_clientes():
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_clientes(cur)
            cur.execute("""
                SELECT id, codigo, nombre, apodo, referencia, telefono, visitas
                FROM clientes
                WHERE activo = true
                ORDER BY visitas DESC, nombre ASC
            """)
            clientes = _enriquecer_clientes(cur.fetchall())
            return {"clientes": clientes}


@router.post("")
def guardar_cliente(req: ClienteCreateRequest):
    limpio = " ".join(p.capitalize() for p in req.nombre.strip().split())
    if not limpio:
        raise HTTPException(status_code=400, detail="El nombre es obligatorio")

    apodo_limpio = (req.apodo or "").strip() or None
    ref_limpia = (req.referencia or "").strip() or None
    tel_limpio = "".join(ch for ch in (req.telefono or "") if ch.isdigit()) or None

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_clientes(cur)

            cur.execute("""
                SELECT id, codigo, nombre, apodo, referencia, telefono, visitas
                FROM clientes
                WHERE activo = true AND LOWER(nombre) = LOWER(%s)
            """, (limpio,))
            existentes: List[Dict[str, Any]] = [dict(r) for r in cur.fetchall()]

            # Si viene desde selector rápido (sin forzar_homonimo) y ya existe uno, sumar visita y devolverlo
            if existentes and not req.forzar_homonimo:
                primero = existentes[0]
                cur.execute("""
                    UPDATE clientes
                    SET visitas = COALESCE(visitas, 0) + 1,
                        apodo = COALESCE(%s, apodo),
                        referencia = COALESCE(%s, referencia),
                        telefono = COALESCE(%s, telefono)
                    WHERE id = %s
                    RETURNING id, codigo, nombre, apodo, referencia, telefono, visitas
                """, (apodo_limpio, ref_limpia, tel_limpio, primero["id"]))
                actualizado = cur.fetchone()
                return {"message": "Cliente actualizado", "cliente": actualizado}

            # Si viene desde el módulo de Jugadores (forzar_homonimo = True) y ya existe alguien con ese nombre:
            if existentes:
                if not ref_limpia and not apodo_limpio:
                    cod_ex = str(existentes[0].get("codigo") or "J-001")
                    raise HTTPException(
                        status_code=400,
                        detail=f"Ya existe '{limpio}' (#{cod_ex}). Agrega una Referencia / Distintivo (ej. 'Vecino centro') o un Apodo diferente para diferenciarlos."
                    )
                for ex in existentes:
                    mismo_apodo = str(ex.get("apodo") or "").strip().lower() == (apodo_limpio or "").lower()
                    misma_ref = str(ex.get("referencia") or "").strip().lower() == (ref_limpia or "").lower()
                    if mismo_apodo and misma_ref:
                        cod_ex = str(ex.get("codigo") or "J-001")
                        raise HTTPException(
                            status_code=400,
                            detail=f"Ya existe '{limpio}' (#{cod_ex}) con ese mismo apodo/referencia. Escribe una Referencia distinta para no confundir sus cuentas."
                        )

            nuevo_cod = _siguiente_codigo_cliente(cur)
            cur.execute("""
                INSERT INTO clientes (codigo, nombre, apodo, referencia, telefono, visitas, activo)
                VALUES (%s, %s, %s, %s, %s, 1, true)
                RETURNING id, codigo, nombre, apodo, referencia, telefono, visitas
            """, (nuevo_cod, limpio, apodo_limpio, ref_limpia, tel_limpio))
            cliente = cur.fetchone()
            return {"message": "Cliente guardado", "cliente": cliente}


@router.put("/{cliente_id}")
def actualizar_cliente(cliente_id: str, req: ClienteCreateRequest):
    limpio = " ".join(p.capitalize() for p in req.nombre.strip().split())
    if not limpio:
        raise HTTPException(status_code=400, detail="El nombre del jugador es obligatorio")

    apodo_limpio = (req.apodo or "").strip() or None
    ref_limpia = (req.referencia or "").strip() or None
    tel_limpio = "".join(ch for ch in (req.telefono or "") if ch.isdigit()) or None

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_clientes(cur)
            cur.execute("""
                SELECT id, codigo, nombre, apodo, referencia
                FROM clientes
                WHERE activo = true AND LOWER(nombre) = LOWER(%s) AND id != %s
            """, (limpio, cliente_id))
            homonimos: List[Dict[str, Any]] = [dict(r) for r in cur.fetchall()]
            if homonimos:
                if not ref_limpia and not apodo_limpio:
                    cod_ex = str(homonimos[0].get("codigo") or "J-001")
                    raise HTTPException(
                        status_code=400,
                        detail=f"Ya existe otro jugador llamado '{limpio}' (#{cod_ex}). Agrega una Referencia / Distintivo para diferenciarlos."
                    )
                for ex in homonimos:
                    mismo_apodo = str(ex.get("apodo") or "").strip().lower() == (apodo_limpio or "").lower()
                    misma_ref = str(ex.get("referencia") or "").strip().lower() == (ref_limpia or "").lower()
                    if mismo_apodo and misma_ref:
                        cod_ex = str(ex.get("codigo") or "J-001")
                        raise HTTPException(
                            status_code=400,
                            detail=f"Ya existe '{limpio}' (#{cod_ex}) con ese mismo apodo/referencia. Usa una Referencia distinta."
                        )

            cur.execute("""
                UPDATE clientes
                SET nombre = %s, apodo = %s, referencia = %s, telefono = %s
                WHERE id = %s
                RETURNING id, codigo, nombre, apodo, referencia, telefono, visitas
            """, (limpio, apodo_limpio, ref_limpia, tel_limpio, cliente_id))
            cliente = cur.fetchone()
            if not cliente:
                raise HTTPException(status_code=404, detail="Jugador no encontrado")
            return {"message": "Jugador actualizado", "cliente": cliente}


@router.delete("/{cliente_id}")
def eliminar_cliente(cliente_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM clientes WHERE id = %s RETURNING id", (cliente_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Cliente no encontrado")
            return {"message": "Cliente eliminado"}
