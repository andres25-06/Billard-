# Estado Actual del Proyecto · El Encuentro Tocano
**Fecha:** 2026-11-15  
**Último commit base:** `e805755` — feat(config): ajustes reales, roles y permisos, login PIN seguro, backups y migración 002

---

## 1. Módulos implementados (conectados a PostgreSQL)

### Sesión y seguridad (`page.tsx`, `ModalPIN.tsx`, `Sidebar.tsx`)
- Terminal bloqueada al cargar: no se muestra contenido antes del modal de PIN.
- Selector **Usuario Común / Administrador** y PIN de **4 dígitos** validado en `POST /api/configuracion/validar-pin`.
- Al cerrar sesión y recargar, se vuelve a pedir PIN (no se restaura la sesión anterior).
- Fondo del login blanco con el logo del local repetido en diagonal y desvanecido.
- Sidebar muestra solo los módulos permitidos para el usuario.

### Mapa de mesas (`ViewMesas.tsx`, `mesas.py`)
- Abrir mesa en `Tiempo Libre` o `Prepago Fijado`, selector de clientes y registro rápido de jugador.
- Cuentas por jugador/mesa unificadas, cronómetro en formato horas + min.
- Cobro con calculadora de billetes acumulativa y opción "pasar a cuenta".

### Ventas y pedidos (`ViewPedidos.tsx`, `DrawerPedidos.tsx`, `pedidos.py`)
- Venta en barra o a mesa/jugador, cargo de tiempo, cambio de estado, edición y anulación con motivo (estado `anulado`).

### Jugadores (`ViewJugadores.tsx`, `clientes.py`)
- CRUD con código automático `#J-XXX` y referencia para homónimos.

### Inventario (`ViewInventario.tsx`, `productos.py`)
- Productos, categorías y proveedores; surtido con kardex (costo unitario/total), reversión de movimientos y egreso automático en caja.

### Caja y arqueo (`ViewCaja.tsx`, `caja.py`)
- Apertura obligatoria, egresos, arqueo bloqueado si hay cuentas pendientes, tirilla 80 mm y cierre de sesión automático tras el arqueo.
- Si el backend no responde, se registra un aviso en consola (`console.warn`) en lugar de mostrar el overlay rojo de Next.js.

### Reportes (`ViewReportes.tsx`, `reportes.py`, `CalendarioSelector.tsx`)
- `GET /api/reportes/resumen` y `GET /api/reportes/cierres`, modal de cierres, calendario multi-modo y exportación con diseño.

### Ajustes y tarifas (`ViewConfiguracion.tsx`, `configuracion.py`, `backups.py`)
- Datos del club, tarifas Tres Bandas / Pool, fracción mínima y minutos de gracia (`configuracion_club`).
- Personal: crear, editar y eliminar usuarios con rol (`admin` / `comun`), género, permisos por módulo y por acción, PIN único de 4 dígitos.
- Protección del último administrador activo y de usuarios con historial.
- **Copias de seguridad**: activar/desactivar, frecuencia diaria / semanal / mensual / quincenal con hora y días, ejecución manual, tarjeta de última copia y modal con el detalle de lo respaldado y descarga en JSON. Revisión automática cada minuto desde `main.py`.

### Pendiente de conectar
- **Torneos (`ViewTorneos.tsx`)**: solo diseño (grupos, llaves y partidas en vivo).

---

## 2. Estado de la Base de Datos `Billard`
- **19 tablas** en `public`: `alertas_mesa`, `categorias_producto`, `clientes`, `configuracion_backups`, `configuracion_club`, `copias_seguridad`, `detalle_pedidos`, `jugadores_sesion`, `mesas`, `metodos_pago`, `movimientos_caja`, `movimientos_inventario`, `pedidos`, `productos`, `proveedores`, `sesiones_mesa`, `turnos_caja`, `usuarios`, `versiones_bd`.
- Migraciones: `001_initial_schema.sql` (v1.0.0) y `002_actualizacion_completa.sql` (idempotente; se puede ejecutar sobre una BD existente).
  - En la BD actual `versiones_bd` solo registra `1.0.0` (las tablas de 002 fueron creadas por el backend al arrancar). Al ejecutar el script 002 se registrará la versión `002`.
  - Se corrigió el `INSERT` de `versiones_bd` en 002 para incluir la columna obligatoria `nombre`.
- Usuarios actuales:

| Nombre | Rol | PIN |
| :--- | :--- | :--- |
| Andrés Ardila | admin | 4321 |
| Erika | comun | 1234 |

---

## 3. Pruebas
- `backend/tests/test_mesas.py` y `backend/tests/test_pedidos.py` (integración).
- Verificación de tipos del frontend: `node frontend/node_modules/typescript/bin/tsc --noEmit --project frontend`.

---

## 4. Próximos pasos sugeridos
1. Definir y construir la vista del **usuario común** (permisos aplicados en cada acción crear/editar/eliminar).
2. Conectar **Torneos** a PostgreSQL.
3. Entorno 2 (tablet Kiosco) y Entorno 3 (Smart TV).
