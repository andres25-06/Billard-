'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  ArrowDownRight,
  ArrowUpRight,
  Lock,
  Unlock,
  AlertCircle,
  CheckCircle2,
  Printer,
  X,
  Coins,
  Banknote,
  Clock,
  TrendingUp,
  FileText,
  CreditCard,
  Smartphone,
  ShieldAlert,
  RefreshCw,
  ArrowRight,
  Receipt,
} from 'lucide-react';
import {
  fetchTurnoActivo,
  abrirTurnoCaja,
  cerrarTurnoCaja,
  registrarMovimientoCaja,
} from '@/lib/api';
import type { ModuloId } from '@/components/dueno/layout/Sidebar';
import type { TicketCierreResumen } from '@/components/dueno/modals/ModalPIN';

interface Movimiento {
  id: string;
  tipo: string;
  metodo_pago: string;
  monto: number;
  descripcion: string;
  creado_el: string;
}

interface MesaPendienteCierre {
  id: string;
  numero: number;
  nombre: string;
  estado: string;
  minutos: number;
  duracion: string;
  costo_tiempo: number;
}

interface PedidoPendienteCierre {
  id: string;
  codigo_pedido: string;
  titular: string;
  total_pedido: number;
  mesa_numero?: number | null;
}

interface PendientesCierre {
  puede_cerrar: boolean;
  mesas_activas: MesaPendienteCierre[];
  pedidos_pendientes: PedidoPendienteCierre[];
  total_pendiente_mesas: number;
  total_pendiente_pedidos: number;
  total_pendiente_general: number;
}

interface TurnoActivo {
  id: string;
  usuario_id: string;
  usuario_nombre: string;
  fecha_apertura: string;
  monto_apertura_base: number;
  total_ventas: number;
  total_efectivo: number;
  total_transferencias: number;
  total_tarjetas: number;
  total_egresos: number;
  saldo_esperado_efectivo: number;
  ultimos_movimientos: Movimiento[];
  pendientes_cierre?: PendientesCierre;
}

interface ViewCajaProps {
  activo?: boolean;
  onIrAModulo?: (modulo: ModuloId) => void;
  onArqueoCompletado?: (ticket: TicketCierreResumen) => void;
}

// Denominaciones Colombianas de Billetes
const DENOMINACIONES = [
  { valor: 100000, label: '$100.000', tipo: 'billete' },
  { valor: 50000, label: '$50.000', tipo: 'billete' },
  { valor: 20000, label: '$20.000', tipo: 'billete' },
  { valor: 10000, label: '$10.000', tipo: 'billete' },
  { valor: 5000, label: '$5.000', tipo: 'billete' },
  { valor: 2000, label: '$2.000', tipo: 'billete' },
];

const CONCEPTOS_RAPIDOS_GASTO = [
  'Compra de hielo',
  'Insumos cafetería',
  'Aseo y limpieza',
  'Domicilio / Transporte',
];

function capitalizarPalabras(texto: string): string {
  return texto
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ');
}

