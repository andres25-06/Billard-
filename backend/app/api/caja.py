from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone
from app.core.database import get_db

router = APIRouter(prefix="/api/caja", tags=["Caja"])

class AbrirTurnoRequest(BaseModel):
    monto_base: float = 100000.0  # Base inicial de caja
    usuario_id: Optional[str] = None

class CerrarTurnoRequest(BaseModel):
    efectivo_declarado: float
    observaciones: Optional[str] = None

class MovimientoManualRequest(BaseModel):
    tipo: str  # 'egreso_gasto', 'ingreso_manual', 'retiro_caja'
    metodo_pago: str = "efectivo"
    monto: float
    descripcion: str


def _formatear_duracion_corta(minutos: int) -> str:
    mins = max(0, int(minutos or 0))
    h = mins // 60
    m = mins % 60
    if h > 0 and m > 0:
        return f"{h} h {m} min"
    if h > 0:
        return f"{h} h"
    return f"{m} min"


def _obtener_pendientes_cierre(cur) -> dict:
    """Verifica si existen mesas con tiempo corriendo/pausado o cuentas/ventas pendientes por cobrar."""
    mesas_activas = []
    pedidos_pendientes = []
    total_pendiente_mesas = 0.0
    total_pendiente_pedidos = 0.0

    try:
        cur.execute("""
            SELECT 
                m.id, m.numero, m.nombre, m.estado, m.tarifa_por_hora,
                s.id AS sesion_id, s.hora_inicio, s.tarifa_hora_aplicada, s.estado AS sesion_estado
            FROM mesas m
            LEFT JOIN LATERAL (
                SELECT id, hora_inicio, tarifa_hora_aplicada, estado
                FROM sesiones_mesa
                WHERE mesa_id = m.id AND estado IN ('activa', 'pausada')
                ORDER BY hora_inicio DESC
                LIMIT 1
            ) s ON true
            WHERE m.estado != 'disponible' OR s.id IS NOT NULL
            ORDER BY m.numero ASC
        """)
        rows_mesas = cur.fetchall()
        ahora = datetime.now(timezone.utc)
        for rm in rows_mesas:
            minutos = 0
            costo_tiempo = 0.0
            if rm.get("hora_inicio"):
                minutos = max(0, int((ahora - rm["hora_inicio"]).total_seconds() / 60))
                tarifa = float(rm.get("tarifa_hora_aplicada") or rm.get("tarifa_por_hora") or 0)
                costo_tiempo = round((minutos / 60.0) * tarifa, 2)
            total_pendiente_mesas += costo_tiempo
            mesas_activas.append({
                "id": str(rm["id"]),
                "numero": rm["numero"],
                "nombre": rm["nombre"],
                "estado": rm.get("sesion_estado") or rm["estado"],
                "minutos": minutos,
                "duracion": _formatear_duracion_corta(minutos),
                "costo_tiempo": costo_tiempo,
            })
    except Exception:
        pass

    try:
        cur.execute("""
            SELECT 
                p.id, p.codigo_pedido, p.deportista, p.nota, p.total_pedido, p.estado,
                m.numero AS mesa_numero, m.nombre AS mesa_nombre
            FROM pedidos p
            LEFT JOIN mesas m ON m.id = p.mesa_id
            WHERE p.estado IN ('pendiente', 'en_preparacion', 'servido')
            ORDER BY p.solicitado_el DESC
        """)
        rows_pedidos = cur.fetchall()
        for rp in rows_pedidos:
            titular = (rp.get("deportista") or "").strip()
            if not titular and rp.get("nota"):
                nota_str = str(rp["nota"]).strip()
                if nota_str.lower().startswith("cuenta:"):
                    titular = nota_str.split(":", 1)[1].strip()
                else:
                    titular = nota_str
            if not titular:
                titular = f"Mesa {rp['mesa_numero']}" if rp.get("mesa_numero") else "Cliente Barra"
            monto_ped = float(rp.get("total_pedido") or 0)
            total_pendiente_pedidos += monto_ped
            pedidos_pendientes.append({
                "id": str(rp["id"]),
                "codigo_pedido": rp["codigo_pedido"],
                "titular": titular,
                "total_pedido": monto_ped,
                "mesa_numero": rp.get("mesa_numero"),
            })
    except Exception:
        pass

    puede_cerrar = len(mesas_activas) == 0 and len(pedidos_pendientes) == 0
    return {
        "puede_cerrar": puede_cerrar,
        "mesas_activas": mesas_activas,
        "pedidos_pendientes": pedidos_pendientes,
        "total_pendiente_mesas": round(total_pendiente_mesas, 2),
        "total_pendiente_pedidos": round(total_pendiente_pedidos, 2),
        "total_pendiente_general": round(total_pendiente_mesas + total_pendiente_pedidos, 2),
    }

