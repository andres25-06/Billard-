# pyright: reportArgumentType=false, reportCallIssue=false, reportIndexIssue=false, reportOptionalSubscript=false, reportGeneralTypeIssues=false
"""Entorno 1 (Vendedor/Dueño) y Entorno 3 (Smart TV): gestión de campeonatos, grupos, llaves y partidas en vivo."""
import random
from typing import List, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.core.database import get_db
from app.api.dueno.mesas import listar_mesas

router = APIRouter(prefix="/api/campeonatos", tags=["Campeonatos y Smart TV"])

_TORNEOS_LISTOS = False


def _asegurar_tablas_torneos(cur):
    global _TORNEOS_LISTOS
    if _TORNEOS_LISTOS:
        return
    cur.execute("""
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
            vista_tv VARCHAR(20) NOT NULL DEFAULT 'grupos',
            carrusel_tv_activo BOOLEAN NOT NULL DEFAULT FALSE,
            carrusel_tv_inicio TIMESTAMPTZ,
            sorteo_tv_inicio TIMESTAMPTZ,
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
            fase VARCHAR(30) NOT NULL DEFAULT 'grupos' CHECK (fase IN ('grupos', 'octavos', 'cuartos', 'semifinal', 'final')),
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
        ALTER TABLE torneos ADD COLUMN IF NOT EXISTS vista_tv VARCHAR(20) NOT NULL DEFAULT 'grupos';
        ALTER TABLE torneos ADD COLUMN IF NOT EXISTS carrusel_tv_activo BOOLEAN NOT NULL DEFAULT FALSE;
        ALTER TABLE torneos ADD COLUMN IF NOT EXISTS carrusel_tv_inicio TIMESTAMPTZ;
        ALTER TABLE torneos ADD COLUMN IF NOT EXISTS sorteo_tv_inicio TIMESTAMPTZ;
        ALTER TABLE torneo_jugadores ADD COLUMN IF NOT EXISTS meta_carambolas INT NOT NULL DEFAULT 30;
        ALTER TABLE torneo_jugadores ADD COLUMN IF NOT EXISTS penaltis INT;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS meta1 INT NOT NULL DEFAULT 30;
        ALTER TABLE torneo_partidas DROP CONSTRAINT IF EXISTS torneo_partidas_fase_check;
        ALTER TABLE torneo_partidas ADD CONSTRAINT torneo_partidas_fase_check
            CHECK (fase IN ('grupos', 'octavos', 'cuartos', 'semifinal', 'final'));
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS meta2 INT NOT NULL DEFAULT 30;
        ALTER TABLE torneos ADD COLUMN IF NOT EXISTS limite_entradas INT;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS limite_entradas INT;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS num_sets INT NOT NULL DEFAULT 1;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set_actual INT NOT NULL DEFAULT 1;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set1_meta1 INT;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set1_meta2 INT;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set1_puntos1 INT NOT NULL DEFAULT 0;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set1_puntos2 INT NOT NULL DEFAULT 0;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set2_meta1 INT;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set2_meta2 INT;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set2_puntos1 INT NOT NULL DEFAULT 0;
        ALTER TABLE torneo_partidas ADD COLUMN IF NOT EXISTS set2_puntos2 INT NOT NULL DEFAULT 0;
        CREATE INDEX IF NOT EXISTS idx_torneo_grupos_torneo ON torneo_grupos(torneo_id);
        CREATE INDEX IF NOT EXISTS idx_torneo_jugadores_grupo ON torneo_jugadores(grupo_id);
        CREATE INDEX IF NOT EXISTS idx_torneo_partidas_torneo ON torneo_partidas(torneo_id);
    """)
    _TORNEOS_LISTOS = True


class CrearTorneoRequest(BaseModel):
    nombre: str
    modalidad: str = "Tres Bandas"
    meta_carambolas: int = 30
    jugadores_por_grupo: int = 3
    clasifican_por_grupo: int = 2
    bolsa_premio: float = 0
    num_grupos_iniciales: int = 4
    limite_entradas: Optional[int] = None


class ConfigTorneoEntradasRequest(BaseModel):
    limite_entradas: Optional[int] = None


class ConfigPartidaRequest(BaseModel):
    puntos1: Optional[int] = None
    puntos2: Optional[int] = None
    entradas1: Optional[int] = None
    entradas2: Optional[int] = None
    meta1: Optional[int] = None
    meta2: Optional[int] = None
    limite_entradas: Optional[int] = None
    sin_limite_entradas: Optional[bool] = None
    num_sets: Optional[int] = None
    set_actual: Optional[int] = None
    set1_meta1: Optional[int] = None
    set1_meta2: Optional[int] = None
    set1_puntos1: Optional[int] = None
    set1_puntos2: Optional[int] = None
    set2_meta1: Optional[int] = None
    set2_meta2: Optional[int] = None
    set2_puntos1: Optional[int] = None
    set2_puntos2: Optional[int] = None


class JugadorGrupoInput(BaseModel):
    nombre: str
    meta_carambolas: Optional[int] = None


class GrupoRequest(BaseModel):
    nombre: str
    mesa_numero: Optional[int] = None
    jugadores: List[str] = []
    jugadores_detalle: Optional[List[JugadorGrupoInput]] = None


class NuevaPartidaTorneoRequest(BaseModel):
    fase: str = "grupos"
    grupo_id: Optional[str] = None
    ronda_label: str
    mesa_numero: Optional[int] = None
    jugador1_nombre: str
    jugador2_nombre: str
    meta1: Optional[int] = None
    meta2: Optional[int] = None
    meta_carambolas: Optional[int] = None


class AccionPartidaRequest(BaseModel):
    accion: str  # iniciar | punto1 | punto2 | restar1 | restar2 | finalizar | cambiar_mesa
    mesa_numero: Optional[int] = None
    delta: int = 1


class PenaltiJugadorInput(BaseModel):
    jugador_id: str
    bolas: int = 0


class PenaltisGrupoRequest(BaseModel):
    resultados: List[PenaltiJugadorInput]


class VistaTVRequest(BaseModel):
    vista: str  # grupos | llaves


class CarruselTVRequest(BaseModel):
    activo: bool


