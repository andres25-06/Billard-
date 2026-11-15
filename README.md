# 🎱 Sistema de Control y Gestión - Club de Billar & Café Bar "El Encuentro Tocano"

Sistema integral de control de mesas, cronometraje en vivo, pedidos de bar, jugadores, inventario con kardex, arqueo de caja, reportes, torneos, configuración, roles/permisos y copias de seguridad para clubes de billar.

Arquitectura modular que opera en red local (sin depender de internet) y está preparada para empaquetarse como aplicación de escritorio y app táctil tipo Kiosco.

> Estado detallado de avance: [docs/estado_actual.md](docs/estado_actual.md) · Instalación y ejecución: [EJECUCION.md](EJECUCION.md)

---

## 🎯 1. Objetivo del Proyecto

Digitalizar y automatizar las operaciones del club a través de **3 entornos sincronizados**:

1. **Entorno 1 · PC de Control (Caja y Administración)** — ✅ *Implementado*
   * Mapa de mesas en vivo con cronómetros y cálculo automático de cobro.
   * Comandas y pedidos de bar (venta a mesa, a jugador o venta directa en barra).
   * Registro de jugadores/clientes con código automático `#J-XXX`.
   * Inventario con kardex, proveedores, surtido y egreso automático en caja.
   * Apertura, movimientos, arqueo y cierre de turnos de caja (Efectivo / Transferencia).
   * Reportes reales con calendario multi-modo y exportación.
   * Ajustes del club, tarifas, personal con roles/permisos y PIN, y copias de seguridad.
2. **Entorno 2 · Monitor Táctil de 14" en Cada Mesa (`/mesa/[numero]`, Modo Kiosco)** — ✅ *Implementado*
   * Tiempo sincronizado con caja y acumulado por minuto, marcador por sets (2 a 4 jugadores) con entradas/promedio/mayor, repetición con 5 s de retraso, ver/pedir la cuenta con pausa de mesa y llamado al mesero con timbre.
3. **Entorno 3 · Smart TV (Marcadores Deportivos)** — ⏳ *Pendiente*
   * Estado de todas las mesas, marcadores de torneo y espacio publicitario.

---

## 🏛️ 2. Arquitectura Tecnológica

| Capa | Tecnología |
| :--- | :--- |
| Frontend | Next.js 15 (React 19, TypeScript, Tailwind CSS, Lucide Icons) |
| Backend API | FastAPI (Python 3.11+, Uvicorn, Pydantic v2, psycopg2) |
| Base de Datos | PostgreSQL 18 local (compatible con Supabase) |
| Versionado BD | Tabla `versiones_bd` + scripts en `database/migrations/` |
| Tareas en segundo plano | Bucle asíncrono en el `startup` de FastAPI que revisa cada minuto si toca ejecutar un backup automático |

### Principios
1. **Web primero**: componentes reactivos + endpoints REST.
2. **Resiliencia local**: PostgreSQL corre en la PC de caja; la caída de internet no detiene cronómetros ni facturación.
3. **Sincronización por sondeo**: el frontend refresca datos cada 4 s (`cargarDatos` en `page.tsx`) y mediante el evento `billard_chamo_pedidos_actualizados`.
4. **Empaquetado futuro**: Tauri/Electron (PC de control), PWA Kiosco (tablets), URL local (Smart TV).

---

## 📂 3. Estructura del Proyecto

