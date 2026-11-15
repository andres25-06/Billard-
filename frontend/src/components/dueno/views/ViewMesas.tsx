'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Beer,
  Tag,
  Play,
  Check,
  Users,
  CreditCard,
  Plus,
  Lightbulb,
  X,
  MapPin,
  Clock,
  DollarSign,
  Smartphone,
  Zap,
  Search,
  UserPlus,
  ChevronDown,
} from 'lucide-react';
import {
  fetchClientes,
  guardarCliente,
  toggleLuzMesa,
  actualizarPuntosJugador,
  cargarTiempoACuenta,
  reanudarMesa,
} from '@/lib/api';

interface Jugador {
  id: string;
  nombre: string;
  puntos_carambolas: number;
  posicion: number;
  consumo_bar?: number;
  es_turno?: boolean;
}

interface SesionMesa {
  sesion_id: string;
  modalidad_tiempo: string;
  minutos_prepago: number;
  hora_inicio: string;
  tarifa_hora_aplicada: number;
  minutos_transcurridos: number;
  segundos_transcurridos?: number;
  costo_tiempo: number;
  total_pedidos: number;
  total_acumulado: number;
  jugadores: Jugador[];
  marcador_jugadores?: Jugador[];
  marcador_set?: { numero_set: number; estado: string; turno_posicion: number } | null;
}

export interface Mesa {
  id: string;
  numero: number;
  nombre: string;
  tipo: string;
  tarifa_por_hora: number;
  estado: string;
  sesion?: SesionMesa | null;
}

interface ViewMesasProps {
  mesas: Mesa[];
  onAbrirMesa: (mesaId: string, data: any) => Promise<void>;
  onCerrarMesa: (mesaId: string, metodoPago: string, deportista?: string) => Promise<void>;
  onAbrirPedidoMesa: (mesaId: string) => void;
}

