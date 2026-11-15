'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Package,
  AlertTriangle,
  Plus,
  Minus,
  Search,
  Beer,
  Wine,
  Coffee,
  Cookie,
  TrendingUp,
  DollarSign,
  Layers,
  CheckCircle2,
  X,
  Save,
  Trash2,
  Edit,
  Eye,
  EyeOff,
  Building2,
  ChevronDown,
  Check,
  Tag,
  Phone,
  User,
  Pencil,
  History,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw,
} from 'lucide-react';
import {
  fetchProductos,
  guardarProducto,
  actualizarProductoApi,
  eliminarProductoApi,
  ajustarStockProducto,
  fetchMovimientosInventario,
  revertirMovimientoInventarioApi,
  fetchCategorias,
  crearCategoriaApi,
  actualizarCategoriaApi,
  eliminarCategoriaApi,
  fetchProveedores,
  crearProveedorApi,
  actualizarProveedorApi,
  eliminarProveedorApi,
} from '@/lib/api';

export interface MovimientoInventarioItem {
  id: string;
  producto_id: string;
  producto_nombre: string;
  categoria_nombre?: string;
  proveedor?: string;
  tipo: string;
  cantidad: number;
  stock_anterior: number;
  stock_nuevo: number;
  motivo?: string;
  costo_unitario?: number;
  costo_total?: number;
  metodo_pago?: string;
  registrar_egreso?: boolean;
  movimiento_caja_id?: string | null;
  creado_el: string;
}

export interface ProductoInventario {
  id: string;
  categoria_id?: string;
  codigo_barras?: string;
  nombre: string;
  descripcion?: string;
  categoria_nombre: string;
  precio_venta: number;
  precio_costo: number;
  stock_actual: number;
  stock_minimo: number;
  proveedor?: string;
  activo?: boolean;
}

export interface CategoriaItem {
  id: string;
  nombre: string;
  icono?: string;
  color?: string;
  orden?: number;
  total_productos?: number;
}

export interface ProveedorItem {
  id: string;
  nombre: string;
  contacto?: string | null;
  telefono?: string | null;
  total_productos?: number;
}

const CATEGORIAS_DEFAULT: CategoriaItem[] = [
  { id: 'cat-1', nombre: 'Cervezas', icono: 'beer', color: '#D97706' },
  { id: 'cat-2', nombre: 'Licores', icono: 'wine', color: '#E11D48' },
  { id: 'cat-3', nombre: 'Bebidas', icono: 'coffee', color: '#0284C7' },
  { id: 'cat-4', nombre: 'Snacks', icono: 'cookie', color: '#EA580C' },
];

const PROVEEDORES_DEFAULT: ProveedorItem[] = [
  { id: 'prov-1', nombre: 'Bavaria S.A.', contacto: 'Preventista Bavaria', telefono: '3001112233' },
  { id: 'prov-2', nombre: 'FLA Distribuidor', contacto: 'Distribuidora Licores', telefono: '3102223344' },
  { id: 'prov-3', nombre: 'Postobón / FEMSA', contacto: 'Ruta Bebidas', telefono: '3153334455' },
  { id: 'prov-4', nombre: 'Snacks & Cocina Local', contacto: 'Despacho Interno', telefono: '3204445566' },
];

function capitalizarNombre(texto?: string | null): string {
  if (!texto) return '';
  return texto
    .trim()
    .split(/\s+/)
    .map((p) => {
      if (p.length > 1 && p === p.toUpperCase()) return p;
      return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    })
    .join(' ');
}