```text
Billard-/
├── backend/                               # API FastAPI
│   ├── .venv/                             # Entorno virtual Python
│   ├── app/
│   │   ├── api/
│   │   │   ├── dueno/                     # Entorno 1 (Caja y Administración)
│   │   │   │   ├── mesas.py               # Apertura/cierre, cuentas por mesa/jugador, carambolas, luz
│   │   │   │   ├── pedidos.py             # Pedidos, cargo de tiempo, estados, edición y anulación
│   │   │   │   ├── productos.py           # Categorías, proveedores, productos, stock y kardex (revertir)
│   │   │   │   ├── caja.py                # Turno activo, apertura, movimientos y cierre/arqueo
│   │   │   │   ├── clientes.py            # CRUD de jugadores con código #J-XXX y referencia
│   │   │   │   ├── metodos_pago.py        # Catálogo de métodos de pago
│   │   │   │   ├── alertas.py             # Llamados de mesa activos y atención
│   │   │   │   ├── reportes.py            # Resumen de ventas y cierres de caja por rango
│   │   │   │   ├── configuracion.py       # Ajustes del club, tarifas, usuarios, roles, permisos y PIN
│   │   │   │   └── backups.py             # Configuración, ejecución, detalle y descarga de copias de seguridad
│   │   │   ├── jugadores/
│   │   │   │   └── kiosco.py              # Entorno 2: marcador por sets, tacadas, entradas/promedio y solicitudes
│   │   │   └── campeonatos/               # Entorno 3 (reservado para Torneos / Smart TV)
│   │   └── core/
│   │       ├── config.py                  # Variables de entorno (.env)
│   │       └── database.py                # Pool de conexiones y context manager get_db()
│   ├── tests/
│   │   ├── test_mesas.py                  # Prueba de integración del ciclo de mesa
│   │   └── test_pedidos.py                # Prueba de integración de pedidos
│   ├── main.py                            # FastAPI, CORS, routers, /api/stats-sidebar y tarea de backups
│   └── requirements.txt
│
├── frontend/                              # Next.js
│   └── src/
│       ├── app/
│       │   ├── globals.css                # Tipografía Urbanist/JetBrains Mono y paleta (#28353E, #184A35, #EDF2F7)
│       │   ├── layout.tsx                 # Layout raíz y fuentes
│       │   ├── page.tsx                   # Entorno 1: sesión, bloqueo PIN, apertura de caja y navegación por módulos
│       │   └── mesa/[numero]/page.tsx     # Entorno 2: ruta de la tablet Kiosco por número de mesa
│       ├── components/
│       │   ├── dueno/                     # Entorno 1 (layout, views, drawers, modals, ui)
│       │   ├── jugadores/                 # Entorno 2 (KioscoMesa.tsx, CamaraRetrasada.tsx)
│       │   ├── campeonatos/               # Entorno 3 (ViewTorneos.tsx)
│       │   └── icons/BilliardTableIcon.tsx
│       └── lib/
│           ├── api.ts                     # Cliente HTTP hacia la API (NEXT_PUBLIC_API_URL)
│           └── timbre.ts                  # Sonido de timbre para notificaciones en Topbar
│
├── database/migrations/
│   ├── 001_initial_schema.sql             # Esquema base v1.0.0 (13 tablas, índices y semillas)
│   ├── 002_actualizacion_completa.sql     # Clientes, proveedores, métodos de pago, roles/permisos, config del club y backups
│   └── 003_kiosco_mesa.sql                # Tablas partidas_mesa, jugadores_partida y tipos de alerta del kiosco
├── supabase/migrations/20261109000000_initial_schema.sql
├── docs/estado_actual.md                  # Estado actual detallado del proyecto
├── Documentacion/                         # Mockups HTML y requerimientos originales
├── iniciar.bat                            # Arranque en 1 clic (backend + frontend + navegador)
├── EJECUCION.md                           # Guía de instalación y ejecución
└── README.md
```

---

## 🧩 4. Módulos del Entorno 1

| Módulo (Sidebar) | Vista | Permiso | Descripción |
| :--- | :--- | :--- | :--- |
| Mapa de mesas | `ViewMesas.tsx` | `mesas` | Abrir mesa (Tiempo Libre / Prepago), agregar cuentas por jugador, cronómetro en formato horas+min, cobro con calculadora de billetes acumulativa y "pasar a cuenta". |
| Ventas y pedidos | `ViewPedidos.tsx` | `pedidos` | Lista de pedidos, cambio de estado, edición y anulación con motivo. |
| Jugadores | `ViewJugadores.tsx` | `jugadores` | CRUD de clientes con código automático `#J-XXX` y referencia para diferenciar homónimos. |
| Inventario del bar | `ViewInventario.tsx` | `inventario` | Productos, categorías, proveedores, surtido con kardex, reversión de movimientos y egreso automático en caja. |
| Caja y arqueo | `ViewCaja.tsx` | `caja` | Apertura obligatoria, egresos, arqueo bloqueado si hay cuentas pendientes, cierre con tirilla 80 mm y cierre de sesión automático. |
| Torneos | `ViewTorneos.tsx` | `torneos` | Grupos, llaves y partidas en vivo (diseño, sin conexión a BD). |
| Reportes | `ViewReportes.tsx` | `reportes` | KPIs, gráfica Mesas vs Barra, modal de cierres, calendario multi-modo y exportación con diseño. |
| Ajustes y tarifas | `ViewConfiguracion.tsx` | `configuracion` | Datos del club, tarifas, reglas de tiempo, personal (roles, permisos, PIN) y copias de seguridad. |

