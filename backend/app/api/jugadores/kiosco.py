# pyright: reportArgumentType=false, reportCallIssue=false, reportIndexIssue=false, reportOptionalSubscript=false, reportGeneralTypeIssues=false
"""Entorno 2 Â· Tablet de mesa (Kiosco): marcador por sets, tacadas y solicitudes a la caja."""
from typing import List, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.core.database import get_db
from app.api.dueno.mesas import listar_mesas

router = APIRouter(prefix="/api/kiosco", tags=["Kiosco Mesa"])

TIPOS_SOLICITUD = {
    "llamado_mesero": "Llama al mesero",
    "solicitud_cuenta": "Pide la cuenta",
    "solicitud_tiempo": "Pide mÃ¡s tiempo",
    "nuevo_set": "IniciÃ³ un nuevo set",
}

_KIOSCO_LISTO = False


def _asegurar_tablas_kiosco(cur):
    global _KIOSCO_LISTO
    if _KIOSCO_LISTO:
        return
    cur.execute("""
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
    """)
    _KIOSCO_LISTO = True


class NuevaPartidaRequest(BaseModel):
    jugadores: List[str]
    meta_carambolas: Optional[int] = None


class TacadaRequest(BaseModel):
    jugador_id: str
    puntos: int  # carambolas hechas en la entrada (0 = fallÃ³)


class AjusteRequest(BaseModel):
    jugador_id: str
    delta: int


class SolicitudRequest(BaseModel):
    tipo: str
    detalle: Optional[str] = None


def _mesa_por_numero(numero: int):
    data = listar_mesas()
    for m in data["mesas"]:
        if int(m["numero"]) == int(numero):
            return m
    raise HTTPException(status_code=404, detail=f"No existe la mesa {numero}")


def _partida_actual(cur, sesion_id):
    cur.execute("""
        SELECT * FROM partidas_mesa WHERE sesion_id = %s
        ORDER BY numero_set DESC LIMIT 1
    """, (sesion_id,))
    partida = cur.fetchone()
    if not partida:
        return None
    cur.execute("""
        SELECT id, posicion, nombre, puntos, entradas, mayor_tacada
        FROM jugadores_partida WHERE partida_id = %s ORDER BY posicion
    """, (partida["id"],))
    partida["jugadores"] = cur.fetchall()
    return partida


@router.get("/mesa/{numero}")
def estado_mesa(numero: int):
    mesa = _mesa_por_numero(numero)
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_kiosco(cur)
            partida = None
            sets = []
            solicitudes = []
            if mesa.get("sesion"):
                sid = mesa["sesion"]["sesion_id"]
                partida = _partida_actual(cur, sid)
                cur.execute("""
                    SELECT p.numero_set, p.ganador_posicion, j.nombre AS ganador
                    FROM partidas_mesa p
                    LEFT JOIN jugadores_partida j ON j.partida_id = p.id AND j.posicion = p.ganador_posicion
                    WHERE p.sesion_id = %s AND p.estado = 'finalizada'
                    ORDER BY p.numero_set
                """, (sid,))
                sets = cur.fetchall()
            cur.execute("""
                SELECT id, tipo, mensaje, creado_el FROM alertas_mesa
                WHERE mesa_id = %s AND atendida = false ORDER BY creado_el
            """, (mesa["id"],))
            solicitudes = cur.fetchall()
    return {"mesa": mesa, "partida": partida, "sets": sets, "solicitudes": solicitudes}


@router.post("/mesa/{numero}/partida")
def nueva_partida(numero: int, req: NuevaPartidaRequest):
    nombres = [n.strip() for n in req.jugadores if n and n.strip()]
    if len(nombres) < 2 or len(nombres) > 4:
        raise HTTPException(status_code=400, detail="La partida debe tener 2, 3 o 4 jugadores")
    if req.meta_carambolas is not None and req.meta_carambolas <= 0:
        raise HTTPException(status_code=400, detail="La meta de carambolas debe ser mayor a 0")
    mesa = _mesa_por_numero(numero)
    if not mesa.get("sesion"):
        raise HTTPException(status_code=400, detail="La mesa no estÃ¡ abierta. Solicita la apertura en caja.")
    sid = mesa["sesion"]["sesion_id"]
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_kiosco(cur)
            cur.execute("SELECT COALESCE(MAX(numero_set), 0) AS n FROM partidas_mesa WHERE sesion_id = %s", (sid,))
            siguiente = int(cur.fetchone()["n"]) + 1
            cur.execute("""
                UPDATE partidas_mesa SET estado = 'finalizada', finalizado_el = CURRENT_TIMESTAMP
                WHERE sesion_id = %s AND estado = 'en_juego'
            """, (sid,))
            cur.execute("""
                INSERT INTO partidas_mesa (sesion_id, mesa_id, numero_set, num_jugadores, meta_carambolas)
                VALUES (%s, %s, %s, %s, %s) RETURNING id
            """, (sid, mesa["id"], siguiente, len(nombres), req.meta_carambolas))
            pid = cur.fetchone()["id"]
            for i, nombre in enumerate(nombres, start=1):
                cur.execute(
                    "INSERT INTO jugadores_partida (partida_id, posicion, nombre) VALUES (%s, %s, %s)",
                    (pid, i, nombre[:100]),
                )
            if siguiente > 1:
                cur.execute(
                    "INSERT INTO alertas_mesa (mesa_id, tipo, mensaje) VALUES (%s, 'nuevo_set', %s)",
                    (mesa["id"], f"Mesa {numero}: iniciÃ³ el set #{siguiente}"),
                )
            return {"ok": True, "partida": _partida_actual(cur, sid)}


