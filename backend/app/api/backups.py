# pyright: reportArgumentType=false, reportCallIssue=false, reportIndexIssue=false, reportOptionalSubscript=false, reportGeneralTypeIssues=false
import json
from datetime import datetime
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from app.core.database import get_db

router = APIRouter(prefix="/api/backups", tags=["Backups"])

TABLAS_RESPALDO = [
    ("configuracion_club", "Configuración del Club"),
    ("usuarios", "Usuarios y Permisos"),
    ("mesas", "Mesas de Billar"),
    ("sesiones_mesa", "Sesiones de Mesa"),
    ("clientes", "Jugadores / Clientes"),
    ("categorias_producto", "Categorías"),
    ("productos", "Productos e Inventario"),
    ("pedidos", "Pedidos y Ventas"),
    ("detalle_pedidos", "Detalle de Pedidos"),
    ("turnos_caja", "Turnos y Arqueos de Caja"),
    ("movimientos_caja", "Movimientos de Caja"),
    ("movimientos_inventario", "Movimientos de Inventario"),
]


class BackupConfigRequest(BaseModel):
    habilitado: bool
    frecuencia: str = "diario"  # diario | semanal | mensual | quincenal
    hora_ejecucion: str = "23:00"
    dia_semana: int = 6  # 0=Lunes .. 6=Domingo
    dia_mes_1: int = 1
    dia_mes_2: int = 15


class EjecutarBackupRequest(BaseModel):
    tipo: str = "manual"
    creado_por: str = "Administrador"