---

## 🔐 5. Sesión, Roles y Permisos

* **Inicio de sesión por PIN** (`ModalPIN.tsx` → `POST /api/configuracion/validar-pin`): el usuario elige **Usuario Común** o **Administrador** y digita su PIN de **4 dígitos**.
* **PIN único**: el backend rechaza crear/editar un usuario con un PIN ya asignado a otro (`"Ese PIN ya está asignado a …"`) y exige exactamente 4 dígitos numéricos.
* **Roles**: `admin` (todos los permisos) y `comun` (permisos configurables). La BD también acepta `cajero` y `mesero` por compatibilidad.
* **Permisos por defecto** (`PERMISOS_COMUN_DEFAULT` en `configuracion.py`):
  * Acciones: `crear` ✅, `editar` ❌, `eliminar` ❌.
  * Módulos: `mesas`, `pedidos`, `jugadores`, `caja`, `torneos` ✅ · `inventario`, `reportes`, `configuracion` ❌.
* **Protecciones**: no se puede eliminar ni degradar al último administrador activo; no se elimina un usuario con turnos/movimientos asociados.
* **Persistencia de sesión**: al cerrar sesión y recargar, la terminal vuelve a pedir PIN (no restaura la sesión anterior) y no se muestra contenido antes del bloqueo.
* **Fondo del login**: blanco con el logo del local repetido en diagonal y desvanecido.

---

## 💾 6. Copias de Seguridad

Ubicadas en **Ajustes y tarifas** (botón junto a "Guardar cambios").

* **Configuración** (`configuracion_backups`): habilitar/deshabilitar y frecuencia:
  * `diario` a una hora (`hora_ejecucion`, `HH:MM`).
  * `semanal` en un día (`dia_semana`, 0 = Lunes … 6 = Domingo).
  * `mensual` (una vez, `dia_mes_1`) o `quincenal` (dos veces al mes, `dia_mes_1` y `dia_mes_2`).
* **Ejecución automática**: `main.py` revisa cada minuto (`verificar_y_ejecutar_backup_automatico`) y crea la copia si corresponde (máximo una por día programado).
* **Ejecución manual**: `POST /api/backups/ejecutar`.
* **Contenido**: guarda en `copias_seguridad` (JSONB) las tablas `configuracion_club`, `usuarios`, `mesas`, `sesiones_mesa`, `clientes`, `categorias_producto`, `productos`, `pedidos`, `detalle_pedidos`, `turnos_caja`, `movimientos_caja`, `movimientos_inventario`, con resumen de registros por tabla y tamaño en KB.
* **Tarjeta de última copia**: muestra fecha, hora, tipo y resumen; el modal de detalle permite ver los registros guardados y descargar el JSON.

---

## 🌐 7. API REST (prefijo `/api`)

| Recurso | Endpoints |
| :--- | :--- |
| General | `GET /` · `GET /api/stats-sidebar` |
| Mesas | `GET /mesas` · `POST /mesas/{id}/abrir` · `POST /mesas/{id}/cuentas` · `DELETE /mesas/{id}/cuentas/{nombre}` · `POST /mesas/{id}/cerrar` · `POST /mesas/jugador/{id}/carambola` · `POST /mesas/{id}/luz` |
| Pedidos | `GET /pedidos` · `POST /pedidos` · `POST /pedidos/cargo-tiempo` · `PATCH /pedidos/{id}/estado` · `PUT /pedidos/{id}` · `DELETE /pedidos/{id}` |
| Productos | `GET/POST /productos` · `PUT/DELETE /productos/{id}` · `POST /productos/{id}/stock` · `GET /productos/movimientos` · `POST /productos/movimientos/{id}/revertir` · `GET/POST /productos/categorias` · `PUT/DELETE /productos/categorias/{id}` · `GET/POST /productos/proveedores` · `PUT/DELETE /productos/proveedores/{id}` |
| Caja | `GET /caja/turno-activo` · `POST /caja/abrir` · `POST /caja/cerrar` · `POST /caja/movimiento` |
| Clientes | `GET/POST /clientes` · `PUT/DELETE /clientes/{id}` |
| Métodos de pago | `GET /metodos-pago` |
| Alertas | `GET /alertas/activas` · `POST /alertas/{id}/atender` |
| Reportes | `GET /reportes/resumen` · `GET /reportes/cierres` |
| Configuración | `GET/PUT /configuracion` · `POST /configuracion/usuarios` · `PUT/DELETE /configuracion/usuarios/{id}` · `POST /configuracion/validar-pin` |
| Backups | `GET /backups` · `PUT /backups/config` · `POST /backups/ejecutar` · `GET /backups/{id}/detalle` · `GET /backups/{id}/descargar` |
| Kiosco (Entorno 2) | `GET /kiosco/mesa/{numero}` · `POST /kiosco/mesa/{numero}/partida` · `POST /kiosco/partida/{id}/tacada` · `POST /kiosco/partida/{id}/ajustar` · `POST /kiosco/partida/{id}/turno/{posicion}` · `POST /kiosco/mesa/{numero}/solicitud` |

