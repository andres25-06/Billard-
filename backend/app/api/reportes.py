# pyright: reportArgumentType=false, reportCallIssue=false, reportIndexIssue=false, reportOptionalSubscript=false, reportGeneralTypeIssues=false
from fastapi import APIRouter, Query
from typing import Optional
from datetime import datetime, date, timedelta
from app.core.database import get_db

router = APIRouter(prefix="/api/reportes", tags=["Reportes"])

DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
MESES_CORTO = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]


def _resolver_rango(
    periodo: str,
    fecha_inicio: Optional[str],
    fecha_fin: Optional[str],
):
    hoy = datetime.now().date()
    if periodo == "hoy":
        inicio = hoy
        fin = hoy
    elif periodo == "semana":
        # Lunes de esta semana hasta hoy (o domingo)
        inicio = hoy - timedelta(days=hoy.weekday())
        fin = hoy
    elif periodo == "mes":
        inicio = hoy.replace(day=1)
        fin = hoy
    elif periodo == "personalizado" and fecha_inicio:
        try:
            inicio = date.fromisoformat(fecha_inicio)
        except ValueError:
            inicio = hoy - timedelta(days=6)
        try:
            fin = date.fromisoformat(fecha_fin) if fecha_fin else inicio
        except ValueError:
            fin = inicio
        if fin < inicio:
            inicio, fin = fin, inicio
    else:
        inicio = hoy - timedelta(days=hoy.weekday())
        fin = hoy

    dias_rango = (fin - inicio).days + 1
    inicio_ant = inicio - timedelta(days=dias_rango)
    fin_ant = inicio - timedelta(days=1)
    return inicio, fin, inicio_ant, fin_ant


def _consultar_cierres_caja(cur, limit: Optional[int] = None) -> list:
    limit_sql = f"LIMIT {int(limit)}" if limit is not None else ""
    cur.execute(f"""
        SELECT
            t.id,
            t.fecha_apertura,
            t.fecha_cierre,
            t.monto_apertura_base,
            t.total_efectivo_sistema,
            t.total_transferencias_sistema,
            t.total_egresos,
            t.efectivo_declarado_cierre,
            t.diferencia_cierre,
            t.observaciones_cierre,
            u.nombre AS cajero
        FROM turnos_caja t
        JOIN usuarios u ON u.id = t.usuario_id
        WHERE t.estado = 'cerrado'
        ORDER BY t.fecha_cierre DESC NULLS LAST, t.fecha_apertura DESC
        {limit_sql}
    """)
    turnos_cerrados = cur.fetchall()
    cierres = []
    for tc in turnos_cerrados:
        f_ap = tc["fecha_apertura"]
        f_ci = tc["fecha_cierre"] or tc["fecha_apertura"]
        cur.execute("""
            SELECT
                COALESCE(SUM(CASE
                    WHEN (pr.activo = false AND pr.nombre = 'Tiempo de juego')
                         OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%'
                    THEN dp.subtotal ELSE 0
                END), 0) AS ventas_mesas,
                COALESCE(SUM(CASE
                    WHEN NOT ((pr.activo = false AND pr.nombre = 'Tiempo de juego')
                         OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%')
                    THEN dp.subtotal ELSE 0
                END), 0) AS ventas_barra
            FROM pedidos p
            JOIN detalle_pedidos dp ON dp.pedido_id = p.id
            JOIN productos pr ON pr.id = dp.producto_id
            WHERE p.estado = 'pagado'
              AND COALESCE(p.entregado_el, p.solicitado_el) >= %s
              AND COALESCE(p.entregado_el, p.solicitado_el) <= %s
        """, (f_ap, f_ci))
        desg = cur.fetchone() or {"ventas_mesas": 0, "ventas_barra": 0}

        base_ini = float(tc["monto_apertura_base"] or 0)
        efec = float(tc["total_efectivo_sistema"] or 0)
        transf = float(tc["total_transferencias_sistema"] or 0)
        egresos = float(tc["total_egresos"] or 0)
        esperado = base_ini + efec - egresos
        contado = float(tc["efectivo_declarado_cierre"] or 0)
        diferencia = float(tc["diferencia_cierre"] or (contado - esperado))

        cierres.append({
            "id": f"TUR-{str(tc['id'])[:6].upper()}",
            "turno_uuid": str(tc["id"]),
            "fecha_cierre": f_ci.isoformat() if f_ci else "",
            "fecha_apertura": f_ap.isoformat() if f_ap else "",
            "cajero": tc["cajero"] or "Cajero",
            "baseInicial": base_ini,
            "ventasMesas": float(desg["ventas_mesas"] or 0),
            "ventasBarra": float(desg["ventas_barra"] or 0),
            "efectivo": efec,
            "transferencias": transf,
            "egresos": egresos,
            "esperado": esperado,
            "contado": contado,
            "diferencia": diferencia,
            "observaciones": tc["observaciones_cierre"] or "",
        })
    return cierres