def _mesas_tres_bandas(cur) -> List[int]:
    cur.execute("SELECT numero FROM mesas WHERE tipo = 'tres_bandas' ORDER BY numero ASC")
    nums = [int(r["numero"]) for r in cur.fetchall() if r.get("numero") is not None]
    return nums or [1, 2, 3]


def _validar_mesa_tres_bandas(cur, mesa_numero: Optional[int]) -> None:
    if mesa_numero is None:
        return
    cur.execute("SELECT tipo FROM mesas WHERE numero = %s", (mesa_numero,))
    m = cur.fetchone()
    if m and m.get("tipo") != "tres_bandas":
        raise HTTPException(
            status_code=400,
            detail=f"La Mesa {mesa_numero} es de Pool y no participa en campeonatos de Tres Bandas",
        )


def _recalcular_clasificados_grupo(cur, grupo_id: str, clasifican: int):
    cur.execute("""
        SELECT id, puntos, pg FROM torneo_jugadores
        WHERE grupo_id = %s
        ORDER BY puntos DESC, pg DESC, COALESCE(penaltis, -1) DESC, carambolas DESC, posicion ASC
    """, (grupo_id,))
    filas = cur.fetchall()
    for idx, f in enumerate(filas, start=1):
        tiene_victoria = int(f.get("puntos") or 0) > 0 or int(f.get("pg") or 0) > 0
        cur.execute(
            "UPDATE torneo_jugadores SET clasificado = %s WHERE id = %s",
            (idx <= clasifican and tiene_victoria, f["id"]),
        )


def _cargar_torneo_completo(cur, torneo_id: Optional[str] = None):
    cur.execute("""
        SELECT id, nombre, modalidad, meta_carambolas, limite_entradas, jugadores_por_grupo,
               clasifican_por_grupo, bolsa_premio, estado, campeon_nombre, vista_tv,
               carrusel_tv_activo, carrusel_tv_inicio, sorteo_tv_inicio, creado_el
        FROM torneos
        ORDER BY CASE WHEN estado = 'en_curso' THEN 0 ELSE 1 END, creado_el DESC
    """)
    torneos = cur.fetchall()
    if not torneos:
        return {"torneo": None, "torneos": [], "grupos": [], "partidas": []}

    elegido = None
    if torneo_id:
        for t in torneos:
            if str(t["id"]) == str(torneo_id):
                elegido = t
                break
    if not elegido:
        elegido = torneos[0]

    tid = elegido["id"]
    cur.execute("""
        SELECT id, nombre, mesa_numero, orden
        FROM torneo_grupos
        WHERE torneo_id = %s
        ORDER BY orden ASC, nombre ASC
    """, (tid,))
    grupos = cur.fetchall()

    cur.execute("""
        SELECT id, grupo_id, nombre, pj, pg, puntos, carambolas, entradas, meta_carambolas, penaltis, clasificado, posicion
        FROM torneo_jugadores
        WHERE torneo_id = %s
        ORDER BY puntos DESC, pg DESC, COALESCE(penaltis, -1) DESC, carambolas DESC, posicion ASC
    """, (tid,))
    jugadores_todos = cur.fetchall()
    mapa_jug = {}
    for j in jugadores_todos:
        gid = str(j["grupo_id"])
        prom = f"{(j['carambolas'] / j['entradas']):.3f}" if j["entradas"] else "0.000"
        mapa_jug.setdefault(gid, []).append({**j, "prom": prom})

    for g in grupos:
        g["jugadores"] = mapa_jug.get(str(g["id"]), [])

    cur.execute("""
        SELECT id, fase, grupo_id, ronda_label, mesa_numero, jugador1_nombre, jugador2_nombre,
               puntos1, puntos2, entradas1, entradas2, meta1, meta2, meta_carambolas,
               limite_entradas, num_sets, set_actual,
               set1_meta1, set1_meta2, set1_puntos1, set1_puntos2,
               set2_meta1, set2_meta2, set2_puntos1, set2_puntos2,
               estado, ganador_nombre, orden
        FROM torneo_partidas
        WHERE torneo_id = %s
        ORDER BY CASE fase
            WHEN 'grupos' THEN 1
            WHEN 'octavos' THEN 2
            WHEN 'cuartos' THEN 3
            WHEN 'semifinal' THEN 4
            ELSE 5
        END, orden ASC, creado_el ASC
    """, (tid,))
    partidas = cur.fetchall()

    # Auto-reparar llaves con ganador 'Por definir' o siguiente fase sin actualizar
    necesita_sync = any(
        (p["estado"] == "finalizada" and (not p["ganador_nombre"] or p["ganador_nombre"] == "Por definir"))
        or (p["fase"] in ("cuartos", "semifinal", "final") and (p["jugador1_nombre"] == "Por definir" or p["jugador2_nombre"] == "Por definir"))
        for p in partidas
    )
    if necesita_sync:
        reparado = False
        for p in partidas:
            if p["estado"] == "finalizada" and (not p["ganador_nombre"] or p["ganador_nombre"] == "Por definir"):
                j1, j2 = p["jugador1_nombre"], p["jugador2_nombre"]
                if j1 != "Por definir" and j2 != "Por definir":
                    gan_real = j1 if int(p["puntos1"] or 0) >= int(p["puntos2"] or 0) else j2
                    cur.execute("UPDATE torneo_partidas SET ganador_nombre = %s WHERE id = %s", (gan_real, p["id"]))
                    reparado = True
        meta_torneo = int(elegido["meta_carambolas"] or 30)
        for f_prev in ("octavos", "cuartos", "semifinal"):
            if any(p["fase"] == f_prev and p["estado"] == "finalizada" for p in partidas):
                _avanzar_llave_si_corresponde(cur, str(tid), f_prev, meta_torneo)
                reparado = True
        if reparado:
            cur.execute("""
                SELECT id, fase, grupo_id, ronda_label, mesa_numero, jugador1_nombre, jugador2_nombre,
                       puntos1, puntos2, entradas1, entradas2, meta1, meta2, meta_carambolas,
                       limite_entradas, num_sets, set_actual,
                       set1_meta1, set1_meta2, set1_puntos1, set1_puntos2,
                       set2_meta1, set2_meta2, set2_puntos1, set2_puntos2,
                       estado, ganador_nombre, orden
                FROM torneo_partidas
                WHERE torneo_id = %s
                ORDER BY CASE fase
                    WHEN 'grupos' THEN 1
                    WHEN 'octavos' THEN 2
                    WHEN 'cuartos' THEN 3
                    WHEN 'semifinal' THEN 4
                    ELSE 5
                END, orden ASC, creado_el ASC
            """, (tid,))
            partidas = cur.fetchall()

    return {
        "torneo": {**elegido, "bolsa_premio": float(elegido["bolsa_premio"] or 0)},
        "torneos": [{**t, "bolsa_premio": float(t["bolsa_premio"] or 0)} for t in torneos],
        "grupos": grupos,
        "partidas": partidas,
    }