Documentación interactiva: http://localhost:8000/docs

---

## 🗄️ 8. Modelo de Base de Datos (21 tablas)

**Migración 001 (v1.0.0):**
1. `versiones_bd` — control de migraciones aplicadas.
2. `usuarios` — personal, PIN de acceso, rol, `genero` y `permisos` (JSONB, añadidos en 002).
3. `mesas` — tipo (`tres_bandas`, `pool`, `libre`), tarifa, estado y luz.
4. `sesiones_mesa` — tiempos de juego, tarifas aplicadas y totales.
5. `jugadores_sesion` — jugadores/cuentas por mesa y carambolas.
6. `categorias_producto` — clasificación del bar.
7. `productos` — catálogo, precios, costos, stock mínimo y `proveedor` (002).
8. `pedidos` — órdenes; en 002 se añaden `deportista`, `metodo_pago`, `monto_recibido`, `cambio`, `motivo_anulacion` y estado `anulado`.
9. `detalle_pedidos` — ítems del pedido.
10. `turnos_caja` — apertura, ventas por método y arqueo.
11. `movimientos_caja` — ingresos, ventas y egresos del turno.
12. `movimientos_inventario` — kardex; en 002 se añaden costos, método de pago, `registrar_egreso` y `movimiento_caja_id`.
13. `alertas_mesa` — llamados de mesa.

**Migración 002:**

14. `clientes` — jugadores con `codigo`, `apodo`, `referencia`, `telefono`, `visitas`, `activo`.
15. `proveedores` — proveedores del inventario.
16. `metodos_pago` — semillas `efectivo` y `transferencia`.
17. `configuracion_club` — fila única: tarifas Tres Bandas/Pool, fracción mínima, minutos de gracia, nombre, NIT, dirección y mensaje del ticket.
18. `configuracion_backups` — fila única: programación de copias.
19. `copias_seguridad` — copias guardadas (resumen + contenido JSONB).

**Migración 003:**

20. `partidas_mesa` — sets jugados en la tablet de mesa (`numero_set`, `meta_carambolas`, `turno_posicion`, `tacada_actual`, `entrada_contada`, `estado`, `ganador_posicion`).
21. `jugadores_partida` — jugadores de cada set con `puntos`, `entradas` y `mayor_tacada`.

---

## 🗺️ 9. Hoja de Ruta

- [x] **Fase 1: Base de datos local** — esquema 001, versionado y semillas.
- [x] **Fase 2: Núcleo backend** — mesas, pedidos, inventario, caja, alertas y `stats-sidebar`.
- [x] **Fase 3: Diseño del Entorno 1** — paleta, tipografías, sidebar, topbar y modales unificados.
- [x] **Fase 4: Mapa de mesas y POS** — cuentas jugador/mesa unificadas, formato horas+min, cobro con "pasar a cuenta" y billetes acumulativos.
- [x] **Fase 5: Jugadores** — CRUD con código `#J-XXX` y referencia.
- [x] **Fase 6: Inventario** — modales unificados, proveedores, surtido con kardex y egreso automático en caja.
- [x] **Fase 7: Caja** — bloqueo de arqueo con pendientes, cierre de sesión automático y tirilla.
- [x] **Fase 8: Reportes** — endpoints reales, cierres, calendario multi-modo y exportación.
- [x] **Fase 9: Ajustes y administración** — configuración real, roles/permisos, login PIN seguro, backups y migración 002.
- [ ] **Fase 10: Torneos** — conectar a la base de datos.
- [x] **Fase 11: Entorno 2** — tablet Kiosco de mesa (`/mesa/[numero]`, marcador por sets, repetición 5 s, ver/pedir cuenta y sincronización con caja).
- [ ] **Fase 12: Entorno 3** — Smart TV.
- [ ] **Fase 13: Supabase y empaquetado** — Realtime y Tauri/Electron.