@router.get("/cierres")
def listar_todos_cierres():
    """Devuelve todos los cierres de caja ordenados del más reciente al más antiguo."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cierres = _consultar_cierres_caja(cur, limit=None)
            return {"cierres": cierres, "total": len(cierres)}


@router.get("/resumen")
def obtener_resumen_reportes(
    periodo: str = Query("semana"),
    fecha_inicio: Optional[str] = Query(None),
    fecha_fin: Optional[str] = Query(None),
    agrupacion: str = Query("dias"),
):
    inicio, fin, inicio_ant, fin_ant = _resolver_rango(periodo, fecha_inicio, fecha_fin)
    dt_inicio = datetime.combine(inicio, datetime.min.time())
    dt_fin = datetime.combine(fin + timedelta(days=1), datetime.min.time())
    dt_inicio_ant = datetime.combine(inicio_ant, datetime.min.time())
    dt_fin_ant = datetime.combine(fin_ant + timedelta(days=1), datetime.min.time())

    with get_db() as conn:
        with conn.cursor() as cur:
            # 1. Facturación Mesas vs Barra (pedidos pagados en el rango)
            cur.execute("""
                SELECT
                    COALESCE(SUM(CASE
                        WHEN (pr.activo = false AND pr.nombre = 'Tiempo de juego')
                             OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%'
                        THEN dp.subtotal ELSE 0
                    END), 0) AS total_mesas,
                    COALESCE(SUM(CASE
                        WHEN NOT ((pr.activo = false AND pr.nombre = 'Tiempo de juego')
                             OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%')
                        THEN dp.subtotal ELSE 0
                    END), 0) AS total_barra
                FROM pedidos p
                JOIN detalle_pedidos dp ON dp.pedido_id = p.id
                JOIN productos pr ON pr.id = dp.producto_id
                WHERE p.estado = 'pagado'
                  AND COALESCE(p.entregado_el, p.solicitado_el) >= %s
                  AND COALESCE(p.entregado_el, p.solicitado_el) < %s
            """, (dt_inicio, dt_fin))
            tot_row = cur.fetchone() or {"total_mesas": 0, "total_barra": 0}
            total_mesas = float(tot_row["total_mesas"] or 0)
            total_barra = float(tot_row["total_barra"] or 0)
            total_facturado = total_mesas + total_barra

            # Período anterior para variación %
            cur.execute("""
                SELECT COALESCE(SUM(total_pedido), 0) AS total_ant
                FROM pedidos
                WHERE estado = 'pagado'
                  AND COALESCE(entregado_el, solicitado_el) >= %s
                  AND COALESCE(entregado_el, solicitado_el) < %s
            """, (dt_inicio_ant, dt_fin_ant))
            ant_row = cur.fetchone() or {"total_ant": 0}
            total_anterior = float(ant_row["total_ant"] or 0)
            variacion_pct = (
                round(((total_facturado - total_anterior) / total_anterior) * 100, 1)
                if total_anterior > 0
                else (100.0 if total_facturado > 0 else 0.0)
            )

            # 2. Horas de juego en sesiones finalizadas (y activas ya cerradas en el rango)
            cur.execute("""
                SELECT COALESCE(SUM(minutos_totales), 0) AS minutos
                FROM sesiones_mesa
                WHERE estado = 'finalizada'
                  AND COALESCE(hora_fin, hora_inicio) >= %s
                  AND COALESCE(hora_fin, hora_inicio) < %s
            """, (dt_inicio, dt_fin))
            min_row = cur.fetchone() or {"minutos": 0}
            minutos_totales = int(min_row["minutos"] or 0)
            horas_totales = round(minutos_totales / 60.0, 1)
            dias_rango = max(1, (fin - inicio).days + 1)
            promedio_horas_dia = round(horas_totales / dias_rango, 1)

            # 3. Recaudo por método de pago (pedidos pagados)
            cur.execute("""
                SELECT
                    COALESCE(LOWER(TRIM(metodo_pago)), 'efectivo') AS metodo,
                    COALESCE(SUM(total_pedido), 0) AS total
                FROM pedidos
                WHERE estado = 'pagado'
                  AND COALESCE(entregado_el, solicitado_el) >= %s
                  AND COALESCE(entregado_el, solicitado_el) < %s
                GROUP BY 1
            """, (dt_inicio, dt_fin))
            metodos_rows = cur.fetchall()
            recaudo_efectivo = 0.0
            recaudo_transferencias = 0.0
            recaudo_tarjetas = 0.0
            for mr in metodos_rows:
                met = mr["metodo"] or "efectivo"
                val = float(mr["total"] or 0)
                if "efectivo" in met:
                    recaudo_efectivo += val
                elif "tarjeta" in met or "datafono" in met or "datáfono" in met:
                    recaudo_tarjetas += val
                else:
                    recaudo_transferencias += val

            # 4. Serie de gráfica según período
            grafica = []
            if periodo == "hoy":
                cur.execute("""
                    SELECT
                        EXTRACT(HOUR FROM COALESCE(p.entregado_el, p.solicitado_el))::int AS hora,
                        COALESCE(SUM(CASE
                            WHEN (pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%'
                            THEN dp.subtotal ELSE 0
                        END), 0) AS mesas,
                        COALESCE(SUM(CASE
                            WHEN NOT ((pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%')
                            THEN dp.subtotal ELSE 0
                        END), 0) AS barra
                    FROM pedidos p
                    JOIN detalle_pedidos dp ON dp.pedido_id = p.id
                    JOIN productos pr ON pr.id = dp.producto_id
                    WHERE p.estado = 'pagado'
                      AND COALESCE(p.entregado_el, p.solicitado_el) >= %s
                      AND COALESCE(p.entregado_el, p.solicitado_el) < %s
                    GROUP BY 1
                    ORDER BY 1
                """, (dt_inicio, dt_fin))
                por_hora = {int(r["hora"]): r for r in cur.fetchall()}
                if por_hora:
                    bloques = sorted(set(list(por_hora.keys())))
                    for h in bloques:
                        r = por_hora[h]
                        suf = "AM" if h < 12 else "PM"
                        h12 = 12 if h % 12 == 0 else h % 12
                        grafica.append({
                            "label": f"{h12} {suf}",
                            "mesas": float(r["mesas"] or 0),
                            "barra": float(r["barra"] or 0),
                        })
                else:
                    for h, lbl in [(14, "2 PM"), (16, "4 PM"), (18, "6 PM"), (20, "8 PM"), (22, "10 PM")]:
                        grafica.append({"label": lbl, "mesas": 0.0, "barra": 0.0})

            elif periodo == "personalizado" and agrupacion == "anios":
                cur.execute("""
                    SELECT
                        EXTRACT(YEAR FROM COALESCE(p.entregado_el, p.solicitado_el))::int AS anio,
                        COALESCE(SUM(CASE
                            WHEN (pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%'
                            THEN dp.subtotal ELSE 0
                        END), 0) AS mesas,
                        COALESCE(SUM(CASE
                            WHEN NOT ((pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%')
                            THEN dp.subtotal ELSE 0
                        END), 0) AS barra
                    FROM pedidos p
                    JOIN detalle_pedidos dp ON dp.pedido_id = p.id
                    JOIN productos pr ON pr.id = dp.producto_id
                    WHERE p.estado = 'pagado'
                      AND COALESCE(p.entregado_el, p.solicitado_el) >= %s
                      AND COALESCE(p.entregado_el, p.solicitado_el) < %s
                    GROUP BY 1
                    ORDER BY 1
                """, (dt_inicio, dt_fin))
                por_anio = {int(r["anio"]): r for r in cur.fetchall()}
                for y in range(inicio.year, fin.year + 1):
                    r = por_anio.get(y)
                    grafica.append({
                        "label": str(y),
                        "mesas": float(r["mesas"] or 0) if r else 0.0,
                        "barra": float(r["barra"] or 0) if r else 0.0,
                    })

            elif periodo == "personalizado" and agrupacion == "semanas":
                cur.execute("""
                    SELECT
                        DATE(COALESCE(p.entregado_el, p.solicitado_el)) AS dia_fecha,
                        COALESCE(SUM(CASE
                            WHEN (pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%'
                            THEN dp.subtotal ELSE 0
                        END), 0) AS mesas,
                        COALESCE(SUM(CASE
                            WHEN NOT ((pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%')
                            THEN dp.subtotal ELSE 0
                        END), 0) AS barra
                    FROM pedidos p
                    JOIN detalle_pedidos dp ON dp.pedido_id = p.id
                    JOIN productos pr ON pr.id = dp.producto_id
                    WHERE p.estado = 'pagado'
                      AND COALESCE(p.entregado_el, p.solicitado_el) >= %s
                      AND COALESCE(p.entregado_el, p.solicitado_el) < %s
                    GROUP BY 1
                    ORDER BY 1
                """, (dt_inicio, dt_fin))
                por_dia = {r["dia_fecha"]: r for r in cur.fetchall()}
                cursor_d = inicio
                while cursor_d <= fin:
                    lunes_sem = cursor_d - timedelta(days=cursor_d.weekday())
                    domingo_sem = min(fin, lunes_sem + timedelta(days=6))
                    ini_sem = max(inicio, lunes_sem)
                    sum_m = 0.0
                    sum_b = 0.0
                    d_iter = ini_sem
                    while d_iter <= domingo_sem:
                        r = por_dia.get(d_iter)
                        if r:
                            sum_m += float(r["mesas"] or 0)
                            sum_b += float(r["barra"] or 0)
                        d_iter += timedelta(days=1)
                    lbl = f"{ini_sem.day:02d} {MESES_CORTO[ini_sem.month - 1]} - {domingo_sem.day:02d} {MESES_CORTO[domingo_sem.month - 1]}"
                    grafica.append({
                        "label": lbl,
                        "mesas": sum_m,
                        "barra": sum_b,
                    })
                    cursor_d = domingo_sem + timedelta(days=1)

            elif periodo == "personalizado" and agrupacion == "meses":
                cur.execute("""
                    SELECT
                        DATE_TRUNC('month', COALESCE(p.entregado_el, p.solicitado_el))::date AS mes_fecha,
                        COALESCE(SUM(CASE
                            WHEN (pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%'
                            THEN dp.subtotal ELSE 0
                        END), 0) AS mesas,
                        COALESCE(SUM(CASE
                            WHEN NOT ((pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%')
                            THEN dp.subtotal ELSE 0
                        END), 0) AS barra
                    FROM pedidos p
                    JOIN detalle_pedidos dp ON dp.pedido_id = p.id
                    JOIN productos pr ON pr.id = dp.producto_id
                    WHERE p.estado = 'pagado'
                      AND COALESCE(p.entregado_el, p.solicitado_el) >= %s
                      AND COALESCE(p.entregado_el, p.solicitado_el) < %s
                    GROUP BY 1
                    ORDER BY 1
                """, (dt_inicio, dt_fin))
                por_mes = {r["mes_fecha"]: r for r in cur.fetchall()}
                cursor_mes = inicio.replace(day=1)
                fin_mes = fin.replace(day=1)
                while cursor_mes <= fin_mes:
                    r = por_mes.get(cursor_mes)
                    grafica.append({
                        "label": f"{MESES_CORTO[cursor_mes.month - 1]}",
                        "mesas": float(r["mesas"] or 0) if r else 0.0,
                        "barra": float(r["barra"] or 0) if r else 0.0,
                    })
                    if cursor_mes.month == 12:
                        cursor_mes = cursor_mes.replace(year=cursor_mes.year + 1, month=1)
                    else:
                        cursor_mes = cursor_mes.replace(month=cursor_mes.month + 1)

            else:
                cur.execute("""
                    SELECT
                        DATE(COALESCE(p.entregado_el, p.solicitado_el)) AS dia_fecha,
                        COALESCE(SUM(CASE
                            WHEN (pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%'
                            THEN dp.subtotal ELSE 0
                        END), 0) AS mesas,
                        COALESCE(SUM(CASE
                            WHEN NOT ((pr.activo = false AND pr.nombre = 'Tiempo de juego')
                                 OR COALESCE(dp.nota, '') ILIKE 'Tiempo de juego%%')
                            THEN dp.subtotal ELSE 0
                        END), 0) AS barra
                    FROM pedidos p
                    JOIN detalle_pedidos dp ON dp.pedido_id = p.id
                    JOIN productos pr ON pr.id = dp.producto_id
                    WHERE p.estado = 'pagado'
                      AND COALESCE(p.entregado_el, p.solicitado_el) >= %s
                      AND COALESCE(p.entregado_el, p.solicitado_el) < %s
                    GROUP BY 1
                    ORDER BY 1
                """, (dt_inicio, dt_fin))
                por_dia = {r["dia_fecha"]: r for r in cur.fetchall()}

                if periodo == "semana":
                    lunes = inicio
                    for i in range(7):
                        d = lunes + timedelta(days=i)
                        r = por_dia.get(d)
                        grafica.append({
                            "label": DIAS_SEMANA[d.weekday()],
                            "mesas": float(r["mesas"] or 0) if r else 0.0,
                            "barra": float(r["barra"] or 0) if r else 0.0,
                        })
                elif periodo == "mes":
                    # Agrupar en semanas del mes (Sem 1..4/5)
                    semanas = {}
                    d = inicio
                    while d <= fin:
                        sem_num = ((d.day - 1) // 7) + 1
                        if sem_num not in semanas:
                            semanas[sem_num] = {"mesas": 0.0, "barra": 0.0}
                        r = por_dia.get(d)
                        if r:
                            semanas[sem_num]["mesas"] += float(r["mesas"] or 0)
                            semanas[sem_num]["barra"] += float(r["barra"] or 0)
                        d += timedelta(days=1)
                    for sem_num in sorted(semanas.keys()):
                        grafica.append({
                            "label": f"Sem {sem_num}",
                            "mesas": semanas[sem_num]["mesas"],
                            "barra": semanas[sem_num]["barra"],
                        })
                else:
                    d = inicio
                    while d <= fin:
                        r = por_dia.get(d)
                        grafica.append({
                            "label": f"{d.day:02d} {MESES_CORTO[d.month - 1]}",
                            "mesas": float(r["mesas"] or 0) if r else 0.0,
                            "barra": float(r["barra"] or 0) if r else 0.0,
                        })
                        d += timedelta(days=1)

            # 5. Últimos Cierres de Caja y Arqueos reales
            cur.execute("SELECT COUNT(*) AS total FROM turnos_caja WHERE estado = 'cerrado'")
            total_cierres_row = cur.fetchone() or {"total": 0}
            total_cierres = int(total_cierres_row["total"] or 0)
            cierres = _consultar_cierres_caja(cur, limit=6)
            todos_cierres = _consultar_cierres_caja(cur, limit=None)
            cierres_rango = [
                c for c in todos_cierres
                if c["fecha_cierre"] and dt_inicio.isoformat() <= c["fecha_cierre"][:19] < dt_fin.isoformat()
            ]

            return {
                "rango": {
                    "inicio": inicio.isoformat(),
                    "fin": fin.isoformat(),
                    "periodo": periodo,
                },
                "kpis": {
                    "facturacion_total": total_facturado,
                    "variacion_pct": variacion_pct,
                    "horas_juego": horas_totales,
                    "promedio_horas_dia": promedio_horas_dia,
                    "ingresos_mesas": total_mesas,
                    "ingresos_barra": total_barra,
                    "porcentaje_barra": round((total_barra / total_facturado) * 100, 1) if total_facturado > 0 else 0.0,
                },
                "metodos_pago": {
                    "efectivo": recaudo_efectivo,
                    "transferencias": recaudo_transferencias,
                    "tarjetas": recaudo_tarjetas,
                    "total": recaudo_efectivo + recaudo_transferencias + recaudo_tarjetas,
                },
                "grafica": grafica,
                "cierres": cierres,
                "cierres_rango": cierres_rango,
                "total_cierres": total_cierres,
            }