def _asegurar_tablas_backup(cur):
    cur.execute("""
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
    """)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS copias_seguridad (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tipo VARCHAR(20) NOT NULL DEFAULT 'manual',
            creado_el TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            creado_por VARCHAR(100) DEFAULT 'Administrador',
            resumen_tablas JSONB NOT NULL,
            contenido JSONB NOT NULL,
            tamano_kb NUMERIC(10,2) NOT NULL DEFAULT 0
        );
    """)


def crear_copia_seguridad_db(tipo: str = "manual", creado_por: str = "Administrador"):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_backup(cur)
            contenido = {}
            resumen = {}
            total_registros = 0

            for tabla, etiqueta in TABLAS_RESPALDO:
                cur.execute(
                    "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = %s) AS existe",
                    (tabla,),
                )
                if not cur.fetchone()["existe"]:
                    contenido[tabla] = []
                    resumen[tabla] = {"label": etiqueta, "cantidad": 0}
                    continue

                cur.execute(f"SELECT * FROM {tabla}")
                filas = cur.fetchall()
                # Convertir a JSON seguro (UUID, datetime, Decimal)
                filas_json = json.loads(json.dumps(filas, default=str))
                contenido[tabla] = filas_json
                cantidad = len(filas_json)
                resumen[tabla] = {"label": etiqueta, "cantidad": cantidad}
                total_registros += cantidad

            resumen_payload = {
                "total_registros": total_registros,
                "tablas": resumen,
            }
            contenido_str = json.dumps(contenido, ensure_ascii=False)
            tamano_kb = round(len(contenido_str.encode("utf-8")) / 1024, 2)

            cur.execute("""
                INSERT INTO copias_seguridad (tipo, creado_por, resumen_tablas, contenido, tamano_kb)
                VALUES (%s, %s, %s::jsonb, %s::jsonb, %s)
                RETURNING id, tipo, creado_el, creado_por, resumen_tablas, tamano_kb
            """, (tipo, creado_por, json.dumps(resumen_payload), contenido_str, tamano_kb))
            return cur.fetchone()


def verificar_y_ejecutar_backup_automatico():
    ahora = datetime.now()
    hora_actual = ahora.strftime("%H:%M")
    hoy_str = ahora.strftime("%Y-%m-%d")

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_backup(cur)
            cur.execute("SELECT * FROM configuracion_backups WHERE id = 1")
            cfg = cur.fetchone()
            if not cfg or not cfg["habilitado"]:
                return None

            if cfg["hora_ejecucion"] != hora_actual:
                return None

            frec = cfg["frecuencia"]
            debe_ejecutar = False
            if frec == "diario":
                debe_ejecutar = True
            elif frec == "semanal" and ahora.weekday() == int(cfg["dia_semana"]):
                debe_ejecutar = True
            elif frec == "mensual" and ahora.day == int(cfg["dia_mes_1"]):
                debe_ejecutar = True
            elif frec == "quincenal" and ahora.day in (int(cfg["dia_mes_1"]), int(cfg["dia_mes_2"])):
                debe_ejecutar = True

            if not debe_ejecutar:
                return None

            # Evitar duplicar backup automático en el mismo minuto/día
            cur.execute("""
                SELECT id FROM copias_seguridad
                WHERE tipo = 'automatico'
                  AND to_char(creado_el AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD HH24:MI') = %s
                LIMIT 1
            """, (f"{hoy_str} {hora_actual}",))
            if cur.fetchone():
                return None

    return crear_copia_seguridad_db(tipo="automatico", creado_por="Programador Automático")


@router.get("")
def obtener_estado_backups():
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_backup(cur)
            cur.execute("""
                SELECT habilitado, frecuencia, hora_ejecucion, dia_semana, dia_mes_1, dia_mes_2, actualizado_el
                FROM configuracion_backups
                WHERE id = 1
            """)
            config = cur.fetchone()

            cur.execute("""
                SELECT id, tipo, creado_el, creado_por, resumen_tablas, tamano_kb
                FROM copias_seguridad
                ORDER BY creado_el DESC
                LIMIT 20
            """)
            historial = cur.fetchall()
            ultima_copia = historial[0] if historial else None

            return {
                "config": config,
                "ultima_copia": ultima_copia,
                "historial": historial,
            }


@router.put("/config")
def actualizar_config_backups(req: BackupConfigRequest):
    if req.frecuencia not in ("diario", "semanal", "mensual", "quincenal"):
        raise HTTPException(status_code=400, detail="Frecuencia inválida")
    if len(req.hora_ejecucion) != 5 or ":" not in req.hora_ejecucion:
        raise HTTPException(status_code=400, detail="Hora inválida (formato HH:MM)")
    if not (0 <= req.dia_semana <= 6):
        raise HTTPException(status_code=400, detail="Día de la semana inválido")
    if not (1 <= req.dia_mes_1 <= 28) or not (1 <= req.dia_mes_2 <= 28):
        raise HTTPException(status_code=400, detail="Los días del mes deben estar entre 1 y 28")

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_backup(cur)
            cur.execute("""
                UPDATE configuracion_backups
                SET
                    habilitado = %s,
                    frecuencia = %s,
                    hora_ejecucion = %s,
                    dia_semana = %s,
                    dia_mes_1 = %s,
                    dia_mes_2 = %s,
                    actualizado_el = CURRENT_TIMESTAMP
                WHERE id = 1
                RETURNING habilitado, frecuencia, hora_ejecucion, dia_semana, dia_mes_1, dia_mes_2, actualizado_el
            """, (
                req.habilitado,
                req.frecuencia,
                req.hora_ejecucion,
                req.dia_semana,
                req.dia_mes_1,
                req.dia_mes_2,
            ))
            config = cur.fetchone()
            return {"ok": True, "config": config}


@router.post("/ejecutar")
def ejecutar_backup_manual(req: EjecutarBackupRequest):
    copia = crear_copia_seguridad_db(tipo="manual", creado_por=req.creado_por or "Administrador")
    return {"ok": True, "copia": copia}


@router.get("/{backup_id}/detalle")
def obtener_detalle_backup(backup_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_backup(cur)
            cur.execute("""
                SELECT id, tipo, creado_el, creado_por, resumen_tablas, contenido, tamano_kb
                FROM copias_seguridad
                WHERE id = %s
            """, (backup_id,))
            copia = cur.fetchone()
            if not copia:
                raise HTTPException(status_code=404, detail="Copia de seguridad no encontrada")
            return copia


@router.get("/{backup_id}/descargar")
def descargar_backup_json(backup_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_tablas_backup(cur)
            cur.execute("""
                SELECT id, tipo, creado_el, creado_por, resumen_tablas, contenido
                FROM copias_seguridad
                WHERE id = %s
            """, (backup_id,))
            copia = cur.fetchone()
            if not copia:
                raise HTTPException(status_code=404, detail="Copia de seguridad no encontrada")
            return JSONResponse(
                content=json.loads(json.dumps(copia, default=str)),
                headers={
                    "Content-Disposition": f'attachment; filename="backup-tocano-{backup_id[:8]}.json"'
                },
            )
