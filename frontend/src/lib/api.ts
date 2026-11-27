const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";

export async function fetchMesas() {
  const res = await fetch(`${API_BASE}/mesas`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener mesas");
  return res.json();
}

export async function abrirMesa(mesaId: string, data: { modalidad_tiempo: string; minutos_prepago?: number; jugadores: string[]; nota?: string }) {
  const res = await fetch(`${API_BASE}/mesas/${mesaId}/abrir`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al abrir mesa");
  }
  return res.json();
}

export async function cerrarMesa(mesaId: string, data: { descuento?: number; metodo_pago?: string; deportista?: string }) {
  const res = await fetch(`${API_BASE}/mesas/${mesaId}/cerrar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al cerrar mesa");
  }
  return res.json();
}

export async function toggleLuzMesa(mesaId: string) {
  const res = await fetch(`${API_BASE}/mesas/${mesaId}/luz`, { method: "POST" });
  if (!res.ok) throw new Error("Error al cambiar luz");
  return res.json();
}

export async function actualizarPuntosJugador(jugadorId: string, delta: number) {
  const res = await fetch(`${API_BASE}/mesas/jugador/${jugadorId}/carambola`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jugador_id: jugadorId, delta }),
  });
  if (!res.ok) throw new Error("Error al actualizar puntos");
  return res.json();
}

export async function fetchProductos(categoriaId?: string, incluirInactivos: boolean = true) {
  const params = new URLSearchParams();
  if (categoriaId) params.append('categoria_id', categoriaId);
  if (incluirInactivos) params.append('incluir_inactivos', 'true');
  const qs = params.toString();
  const url = qs ? `${API_BASE}/productos?${qs}` : `${API_BASE}/productos`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener productos");
  return res.json();
}

export async function guardarProducto(data: {
  nombre: string;
  categoria_nombre?: string;
  categoria_id?: string;
  codigo_barras?: string;
  precio_venta: number;
  precio_costo: number;
  stock_actual?: number;
  stock_minimo?: number;
  proveedor?: string;
  activo?: boolean;
}) {
  const res = await fetch(`${API_BASE}/productos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al crear producto");
  }
  return res.json();
}

export async function actualizarProductoApi(productoId: string, data: {
  nombre: string;
  categoria_nombre?: string;
  categoria_id?: string;
  precio_venta: number;
  precio_costo: number;
  stock_actual?: number;
  stock_minimo?: number;
  proveedor?: string;
  activo?: boolean;
}) {
  const res = await fetch(`${API_BASE}/productos/${productoId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al actualizar producto");
  }
  return res.json();
}

export async function ajustarStockProducto(
  productoId: string,
  cantidad: number,
  motivo: string = "reposicion_rapida",
  extra?: {
    tipo?: string;
    proveedor?: string;
    precio_costo?: number;
    costo_total?: number;
    registrar_egreso?: boolean;
    metodo_pago?: string;
  }
) {
  const res = await fetch(`${API_BASE}/productos/${productoId}/stock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cantidad, motivo, ...(extra || {}) }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al ajustar stock");
  }
  return res.json();
}

