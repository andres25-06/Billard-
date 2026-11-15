from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from app.core.database import get_db

router = APIRouter(prefix="/api/productos", tags=["Productos"])


def _capitalizar_nombre(texto: Optional[str]) -> str:
    if not texto:
        return ""
    palabras = []
    for p in texto.strip().split():
        if p.isupper() and len(p) > 1:
            palabras.append(p)
        else:
            palabras.append(p.capitalize())
    return " ".join(palabras)


def _asegurar_esquema_inventario(cur: Any) -> None:
    cur.execute("""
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
    """)
    # Sembrar proveedores iniciales si la tabla está vacía
    cur.execute("SELECT COUNT(*) as total FROM proveedores")
    row = cur.fetchone()
    total = int(row["total"]) if row else 0
    if total == 0:
        cur.execute("""
            INSERT INTO proveedores (nombre, contacto, telefono, activo)
            VALUES
                ('Bavaria S.A.', 'Preventista Bavaria', '3001112233', true),
                ('FLA Distribuidor', 'Distribuidora Licores', '3102223344', true),
                ('Postobón / FEMSA', 'Ruta Bebidas', '3153334455', true),
                ('Snacks & Cocina Local', 'Despacho Interno', '3204445566', true)
            ON CONFLICT (nombre) DO NOTHING
        """)


def _registrar_egreso_compra_caja(
    cur: Any,
    descripcion: str,
    monto: float,
    metodo_pago: str = "efectivo",
) -> Optional[str]:
    """Si hay un turno de caja abierto y el monto es mayor a 0, registra el egreso_gasto en movimientos_caja."""
    if monto <= 0:
        return None
    cur.execute("SELECT id FROM turnos_caja WHERE estado = 'abierto' ORDER BY fecha_apertura DESC LIMIT 1")
    turno = cur.fetchone()
    if not turno:
        return None

    metodo_limpio = (metodo_pago or "efectivo").lower().strip()
    if metodo_limpio not in ("efectivo", "nequi", "daviplata", "tarjeta_debito", "tarjeta_credito", "transferencia", "mixto"):
        metodo_limpio = "transferencia" if "transf" in metodo_limpio or "nequi" in metodo_limpio else "efectivo"

    cur.execute(
        """
        INSERT INTO movimientos_caja (
            turno_id, tipo, metodo_pago, monto, descripcion, usuario_id
        )
        VALUES (%s, 'egreso_gasto', %s, %s, %s, (SELECT id FROM usuarios LIMIT 1))
        RETURNING id
        """,
        (turno["id"], metodo_limpio, round(float(monto), 2), descripcion),
    )
    mov_caja = cur.fetchone()
    return str(mov_caja["id"]) if mov_caja else None


class AjusteStockRequest(BaseModel):
    cantidad: int
    motivo: str  # 'merma', 'entrada_compra', 'ajuste_inventario', 'reposicion_rapida'
    tipo: Optional[str] = "entrada_compra"
    proveedor: Optional[str] = None
    precio_costo: Optional[float] = None
    costo_total: Optional[float] = None
    registrar_egreso: Optional[bool] = True
    metodo_pago: Optional[str] = "efectivo"


class ProductoCreateOrUpdateRequest(BaseModel):
    nombre: str
    categoria_id: Optional[str] = None
    categoria_nombre: Optional[str] = None
    codigo_barras: Optional[str] = None
    descripcion: Optional[str] = None
    precio_venta: float
    precio_costo: float
    stock_actual: Optional[int] = None
    stock_minimo: Optional[int] = 10
    proveedor: Optional[str] = None
    activo: Optional[bool] = True


class CategoriaRequest(BaseModel):
    nombre: str
    icono: Optional[str] = "package"
    color: Optional[str] = "#184A35"


class ProveedorRequest(BaseModel):
    nombre: str
    contacto: Optional[str] = None
    telefono: Optional[str] = None


# =====================================================================
# CATEGORÍAS CRUD
# =====================================================================

@router.get("/categorias")
def listar_categorias():
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("""
                SELECT
                    c.id,
                    c.nombre,
                    c.icono,
                    c.color,
                    c.orden,
                    COUNT(p.id) FILTER (WHERE p.activo = true) AS total_productos
                FROM categorias_producto c
                LEFT JOIN productos p ON p.categoria_id = c.id
                WHERE c.activo = true
                GROUP BY c.id, c.nombre, c.icono, c.color, c.orden
                ORDER BY c.orden ASC, c.nombre ASC
            """)
            return {"categorias": cur.fetchall()}