@router.get("/activo")
def obtener_torneo_activo(torneo_id: Optional[str] = None):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            return _cargar_torneo_completo(cur, torneo_id)


@router.post("")
def crear_torneo(req: CrearTorneoRequest):
    nombre = req.nombre.strip()
    if not nombre:
        raise HTTPException(status_code=400, detail="El nombre del torneo es obligatorio")
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            limite_ent = int(req.limite_entradas) if req.limite_entradas and int(req.limite_entradas) > 0 else None
            cur.execute("""
                INSERT INTO torneos (nombre, modalidad, meta_carambolas, limite_entradas, jugadores_por_grupo, clasifican_por_grupo, bolsa_premio)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                RETURNING id
            """, (
                nombre,
                req.modalidad.strip() or "Tres Bandas",
                max(5, req.meta_carambolas),
                limite_ent,
                max(2, min(6, req.jugadores_por_grupo)),
                max(1, min(4, req.clasifican_por_grupo)),
                max(0.0, float(req.bolsa_premio or 0)),
            ))
            torneo_id = cur.fetchone()["id"]

            meta_default = max(5, req.meta_carambolas)
            num_grupos = max(0, min(8, req.num_grupos_iniciales))
            cur.execute("SELECT numero FROM mesas WHERE tipo = 'tres_bandas' ORDER BY numero ASC")
            mesas_tb = [int(r["numero"]) for r in cur.fetchall() if r.get("numero") is not None] or [1, 2, 3]
            for idx in range(num_grupos):
                letra = chr(65 + idx)
                cur.execute("""
                    INSERT INTO torneo_grupos (torneo_id, nombre, mesa_numero, orden)
                    VALUES (%s, %s, %s, %s) RETURNING id
                """, (torneo_id, f"Grupo {letra}", mesas_tb[idx % len(mesas_tb)], idx + 1))
                gid = cur.fetchone()["id"]
                for jpos in range(1, max(2, min(6, req.jugadores_por_grupo)) + 1):
                    cur.execute("""
                        INSERT INTO torneo_jugadores (torneo_id, grupo_id, nombre, meta_carambolas, posicion)
                        VALUES (%s, %s, %s, %s, %s)
                    """, (torneo_id, gid, f"Jugador {letra}{jpos}", meta_default, jpos))

            return _cargar_torneo_completo(cur, str(torneo_id))


def _extraer_jugadores_grupo(req: GrupoRequest, meta_default: int):
    if req.jugadores_detalle:
        items = [
            (j.nombre.strip()[:100], max(1, int(j.meta_carambolas or meta_default)))
            for j in req.jugadores_detalle
            if j.nombre and j.nombre.strip()
        ]
    else:
        items = [(n.strip()[:100], meta_default) for n in req.jugadores if n and n.strip()]
    vistos = set()
    for nom, _ in items:
        clave = nom.lower()
        if clave in vistos:
            raise HTTPException(status_code=400, detail=f"No se puede repetir al jugador '{nom}' en el mismo grupo")
        vistos.add(clave)
    return items