export default function ViewMesas({
  mesas,
  onAbrirMesa,
  onCerrarMesa,
  onAbrirPedidoMesa,
}: ViewMesasProps) {
  const [mesaSeleccionadaId, setMesaSeleccionadaId] = useState<string>(mesas[0]?.id || '');
  const [modalAbrir, setModalAbrir] = useState<Mesa | null>(null);
  const [modalCobrar, setModalCobrar] = useState<Mesa | null>(null);
  const [modalNuevoTiempo, setModalNuevoTiempo] = useState<Mesa | null>(null);
  const [jugadorCuenta, setJugadorCuenta] = useState('');
  const [busquedaJugadorCuenta, setBusquedaJugadorCuenta] = useState('');
  const [modalPagoRealizado, setModalPagoRealizado] = useState<{
    mesaNumero: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!modalPagoRealizado) return;
    const timer = setTimeout(() => {
      setModalPagoRealizado(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [modalPagoRealizado]);
  const [lucesEstado, setLucesEstado] = useState<Record<string, boolean>>({});

  // Formulario apertura
  const [modalidadTiempo, setModalidadTiempo] = useState<'libre' | 'prepago'>('libre');
  const [bloquePrepago, setBloquePrepago] = useState<number>(60);
  const [jugadoresCuenta, setJugadoresCuenta] = useState<string[]>(['Mesa']);
  const [nuevoJugadorInput, setNuevoJugadorInput] = useState<string>('');
  const [clientesBD, setClientesBD] = useState<
    Array<{
      id: string;
      codigo?: string;
      nombre: string;
      apodo?: string;
      referencia?: string;
      nombre_cuenta?: string;
      visitas?: number;
    }>
  >([]);
  const [menuClientesAbierto, setMenuClientesAbierto] = useState<boolean>(false);
  const [modalNuevoCliente, setModalNuevoCliente] = useState<boolean>(false);
  const [nuevoClienteNombre, setNuevoClienteNombre] = useState<string>('');
  const [nuevoClienteApodo, setNuevoClienteApodo] = useState<string>('');
  const [nuevoClienteReferencia, setNuevoClienteReferencia] = useState<string>('');
  const [nuevoClienteTelefono, setNuevoClienteTelefono] = useState<string>('');
  const [errorNuevoCliente, setErrorNuevoCliente] = useState<string>('');
  const [guardandoNuevoCliente, setGuardandoNuevoCliente] = useState<boolean>(false);

  const handleGuardarNuevoClienteModal = async () => {
    const limpio = nuevoClienteNombre.trim();
    if (!limpio) return;
    try {
      setGuardandoNuevoCliente(true);
      setErrorNuevoCliente('');
      const res = await guardarCliente(
        limpio,
        nuevoClienteApodo.trim() || undefined,
        nuevoClienteTelefono.trim() || undefined,
        nuevoClienteReferencia.trim() || undefined,
        true
      );
      const etiqueta =
        res?.cliente && nuevoClienteReferencia.trim()
          ? `${res.cliente.nombre} (${nuevoClienteReferencia.trim()})`
          : res?.cliente?.nombre || limpio;
      if (res?.cliente) {
        setClientesBD((prev) => [res.cliente, ...prev]);
      }
      if (!jugadoresCuenta.some((j) => j.toLowerCase() === etiqueta.toLowerCase())) {
        setJugadoresCuenta((prev) => [...prev, etiqueta]);
      }
      setNuevoClienteNombre('');
      setNuevoClienteApodo('');
      setNuevoClienteReferencia('');
      setNuevoClienteTelefono('');
      setErrorNuevoCliente('');
      setModalNuevoCliente(false);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (e: any) {
      setErrorNuevoCliente(e.message || 'Error al registrar cliente');
    } finally {
      setGuardandoNuevoCliente(false);
    }
  };

  const handleAgregarJugadorDesdeMenu = async (nombre: string) => {
    const limpio = nombre.trim();
    if (!limpio) return;
    const existeEnBD = clientesBD.some(
      (c) =>
        c.nombre.toLowerCase() === limpio.toLowerCase() ||
        (c.nombre_cuenta || '').toLowerCase() === limpio.toLowerCase()
    );
    if (!existeEnBD) {
      try {
        const res = await guardarCliente(limpio);
        if (res?.cliente) {
          setClientesBD((prev) => [res.cliente, ...prev]);
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
        }
      } catch (e) {
        console.error('Error registrando cliente:', e);
      }
    }
    if (!jugadoresCuenta.some((j) => j.toLowerCase() === limpio.toLowerCase())) {
      setJugadoresCuenta((prev) => [...prev, limpio]);
    }
    setNuevoJugadorInput('');
    setMenuClientesAbierto(false);
  };

  useEffect(() => {
    if (!mesaSeleccionadaId && mesas.length > 0) {
      const enJuego = mesas.find((m) => m.estado === 'en_juego');
      setMesaSeleccionadaId(enJuego ? enJuego.id : mesas[0].id);
    }
  }, [mesas, mesaSeleccionadaId]);

  useEffect(() => {
    const cargarClientesBD = () => {
      fetchClientes()
        .then((res) => setClientesBD(res.clientes || []))
        .catch((err) => console.error('Error cargando clientes de BD:', err));
    };
    cargarClientesBD();
    window.addEventListener('billard_chamo_pedidos_actualizados', cargarClientesBD);
    return () => {
      window.removeEventListener('billard_chamo_pedidos_actualizados', cargarClientesBD);
    };
  }, [modalAbrir]);

  const getInitials = (nombre: string) => {
    if (!nombre) return 'ME';
    const clean = nombre.trim();
    if (clean.toLowerCase() === 'mesa') return 'ME';
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

  // Formulario cobro / cierre de mesa
  const [modoCierreMesa, setModoCierreMesa] = useState<'liquidar' | 'pasar_a_cuenta'>('liquidar');
  const [metodoPagoSeleccionado, setMetodoPagoSeleccionado] = useState<string>('efectivo');
  const [efectivoRecibido, setEfectivoRecibido] = useState<number>(0);
  const [titularCobro, setTitularCobro] = useState<string>('');
  const [busquedaTitularCobro, setBusquedaTitularCobro] = useState<string>('');

  // Cronómetro sincronizado con el servidor (sin saltos ni desfases)
  const [ahoraMs, setAhoraMs] = useState<number>(() => Date.now());
  const baseStartMapRef = useRef<Record<string, number>>({});
  useEffect(() => {
    const now = Date.now();
    for (const m of mesas) {
      const s = m.sesion;
      if (!s) continue;
      const serverSeg = s.segundos_transcurridos ?? s.minutos_transcurridos * 60;
      const candidate = now - serverSeg * 1000;
      const prev = baseStartMapRef.current[s.sesion_id];
      if (prev === undefined || m.estado === 'pausa' || Math.abs(candidate - prev) > 1500) {
        baseStartMapRef.current[s.sesion_id] = candidate;
      }
    }
  }, [mesas]);
  useEffect(() => {
    const timer = setInterval(() => {
      setAhoraMs(Date.now());
    }, 250);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modalCobrar) setModalCobrar(null);
        if (modalAbrir) setModalAbrir(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalCobrar, modalAbrir]);

  const mesasEnJuego = mesas.filter((m) => m.estado === 'en_juego' || m.estado === 'pausa').length;
  const mesaActiva = mesas.find((m) => m.id === mesaSeleccionadaId) || mesas[0];

  const segundosSesion = (s: SesionMesa, pausada: boolean) => {
    const base = s.segundos_transcurridos ?? s.minutos_transcurridos * 60;
    if (pausada) return base;
    const startMs = baseStartMapRef.current[s.sesion_id];
    if (startMs !== undefined) {
      return Math.max(0, Math.floor((ahoraMs - startMs) / 1000));
    }
    return base;
  };

  const formatearTiempo = (totalSegundos: number) => {
    const total = Math.max(0, Math.floor(totalSegundos));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const formatearDuracionHumana = (minutos?: number) => {
    const total = Math.max(0, Math.floor(Number(minutos || 0)));
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h > 0 && m > 0) return `${h} h ${m} min`;
    if (h > 0) return `${h} h`;
    return `${m} min`;
  };

  const handleToggleLuz = async (mesaId: string) => {
    try {
      const nuevoEstado = !lucesEstado[mesaId];
      setLucesEstado((prev) => ({ ...prev, [mesaId]: nuevoEstado }));
      await toggleLuzMesa(mesaId);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeltaPuntos = async (jugadorId: string, delta: number) => {
    try {
      await actualizarPuntosJugador(jugadorId, delta);
    } catch (e) {
      console.error(e);
    }
  };

  const handleConfirmarApertura = async () => {
    if (!modalAbrir) return;
    const jugadoresLimpios = jugadoresCuenta.map(j => j.trim()).filter(j => j !== '');
    await onAbrirMesa(modalAbrir.id, {
      modalidad_tiempo: modalidadTiempo,
      minutos_prepago: modalidadTiempo === 'prepago' ? bloquePrepago : 0,
      jugadores: jugadoresLimpios.length > 0 ? jugadoresLimpios : ['Mesa'],
    });
    setModalAbrir(null);
  };

  const handleConfirmarCobro = async () => {
    if (!modalCobrar) return;
    const mesaNumero = modalCobrar.numero;
    const minutos = modalCobrar.sesion?.minutos_transcurridos || 0;
    const costoTiempo = modalCobrar.sesion?.costo_tiempo || 0;
    const totalALiquidar = modalCobrar.sesion?.total_acumulado || 0;
    const titularElegido = titularCobro.trim() || `Mesa ${mesaNumero}`;

    if (modoCierreMesa === 'pasar_a_cuenta') {
      try {
        await cargarTiempoACuenta({
          mesa_id: modalCobrar.id,
          deportista: titularElegido,
          minutos,
          costo_tiempo: costoTiempo,
        });
        setModalCobrar(null);
        setEfectivoRecibido(0);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
        }
      } catch (err: any) {
        console.error(err);
      }
      return;
    }

    if (metodoPagoSeleccionado === 'efectivo' && (efectivoRecibido || 0) < totalALiquidar) {
      return;
    }
    try {
      await onCerrarMesa(modalCobrar.id, metodoPagoSeleccionado, titularElegido);
      setModalCobrar(null);
      setEfectivoRecibido(0);
      setModalPagoRealizado({ mesaNumero, total: totalALiquidar });
    } catch {
      // El error ya fue notificado; no cerrar el modal ni mostrar "Pago realizado"
    }
  };

  const handleCargarACuentaYNuevoTiempo = async () => {
    if (!modalNuevoTiempo) return;
    const mesaId = modalNuevoTiempo.id;
    const mesaNumero = modalNuevoTiempo.numero;
    const minutos = modalNuevoTiempo.sesion?.minutos_transcurridos || 0;
    const costoTiempo = modalNuevoTiempo.sesion?.costo_tiempo || 0;
    const modalidadActual = (modalNuevoTiempo.sesion as any)?.modalidad || 'libre';
    const jugadoresActuales = modalNuevoTiempo.sesion?.jugadores?.map((j) => j.nombre) || [];
    const nombreJugador =
      jugadorCuenta.trim() || clientesBD[0]?.nombre || jugadoresActuales[0] || `Mesa ${mesaNumero}`;

    try {
      await cargarTiempoACuenta({
        mesa_id: mesaId,
        deportista: nombreJugador,
        minutos,
        costo_tiempo: costoTiempo,
      });
      await onAbrirMesa(mesaId, {
        modalidad_tiempo: modalidadActual,
        jugadores: jugadoresActuales.length > 0 ? jugadoresActuales : [nombreJugador],
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
      setModalNuevoTiempo(null);
      setJugadorCuenta('');
    } catch (err: any) {
      alert(err.message || 'Error al cargar tiempo a la cuenta');
    }
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 select-none overflow-hidden">
      {/* 1. Barra de Control Superior Compacta */}
      <div className="flex items-center justify-between px-4 py-2 bg-white/80 backdrop-blur-md rounded-2xl border border-[var(--slate)]/20 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[var(--ink)] text-white text-xs font-bold shadow-sm">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            <span>Salón de Billar</span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {mesasEnJuego} en juego
            </span>
            <span className="flex items-center gap-1.5 font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              {mesas.length - mesasEnJuego} libres
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-[var(--navy)]">
          <div className="flex items-center gap-1.5">
            <Tag className="w-3 h-3 text-[var(--label)]" />
            <span>
              Pool:{' '}
              <b>
                $
                {Math.round(
                  mesas.find((m) => m.tipo === 'pool')?.tarifa_por_hora ?? 14000
                ).toLocaleString('es-CO')}
                /h
              </b>
            </span>
          </div>
          <span>•</span>
          <div className="flex items-center gap-1.5">
            <span>
              Tres Bandas:{' '}
              <b>
                $
                {Math.round(
                  mesas.find((m) => m.tipo === 'tres_bandas')?.tarifa_por_hora ?? 18000
                ).toLocaleString('es-CO')}
                /h
              </b>
            </span>
          </div>
        </div>
      </div>

      {/* 2. Cuerpo: Floor Plan + Centro de Control */}
      <div className="flex-1 flex gap-4 overflow-hidden min-h-0">
        
        {/* ================= AREA DEL SALON DE BILLAR (FLOOR PLAN) ================= */}
        <div className="flex-1 floor-wood rounded-2xl p-4 border border-[var(--slate)]/30 shadow-inner flex flex-col justify-between overflow-hidden">
          
          {/* Zona de Barra de Café / Bar */}
          <div className="w-full flex items-center justify-between px-4 py-1.5 rounded-xl bg-white/70 border border-[var(--slate)]/20 text-[var(--ink)] text-xs backdrop-blur-md shadow-xs shrink-0">
            <div className="flex items-center gap-2">
              <Beer className="w-4 h-4 text-amber-500" />
              <span className="font-extrabold tracking-wider uppercase text-xs">Zona de Barra & Bebidas</span>
            </div>
            <span className="text-[11px] font-semibold text-[var(--label)]">Atención directa a mesa</span>
          </div>

          {/* Distribución de las mesas en el salón (auto adaptada sin scroll) */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 items-center justify-items-center py-2 flex-1 content-center">
            {mesas.map((mesa) => {
              const enPausa = mesa.estado === 'pausa';
              const enJuego = mesa.estado === 'en_juego' || enPausa;
              const isSelected = mesa.id === mesaActiva?.id;
              const sesion = mesa.sesion;
              const esPrepago = sesion?.modalidad_tiempo === 'prepago';
              const luzEncendida = lucesEstado[mesa.id] !== undefined ? lucesEstado[mesa.id] : enJuego;

              return (
                <div
                  key={mesa.id}
                  onClick={() => setMesaSeleccionadaId(mesa.id)}
                  className={`group relative flex flex-col items-center cursor-pointer transition-all duration-200 ${
                    isSelected ? 'scale-105 z-20' : 'hover:scale-102 hover:z-10'
                  }`}
                >
                  {/* Lámpara Cenital */}
                  <div className="flex flex-col items-center mb-0.5 z-10">
                    <div className="w-0.5 h-4 bg-slate-500/70" />
                    <div
                      className={`w-16 h-2.5 rounded-full transition-all duration-300 flex items-center justify-center ${
                        luzEncendida
                          ? 'bg-amber-300 shadow-[0_0_16px_rgba(252,211,77,0.9)]'
                          : 'bg-slate-400 shadow-none'
                      }`}
                    >
                      <span className="text-[7.5px] font-black uppercase text-slate-900 opacity-90 leading-none">
                        {luzEncendida ? 'LUZ ON' : 'OFF'}
                      </span>
                    </div>
                  </div>

                  {/* Mesa de Billar */}
                  <div
                    className={`table-cushion w-48 h-28 p-2 transition-all duration-200 relative ${
                      isSelected
                        ? 'ring-4 ring-emerald-500 shadow-xl'
                        : 'shadow-md'
                    }`}
                  >
                      {/* Paño del tapiz */}
                    <div
                      className={`w-full h-full rounded-md flex flex-col justify-between p-2 relative overflow-hidden transition-all duration-300 ${
                        enPausa
                          ? 'table-felt-warn'
                          : enJuego
                          ? esPrepago
                            ? 'table-felt-warn'
                            : 'table-felt-busy'
                          : 'table-felt-free'
                      }`}
                    >
                      {/* Cabecera del tapiz */}
                      <div className="flex items-center justify-between text-white drop-shadow z-10">
                        <span className="font-mono font-black text-[11px] px-1.5 py-0.5 rounded bg-black/40 border border-white/20">
                          #{String(mesa.numero).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            enPausa
                              ? 'bg-amber-400 text-[#28353E] animate-pulse'
                              : enJuego
                              ? 'bg-white/25 text-white animate-pulse'
                              : 'bg-black/30 text-emerald-200'
                          }`}
                        >
                          {enPausa ? 'Pausada' : enJuego ? (esPrepago ? 'Prepago' : 'Jugando') : 'Libre'}
                        </span>
                      </div>

                      {/* Bolas de billar */}
                      <div className="flex items-center justify-center gap-2 z-10">
                        {mesa.tipo.includes('banda') || mesa.tipo.includes('carambola') ? (
                          <>
                            <div className="w-3.5 h-3.5 rounded-full ball-cue" />
                            <div className="w-3.5 h-3.5 rounded-full ball-red" />
                            <div className="w-3.5 h-3.5 rounded-full ball-yellow" />
                          </>
                        ) : (
                          <>
                            <div className="w-3.5 h-3.5 rounded-full ball-cue" />
                            <div className="w-3.5 h-3.5 rounded-full ball-eight flex items-center justify-center text-[6px] font-bold text-white">8</div>
                          </>
                        )}
                      </div>

                      {/* Pie del tapiz */}
                      <div className="flex items-center justify-between text-white z-10">
                        <span className="text-[9.5px] font-semibold text-emerald-100/90 capitalize truncate max-w-[70px]">
                          {mesa.tipo.replace('_', ' ')}
                        </span>
                        {enJuego && sesion ? (
                          <span className="font-mono font-black text-[11px] text-white bg-black/40 px-1 py-0.5 rounded border border-white/20 drop-shadow">
                            {formatearTiempo(segundosSesion(sesion, enPausa))}
                          </span>
                        ) : (
                          <span className="text-[9.5px] font-bold text-emerald-300">
                            Disponible
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Rótulo de la Mesa */}
                  <div className="mt-1.5 text-center">
                    <span
                      className={`text-[11px] font-extrabold tracking-wide px-2.5 py-0.5 rounded-full transition-all ${
                        isSelected
                          ? 'bg-[var(--ink)] text-white shadow-sm'
                          : 'text-[var(--navy)] bg-white/80'
                      }`}
                    >
                      Mesa {mesa.numero}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rótulo de acceso */}
          <div className="w-full flex items-center justify-center pt-2 border-t border-[var(--slate)]/20 text-[var(--label)] text-[11px] font-semibold shrink-0">
            <span>🚪 Entrada Principal · Acceso de Clientes</span>
          </div>
        </div>

        {/* ================= CENTRO DE CONTROL LATERAL DERECHO (NO SCROLL) ================= */}
        {mesaActiva && (
          <aside className="w-[330px] bg-white rounded-2xl p-4 border border-[var(--slate)]/20 shadow-lg flex flex-col justify-between shrink-0 overflow-y-auto max-h-full">
            {/* Cabecera */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[var(--ink)] text-white flex items-center justify-center font-mono font-black text-sm shadow-sm">
                    {String(mesaActiva.numero).padStart(2, '0')}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-[var(--ink)] leading-tight">
                      Mesa {mesaActiva.numero}
                    </h3>
                    <p className="text-[11px] font-semibold text-[var(--label)] capitalize">
                      {mesaActiva.tipo.replace('_', ' ')} · ${Number(mesaActiva.tarifa_por_hora).toLocaleString('es-CO')}/h
                    </p>
                  </div>
                </div>
              </div>

              {/* Contenido en Juego o Pausada */}
              {(mesaActiva.estado === 'en_juego' || mesaActiva.estado === 'pausa') && mesaActiva.sesion ? (
                <>
                  {mesaActiva.estado === 'pausa' && (
                    <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-black text-amber-900 uppercase leading-none">Mesa en pausa</p>
                        <p className="text-[10px] font-semibold text-amber-700 mt-1">Cuenta solicitada · elige a quién cobrar o reanuda</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await reanudarMesa(mesaActiva.id);
                            window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
                          } catch (e) {
                            alert((e as Error).message);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#184A35] hover:bg-[#123828] text-white text-[11px] font-black shrink-0 cursor-pointer active:scale-95"
                      >
                        Reanudar
                      </button>
                    </div>
                  )}
                  {/* Cronómetro Digital */}
                  <div className="bg-[var(--ink)] rounded-xl p-3 text-white text-center shadow-sm">
                    <div className="flex items-center justify-between text-[11px] text-slate-300 font-semibold mb-0.5">
                      <span>{mesaActiva.sesion.modalidad_tiempo === 'prepago' ? 'Mesa en Prepago' : 'Tiempo en Curso'}</span>
                      {mesaActiva.estado === 'pausa' ? (
                        <span className="text-amber-400 font-mono text-[10px] font-bold">● En pausa</span>
                      ) : (
                        <span className="text-emerald-400 font-mono text-[10px] font-bold">● En vivo</span>
                      )}
                    </div>

                    <div className={`text-3xl font-mono font-black tracking-widest py-0.5 drop-shadow ${mesaActiva.estado === 'pausa' ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {formatearTiempo(segundosSesion(mesaActiva.sesion, mesaActiva.estado === 'pausa'))}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1.5 border-t border-slate-700 mt-1">
                      <span>Costo tiempo:</span>
                      <b className="font-mono text-white text-xs">
                        ${mesaActiva.sesion.costo_tiempo.toLocaleString('es-CO')}
                      </b>
                    </div>
                  </div>

                  {/* Marcadores de Carambolas */}
                  {(() => {
                    const jugadoresMarcador =
                      mesaActiva.sesion.marcador_jugadores && mesaActiva.sesion.marcador_jugadores.length > 0
                        ? mesaActiva.sesion.marcador_jugadores
                        : mesaActiva.sesion.jugadores;
                    const setInfo = mesaActiva.sesion.marcador_set;
                    return (
                      <div className="flex flex-col gap-1.5">
                        <span className="text-[11px] font-bold text-[var(--navy)] flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            Marcador de Carambolas{setInfo ? ` · Set #${setInfo.numero_set}` : ''}
                          </span>
                          <span className={`text-[10px] font-bold ${setInfo?.estado === 'finalizada' ? 'text-amber-600' : 'text-emerald-600'}`}>
                            {setInfo?.estado === 'finalizada' ? '● Finalizado' : '● En juego'}
                          </span>
                        </span>

                        <div className="grid !grid-cols-2 gap-1.5">
                          {jugadoresMarcador.map((j, idx) => (
                            <div
                              key={j.id}
                              className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="w-5 h-5 rounded bg-[#28353E] text-white text-[10px] font-black flex items-center justify-center shrink-0">
                                  {j.posicion || idx + 1}
                                </span>
                                <span className="text-xs font-bold text-[var(--ink)] truncate">
                                  {j.nombre === 'Mesa' ? 'Mesa General' : j.nombre}
                                </span>
                              </div>
                              <span className="font-mono font-black text-xs text-[#184A35] shrink-0">
                                {j.puntos_carambolas || 0} pts
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Desglose de Cobro */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex flex-col gap-1 text-xs">
                    <div className="flex justify-between text-[var(--label)]">
                      <span>Consumo Bar:</span>
                      <b className="font-mono text-slate-800">
                        ${mesaActiva.sesion.total_pedidos.toLocaleString('es-CO')}
                      </b>
                    </div>
                    <div className="flex justify-between text-[var(--label)]">
                      <span>Costo Mesa:</span>
                      <b className="font-mono text-slate-800">
                        ${mesaActiva.sesion.costo_tiempo.toLocaleString('es-CO')}
                      </b>
                    </div>
                    <div className="pt-1.5 border-t border-slate-200 flex justify-between items-center">
                      <span className="font-black text-xs text-[var(--ink)]">Total a Cobrar:</span>
                      <span className="text-base font-mono font-black text-emerald-800">
                        ${mesaActiva.sesion.total_acumulado.toLocaleString('es-CO')}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                /* Estado Disponible */
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2 border border-emerald-200">
                    <Check className="w-6 h-6 stroke-[2.5]" />
                  </div>
                  <h4 className="font-extrabold text-sm text-[var(--ink)]">Mesa Disponible</h4>
                  <p className="text-xs text-[var(--label)] mt-0.5">
                    Lista para iniciar juego
                  </p>
                </div>
              )}
            </div>

            {/* Acciones Inferiores en línea con flex horizontal asegurado */}
            <div
              className="pt-3 pb-1 border-t border-slate-100 flex-shrink-0"
              style={{
                display: 'flex',
                flexDirection: 'row',
                gap: '8px',
                width: '100%',
              }}
            >
              {(mesaActiva.estado === 'en_juego' || mesaActiva.estado === 'pausa') ? (
                <>
                  <button
                    onClick={() => onAbrirPedidoMesa(mesaActiva.id)}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '10px 8px',
                      borderRadius: '12px',
                      background: '#F1F5F9',
                      color: 'var(--ink)',
                      fontWeight: 700,
                      fontSize: '12px',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus style={{ width: '15px', height: '15px' }} />
                    <span>Comanda</span>
                  </button>

                  <button
                    onClick={() => {
                      const primerJugadorMesa = mesaActiva.sesion?.jugadores?.find(
                        (j) => j.nombre.trim().toLowerCase() !== 'mesa'
                      )?.nombre;
                      setTitularCobro(primerJugadorMesa || `Mesa ${mesaActiva.numero}`);
                      setBusquedaTitularCobro('');
                      setModoCierreMesa('liquidar');
                      setMetodoPagoSeleccionado('efectivo');
                      setEfectivoRecibido(0);
                      setModalCobrar(mesaActiva);
                    }}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '10px 8px',
                      borderRadius: '12px',
                      background: '#184A35',
                      color: '#FFFFFF',
                      fontWeight: 800,
                      fontSize: '12px',
                      border: 'none',
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(24, 74, 53, 0.3)',
                    }}
                  >
                    <CreditCard style={{ width: '15px', height: '15px' }} />
                    <span>Cobrar</span>
                  </button>

                  <button
                    onClick={() => {
                      const primerJugadorMesa = mesaActiva.sesion?.jugadores?.find(
                        (j) => j.nombre.trim().toLowerCase() !== 'mesa'
                      )?.nombre;
                      setJugadorCuenta(primerJugadorMesa || clientesBD[0]?.nombre || '');
                      setModalNuevoTiempo(mesaActiva);
                    }}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      padding: '10px 8px',
                      borderRadius: '12px',
                      background: '#FEF3C7',
                      color: '#92400E',
                      fontWeight: 700,
                      fontSize: '12px',
                      border: '1px solid #FDE68A',
                      cursor: 'pointer',
                    }}
                  >
                    <Clock style={{ width: '15px', height: '15px' }} />
                    <span>Nuevo Tiempo</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => {
                    setModalAbrir(mesaActiva);
                    setModalidadTiempo('libre');
                    setBloquePrepago(60);
                    setJugadoresCuenta(['Mesa']);
                    setNuevoJugadorInput('');
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: 'var(--ink)',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '13px',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <Play style={{ width: '14px', height: '14px', fill: '#FFFFFF' }} />
                  <span>Abrir Mesa {mesaActiva.numero}</span>
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ================= MODALES ================= */}
      {modalAbrir && (
        <div
          onClick={() => setModalAbrir(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl border border-slate-300 shadow-2xl cursor-default font-['Urbanist',sans-serif]"
          >
            {/* Header Oscuro Elegante */}
            <div className="p-5 bg-[#28353E] text-white flex items-center justify-between rounded-t-3xl">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#184A35] text-white font-mono font-black text-base flex items-center justify-center shadow-sm border border-emerald-400/30">
                  {String(modalAbrir.numero).padStart(2, '0')}
                </div>
                <div>
                  <h3 className="font-black text-base leading-tight">Abrir {modalAbrir.nombre}</h3>
                  <p className="text-[11px] font-semibold text-slate-300 capitalize mt-0.5">
                    {modalAbrir.tipo.replace('_', ' ')} · ${Number(modalAbrir.tarifa_por_hora).toLocaleString('es-CO')} / hora
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalAbrir(null)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cuerpo */}
            <div className="p-5 space-y-4">
              {/* Paso 1: Modalidad */}
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                  1. Modalidad de Juego
                </span>
                <div
                  className="grid grid-cols-2 gap-2.5"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
                >
                  <button
                    type="button"
                    onClick={() => setModalidadTiempo('libre')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      modalidadTiempo === 'libre'
                        ? 'bg-[#EDF2F7] border-[#28353E] ring-2 ring-[#28353E]/20'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-black text-xs text-[#28353E]">Tiempo Libre</span>
                      <Clock className="w-4 h-4 text-[#184A35]" />
                    </div>
                    <p className="text-[10.5px] font-semibold text-slate-500 leading-snug">
                      Se liquida al final según minutos reales
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalidadTiempo('prepago')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      modalidadTiempo === 'prepago'
                        ? 'bg-[#EDF2F7] border-[#28353E] ring-2 ring-[#28353E]/20'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-black text-xs text-[#28353E]">Prepago Fijado</span>
                      <Zap className="w-4 h-4 text-amber-500" />
                    </div>
                    <p className="text-[10.5px] font-semibold text-slate-500 leading-snug">
                      Tiempo límite con aviso al finalizar
                    </p>
                  </button>
                </div>
              </div>

              {modalidadTiempo === 'prepago' && (
                <div
                  className="grid grid-cols-4 gap-2"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
                >
                  {[30, 60, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setBloquePrepago(mins)}
                      className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                        bloquePrepago === mins
                          ? 'border-[#28353E] bg-[#28353E] text-white font-bold shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="block text-xs font-black">{mins} min</span>
                      <small className="text-[10px] opacity-80 font-mono">
                        ${((mins / 60) * Number(modalAbrir.tarifa_por_hora)).toLocaleString('es-CO')}
                      </small>
                    </button>
                  ))}
                </div>
              )}

              {/* Paso 2: Jugadores */}
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                  2. Jugadores / Cuenta
                </span>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {jugadoresCuenta.map((j, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-full bg-[#EDF2F7] border border-slate-300 text-[#28353E] text-xs font-bold flex items-center gap-1.5"
                    >
                      {j}
                      {j !== 'Mesa' && (
                        <button
                          type="button"
                          onClick={() => setJugadoresCuenta(prev => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 font-black cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                <div className="relative">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={nuevoJugadorInput}
                        onFocus={() => setMenuClientesAbierto(true)}
                        onChange={(e) => {
                          setNuevoJugadorInput(e.target.value);
                          setMenuClientesAbierto(true);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && nuevoJugadorInput.trim()) {
                            handleAgregarJugadorDesdeMenu(nuevoJugadorInput);
                          }
                        }}
                        placeholder="Buscar cliente o escribir nuevo..."
                        className="w-full pl-8 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-semibold text-[#28353E] focus:outline-none focus:ring-2 focus:ring-[#184A35]"
                      />
                      <button
                        type="button"
                        onClick={() => setMenuClientesAbierto((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNuevoClienteNombre(nuevoJugadorInput.trim());
                        setMenuClientesAbierto(false);
                        setModalNuevoCliente(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-[#28353E] hover:bg-[#1a2329] text-white text-xs font-bold cursor-pointer transition-all"
                    >
                      Agregar
                    </button>
                  </div>

                  {menuClientesAbierto && (
                    <div className="absolute left-0 right-0 top-11 z-30 max-h-44 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-2xl p-1.5 space-y-1">
                      {clientesBD
                        .filter((c) => {
                          const q = nuevoJugadorInput.trim().toLowerCase();
                          return (
                            c.nombre.toLowerCase().includes(q) ||
                            (c.codigo || '').toLowerCase().includes(q) ||
                            (c.apodo || '').toLowerCase().includes(q) ||
                            (c.referencia || '').toLowerCase().includes(q)
                          );
                        })
                        .slice(0, 8)
                        .map((c) => {
                          const etiqueta = c.nombre_cuenta || c.nombre;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => handleAgregarJugadorDesdeMenu(etiqueta)}
                              className="w-full px-3 py-1.5 rounded-lg hover:bg-slate-100 text-left text-xs font-bold text-[#28353E] flex items-center justify-between cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {c.codigo && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600 font-['JetBrains_Mono',monospace] text-[10px] font-bold shrink-0">
                                    #{c.codigo}
                                  </span>
                                )}
                                <span className="truncate">{c.nombre}</span>
                                {c.referencia && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold shrink-0">
                                    {c.referencia}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-slate-400 font-semibold shrink-0 ml-2">
                                {c.apodo ? `"${c.apodo}"` : 'Registrado'}
                              </span>
                            </button>
                          );
                        })}

                      {nuevoJugadorInput.trim() &&
                        !clientesBD.some(
                          (c) => c.nombre.toLowerCase() === nuevoJugadorInput.trim().toLowerCase()
                        ) && (
                          <button
                            type="button"
                            onClick={() => handleAgregarJugadorDesdeMenu(nuevoJugadorInput)}
                            className="w-full px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Registrar y agregar "{nuevoJugadorInput.trim()}"</span>
                          </button>
                        )}

                      {clientesBD.length === 0 && !nuevoJugadorInput.trim() && (
                        <p className="text-[11px] text-slate-400 text-center py-2">
                          Escribe un nombre para registrar el primer cliente
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2.5 rounded-b-3xl">
              <button
                type="button"
                onClick={() => setModalAbrir(null)}
                className="flex-1 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarApertura}
                className="flex-1 py-2.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs shadow-md shadow-[#184A35]/20 flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Confirmar y Abrir Mesa</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Rápido para Registrar Nuevo Jugador en Base de Datos */}
      {modalNuevoCliente && (
        <div
          onClick={() => setModalNuevoCliente(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4 animate-in fade-in duration-150 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl border border-slate-300 shadow-2xl overflow-hidden cursor-default font-['Urbanist',sans-serif]"
          >
            <div className="p-4 bg-[#28353E] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#184A35] flex items-center justify-center">
                  <UserPlus className="w-4 h-4 text-emerald-300" />
                </div>
                <div>
                  <h4 className="font-black text-sm leading-tight">Registrar Jugador</h4>
                  <p className="text-[10.5px] text-slate-300">Se guardará en la base de datos</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalNuevoCliente(false)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              {errorNuevoCliente && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] font-bold text-red-700">
                  {errorNuevoCliente}
                </div>
              )}

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Nombre completo *
                </label>
                <input
                  autoFocus
                  type="text"
                  value={nuevoClienteNombre}
                  onChange={(e) => setNuevoClienteNombre(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && nuevoClienteNombre.trim()) {
                      handleGuardarNuevoClienteModal();
                    }
                  }}
                  placeholder="Ej: Carlos Rodríguez"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-bold text-[#28353E] focus:outline-none focus:ring-2 focus:ring-[#184A35]"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Apodo (opcional)
                </label>
                <input
                  type="text"
                  value={nuevoClienteApodo}
                  onChange={(e) => setNuevoClienteApodo(e.target.value)}
                  placeholder="Ej: El Zurdo"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#28353E] focus:outline-none focus:ring-2 focus:ring-[#184A35]"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Referencia / Distintivo (si hay homónimo)
                </label>
                <input
                  type="text"
                  value={nuevoClienteReferencia}
                  onChange={(e) => setNuevoClienteReferencia(e.target.value)}
                  placeholder="Ej: Vecino centro, Hijo de Don Pedro..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#28353E] focus:outline-none focus:ring-2 focus:ring-[#184A35]"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Teléfono / WhatsApp (opcional)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={12}
                  value={nuevoClienteTelefono}
                  onChange={(e) => setNuevoClienteTelefono(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ej: 3001234567"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-semibold text-[#28353E] focus:outline-none focus:ring-2 focus:ring-[#184A35]"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalNuevoCliente(false)}
                className="flex-1 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={guardandoNuevoCliente || !nuevoClienteNombre.trim()}
                onClick={handleGuardarNuevoClienteModal}
                className="flex-1 py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs cursor-pointer disabled:opacity-50"
              >
                {guardandoNuevoCliente ? 'Guardando...' : 'Guardar y Agregar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Concepto 2: Panel Lateral Deslizante (Slide-over Drawer POS) Sin Scroll */}
      {modalCobrar && (
        <div
          onClick={() => setModalCobrar(null)}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200 cursor-pointer"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '440px',
              maxWidth: '92vw',
              height: '100vh',
              maxHeight: '100vh',
              background: '#FFFFFF',
              boxShadow: '-10px 0 40px rgba(15, 23, 42, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              position: 'relative',
              animation: 'slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
              overflow: 'hidden',
              cursor: 'default',
            }}
          >
            {/* Cabecera Compacta del Panel Lateral */}
            <div
              style={{
                background: 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)',
                color: '#FFFFFF',
                padding: '18px 22px 16px',
                position: 'relative',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '12px',
                      background: '#184A35',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'JetBrains Mono',
                      fontWeight: 900,
                      fontSize: '15px',
                      boxShadow: '0 4px 12px rgba(24, 74, 53, 0.4)',
                    }}
                  >
                    #{String(modalCobrar.numero).padStart(2, '0')}
                  </div>
                  <div>
                    <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: '#FFFFFF', letterSpacing: '-0.02em' }}>
                      Cobro Mesa {modalCobrar.numero}
                    </h3>
                    <p style={{ fontSize: '11px', margin: '1px 0 0', color: '#94A3B8' }}>
                      {modalCobrar.tipo.replace('_', ' ')} · Cierre de cuenta
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setModalCobrar(null)}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '10px',
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: 'none',
                    color: '#CBD5E1',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  title="Cerrar panel"
                >
                  <X style={{ width: '16px', height: '16px' }} />
                </button>
              </div>

              {/* Total Prominente en el Header */}
              <div
                style={{
                  marginTop: '12px',
                  background: 'rgba(255, 255, 255, 0.06)',
                  borderRadius: '16px',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                }}
              >
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Total a Liquidar
                  </span>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: '28px', fontWeight: 900, color: '#34D399', letterSpacing: '-0.03em', lineHeight: 1.1, marginTop: '2px' }}>
                    ${modalCobrar.sesion?.total_acumulado.toLocaleString('es-CO')}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '10.5px', color: '#94A3B8' }}>Duración sesión</span>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: '14px', fontWeight: 800, color: '#FFFFFF', marginTop: '1px' }}>
                    {formatearDuracionHumana(modalCobrar.sesion?.minutos_transcurridos)}
                  </div>
                </div>
              </div>
            </div>

            {/* Cuerpo del Drawer Lateral Ajustado */}
            <div style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, overflowY: 'auto' }}>
              {/* 1. MODO DE CIERRE: PAGAR AHORA vs PASAR A CUENTA ABIERTA */}
              <div>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '6px' }}>
                  1. ¿Qué deseas hacer con esta mesa?
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setModoCierreMesa('liquidar')}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '14px',
                      border: modoCierreMesa === 'liquidar' ? '2px solid #184A35' : '1px solid #CBD5E1',
                      background: modoCierreMesa === 'liquidar' ? '#ECFDF5' : '#FFFFFF',
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Pagar Ahora</span>
                      {modoCierreMesa === 'liquidar' && <Check style={{ width: '14px', height: '14px', color: '#184A35' }} />}
                    </div>
                    <span style={{ fontSize: '10px', color: '#64748B', fontWeight: 600, display: 'block', marginTop: '2px' }}>
                      Liquida e ingresa a caja
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModoCierreMesa('pasar_a_cuenta')}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '14px',
                      border: modoCierreMesa === 'pasar_a_cuenta' ? '2px solid #D97706' : '1px solid #CBD5E1',
                      background: modoCierreMesa === 'pasar_a_cuenta' ? '#FFFBEB' : '#FFFFFF',
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#92400E', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Pasar a Cuenta</span>
                      {modoCierreMesa === 'pasar_a_cuenta' && <Check style={{ width: '14px', height: '14px', color: '#D97706' }} />}
                    </div>
                    <span style={{ fontSize: '10px', color: '#B45309', fontWeight: 600, display: 'block', marginTop: '2px' }}>
                      Sigue tomando / Paga luego
                    </span>
                  </button>
                </div>
              </div>

              {/* 2. TITULAR DE LA CUENTA (MESA X o JUGADOR) */}
              <div>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '6px' }}>
                  2. Asignar cuenta a (Mesa o Jugador):
                </span>

                {/* Chips rápidos: Mesa X + Jugadores de la sesión */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                  {(() => {
                    const etiquetaMesa = `Mesa ${modalCobrar.numero}`;
                    const nombresSesion = (modalCobrar.sesion?.jugadores || [])
                      .map((j) => j.nombre.trim())
                      .filter((n) => n && n.toLowerCase() !== 'mesa');
                    const opcionesRapidas = Array.from(new Set([etiquetaMesa, ...nombresSesion]));

                    return opcionesRapidas.map((op) => {
                      const activo = titularCobro.toLowerCase() === op.toLowerCase();
                      return (
                        <button
                          key={op}
                          type="button"
                          onClick={() => setTitularCobro(op)}
                          style={{
                            padding: '6px 11px',
                            borderRadius: '9999px',
                            border: activo ? '2px solid #28353E' : '1px solid #CBD5E1',
                            background: activo ? '#28353E' : '#F8FAFC',
                            color: activo ? '#FFFFFF' : '#334155',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {op === etiquetaMesa ? `Cuenta ${etiquetaMesa}` : op}
                        </button>
                      );
                    });
                  })()}
                </div>

                {/* Buscador / Selector rápido de otro jugador del club */}
                <input
                  type="text"
                  value={busquedaTitularCobro}
                  onChange={(e) => setBusquedaTitularCobro(e.target.value)}
                  placeholder="¿Otro jugador? Buscar o escribir nombre..."
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: '10px',
                    border: '1px solid #CBD5E1',
                    fontSize: '11.5px',
                    background: '#F8FAFC',
                    outline: 'none',
                  }}
                />
                {busquedaTitularCobro.trim() && (
                  <div
                    style={{
                      marginTop: '6px',
                      maxHeight: '110px',
                      overflowY: 'auto',
                      background: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      borderRadius: '10px',
                      padding: '4px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px',
                    }}
                  >
                    {clientesBD
                      .filter((c) => {
                        const q = busquedaTitularCobro.trim().toLowerCase();
                        return (
                          c.nombre.toLowerCase().includes(q) ||
                          (c.codigo || '').toLowerCase().includes(q) ||
                          (c.apodo || '').toLowerCase().includes(q) ||
                          (c.referencia || '').toLowerCase().includes(q)
                        );
                      })
                      .slice(0, 5)
                      .map((c) => {
                        const etiqueta = c.nombre_cuenta || c.nombre;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setTitularCobro(etiqueta);
                              setBusquedaTitularCobro('');
                            }}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              border: 'none',
                              background:
                                titularCobro.toLowerCase() === etiqueta.toLowerCase()
                                  ? '#ECFDF5'
                                  : 'transparent',
                              textAlign: 'left',
                              fontSize: '12px',
                              fontWeight: 700,
                              color: '#0F172A',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <span>
                              {c.codigo ? `#${c.codigo} · ` : ''}
                              {etiqueta}
                            </span>
                            <span style={{ fontSize: '10px', color: '#64748B' }}>Seleccionar</span>
                          </button>
                        );
                      })}
                    {!clientesBD.some(
                      (c) => c.nombre.toLowerCase() === busquedaTitularCobro.trim().toLowerCase()
                    ) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const nuevo = busquedaTitularCobro.trim();
                          if (!nuevo) return;
                          try {
                            await guardarCliente(nuevo);
                            const res = await fetchClientes();
                            setClientesBD(res.clientes || []);
                            setTitularCobro(nuevo);
                            setBusquedaTitularCobro('');
                          } catch {}
                        }}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '8px',
                          border: '1px dashed #184A35',
                          background: '#F0FDF4',
                          color: '#184A35',
                          fontSize: '11.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        + Registrar y asignar a "{busquedaTitularCobro.trim()}"
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Desglose compacto de la Cuenta */}
              <div>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '5px' }}>
                  Desglose · Titular: <b style={{ color: '#184A35' }}>{titularCobro || `Mesa ${modalCobrar.numero}`}</b>
                </span>

                <div style={{ background: '#F8FAFC', borderRadius: '14px', padding: '10px 14px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#334155' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock style={{ width: '14px', height: '14px', color: '#64748B' }} />
                      Tiempo ({formatearDuracionHumana(modalCobrar.sesion?.minutos_transcurridos)}):
                    </span>
                    <b style={{ fontFamily: 'JetBrains Mono', color: '#0F172A' }}>
                      ${modalCobrar.sesion?.costo_tiempo.toLocaleString('es-CO')}
                    </b>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#334155' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Beer style={{ width: '14px', height: '14px', color: '#64748B' }} />
                      Consumo de bar y cafetería:
                    </span>
                    <b style={{ fontFamily: 'JetBrains Mono', color: '#D97706' }}>
                      ${modalCobrar.sesion?.total_pedidos.toLocaleString('es-CO')}
                    </b>
                  </div>
                </div>
              </div>

              {modoCierreMesa === 'pasar_a_cuenta' ? (
                <div
                  style={{
                    background: '#FFFBEB',
                    border: '1px solid #FDE68A',
                    borderRadius: '14px',
                    padding: '12px 14px',
                    fontSize: '11.5px',
                    color: '#92400E',
                    lineHeight: 1.45,
                    fontWeight: 600,
                  }}
                >
                  La <b>Mesa {modalCobrar.numero}</b> quedará libre con la luz apagada, y el total de{' '}
                  <b>${(modalCobrar.sesion?.total_acumulado || 0).toLocaleString('es-CO')}</b> pasará a{' '}
                  <b>Ventas y Pedidos (Por Cobrar)</b> a nombre de{' '}
                  <b>{titularCobro || `Mesa ${modalCobrar.numero}`}</b>. Si pide más productos en barra, se sumarán a esta misma cuenta.
                </div>
              ) : (
                <>
                  {/* Selector de Método de Pago */}
                  <div>
                    <label style={{ fontSize: '10.5px', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '6px' }}>
                      3. Método de Pago
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                      {[
                        { id: 'efectivo', label: 'Efectivo', icon: DollarSign, desc: 'Caja' },
                        { id: 'transferencia', label: 'Transferencia', icon: Smartphone, desc: 'Nequi / Banc.' },
                      ].map((m) => {
                        const isSel = metodoPagoSeleccionado === m.id;
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setMetodoPagoSeleccionado(m.id)}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '3px',
                              padding: '8px 6px',
                              borderRadius: '14px',
                              border: isSel ? '2px solid #0F172A' : '1px solid #CBD5E1',
                              background: isSel ? '#0F172A' : '#F8FAFC',
                              color: isSel ? '#FFFFFF' : '#334155',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <Icon style={{ width: '16px', height: '16px', color: isSel ? '#34D399' : '#64748B' }} />
                            <span style={{ fontSize: '11.5px', fontWeight: 800 }}>{m.label}</span>
                            <span style={{ fontSize: '9px', color: '#94A3B8' }}>{m.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cálculo de Efectivo y Cambio / Vueltas Compacto */}
                  {metodoPagoSeleccionado === 'efectivo' && (
                    <div
                      style={{
                        background: '#F8FAFC',
                        borderRadius: '14px',
                        padding: '10px 12px',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
                          Efectivo recibido:
                        </span>
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                          {[10000, 20000, 50000, 100000].map((monto) => (
                            <button
                              key={monto}
                              type="button"
                              onClick={() => setEfectivoRecibido((prev) => (prev || 0) + monto)}
                              style={{
                                fontSize: '10px',
                                padding: '2px 6px',
                                borderRadius: '6px',
                                background: '#E2E8F0',
                                border: 'none',
                                color: '#1E293B',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                              title={`Sumar $${monto.toLocaleString('es-CO')}`}
                            >
                              +${monto / 1000}k
                            </button>
                          ))}
                          {efectivoRecibido > 0 && (
                            <button
                              type="button"
                              onClick={() => setEfectivoRecibido(0)}
                              style={{
                                fontSize: '10px',
                                padding: '2px 6px',
                                borderRadius: '6px',
                                background: '#FEE2E2',
                                border: 'none',
                                color: '#B91C1C',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                              title="Reiniciar monto a $0"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <div style={{ position: 'relative', flex: 1 }}>
                          <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontWeight: 800, color: '#64748B', fontSize: '14px' }}>
                            $
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={efectivoRecibido ? efectivoRecibido.toLocaleString('es-CO') : ''}
                            onChange={(e) => {
                              const soloDigitos = e.target.value.replace(/\D/g, '');
                              setEfectivoRecibido(soloDigitos ? Number(soloDigitos) : 0);
                            }}
                            placeholder={(modalCobrar.sesion?.total_acumulado || 0).toLocaleString('es-CO')}
                            style={{
                              width: '100%',
                              padding: '7px 10px 7px 24px',
                              borderRadius: '10px',
                              border: '1px solid #CBD5E1',
                              background: '#FFFFFF',
                              fontSize: '14px',
                              fontFamily: 'JetBrains Mono',
                              fontWeight: 700,
                              color: '#0F172A',
                              outline: 'none',
                            }}
                          />
                        </div>

                        <div style={{ textAlign: 'right', minWidth: '95px' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#64748B', display: 'block' }}>
                            Cambio / Vueltas
                          </span>
                          <b
                            style={{
                              fontFamily: 'JetBrains Mono',
                              fontSize: '15px',
                              color: (efectivoRecibido || 0) >= (modalCobrar.sesion?.total_acumulado || 0) ? '#059669' : '#DC2626',
                            }}
                          >
                            ${Math.max(0, (efectivoRecibido || 0) - (modalCobrar.sesion?.total_acumulado || 0)).toLocaleString('es-CO')}
                          </b>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Acciones Inferiores del Panel Lateral */}
            <div
              style={{
                padding: '16px 22px',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                gap: '10px',
                background: '#FAFAFA',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => setModalCobrar(null)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '14px',
                  background: '#F1F5F9',
                  color: '#475569',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Volver
              </button>

              <button
                type="button"
                onClick={handleConfirmarCobro}
                disabled={
                  modoCierreMesa === 'liquidar' &&
                  metodoPagoSeleccionado === 'efectivo' &&
                  (efectivoRecibido || 0) < (modalCobrar.sesion?.total_acumulado || 0)
                }
                style={{
                  flex: 2,
                  padding: '12px',
                  borderRadius: '14px',
                  background: modoCierreMesa === 'pasar_a_cuenta' ? '#D97706' : '#184A35',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  border: 'none',
                  cursor:
                    modoCierreMesa === 'liquidar' &&
                    metodoPagoSeleccionado === 'efectivo' &&
                    (efectivoRecibido || 0) < (modalCobrar.sesion?.total_acumulado || 0)
                      ? 'not-allowed'
                      : 'pointer',
                  opacity:
                    modoCierreMesa === 'liquidar' &&
                    metodoPagoSeleccionado === 'efectivo' &&
                    (efectivoRecibido || 0) < (modalCobrar.sesion?.total_acumulado || 0)
                      ? 0.5
                      : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow:
                    modoCierreMesa === 'pasar_a_cuenta'
                      ? '0 4px 14px rgba(217, 119, 6, 0.35)'
                      : '0 4px 14px rgba(24, 74, 53, 0.4)',
                }}
              >
                <Check style={{ width: '16px', height: '16px', strokeWidth: 3 }} />
                <span>
                  {modoCierreMesa === 'pasar_a_cuenta'
                    ? 'Cerrar Mesa y Pasar a Cuenta'
                    : 'Confirmar y Liquidar'}
                </span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {modalPagoRealizado && (
        <div
          onClick={() => setModalPagoRealizado(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            overflow: 'hidden',
          }}
        >
          <style>{`
            @keyframes confetti-fall {
              0% {
                transform: translateY(-10vh) rotate(0deg);
                opacity: 1;
              }
              100% {
                transform: translateY(110vh) rotate(720deg);
                opacity: 0;
              }
            }
          `}</style>
          {Array.from({ length: 36 }).map((_, i) => {
            const colors = ['#16A34A', '#22C55E', '#FACC15', '#3B82F6', '#EC4899', '#F97316'];
            const left = `${(i * 2.8 + (i % 3) * 1.5) % 100}%`;
            const delay = `${(i % 8) * 0.12}s`;
            const duration = `${2.2 + (i % 5) * 0.35}s`;
            const size = 8 + (i % 4) * 3;
            return (
              <span
                key={i}
                style={{
                  position: 'fixed',
                  top: 0,
                  left,
                  width: `${size}px`,
                  height: `${size * 0.6}px`,
                  background: colors[i % colors.length],
                  borderRadius: '2px',
                  pointerEvents: 'none',
                  animation: `confetti-fall ${duration} linear ${delay} infinite`,
                }}
              />
            );
          })}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              borderRadius: '20px',
              padding: '28px 36px',
              textAlign: 'center',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
              border: '1px solid #E2E8F0',
              maxWidth: '340px',
              width: '90%',
            }}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '9999px',
                background: '#DCFCE7',
                color: '#16A34A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px',
              }}
            >
              <Check style={{ width: '30px', height: '30px', strokeWidth: 3 }} />
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>
              Pago realizado
            </h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748B', fontWeight: 600 }}>
              Mesa {modalPagoRealizado.mesaNumero} · $
              {modalPagoRealizado.total.toLocaleString('es-CO')}
            </p>
          </div>
        </div>
      )}

      {modalNuevoTiempo && (
        <div
          onClick={() => setModalNuevoTiempo(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              borderRadius: '20px',
              padding: '24px',
              width: '100%',
              maxWidth: '380px',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
              border: '1px solid #E2E8F0',
            }}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>
              Nuevo Tiempo · Mesa {modalNuevoTiempo.numero}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: '12px', color: '#64748B' }}>
              Se cargará{' '}
              <b>${(modalNuevoTiempo.sesion?.total_acumulado || 0).toLocaleString('es-CO')}</b> (
              {formatearDuracionHumana(modalNuevoTiempo.sesion?.minutos_transcurridos)}) como cuenta por cobrar y se
              iniciará un nuevo tiempo.
            </p>

            <label
              style={{
                display: 'block',
                fontSize: '11px',
                fontWeight: 700,
                color: '#475569',
                marginBottom: '6px',
              }}
            >
              Seleccionar jugador registrado:
            </label>
            <input
              type="text"
              value={busquedaJugadorCuenta}
              onChange={(e) => setBusquedaJugadorCuenta(e.target.value)}
              placeholder="Buscar jugador por nombre o apodo..."
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                fontSize: '12px',
                marginBottom: '8px',
                outline: 'none',
              }}
            />
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                maxHeight: '200px',
                overflowY: 'auto',
                marginBottom: '16px',
                paddingRight: '2px',
              }}
            >
              {(() => {
                const q = busquedaJugadorCuenta.trim().toLowerCase();
                const filtrados = q
                  ? clientesBD.filter(
                      (c) =>
                        c.nombre.toLowerCase().includes(q) ||
                        (c.codigo || '').toLowerCase().includes(q) ||
                        (c.apodo || '').toLowerCase().includes(q) ||
                        (c.referencia || '').toLowerCase().includes(q)
                    )
                  : clientesBD;
                const etiquetaMesa = `Mesa ${modalNuevoTiempo.numero}`;
                const existeExacto =
                  q &&
                  clientesBD.some(
                    (c) =>
                      c.nombre.toLowerCase() === q ||
                      (c.nombre_cuenta || '').toLowerCase() === q
                  );

                return (
                  <>
                    <button
                      type="button"
                      onClick={() => setJugadorCuenta(etiquetaMesa)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '9px 12px',
                        borderRadius: '12px',
                        border: jugadorCuenta === etiquetaMesa ? '2px solid #28353E' : '1px solid #E2E8F0',
                        background: jugadorCuenta === etiquetaMesa ? '#EDF2F7' : '#F8FAFC',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '9999px',
                            background: jugadorCuenta === etiquetaMesa ? '#28353E' : '#CBD5E1',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '11px',
                            fontWeight: 900,
                            flexShrink: 0,
                          }}
                        >
                          M{modalNuevoTiempo.numero}
                        </div>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                            Cuenta General {etiquetaMesa}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748B' }}>
                            Asignar tiempo a la mesa sin jugador específico
                          </div>
                        </div>
                      </div>
                      {jugadorCuenta === etiquetaMesa && (
                        <Check style={{ width: '16px', height: '16px', color: '#28353E' }} />
                      )}
                    </button>

                    {filtrados.map((c) => {
                      const etiqueta = c.nombre_cuenta || c.nombre;
                      const seleccionado = jugadorCuenta === etiqueta || jugadorCuenta === c.nombre;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setJugadorCuenta(etiqueta)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '9px 12px',
                            borderRadius: '12px',
                            border: seleccionado ? '2px solid #184A35' : '1px solid #E2E8F0',
                            background: seleccionado ? '#ECFDF5' : '#FFFFFF',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div
                              style={{
                                width: '30px',
                                height: '30px',
                                borderRadius: '9999px',
                                background: seleccionado ? '#184A35' : '#E2E8F0',
                                color: seleccionado ? '#FFFFFF' : '#475569',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '12px',
                                fontWeight: 800,
                                flexShrink: 0,
                              }}
                            >
                              {c.nombre.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                {c.codigo && (
                                  <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', background: '#E2E8F0', color: '#334155', padding: '1px 5px', borderRadius: '4px', fontWeight: 800 }}>
                                    #{c.codigo}
                                  </span>
                                )}
                                <span>{c.nombre}</span>
                              </div>
                              {(c.apodo || c.referencia) && (
                                <div style={{ fontSize: '11px', color: '#64748B' }}>
                                  {c.apodo ? `"${c.apodo}"` : ''}
                                  {c.apodo && c.referencia ? ' · ' : ''}
                                  {c.referencia ? `Ref: ${c.referencia}` : ''}
                                </div>
                              )}
                            </div>
                          </div>
                          {seleccionado && (
                            <Check style={{ width: '16px', height: '16px', color: '#184A35' }} />
                          )}
                        </button>
                      );
                    })}

                    {q && !existeExacto && (
                      <button
                        type="button"
                        onClick={async () => {
                          const nuevoNombre = busquedaJugadorCuenta.trim();
                          if (!nuevoNombre) return;
                          try {
                            await guardarCliente(nuevoNombre);
                            const res = await fetchClientes();
                            setClientesBD(res.clientes || []);
                            setJugadorCuenta(nuevoNombre);
                            setBusquedaJugadorCuenta('');
                          } catch (err: any) {
                            alert(err.message || 'Error al agregar jugador');
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          padding: '9px 12px',
                          borderRadius: '12px',
                          border: '1px dashed #184A35',
                          background: '#F0FDF4',
                          color: '#184A35',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Plus style={{ width: '14px', height: '14px' }} />
                        <span>Agregar "{busquedaJugadorCuenta.trim()}"</span>
                      </button>
                    )}
                  </>
                );
              })()}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setModalNuevoTiempo(null)}
                style={{
                  padding: '9px 14px',
                  borderRadius: '10px',
                  background: '#F1F5F9',
                  color: '#475569',
                  fontSize: '12px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleCargarACuentaYNuevoTiempo}
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  background: '#D97706',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Confirmar y Abrir Nuevo Tiempo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