@router.post("/categorias")
def crear_categoria(req: CategoriaRequest):
    nombre_limpio = _capitalizar_nombre(req.nombre)
    if not nombre_limpio:
        raise HTTPException(status_code=400, detail="El nombre de la categoría es obligatorio")

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute(
                "SELECT id, activo FROM categorias_producto WHERE LOWER(nombre) = LOWER(%s)",
                (nombre_limpio,),
            )
            existente = cur.fetchone()
            if existente:
                if not existente["activo"]:
                    cur.execute(
                        """
                        UPDATE categorias_producto
                        SET activo = true, nombre = %s, icono = COALESCE(%s, icono), color = COALESCE(%s, color)
                        WHERE id = %s
                        RETURNING id, nombre, icono, color, orden
                        """,
                        (nombre_limpio, req.icono, req.color, existente["id"]),
                    )
                    return {"message": "Categoría reactivada", "categoria": cur.fetchone()}
                raise HTTPException(status_code=400, detail=f"La categoría '{nombre_limpio}' ya existe")

            cur.execute("SELECT COALESCE(MAX(orden), 0) + 1 AS prox FROM categorias_producto")
            prox_orden = int(cur.fetchone()["prox"])
            cur.execute(
                """
                INSERT INTO categorias_producto (nombre, icono, color, orden, activo)
                VALUES (%s, %s, %s, %s, true)
                RETURNING id, nombre, icono, color, orden
                """,
                (nombre_limpio, req.icono or "package", req.color or "#184A35", prox_orden),
            )
            nueva = cur.fetchone()
            return {"message": "Categoría creada", "categoria": nueva}


@router.put("/categorias/{categoria_id}")
def actualizar_categoria(categoria_id: str, req: CategoriaRequest):
    nombre_limpio = _capitalizar_nombre(req.nombre)
    if not nombre_limpio:
        raise HTTPException(status_code=400, detail="El nombre de la categoría es obligatorio")

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute(
                "SELECT id FROM categorias_producto WHERE LOWER(nombre) = LOWER(%s) AND id != %s AND activo = true",
                (nombre_limpio, categoria_id),
            )
            if cur.fetchone():
                raise HTTPException(status_code=400, detail=f"Ya existe otra categoría llamada '{nombre_limpio}'")

            cur.execute(
                """
                UPDATE categorias_producto
                SET nombre = %s,
                    icono = COALESCE(%s, icono),
                    color = COALESCE(%s, color)
                WHERE id = %s
                RETURNING id, nombre, icono, color, orden
                """,
                (nombre_limpio, req.icono, req.color, categoria_id),
            )
            actualizada = cur.fetchone()
            if not actualizada:
                raise HTTPException(status_code=404, detail="Categoría no encontrada")
            return {"message": "Categoría actualizada", "categoria": actualizada}


@router.delete("/categorias/{categoria_id}")
def eliminar_categoria(categoria_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("SELECT id, nombre FROM categorias_producto WHERE id = %s", (categoria_id,))
            cat = cur.fetchone()
            if not cat:
                raise HTTPException(status_code=404, detail="Categoría no encontrada")

            cur.execute(
                "SELECT COUNT(*) AS en_uso FROM productos WHERE categoria_id = %s AND activo = true",
                (categoria_id,),
            )
            en_uso = int(cur.fetchone()["en_uso"])
            if en_uso > 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"No se puede eliminar '{cat['nombre']}' porque tiene {en_uso} producto(s) activo(s) asociados.",
                )

            cur.execute("UPDATE categorias_producto SET activo = false WHERE id = %s", (categoria_id,))
            return {"message": "Categoría eliminada"}


# =====================================================================
# PROVEEDORES CRUD
# =====================================================================

@router.get("/proveedores")
def listar_proveedores():
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("""
                SELECT
                    pr.id,
                    pr.nombre,
                    pr.contacto,
                    pr.telefono,
                    COUNT(p.id) FILTER (WHERE p.activo = true) AS total_productos
                FROM proveedores pr
                LEFT JOIN productos p ON LOWER(COALESCE(p.proveedor, '')) = LOWER(pr.nombre)
                WHERE pr.activo = true
                GROUP BY pr.id, pr.nombre, pr.contacto, pr.telefono
                ORDER BY pr.nombre ASC
            """)
            return {"proveedores": cur.fetchall()}