export default function ViewInventario() {
  const [productos, setProductos] = useState<ProductoInventario[]>([]);
  const [categorias, setCategorias] = useState<CategoriaItem[]>(CATEGORIAS_DEFAULT);
  const [proveedores, setProveedores] = useState<ProveedorItem[]>(PROVEEDORES_DEFAULT);
  const [cargando, setCargando] = useState<boolean>(true);
  const [busqueda, setBusqueda] = useState<string>('');
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>('Todos');
  const [soloBajoStock, setSoloBajoStock] = useState<boolean>(false);
  const [mostrarInactivos, setMostrarInactivos] = useState<boolean>(false);

  // Dropdowns personalizados dentro de Nuevo / Editar Producto
  const [menuCatAbierto, setMenuCatAbierto] = useState<boolean>(false);
  const [menuProvAbierto, setMenuProvAbierto] = useState<boolean>(false);
  const [menuCatEditarAbierto, setMenuCatEditarAbierto] = useState<boolean>(false);
  const [menuProvEditarAbierto, setMenuProvEditarAbierto] = useState<boolean>(false);

  // Modal para Crear Nuevo Producto
  const [modalCrear, setModalCrear] = useState<boolean>(false);
  const [errorFormProducto, setErrorFormProducto] = useState<string>('');
  const [nuevoProd, setNuevoProd] = useState<{
    nombre: string;
    categoria_nombre: string;
    precio_venta: number;
    precio_costo: number;
    stock_actual: number;
    stock_minimo: number;
    proveedor: string;
    activo: boolean;
  }>({
    nombre: '',
    categoria_nombre: 'Cervezas',
    precio_venta: 6000,
    precio_costo: 3200,
    stock_actual: 24,
    stock_minimo: 12,
    proveedor: 'Bavaria S.A.',
    activo: true,
  });

  // Modal para Editar producto
  const [modalEditar, setModalEditar] = useState<{
    abierto: boolean;
    producto: ProductoInventario | null;
    nombre: string;
    categoria_nombre: string;
    proveedor: string;
    precio_venta: number;
    precio_costo: number;
    stock_actual: number;
    stock_minimo: number;
    activo: boolean;
  }>({
    abierto: false,
    producto: null,
    nombre: '',
    categoria_nombre: '',
    proveedor: '',
    precio_venta: 0,
    precio_costo: 0,
    stock_actual: 0,
    stock_minimo: 10,
    activo: true,
  });

  // Modal de confirmación para eliminar producto
  const [modalEliminar, setModalEliminar] = useState<{
    abierto: boolean;
    producto: ProductoInventario | null;
  }>({
    abierto: false,
    producto: null,
  });

  // =====================================================================
  // ESTADOS PARA MODAL DE CATEGORÍAS
  // =====================================================================
  const [modalCategorias, setModalCategorias] = useState<boolean>(false);
  const [catEditando, setCatEditando] = useState<CategoriaItem | null>(null);
  const [catNombre, setCatNombre] = useState<string>('');
  const [catError, setCatError] = useState<string>('');
  const [guardandoCat, setGuardandoCat] = useState<boolean>(false);

  // =====================================================================
  // ESTADOS PARA MODAL DE PROVEEDORES
  // =====================================================================
  const [modalProveedores, setModalProveedores] = useState<boolean>(false);
  const [provEditando, setProvEditando] = useState<ProveedorItem | null>(null);
  const [provNombre, setProvNombre] = useState<string>('');
  const [provContacto, setProvContacto] = useState<string>('');
  const [provTelefono, setProvTelefono] = useState<string>('');
  const [provError, setProvError] = useState<string>('');
  const [guardandoProv, setGuardandoProv] = useState<boolean>(false);

  // =====================================================================
  // ESTADOS PARA MODAL DE ENTRADA DE STOCK Y KARDEX DE MOVIMIENTOS
  // =====================================================================
  const [modalEntrada, setModalEntrada] = useState<{
    abierto: boolean;
    producto: ProductoInventario | null;
    modo: 'entrada' | 'correccion';
    cantidad: number;
    precio_costo: number;
    costo_total: number;
    registrar_egreso: boolean;
    metodo_pago: 'efectivo' | 'transferencia' | 'nequi';
    proveedor: string;
    motivo: string;
    guardando: boolean;
    error: string;
  }>({
    abierto: false,
    producto: null,
    modo: 'entrada',
    cantidad: 0,
    precio_costo: 0,
    costo_total: 0,
    registrar_egreso: true,
    metodo_pago: 'efectivo',
    proveedor: '',
    motivo: 'Llegada de pedido',
    guardando: false,
    error: '',
  });

  const [modalMovimientos, setModalMovimientos] = useState<boolean>(false);
  const [movimientos, setMovimientos] = useState<MovimientoInventarioItem[]>([]);
  const [cargandoMovimientos, setCargandoMovimientos] = useState<boolean>(false);
  const [filtroMovProdId, setFiltroMovProdId] = useState<string>('');
  const [menuFiltroMovAbierto, setMenuFiltroMovAbierto] = useState<boolean>(false);
  const [busquedaFiltroMov, setBusquedaFiltroMov] = useState<string>('');
  const [menuProvEntradaAbierto, setMenuProvEntradaAbierto] = useState<boolean>(false);
  const [revirtiendoId, setRevirtiendoId] = useState<string>('');

  const cargarMovimientos = async (prodId?: string) => {
    setCargandoMovimientos(true);
    try {
      const res = await fetchMovimientosInventario(prodId || undefined, 80);
      setMovimientos(Array.isArray(res?.movimientos) ? res.movimientos : []);
    } catch {
      setMovimientos([]);
    } finally {
      setCargandoMovimientos(false);
    }
  };

  const abrirModalEntradaStock = (prod: ProductoInventario, cantidadInicial: number = 0) => {
    const costoUnit = Math.max(0, Number(prod.precio_costo || 0));
    const cantIni = Math.max(0, Math.floor(Number(cantidadInicial) || 0));
    setMenuProvEntradaAbierto(false);
    setModalEntrada({
      abierto: true,
      producto: prod,
      modo: 'entrada',
      cantidad: cantIni,
      precio_costo: costoUnit,
      costo_total: cantIni * costoUnit,
      registrar_egreso: true,
      metodo_pago: 'efectivo',
      proveedor: prod.proveedor || proveedores[0]?.nombre || '',
      motivo: 'Llegada de pedido',
      guardando: false,
      error: '',
    });
  };

  const handleConfirmarEntradaStock = async () => {
    if (!modalEntrada.producto) return;
    const cant = Math.max(0, Math.floor(Number(modalEntrada.cantidad) || 0));
    if (cant <= 0) {
      setModalEntrada((prev) => ({
        ...prev,
        error: 'Ingresa la cantidad de unidades que entran o se descuentan (mayor a 0).',
      }));
      return;
    }

    const delta = modalEntrada.modo === 'entrada' ? cant : -cant;
    const tipoMov = modalEntrada.modo === 'entrada' ? 'entrada_compra' : 'ajuste_inventario';
    const costoUnit = Math.max(0, Number(modalEntrada.precio_costo || 0));
    const costoTot =
      modalEntrada.modo === 'entrada' && modalEntrada.registrar_egreso
        ? Math.max(0, Number(modalEntrada.costo_total || 0))
        : 0;
    const motivoFinal =
      modalEntrada.modo === 'entrada'
        ? `${modalEntrada.motivo || 'Llegada de mercancía'}${
            modalEntrada.proveedor ? ` · Prov: ${modalEntrada.proveedor}` : ''
          }`
        : `${modalEntrada.motivo || 'Corrección de inventario'} (-${cant} uds)`;

    setModalEntrada((prev) => ({ ...prev, guardando: true, error: '' }));
    try {
      await ajustarStockProducto(modalEntrada.producto.id, delta, motivoFinal, {
        tipo: tipoMov,
        proveedor: modalEntrada.proveedor || undefined,
        precio_costo: costoUnit,
        costo_total: costoTot,
        registrar_egreso: modalEntrada.modo === 'entrada' ? modalEntrada.registrar_egreso : false,
        metodo_pago: modalEntrada.metodo_pago,
      });
      await cargarTodoInventario();
      notificarActualizacionGlobal();
      setModalEntrada((prev) => ({ ...prev, abierto: false, producto: null, guardando: false }));
    } catch (err: any) {
      setModalEntrada((prev) => ({
        ...prev,
        guardando: false,
        error: err.message || 'Error al registrar el movimiento',
      }));
    }
  };

  const handleRevertirMovimiento = async (mov: MovimientoInventarioItem) => {
    setRevirtiendoId(mov.id);
    try {
      await revertirMovimientoInventarioApi(mov.id);
      await Promise.all([cargarTodoInventario(), cargarMovimientos(filtroMovProdId)]);
      notificarActualizacionGlobal();
    } catch {
      // ignore
    } finally {
      setRevirtiendoId('');
    }
  };

  const cargarTodoInventario = async () => {
    try {
      const [prodRes, catRes, provRes] = await Promise.all([
        fetchProductos(undefined, true).catch(() => null),
        fetchCategorias().catch(() => null),
        fetchProveedores().catch(() => null),
      ]);
      if (Array.isArray(prodRes?.productos)) {
        setProductos(prodRes.productos);
      }
      if (Array.isArray(catRes?.categorias) && catRes.categorias.length > 0) {
        setCategorias(catRes.categorias);
      }
      if (Array.isArray(provRes?.proveedores) && provRes.proveedores.length > 0) {
        setProveedores(provRes.proveedores);
      }
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodoInventario();
    window.addEventListener('billard_chamo_pedidos_actualizados', cargarTodoInventario);
    return () => {
      window.removeEventListener('billard_chamo_pedidos_actualizados', cargarTodoInventario);
    };
  }, []);

  const notificarActualizacionGlobal = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
    }
  };

  // KPIs de inventario de bar
  const kpis = useMemo(() => {
    const activos = productos.filter((p) => p.activo !== false);
    const inactivos = productos.filter((p) => p.activo === false);
    const totalItems = activos.length;
    const totalUnidades = activos.reduce((sum, p) => sum + Number(p.stock_actual || 0), 0);
    const valorCosto = activos.reduce(
      (sum, p) => sum + Number(p.stock_actual || 0) * Number(p.precio_costo || 0),
      0
    );
    const valorVentaProyectado = activos.reduce(
      (sum, p) => sum + Number(p.stock_actual || 0) * Number(p.precio_venta || 0),
      0
    );
    const bajoStock = activos.filter((p) => p.stock_actual <= p.stock_minimo);
    const gananciaEstimada = valorVentaProyectado - valorCosto;

    return {
      totalItems,
      inactivosCount: inactivos.length,
      totalUnidades,
      valorCosto,
      valorVentaProyectado,
      gananciaEstimada,
      bajoStockCount: bajoStock.length,
      bajoStock,
    };
  }, [productos]);

  // Filtros de tabla
  const productosFiltrados = useMemo(() => {
    return productos.filter((p) => {
      if (!mostrarInactivos && p.activo === false) {
        return false;
      }
      if (mostrarInactivos && p.activo !== false) {
        return false;
      }
      if (categoriaFiltro !== 'Todos' && p.categoria_nombre !== categoriaFiltro) {
        return false;
      }
      if (soloBajoStock && p.stock_actual > p.stock_minimo) {
        return false;
      }
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const matchNombre = p.nombre.toLowerCase().includes(q);
        const matchCat = (p.categoria_nombre || '').toLowerCase().includes(q);
        const matchProv = (p.proveedor || '').toLowerCase().includes(q);
        const matchCod = (p.codigo_barras || '').toLowerCase().includes(q);
        return matchNombre || matchCat || matchProv || matchCod;
      }
      return true;
    });
  }, [productos, categoriaFiltro, soloBajoStock, mostrarInactivos, busqueda]);

  // Entrada rápida de stock (+6 / +24)
  const handleAjustarStock = async (prodId: string, delta: number) => {
    setProductos((prev) =>
      prev.map((p) => {
        if (p.id === prodId) {
          const nuevoStock = Math.max(0, Number(p.stock_actual) + delta);
          return { ...p, stock_actual: nuevoStock };
        }
        return p;
      })
    );

    try {
      await ajustarStockProducto(prodId, delta, 'reposicion_rapida');
      notificarActualizacionGlobal();
    } catch {}
  };

  // Crear producto
  const handleCrearProducto = async () => {
    const nombreCapitalizado = capitalizarNombre(nuevoProd.nombre);
    if (!nombreCapitalizado) {
      setErrorFormProducto('Ingresa el nombre del producto.');
      return;
    }
    setErrorFormProducto('');

    const payload = {
      nombre: nombreCapitalizado,
      categoria_nombre: capitalizarNombre(nuevoProd.categoria_nombre) || categorias[0]?.nombre || 'Cervezas',
      precio_venta: Number(nuevoProd.precio_venta) || 0,
      precio_costo: Number(nuevoProd.precio_costo) || 0,
      stock_actual: Number(nuevoProd.stock_actual) || 0,
      stock_minimo: Number(nuevoProd.stock_minimo) || 10,
      proveedor: capitalizarNombre(nuevoProd.proveedor) || undefined,
      activo: nuevoProd.activo,
    };

    try {
      const res = await guardarProducto(payload);
      if (res?.producto) {
        setProductos((prev) => [res.producto, ...prev]);
      } else {
        await cargarTodoInventario();
      }
      setModalCrear(false);
      setNuevoProd({
        nombre: '',
        categoria_nombre: categorias[0]?.nombre || 'Cervezas',
        precio_venta: 6000,
        precio_costo: 3200,
        stock_actual: 24,
        stock_minimo: 12,
        proveedor: proveedores[0]?.nombre || '',
        activo: true,
      });
      notificarActualizacionGlobal();
    } catch (err: any) {
      setErrorFormProducto(err.message || 'No se pudo guardar el producto');
    }
  };

  // Abrir modal de edición
  const handleAbrirEdicion = (prod: ProductoInventario) => {
    setMenuCatEditarAbierto(false);
    setMenuProvEditarAbierto(false);
    setModalEditar({
      abierto: true,
      producto: prod,
      nombre: prod.nombre,
      categoria_nombre: prod.categoria_nombre || categorias[0]?.nombre || 'Cervezas',
      proveedor: prod.proveedor || '',
      precio_venta: Number(prod.precio_venta),
      precio_costo: Number(prod.precio_costo),
      stock_actual: Number(prod.stock_actual),
      stock_minimo: Number(prod.stock_minimo),
      activo: prod.activo !== false,
    });
  };

  // Guardar edición
  const handleGuardarEdicion = async () => {
    const nombreCap = capitalizarNombre(modalEditar.nombre);
    if (!modalEditar.producto || !nombreCap) return;
    const prodId = modalEditar.producto.id;

    const actualizados: ProductoInventario = {
      ...modalEditar.producto,
      nombre: nombreCap,
      categoria_nombre: capitalizarNombre(modalEditar.categoria_nombre),
      proveedor: capitalizarNombre(modalEditar.proveedor) || undefined,
      precio_venta: Number(modalEditar.precio_venta),
      precio_costo: Number(modalEditar.precio_costo),
      stock_actual: Number(modalEditar.stock_actual),
      stock_minimo: Number(modalEditar.stock_minimo),
      activo: modalEditar.activo,
    };

    setProductos((prev) => prev.map((p) => (p.id === prodId ? actualizados : p)));
    setModalEditar({
      abierto: false,
      producto: null,
      nombre: '',
      categoria_nombre: '',
      proveedor: '',
      precio_venta: 0,
      precio_costo: 0,
      stock_actual: 0,
      stock_minimo: 10,
      activo: true,
    });

    try {
      await actualizarProductoApi(prodId, {
        nombre: actualizados.nombre,
        categoria_nombre: actualizados.categoria_nombre,
        proveedor: actualizados.proveedor,
        precio_venta: actualizados.precio_venta,
        precio_costo: actualizados.precio_costo,
        stock_actual: actualizados.stock_actual,
        stock_minimo: actualizados.stock_minimo,
        activo: actualizados.activo,
      });
      notificarActualizacionGlobal();
    } catch {}
  };

  // Confirmar eliminación de producto
  const handleConfirmarEliminacion = async () => {
    const prod = modalEliminar.producto;
    if (!prod) return;

    setProductos((prev) => prev.filter((p) => p.id !== prod.id));
    setModalEliminar({ abierto: false, producto: null });

    if (modalEditar.abierto && modalEditar.producto?.id === prod.id) {
      setModalEditar({
        abierto: false,
        producto: null,
        nombre: '',
        categoria_nombre: '',
        proveedor: '',
        precio_venta: 0,
        precio_costo: 0,
        stock_actual: 0,
        stock_minimo: 10,
        activo: true,
      });
    }

    try {
      await eliminarProductoApi(prod.id);
      notificarActualizacionGlobal();
    } catch {}
  };

  // =====================================================================
  // HANDLERS: CATEGORÍAS
  // =====================================================================
  const handleGuardarCategoria = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = capitalizarNombre(catNombre);
    if (!limpio) {
      setCatError('Escribe el nombre de la categoría.');
      return;
    }
    setGuardandoCat(true);
    setCatError('');
    try {
      if (catEditando) {
        await actualizarCategoriaApi(catEditando.id, { nombre: limpio });
      } else {
        const res = await crearCategoriaApi({ nombre: limpio });
        const nombreCreado = res?.categoria?.nombre || limpio;
        if (modalCrear) {
          setNuevoProd((prev) => ({ ...prev, categoria_nombre: nombreCreado }));
        }
        if (modalEditar.abierto) {
          setModalEditar((prev) => ({ ...prev, categoria_nombre: nombreCreado }));
        }
      }
      setCatNombre('');
      setCatEditando(null);
      await cargarTodoInventario();
      notificarActualizacionGlobal();
    } catch (err: any) {
      setCatError(err.message || 'Error al guardar categoría');
    } finally {
      setGuardandoCat(false);
    }
  };

  const handleEliminarCategoria = async (cat: CategoriaItem) => {
    setCatError('');
    try {
      await eliminarCategoriaApi(cat.id);
      if (categoriaFiltro === cat.nombre) setCategoriaFiltro('Todos');
      await cargarTodoInventario();
      notificarActualizacionGlobal();
    } catch (err: any) {
      setCatError(err.message || 'No se pudo eliminar la categoría');
    }
  };

  // =====================================================================
  // HANDLERS: PROVEEDORES
  // =====================================================================
  const handleGuardarProveedor = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = capitalizarNombre(provNombre);
    if (!limpio) {
      setProvError('Escribe el nombre del proveedor.');
      return;
    }
    const contactoCap = capitalizarNombre(provContacto) || undefined;
    setGuardandoProv(true);
    setProvError('');
    try {
      if (provEditando) {
        await actualizarProveedorApi(provEditando.id, {
          nombre: limpio,
          contacto: contactoCap,
          telefono: provTelefono.trim() || undefined,
        });
      } else {
        const res = await crearProveedorApi({
          nombre: limpio,
          contacto: contactoCap,
          telefono: provTelefono.trim() || undefined,
        });
        const nombreCreado = res?.proveedor?.nombre || limpio;
        if (modalCrear) {
          setNuevoProd((prev) => ({ ...prev, proveedor: nombreCreado }));
        }
        if (modalEditar.abierto) {
          setModalEditar((prev) => ({ ...prev, proveedor: nombreCreado }));
        }
      }
      setProvNombre('');
      setProvContacto('');
      setProvTelefono('');
      setProvEditando(null);
      await cargarTodoInventario();
      notificarActualizacionGlobal();
    } catch (err: any) {
      setProvError(err.message || 'Error al guardar proveedor');
    } finally {
      setGuardandoProv(false);
    }
  };

  const handleEliminarProveedor = async (prov: ProveedorItem) => {
    setProvError('');
    try {
      await eliminarProveedorApi(prov.id);
      await cargarTodoInventario();
      notificarActualizacionGlobal();
    } catch (err: any) {
      setProvError(err.message || 'No se pudo eliminar el proveedor');
    }
  };

  const getIconoCategoria = (cat: string) => {
    const n = (cat || '').toLowerCase();
    if (n.includes('cerveza')) return <Beer className="w-4 h-4 text-amber-600" />;
    if (n.includes('licor') || n.includes('ron') || n.includes('whisky') || n.includes('botella'))
      return <Wine className="w-4 h-4 text-rose-600" />;
    if (n.includes('bebida') || n.includes('gaseosa') || n.includes('agua') || n.includes('cafe'))
      return <Coffee className="w-4 h-4 text-sky-600" />;
    if (n.includes('snack') || n.includes('comida') || n.includes('mecato'))
      return <Cookie className="w-4 h-4 text-orange-600" />;
    return <Package className="w-4 h-4 text-emerald-700" />;
  };

  const nombresCategoriasFiltro = useMemo(() => {
    const base = categorias.map((c) => c.nombre);
    return ['Todos', ...Array.from(new Set(base))];
  }, [categorias]);

  return (
    <div className="w-full pb-12 space-y-6">
      {/* ================= 1. CABECERA Y KPIS SUPERIORES ================= */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* KPI 1: Total Artículos y Unidades */}
        <div
          onClick={() => setMostrarInactivos(false)}
          className={`cursor-pointer rounded-2xl border shadow-2xs p-4 flex items-center justify-between hover:shadow-xs transition-all ${
            !mostrarInactivos ? 'bg-white border-slate-200/90' : 'bg-slate-50 border-slate-200 opacity-75'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-slate-700" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500 block">Total en Catálogo</span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 tracking-tight">
                  {kpis.totalItems} activos
                </span>
                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                  {kpis.totalUnidades} uds
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* KPI 2: Alertas de Stock Bajo */}
        <div
          onClick={() => {
            setMostrarInactivos(false);
            setSoloBajoStock(!soloBajoStock);
          }}
          className={`cursor-pointer rounded-2xl border shadow-2xs p-4 flex items-center justify-between transition-all ${
            kpis.bajoStockCount > 0
              ? 'bg-rose-50/70 border-rose-200 hover:border-rose-300'
              : 'bg-white border-slate-200/90'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                kpis.bajoStockCount > 0
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-100 text-[#184A35]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500 block">
                Stock Bajo / Reposición
              </span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span
                  className={`text-xl font-bold font-mono tracking-tight ${
                    kpis.bajoStockCount > 0 ? 'text-rose-700' : 'text-[#184A35]'
                  }`}
                >
                  {kpis.bajoStockCount} alertas
                </span>
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                    soloBajoStock
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {soloBajoStock ? 'Filtro Activo' : 'Ver cuáles'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* KPI 3: Valoración al Costo */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 flex items-center justify-between hover:shadow-xs transition-all">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <DollarSign className="w-5 h-5 text-indigo-700" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500 block">Inversión en Bodega</span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-xl font-bold font-mono text-slate-900 tracking-tight">
                  ${kpis.valorCosto.toLocaleString('es-CO')}
                </span>
              </div>
              <span className="text-[10.5px] text-slate-400 block mt-0.5">Costo total inventario</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Proyección en Venta */}
        <div className="bg-white rounded-2xl border border-emerald-200/90 shadow-2xs p-4 flex items-center justify-between hover:shadow-xs transition-all bg-gradient-to-br from-white to-emerald-50/30">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#184A35] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 text-[#184A35]" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500 block">Proyección en Barra</span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-xl font-bold font-mono text-[#184A35] tracking-tight">
                  ${kpis.valorVentaProyectado.toLocaleString('es-CO')}
                </span>
              </div>
              <span className="text-[10.5px] font-semibold text-emerald-800 block mt-0.5">
                Margen est.: +${kpis.gananciaEstimada.toLocaleString('es-CO')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. BARRA DE HERRAMIENTAS Y FILTROS ================= */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 flex flex-col lg:flex-row items-center justify-between gap-4">
        {/* Pestañas de categorías + Alerta Stock + Inhabilitados */}
        <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
          {nombresCategoriasFiltro.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoriaFiltro(cat);
                setSoloBajoStock(false);
                setMostrarInactivos(false);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                categoriaFiltro === cat && !soloBajoStock && !mostrarInactivos
                  ? 'bg-[#184A35] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              {cat}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setSoloBajoStock(!soloBajoStock);
              setMostrarInactivos(false);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              soloBajoStock && !mostrarInactivos
                ? 'bg-rose-600 text-white shadow-2xs'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Stock Crítico ({kpis.bajoStockCount})</span>
          </button>

          {kpis.inactivosCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setMostrarInactivos(!mostrarInactivos);
                setSoloBajoStock(false);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                mostrarInactivos
                  ? 'bg-slate-800 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Inhabilitados ({kpis.inactivosCount})</span>
            </button>
          )}
        </div>

        {/* Buscador + Botones de Categorías, Proveedores y Nuevo Producto */}
        <div className="flex items-center gap-2.5 flex-wrap w-full lg:w-auto justify-end">
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar producto o proveedor..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#184A35] text-slate-800 placeholder-slate-400"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setFiltroMovProdId('');
              setModalMovimientos(true);
              cargarMovimientos('');
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/90 text-[#28353E] border border-slate-200 text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
            title="Ver historial de entradas, ajustes y salidas de inventario"
          >
            <History className="w-3.5 h-3.5 text-[#184A35]" />
            <span>Movimientos</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCatEditando(null);
              setCatNombre('');
              setCatError('');
              setModalCategorias(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/90 text-[#28353E] border border-slate-200 text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
            title="Crear, editar o eliminar categorías"
          >
            <Tag className="w-3.5 h-3.5 text-[#184A35]" />
            <span>Categorías ({categorias.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProvEditando(null);
              setProvNombre('');
              setProvContacto('');
              setProvTelefono('');
              setProvError('');
              setModalProveedores(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/90 text-[#28353E] border border-slate-200 text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
            title="Crear, editar o eliminar proveedores"
          >
            <Building2 className="w-3.5 h-3.5 text-[#184A35]" />
            <span>Proveedores ({proveedores.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setErrorFormProducto('');
              setMenuCatAbierto(false);
              setMenuProvAbierto(false);
              setNuevoProd((prev) => ({
                ...prev,
                categoria_nombre: prev.categoria_nombre || categorias[0]?.nombre || 'Cervezas',
                proveedor: prev.proveedor || proveedores[0]?.nombre || '',
              }));
              setModalCrear(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white text-xs font-bold flex items-center gap-2 transition-all shadow-sm active:scale-95 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Producto</span>
          </button>
        </div>
      </section>

      {/* ================= 3. TABLA DE EXISTENCIAS ================= */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-4">Producto & Categoría</th>
                <th className="py-3.5 px-4 font-mono">P. Costo</th>
                <th className="py-3.5 px-4 font-mono">P. Venta</th>
                <th className="py-3.5 px-4">Margen Bruto</th>
                <th className="py-3.5 px-4">Stock en Barra</th>
                <th className="py-3.5 px-4">Estado</th>
                <th className="py-3.5 px-4 text-right">Entrada Rápida</th>
                <th className="py-3.5 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {productosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Package className="w-10 h-10 stroke-1 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-600">No se encontraron productos</p>
                    <p className="text-xs text-slate-400 mt-0.5">Intenta con otro término de búsqueda o categoría</p>
                  </td>
                </tr>
              ) : (
                productosFiltrados.map((prod) => {
                  const esInactivo = prod.activo === false;
                  const esCritico = prod.stock_actual <= prod.stock_minimo;
                  const porcentajeStock = Math.min(
                    100,
                    Math.round((prod.stock_actual / Math.max(1, prod.stock_minimo * 2)) * 100)
                  );
                  const margenPesos = Number(prod.precio_venta) - Number(prod.precio_costo);
                  const margenPorc = Number(prod.precio_costo)
                    ? Math.round((margenPesos / Number(prod.precio_costo)) * 100)
                    : 100;

                  return (
                    <tr
                      key={prod.id}
                      className={`transition-colors group ${
                        esInactivo
                          ? 'bg-slate-50/80 opacity-60 hover:opacity-100'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Producto */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                              esInactivo
                                ? 'bg-slate-200 text-slate-400'
                                : 'bg-slate-100 group-hover:bg-emerald-50 text-slate-600 group-hover:text-[#184A35]'
                            }`}
                          >
                            {getIconoCategoria(prod.categoria_nombre)}
                          </div>
                          <div>
                            <span
                              className={`font-bold block text-xs ${
                                esInactivo ? 'line-through text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {prod.nombre}
                            </span>
                            <div className="flex items-center flex-wrap gap-2 mt-0.5">
                              <span className="text-[10.5px] font-semibold text-slate-500">
                                {prod.categoria_nombre}
                              </span>
                              {prod.proveedor && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                  <Building2 className="w-2.5 h-2.5 text-slate-400" />
                                  {prod.proveedor}
                                </span>
                              )}
                              {prod.codigo_barras && (
                                <span className="font-mono text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded">
                                  {prod.codigo_barras}
                                </span>
                              )}
                              {esInactivo && (
                                <span className="text-[9.5px] font-bold text-slate-600 bg-slate-200 px-1.5 py-0.2 rounded">
                                  Inhabilitado
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Costo */}
                      <td className="py-3 px-4 font-mono font-medium text-slate-500">
                        ${Number(prod.precio_costo).toLocaleString('es-CO')}
                      </td>

                      {/* Venta */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        ${Number(prod.precio_venta).toLocaleString('es-CO')}
                      </td>

                      {/* Margen */}
                      <td className="py-3 px-4">
                        <span className="font-mono text-xs font-bold text-[#184A35] block">
                          +${margenPesos.toLocaleString('es-CO')}
                        </span>
                        <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold">
                          {margenPorc}% ganancia
                        </span>
                      </td>

                      {/* Nivel de Stock con barra */}
                      <td className="py-3 px-4 w-44">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span
                            className={`font-mono font-black text-sm ${
                              esCritico ? 'text-rose-600' : 'text-slate-900'
                            }`}
                          >
                            {prod.stock_actual} uds
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            mín: {prod.stock_minimo}
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              esCritico
                                ? 'bg-rose-500'
                                : porcentajeStock < 60
                                ? 'bg-amber-500'
                                : 'bg-[#184A35]'
                            }`}
                            style={{ width: `${porcentajeStock}%` }}
                          />
                        </div>
                      </td>

                      {/* Estado */}
                      <td className="py-3 px-4">
                        {esInactivo ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-slate-200 text-slate-700">
                            <EyeOff className="w-3 h-3" />
                            Inactivo
                          </span>
                        ) : esCritico ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            Pedir Stock
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-emerald-50 text-[#184A35] border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-[#184A35]" />
                            Disponible
                          </span>
                        )}
                      </td>

                      {/* Entrada Rápida de Stock (Abre confirmación visual para no registrar de más) */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => abrirModalEntradaStock(prod, 6)}
                            title="Preparar entrada de +6 unidades"
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-[#184A35] hover:text-white font-mono text-xs font-bold text-slate-700 transition-colors shadow-2xs cursor-pointer"
                          >
                            +6
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirModalEntradaStock(prod, 24)}
                            title="Preparar entrada de +24 unidades (Canasta/Caja)"
                            className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-[#184A35] hover:text-white font-mono text-xs font-bold text-[#184A35] transition-colors shadow-2xs border border-emerald-200/60 cursor-pointer"
                          >
                            +24
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirModalEntradaStock(prod, 0)}
                            title="Registrar llegada de mercancía o corregir conteo"
                            className="px-2.5 py-1 rounded-lg bg-[#28353E] hover:bg-[#184A35] text-white text-[11px] font-bold flex items-center gap-1 transition-colors shadow-2xs cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Surtir</span>
                          </button>
                        </div>
                      </td>

                      {/* Acciones */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAbrirEdicion(prod)}
                            className="p-1.5 rounded-xl border border-slate-200 hover:border-[#184A35] bg-white hover:bg-emerald-50/50 text-slate-600 hover:text-[#184A35] flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer"
                            title="Editar producto o inhabilitar"
                          >
                            <Edit className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setModalEliminar({ abierto: true, producto: prod })}
                            className="p-1.5 rounded-xl border border-rose-200 hover:border-rose-300 bg-rose-50/50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer"
                            title="Eliminar producto del catálogo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 4. MODAL: NUEVO PRODUCTO CON MENÚS PERSONALIZADOS Y BOTÓN '+' AL LADO    */}
      {/* ========================================================================= */}
      {modalCrear && (
        <div
          className="overlay show"
          style={{ zIndex: 75 }}
          onClick={() => setModalCrear(false)}
        >
          <div
            className="modal"
            style={{ width: 'min(580px, 94vw)', overflow: 'visible' }}
            onClick={(e) => {
              e.stopPropagation();
              setMenuCatAbierto(false);
              setMenuProvAbierto(false);
            }}
          >
            {/* Header */}
            <div className="m-head" style={{ padding: '16px 22px' }}>
              <div
                className="c-num"
                style={{
                  background: '#184A35',
                  color: '#fff',
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900,
                  fontSize: '14px',
                }}
              >
                +
              </div>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: 'var(--c900)' }}>
                  Nuevo Producto para Barra
                </h3>
                <p style={{ fontSize: '11.5px', color: 'var(--c400)', margin: 0 }}>
                  Registra un producto en el inventario del billar club
                </p>
              </div>
              <button
                type="button"
                className="x"
                onClick={() => setModalCrear(false)}
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cuerpo del Modal */}
            <div className="m-body" style={{ padding: '18px 22px', gap: '16px', overflow: 'visible' }}>
              {errorFormProducto && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {errorFormProducto}
                </div>
              )}

              {/* Paso 1: Información Básica */}
              <div>
                <div className="step" style={{ marginBottom: '8px' }}>
                  <i>1</i> Información del Producto
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                      Nombre del Producto *
                    </label>
                    <input
                      type="text"
                      value={nuevoProd.nombre}
                      onChange={(e) => setNuevoProd((prev) => ({ ...prev, nombre: e.target.value }))}
                      placeholder="Ej: Cerveza Heineken 330ml, Tequila Don Julio..."
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        fontSize: '12.5px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--line)',
                        background: 'var(--surface)',
                        color: 'var(--c900)',
                        outline: 'none',
                      }}
                      autoFocus
                    />
                  </div>

                  {/* Categoría y Proveedor con Menú Estilizado + Botón '+' al lado */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    {/* CATEGORÍA */}
                    <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                        Categoría
                      </label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuCatAbierto((v) => !v);
                            setMenuProvAbierto(false);
                          }}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '8px 11px',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            borderRadius: '10px',
                            border: menuCatAbierto ? '1.5px solid #184A35' : '1.5px solid var(--line)',
                            background: '#FFFFFF',
                            color: '#0F172A',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '6px',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '7px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {getIconoCategoria(nuevoProd.categoria_nombre)}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {nuevoProd.categoria_nombre || 'Seleccionar'}
                            </span>
                          </span>
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuCatAbierto(false);
                            setCatEditando(null);
                            setCatNombre('');
                            setCatError('');
                            setModalCategorias(true);
                          }}
                          title="Agregar o gestionar categorías"
                          style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '10px',
                            border: '1.5px solid #184A35',
                            background: '#ECFDF5',
                            color: '#184A35',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>

                      {menuCatAbierto && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 'calc(100% + 5px)',
                            left: 0,
                            right: 0,
                            zIndex: 95,
                            background: '#FFFFFF',
                            borderRadius: '12px',
                            border: '1px solid #CBD5E1',
                            boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                            padding: '5px',
                            maxHeight: '210px',
                            overflowY: 'auto',
                          }}
                        >
                          {categorias.map((c) => {
                            const sel = nuevoProd.categoria_nombre === c.nombre;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setNuevoProd((prev) => ({ ...prev, categoria_nombre: c.nombre }));
                                  setMenuCatAbierto(false);
                                }}
                                style={{
                                  width: '100%',
                                  padding: '8px 10px',
                                  borderRadius: '8px',
                                  border: 'none',
                                  background: sel ? '#28353E' : 'transparent',
                                  color: sel ? '#FFFFFF' : '#1E293B',
                                  fontSize: '12px',
                                  fontWeight: sel ? 800 : 600,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                              >
                                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  {getIconoCategoria(c.nombre)}
                                  <span>{c.nombre}</span>
                                </span>
                                {sel && <Check className="w-3.5 h-3.5 text-emerald-300" />}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => {
                              setMenuCatAbierto(false);
                              setCatEditando(null);
                              setCatNombre('');
                              setCatError('');
                              setModalCategorias(true);
                            }}
                            style={{
                              width: '100%',
                              marginTop: '4px',
                              padding: '7px 10px',
                              borderRadius: '8px',
                              border: '1px dashed #184A35',
                              background: '#F0FDF4',
                              color: '#184A35',
                              fontSize: '11.5px',
                              fontWeight: 800,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '5px',
                              cursor: 'pointer',
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Nueva / Editar categorías</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* PROVEEDOR */}
                    <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                        Proveedor
                      </label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuProvAbierto((v) => !v);
                            setMenuCatAbierto(false);
                          }}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '8px 11px',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            borderRadius: '10px',
                            border: menuProvAbierto ? '1.5px solid #184A35' : '1.5px solid var(--line)',
                            background: '#FFFFFF',
                            color: '#0F172A',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '6px',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '7px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {nuevoProd.proveedor || 'Seleccionar proveedor'}
                            </span>
                          </span>
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuProvAbierto(false);
                            setProvEditando(null);
                            setProvNombre('');
                            setProvContacto('');
                            setProvTelefono('');
                            setProvError('');
                            setModalProveedores(true);
                          }}
                          title="Agregar o gestionar proveedores"
                          style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '10px',
                            border: '1.5px solid #184A35',
                            background: '#ECFDF5',
                            color: '#184A35',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>

                      {menuProvAbierto && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 'calc(100% + 5px)',
                            left: 0,
                            right: 0,
                            zIndex: 95,
                            background: '#FFFFFF',
                            borderRadius: '12px',
                            border: '1px solid #CBD5E1',
                            boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                            padding: '5px',
                            maxHeight: '210px',
                            overflowY: 'auto',
                          }}
                        >
                          {proveedores.map((pr) => {
                            const sel = nuevoProd.proveedor === pr.nombre;
                            return (
                              <button
                                key={pr.id}
                                type="button"
                                onClick={() => {
                                  setNuevoProd((prev) => ({ ...prev, proveedor: pr.nombre }));
                                  setMenuProvAbierto(false);
                                }}
                                style={{
                                  width: '100%',
                                  padding: '8px 10px',
                                  borderRadius: '8px',
                                  border: 'none',
                                  background: sel ? '#28353E' : 'transparent',
                                  color: sel ? '#FFFFFF' : '#1E293B',
                                  fontSize: '12px',
                                  fontWeight: sel ? 800 : 600,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {pr.nombre}
                                </span>
                                {sel && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => {
                              setMenuProvAbierto(false);
                              setProvEditando(null);
                              setProvNombre('');
                              setProvContacto('');
                              setProvTelefono('');
                              setProvError('');
                              setModalProveedores(true);
                            }}
                            style={{
                              width: '100%',
                              marginTop: '4px',
                              padding: '7px 10px',
                              borderRadius: '8px',
                              border: '1px dashed #184A35',
                              background: '#F0FDF4',
                              color: '#184A35',
                              fontSize: '11.5px',
                              fontWeight: 800,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '5px',
                              cursor: 'pointer',
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Nuevo / Editar proveedores</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Paso 2: Precios y Márgenes */}
              <div>
                <div className="step" style={{ marginBottom: '8px' }}>
                  <i>2</i> Precios y Ganancia
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '10px',
                    padding: '12px',
                    borderRadius: '12px',
                    background: 'var(--soft)',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div>
                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--c400)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                      Precio Costo (COP)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', background: '#fff', border: '1px solid var(--line)', borderRadius: '8px', padding: '6px 10px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c400)', marginRight: '4px' }}>$</span>
                      <input
                        type="number"
                        min={0}
                        value={nuevoProd.precio_costo}
                        onKeyDown={(e) => {
                          if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                        }}
                        onChange={(e) =>
                          setNuevoProd((prev) => ({
                            ...prev,
                            precio_costo: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                          }))
                        }
                        style={{
                          width: '100%',
                          border: 'none',
                          outline: 'none',
                          fontSize: '14px',
                          fontWeight: 700,
                          fontFamily: 'JetBrains Mono, monospace',
                          color: 'var(--c800)',
                          background: 'transparent',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: '#184A35', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                      Precio Venta Barra (COP) *
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', background: '#fff', border: '2px solid #184A35', borderRadius: '8px', padding: '6px 10px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 800, color: '#184A35', marginRight: '4px' }}>$</span>
                      <input
                        type="number"
                        min={0}
                        value={nuevoProd.precio_venta}
                        onKeyDown={(e) => {
                          if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                        }}
                        onChange={(e) =>
                          setNuevoProd((prev) => ({
                            ...prev,
                            precio_venta: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                          }))
                        }
                        style={{
                          width: '100%',
                          border: 'none',
                          outline: 'none',
                          fontSize: '15px',
                          fontWeight: 800,
                          fontFamily: 'JetBrains Mono, monospace',
                          color: 'var(--c900)',
                          background: 'transparent',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Paso 3: Existencias */}
              <div>
                <div className="step" style={{ marginBottom: '8px' }}>
                  <i>3</i> Control de Existencias
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                      Stock Inicial (uds)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={nuevoProd.stock_actual}
                      onKeyDown={(e) => {
                        if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                      }}
                      onChange={(e) =>
                        setNuevoProd((prev) => ({
                          ...prev,
                          stock_actual: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                        }))
                      }
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        fontSize: '13px',
                        fontFamily: 'JetBrains Mono, monospace',
                        fontWeight: 700,
                        borderRadius: '10px',
                        border: '1.5px solid var(--line)',
                        background: 'var(--surface)',
                        color: 'var(--c900)',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                      Mínimo de Alerta
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={nuevoProd.stock_minimo}
                      onKeyDown={(e) => {
                        if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                      }}
                      onChange={(e) =>
                        setNuevoProd((prev) => ({
                          ...prev,
                          stock_minimo: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                        }))
                      }
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        fontSize: '13px',
                        fontFamily: 'JetBrains Mono, monospace',
                        fontWeight: 700,
                        borderRadius: '10px',
                        border: '1.5px solid var(--line)',
                        background: 'var(--surface)',
                        color: 'var(--c900)',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="m-foot" style={{ padding: '14px 22px', borderRadius: '0 0 20px 20px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setModalCrear(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-ok"
                style={{ background: '#184A35' }}
                onClick={handleCrearProducto}
              >
                <Plus className="w-4 h-4" />
                <span>Guardar Producto</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL: EDITAR PRODUCTO CON MENÚS ESTILIZADOS Y BOTÓN '+' AL LADO       */}
      {/* ========================================================================= */}
      {modalEditar.abierto && modalEditar.producto && (
        <div
          className="overlay show"
          style={{ zIndex: 75 }}
          onClick={() =>
            setModalEditar({
              abierto: false,
              producto: null,
              nombre: '',
              categoria_nombre: '',
              proveedor: '',
              precio_venta: 0,
              precio_costo: 0,
              stock_actual: 0,
              stock_minimo: 10,
              activo: true,
            })
          }
        >
          <div
            className="modal"
            style={{ width: 'min(580px, 94vw)', overflow: 'visible' }}
            onClick={(e) => {
              e.stopPropagation();
              setMenuCatEditarAbierto(false);
              setMenuProvEditarAbierto(false);
            }}
          >
            {/* Header */}
            <div className="m-head" style={{ padding: '16px 22px' }}>
              <div
                className="c-num"
                style={{
                  background: modalEditar.activo ? '#184A35' : '#64748B',
                  color: '#fff',
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Edit className="w-4 h-4" />
              </div>
              <div style={{ flex: 1, minWidth: 0, paddingRight: '8px' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: 'var(--c900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {modalEditar.nombre || modalEditar.producto.nombre}
                </h3>
                <p style={{ fontSize: '11.5px', color: 'var(--c400)', margin: 0 }}>
                  Ficha técnica y disponibilidad en la barra
                </p>
              </div>
              <button
                type="button"
                className="x"
                onClick={() =>
                  setModalEditar({
                    abierto: false,
                    producto: null,
                    nombre: '',
                    categoria_nombre: '',
                    proveedor: '',
                    precio_venta: 0,
                    precio_costo: 0,
                    stock_actual: 0,
                    stock_minimo: 10,
                    activo: true,
                  })
                }
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cuerpo del Modal */}
            <div className="m-body" style={{ padding: '18px 22px', gap: '16px', overflow: 'visible' }}>
              {/* Tarjeta de Interruptor Inhabilitar / Habilitar */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: modalEditar.activo ? 'rgba(24, 74, 53, 0.06)' : 'rgba(224, 83, 95, 0.08)',
                  border: `1px solid ${modalEditar.activo ? '#184A35' : 'rgba(224, 83, 95, 0.3)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: modalEditar.activo ? 'rgba(24, 74, 53, 0.15)' : 'rgba(224, 83, 95, 0.15)',
                      color: modalEditar.activo ? '#184A35' : '#E0535F',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {modalEditar.activo ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <b style={{ fontSize: '12px', color: modalEditar.activo ? '#184A35' : '#E0535F', display: 'block' }}>
                      {modalEditar.activo ? 'Producto Habilitado' : 'Producto Inhabilitado'}
                    </b>
                    <span style={{ fontSize: '11px', color: 'var(--c600)', display: 'block' }}>
                      {modalEditar.activo
                        ? 'Visible para pedidos en mesas y mostrador'
                        : 'Oculto de la carta y pedidos'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setModalEditar((prev) => ({ ...prev, activo: !prev.activo }))}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: '1px solid',
                    borderColor: modalEditar.activo ? 'rgba(224, 83, 95, 0.4)' : '#184A35',
                    background: modalEditar.activo ? '#fff' : '#184A35',
                    color: modalEditar.activo ? '#E0535F' : '#fff',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {modalEditar.activo ? 'Inhabilitar' : 'Habilitar'}
                </button>
              </div>

              {/* Nombre */}
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                  Nombre del Producto
                </label>
                <input
                  type="text"
                  value={modalEditar.nombre}
                  onChange={(e) => setModalEditar((prev) => ({ ...prev, nombre: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    fontSize: '13px',
                    fontWeight: 600,
                    borderRadius: '10px',
                    border: '1.5px solid var(--line)',
                    background: 'var(--surface)',
                    color: 'var(--c900)',
                    outline: 'none',
                  }}
                />
              </div>

              {/* Categoría y Proveedor en Editar */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                    Categoría
                  </label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuCatEditarAbierto((v) => !v);
                        setMenuProvEditarAbierto(false);
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '8px 11px',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        borderRadius: '10px',
                        border: menuCatEditarAbierto ? '1.5px solid #184A35' : '1.5px solid var(--line)',
                        background: '#FFFFFF',
                        color: '#0F172A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '7px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {getIconoCategoria(modalEditar.categoria_nombre)}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {modalEditar.categoria_nombre || 'Seleccionar'}
                        </span>
                      </span>
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuCatEditarAbierto(false);
                        setCatEditando(null);
                        setCatNombre('');
                        setCatError('');
                        setModalCategorias(true);
                      }}
                      title="Agregar o gestionar categorías"
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        border: '1.5px solid #184A35',
                        background: '#ECFDF5',
                        color: '#184A35',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>

                  {menuCatEditarAbierto && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 5px)',
                        left: 0,
                        right: 0,
                        zIndex: 95,
                        background: '#FFFFFF',
                        borderRadius: '12px',
                        border: '1px solid #CBD5E1',
                        boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                        padding: '5px',
                        maxHeight: '200px',
                        overflowY: 'auto',
                      }}
                    >
                      {categorias.map((c) => {
                        const sel = modalEditar.categoria_nombre === c.nombre;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setModalEditar((prev) => ({ ...prev, categoria_nombre: c.nombre }));
                              setMenuCatEditarAbierto(false);
                            }}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: 'none',
                              background: sel ? '#28353E' : 'transparent',
                              color: sel ? '#FFFFFF' : '#1E293B',
                              fontSize: '12px',
                              fontWeight: sel ? 800 : 600,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {getIconoCategoria(c.nombre)}
                              <span>{c.nombre}</span>
                            </span>
                            {sel && <Check className="w-3.5 h-3.5 text-emerald-300" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                    Proveedor
                  </label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuProvEditarAbierto((v) => !v);
                        setMenuCatEditarAbierto(false);
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '8px 11px',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        borderRadius: '10px',
                        border: menuProvEditarAbierto ? '1.5px solid #184A35' : '1.5px solid var(--line)',
                        background: '#FFFFFF',
                        color: '#0F172A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '7px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {modalEditar.proveedor || 'Sin proveedor'}
                        </span>
                      </span>
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuProvEditarAbierto(false);
                        setProvEditando(null);
                        setProvNombre('');
                        setProvContacto('');
                        setProvTelefono('');
                        setProvError('');
                        setModalProveedores(true);
                      }}
                      title="Agregar o gestionar proveedores"
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        border: '1.5px solid #184A35',
                        background: '#ECFDF5',
                        color: '#184A35',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>

                  {menuProvEditarAbierto && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 5px)',
                        left: 0,
                        right: 0,
                        zIndex: 95,
                        background: '#FFFFFF',
                        borderRadius: '12px',
                        border: '1px solid #CBD5E1',
                        boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                        padding: '5px',
                        maxHeight: '200px',
                        overflowY: 'auto',
                      }}
                    >
                      {proveedores.map((pr) => {
                        const sel = modalEditar.proveedor === pr.nombre;
                        return (
                          <button
                            key={pr.id}
                            type="button"
                            onClick={() => {
                              setModalEditar((prev) => ({ ...prev, proveedor: pr.nombre }));
                              setMenuProvEditarAbierto(false);
                            }}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: 'none',
                              background: sel ? '#28353E' : 'transparent',
                              color: sel ? '#FFFFFF' : '#1E293B',
                              fontSize: '12px',
                              fontWeight: sel ? 800 : 600,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {pr.nombre}
                            </span>
                            {sel && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Precios */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  padding: '12px',
                  borderRadius: '12px',
                  background: 'var(--soft)',
                  border: '1px solid var(--line)',
                }}
              >
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--c400)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                    Precio Costo (COP)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', background: '#fff', border: '1px solid var(--line)', borderRadius: '8px', padding: '6px 10px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--c400)', marginRight: '4px' }}>$</span>
                    <input
                      type="number"
                      min={0}
                      value={modalEditar.precio_costo}
                      onKeyDown={(e) => {
                        if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                      }}
                      onChange={(e) =>
                        setModalEditar((prev) => ({
                          ...prev,
                          precio_costo: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                        }))
                      }
                      style={{
                        width: '100%',
                        border: 'none',
                        outline: 'none',
                        fontSize: '14px',
                        fontWeight: 700,
                        fontFamily: 'JetBrains Mono, monospace',
                        color: 'var(--c800)',
                        background: 'transparent',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: '#184A35', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                    Precio Venta Barra (COP)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', background: '#fff', border: '2px solid #184A35', borderRadius: '8px', padding: '6px 10px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: '#184A35', marginRight: '4px' }}>$</span>
                    <input
                      type="number"
                      min={0}
                      value={modalEditar.precio_venta}
                      onKeyDown={(e) => {
                        if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                      }}
                      onChange={(e) =>
                        setModalEditar((prev) => ({
                          ...prev,
                          precio_venta: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                        }))
                      }
                      style={{
                        width: '100%',
                        border: 'none',
                        outline: 'none',
                        fontSize: '15px',
                        fontWeight: 800,
                        fontFamily: 'JetBrains Mono, monospace',
                        color: 'var(--c900)',
                        background: 'transparent',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Stock Actual con stepper y Stock Mínimo */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                    Stock Actual en Barra
                  </label>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: 'var(--surface)',
                      border: '1.5px solid var(--line)',
                      borderRadius: '10px',
                      padding: '3px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setModalEditar((prev) => ({ ...prev, stock_actual: Math.max(0, prev.stock_actual - 1) }))}
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '7px',
                        background: 'var(--soft)',
                        border: 'none',
                        color: 'var(--c800)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={modalEditar.stock_actual}
                      onKeyDown={(e) => {
                        if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                      }}
                      onChange={(e) =>
                        setModalEditar((prev) => ({
                          ...prev,
                          stock_actual: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                        }))
                      }
                      style={{
                        flex: 1,
                        textAlign: 'center',
                        border: 'none',
                        outline: 'none',
                        fontSize: '14px',
                        fontWeight: 800,
                        fontFamily: 'JetBrains Mono, monospace',
                        color: 'var(--c900)',
                        background: 'transparent',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setModalEditar((prev) => ({ ...prev, stock_actual: Math.max(0, prev.stock_actual) + 1 }))}
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '7px',
                        background: 'var(--soft)',
                        border: 'none',
                        color: 'var(--c800)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--c600)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                    Mínimo Alerta
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={modalEditar.stock_minimo}
                    onKeyDown={(e) => {
                      if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                    }}
                    onChange={(e) =>
                      setModalEditar((prev) => ({
                        ...prev,
                        stock_minimo: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0),
                      }))
                    }
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      fontSize: '13px',
                      fontFamily: 'JetBrains Mono, monospace',
                      fontWeight: 700,
                      borderRadius: '10px',
                      border: '1.5px solid var(--line)',
                      background: 'var(--surface)',
                      color: 'var(--c900)',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="m-foot" style={{ padding: '14px 22px', display: 'flex', justifyContent: 'space-between', borderRadius: '0 0 20px 20px' }}>
              <button
                type="button"
                onClick={() => setModalEliminar({ abierto: true, producto: modalEditar.producto })}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(224, 83, 95, 0.4)',
                  background: '#fff',
                  color: '#E0535F',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Trash2 className="w-4 h-4" />
                <span>Eliminar Producto</span>
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    setModalEditar({
                      abierto: false,
                      producto: null,
                      nombre: '',
                      categoria_nombre: '',
                      proveedor: '',
                      precio_venta: 0,
                      precio_costo: 0,
                      stock_actual: 0,
                      stock_minimo: 10,
                      activo: true,
                    })
                  }
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-ok"
                  style={{ background: '#184A35' }}
                  onClick={handleGuardarEdicion}
                >
                  <Save className="w-4 h-4" />
                  <span>Guardar Cambios</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL: GESTIONAR CATEGORÍAS (MISMO DISEÑO UNIFICADO .modal / .m-head)  */}
      {/* ========================================================================= */}
      {modalCategorias && (
        <div
          className="overlay show"
          style={{ zIndex: 100 }}
          onClick={() => setModalCategorias(false)}
        >
          <div
            className="modal"
            style={{ width: 'min(520px, 94vw)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header blanco con insignia verde #184A35 */}
            <div className="m-head" style={{ padding: '16px 22px' }}>
              <div
                className="c-num"
                style={{
                  background: '#184A35',
                  color: '#fff',
                  width: '38px',
                  height: '38px',
                  borderRadius: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Tag className="w-4 h-4" />
              </div>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--c900)' }}>
                  Categorías de Barra
                </h3>
                <p style={{ fontSize: '11.5px', color: 'var(--c400)', margin: 0 }}>
                  Agrega, edita o elimina categorías del menú
                </p>
              </div>
              <button
                type="button"
                className="x"
                onClick={() => setModalCategorias(false)}
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="m-body" style={{ padding: '18px 22px', gap: '14px' }}>
              {catError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {catError}
                </div>
              )}

              {/* Formulario agregar / editar categoría */}
              <form
                onSubmit={handleGuardarCategoria}
                style={{
                  display: 'flex',
                  gap: '8px',
                  padding: '12px',
                  borderRadius: '14px',
                  background: '#F8FAFC',
                  border: '1.5px solid var(--line)',
                }}
              >
                <input
                  type="text"
                  value={catNombre}
                  onChange={(e) => setCatNombre(e.target.value)}
                  placeholder={
                    catEditando
                      ? 'Editar nombre de categoría...'
                      : 'Nueva categoría (ej. Cocteles, Cigarrillos)...'
                  }
                  style={{
                    flex: 1,
                    padding: '9px 12px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    borderRadius: '10px',
                    border: '1.5px solid var(--line)',
                    background: '#FFFFFF',
                    color: 'var(--c900)',
                    outline: 'none',
                  }}
                  autoFocus
                />
                {catEditando && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setCatEditando(null);
                      setCatNombre('');
                    }}
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={guardandoCat}
                  className="btn btn-ok"
                  style={{ background: '#184A35', flexShrink: 0 }}
                >
                  {catEditando ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{catEditando ? 'Actualizar' : 'Agregar'}</span>
                </button>
              </form>

              {/* Lista de categorías existentes */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto', paddingRight: '2px' }}>
                {categorias.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      borderRadius: '14px',
                      border: '1.5px solid var(--line)',
                      background: '#FFFFFF',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '10px',
                          background: '#F8FAFC',
                          border: '1px solid var(--line)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {getIconoCategoria(c.nombre)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--c900)', margin: 0 }}>
                          {c.nombre}
                        </p>
                        <p style={{ fontSize: '11px', color: 'var(--c400)', fontWeight: 600, margin: 0 }}>
                          {c.total_productos ?? 0} producto(s) activo(s)
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setCatEditando(c);
                          setCatNombre(c.nombre);
                          setCatError('');
                        }}
                        title="Editar nombre"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#184A35] hover:bg-emerald-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEliminarCategoria(c)}
                        title="Eliminar categoría"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="m-foot" style={{ padding: '14px 22px', display: 'flex', justifyContent: 'flex-end', borderRadius: '0 0 20px 20px' }}>
              <button
                type="button"
                className="btn btn-ok"
                style={{ background: '#184A35' }}
                onClick={() => setModalCategorias(false)}
              >
                <Check className="w-4 h-4" />
                <span>Listo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL: GESTIONAR PROVEEDORES (MISMO DISEÑO UNIFICADO .modal / .m-head) */}
      {/* ========================================================================= */}
      {modalProveedores && (
        <div
          className="overlay show"
          style={{ zIndex: 100 }}
          onClick={() => setModalProveedores(false)}
        >
          <div
            className="modal"
            style={{ width: 'min(580px, 94vw)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="m-head" style={{ padding: '16px 22px' }}>
              <div
                className="c-num"
                style={{
                  background: '#184A35',
                  color: '#fff',
                  width: '38px',
                  height: '38px',
                  borderRadius: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--c900)' }}>
                  Directorio de Proveedores
                </h3>
                <p style={{ fontSize: '11.5px', color: 'var(--c400)', margin: 0 }}>
                  Registra y edita distribuidores de cerveza, licor y snacks
                </p>
              </div>
              <button
                type="button"
                className="x"
                onClick={() => setModalProveedores(false)}
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="m-body" style={{ padding: '18px 22px', gap: '14px' }}>
              {provError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {provError}
                </div>
              )}

              {/* Formulario agregar / editar proveedor */}
              <form
                onSubmit={handleGuardarProveedor}
                style={{
                  padding: '14px',
                  borderRadius: '16px',
                  background: '#F8FAFC',
                  border: '1.5px solid var(--line)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--c600)' }}>
                  {provEditando ? `Editando: ${provEditando.nombre}` : 'Agregar Nuevo Proveedor'}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  <input
                    type="text"
                    value={provNombre}
                    onChange={(e) => setProvNombre(e.target.value)}
                    placeholder="Empresa (ej. Bavaria) *"
                    style={{
                      padding: '9px 11px',
                      fontSize: '12px',
                      fontWeight: 700,
                      borderRadius: '10px',
                      border: '1.5px solid var(--line)',
                      background: '#FFFFFF',
                      color: 'var(--c900)',
                      outline: 'none',
                    }}
                    autoFocus
                  />
                  <input
                    type="text"
                    value={provContacto}
                    onChange={(e) => setProvContacto(e.target.value)}
                    placeholder="Vendedor / Contacto"
                    style={{
                      padding: '9px 11px',
                      fontSize: '12px',
                      fontWeight: 600,
                      borderRadius: '10px',
                      border: '1.5px solid var(--line)',
                      background: '#FFFFFF',
                      color: 'var(--c900)',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={12}
                    value={provTelefono}
                    onChange={(e) => setProvTelefono(e.target.value.replace(/\D/g, ''))}
                    placeholder="Teléfono (números)"
                    style={{
                      padding: '9px 11px',
                      fontSize: '12px',
                      fontFamily: 'JetBrains Mono, monospace',
                      fontWeight: 700,
                      borderRadius: '10px',
                      border: '1.5px solid var(--line)',
                      background: '#FFFFFF',
                      color: 'var(--c900)',
                      outline: 'none',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  {provEditando && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setProvEditando(null);
                        setProvNombre('');
                        setProvContacto('');
                        setProvTelefono('');
                      }}
                    >
                      Cancelar
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={guardandoProv}
                    className="btn btn-ok"
                    style={{ background: '#184A35' }}
                  >
                    {provEditando ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{provEditando ? 'Guardar Cambios' : 'Agregar Proveedor'}</span>
                  </button>
                </div>
              </form>

              {/* Lista de proveedores */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto', paddingRight: '2px' }}>
                {proveedores.map((pr) => (
                  <div
                    key={pr.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      borderRadius: '14px',
                      border: '1.5px solid var(--line)',
                      background: '#FFFFFF',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <p style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--c900)', margin: 0 }}>
                          {pr.nombre}
                        </p>
                        <span
                          style={{
                            padding: '2px 7px',
                            borderRadius: '6px',
                            background: '#F1F5F9',
                            color: '#475569',
                            fontSize: '10px',
                            fontWeight: 700,
                          }}
                        >
                          {pr.total_productos ?? 0} prod.
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', color: 'var(--c400)', marginTop: '2px' }}>
                        {pr.contacto && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <User className="w-3 h-3 text-slate-400" />
                            {pr.contacto}
                          </span>
                        )}
                        {pr.telefono && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontFamily: 'JetBrains Mono, monospace' }}>
                            <Phone className="w-3 h-3 text-slate-400" />
                            {pr.telefono}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setProvEditando(pr);
                          setProvNombre(pr.nombre);
                          setProvContacto(pr.contacto || '');
                          setProvTelefono(pr.telefono || '');
                          setProvError('');
                        }}
                        title="Editar proveedor"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#184A35] hover:bg-emerald-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEliminarProveedor(pr)}
                        title="Eliminar proveedor"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="m-foot" style={{ padding: '14px 22px', display: 'flex', justifyContent: 'flex-end', borderRadius: '0 0 20px 20px' }}>
              <button
                type="button"
                className="btn btn-ok"
                style={{ background: '#184A35' }}
                onClick={() => setModalProveedores(false)}
              >
                <Check className="w-4 h-4" />
                <span>Listo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. MODAL: CONFIRMACIÓN DE ELIMINACIÓN DE PRODUCTO                         */}
      {/* ========================================================================= */}
      {modalEliminar.abierto && modalEliminar.producto && (
        <div
          className="overlay show"
          style={{ zIndex: 85 }}
          onClick={() => setModalEliminar({ abierto: false, producto: null })}
        >
          <div
            className="modal"
            style={{ width: 'min(420px, 92vw)', textAlign: 'center', padding: '24px 22px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                background: 'rgba(224, 83, 95, 0.12)',
                color: '#E0535F',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px',
              }}
            >
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--c900)', margin: '0 0 6px' }}>
              ¿Eliminar {modalEliminar.producto.nombre}?
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--c600)', margin: '0 0 20px', lineHeight: 1.45 }}>
              El producto se removerá del catálogo activo. Las ventas pasadas registradas en caja se conservarán intactas.
            </p>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1, padding: '10px' }}
                onClick={() => setModalEliminar({ abierto: false, producto: null })}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  flex: 1,
                  padding: '10px',
                  background: '#E0535F',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                }}
                onClick={handleConfirmarEliminacion}
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. MODAL: SURTIR / ENTRADA DE STOCK (DISEÑO UNIFICADO 2 COLUMNAS)         */}
      {/* ========================================================================= */}
      {modalEntrada.abierto && modalEntrada.producto && (
        <div
          className="overlay show"
          style={{ zIndex: 95 }}
          onClick={() => {
            setMenuProvEntradaAbierto(false);
            setModalEntrada((prev) => ({ ...prev, abierto: false, producto: null }));
          }}
        >
          <div
            className="modal"
            style={{ width: 'min(780px, 95vw)', overflow: 'visible' }}
            onClick={(e) => {
              e.stopPropagation();
              setMenuProvEntradaAbierto(false);
            }}
          >
            {/* Header blanco igual al modal de Mesa / Producto */}
            <div className="m-head" style={{ padding: '16px 22px' }}>
              <div
                className="c-num"
                style={{
                  background: '#184A35',
                  color: '#fff',
                  width: '38px',
                  height: '38px',
                  borderRadius: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Package className="w-4 h-4" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ fontSize: '15.5px', fontWeight: 800, margin: 0, color: 'var(--c900)' }}>
                    {modalEntrada.producto.nombre}
                  </h3>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '7px',
                      background: '#F1F5F9',
                      color: '#475569',
                      fontSize: '11px',
                      fontWeight: 700,
                      fontFamily: 'JetBrains Mono, monospace',
                    }}
                  >
                    Stock actual: {modalEntrada.producto.stock_actual} uds
                  </span>
                </div>
                <p style={{ fontSize: '11.5px', color: 'var(--c400)', margin: 0 }}>
                  {modalEntrada.producto.categoria_nombre} · Surtido de inventario y registro de egreso en caja
                </p>
              </div>
              <button
                type="button"
                className="x"
                onClick={() =>
                  setModalEntrada((prev) => ({ ...prev, abierto: false, producto: null }))
                }
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cuerpo unificado */}
            <div className="m-body" style={{ padding: '16px 22px', gap: '14px', overflow: 'visible' }}>
              {modalEntrada.error && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {modalEntrada.error}
                </div>
              )}

              {/* Barra segmentada tipo Píldora Verde (#EEF2F6 + #184A35) idéntica al modal de Mesa */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '6px',
                  padding: '4px',
                  borderRadius: '14px',
                  background: '#EEF2F6',
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setModalEntrada((prev) => ({
                      ...prev,
                      modo: 'entrada',
                      motivo: 'Llegada de pedido',
                    }))
                  }
                  style={{
                    padding: '9px 14px',
                    borderRadius: '11px',
                    border: 'none',
                    background: modalEntrada.modo === 'entrada' ? '#184A35' : 'transparent',
                    color: modalEntrada.modo === 'entrada' ? '#FFFFFF' : '#475569',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>Entrada de Mercancía (+ Sumar)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setModalEntrada((prev) => ({
                      ...prev,
                      modo: 'correccion',
                      motivo: 'Corrección por registro de más',
                    }))
                  }
                  style={{
                    padding: '9px 14px',
                    borderRadius: '11px',
                    border: 'none',
                    background: modalEntrada.modo === 'correccion' ? '#184A35' : 'transparent',
                    color: modalEntrada.modo === 'correccion' ? '#FFFFFF' : '#475569',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <ArrowDownRight className="w-4 h-4" />
                  <span>Corregir / Merma (- Restar)</span>
                </button>
              </div>

              {/* Dos columnas iguales al modal de Mesa: Izquierda (Blanca) | Derecha (Crema suave #FBF7EE) */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
                  gap: '16px',
                  alignItems: 'stretch',
                }}
              >
                {/* COLUMNA IZQUIERDA: CANTIDAD, CONTEO Y PROVEEDOR */}
                <div
                  style={{
                    padding: '15px',
                    borderRadius: '16px',
                    border: '1.5px solid var(--line)',
                    background: '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--c600)', letterSpacing: '0.04em' }}>
                      Conteo de Unidades
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--c400)' }}>
                      Toca los botones para sumar pacas
                    </span>
                  </div>

                  {/* Tablero En Barra Hoy + Entran Ahora = Quedan Total */}
                  {(() => {
                    const stockActual = Number(modalEntrada.producto.stock_actual || 0);
                    const cant = Math.max(0, Math.floor(Number(modalEntrada.cantidad) || 0));
                    const stockNuevo =
                      modalEntrada.modo === 'entrada'
                        ? stockActual + cant
                        : Math.max(0, stockActual - cant);

                    return (
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: '13px',
                          background: '#F8FAFC',
                          border: '1px solid var(--line)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <span style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--c400)', display: 'block' }}>
                            En Barra Hoy
                          </span>
                          <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '15px', fontWeight: 800, color: 'var(--c800)' }}>
                            {stockActual} uds
                          </span>
                        </div>

                        <div style={{ padding: '0 6px', fontFamily: 'JetBrains Mono, monospace', fontSize: '14px', fontWeight: 900, color: 'var(--c400)' }}>
                          {modalEntrada.modo === 'entrada' ? '+' : '−'}
                        </div>

                        <div style={{ flex: 1 }}>
                          <span style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--c400)', display: 'block' }}>
                            {modalEntrada.modo === 'entrada' ? 'Entran Ahora' : 'Se Descuentan'}
                          </span>
                          <span
                            style={{
                              fontFamily: 'JetBrains Mono, monospace',
                              fontSize: '15px',
                              fontWeight: 800,
                              color: modalEntrada.modo === 'entrada' ? '#184A35' : '#D97706',
                            }}
                          >
                            {cant} uds
                          </span>
                        </div>

                        <div style={{ padding: '0 6px', fontFamily: 'JetBrains Mono, monospace', fontSize: '14px', fontWeight: 900, color: 'var(--c400)' }}>
                          =
                        </div>

                        <div
                          style={{
                            flex: 1,
                            background: '#FFFFFF',
                            padding: '5px 8px',
                            borderRadius: '10px',
                            border: '1.5px solid #184A35',
                          }}
                        >
                          <span style={{ fontSize: '9.5px', fontWeight: 800, textTransform: 'uppercase', color: '#184A35', display: 'block' }}>
                            Quedan Total
                          </span>
                          <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '15px', fontWeight: 900, color: 'var(--c900)' }}>
                            {stockNuevo} uds
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Cantidad + Botones de Pacas */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--c600)' }}>
                        Unidades que ingresan:
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {[6, 12, 24, 30].map((pack) => (
                          <button
                            key={pack}
                            type="button"
                            onClick={() =>
                              setModalEntrada((prev) => {
                                const nuevaCant = Math.max(0, Number(prev.cantidad || 0)) + pack;
                                return {
                                  ...prev,
                                  cantidad: nuevaCant,
                                  costo_total:
                                    nuevaCant * Math.max(0, Number(prev.precio_costo || 0)),
                                };
                              })
                            }
                            className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-[#184A35] text-[#184A35] hover:text-white border border-emerald-200 font-mono text-[11px] font-extrabold transition-colors cursor-pointer"
                          >
                            +{pack}
                          </button>
                        ))}
                        {modalEntrada.cantidad > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setModalEntrada((prev) => ({ ...prev, cantidad: 0, costo_total: 0 }))
                            }
                            className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 text-[10px] font-bold cursor-pointer"
                          >
                            Limpiar
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="number"
                      min={0}
                      value={modalEntrada.cantidad || ''}
                      placeholder="0"
                      onKeyDown={(e) => {
                        if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                      }}
                      onChange={(e) => {
                        const nuevaCant = Math.max(
                          0,
                          Number(e.target.value.replace(/\D/g, '')) || 0
                        );
                        setModalEntrada((prev) => ({
                          ...prev,
                          cantidad: nuevaCant,
                          costo_total: nuevaCant * Math.max(0, Number(prev.precio_costo || 0)),
                        }));
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '11px',
                        border: '1.5px solid #184A35',
                        background: '#FFFFFF',
                        fontFamily: 'JetBrains Mono, monospace',
                        fontSize: '15px',
                        fontWeight: 900,
                        color: 'var(--c900)',
                        outline: 'none',
                      }}
                      autoFocus
                    />
                  </div>

                  {/* Proveedor y Motivo */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                      <label style={{ fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--c600)', display: 'block', marginBottom: '4px' }}>
                        Proveedor
                      </label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setMenuProvEntradaAbierto((v) => !v)}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: '8px 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            borderRadius: '10px',
                            border: menuProvEntradaAbierto
                              ? '1.5px solid #184A35'
                              : '1.5px solid var(--line)',
                            background: '#FFFFFF',
                            color: '#0F172A',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '5px',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {modalEntrada.proveedor || 'Sin proveedor'}
                            </span>
                          </span>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuProvEntradaAbierto(false);
                            setProvEditando(null);
                            setProvNombre('');
                            setProvContacto('');
                            setProvTelefono('');
                            setProvError('');
                            setModalProveedores(true);
                          }}
                          title="Agregar o editar proveedores"
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '10px',
                            border: '1.5px solid #184A35',
                            background: '#ECFDF5',
                            color: '#184A35',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </div>

                      {menuProvEntradaAbierto && (
                        <div className="absolute left-0 right-0 mt-1.5 z-[110] bg-white rounded-xl border border-slate-300 shadow-2xl p-1.5 max-h-52 overflow-y-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setModalEntrada((prev) => ({ ...prev, proveedor: '' }));
                              setMenuProvEntradaAbierto(false);
                            }}
                            className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between cursor-pointer text-left ${
                              !modalEntrada.proveedor
                                ? 'bg-[#184A35] text-white font-extrabold'
                                : 'text-slate-600 hover:bg-slate-100 font-semibold'
                            }`}
                          >
                            <span>Sin proveedor</span>
                            {!modalEntrada.proveedor && (
                              <Check className="w-3.5 h-3.5 text-emerald-200" />
                            )}
                          </button>

                          {proveedores.map((pr) => {
                            const sel = modalEntrada.proveedor === pr.nombre;
                            return (
                              <button
                                key={pr.id}
                                type="button"
                                onClick={() => {
                                  setModalEntrada((prev) => ({ ...prev, proveedor: pr.nombre }));
                                  setMenuProvEntradaAbierto(false);
                                }}
                                className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between cursor-pointer text-left ${
                                  sel
                                    ? 'bg-[#184A35] text-white font-extrabold'
                                    : 'text-slate-800 hover:bg-slate-100 font-semibold'
                                }`}
                              >
                                <span className="flex items-center gap-2 truncate">
                                  <Building2
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      sel ? 'text-emerald-200' : 'text-slate-400'
                                    }`}
                                  />
                                  <span className="truncate">{pr.nombre}</span>
                                </span>
                                {sel && <Check className="w-3.5 h-3.5 text-emerald-200 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={{ fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--c600)', display: 'block', marginBottom: '4px' }}>
                        Motivo / Nota
                      </label>
                      <input
                        type="text"
                        value={modalEntrada.motivo}
                        onChange={(e) =>
                          setModalEntrada((prev) => ({ ...prev, motivo: e.target.value }))
                        }
                        placeholder="Ej. Pedido semanal..."
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          fontSize: '12px',
                          fontWeight: 600,
                          borderRadius: '10px',
                          border: '1.5px solid var(--line)',
                          background: '#FFFFFF',
                          color: 'var(--c900)',
                          outline: 'none',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* COLUMNA DERECHA: PANEL CÁLIDO (#FBF7EE) DE GASTO / EGRESO EN CAJA */}
                {modalEntrada.modo === 'entrada' ? (
                  <div
                    style={{
                      padding: '15px',
                      borderRadius: '16px',
                      background: '#FBF7EE',
                      border: '1.5px solid #F1E4CD',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingBottom: '10px',
                        borderBottom: '1px dashed #E2D4B7',
                      }}
                    >
                      <div>
                        <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--c800)', letterSpacing: '0.04em', display: 'block' }}>
                          Gasto / Egreso del Negocio
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--c400)' }}>
                          Salida de dinero para pagar este surtido
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setModalEntrada((prev) => ({
                            ...prev,
                            registrar_egreso: !prev.registrar_egreso,
                          }))
                        }
                        style={{
                          padding: '5px 10px',
                          borderRadius: '9px',
                          border: modalEntrada.registrar_egreso
                            ? '1.5px solid #184A35'
                            : '1.5px solid var(--line)',
                          background: modalEntrada.registrar_egreso ? '#184A35' : '#FFFFFF',
                          color: modalEntrada.registrar_egreso ? '#FFFFFF' : 'var(--c600)',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {modalEntrada.registrar_egreso ? '✓ Descontar de Caja' : 'Sin egreso'}
                      </button>
                    </div>

                    {modalEntrada.registrar_egreso ? (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                          <div>
                            <label style={{ fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--c600)', display: 'block', marginBottom: '4px' }}>
                              Costo Unitario (COP)
                            </label>
                            <div style={{ position: 'relative' }}>
                              <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 700, color: 'var(--c400)' }}>
                                $
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={modalEntrada.precio_costo || ''}
                                onKeyDown={(e) => {
                                  if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                                }}
                                onChange={(e) => {
                                  const unit = Math.max(
                                    0,
                                    Number(e.target.value.replace(/\D/g, '')) || 0
                                  );
                                  setModalEntrada((prev) => ({
                                    ...prev,
                                    precio_costo: unit,
                                    costo_total: Math.max(0, Number(prev.cantidad || 0)) * unit,
                                  }));
                                }}
                                style={{
                                  width: '100%',
                                  padding: '8px 10px 8px 24px',
                                  borderRadius: '10px',
                                  border: '1.5px solid var(--line)',
                                  background: '#FFFFFF',
                                  fontFamily: 'JetBrains Mono, monospace',
                                  fontSize: '13px',
                                  fontWeight: 800,
                                  color: 'var(--c900)',
                                  outline: 'none',
                                }}
                              />
                            </div>
                          </div>

                          <div>
                            <label style={{ fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase', color: '#B45309', display: 'block', marginBottom: '4px' }}>
                              Total Egreso Compra
                            </label>
                            <div style={{ position: 'relative' }}>
                              <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 800, color: '#B45309' }}>
                                $
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={modalEntrada.costo_total || ''}
                                placeholder="0"
                                onKeyDown={(e) => {
                                  if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                                }}
                                onChange={(e) => {
                                  const tot = Math.max(
                                    0,
                                    Number(e.target.value.replace(/\D/g, '')) || 0
                                  );
                                  setModalEntrada((prev) => ({
                                    ...prev,
                                    costo_total: tot,
                                  }));
                                }}
                                style={{
                                  width: '100%',
                                  padding: '8px 10px 8px 24px',
                                  borderRadius: '10px',
                                  border: '1.5px solid #184A35',
                                  background: '#FFFFFF',
                                  fontFamily: 'JetBrains Mono, monospace',
                                  fontSize: '13px',
                                  fontWeight: 900,
                                  color: 'var(--c900)',
                                  outline: 'none',
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <label style={{ fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--c600)', display: 'block', marginBottom: '5px' }}>
                            Pagado desde:
                          </label>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                            {(
                              [
                                { id: 'efectivo', label: 'Efectivo Caja' },
                                { id: 'nequi', label: 'Nequi' },
                                { id: 'transferencia', label: 'Transferencia' },
                              ] as const
                            ).map((mp) => {
                              const activo = modalEntrada.metodo_pago === mp.id;
                              return (
                                <button
                                  key={mp.id}
                                  type="button"
                                  onClick={() =>
                                    setModalEntrada((prev) => ({ ...prev, metodo_pago: mp.id }))
                                  }
                                  style={{
                                    padding: '7px 8px',
                                    borderRadius: '10px',
                                    border: activo ? '1.5px solid #184A35' : '1.5px solid var(--line)',
                                    background: activo ? '#184A35' : '#FFFFFF',
                                    color: activo ? '#FFFFFF' : 'var(--c700)',
                                    fontSize: '11.5px',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                  }}
                                >
                                  {mp.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {(() => {
                          const cant = Math.max(0, Number(modalEntrada.cantidad || 0));
                          const ventaEsperada =
                            cant * Math.max(0, Number(modalEntrada.producto?.precio_venta || 0));
                          const egreso = Math.max(0, Number(modalEntrada.costo_total || 0));
                          const utilidad = Math.max(0, ventaEsperada - egreso);
                          return (
                            <div
                              style={{
                                padding: '9px 12px',
                                borderRadius: '11px',
                                background: '#FFFFFF',
                                border: '1px solid #E2D4B7',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                fontSize: '11.5px',
                              }}
                            >
                              <span style={{ fontWeight: 700, color: 'var(--c600)' }}>
                                Venta est. lote:{' '}
                                <b style={{ fontFamily: 'JetBrains Mono, monospace', color: 'var(--c900)' }}>
                                  ${ventaEsperada.toLocaleString('es-CO')}
                                </b>
                              </span>
                              <span style={{ fontWeight: 800, color: '#184A35' }}>
                                Utilidad:{' '}
                                <b style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                                  +${utilidad.toLocaleString('es-CO')}
                                </b>
                              </span>
                            </div>
                          );
                        })()}
                      </>
                    ) : (
                      <div
                        style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          textAlign: 'center',
                          padding: '16px',
                          borderRadius: '12px',
                          background: '#FFFFFF',
                          border: '1px dashed #E2D4B7',
                          fontSize: '12px',
                          fontWeight: 600,
                          color: 'var(--c600)',
                        }}
                      >
                        Se sumarán las unidades al stock sin descontar dinero de la caja.
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: '16px',
                      background: '#FBF7EE',
                      border: '1.5px solid #F1E4CD',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      gap: '10px',
                    }}
                  >
                    <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: '#B45309', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Modo Corrección / Merma
                    </span>
                    <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c700)', margin: 0, lineHeight: 1.45 }}>
                      Úsalo cuando se hayan registrado unidades de más por error o cuando un producto sufra avería.
                    </p>
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: '11px',
                        background: '#FFFFFF',
                        border: '1px solid #E2D4B7',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: 'var(--c800)',
                      }}
                    >
                      Este ajuste descuenta unidades del inventario y queda en Movimientos (Kardex) sin generar gastos en Caja.
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer blanco idéntico al modal de Mesa */}
            <div className="m-foot" style={{ padding: '14px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '0 0 20px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    setModalEntrada((prev) => ({ ...prev, abierto: false, producto: null }))
                  }
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const prodId = modalEntrada.producto?.id || '';
                    setModalEntrada((prev) => ({ ...prev, abierto: false, producto: null }));
                    setFiltroMovProdId(prodId);
                    setMenuFiltroMovAbierto(false);
                    setModalMovimientos(true);
                    cargarMovimientos(prodId);
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#184A35',
                    fontSize: '12px',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer',
                  }}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Ver historial del producto</span>
                </button>
              </div>

              <button
                type="button"
                disabled={modalEntrada.guardando || modalEntrada.cantidad <= 0}
                onClick={handleConfirmarEntradaStock}
                className="btn btn-ok"
                style={{
                  background: '#184A35',
                  opacity: modalEntrada.guardando || modalEntrada.cantidad <= 0 ? 0.55 : 1,
                }}
              >
                <Save className="w-4 h-4" />
                <span>
                  {modalEntrada.guardando
                    ? 'Guardando...'
                    : modalEntrada.modo === 'entrada'
                    ? modalEntrada.registrar_egreso && modalEntrada.costo_total > 0
                      ? `Guardar Entrada (+${modalEntrada.cantidad} uds · -$${Number(
                          modalEntrada.costo_total
                        ).toLocaleString('es-CO')})`
                      : 'Guardar Entrada en Inventario'
                    : 'Aplicar Corrección'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 10. MODAL: HISTORIAL / KARDEX (MISMO DISEÑO UNIFICADO .modal / .m-head)   */}
      {/* ========================================================================= */}
      {modalMovimientos && (
        <div
          className="overlay show"
          style={{ zIndex: 100 }}
          onClick={() => {
            setMenuFiltroMovAbierto(false);
            setModalMovimientos(false);
          }}
        >
          <div
            className="modal"
            style={{ width: 'min(780px, 95vw)', maxHeight: '86vh', overflow: 'visible', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => {
              e.stopPropagation();
              setMenuFiltroMovAbierto(false);
            }}
          >
            {/* Header blanco con insignia verde #184A35 */}
            <div className="m-head" style={{ padding: '16px 22px', flexShrink: 0 }}>
              <div
                className="c-num"
                style={{
                  background: '#184A35',
                  color: '#fff',
                  width: '38px',
                  height: '38px',
                  borderRadius: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <History className="w-4 h-4" />
              </div>
              <div>
                <h3 style={{ fontSize: '15.5px', fontWeight: 800, margin: 0, color: 'var(--c900)' }}>
                  Movimientos de Inventario (Kardex)
                </h3>
                <p style={{ fontSize: '11.5px', color: 'var(--c400)', margin: 0 }}>
                  Registro de entradas de mercancía, egresos de compra y opción de deshacer
                </p>
              </div>
              <button
                type="button"
                className="x"
                onClick={() => setModalMovimientos(false)}
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filtro por producto con Menú Desplegable Estilizado */}
            <div
              style={{
                padding: '12px 22px',
                background: '#F8FAFC',
                borderBottom: '1px solid var(--line)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexShrink: 0,
                position: 'relative',
                zIndex: 20,
              }}
            >
              <div className="flex items-center gap-2.5 text-xs font-bold text-slate-600">
                <span>Filtrar por producto:</span>

                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  {(() => {
                    const prodSel = productos.find((p) => p.id === filtroMovProdId);
                    const prodsMenu = productos.filter((p) =>
                      !busquedaFiltroMov.trim()
                        ? true
                        : p.nombre.toLowerCase().includes(busquedaFiltroMov.toLowerCase()) ||
                          (p.categoria_nombre || '').toLowerCase().includes(busquedaFiltroMov.toLowerCase())
                    );

                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuFiltroMovAbierto((v) => !v);
                            setBusquedaFiltroMov('');
                          }}
                          className={`min-w-[260px] sm:min-w-[300px] px-3.5 py-2 rounded-xl border bg-white text-xs font-extrabold text-slate-900 flex items-center justify-between gap-2.5 shadow-2xs transition-all cursor-pointer ${
                            menuFiltroMovAbierto
                              ? 'border-[#184A35] ring-2 ring-emerald-500/15'
                              : 'border-slate-300 hover:border-[#184A35]'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            {prodSel ? (
                              <>
                                <span className="w-6 h-6 rounded-lg bg-emerald-50 text-[#184A35] flex items-center justify-center shrink-0">
                                  {getIconoCategoria(prodSel.categoria_nombre)}
                                </span>
                                <span className="truncate">{prodSel.nombre}</span>
                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10.5px] font-bold shrink-0">
                                  {prodSel.stock_actual} uds
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                  <Package className="w-3.5 h-3.5" />
                                </span>
                                <span>Todos los productos</span>
                              </>
                            )}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                              menuFiltroMovAbierto ? 'rotate-180 text-[#184A35]' : ''
                            }`}
                          />
                        </button>

                        {menuFiltroMovAbierto && (
                          <div className="absolute left-0 top-[calc(100%+6px)] w-[330px] sm:w-[360px] z-[120] bg-white rounded-2xl border border-slate-200 shadow-2xl p-2">
                            <div className="relative mb-1.5">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={busquedaFiltroMov}
                                onChange={(e) => setBusquedaFiltroMov(e.target.value)}
                                placeholder="Buscar producto en la lista..."
                                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-[#184A35]"
                                autoFocus
                              />
                            </div>

                            <div className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setFiltroMovProdId('');
                                  setMenuFiltroMovAbierto(false);
                                  cargarMovimientos('');
                                }}
                                className={`w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer text-left ${
                                  !filtroMovProdId
                                    ? 'bg-[#184A35] text-white font-extrabold'
                                    : 'text-slate-700 hover:bg-slate-100 font-bold'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <span
                                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                      !filtroMovProdId
                                        ? 'bg-white/15 text-emerald-200'
                                        : 'bg-slate-100 text-slate-500'
                                    }`}
                                  >
                                    <Package className="w-3.5 h-3.5" />
                                  </span>
                                  <span>Todos los productos</span>
                                </span>
                                {!filtroMovProdId && (
                                  <Check className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                                )}
                              </button>

                              {prodsMenu.map((p) => {
                                const sel = filtroMovProdId === p.id;
                                const critico = p.stock_actual <= p.stock_minimo;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => {
                                      setFiltroMovProdId(p.id);
                                      setMenuFiltroMovAbierto(false);
                                      cargarMovimientos(p.id);
                                    }}
                                    className={`w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer text-left ${
                                      sel
                                        ? 'bg-[#184A35] text-white font-extrabold'
                                        : 'text-slate-800 hover:bg-slate-100 font-semibold'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                          sel
                                            ? 'bg-white/15 text-emerald-200'
                                            : 'bg-slate-100 text-slate-600'
                                        }`}
                                      >
                                        {getIconoCategoria(p.categoria_nombre)}
                                      </span>
                                      <span className="truncate">{p.nombre}</span>
                                    </span>

                                    <span className="flex items-center gap-1.5 shrink-0">
                                      <span
                                        className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-extrabold ${
                                          sel
                                            ? 'bg-white/15 text-emerald-100'
                                            : critico
                                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                            : 'bg-slate-100 text-slate-600'
                                        }`}
                                      >
                                        {p.stock_actual} uds
                                      </span>
                                      {sel && (
                                        <Check className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                                      )}
                                    </span>
                                  </button>
                                );
                              })}

                              {prodsMenu.length === 0 && (
                                <div className="py-4 text-center text-[11px] text-slate-400">
                                  No hay productos que coincidan
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {(() => {
                const totalEgresosMovs = movimientos.reduce(
                  (acc, m) => acc + (Number(m.costo_total) > 0 ? Number(m.costo_total) : 0),
                  0
                );
                return (
                  <div className="flex items-center gap-2.5">
                    {totalEgresosMovs > 0 && (
                      <span
                        style={{
                          padding: '4px 10px',
                          borderRadius: '10px',
                          background: '#FBF7EE',
                          border: '1px solid #F1E4CD',
                          color: '#B45309',
                          fontFamily: 'JetBrains Mono, monospace',
                          fontSize: '11.5px',
                          fontWeight: 800,
                        }}
                      >
                        Compras / Egresos: -${Math.round(totalEgresosMovs).toLocaleString('es-CO')}
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-slate-400">
                      {movimientos.length} registros
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Tabla de Movimientos */}
            <div className="flex-1 overflow-y-auto p-4">
              {cargandoMovimientos ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Cargando historial de movimientos...
                </div>
              ) : movimientos.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <History className="w-9 h-9 stroke-1 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-600">
                    Aún no hay movimientos registrados
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Cuando uses el botón "Surtir" o crees productos con stock inicial aparecerán aquí.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {movimientos.map((m) => {
                    const diff = Number(m.stock_nuevo) - Number(m.stock_anterior);
                    const esPositivo = diff >= 0;
                    const costoTot = Number(m.costo_total || 0);
                    const costoUnit = Number(m.costo_unitario || 0);
                    const fechaHora = m.creado_el
                      ? new Date(m.creado_el).toLocaleString('es-CO', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })
                      : '';

                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              esPositivo
                                ? 'bg-emerald-50 text-[#184A35] border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {esPositivo ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <ArrowDownRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900">
                                {m.producto_nombre}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono text-[10.5px] font-black ${
                                  esPositivo
                                    ? 'bg-emerald-100 text-[#184A35]'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {esPositivo ? `+${diff}` : diff} uds
                              </span>
                              <span className="font-mono text-[11px] font-bold text-slate-500">
                                ({m.stock_anterior} → {m.stock_nuevo} uds)
                              </span>
                              {costoTot > 0 && (
                                <span
                                  style={{
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    background: '#FBF7EE',
                                    border: '1px solid #F1E4CD',
                                    color: '#B45309',
                                    fontFamily: 'JetBrains Mono, monospace',
                                    fontSize: '10.5px',
                                    fontWeight: 800,
                                  }}
                                >
                                  Egreso: -${Math.round(costoTot).toLocaleString('es-CO')} (
                                  {(m.metodo_pago || 'efectivo').toUpperCase()})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                              <span>{m.motivo || m.tipo}</span>
                              {costoTot > 0 && costoUnit > 0 && (
                                <span className="font-mono text-[10.5px] text-slate-400">
                                  · Costo u: ${Math.round(costoUnit).toLocaleString('es-CO')}
                                </span>
                              )}
                              {fechaHora && <span className="text-slate-400">· {fechaHora}</span>}
                            </div>
                          </div>
                        </div>

                        {m.tipo !== 'venta_pedido' && (
                          <button
                            type="button"
                            disabled={revirtiendoId === m.id}
                            onClick={() => handleRevertirMovimiento(m)}
                            title="Revertir este movimiento y devolver el stock y el egreso"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{revirtiendoId === m.id ? 'Revirtiendo...' : 'Deshacer'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="m-foot" style={{ padding: '14px 22px', display: 'flex', justifyContent: 'flex-end', flexShrink: 0, borderRadius: '0 0 20px 20px' }}>
              <button
                type="button"
                className="btn btn-ok"
                style={{ background: '#184A35' }}
                onClick={() => setModalMovimientos(false)}
              >
                <Check className="w-4 h-4" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