def _sincronizar_egresos_inventario_turno(cur, turno_id: str) -> None:
    """Vincula al turno activo los egresos de compras de inventario del día que aún no tengan movimiento_caja_id."""
    try:
        cur.execute("""
            SELECT m.id, m.cantidad, m.costo_total, m.metodo_pago, p.nombre AS producto_nombre, p.proveedor
            FROM movimientos_inventario m
            JOIN productos p ON p.id = m.producto_id
            WHERE COALESCE(m.registrar_egreso, false) = true
              AND COALESCE(m.costo_total, 0) > 0
              AND m.movimiento_caja_id IS NULL
              AND m.creado_el >= CURRENT_DATE
        """)
        pendientes = cur.fetchall()
        for pend in pendientes:
            prov_txt = f" ({pend['proveedor']})" if pend.get("proveedor") else ""
            desc = f"Compra inventario: +{pend['cantidad']} {pend['producto_nombre']}{prov_txt}"
            metodo = (pend.get("metodo_pago") or "efectivo").lower().strip()
            if metodo not in ("efectivo", "nequi", "daviplata", "tarjeta_debito", "tarjeta_credito", "transferencia", "mixto"):
                metodo = "efectivo"
            cur.execute("""
                INSERT INTO movimientos_caja (turno_id, tipo, metodo_pago, monto, descripcion, usuario_id)
                VALUES (%s, 'egreso_gasto', %s, %s, %s, (SELECT id FROM usuarios LIMIT 1))
                RETURNING id
            """, (turno_id, metodo, float(pend["costo_total"]), desc))
            mc = cur.fetchone()
            if mc:
                cur.execute(
                    "UPDATE movimientos_inventario SET movimiento_caja_id = %s WHERE id = %s",
                    (mc["id"], pend["id"]),
                )
    except Exception:
        pass