@router.post("/proveedores")
def crear_proveedor(req: ProveedorRequest):
    nombre_limpio = _capitalizar_nombre(req.nombre)
    if not nombre_limpio:
        raise HTTPException(status_code=400, detail="El nombre del proveedor es obligatorio")

    contacto_limpio = _capitalizar_nombre(req.contacto) or None
    tel_limpio = (req.telefono or "").strip() or None
    tel_limpio = "".join(ch for ch in (req.telefono or "") if ch.isdigit()) or None

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute(
                "SELECT id, activo FROM proveedores WHERE LOWER(nombre) = LOWER(%s)",
                (nombre_limpio,),
            )
            existente = cur.fetchone()
            if existente:
                if not existente["activo"]:
                    cur.execute(
                        """
                        UPDATE proveedores
                        SET activo = true, nombre = %s, contacto = %s, telefono = %s
                        WHERE id = %s
                        RETURNING id, nombre, contacto, telefono
                        """,
                        (nombre_limpio, contacto_limpio, tel_limpio, existente["id"]),
                    )
                    return {"message": "Proveedor reactivado", "proveedor": cur.fetchone()}
                raise HTTPException(status_code=400, detail=f"El proveedor '{nombre_limpio}' ya está registrado")

            cur.execute(
                """
                INSERT INTO proveedores (nombre, contacto, telefono, activo)
                VALUES (%s, %s, %s, true)
                RETURNING id, nombre, contacto, telefono
                """,
                (nombre_limpio, contacto_limpio, tel_limpio),
            )
            nuevo = cur.fetchone()
            return {"message": "Proveedor creado", "proveedor": nuevo}


@router.put("/proveedores/{proveedor_id}")
def actualizar_proveedor(proveedor_id: str, req: ProveedorRequest):
    nombre_limpio = _capitalizar_nombre(req.nombre)
    if not nombre_limpio:
        raise HTTPException(status_code=400, detail="El nombre del proveedor es obligatorio")

    contacto_limpio = _capitalizar_nombre(req.contacto) or None
    tel_limpio = (req.telefono or "").strip() or None
    tel_limpio = "".join(ch for ch in (req.telefono or "") if ch.isdigit()) or None

    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("SELECT id, nombre FROM proveedores WHERE id = %s", (proveedor_id,))
            anterior = cur.fetchone()
            if not anterior:
                raise HTTPException(status_code=404, detail="Proveedor no encontrado")

            cur.execute(
                "SELECT id FROM proveedores WHERE LOWER(nombre) = LOWER(%s) AND id != %s AND activo = true",
                (nombre_limpio, proveedor_id),
            )
            if cur.fetchone():
                raise HTTPException(status_code=400, detail=f"Ya existe otro proveedor llamado '{nombre_limpio}'")

            cur.execute(
                """
                UPDATE proveedores
                SET nombre = %s, contacto = %s, telefono = %s
                WHERE id = %s
                RETURNING id, nombre, contacto, telefono
                """,
                (nombre_limpio, contacto_limpio, tel_limpio, proveedor_id),
            )
            actualizado = cur.fetchone()

            # Actualizar el nombre del proveedor en los productos asociados si cambió de nombre
            if anterior["nombre"].lower() != nombre_limpio.lower():
                cur.execute(
                    "UPDATE productos SET proveedor = %s WHERE LOWER(COALESCE(proveedor, '')) = LOWER(%s)",
                    (nombre_limpio, anterior["nombre"]),
                )

            return {"message": "Proveedor actualizado", "proveedor": actualizado}