@router.post("/{torneo_id}/grupos")
def agregar_grupo(torneo_id: str, req: GrupoRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            _validar_mesa_tres_bandas(cur, req.mesa_numero)
            cur.execute("SELECT meta_carambolas FROM torneos WHERE id = %s", (torneo_id,))
            t = cur.fetchone()
            if not t:
                raise HTTPException(status_code=404, detail="Torneo no encontrado")
            cur.execute("SELECT COUNT(*) AS c FROM torneo_partidas WHERE torneo_id = %s", (torneo_id,))
            if cur.fetchone()["c"] > 0:
                raise HTTPException(status_code=400, detail="No se pueden agregar más grupos porque el torneo ya inició")
            items = _extraer_jugadores_grupo(req, int(t["meta_carambolas"]))
            if len(items) < 2:
                raise HTTPException(status_code=400, detail="Un grupo debe tener al menos 2 jugadores")
            cur.execute("SELECT nombre FROM torneo_jugadores WHERE torneo_id = %s", (torneo_id,))
            ya_en_torneo = {str(r["nombre"]).strip().lower() for r in cur.fetchall() if r.get("nombre")}
            for nom, _ in items:
                if nom.lower() in ya_en_torneo:
                    raise HTTPException(status_code=400, detail=f"El jugador '{nom}' ya pertenece a otro grupo de este torneo")
            cur.execute("SELECT COALESCE(MAX(orden), 0) + 1 AS prox FROM torneo_grupos WHERE torneo_id = %s", (torneo_id,))
            orden = cur.fetchone()["prox"]
            cur.execute("""
                INSERT INTO torneo_grupos (torneo_id, nombre, mesa_numero, orden)
                VALUES (%s, %s, %s, %s) RETURNING id
            """, (torneo_id, req.nombre.strip() or f"Grupo {orden}", req.mesa_numero, orden))
            gid = cur.fetchone()["id"]
            for pos, (nom, meta_j) in enumerate(items, start=1):
                cur.execute("""
                    INSERT INTO torneo_jugadores (torneo_id, grupo_id, nombre, meta_carambolas, posicion)
                    VALUES (%s, %s, %s, %s, %s)
                """, (torneo_id, gid, nom, meta_j, pos))
            return _cargar_torneo_completo(cur, torneo_id)


@router.put("/grupos/{grupo_id}")
def editar_grupo(grupo_id: str, req: GrupoRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            _validar_mesa_tres_bandas(cur, req.mesa_numero)
            cur.execute("""
                SELECT g.torneo_id, t.meta_carambolas
                FROM torneo_grupos g JOIN torneos t ON t.id = g.torneo_id
                WHERE g.id = %s
            """, (grupo_id,))
            g = cur.fetchone()
            if not g:
                raise HTTPException(status_code=404, detail="Grupo no encontrado")
            items = _extraer_jugadores_grupo(req, int(g["meta_carambolas"]))
            if len(items) < 2:
                raise HTTPException(status_code=400, detail="Un grupo debe tener al menos 2 jugadores")
            cur.execute(
                "SELECT nombre FROM torneo_jugadores WHERE torneo_id = %s AND grupo_id <> %s",
                (g["torneo_id"], grupo_id),
            )
            ya_en_otros = {str(r["nombre"]).strip().lower() for r in cur.fetchall() if r.get("nombre")}
            for nom, _ in items:
                if nom.lower() in ya_en_otros:
                    raise HTTPException(status_code=400, detail=f"El jugador '{nom}' ya pertenece a otro grupo de este torneo")
            cur.execute("""
                UPDATE torneo_grupos SET nombre = %s, mesa_numero = %s WHERE id = %s
            """, (req.nombre.strip(), req.mesa_numero, grupo_id))

            cur.execute("""
                SELECT id FROM torneo_jugadores WHERE grupo_id = %s ORDER BY posicion ASC
            """, (grupo_id,))
            existentes = cur.fetchall()
            for idx, (nom, meta_j) in enumerate(items):
                if idx < len(existentes):
                    cur.execute(
                        "UPDATE torneo_jugadores SET nombre = %s, meta_carambolas = %s WHERE id = %s",
                        (nom, meta_j, existentes[idx]["id"]),
                    )
                else:
                    cur.execute("""
                        INSERT INTO torneo_jugadores (torneo_id, grupo_id, nombre, meta_carambolas, posicion)
                        VALUES (%s, %s, %s, %s, %s)
                    """, (g["torneo_id"], grupo_id, nom, meta_j, idx + 1))
            if len(existentes) > len(items):
                for extra in existentes[len(items):]:
                    cur.execute("DELETE FROM torneo_jugadores WHERE id = %s", (extra["id"],))
            return _cargar_torneo_completo(cur, str(g["torneo_id"]))


@router.post("/grupos/{grupo_id}/penaltis")
def registrar_penaltis_grupo(grupo_id: str, req: PenaltisGrupoRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute("""
                SELECT g.torneo_id, t.clasifican_por_grupo
                FROM torneo_grupos g JOIN torneos t ON t.id = g.torneo_id
                WHERE g.id = %s
            """, (grupo_id,))
            g = cur.fetchone()
            if not g:
                raise HTTPException(status_code=404, detail="Grupo no encontrado")
            for item in req.resultados:
                cur.execute(
                    "UPDATE torneo_jugadores SET penaltis = %s WHERE id = %s AND grupo_id = %s",
                    (max(0, int(item.bolas)), item.jugador_id, grupo_id),
                )
            _recalcular_clasificados_grupo(cur, grupo_id, int(g["clasifican_por_grupo"]))
            return _cargar_torneo_completo(cur, str(g["torneo_id"]))


@router.delete("/grupos/{grupo_id}")
def eliminar_grupo(grupo_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute("SELECT torneo_id FROM torneo_grupos WHERE id = %s", (grupo_id,))
            g = cur.fetchone()
            if not g:
                raise HTTPException(status_code=404, detail="Grupo no encontrado")
            cur.execute("DELETE FROM torneo_grupos WHERE id = %s", (grupo_id,))
            return _cargar_torneo_completo(cur, str(g["torneo_id"]))


@router.post("/{torneo_id}/generar-partidas")
def generar_partidas_grupos(torneo_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute("SELECT meta_carambolas FROM torneos WHERE id = %s", (torneo_id,))
            t = cur.fetchone()
            if not t:
                raise HTTPException(status_code=404, detail="Torneo no encontrado")
            cur.execute("SELECT COUNT(*) AS c FROM torneo_partidas WHERE torneo_id = %s AND fase = 'grupos'", (torneo_id,))
            if cur.fetchone()["c"] > 0:
                raise HTTPException(status_code=400, detail="Las partidas de este campeonato ya fueron generadas")
            meta = int(t["meta_carambolas"])

            cur.execute("SELECT id, nombre, mesa_numero FROM torneo_grupos WHERE torneo_id = %s ORDER BY orden ASC", (torneo_id,))
            grupos = cur.fetchall()
            creadas = 0
            orden_global = 1
            for g in grupos:
                cur.execute("SELECT COUNT(*) AS c FROM torneo_partidas WHERE torneo_id = %s AND grupo_id = %s", (torneo_id, g["id"]))
                if cur.fetchone()["c"] > 0:
                    continue
                cur.execute("SELECT nombre, meta_carambolas FROM torneo_jugadores WHERE grupo_id = %s ORDER BY posicion ASC", (g["id"],))
                jugs = cur.fetchall()
                fecha = 1
                for i in range(len(jugs)):
                    for j in range(i + 1, len(jugs)):
                        m1 = int(jugs[i]["meta_carambolas"] or meta)
                        m2 = int(jugs[j]["meta_carambolas"] or meta)
                        cur.execute("""
                            INSERT INTO torneo_partidas (
                                torneo_id, fase, grupo_id, ronda_label, mesa_numero,
                                jugador1_nombre, jugador2_nombre, meta1, meta2, meta_carambolas, estado, orden
                            ) VALUES (%s, 'grupos', %s, %s, %s, %s, %s, %s, %s, %s, 'pendiente', %s)
                        """, (
                            torneo_id, g["id"], f"{g['nombre']} · Fecha {fecha}",
                            g["mesa_numero"], jugs[i]["nombre"], jugs[j]["nombre"], m1, m2, max(m1, m2), orden_global,
                        ))
                        fecha += 1
                        orden_global += 1
                        creadas += 1
            data = _cargar_torneo_completo(cur, torneo_id)
            data["creadas"] = creadas
            return data


@router.post("/{torneo_id}/partidas")
def crear_partida_torneo(torneo_id: str, req: NuevaPartidaTorneoRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            _validar_mesa_tres_bandas(cur, req.mesa_numero)
            cur.execute("SELECT meta_carambolas FROM torneos WHERE id = %s", (torneo_id,))
            t = cur.fetchone()
            if not t:
                raise HTTPException(status_code=404, detail="Torneo no encontrado")
            cur.execute("SELECT COUNT(*) AS c FROM torneo_partidas WHERE torneo_id = %s", (torneo_id,))
            if cur.fetchone()["c"] > 0:
                raise HTTPException(status_code=400, detail="No se pueden agregar más partidas porque el torneo ya inició")
            meta_def = req.meta_carambolas or int(t["meta_carambolas"])
            m1 = req.meta1 or meta_def
            m2 = req.meta2 or meta_def
            cur.execute("SELECT COALESCE(MAX(orden), 0) + 1 AS prox FROM torneo_partidas WHERE torneo_id = %s", (torneo_id,))
            orden = cur.fetchone()["prox"]
            cur.execute("""
                INSERT INTO torneo_partidas (
                    torneo_id, fase, grupo_id, ronda_label, mesa_numero,
                    jugador1_nombre, jugador2_nombre, meta1, meta2, meta_carambolas, estado, orden
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'en_juego', %s)
            """, (
                torneo_id,
                req.fase,
                req.grupo_id,
                req.ronda_label.strip() or "Partida",
                req.mesa_numero,
                req.jugador1_nombre.strip(),
                req.jugador2_nombre.strip(),
                m1,
                m2,
                max(m1, m2),
                orden,
            ))
            return _cargar_torneo_completo(cur, torneo_id)


@router.post("/{torneo_id}/generar-llaves")
def generar_llaves(torneo_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute("SELECT meta_carambolas, clasifican_por_grupo FROM torneos WHERE id = %s", (torneo_id,))
            t = cur.fetchone()
            if not t:
                raise HTTPException(status_code=404, detail="Torneo no encontrado")
            meta = int(t["meta_carambolas"])
            clasif_n = int(t["clasifican_por_grupo"])

            cur.execute("SELECT id FROM torneo_grupos WHERE torneo_id = %s ORDER BY orden ASC", (torneo_id,))
            grupos = cur.fetchall()
            lideres = []
            segundos = []
            for g in grupos:
                cur.execute("""
                    SELECT nombre, meta_carambolas FROM torneo_jugadores
                    WHERE grupo_id = %s AND (puntos > 0 OR pg > 0)
                    ORDER BY puntos DESC, pg DESC, COALESCE(penaltis, -1) DESC, carambolas DESC, posicion ASC
                    LIMIT %s
                """, (g["id"], clasif_n))
                filas_g = [(r["nombre"], int(r["meta_carambolas"] or meta)) for r in cur.fetchall()]
                if filas_g:
                    lideres.append(filas_g[0])
                if len(filas_g) > 1:
                    segundos.extend(filas_g[1:])

            total_clasif = len(lideres) + len(segundos)
            if total_clasif < 2:
                raise HTTPException(status_code=400, detail="Se necesitan al menos 2 clasificados para generar llaves")

            cur.execute("DELETE FROM torneo_partidas WHERE torneo_id = %s AND fase IN ('octavos', 'cuartos', 'semifinal', 'final')", (torneo_id,))

            random.shuffle(lideres)
            random.shuffle(segundos)
            pares = []
            while lideres and segundos:
                pares.append((lideres.pop(0), segundos.pop(0)))
            restantes = lideres + segundos
            for i in range(0, len(restantes) - 1, 2):
                pares.append((restantes[i], restantes[i + 1]))

            if total_clasif >= 9:
                fase = "octavos"
                etiqueta = "Octavos"
                pares = pares[:8]
            elif total_clasif >= 5:
                fase = "cuartos"
                etiqueta = "Cuartos"
                pares = pares[:4]
            elif total_clasif >= 3:
                fase = "semifinal"
                etiqueta = "Semifinal"
                pares = pares[:2]
            else:
                fase = "final"
                etiqueta = "Gran Final"
                pares = pares[:1]

            mesas_tb = _mesas_tres_bandas(cur)
            for idx, ((j1, m1), (j2, m2)) in enumerate(pares, start=1):
                cur.execute("""
                    INSERT INTO torneo_partidas (
                        torneo_id, fase, ronda_label, mesa_numero,
                        jugador1_nombre, jugador2_nombre, meta1, meta2, meta_carambolas, estado, orden
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'pendiente', %s)
                """, (
                    torneo_id, fase,
                    etiqueta if fase == "final" else f"{etiqueta} #{idx}",
                    mesas_tb[(idx - 1) % len(mesas_tb)], j1, j2, m1, m2, max(m1, m2), idx,
                ))
            cur.execute(
                "UPDATE torneos SET vista_tv = 'llaves', sorteo_tv_inicio = CURRENT_TIMESTAMP, actualizado_el = CURRENT_TIMESTAMP WHERE id = %s",
                (torneo_id,),
            )
            return _cargar_torneo_completo(cur, torneo_id)


def _avanzar_llave_si_corresponde(cur, torneo_id: str, fase: str, meta: int):
    transicion = {"octavos": "cuartos", "cuartos": "semifinal", "semifinal": "final"}
    if fase not in transicion:
        return
    cur.execute("""
        SELECT ganador_nombre, estado, orden, jugador1_nombre, jugador2_nombre, puntos1, puntos2
        FROM torneo_partidas
        WHERE torneo_id = %s AND fase = %s ORDER BY orden ASC
    """, (torneo_id, fase))
    filas = cur.fetchall()
    if not filas:
        return

    def _ganador_real(f):
        if not f or f["estado"] != "finalizada":
            return "Por definir"
        g = f.get("ganador_nombre")
        if g and g != "Por definir" and g in (f.get("jugador1_nombre"), f.get("jugador2_nombre")):
            return g
        j1, j2 = f.get("jugador1_nombre") or "Por definir", f.get("jugador2_nombre") or "Por definir"
        if int(f.get("puntos1") or 0) != int(f.get("puntos2") or 0):
            cand = j1 if int(f.get("puntos1") or 0) > int(f.get("puntos2") or 0) else j2
            return cand if cand != "Por definir" else "Por definir"
        return j1 if j1 != "Por definir" else j2

    siguiente_fase = "final" if len(filas) == 2 else transicion[fase]
    cur.execute("SELECT nombre, meta_carambolas FROM torneo_jugadores WHERE torneo_id = %s", (torneo_id,))
    metas_por_nombre = {r["nombre"]: int(r["meta_carambolas"] or meta) for r in cur.fetchall()}
    mesas_tb = _mesas_tres_bandas(cur)
    etiquetas = {"cuartos": "Cuartos", "semifinal": "Semifinal", "final": "Gran Final"}

    for i in range(0, len(filas), 2):
        idx = (i // 2) + 1
        f1 = filas[i]
        f2 = filas[i + 1] if i + 1 < len(filas) else None
        g1 = _ganador_real(f1)
        g2 = _ganador_real(f2)
        if g1 == "Por definir" and g2 == "Por definir":
            continue

        m1 = metas_por_nombre.get(g1, meta) if g1 != "Por definir" else meta
        m2 = metas_por_nombre.get(g2, meta) if g2 != "Por definir" else meta
        label = "Gran Final" if siguiente_fase == "final" else f"{etiquetas[siguiente_fase]} #{idx}"

        if siguiente_fase == "final":
            cur.execute("""
                SELECT id FROM torneo_partidas
                WHERE torneo_id = %s AND fase = 'final'
                ORDER BY orden ASC, creado_el ASC LIMIT 1
            """, (torneo_id,))
        else:
            cur.execute("""
                SELECT id FROM torneo_partidas
                WHERE torneo_id = %s AND fase = %s AND orden = %s
            """, (torneo_id, siguiente_fase, idx))
        existente = cur.fetchone()
        if existente:
            cur.execute("""
                UPDATE torneo_partidas
                SET jugador1_nombre = %s,
                    jugador2_nombre = %s,
                    meta1 = %s,
                    meta2 = %s,
                    meta_carambolas = %s
                WHERE id = %s AND estado = 'pendiente'
            """, (g1, g2, m1, m2, max(m1, m2), existente["id"]))
        else:
            cur.execute("""
                INSERT INTO torneo_partidas (
                    torneo_id, fase, ronda_label, mesa_numero,
                    jugador1_nombre, jugador2_nombre, meta1, meta2, meta_carambolas, estado, orden
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'pendiente', %s)
            """, (torneo_id, siguiente_fase, label, mesas_tb[(idx - 1) % len(mesas_tb)], g1, g2, m1, m2, max(m1, m2), idx))


@router.post("/partidas/{partida_id}/accion")
def accion_partida_torneo(partida_id: str, req: AccionPartidaRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute("SELECT * FROM torneo_partidas WHERE id = %s", (partida_id,))
            p = cur.fetchone()
            if not p:
                raise HTTPException(status_code=404, detail="Partida no encontrada")

            tid = str(p["torneo_id"])
            if req.accion == "iniciar":
                if p["jugador1_nombre"] == "Por definir" or p["jugador2_nombre"] == "Por definir":
                    cur.execute("SELECT meta_carambolas FROM torneos WHERE id = %s", (tid,))
                    t_meta = cur.fetchone()
                    meta_t = int(t_meta["meta_carambolas"] or 30) if t_meta else 30
                    for f_prev in ("octavos", "cuartos", "semifinal"):
                        _avanzar_llave_si_corresponde(cur, tid, f_prev, meta_t)
                    cur.execute("SELECT * FROM torneo_partidas WHERE id = %s", (partida_id,))
                    p = cur.fetchone()
                if p["jugador1_nombre"] == "Por definir" or p["jugador2_nombre"] == "Por definir":
                    raise HTTPException(status_code=400, detail="Esperando al ganador de la llave anterior")
                cur.execute("UPDATE torneo_partidas SET estado = 'en_juego' WHERE id = %s", (partida_id,))
            elif req.accion == "cambiar_mesa":
                _validar_mesa_tres_bandas(cur, req.mesa_numero)
                cur.execute("UPDATE torneo_partidas SET mesa_numero = %s WHERE id = %s", (req.mesa_numero, partida_id))
            elif req.accion in ("punto1", "restar1", "punto2", "restar2"):
                if p["estado"] == "finalizada":
                    raise HTTPException(status_code=400, detail="La partida ya finalizó")
                paso = max(1, min(20, int(req.delta or 1)))
                d1 = paso if req.accion == "punto1" else (-paso if req.accion == "restar1" else 0)
                d2 = paso if req.accion == "punto2" else (-paso if req.accion == "restar2" else 0)
                num_sets = int(p.get("num_sets") or 1)
                set_actual = int(p.get("set_actual") or 1)
                if num_sets == 2:
                    if set_actual == 1:
                        m1 = max(1, int(p.get("set1_meta1") or p.get("meta1") or p.get("meta_carambolas") or 15))
                        m2 = max(1, int(p.get("set1_meta2") or p.get("meta2") or p.get("meta_carambolas") or 15))
                        ns1_p1 = min(m1, max(0, int(p.get("set1_puntos1") or 0) + d1))
                        ns1_p2 = min(m2, max(0, int(p.get("set1_puntos2") or 0) + d2))
                        s2_p1 = int(p.get("set2_puntos1") or 0)
                        s2_p2 = int(p.get("set2_puntos2") or 0)
                        cur.execute("""
                            UPDATE torneo_partidas
                            SET set1_puntos1 = %s, set1_puntos2 = %s,
                                puntos1 = %s, puntos2 = %s, estado = 'en_juego'
                            WHERE id = %s
                        """, (ns1_p1, ns1_p2, ns1_p1 + s2_p1, ns1_p2 + s2_p2, partida_id))
                    else:
                        m1 = max(1, int(p.get("set2_meta1") or p.get("meta1") or p.get("meta_carambolas") or 15))
                        m2 = max(1, int(p.get("set2_meta2") or p.get("meta2") or p.get("meta_carambolas") or 15))
                        ns2_p1 = min(m1, max(0, int(p.get("set2_puntos1") or 0) + d1))
                        ns2_p2 = min(m2, max(0, int(p.get("set2_puntos2") or 0) + d2))
                        s1_p1 = int(p.get("set1_puntos1") or 0)
                        s1_p2 = int(p.get("set1_puntos2") or 0)
                        cur.execute("""
                            UPDATE torneo_partidas
                            SET set2_puntos1 = %s, set2_puntos2 = %s,
                                puntos1 = %s, puntos2 = %s, estado = 'en_juego'
                            WHERE id = %s
                        """, (ns2_p1, ns2_p2, s1_p1 + ns2_p1, s1_p2 + ns2_p2, partida_id))
                else:
                    meta1 = max(1, int(p.get("meta1") or p.get("meta_carambolas") or 30))
                    meta2 = max(1, int(p.get("meta2") or p.get("meta_carambolas") or 30))
                    cur.execute("""
                        UPDATE torneo_partidas
                        SET puntos1 = LEAST(%s, GREATEST(0, puntos1 + %s)),
                            puntos2 = LEAST(%s, GREATEST(0, puntos2 + %s)),
                            estado = 'en_juego'
                        WHERE id = %s
                    """, (meta1, d1, meta2, d2, partida_id))
            elif req.accion in ("entrada1", "restar_entrada1", "entrada2", "restar_entrada2"):
                if p["estado"] == "finalizada":
                    raise HTTPException(status_code=400, detail="La partida ya finalizó")
                cur.execute("SELECT limite_entradas FROM torneos WHERE id = %s", (tid,))
                t_row = cur.fetchone()
                lim = p.get("limite_entradas")
                if lim is None and t_row:
                    lim = t_row.get("limite_entradas")
                lim_int = int(lim) if lim and int(lim) > 0 else 9999
                de1 = 1 if req.accion == "entrada1" else (-1 if req.accion == "restar_entrada1" else 0)
                de2 = 1 if req.accion == "entrada2" else (-1 if req.accion == "restar_entrada2" else 0)
                cur.execute("""
                    UPDATE torneo_partidas
                    SET entradas1 = LEAST(%s, GREATEST(0, entradas1 + %s)),
                        entradas2 = LEAST(%s, GREATEST(0, entradas2 + %s)),
                        estado = 'en_juego'
                    WHERE id = %s
                """, (lim_int, de1, lim_int, de2, partida_id))
            elif req.accion == "cambiar_set":
                nuevo_set = 2 if int(req.delta or 1) >= 2 else 1
                cur.execute("UPDATE torneo_partidas SET set_actual = %s WHERE id = %s", (nuevo_set, partida_id))
            elif req.accion == "finalizar":
                if p["estado"] == "finalizada":
                    return _cargar_torneo_completo(cur, tid)
                if p["jugador1_nombre"] == "Por definir" or p["jugador2_nombre"] == "Por definir":
                    raise HTTPException(status_code=400, detail="Esperando al ganador de la llave anterior")
                if int(p.get("num_sets") or 1) == 2:
                    s1_p1, s1_p2 = int(p.get("set1_puntos1") or 0), int(p.get("set1_puntos2") or 0)
                    s2_p1, s2_p2 = int(p.get("set2_puntos1") or 0), int(p.get("set2_puntos2") or 0)
                    sets1 = (1 if s1_p1 > s1_p2 else 0) + (1 if s2_p1 > s2_p2 else 0)
                    sets2 = (1 if s1_p2 > s1_p1 else 0) + (1 if s2_p2 > s2_p1 else 0)
                    if sets1 != sets2:
                        ganador = p["jugador1_nombre"] if sets1 > sets2 else p["jugador2_nombre"]
                    else:
                        ganador = p["jugador1_nombre"] if int(p["puntos1"]) >= int(p["puntos2"]) else p["jugador2_nombre"]
                else:
                    ganador = p["jugador1_nombre"] if int(p["puntos1"]) >= int(p["puntos2"]) else p["jugador2_nombre"]
                cur.execute("""
                    UPDATE torneo_partidas
                    SET estado = 'finalizada', ganador_nombre = %s
                    WHERE id = %s
                """, (ganador, partida_id))

                cur.execute("SELECT meta_carambolas, clasifican_por_grupo FROM torneos WHERE id = %s", (tid,))
                torneo_info = cur.fetchone()

                if p["fase"] == "grupos" and p["grupo_id"]:
                    for nombre_j, pts_j, ent_j, gano in [
                        (p["jugador1_nombre"], int(p["puntos1"]), int(p["entradas1"] or 15), ganador == p["jugador1_nombre"]),
                        (p["jugador2_nombre"], int(p["puntos2"]), int(p["entradas2"] or 15), ganador == p["jugador2_nombre"]),
                    ]:
                        cur.execute("""
                            UPDATE torneo_jugadores
                            SET pj = pj + 1,
                                pg = pg + %s,
                                puntos = puntos + %s,
                                carambolas = carambolas + %s,
                                entradas = entradas + %s
                            WHERE grupo_id = %s AND nombre = %s
                        """, (1 if gano else 0, 1 if gano else 0, pts_j, max(1, ent_j), p["grupo_id"], nombre_j))
                    _recalcular_clasificados_grupo(cur, str(p["grupo_id"]), int(torneo_info["clasifican_por_grupo"]))
                elif p["fase"] in ("octavos", "cuartos", "semifinal"):
                    _avanzar_llave_si_corresponde(cur, tid, p["fase"], int(torneo_info["meta_carambolas"]))
                elif p["fase"] == "final":
                    cur.execute("""
                        UPDATE torneos SET campeon_nombre = %s, estado = 'finalizado', actualizado_el = CURRENT_TIMESTAMP
                        WHERE id = %s
                    """, (ganador, tid))
            else:
                raise HTTPException(status_code=400, detail="Acción no válida")

            return _cargar_torneo_completo(cur, tid)


@router.post("/{torneo_id}/vista-tv")
def cambiar_vista_tv(torneo_id: str, req: VistaTVRequest):
    vista = "llaves" if req.vista == "llaves" else "grupos"
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute(
                "UPDATE torneos SET vista_tv = %s, actualizado_el = CURRENT_TIMESTAMP WHERE id = %s",
                (vista, torneo_id),
            )
            return _cargar_torneo_completo(cur, torneo_id)


@router.post("/{torneo_id}/carrusel-tv")
def cambiar_carrusel_tv(torneo_id: str, req: CarruselTVRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute(
                """
                UPDATE torneos
                SET carrusel_tv_activo = %s,
                    carrusel_tv_inicio = CASE WHEN %s THEN CURRENT_TIMESTAMP ELSE NULL END,
                    actualizado_el = CURRENT_TIMESTAMP
                WHERE id = %s
                """,
                (req.activo, req.activo, torneo_id),
            )
            return _cargar_torneo_completo(cur, torneo_id)


@router.post("/{torneo_id}/limite-entradas")
def configurar_limite_entradas_torneo(torneo_id: str, req: ConfigTorneoEntradasRequest):
    limite = int(req.limite_entradas) if req.limite_entradas and int(req.limite_entradas) > 0 else None
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute(
                "UPDATE torneos SET limite_entradas = %s, actualizado_el = CURRENT_TIMESTAMP WHERE id = %s",
                (limite, torneo_id),
            )
            cur.execute(
                "UPDATE torneo_partidas SET limite_entradas = %s WHERE torneo_id = %s AND estado <> 'finalizada'",
                (limite, torneo_id),
            )
            return _cargar_torneo_completo(cur, torneo_id)


@router.post("/partidas/{partida_id}/configurar")
def configurar_partida_torneo(partida_id: str, req: ConfigPartidaRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            cur.execute("SELECT * FROM torneo_partidas WHERE id = %s", (partida_id,))
            p = cur.fetchone()
            if not p:
                raise HTTPException(status_code=404, detail="Partida no encontrada")

            tid = str(p["torneo_id"])
            num_sets = 2 if (req.num_sets if req.num_sets is not None else int(p.get("num_sets") or 1)) == 2 else 1
            set_actual = 2 if (req.set_actual if req.set_actual is not None else int(p.get("set_actual") or 1)) == 2 else 1

            meta1 = max(1, int(req.meta1 if req.meta1 is not None else (p.get("meta1") or p.get("meta_carambolas") or 30)))
            meta2 = max(1, int(req.meta2 if req.meta2 is not None else (p.get("meta2") or p.get("meta_carambolas") or 30)))

            s1_m1 = max(1, int(req.set1_meta1 if req.set1_meta1 is not None else (p.get("set1_meta1") or meta1)))
            s1_m2 = max(1, int(req.set1_meta2 if req.set1_meta2 is not None else (p.get("set1_meta2") or meta2)))
            s2_m1 = max(1, int(req.set2_meta1 if req.set2_meta1 is not None else (p.get("set2_meta1") or meta1)))
            s2_m2 = max(1, int(req.set2_meta2 if req.set2_meta2 is not None else (p.get("set2_meta2") or meta2)))

            if req.sin_limite_entradas:
                lim_ent = None
            elif req.limite_entradas is not None:
                lim_ent = int(req.limite_entradas) if int(req.limite_entradas) > 0 else None
            else:
                lim_ent = p.get("limite_entradas")

            ent1 = max(0, int(req.entradas1 if req.entradas1 is not None else (p.get("entradas1") or 0)))
            ent2 = max(0, int(req.entradas2 if req.entradas2 is not None else (p.get("entradas2") or 0)))

            if num_sets == 2:
                s1_p1 = min(s1_m1, max(0, int(req.set1_puntos1 if req.set1_puntos1 is not None else (p.get("set1_puntos1") or 0))))
                s1_p2 = min(s1_m2, max(0, int(req.set1_puntos2 if req.set1_puntos2 is not None else (p.get("set1_puntos2") or 0))))
                s2_p1 = min(s2_m1, max(0, int(req.set2_puntos1 if req.set2_puntos1 is not None else (p.get("set2_puntos1") or 0))))
                s2_p2 = min(s2_m2, max(0, int(req.set2_puntos2 if req.set2_puntos2 is not None else (p.get("set2_puntos2") or 0))))
                pts1 = s1_p1 + s2_p1
                pts2 = s1_p2 + s2_p2
            else:
                s1_p1 = int(p.get("set1_puntos1") or 0)
                s1_p2 = int(p.get("set1_puntos2") or 0)
                s2_p1 = int(p.get("set2_puntos1") or 0)
                s2_p2 = int(p.get("set2_puntos2") or 0)
                pts1 = min(meta1, max(0, int(req.puntos1 if req.puntos1 is not None else (p.get("puntos1") or 0))))
                pts2 = min(meta2, max(0, int(req.puntos2 if req.puntos2 is not None else (p.get("puntos2") or 0))))

            cur.execute("""
                UPDATE torneo_partidas
                SET meta1 = %s, meta2 = %s, meta_carambolas = %s,
                    puntos1 = %s, puntos2 = %s,
                    entradas1 = %s, entradas2 = %s, limite_entradas = %s,
                    num_sets = %s, set_actual = %s,
                    set1_meta1 = %s, set1_meta2 = %s, set1_puntos1 = %s, set1_puntos2 = %s,
                    set2_meta1 = %s, set2_meta2 = %s, set2_puntos1 = %s, set2_puntos2 = %s
                WHERE id = %s
            """, (
                meta1, meta2, max(meta1, meta2),
                pts1, pts2, ent1, ent2, lim_ent,
                num_sets, set_actual,
                s1_m1, s1_m2, s1_p1, s1_p2,
                s2_m1, s2_m2, s2_p1, s2_p2,
                partida_id,
            ))
            return _cargar_torneo_completo(cur, tid)


@router.get("/tv")
def vista_smart_tv():
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_torneos(cur)
            torneo_data = _cargar_torneo_completo(cur)
            cur.execute("SELECT nombre_club AS nombre FROM configuracion_club WHERE id = 1")
            club = cur.fetchone() or {"nombre": "El Encuentro Tocano"}
    mesas_data = listar_mesas()
    return {
        "club": club,
        **torneo_data,
        "mesas": mesas_data.get("mesas", []),
    }