export async function fetchMovimientosInventario(productoId?: string, limite: number = 80) {
  const params = new URLSearchParams();
  if (productoId) params.append("producto_id", productoId);
  params.append("limite", String(limite));
  const res = await fetch(`${API_BASE}/productos/movimientos?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Error al obtener movimientos de inventario");
  return res.json();
}

export async function revertirMovimientoInventarioApi(movimientoId: string) {
  const res = await fetch(`${API_BASE}/productos/movimientos/${movimientoId}/revertir`, {
    method: "POST",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al revertir movimiento");
  }
  return res.json();
}

export async function eliminarProductoApi(productoId: string) {
  const res = await fetch(`${API_BASE}/productos/${productoId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al eliminar producto");
  }
  return res.json();
}

export async function fetchCategorias() {
  const res = await fetch(`${API_BASE}/productos/categorias`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener categorías");
  return res.json();
}

export async function crearCategoriaApi(data: { nombre: string; icono?: string; color?: string }) {
  const res = await fetch(`${API_BASE}/productos/categorias`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al crear categoría");
  }
  return res.json();
}

export async function actualizarCategoriaApi(categoriaId: string, data: { nombre: string; icono?: string; color?: string }) {
  const res = await fetch(`${API_BASE}/productos/categorias/${categoriaId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al actualizar categoría");
  }
  return res.json();
}

export async function eliminarCategoriaApi(categoriaId: string) {
  const res = await fetch(`${API_BASE}/productos/categorias/${categoriaId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al eliminar categoría");
  }
  return res.json();
}

export async function fetchProveedores() {
  const res = await fetch(`${API_BASE}/productos/proveedores`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener proveedores");
  return res.json();
}

export async function crearProveedorApi(data: { nombre: string; contacto?: string; telefono?: string }) {
  const res = await fetch(`${API_BASE}/productos/proveedores`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al crear proveedor");
  }
  return res.json();
}

export async function actualizarProveedorApi(proveedorId: string, data: { nombre: string; contacto?: string; telefono?: string }) {
  const res = await fetch(`${API_BASE}/productos/proveedores/${proveedorId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al actualizar proveedor");
  }
  return res.json();
}

export async function eliminarProveedorApi(proveedorId: string) {
  const res = await fetch(`${API_BASE}/productos/proveedores/${proveedorId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al eliminar proveedor");
  }
  return res.json();
}

export async function crearPedido(data: {
  mesa_id?: string;
  origen: string;
  items: Array<{ producto_id: string; cantidad: number; nota?: string; jugador_id?: string }>;
  nota?: string;
}) {
  const res = await fetch(`${API_BASE}/pedidos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al crear pedido");
  }
  return res.json();
}

export async function agregarCuentaSesionMesa(mesaId: string, nombre: string) {
  const res = await fetch(`${API_BASE}/mesas/${mesaId}/cuentas`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al agregar cuenta a la sesión");
  }
  return res.json();
}

export async function eliminarCuentaSesionMesa(mesaId: string, nombre: string) {
  const res = await fetch(`${API_BASE}/mesas/${mesaId}/cuentas/${encodeURIComponent(nombre)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al eliminar cuenta de la sesión");
  }
  return res.json();
}

export async function fetchTurnoActivo() {
  const res = await fetch(`${API_BASE}/caja/turno-activo`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener turno activo");
  return res.json();
}

export async function fetchAlertasActivas() {
  const res = await fetch(`${API_BASE}/alertas/activas`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener alertas");
  return res.json();
}

export async function atenderAlerta(alertaId: string) {
  const res = await fetch(`${API_BASE}/alertas/${alertaId}/atender`, { method: "POST" });
  if (!res.ok) throw new Error("Error al atender alerta");
  return res.json();
}

export async function editarPedido(pedidoId: string, data: {
  items: Array<{ producto_id: string; cantidad: number; nota?: string; jugador_id?: string }>;
  nota?: string;
  estado?: string;
}) {
  const res = await fetch(`${API_BASE}/pedidos/${pedidoId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al editar pedido");
  }
  return res.json();
}

export async function eliminarPedido(pedidoId: string) {
  const res = await fetch(`${API_BASE}/pedidos/${pedidoId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al eliminar pedido");
  }
  return res.json();
}

export async function fetchPedidos() {
  const res = await fetch(`${API_BASE}/pedidos`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener pedidos");
  return res.json();
}

export async function actualizarEstadoPedido(
  pedidoId: string,
  estado: string,
  metodo_pago?: string,
  extra?: { monto_recibido?: number; cambio?: number; motivo_anulacion?: string }
) {
  const res = await fetch(`${API_BASE}/pedidos/${pedidoId}/estado`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ estado, metodo_pago, ...(extra || {}) }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al actualizar estado del pedido");
  }
  return res.json();
}

export async function cargarTiempoACuenta(data: {
  mesa_id: string;
  deportista: string;
  minutos: number;
  costo_tiempo: number;
}) {
  const res = await fetch(`${API_BASE}/pedidos/cargo-tiempo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al cargar tiempo a cuenta");
  }
  return res.json();
}

export async function fetchClientes() {
  const res = await fetch(`${API_BASE}/clientes`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener clientes");
  return res.json();
}

export async function fetchMetodosPago() {
  const res = await fetch(`${API_BASE}/metodos-pago`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener métodos de pago");
  return res.json();
}

export async function guardarCliente(
  nombre: string,
  apodo?: string,
  telefono?: string,
  referencia?: string,
  forzarHomonimo: boolean = false
) {
  const res = await fetch(`${API_BASE}/clientes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nombre,
      apodo,
      telefono,
      referencia,
      forzar_homonimo: forzarHomonimo,
    }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al guardar cliente");
  }
  return res.json();
}

export async function actualizarCliente(
  clienteId: string,
  nombre: string,
  apodo?: string,
  telefono?: string,
  referencia?: string
) {
  const res = await fetch(`${API_BASE}/clientes/${clienteId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre, apodo, telefono, referencia }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al actualizar jugador");
  }
  return res.json();
}

export async function eliminarCliente(clienteId: string) {
  const res = await fetch(`${API_BASE}/clientes/${clienteId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al eliminar cliente");
  }
  return res.json();
}

export async function fetchSidebarStats() {
  const res = await fetch(`${API_BASE}/stats-sidebar`, { cache: 'no-store' });
  if (!res.ok) throw new Error("Error al obtener estadísticas del sidebar");
  return res.json();
}

export async function abrirTurnoCaja(montoBase: number) {
  const res = await fetch(`${API_BASE}/caja/abrir`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ monto_base: montoBase }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al abrir turno");
  }
  return res.json();
}

export async function cerrarTurnoCaja(efectivoDeclarado: number, observaciones?: string) {
  const res = await fetch(`${API_BASE}/caja/cerrar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ efectivo_declarado: efectivoDeclarado, observaciones }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al cerrar turno");
  }
  return res.json();
}

export async function registrarMovimientoCaja(data: {
  tipo: string;
  monto: number;
  descripcion: string;
  metodo_pago?: string;
}) {
  const res = await fetch(`${API_BASE}/caja/movimiento`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Error al registrar movimiento");
  }
  return res.json();
}

export async function fetchReportesResumen(params: {
  periodo: 'hoy' | 'semana' | 'mes' | 'personalizado';
  fecha_inicio?: string;
  fecha_fin?: string;
  agrupacion?: 'dias' | 'semanas' | 'meses' | 'anios';
}) {
  const qs = new URLSearchParams();
  qs.set('periodo', params.periodo);
  if (params.fecha_inicio) qs.set('fecha_inicio', params.fecha_inicio);
  if (params.fecha_fin) qs.set('fecha_fin', params.fecha_fin);
  if (params.agrupacion) qs.set('agrupacion', params.agrupacion);
  const res = await fetch(`${API_BASE}/reportes/resumen?${qs.toString()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al cargar reportes");
  }
  return res.json();
}

export async function fetchTodosCierresCaja() {
  const res = await fetch(`${API_BASE}/reportes/cierres`, { cache: 'no-store' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al cargar historial de cierres");
  }
  return res.json();
}

export interface ConfiguracionClub {
  tarifa_tres_bandas: number;
  tarifa_pool: number;
  fraccion_minima: number;
  minutos_gracia: number;
  nombre_club: string;
  nit_club: string;
  direccion_club: string;
  mensaje_ticket: string;
}

export interface PermisosUsuario {
  acciones: {
    crear: boolean;
    editar: boolean;
    eliminar: boolean;
  };
  modulos: {
    mesas: boolean;
    pedidos: boolean;
    jugadores: boolean;
    inventario: boolean;
    caja: boolean;
    torneos: boolean;
    reportes: boolean;
    configuracion: boolean;
  };
}

export interface UsuarioPersonal {
  id: string;
  nombre: string;
  email?: string | null;
  pin_acceso: string;
  rol: 'admin' | 'comun' | 'cajero' | 'mesero';
  genero?: 'M' | 'F';
  permisos?: PermisosUsuario;
  activo: boolean;
  creado_el?: string;
}

export interface ConfiguracionResponse {
  configuracion: ConfiguracionClub;
  usuarios: UsuarioPersonal[];
}

export async function fetchConfiguracion(): Promise<ConfiguracionResponse> {
  const res = await fetch(`${API_BASE}/configuracion`, { cache: 'no-store' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al cargar configuración");
  }
  return res.json();
}

export async function actualizarConfiguracion(data: ConfiguracionClub) {
  const res = await fetch(`${API_BASE}/configuracion`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al guardar configuración");
  }
  return res.json();
}

export async function crearUsuarioPersonal(data: {
  nombre: string;
  rol: 'admin' | 'comun';
  pin_acceso: string;
  genero?: 'M' | 'F';
  permisos?: PermisosUsuario;
  email?: string;
}) {
  const res = await fetch(`${API_BASE}/configuracion/usuarios`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al crear usuario");
  }
  return res.json();
}

export async function actualizarUsuarioPersonal(
  usuarioId: string,
  data: {
    nombre?: string;
    rol?: 'admin' | 'comun';
    pin_acceso?: string;
    genero?: 'M' | 'F';
    permisos?: PermisosUsuario;
    activo?: boolean;
  }
) {
  const res = await fetch(`${API_BASE}/configuracion/usuarios/${usuarioId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al actualizar usuario");
  }
  return res.json();
}

export async function eliminarUsuarioPersonal(usuarioId: string) {
  const res = await fetch(`${API_BASE}/configuracion/usuarios/${usuarioId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al eliminar usuario");
  }
  return res.json();
}

export async function validarPinUsuario(
  pin: string,
  tipo_rol?: 'admin' | 'comun'
): Promise<{ ok: boolean; usuario: UsuarioPersonal }> {
  const res = await fetch(`${API_BASE}/configuracion/validar-pin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin, tipo_rol }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "PIN incorrecto");
  }
  return res.json();
}

export interface BackupConfig {
  habilitado: boolean;
  frecuencia: 'diario' | 'semanal' | 'mensual' | 'quincenal';
  hora_ejecucion: string;
  dia_semana: number;
  dia_mes_1: number;
  dia_mes_2: number;
  actualizado_el?: string;
}

export interface BackupResumenTabla {
  label: string;
  cantidad: number;
}

export interface BackupItem {
  id: string;
  tipo: 'manual' | 'automatico';
  creado_el: string;
  creado_por: string;
  tamano_kb: number;
  resumen_tablas: {
    total_registros: number;
    tablas: Record<string, BackupResumenTabla>;
  };
}

export interface BackupsEstadoResponse {
  config: BackupConfig;
  ultima_copia: BackupItem | null;
  historial: BackupItem[];
}

export interface BackupDetalleResponse extends BackupItem {
  contenido: Record<string, Array<Record<string, any>>>;
}

export async function fetchEstadoBackups(): Promise<BackupsEstadoResponse> {
  const res = await fetch(`${API_BASE}/backups`, { cache: 'no-store' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al cargar copias de seguridad");
  }
  return res.json();
}

export async function actualizarConfigBackups(data: BackupConfig) {
  const res = await fetch(`${API_BASE}/backups/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al guardar programación de backups");
  }
  return res.json();
}

export async function ejecutarBackupManual(creado_por?: string): Promise<{ ok: boolean; copia: BackupItem }> {
  const res = await fetch(`${API_BASE}/backups/ejecutar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tipo: "manual", creado_por: creado_por || "Administrador" }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al generar copia de seguridad");
  }
  return res.json();
}

export async function fetchDetalleBackup(backupId: string): Promise<BackupDetalleResponse> {
  const res = await fetch(`${API_BASE}/backups/${backupId}/detalle`, { cache: 'no-store' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Error al cargar contenido de la copia");
  }
  return res.json();
}

export function getDescargarBackupUrl(backupId: string): string {
  return `${API_BASE}/backups/${backupId}/descargar`;
}



// ===================== Entorno 2 · Tablet de Mesa (Kiosco) =====================
async function kioscoReq(path: string, body?: unknown) {
  const res = await fetch(`${API_BASE}/kiosco${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || 'Error de comunicación con la caja');
  return data;
}

export const fetchKioscoMesa = (numero: number) => kioscoReq(`/mesa/${numero}`);
export const kioscoNuevaPartida = (numero: number, jugadores: string[], meta_carambolas: number | null) =>
  kioscoReq(`/mesa/${numero}/partida`, { jugadores, meta_carambolas });
export const kioscoTacada = (partidaId: string, jugador_id: string, puntos: number) =>
  kioscoReq(`/partida/${partidaId}/tacada`, { jugador_id, puntos });
export const kioscoAjustar = (partidaId: string, jugador_id: string, delta: number) =>
  kioscoReq(`/partida/${partidaId}/ajustar`, { jugador_id, delta });
export const kioscoCambiarTurno = (partidaId: string, posicion: number) =>
  kioscoReq(`/partida/${partidaId}/turno/${posicion}`, {});
export const kioscoSolicitud = (numero: number, tipo: string, detalle?: string) =>
  kioscoReq(`/mesa/${numero}/solicitud`, { tipo, detalle });

export async function reanudarMesa(mesaId: string) {
  const res = await fetch(`${API_BASE}/mesas/${mesaId}/reanudar`, { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || 'Error al reanudar la mesa');
  return data;
}

// ==========================================
// ENTORNO 1 & 3: CAMPEONATOS / SMART TV
// ==========================================

async function campeonatosReq(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown) {
  const res = await fetch(`${API_BASE}/campeonatos${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || 'Error en el módulo de campeonatos');
  return data;
}

export const fetchTorneoActivo = (torneoId?: string) =>
  campeonatosReq(torneoId ? `/activo?torneo_id=${encodeURIComponent(torneoId)}` : '/activo');

export const crearTorneo = (payload: {
  nombre: string;
  modalidad: string;
  meta_carambolas: number;
  jugadores_por_grupo: number;
  clasifican_por_grupo: number;
  bolsa_premio: number;
  num_grupos_iniciales: number;
  limite_entradas?: number | null;
}) => campeonatosReq('', 'POST', payload);

export const agregarGrupoTorneo = (
  torneoId: string,
  payload: {
    nombre: string;
    mesa_numero: number | null;
    jugadores: string[];
    jugadores_detalle?: Array<{ nombre: string; meta_carambolas: number }>;
  },
) => campeonatosReq(`/${torneoId}/grupos`, 'POST', payload);

export const editarGrupoTorneo = (
  grupoId: string,
  payload: {
    nombre: string;
    mesa_numero: number | null;
    jugadores: string[];
    jugadores_detalle?: Array<{ nombre: string; meta_carambolas: number }>;
  },
) => campeonatosReq(`/grupos/${grupoId}`, 'PUT', payload);

export const eliminarGrupoTorneo = (grupoId: string) =>
  campeonatosReq(`/grupos/${grupoId}`, 'DELETE');

export const registrarPenaltisGrupo = (
  grupoId: string,
  resultados: Array<{ jugador_id: string; bolas: number }>,
) => campeonatosReq(`/grupos/${grupoId}/penaltis`, 'POST', { resultados });

export const generarPartidasTorneo = (torneoId: string) =>
  campeonatosReq(`/${torneoId}/generar-partidas`, 'POST', {});

export const crearPartidaTorneo = (
  torneoId: string,
  payload: {
    fase: string;
    grupo_id?: string | null;
    ronda_label: string;
    mesa_numero: number | null;
    jugador1_nombre: string;
    jugador2_nombre: string;
    meta_carambolas?: number;
  },
) => campeonatosReq(`/${torneoId}/partidas`, 'POST', payload);

export const generarLlavesTorneo = (torneoId: string) =>
  campeonatosReq(`/${torneoId}/generar-llaves`, 'POST', {});

export const accionPartidaTorneo = (
  partidaId: string,
  accion:
    | 'iniciar'
    | 'punto1'
    | 'punto2'
    | 'restar1'
    | 'restar2'
    | 'entrada1'
    | 'restar_entrada1'
    | 'entrada2'
    | 'restar_entrada2'
    | 'cambiar_set'
    | 'finalizar'
    | 'cambiar_mesa',
  mesa_numero?: number | null,
  delta: number = 1,
) => campeonatosReq(`/partidas/${partidaId}/accion`, 'POST', { accion, mesa_numero, delta });

export const configurarLimiteEntradasTorneo = (torneoId: string, limite_entradas: number | null) =>
  campeonatosReq(`/${torneoId}/limite-entradas`, 'POST', { limite_entradas });

export const configurarPartidaTorneo = (
  partidaId: string,
  payload: {
    puntos1?: number;
    puntos2?: number;
    entradas1?: number;
    entradas2?: number;
    meta1?: number;
    meta2?: number;
    limite_entradas?: number | null;
    sin_limite_entradas?: boolean;
    num_sets?: number;
    set_actual?: number;
    set1_meta1?: number;
    set1_meta2?: number;
    set1_puntos1?: number;
    set1_puntos2?: number;
    set2_meta1?: number;
    set2_meta2?: number;
    set2_puntos1?: number;
    set2_puntos2?: number;
  },
) => campeonatosReq(`/partidas/${partidaId}/configurar`, 'POST', payload);

export const fetchSmartTV = () => campeonatosReq('/tv');

export const cambiarVistaTV = (torneoId: string, vista: 'grupos' | 'llaves') =>
  campeonatosReq(`/${torneoId}/vista-tv`, 'POST', { vista });

export const cambiarCarruselTV = (torneoId: string, activo: boolean) =>
  campeonatosReq(`/${torneoId}/carrusel-tv`, 'POST', { activo });