@router.delete("/proveedores/{proveedor_id}")
def eliminar_proveedor(proveedor_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("UPDATE proveedores SET activo = false WHERE id = %s RETURNING id", (proveedor_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Proveedor no encontrado")
            return {"message": "Proveedor eliminado"}


# =====================================================================
# PRODUCTOS CRUD
# =====================================================================

@router.get("")
def listar_productos(categoria_id: Optional[str] = None, incluir_inactivos: bool = False):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            query = """
                SELECT 
                    p.id, p.categoria_id, p.codigo_barras, p.nombre, p.descripcion,
                    p.precio_venta, p.precio_costo, p.stock_actual, p.stock_minimo,
                    p.proveedor, p.activo,
                    c.nombre as categoria_nombre, c.color as categoria_color
                FROM productos p
                JOIN categorias_producto c ON c.id = p.categoria_id
                WHERE p.nombre != 'Tiempo de juego'
            """
            condiciones: List[str] = []
            params: List[Any] = []

            if not incluir_inactivos:
                condiciones.append("p.activo = true")

            if categoria_id:
                condiciones.append("p.categoria_id = %s")
                params.append(categoria_id)

            if condiciones:
                query += " AND " + " AND ".join(condiciones)

            query += " ORDER BY c.orden ASC, p.nombre ASC"
            cur.execute(query, tuple(params))
            return {"productos": cur.fetchall()}


def _resolver_categoria_id(cur: Any, categoria_id: Optional[str], categoria_nombre: Optional[str]) -> str:
    if categoria_id:
        cur.execute("SELECT id FROM categorias_producto WHERE id = %s", (categoria_id,))
        row = cur.fetchone()
        if row:
            return str(row["id"])

    if categoria_nombre:
        nombre_limpio = _capitalizar_nombre(categoria_nombre)
        cur.execute(
            "SELECT id FROM categorias_producto WHERE LOWER(nombre) = LOWER(%s) LIMIT 1",
            (nombre_limpio,),
        )
        cat = cur.fetchone()
        if cat:
            cur.execute("UPDATE categorias_producto SET activo = true WHERE id = %s", (cat["id"],))
            return str(cat["id"])

        cur.execute("SELECT id FROM categorias_producto WHERE nombre ILIKE %s LIMIT 1", (f"%{nombre_limpio}%",))
        cat_like = cur.fetchone()
        if cat_like:
            return str(cat_like["id"])

        # Si no existe la categoría aún, crearla automáticamente
        cur.execute("SELECT COALESCE(MAX(orden), 0) + 1 AS prox FROM categorias_producto")
        prox = int(cur.fetchone()["prox"])
        cur.execute(
            """
            INSERT INTO categorias_producto (nombre, icono, color, orden, activo)
            VALUES (%s, 'package', '#184A35', %s, true)
            RETURNING id
            """,
            (nombre_limpio, prox),
        )
        return str(cur.fetchone()["id"])

    cur.execute("SELECT id FROM categorias_producto WHERE activo = true ORDER BY orden ASC LIMIT 1")
    primera = cur.fetchone()
    if primera:
        return str(primera["id"])

    cur.execute(
        """
        INSERT INTO categorias_producto (nombre, icono, color, orden, activo)
        VALUES ('General', 'package', '#184A35', 1, true)
        RETURNING id
        """
    )
    return str(cur.fetchone()["id"])


@router.post("")
def crear_producto(req: ProductoCreateOrUpdateRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            nombre_prod = _capitalizar_nombre(req.nombre)
            if not nombre_prod:
                raise HTTPException(status_code=400, detail="El nombre del producto es obligatorio")

            cat_id = _resolver_categoria_id(cur, req.categoria_id, req.categoria_nombre)
            prov_limpio = _capitalizar_nombre(req.proveedor) or None

            if prov_limpio:
                cur.execute(
                    """
                    INSERT INTO proveedores (nombre, activo)
                    VALUES (%s, true)
                    ON CONFLICT (nombre) DO UPDATE SET activo = true
                    """,
                    (prov_limpio,),
                )

            cur.execute("""
                INSERT INTO productos (
                    nombre, categoria_id, codigo_barras, descripcion,
                    precio_venta, precio_costo, stock_actual, stock_minimo,
                    proveedor, activo
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, categoria_id, codigo_barras, nombre, descripcion,
                          precio_venta, precio_costo, stock_actual, stock_minimo,
                          proveedor, activo
            """, (
                nombre_prod,
                cat_id,
                req.codigo_barras,
                req.descripcion,
                max(0.0, float(req.precio_venta or 0)),
                max(0.0, float(req.precio_costo or 0)),
                max(0, int(req.stock_actual if req.stock_actual is not None else 0)),
                max(0, int(req.stock_minimo if req.stock_minimo is not None else 10)),
                prov_limpio,
                req.activo if req.activo is not None else True,
            ))
            nuevo = dict(cur.fetchone())
            cur.execute("SELECT nombre FROM categorias_producto WHERE id = %s", (cat_id,))
            cat_row = cur.fetchone()
            nuevo["categoria_nombre"] = cat_row["nombre"] if cat_row else (req.categoria_nombre or "General")

            stock_ini = int(nuevo.get("stock_actual") or 0)
            if stock_ini > 0:
                costo_unit_ini = max(0.0, float(nuevo.get("precio_costo") or 0))
                costo_tot_ini = round(costo_unit_ini * stock_ini, 2)
                motivo_ini = f"Inventario inicial ({prov_limpio})" if prov_limpio else "Inventario inicial al crear producto"
                desc_caja = f"Compra inicial inventario: +{stock_ini} {nombre_prod}" + (f" ({prov_limpio})" if prov_limpio else "")
                mov_caja_id = _registrar_egreso_compra_caja(cur, desc_caja, costo_tot_ini, "efectivo")
                cur.execute("""
                    INSERT INTO movimientos_inventario (
                        producto_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo,
                        costo_unitario, costo_total, metodo_pago, registrar_egreso, movimiento_caja_id, usuario_id
                    ) VALUES (%s, 'entrada_compra', %s, 0, %s, %s, %s, %s, 'efectivo', true, %s, (SELECT id FROM usuarios LIMIT 1))
                """, (nuevo["id"], stock_ini, stock_ini, motivo_ini, costo_unit_ini, costo_tot_ini, mov_caja_id))

            return {"message": "Producto creado con éxito", "producto": nuevo}


@router.put("/{producto_id}")
def actualizar_producto(producto_id: str, req: ProductoCreateOrUpdateRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("SELECT id, categoria_id, stock_actual, proveedor FROM productos WHERE id = %s", (producto_id,))
            actual = cur.fetchone()
            if not actual:
                raise HTTPException(status_code=404, detail="Producto no encontrado")

            nombre_prod = _capitalizar_nombre(req.nombre)
            if not nombre_prod:
                raise HTTPException(status_code=400, detail="El nombre del producto es obligatorio")

            cat_id = (
                _resolver_categoria_id(cur, req.categoria_id, req.categoria_nombre)
                if (req.categoria_id or req.categoria_nombre)
                else str(actual["categoria_id"])
            )
            nuevo_stock = req.stock_actual if req.stock_actual is not None else int(actual["stock_actual"])
            prov_base = req.proveedor if req.proveedor is not None else (actual.get("proveedor") or "")
            prov_limpio = _capitalizar_nombre(prov_base) or None

            if prov_limpio:
                cur.execute(
                    """
                    INSERT INTO proveedores (nombre, activo)
                    VALUES (%s, true)
                    ON CONFLICT (nombre) DO UPDATE SET activo = true
                    """,
                    (prov_limpio,),
                )

            cur.execute("""
                UPDATE productos
                SET nombre = %s,
                    categoria_id = %s,
                    precio_venta = %s,
                    precio_costo = %s,
                    stock_actual = %s,
                    stock_minimo = %s,
                    proveedor = %s,
                    activo = %s
                WHERE id = %s
                RETURNING id, categoria_id, codigo_barras, nombre, descripcion,
                          precio_venta, precio_costo, stock_actual, stock_minimo,
                          proveedor, activo
            """, (
                nombre_prod,
                cat_id,
                max(0.0, float(req.precio_venta or 0)),
                max(0.0, float(req.precio_costo or 0)),
                max(0, int(nuevo_stock)),
                max(0, int(req.stock_minimo if req.stock_minimo is not None else 10)),
                prov_limpio,
                req.activo if req.activo is not None else True,
                producto_id,
            ))
            actualizado = dict(cur.fetchone())
            cur.execute("SELECT nombre FROM categorias_producto WHERE id = %s", (cat_id,))
            cat_row = cur.fetchone()
            actualizado["categoria_nombre"] = cat_row["nombre"] if cat_row else "General"

            stock_ant = int(actual["stock_actual"])
            stock_fin = int(actualizado["stock_actual"])
            if stock_fin != stock_ant:
                delta = stock_fin - stock_ant
                costo_unit_ficha = max(0.0, float(actualizado.get("precio_costo") or 0))
                costo_tot_ficha = round(costo_unit_ficha * delta, 2) if delta > 0 else 0.0
                motivo_aj = (
                    f"Ajuste manual en ficha (+{delta} uds)"
                    if delta > 0
                    else f"Corrección / descuento en ficha ({delta} uds)"
                )
                mov_caja_id = None
                if delta > 0 and costo_tot_ficha > 0:
                    desc_caja = f"Entrada inventario: +{delta} {nombre_prod}" + (f" ({prov_limpio})" if prov_limpio else "")
                    mov_caja_id = _registrar_egreso_compra_caja(cur, desc_caja, costo_tot_ficha, "efectivo")

                cur.execute("""
                    INSERT INTO movimientos_inventario (
                        producto_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo,
                        costo_unitario, costo_total, metodo_pago, registrar_egreso, movimiento_caja_id, usuario_id
                    ) VALUES (%s, 'ajuste_inventario', %s, %s, %s, %s, %s, %s, 'efectivo', %s, %s, (SELECT id FROM usuarios LIMIT 1))
                """, (
                    producto_id,
                    abs(delta),
                    stock_ant,
                    stock_fin,
                    motivo_aj,
                    costo_unit_ficha,
                    costo_tot_ficha,
                    delta > 0,
                    mov_caja_id,
                ))

            return {"message": "Producto actualizado con éxito", "producto": actualizado}


@router.delete("/{producto_id}")
def eliminar_producto(producto_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, nombre FROM productos WHERE id = %s", (producto_id,))
            prod = cur.fetchone()
            if not prod:
                raise HTTPException(status_code=404, detail="Producto no encontrado")

            nombre_prod = prod["nombre"]
            cur.execute("UPDATE productos SET activo = false WHERE id = %s", (producto_id,))
            return {"message": f"Producto '{nombre_prod}' eliminado del catálogo"}


@router.get("/movimientos")
def listar_movimientos_inventario(producto_id: Optional[str] = None, limite: int = 80):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            condicion = "WHERE m.producto_id = %s" if producto_id else ""
            params: List[Any] = [producto_id, limite] if producto_id else [limite]
            cur.execute(f"""
                SELECT
                    m.id,
                    m.producto_id,
                    p.nombre AS producto_nombre,
                    p.proveedor,
                    c.nombre AS categoria_nombre,
                    m.tipo,
                    m.cantidad,
                    m.stock_anterior,
                    m.stock_nuevo,
                    m.motivo,
                    COALESCE(m.costo_unitario, p.precio_costo, 0) AS costo_unitario,
                    COALESCE(m.costo_total, 0) AS costo_total,
                    COALESCE(m.metodo_pago, 'efectivo') AS metodo_pago,
                    COALESCE(m.registrar_egreso, false) AS registrar_egreso,
                    m.movimiento_caja_id,
                    m.creado_el
                FROM movimientos_inventario m
                JOIN productos p ON p.id = m.producto_id
                LEFT JOIN categorias_producto c ON c.id = p.categoria_id
                {condicion}
                ORDER BY m.creado_el DESC
                LIMIT %s
            """, tuple(params))
            movs = cur.fetchall()
            total_egresos = sum(float(r.get("costo_total") or 0) for r in movs if float(r.get("costo_total") or 0) > 0)
            return {
                "movimientos": movs,
                "total_egresos_compras": round(total_egresos, 2),
            }


@router.post("/movimientos/{movimiento_id}/revertir")
def revertir_movimiento_inventario(movimiento_id: str):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("""
                SELECT m.id, m.producto_id, m.stock_anterior, m.stock_nuevo, m.motivo,
                       m.movimiento_caja_id, m.costo_total, p.stock_actual, p.nombre
                FROM movimientos_inventario m
                JOIN productos p ON p.id = m.producto_id
                WHERE m.id = %s
            """, (movimiento_id,))
            mov = cur.fetchone()
            if not mov:
                raise HTTPException(status_code=404, detail="Movimiento no encontrado")

            diferencia = int(mov["stock_nuevo"]) - int(mov["stock_anterior"])
            stock_actual_prod = int(mov["stock_actual"])
            nuevo_stock_prod = max(0, stock_actual_prod - diferencia)

            cur.execute(
                "UPDATE productos SET stock_actual = %s WHERE id = %s",
                (nuevo_stock_prod, mov["producto_id"]),
            )
            if mov.get("movimiento_caja_id"):
                cur.execute(
                    "DELETE FROM movimientos_caja WHERE id = %s",
                    (mov["movimiento_caja_id"],),
                )
            cur.execute("DELETE FROM movimientos_inventario WHERE id = %s", (movimiento_id,))
            return {
                "message": "Movimiento y egreso revertidos",
                "producto_id": mov["producto_id"],
                "stock_actual": nuevo_stock_prod,
                "egreso_revertido": float(mov.get("costo_total") or 0),
            }


@router.post("/{producto_id}/stock")
def ajustar_stock(producto_id: str, req: AjusteStockRequest):
    with get_db() as conn:
        with conn.cursor() as cur:
            _asegurar_esquema_inventario(cur)
            cur.execute("SELECT id, nombre, stock_actual, proveedor, precio_costo FROM productos WHERE id = %s", (producto_id,))
            prod = cur.fetchone()
            if not prod:
                raise HTTPException(status_code=404, detail="Producto no encontrado")

            stock_anterior = int(prod["stock_actual"])
            stock_nuevo = max(0, stock_anterior + int(req.cantidad))

            prov_limpio = _capitalizar_nombre(req.proveedor) if req.proveedor else prod.get("proveedor")
            costo_nuevo = (
                max(0.0, float(req.precio_costo))
                if req.precio_costo is not None and req.precio_costo >= 0
                else float(prod.get("precio_costo") or 0)
            )

            if prov_limpio:
                cur.execute(
                    """
                    INSERT INTO proveedores (nombre, activo)
                    VALUES (%s, true)
                    ON CONFLICT (nombre) DO UPDATE SET activo = true
                    """,
                    (prov_limpio,),
                )

            cur.execute("""
                UPDATE productos
                SET stock_actual = %s,
                    proveedor = COALESCE(%s, proveedor),
                    precio_costo = %s
                WHERE id = %s
            """, (stock_nuevo, prov_limpio, costo_nuevo, producto_id))

            tipo_req = (req.tipo or req.motivo or "entrada_compra").lower()
            if tipo_req not in ("entrada_compra", "venta_pedido", "merma", "ajuste_inventario"):
                tipo_mov = "merma" if req.cantidad < 0 else "entrada_compra"
            else:
                tipo_mov = tipo_req

            es_entrada = int(req.cantidad) > 0
            registrar_egreso = bool(req.registrar_egreso if req.registrar_egreso is not None else True) and es_entrada
            if registrar_egreso:
                if req.costo_total is not None and req.costo_total >= 0:
                    costo_total_final = round(float(req.costo_total), 2)
                else:
                    costo_total_final = round(abs(int(req.cantidad)) * costo_nuevo, 2)
            else:
                costo_total_final = 0.0

            metodo_pago_limpio = (req.metodo_pago or "efectivo").lower().strip()
            mov_caja_id = None
            if registrar_egreso and costo_total_final > 0:
                desc_caja = (
                    f"Compra inventario: +{abs(int(req.cantidad))} {prod['nombre']}"
                    + (f" ({prov_limpio})" if prov_limpio else "")
                )
                mov_caja_id = _registrar_egreso_compra_caja(
                    cur,
                    desc_caja,
                    costo_total_final,
                    metodo_pago_limpio,
                )

            cur.execute("""
                INSERT INTO movimientos_inventario (
                    producto_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo,
                    costo_unitario, costo_total, metodo_pago, registrar_egreso, movimiento_caja_id, usuario_id
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, (SELECT id FROM usuarios LIMIT 1))
            """, (
                producto_id,
                tipo_mov,
                abs(int(req.cantidad)),
                stock_anterior,
                stock_nuevo,
                req.motivo,
                costo_nuevo,
                costo_total_final,
                metodo_pago_limpio,
                registrar_egreso,
                mov_caja_id,
            ))

            return {
                "message": "Stock actualizado",
                "stock_actual": stock_nuevo,
                "proveedor": prov_limpio,
                "precio_costo": costo_nuevo,
                "costo_total": costo_total_final,
                "registrado_en_caja": mov_caja_id is not None,
            }