def _cargar_partida_en_juego(cur, partida_id):
    cur.execute("SELECT * FROM partidas_mesa WHERE id = %s", (partida_id,))
    partida = cur.fetchone()
    if not partida:
        raise HTTPException(status_code=404, detail="Partida no encontrada")
    if partida["estado"] != "en_juego":
        raise HTTPException(status_code=400, detail="La partida ya finalizÃ³. Inicia un nuevo set.")
    return partida


@router.post("/partida/{partida_id}/tacada")
def registrar_tacada(partida_id: str, req: TacadaRequest):
    if req.puntos < 0 or req.puntos > 99:
        raise HTTPException(status_code=400, detail="Tacada invÃ¡lida")
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_kiosco(cur)
            partida = _cargar_partida_en_juego(cur, partida_id)
            cur.execute("""
                UPDATE jugadores_partida
                SET puntos = puntos + %s, entradas = entradas + 1,
                    mayor_tacada = GREATEST(mayor_tacada, %s)
                WHERE id = %s AND partida_id = %s
                RETURNING posicion, puntos
            """, (req.puntos, req.puntos, req.jugador_id, partida_id))
            jug = cur.fetchone()
            if not jug:
                raise HTTPException(status_code=404, detail="Jugador no pertenece a la partida")
            meta = partida["meta_carambolas"]
            if meta and jug["puntos"] >= meta:
                cur.execute("""
                    UPDATE partidas_mesa SET estado = 'finalizada', ganador_posicion = %s,
                        finalizado_el = CURRENT_TIMESTAMP WHERE id = %s
                """, (jug["posicion"], partida_id))
            else:
                siguiente = jug["posicion"] % int(partida["num_jugadores"]) + 1
                cur.execute("UPDATE partidas_mesa SET turno_posicion = %s WHERE id = %s", (siguiente, partida_id))
            return {"ok": True, "partida": _partida_actual(cur, partida["sesion_id"])}


@router.post("/partida/{partida_id}/ajustar")
def ajustar_puntos(partida_id: str, req: AjusteRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_kiosco(cur)
            partida = _cargar_partida_en_juego(cur, partida_id)
            cur.execute("""
                UPDATE jugadores_partida SET puntos = GREATEST(0, puntos + %s)
                WHERE id = %s AND partida_id = %s RETURNING id
            """, (req.delta, req.jugador_id, partida_id))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Jugador no pertenece a la partida")
            return {"ok": True, "partida": _partida_actual(cur, partida["sesion_id"])}


@router.post("/partida/{partida_id}/turno/{posicion}")
def cambiar_turno(partida_id: str, posicion: int):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_kiosco(cur)
            partida = _cargar_partida_en_juego(cur, partida_id)
            if posicion < 1 or posicion > int(partida["num_jugadores"]):
                raise HTTPException(status_code=400, detail="Turno invÃ¡lido")
            cur.execute("UPDATE partidas_mesa SET turno_posicion = %s WHERE id = %s", (posicion, partida_id))
            return {"ok": True, "partida": _partida_actual(cur, partida["sesion_id"])}


@router.post("/mesa/{numero}/solicitud")
def crear_solicitud(numero: int, req: SolicitudRequest):
    if req.tipo not in TIPOS_SOLICITUD:
        raise HTTPException(status_code=400, detail="Tipo de solicitud invÃ¡lido")
    mesa = _mesa_por_numero(numero)
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_kiosco(cur)
            cur.execute("""
                SELECT id FROM alertas_mesa WHERE mesa_id = %s AND tipo = %s AND atendida = false LIMIT 1
            """, (mesa["id"], req.tipo))
            existente = cur.fetchone()
            if existente:
                return {"ok": True, "duplicada": True, "alerta_id": existente["id"]}
            mensaje = f"Mesa {numero}: {TIPOS_SOLICITUD[req.tipo]}"
            if req.detalle:
                mensaje = f"{mensaje} ({req.detalle.strip()[:80]})"
            cur.execute("""
                INSERT INTO alertas_mesa (mesa_id, tipo, mensaje) VALUES (%s, %s, %s) RETURNING id
            """, (mesa["id"], req.tipo, mensaje[:255]))
            return {"ok": True, "duplicada": False, "alerta_id": cur.fetchone()["id"]}