@router.get("/turno-activo")
def obtener_turno_activo():
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT 
                    t.id, t.usuario_id, t.fecha_apertura, t.monto_apertura_base,
                    u.nombre as usuario_nombre
                FROM turnos_caja t
                JOIN usuarios u ON u.id = t.usuario_id
                WHERE t.estado = 'abierto'
                ORDER BY t.fecha_apertura DESC LIMIT 1
            """)
            turno = cur.fetchone()
            if not turno:
                return {"turno": None, "mensaje": "No hay ningún turno de caja abierto actualmente"}

            _sincronizar_egresos_inventario_turno(cur, str(turno["id"]))

            # Resumen de movimientos del turno
            cur.execute("""
                SELECT 
                    tipo, metodo_pago, COALESCE(SUM(monto), 0) as total
                FROM movimientos_caja
                WHERE turno_id = %s
                GROUP BY tipo, metodo_pago
            """, (turno["id"],))
            movs = cur.fetchall()

            total_efectivo = 0.0
            total_transferencias = 0.0
            total_tarjetas = 0.0
            total_egresos = 0.0

            for m in movs:
                monto = float(m["total"])
                tipo = m["tipo"]
                metodo = m["metodo_pago"]

                if tipo in ('egreso_gasto', 'retiro_caja'):
                    total_egresos += monto
                else:
                    if metodo == 'efectivo':
                        total_efectivo += monto
                    elif metodo in ('nequi', 'daviplata', 'transferencia'):
                        total_transferencias += monto
                    elif 'tarjeta' in metodo:
                        total_tarjetas += monto

            total_ventas = total_efectivo + total_transferencias + total_tarjetas
            saldo_esperado_efectivo = float(turno["monto_apertura_base"]) + total_efectivo - total_egresos

            # Últimos movimientos
            cur.execute("""
                SELECT id, tipo, metodo_pago, monto, descripcion, creado_el
                FROM movimientos_caja
                WHERE turno_id = %s
                ORDER BY creado_el DESC LIMIT 15
            """, (turno["id"],))
            ultimos_movs = cur.fetchall()

            pendientes_cierre = _obtener_pendientes_cierre(cur)

            return {
                "turno": {
                    **turno,
                    "total_ventas": total_ventas,
                    "total_efectivo": total_efectivo,
                    "total_transferencias": total_transferencias,
                    "total_tarjetas": total_tarjetas,
                    "total_egresos": total_egresos,
                    "saldo_esperado_efectivo": saldo_esperado_efectivo,
                    "ultimos_movimientos": ultimos_movs,
                    "pendientes_cierre": pendientes_cierre,
                }
            }

@router.post("/abrir")
def abrir_turno(req: AbrirTurnoRequest):
    if req.monto_base < 0:
        raise HTTPException(status_code=400, detail="La base inicial no puede ser negativa")
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM turnos_caja WHERE estado = 'abierto' LIMIT 1")
            if cur.fetchone():
                raise HTTPException(status_code=400, detail="Ya existe un turno de caja abierto")

            cur.execute("SELECT id FROM usuarios LIMIT 1")
            u = cur.fetchone()
            usuario_id = req.usuario_id or (u["id"] if u else None)

            cur.execute("""
                INSERT INTO turnos_caja (usuario_id, monto_apertura_base, estado)
                VALUES (%s, %s, 'abierto')
                RETURNING id, fecha_apertura, monto_apertura_base
            """, (usuario_id, req.monto_base))
            turno = cur.fetchone()
            return {"message": "Turno de caja abierto", "turno": turno}

@router.post("/cerrar")
def cerrar_turno(req: CerrarTurnoRequest):
    if req.efectivo_declarado < 0:
        raise HTTPException(status_code=400, detail="El efectivo declarado no puede ser negativo")
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT id, monto_apertura_base FROM turnos_caja 
                WHERE estado = 'abierto' ORDER BY fecha_apertura DESC LIMIT 1
            """)
            turno = cur.fetchone()
            if not turno:
                raise HTTPException(status_code=404, detail="No hay turno abierto para cerrar")

            turno_id = turno["id"]
            _sincronizar_egresos_inventario_turno(cur, str(turno_id))

            # Validar que no existan mesas en juego ni ventas/cuentas pendientes por pagar
            pendientes = _obtener_pendientes_cierre(cur)
            if not pendientes["puede_cerrar"]:
                partes = []
                n_mesas = len(pendientes["mesas_activas"])
                n_peds = len(pendientes["pedidos_pendientes"])
                if n_mesas > 0:
                    nombres_m = ", ".join(f"Mesa {m['numero']}" for m in pendientes["mesas_activas"])
                    partes.append(f"{n_mesas} mesa(s) con tiempo activo ({nombres_m})")
                if n_peds > 0:
                    partes.append(f"{n_peds} cuenta(s)/venta(s) pendiente(s) por cobrar")
                raise HTTPException(
                    status_code=400,
                    detail=f"No se puede hacer arqueo ni cerrar caja mientras exista {' y '.join(partes)}. Cobra y liquida todo primero.",
                )

            # Calcular totales del sistema
            cur.execute("""
                SELECT 
                    COALESCE(SUM(CASE WHEN metodo_pago = 'efectivo' AND tipo NOT IN ('egreso_gasto', 'retiro_caja') THEN monto ELSE 0 END), 0) as efec,
                    COALESCE(SUM(CASE WHEN metodo_pago IN ('nequi', 'daviplata', 'transferencia') THEN monto ELSE 0 END), 0) as transf,
                    COALESCE(SUM(CASE WHEN tipo IN ('egreso_gasto', 'retiro_caja') THEN monto ELSE 0 END), 0) as egresos
                FROM movimientos_caja WHERE turno_id = %s
            """, (turno_id,))
            calc = cur.fetchone()
            efec = float(calc["efec"])
            transf = float(calc["transf"])
            egresos = float(calc["egresos"])
            esperado = float(turno["monto_apertura_base"]) + efec - egresos
            diferencia = req.efectivo_declarado - esperado

            cur.execute("""
                UPDATE turnos_caja
                SET fecha_cierre = CURRENT_TIMESTAMP,
                    total_efectivo_sistema = %s,
                    total_transferencias_sistema = %s,
                    total_egresos = %s,
                    efectivo_declarado_cierre = %s,
                    diferencia_cierre = %s,
                    estado = 'cerrado',
                    observaciones_cierre = %s
                WHERE id = %s
                RETURNING id, diferencia_cierre
            """, (efec, transf, egresos, req.efectivo_declarado, diferencia, req.observaciones, turno_id))

            return {
                "message": "Turno cerrado exitosamente",
                "saldo_esperado": esperado,
                "declarado": req.efectivo_declarado,
                "diferencia": diferencia
            }

@router.post("/movimiento")
def registrar_movimiento(req: MovimientoManualRequest):
    if req.monto <= 0:
        raise HTTPException(status_code=400, detail="El monto del movimiento debe ser mayor a cero")
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM turnos_caja WHERE estado = 'abierto' LIMIT 1")
            turno = cur.fetchone()
            if not turno:
                raise HTTPException(status_code=400, detail="Debe haber un turno abierto para registrar movimientos")

            cur.execute("""
                INSERT INTO movimientos_caja (turno_id, tipo, metodo_pago, monto, descripcion, usuario_id)
                VALUES (%s, %s, %s, %s, %s, (SELECT id FROM usuarios LIMIT 1))
                RETURNING id, creado_el
            """, (turno["id"], req.tipo, req.metodo_pago, req.monto, req.descripcion))
            return {"message": "Movimiento registrado con éxito", "movimiento": cur.fetchone()}