export default function ViewCaja({ activo = true, onIrAModulo, onArqueoCompletado }: ViewCajaProps) {
  const [turno, setTurno] = useState<TurnoActivo | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [verificandoArqueo, setVerificandoArqueo] = useState<boolean>(false);
  const [avisoError, setAvisoError] = useState<string | null>(null);

  // Apertura
  const [baseInicial, setBaseInicial] = useState<number>(100000);
  const [abriendoTurno, setAbriendoTurno] = useState<boolean>(false);

  // Modal Egreso / Gasto Menor
  const [modalGastoAbierto, setModalGastoAbierto] = useState<boolean>(false);
  const [montoGasto, setMontoGasto] = useState<number>(0);
  const [metodoGasto, setMetodoGasto] = useState<'efectivo' | 'nequi' | 'transferencia'>('efectivo');
  const [descripcionGasto, setDescripcionGasto] = useState<string>('');
  const [errorModalGasto, setErrorModalGasto] = useState<string | null>(null);
  const [guardandoGasto, setGuardandoGasto] = useState<boolean>(false);

  // Modal Bloqueo de Arqueo (Cuando hay tiempo en mesas o ventas pendientes)
  const [modalBloqueoAbierto, setModalBloqueoAbierto] = useState<boolean>(false);

  // Modal Arqueo y Cierre
  const [modalArqueoAbierto, setModalArqueoAbierto] = useState<boolean>(false);
  const [cantidadesBilletes, setCantidadesBilletes] = useState<{ [valor: number]: number }>({
    100000: 0,
    50000: 0,
    20000: 0,
    10000: 0,
    5000: 0,
    2000: 0,
  });
  const [monedasSueltas, setMonedasSueltas] = useState<number>(0);
  const [observacionesCierre, setObservacionesCierre] = useState<string>('');
  const [errorModalArqueo, setErrorModalArqueo] = useState<string | null>(null);
  const [cerrandoTurno, setCerrandoTurno] = useState<boolean>(false);

  // Comprobante Térmico de Cierre (Ticket)
  const [ticketCierre, setTicketCierre] = useState<{
    id: string;
    fechaApertura: string;
    fechaCierre: string;
    cajero: string;
    baseInicial: number;
    totalVentas: number;
    totalEfectivo: number;
    totalTransferencias: number;
    totalTarjetas: number;
    totalEgresos: number;
    esperado: number;
    declarado: number;
    diferencia: number;
    observaciones?: string;
  } | null>(null);

  const cargarTurno = useCallback(async () => {
    try {
      const data = await fetchTurnoActivo();
      setTurno(data.turno || null);
      return (data.turno || null) as TurnoActivo | null;
    } catch (e) {
      console.warn('No se pudo conectar con el backend al cargar turno de caja:', e);
      return null;
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarTurno();
    const handler = () => {
      cargarTurno();
    };
    window.addEventListener('billard_chamo_pedidos_actualizados', handler);
    return () => {
      window.removeEventListener('billard_chamo_pedidos_actualizados', handler);
    };
  }, [cargarTurno]);

  useEffect(() => {
    if (activo) {
      cargarTurno();
    }
  }, [activo, cargarTurno]);

  const pendientes: PendientesCierre = turno?.pendientes_cierre || {
    puede_cerrar: true,
    mesas_activas: [],
    pedidos_pendientes: [],
    total_pendiente_mesas: 0,
    total_pendiente_pedidos: 0,
    total_pendiente_general: 0,
  };

  const totalItemsPendientes =
    pendientes.mesas_activas.length + pendientes.pedidos_pendientes.length;

  // Total declarado mediante calculadora táctica
  const totalBilletes = Object.entries(cantidadesBilletes).reduce((acc, [val, cant]) => {
    return acc + Number(val) * Math.max(0, Number(cant) || 0);
  }, 0);
  const totalDeclaradoArqueo = totalBilletes + Math.max(0, Number(monedasSueltas) || 0);
  const saldoEsperado = turno?.saldo_esperado_efectivo || 0;
  const diferenciaArqueo = totalDeclaradoArqueo - saldoEsperado;

  const bloquearTeclasNegativas = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['-', '+', 'e', 'E'].includes(e.key)) {
      e.preventDefault();
    }
  };

  const handleIncrementarDenominacion = (valor: number, delta: number) => {
    setCantidadesBilletes((prev) => ({
      ...prev,
      [valor]: Math.max(0, (prev[valor] || 0) + delta),
    }));
  };

  const handleSolicitarArqueo = async () => {
    setVerificandoArqueo(true);
    setAvisoError(null);
    const turnoFresco = await cargarTurno();
    setVerificandoArqueo(false);

    if (!turnoFresco) return;
    const pend = turnoFresco.pendientes_cierre;
    if (pend && !pend.puede_cerrar) {
      setModalArqueoAbierto(false);
      setModalBloqueoAbierto(true);
      return;
    }
    setErrorModalArqueo(null);
    setModalBloqueoAbierto(false);
    setModalArqueoAbierto(true);
  };

  const handleAbrirTurno = async () => {
    if (baseInicial < 0) return;
    try {
      setAbriendoTurno(true);
      setAvisoError(null);
      await abrirTurnoCaja(Math.max(0, baseInicial));
      await cargarTurno();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (e: any) {
      setAvisoError(e.message || 'Error al abrir turno');
    } finally {
      setAbriendoTurno(false);
    }
  };

  const handleGuardarGasto = async () => {
    if (montoGasto <= 0 || !descripcionGasto.trim()) {
      setErrorModalGasto('Ingresa un monto mayor a $0 y el concepto de justificación.');
      return;
    }
    try {
      setGuardandoGasto(true);
      setErrorModalGasto(null);
      await registrarMovimientoCaja({
        tipo: 'egreso_gasto',
        monto: Math.max(0, montoGasto),
        descripcion: capitalizarPalabras(descripcionGasto),
        metodo_pago: metodoGasto,
      });
      setModalGastoAbierto(false);
      setMontoGasto(0);
      setDescripcionGasto('');
      setMetodoGasto('efectivo');
      await cargarTurno();
    } catch (e: any) {
      setErrorModalGasto(e.message || 'Error al registrar egreso');
    } finally {
      setGuardandoGasto(false);
    }
  };

  const handleConfirmarCierre = async () => {
    if (!turno) return;
    if (diferenciaArqueo !== 0 && !observacionesCierre.trim()) {
      setErrorModalArqueo(
        'Existe una diferencia en el conteo físico. Ingresa la justificación en observaciones antes de cerrar.'
      );
      return;
    }

    try {
      setCerrandoTurno(true);
      setErrorModalArqueo(null);

      // Re-verificar pendientes justo antes de enviar
      const turnoFresco = await cargarTurno();
      if (turnoFresco?.pendientes_cierre && !turnoFresco.pendientes_cierre.puede_cerrar) {
        setModalArqueoAbierto(false);
        setModalBloqueoAbierto(true);
        return;
      }

      const res = await cerrarTurnoCaja(
        Math.max(0, totalDeclaradoArqueo),
        observacionesCierre.trim() || undefined
      );

      const nuevoTicket: TicketCierreResumen = {
        id: turno.id.slice(0, 8),
        fechaApertura: turno.fecha_apertura,
        fechaCierre: new Date().toISOString(),
        cajero: turno.usuario_nombre,
        baseInicial: Number(turno.monto_apertura_base),
        totalVentas: turno.total_ventas,
        totalEfectivo: turno.total_efectivo,
        totalTransferencias: turno.total_transferencias,
        totalTarjetas: turno.total_tarjetas,
        totalEgresos: turno.total_egresos,
        esperado: res.saldo_esperado,
        declarado: res.declarado,
        diferencia: res.diferencia,
        observaciones: observacionesCierre.trim() || undefined,
      };

      setModalArqueoAbierto(false);
      setCantidadesBilletes({
        100000: 0,
        50000: 0,
        20000: 0,
        10000: 0,
        5000: 0,
        2000: 0,
      });
      setMonedasSueltas(0);
      setObservacionesCierre('');
      await cargarTurno();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }

      if (onArqueoCompletado) {
        onArqueoCompletado(nuevoTicket);
      } else {
        setTicketCierre(nuevoTicket);
      }
    } catch (e: any) {
      setErrorModalArqueo(e.message || 'Error al cerrar el turno');
    } finally {
      setCerrandoTurno(false);
    }
  };

  const formatearCOP = (val: number) => {
    return '$' + Math.round(val).toLocaleString('es-CO');
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 font-['Urbanist',sans-serif] select-none overflow-hidden">
      {/* ============================================================== */}
      {/* ESTADO 1: CAJA CERRADA (APERTURA DE TURNO)                    */}
      {/* ============================================================== */}
      {!turno && !cargando ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-lg bg-white rounded-3xl p-8 border border-slate-300 shadow-xl text-center relative overflow-hidden">
            {/* Cabecera / Branding */}
            <div className="w-16 h-16 rounded-2xl bg-[#184A35] text-white flex items-center justify-center mx-auto mb-4 shadow-md shadow-[#184A35]/20">
              <Lock className="w-8 h-8" />
            </div>

            <span className="text-[11px] font-black tracking-widest text-[#184A35] uppercase bg-[#184A35]/10 px-3 py-1 rounded-full">
              Control de Turno Obligatorio
            </span>

            <h3 className="font-black text-2xl text-[#28353E] mt-3">
              Caja Cerrada · Apertura de Turno
            </h3>
            <p className="text-xs font-semibold text-slate-500 mt-1 max-w-sm mx-auto">
              Club de Billar & Café Bar <b>El Encuentro Tocano</b>. Registra la base en efectivo antes de operar mesas y despachar comandas.
            </p>

            {avisoError && (
              <div className="mt-4 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{avisoError}</span>
              </div>
            )}

            {/* Input de Base Inicial */}
            <div className="mt-6 p-5 bg-[#EDF2F7] rounded-2xl border border-slate-300/80 text-left">
              <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block mb-2">
                Monto Base en Efectivo Físico (COP)
              </label>

              <div className="relative flex items-center">
                <span className="absolute left-4 font-mono font-black text-xl text-slate-400">
                  $
                </span>
                <input
                  type="number"
                  min={0}
                  onKeyDown={bloquearTeclasNegativas}
                  value={baseInicial || ''}
                  onChange={(e) => setBaseInicial(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="100000"
                  className="w-full pl-9 pr-4 py-3 rounded-xl bg-white border border-slate-300 text-2xl font-mono font-black text-[#28353E] focus:outline-none focus:ring-2 focus:ring-[#184A35]"
                />
              </div>

              {/* Presets Rápidos de Base */}
              <div className="flex items-center gap-2 mt-3">
                {[50000, 100000, 200000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBaseInicial(preset)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      baseInicial === preset
                        ? 'bg-[#184A35] text-white shadow-xs'
                        : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'
                    }`}
                  >
                    {formatearCOP(preset)}
                  </button>
                ))}
              </div>
            </div>

            {/* Botón Acción Principal */}
            <button
              onClick={handleAbrirTurno}
              disabled={abriendoTurno || baseInicial < 0}
              className="w-full mt-6 py-4 rounded-2xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-sm shadow-lg shadow-[#184A35]/25 flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Unlock className="w-5 h-5 stroke-[2.5]" />
              <span>{abriendoTurno ? 'Iniciando Turno...' : 'Abrir Turno de Caja'}</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* ============================================================== */}
      {/* ESTADO 2: TURNO ACTIVO (PANEL DE CONTROL FINANCIERO)          */}
      {/* ============================================================== */}
      {turno ? (
        <div className="flex-1 flex flex-col gap-3 overflow-hidden">
          {/* 1. Cinta Superior de Auditoría */}
          <div className="bg-white px-5 py-3 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between shrink-0">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#184A35] text-white flex items-center justify-center shadow-sm">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-black text-base text-[#28353E] leading-none">
                    Turno de Caja Activo
                  </h3>
                  <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Operativo
                  </span>

                  {/* Estado de requisito de cierre */}
                  {pendientes.puede_cerrar ? (
                    <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#184A35] border border-emerald-200 text-[10px] font-black">
                      <CheckCircle2 className="w-3 h-3" />
                      Todo cobrado · Listo para arqueo
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModalBloqueoAbierto(true)}
                      className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black transition-all cursor-pointer"
                    >
                      <ShieldAlert className="w-3 h-3 text-amber-700" />
                      <span>
                        Arqueo bloqueado ({pendientes.mesas_activas.length} mesa
                        {pendientes.mesas_activas.length === 1 ? '' : 's'} ·{' '}
                        {pendientes.pedidos_pendientes.length} venta
                        {pendientes.pedidos_pendientes.length === 1 ? '' : 's'} pendiente
                        {pendientes.pedidos_pendientes.length === 1 ? '' : 's'})
                      </span>
                    </button>
                  )}
                </div>
                <p className="text-xs font-semibold text-slate-500 mt-1 flex items-center gap-2">
                  <span>
                    Cajero: <b className="text-slate-800">{turno.usuario_nombre}</b>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Abierto:{' '}
                    {new Date(turno.fecha_apertura).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </p>
              </div>
            </div>

            {/* Acciones Inmediatas de Caja */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setErrorModalGasto(null);
                  setModalGastoAbierto(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-black text-xs flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
              >
                <ArrowDownRight className="w-4 h-4 text-amber-700" />
                <span>Registrar Gasto / Egreso</span>
              </button>

              <button
                onClick={handleSolicitarArqueo}
                disabled={verificandoArqueo}
                className={`px-4 py-2.5 rounded-xl font-black text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer ${
                  pendientes.puede_cerrar
                    ? 'bg-[#28353E] hover:bg-[#1a2329] text-white'
                    : 'bg-slate-800 hover:bg-slate-900 text-amber-200 border border-amber-500/40'
                }`}
              >
                <Lock className={`w-4 h-4 ${pendientes.puede_cerrar ? 'text-emerald-400' : 'text-amber-400'}`} />
                <span>
                  {verificandoArqueo ? 'Verificando...' : 'Arqueo y Cerrar Turno'}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Cuatro Tarjetas KPI Financieras en una sola fila */}
          <div
            className="grid grid-cols-4 gap-3 shrink-0"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
          >
            {/* KPI 1: Facturación Total */}
            <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-black uppercase tracking-wider">
                  Total Facturado
                </span>
                <TrendingUp className="w-4 h-4 text-blue-600" />
              </div>
              <div className="mt-2">
                <span className="font-mono font-black text-2xl text-[#28353E]">
                  {formatearCOP(turno.total_ventas)}
                </span>
                <p className="text-[10px] font-semibold text-slate-400 mt-0.5">
                  Mesas + Bar consolidado (pagado)
                </p>
              </div>
            </div>

            {/* KPI 2: Efectivo Físico Esperado */}
            <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-black uppercase tracking-wider">
                  Efectivo Esperado
                </span>
                <Banknote className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2">
                <span className="font-mono font-black text-2xl text-emerald-700">
                  {formatearCOP(turno.saldo_esperado_efectivo)}
                </span>
                <p className="text-[10px] font-semibold text-slate-400 mt-0.5">
                  Base ({formatearCOP(turno.monto_apertura_base)}) + Efec - Gastos
                </p>
              </div>
            </div>

            {/* KPI 3: Transferencias Digitales */}
            <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-black uppercase tracking-wider">
                  Nequi / Daviplata
                </span>
                <Smartphone className="w-4 h-4 text-purple-600" />
              </div>
              <div className="mt-2">
                <span className="font-mono font-black text-2xl text-purple-700">
                  {formatearCOP(turno.total_transferencias)}
                </span>
                <p className="text-[10px] font-semibold text-slate-400 mt-0.5">
                  Sin afectar efectivo de caja
                </p>
              </div>
            </div>

            {/* KPI 4: Egresos Registrados */}
            <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-black uppercase tracking-wider">
                  Gastos / Egresos
                </span>
                <ArrowDownRight className="w-4 h-4 text-rose-600" />
              </div>
              <div className="mt-2">
                <span className="font-mono font-black text-2xl text-rose-600">
                  {formatearCOP(turno.total_egresos)}
                </span>
                <p className="text-[10px] font-semibold text-slate-400 mt-0.5">
                  Salidas y compras de surtido
                </p>
              </div>
            </div>
          </div>

          {/* 3. Panel Dividido: Últimos Movimientos + Resumen de Medios de Pago */}
          <div className="flex-1 flex gap-3 overflow-hidden min-h-0">
            {/* Movimientos de Caja en Vivo */}
            <div className="flex-1 bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#28353E]" />
                  <h4 className="font-black text-sm text-[#28353E]">
                    Auditoría de Movimientos en el Turno
                  </h4>
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  {turno.ultimos_movimientos.length} operaciones
                </span>
              </div>

              {/* Lista Scrollable sin desborde */}
              <div className="flex-1 overflow-y-auto py-2 flex flex-col gap-2">
                {turno.ultimos_movimientos.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs font-semibold">
                    No hay movimientos registrados en este turno aún.
                  </div>
                ) : (
                  turno.ultimos_movimientos.map((m) => {
                    const esEgreso = m.tipo === 'egreso_gasto' || m.tipo === 'retiro_caja';
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200 transition-all text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              esEgreso
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {esEgreso ? (
                              <ArrowDownRight className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="truncate">
                            <p className="font-bold text-slate-800 truncate leading-snug">
                              {m.descripcion || (esEgreso ? 'Gasto de caja' : 'Cobro de venta')}
                            </p>
                            <span className="text-[10px] font-semibold text-slate-400 capitalize">
                              {m.metodo_pago} ·{' '}
                              {new Date(m.creado_el).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`font-mono font-black text-xs shrink-0 ${
                            esEgreso ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {esEgreso ? '-' : '+'}
                          {formatearCOP(m.monto)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Desglose Lateral por Método de Pago + Estado de Cierre */}
            <div className="w-[325px] bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between shrink-0 overflow-y-auto">
              <div className="flex flex-col gap-2">
                <h4 className="font-black text-sm text-[#28353E] pb-1.5 border-b border-slate-200">
                  Desglose por Métodos
                </h4>

                <div className="flex flex-col gap-1.5 text-xs">
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="font-bold text-slate-600 flex items-center gap-1.5">
                      <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                      Efectivo en Ventas
                    </span>
                    <b className="font-mono text-[#28353E]">
                      {formatearCOP(turno.total_efectivo)}
                    </b>
                  </div>

                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="font-bold text-slate-600 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-purple-600" />
                      Transferencias
                    </span>
                    <b className="font-mono text-[#28353E]">
                      {formatearCOP(turno.total_transferencias)}
                    </b>
                  </div>

                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="font-bold text-slate-600 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      Datáfono / Tarjetas
                    </span>
                    <b className="font-mono text-[#28353E]">
                      {formatearCOP(turno.total_tarjetas)}
                    </b>
                  </div>
                </div>

                <div className="mt-1 p-2.5 rounded-xl bg-[#EDF2F7] border border-slate-300 flex flex-col gap-1 text-xs">
                  <span className="text-[10px] font-black uppercase text-slate-500">
                    Balance del Cajón
                  </span>
                  <div className="flex justify-between text-slate-700">
                    <span>Base Inicial (Fija):</span>
                    <b className="font-mono">{formatearCOP(turno.monto_apertura_base)}</b>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Efectivo cobrado:</span>
                    <b className="font-mono text-emerald-700">
                      +{formatearCOP(turno.total_efectivo)}
                    </b>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Egresos / Gastos:</span>
                    <b className="font-mono text-rose-600">
                      -{formatearCOP(turno.total_egresos)}
                    </b>
                  </div>
                  <div className="pt-1.5 border-t border-slate-300 flex justify-between items-center font-black text-[#28353E]">
                    <span>Total en Cajón:</span>
                    <span className="font-mono text-emerald-800 text-sm">
                      {formatearCOP(turno.saldo_esperado_efectivo)}
                    </span>
                  </div>
                </div>

                {/* Tarjeta de estado de requisito para Arqueo */}
                {!pendientes.puede_cerrar ? (
                  <div
                    onClick={() => setModalBloqueoAbierto(true)}
                    className="p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-300 flex flex-col gap-1 text-xs cursor-pointer transition-all"
                  >
                    <div className="flex items-center justify-between text-amber-900 font-black">
                      <span className="flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
                        Pendiente por cobrar
                      </span>
                      <span className="font-mono text-amber-900">
                        {formatearCOP(pendientes.total_pendiente_general)}
                      </span>
                    </div>
                    <p className="text-[10.5px] font-semibold text-amber-800 leading-tight">
                      {pendientes.mesas_activas.length > 0 &&
                        `${pendientes.mesas_activas.length} mesa(s) con tiempo activo`}
                      {pendientes.mesas_activas.length > 0 &&
                        pendientes.pedidos_pendientes.length > 0 &&
                        ' · '}
                      {pendientes.pedidos_pendientes.length > 0 &&
                        `${pendientes.pedidos_pendientes.length} venta(s) sin pagar`}
                      . Toca para ver detalle.
                    </p>
                  </div>
                ) : (
                  <div className="px-2.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
                    <span className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      Sin cuentas ni mesas abiertas
                    </span>
                    <b className="text-[10px] uppercase tracking-wider font-black text-[#184A35]">
                      Habilitado
                    </b>
                  </div>
                )}
              </div>

              <button
                onClick={handleSolicitarArqueo}
                disabled={verificandoArqueo}
                className="w-full py-2.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs shadow-md shadow-[#184A35]/20 flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer mt-2 shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {verificandoArqueo ? 'Verificando Estado...' : 'Proceder al Arqueo Físico'}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ============================================================== */}
      {/* MODAL 1: BLOQUEO DE ARQUEO (CUENTAS O MESAS PENDIENTES)        */}
      {/* ============================================================== */}
      {modalBloqueoAbierto && turno && (
        <div
          className="overlay show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalBloqueoAbierto(false);
          }}
        >
          <div className="modal" style={{ width: 'min(740px, 95vw)' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '11px',
                    background: '#184A35',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <div className="m-title">Arqueo Bloqueado · Cuentas o Mesas Pendientes</div>
                  <div className="m-sub">
                    Solo puedes hacer arqueo cuando todo esté pagado y no quede tiempo en mesas ni ventas pendientes
                  </div>
                </div>
              </div>
              <button className="x" onClick={() => setModalBloqueoAbierto(false)}>
                ✕
              </button>
            </div>

            <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Banner resumen del bloqueo */}
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '14px',
                  background: '#FFFBEB',
                  border: '1.5px solid #FCD34D',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <AlertCircle className="w-5 h-5 text-amber-700 shrink-0" />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#78350F' }}>
                      Hay {totalItemsPendientes} pendiente{totalItemsActivePlural(totalItemsPendientes)} por liquidar antes de cerrar el turno
                    </div>
                    <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#92400E' }}>
                      Cobra todas las cuentas abiertas y finaliza el tiempo de las mesas en juego para habilitar el arqueo.
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      color: '#92400E',
                    }}
                  >
                    Por Cobrar Estimado
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '16px',
                      fontWeight: 900,
                      color: '#78350F',
                    }}
                  >
                    {formatearCOP(pendientes.total_pendiente_general)}
                  </div>
                </div>
              </div>

              {/* Dos columnas: Mesas con Tiempo Activo + Ventas Pendientes */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '14px',
                }}
              >
                {/* Columna 1: Mesas con tiempo corriendo/pausado */}
                <div
                  style={{
                    background: '#fff',
                    borderRadius: '14px',
                    border: '1px solid #CBD5E1',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingBottom: '8px',
                      borderBottom: '1px solid #E2E8F0',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: '#28353E',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <Clock className="w-3.5 h-3.5 text-emerald-700" />
                      Mesas con Tiempo ({pendientes.mesas_activas.length})
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        color: '#184A35',
                      }}
                    >
                      {formatearCOP(pendientes.total_pendiente_mesas)}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                      maxHeight: '210px',
                      overflowY: 'auto',
                    }}
                  >
                    {pendientes.mesas_activas.length === 0 ? (
                      <div
                        style={{
                          padding: '22px 10px',
                          textAlign: 'center',
                          color: '#15803D',
                          fontSize: '12px',
                          fontWeight: 700,
                          background: '#F0FDF4',
                          borderRadius: '10px',
                          border: '1px dashed #BBF7D0',
                        }}
                      >
                        ✓ Todas las mesas están disponibles
                      </div>
                    ) : (
                      pendientes.mesas_activas.map((m) => (
                        <div
                          key={m.id}
                          style={{
                            padding: '9px 11px',
                            borderRadius: '10px',
                            background: '#F8FAFC',
                            border: '1px solid #E2E8F0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontSize: '12.5px',
                                fontWeight: 800,
                                color: '#28353E',
                              }}
                            >
                              {m.nombre}
                            </div>
                            <div
                              style={{
                                fontSize: '11px',
                                fontWeight: 600,
                                color: '#64748B',
                              }}
                            >
                              {m.estado === 'pausada' ? 'En pausa' : 'En juego'} · {m.duracion}
                            </div>
                          </div>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '12.5px',
                              fontWeight: 800,
                              color: '#B45309',
                            }}
                          >
                            {formatearCOP(m.costo_tiempo)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {pendientes.mesas_activas.length > 0 && onIrAModulo && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalBloqueoAbierto(false);
                        onIrAModulo('mesas');
                      }}
                      className="btn"
                      style={{
                        marginTop: 'auto',
                        width: '100%',
                        justifyContent: 'center',
                        fontSize: '12px',
                        padding: '8px 12px',
                      }}
                    >
                      <span>Ir a Mapa de Mesas</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Columna 2: Ventas y cuentas pendientes */}
                <div
                  style={{
                    background: '#fff',
                    borderRadius: '14px',
                    border: '1px solid #CBD5E1',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingBottom: '8px',
                      borderBottom: '1px solid #E2E8F0',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: '#28353E',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <Receipt className="w-3.5 h-3.5 text-rose-600" />
                      Ventas Pendientes ({pendientes.pedidos_pendientes.length})
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        color: '#BE123C',
                      }}
                    >
                      {formatearCOP(pendientes.total_pendiente_pedidos)}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                      maxHeight: '210px',
                      overflowY: 'auto',
                    }}
                  >
                    {pendientes.pedidos_pendientes.length === 0 ? (
                      <div
                        style={{
                          padding: '22px 10px',
                          textAlign: 'center',
                          color: '#15803D',
                          fontSize: '12px',
                          fontWeight: 700,
                          background: '#F0FDF4',
                          borderRadius: '10px',
                          border: '1px dashed #BBF7D0',
                        }}
                      >
                        ✓ Sin ventas ni cuentas por cobrar
                      </div>
                    ) : (
                      pendientes.pedidos_pendientes.map((p) => (
                        <div
                          key={p.id}
                          style={{
                            padding: '9px 11px',
                            borderRadius: '10px',
                            background: '#F8FAFC',
                            border: '1px solid #E2E8F0',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '12.5px',
                                fontWeight: 800,
                                color: '#28353E',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {p.titular}
                            </div>
                            <div
                              style={{
                                fontSize: '10.5px',
                                fontWeight: 600,
                                color: '#64748B',
                              }}
                            >
                              {p.codigo_pedido}
                              {p.mesa_numero ? ` · Mesa ${p.mesa_numero}` : ' · Barra'}
                            </div>
                          </div>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '12.5px',
                              fontWeight: 800,
                              color: '#BE123C',
                              flexShrink: 0,
                            }}
                          >
                            {formatearCOP(p.total_pedido)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {pendientes.pedidos_pendientes.length > 0 && onIrAModulo && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalBloqueoAbierto(false);
                        onIrAModulo('pedidos');
                      }}
                      className="btn"
                      style={{
                        marginTop: 'auto',
                        width: '100%',
                        justifyContent: 'center',
                        fontSize: '12px',
                        padding: '8px 12px',
                      }}
                    >
                      <span>Ir a Ventas y Pedidos</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setModalBloqueoAbierto(false)}
              >
                Cerrar
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={verificandoArqueo}
                onClick={handleSolicitarArqueo}
              >
                <RefreshCw className={`w-4 h-4 ${verificandoArqueo ? 'animate-spin' : ''}`} />
                <span>{verificandoArqueo ? 'Verificando...' : 'Verificar de Nuevo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: REGISTRAR GASTO / EGRESO MENOR                       */}
      {/* ============================================================== */}
      {modalGastoAbierto && (
        <div
          className="overlay show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalGastoAbierto(false);
          }}
        >
          <div className="modal" style={{ width: 'min(520px, 95vw)' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '11px',
                    background: '#184A35',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ArrowDownRight className="w-5 h-5" />
                </div>
                <div>
                  <div className="m-title">Registrar Gasto o Egreso</div>
                  <div className="m-sub">
                    Salida de dinero justificada del turno activo
                  </div>
                </div>
              </div>
              <button className="x" onClick={() => setModalGastoAbierto(false)}>
                ✕
              </button>
            </div>

            <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {errorModalGasto && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '11px',
                    background: '#FFF1F2',
                    border: '1px solid #FECDD3',
                    color: '#BE123C',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                >
                  {errorModalGasto}
                </div>
              )}

              <div>
                <span className="f-label">Monto del Gasto / Egreso (COP)</span>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span
                    style={{
                      position: 'absolute',
                      left: '14px',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 800,
                      fontSize: '16px',
                      color: '#64748B',
                    }}
                  >
                    $
                  </span>
                  <input
                    type="number"
                    min={0}
                    onKeyDown={bloquearTeclasNegativas}
                    value={montoGasto || ''}
                    onChange={(e) => {
                      setMontoGasto(Math.max(0, Number(e.target.value) || 0));
                      setErrorModalGasto(null);
                    }}
                    placeholder="Ej: 25000"
                    className="f-input"
                    style={{
                      paddingLeft: '32px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '18px',
                      fontWeight: 800,
                    }}
                  />
                </div>
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                  {[10000, 20000, 50000, 100000].map((montoPreset) => (
                    <button
                      key={montoPreset}
                      type="button"
                      onClick={() => setMontoGasto((prev) => prev + montoPreset)}
                      style={{
                        flex: 1,
                        padding: '6px 8px',
                        borderRadius: '9px',
                        border: '1px solid #CBD5E1',
                        background: '#fff',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        color: '#28353E',
                        cursor: 'pointer',
                      }}
                    >
                      +{(montoPreset / 1000).toFixed(0)}k
                    </button>
                  ))}
                  {montoGasto > 0 && (
                    <button
                      type="button"
                      onClick={() => setMontoGasto(0)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '9px',
                        border: '1px solid #FECDD3',
                        background: '#FFF1F2',
                        fontSize: '11px',
                        fontWeight: 800,
                        color: '#BE123C',
                        cursor: 'pointer',
                      }}
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>

              <div>
                <span className="f-label">Medio de Salida</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  {[
                    { id: 'efectivo', label: 'Efectivo Caja' },
                    { id: 'nequi', label: 'Nequi' },
                    { id: 'transferencia', label: 'Transferencia' },
                  ].map((mp) => {
                    const activoMp = metodoGasto === mp.id;
                    return (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => setMetodoGasto(mp.id as any)}
                        style={{
                          padding: '9px 10px',
                          borderRadius: '10px',
                          border: activoMp ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                          background: activoMp ? '#184A35' : '#fff',
                          color: activoMp ? '#fff' : '#28353E',
                          fontSize: '12px',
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

              <div>
                <span className="f-label">Concepto / Justificación *</span>
                <input
                  type="text"
                  value={descripcionGasto}
                  onChange={(e) => {
                    setDescripcionGasto(e.target.value);
                    setErrorModalGasto(null);
                  }}
                  placeholder="Ej: Compra de hielo, insumos cafetería, transporte..."
                  className="f-input"
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                  {CONCEPTOS_RAPIDOS_GASTO.map((conc) => (
                    <button
                      key={conc}
                      type="button"
                      onClick={() => setDescripcionGasto(conc)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: '1px solid #CBD5E1',
                        background: descripcionGasto === conc ? '#E2E8F0' : '#fff',
                        fontSize: '11px',
                        fontWeight: 700,
                        color: '#475569',
                        cursor: 'pointer',
                      }}
                    >
                      {conc}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setModalGastoAbierto(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={handleGuardarGasto}
                disabled={guardandoGasto || montoGasto <= 0 || !descripcionGasto.trim()}
              >
                {guardandoGasto ? 'Guardando...' : 'Confirmar Egreso'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: CALCULADORA TÁCTICA DE ARQUEO & CIERRE (2 COLUMNAS)   */}
      {/* ============================================================== */}
      {modalArqueoAbierto && turno && (
        <div
          className="overlay show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalArqueoAbierto(false);
          }}
        >
          <div className="modal" style={{ width: 'min(840px, 95vw)' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '11px',
                    background: '#184A35',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <div className="m-title">
                    Arqueo de Turno · Calculadora de Billetes COP
                  </div>
                  <div className="m-sub">
                    Conteo físico del cajón · Todas las mesas y cuentas están saldadas
                  </div>
                </div>
              </div>
              <button className="x" onClick={() => setModalArqueoAbierto(false)}>
                ✕
              </button>
            </div>

            <div
              className="m-body"
              style={{
                display: 'grid',
                gridTemplateColumns: '1.25fr 1fr',
                gap: '16px',
                alignItems: 'start',
              }}
            >
              {/* COLUMNA IZQUIERDA: Conteo de Billetes y Monedas */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span className="f-label" style={{ marginBottom: 0 }}>
                    1. Conteo de Billetes por Denominación
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCantidadesBilletes({
                        100000: 0,
                        50000: 0,
                        20000: 0,
                        10000: 0,
                        5000: 0,
                        2000: 0,
                      });
                      setMonedasSueltas(0);
                    }}
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#64748B',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Reiniciar conteo
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '8px',
                  }}
                >
                  {DENOMINACIONES.map((den) => {
                    const cant = cantidadesBilletes[den.valor] || 0;
                    const subtotal = den.valor * cant;
                    return (
                      <div
                        key={den.valor}
                        style={{
                          padding: '10px',
                          borderRadius: '12px',
                          background: '#fff',
                          border: cant > 0 ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 900,
                              fontSize: '12.5px',
                              color: '#28353E',
                            }}
                          >
                            {den.label}
                          </span>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '10.5px',
                              fontWeight: 800,
                              color: cant > 0 ? '#184A35' : '#94A3B8',
                            }}
                          >
                            {formatearCOP(subtotal)}
                          </span>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#F8FAFC',
                            padding: '4px 6px',
                            borderRadius: '9px',
                            border: '1px solid #E2E8F0',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleIncrementarDenominacion(den.valor, -1)}
                            className="w-6 h-6 rounded flex items-center justify-center text-slate-600 hover:bg-rose-50 hover:text-rose-600 font-black cursor-pointer"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min={0}
                            onKeyDown={bloquearTeclasNegativas}
                            value={cant || ''}
                            placeholder="0"
                            onChange={(e) =>
                              setCantidadesBilletes((prev) => ({
                                ...prev,
                                [den.valor]: Math.max(0, parseInt(e.target.value) || 0),
                              }))
                            }
                            className="w-11 text-center font-mono font-black text-xs text-[#28353E] bg-transparent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleIncrementarDenominacion(den.valor, 1)}
                            className="w-6 h-6 rounded flex items-center justify-center text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 font-black cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Monedas Sueltas */}
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '12px',
                    background: '#fff',
                    border: '1px solid #CBD5E1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Coins className="w-4 h-4 text-amber-600" />
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#28353E' }}>
                      Monedas Sueltas Totales (COP)
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    onKeyDown={bloquearTeclasNegativas}
                    value={monedasSueltas || ''}
                    onChange={(e) =>
                      setMonedasSueltas(Math.max(0, parseInt(e.target.value) || 0))
                    }
                    placeholder="0"
                    className="f-input"
                    style={{
                      width: '135px',
                      textAlign: 'right',
                      padding: '6px 10px',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 800,
                      fontSize: '13px',
                    }}
                  />
                </div>
              </div>

              {/* COLUMNA DERECHA: Balance Comparativo y Observaciones */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <span className="f-label" style={{ marginBottom: 0 }}>
                  2. Resumen de Cuadre de Caja
                </span>

                <div
                  style={{
                    padding: '14px',
                    borderRadius: '14px',
                    background: '#fff',
                    border: '1px solid #CBD5E1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '12px',
                      color: '#475569',
                    }}
                  >
                    <span>Base inicial apertura:</span>
                    <b style={{ fontFamily: 'var(--font-mono)', color: '#28353E' }}>
                      {formatearCOP(turno.monto_apertura_base)}
                    </b>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '12px',
                      color: '#475569',
                    }}
                  >
                    <span>Ventas en efectivo:</span>
                    <b style={{ fontFamily: 'var(--font-mono)', color: '#15803D' }}>
                      +{formatearCOP(turno.total_efectivo)}
                    </b>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '12px',
                      color: '#475569',
                    }}
                  >
                    <span>Gastos / Egresos:</span>
                    <b style={{ fontFamily: 'var(--font-mono)', color: '#BE123C' }}>
                      -{formatearCOP(turno.total_egresos)}
                    </b>
                  </div>

                  <div
                    style={{
                      paddingTop: '8px',
                      borderTop: '1px dashed #CBD5E1',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#28353E' }}>
                      Esperado en Cajón:
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '15px',
                        fontWeight: 900,
                        color: '#28353E',
                      }}
                    >
                      {formatearCOP(saldoEsperado)}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#184A35' }}>
                      Físico Contado:
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '17px',
                        fontWeight: 900,
                        color: '#184A35',
                      }}
                    >
                      {formatearCOP(totalDeclaradoArqueo)}
                    </span>
                  </div>

                  <div
                    style={{
                      marginTop: '4px',
                      padding: '8px 10px',
                      borderRadius: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background:
                        diferenciaArqueo === 0
                          ? '#ECFDF5'
                          : diferenciaArqueo > 0
                          ? '#EFF6FF'
                          : '#FFF1F2',
                      border:
                        diferenciaArqueo === 0
                          ? '1px solid #A7F3D0'
                          : diferenciaArqueo > 0
                          ? '1px solid #BFDBFE'
                          : '1px solid #FECDD3',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        color:
                          diferenciaArqueo === 0
                            ? '#065F46'
                            : diferenciaArqueo > 0
                            ? '#1E40AF'
                            : '#9F1239',
                      }}
                    >
                      Resultado
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '12.5px',
                        fontWeight: 900,
                        color:
                          diferenciaArqueo === 0
                            ? '#065F46'
                            : diferenciaArqueo > 0
                            ? '#1E40AF'
                            : '#BE123C',
                      }}
                    >
                      {diferenciaArqueo === 0
                        ? '✓ Caja Cuadrada ($0)'
                        : diferenciaArqueo > 0
                        ? `+${formatearCOP(diferenciaArqueo)} (Sobrante)`
                        : `${formatearCOP(diferenciaArqueo)} (Faltante)`}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '14px',
                    background: diferenciaArqueo !== 0 ? '#FFFBEB' : '#ffffff',
                    border:
                      diferenciaArqueo !== 0
                        ? '1.5px solid #FCD34D'
                        : '1px solid #CBD5E1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: diferenciaArqueo !== 0 ? '#92400E' : '#475569',
                      }}
                    >
                      Justificación / Observaciones
                    </span>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '10px',
                        fontWeight: 800,
                        background: diferenciaArqueo !== 0 ? '#FEF2F2' : '#F1F5F9',
                        border:
                          diferenciaArqueo !== 0
                            ? '1px solid #FECDD3'
                            : '1px solid #CBD5E1',
                        color: diferenciaArqueo !== 0 ? '#BE123C' : '#64748B',
                      }}
                    >
                      {diferenciaArqueo !== 0 ? 'Obligatorio por descuadre' : 'Opcional'}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={observacionesCierre}
                    onChange={(e) => {
                      setObservacionesCierre(e.target.value);
                      setErrorModalArqueo(null);
                    }}
                    placeholder={
                      diferenciaArqueo !== 0
                        ? 'Explica el motivo del sobrante o faltante...'
                        : 'Comentarios adicionales del cierre de turno...'
                    }
                    className="f-input"
                    style={{
                      background: '#ffffff',
                      borderColor:
                        diferenciaArqueo !== 0 && !observacionesCierre.trim()
                          ? '#F59E0B'
                          : '#CBD5E1',
                    }}
                  />

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {(diferenciaArqueo !== 0
                      ? ['Propina en cajón', 'Ajuste de vueltas', 'Sencillo / Monedas']
                      : ['Entrega sin novedad', 'Todo cuadrado']
                    ).map((motivoRapido) => (
                      <button
                        key={motivoRapido}
                        type="button"
                        onClick={() => {
                          setObservacionesCierre(motivoRapido);
                          setErrorModalArqueo(null);
                        }}
                        style={{
                          padding: '4px 9px',
                          borderRadius: '999px',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          background:
                            observacionesCierre === motivoRapido ? '#184A35' : '#ffffff',
                          color:
                            observacionesCierre === motivoRapido ? '#ffffff' : '#475569',
                          border:
                            observacionesCierre === motivoRapido
                              ? '1px solid #184A35'
                              : '1px solid #CBD5E1',
                          cursor: 'pointer',
                        }}
                      >
                        {motivoRapido}
                      </button>
                    ))}
                  </div>
                </div>

                {errorModalArqueo && (
                  <div
                    style={{
                      padding: '9px 12px',
                      borderRadius: '10px',
                      background: '#FFF1F2',
                      border: '1px solid #FECDD3',
                      color: '#BE123C',
                      fontSize: '11.5px',
                      fontWeight: 700,
                    }}
                  >
                    {errorModalArqueo}
                  </div>
                )}
              </div>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setModalArqueoAbierto(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={handleConfirmarCierre}
                disabled={cerrandoTurno}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {cerrandoTurno ? 'Cerrando Turno y Sesión...' : 'Confirmar Arqueo y Cerrar Sesión'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: COMPROBANTE TÉRMICO DE CIERRE (TIRILLA 80MM)          */}
      {/* ============================================================== */}
      {ticketCierre && (
        <div
          className="overlay show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTicketCierre(null);
          }}
        >
          <div className="modal" style={{ width: 'min(460px, 95vw)' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '11px',
                    background: '#184A35',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <div className="m-title">Comprobante de Cierre #{ticketCierre.id}</div>
                  <div className="m-sub">Resumen oficial del arqueo y turno finalizado</div>
                </div>
              </div>
              <button className="x" onClick={() => setTicketCierre(null)}>
                ✕
              </button>
            </div>

            <div className="m-body">
              <div className="bg-white rounded-2xl p-4 border border-slate-300 font-mono text-xs flex flex-col gap-3">
                {/* Header del Ticket */}
                <div className="text-center pb-2 border-b border-dashed border-slate-300">
                  <b className="text-sm font-black text-slate-900 block uppercase">
                    El Encuentro Tocano
                  </b>
                  <span className="text-[10px] text-slate-500 block">
                    Club de Billar & Café Bar
                  </span>
                  <span className="text-[9.5px] text-slate-400 block mt-0.5">
                    Tocancipá · NIT: 900.824.112-1
                  </span>
                  <div className="mt-2 py-0.5 px-2 bg-slate-100 rounded text-[10px] font-bold text-slate-700 inline-block">
                    COMPROBANTE DE CIERRE DE TURNO #{ticketCierre.id}
                  </div>
                </div>

                {/* Datos del Turno */}
                <div className="flex flex-col gap-1 text-[11px] text-slate-600">
                  <div className="flex justify-between">
                    <span>Cajero:</span>
                    <b className="text-slate-900">{ticketCierre.cajero}</b>
                  </div>
                  <div className="flex justify-between">
                    <span>Apertura:</span>
                    <span>
                      {new Date(ticketCierre.fechaApertura).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cierre:</span>
                    <span>
                      {new Date(ticketCierre.fechaCierre).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                {/* Desglose de Ventas */}
                <div className="py-2 border-y border-dashed border-slate-300 flex flex-col gap-1 text-[11px]">
                  <div className="flex justify-between text-slate-700">
                    <span>Ventas Totales:</span>
                    <b className="font-bold">{formatearCOP(ticketCierre.totalVentas)}</b>
                  </div>
                  <div className="flex justify-between text-slate-500 text-[10px]">
                    <span>• En Efectivo:</span>
                    <span>{formatearCOP(ticketCierre.totalEfectivo)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 text-[10px]">
                    <span>• Transferencias:</span>
                    <span>{formatearCOP(ticketCierre.totalTransferencias)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 text-[10px]">
                    <span>• Datáfono:</span>
                    <span>{formatearCOP(ticketCierre.totalTarjetas)}</span>
                  </div>
                </div>

                {/* Balance Físico de Caja */}
                <div className="flex flex-col gap-1 text-[11px]">
                  <div className="flex justify-between text-slate-700">
                    <span>Base Inicial:</span>
                    <b>{formatearCOP(ticketCierre.baseInicial)}</b>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Gastos / Egresos:</span>
                    <b className="text-rose-600">
                      -{formatearCOP(ticketCierre.totalEgresos)}
                    </b>
                  </div>
                  <div className="flex justify-between text-slate-800 font-bold pt-1 border-t border-slate-200">
                    <span>Saldo Esperado:</span>
                    <span>{formatearCOP(ticketCierre.esperado)}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-black">
                    <span>Efectivo Contado:</span>
                    <span>{formatearCOP(ticketCierre.declarado)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-300 font-black text-xs">
                    <span>Diferencia:</span>
                    <span
                      className={
                        ticketCierre.diferencia === 0
                          ? 'text-emerald-700'
                          : ticketCierre.diferencia > 0
                          ? 'text-blue-700'
                          : 'text-rose-700'
                      }
                    >
                      {ticketCierre.diferencia === 0
                        ? 'CUADRADA ($0)'
                        : ticketCierre.diferencia > 0
                        ? `SOBRANTE (+${formatearCOP(ticketCierre.diferencia)})`
                        : `FALTANTE (${formatearCOP(ticketCierre.diferencia)})`}
                    </span>
                  </div>
                </div>

                {ticketCierre.observaciones && (
                  <p className="text-[10px] text-slate-500 italic mt-1">
                    Obs: {ticketCierre.observaciones}
                  </p>
                )}

                {/* Firmas */}
                <div className="grid grid-cols-2 gap-4 pt-5 mt-1 border-t border-dashed border-slate-300 text-center text-[10px] text-slate-400">
                  <div>
                    <div className="border-b border-slate-400 mb-1" />
                    <span>Firma Cajero</span>
                  </div>
                  <div>
                    <div className="border-b border-slate-400 mb-1" />
                    <span>Firma Administrador</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setTicketCierre(null)}
              >
                Cerrar
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => window.print()}
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Ticket</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function totalItemsActivePlural(n: number): string {
  return n === 1 ? '' : 's';
}
