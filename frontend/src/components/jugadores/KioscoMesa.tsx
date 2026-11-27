'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Users, Timer, Wallet, Plus, Minus, Check, Bell, Receipt, RotateCcw,
  Trophy, Target, Lock, AlertCircle, X, ChevronRight,
} from 'lucide-react';
import {
  fetchKioscoMesa, kioscoNuevaPartida, kioscoTacada, kioscoAjustar, kioscoCambiarTurno, kioscoSolicitud,
  accionPartidaTorneo,
} from '@/lib/api';
import CamaraRetrasada from './CamaraRetrasada';

interface JugadorPartida {
  id: string;
  posicion: number;
  nombre: string;
  puntos: number;
  entradas: number;
  mayor_tacada: number;
}
interface Partida {
  id: string;
  numero_set: number;
  num_jugadores: number;
  meta_carambolas: number | null;
  turno_posicion: number;
  estado: 'en_juego' | 'finalizada';
  ganador_posicion: number | null;
  jugadores: JugadorPartida[];
}
interface Solicitud { id: string; tipo: string; mensaje: string }
interface ConsumoMesa {
  id: string;
  producto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  nota?: string | null;
  deportista?: string | null;
  estado: string;
  creado_el?: string;
}
interface PartidaCampeonato {
  id: string;
  fase: string;
  ronda_label: string;
  mesa_numero: number | null;
  jugador1_nombre: string;
  jugador2_nombre: string;
  puntos1: number;
  puntos2: number;
  meta1: number;
  meta2: number;
  meta_carambolas: number;
  estado: 'pendiente' | 'en_juego' | 'finalizada';
  ganador_nombre: string | null;
}
interface EstadoMesa {
  mesa: {
    id: string; numero: number; nombre: string; tipo: string;
    sesion: null | {
      sesion_id?: string; hora_inicio: string; modalidad_tiempo: string; minutos_prepago: number;
      tarifa_hora_aplicada: number; total_pedidos: number; sesion_estado?: string; minutos_transcurridos?: number; segundos_transcurridos?: number;
      jugadores: Array<{ nombre: string }>;
    };
  };
  partida: Partida | null;
  sets: Array<{ numero_set: number; ganador: string | null }>;
  solicitudes: Solicitud[];
  consumos?: ConsumoMesa[];
  campeonato?: {
    torneo: { id: string; nombre: string; modalidad: string; meta_carambolas: number };
    partida_en_juego: PartidaCampeonato | null;
    partidas_pendientes: PartidaCampeonato[];
  } | null;
}

const COP = (v: number) => '$' + Math.round(v).toLocaleString('es-CO');
const fmtTiempo = (seg: number) => {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
};
const METAS = [null, 15, 20, 25, 30, 40];

export default function KioscoMesa({ numero }: { numero: number }) {
  const [estado, setEstado] = useState<EstadoMesa | null>(null);
  const [errorConexion, setErrorConexion] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [ahora, setAhora] = useState(Date.now());
  const baseStartRef = useRef<{ sesionId: string; startMs: number } | null>(null);
  const [tacada, setTacada] = useState(0);
  const [enviando, setEnviando] = useState(false);

  // Configuración de nuevo set y panel derecho de cuenta
  const [configAbierta, setConfigAbierta] = useState(false);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [numJug, setNumJug] = useState<2 | 3 | 4>(2);
  const [meta, setMeta] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      const data = await fetchKioscoMesa(numero);
      const s = data.mesa?.sesion;
      if (s && s.segundos_transcurridos !== undefined) {
        const now = Date.now();
        const candidateStart = now - s.segundos_transcurridos * 1000;
        const sid = s.sesion_id || s.hora_inicio;
        const prev = baseStartRef.current;
        if (
          !prev ||
          prev.sesionId !== sid ||
          s.sesion_estado === 'pausada' ||
          Math.abs(candidateStart - prev.startMs) > 1500
        ) {
          baseStartRef.current = { sesionId: sid, startMs: candidateStart };
        }
      } else {
        baseStartRef.current = null;
      }
      setEstado(data);
      setErrorConexion(false);
    } catch (e) {
      console.warn('Kiosco sin conexión con la caja:', e);
      setErrorConexion(true);
    }
  }, [numero]);

  useEffect(() => {
    cargar();
    const i = setInterval(cargar, 3000);
    const t = setInterval(() => setAhora(Date.now()), 250);
    return () => { clearInterval(i); clearInterval(t); };
  }, [cargar]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  const sesion = estado?.mesa.sesion || null;
  const partida = estado?.partida || null;
  const enJuego = partida?.estado === 'en_juego';
  const jugadorTurno = partida?.jugadores.find((j) => j.posicion === partida.turno_posicion);
  const ganador = partida?.estado === 'finalizada' && partida.ganador_posicion
    ? partida.jugadores.find((j) => j.posicion === partida.ganador_posicion) : null;

  const segundos = sesion
    ? sesion.sesion_estado === 'pausada'
      ? (sesion.segundos_transcurridos ?? (sesion.minutos_transcurridos ?? 0) * 60)
      : baseStartRef.current && baseStartRef.current.sesionId === (sesion.sesion_id || sesion.hora_inicio)
        ? Math.max(0, (ahora - baseStartRef.current.startMs) / 1000)
        : (ahora - new Date(sesion.hora_inicio).getTime()) / 1000
    : 0;
  const minutosCompletos = Math.max(0, Math.floor(segundos / 60));
  const costoTiempo = sesion ? (minutosCompletos / 60) * Number(sesion.tarifa_hora_aplicada) : 0;
  const restantePrepago = sesion?.modalidad_tiempo === 'prepago' ? sesion.minutos_prepago * 60 - segundos : null;

  const abrirConfig = () => {
    const previos = (sesion?.jugadores || []).filter((j) => j.nombre.trim().toLowerCase() !== 'mesa');
    setNumJug((partida?.num_jugadores as 2 | 3 | 4) || (previos.length >= 2 && previos.length <= 4 ? (previos.length as 2 | 3 | 4) : 2));
    setMeta(partida?.meta_carambolas ?? null);
    setConfigAbierta(true);
  };

  const ejecutar = async (fn: () => Promise<unknown>, okTexto?: string) => {
    if (enviando) return;
    setEnviando(true);
    try {
      await fn();
      if (okTexto) setAviso({ tipo: 'ok', texto: okTexto });
      await cargar();
    } catch (e) {
      setAviso({ tipo: 'error', texto: (e as Error).message });
    } finally {
      setEnviando(false);
    }
  };

  const iniciarSet = () => {
    const lista = Array.from({ length: numJug }, (_, i) => `Jugador ${i + 1}`);
    ejecutar(async () => {
      await kioscoNuevaPartida(numero, lista, meta);
      setConfigAbierta(false);
      setTacada(0);
    }, 'Set iniciado. ¡Buen juego!');
  };

  const terminarEntrada = () => {
    if (!partida || !jugadorTurno) return;
    const puntos = tacada;
    ejecutar(async () => {
      await kioscoTacada(partida.id, jugadorTurno.id, puntos);
      setTacada(0);
    });
  };

  const solicitar = (tipo: string, texto: string, detalle?: string) =>
    ejecutar(async () => {
      const r = await kioscoSolicitud(numero, tipo, detalle);
      if (r.duplicada) throw new Error('Esta solicitud ya fue enviada y está pendiente en caja.');
    }, texto);

  const pendiente = (tipo: string) => estado?.solicitudes.some((s) => s.tipo === tipo);

  const ordenados = useMemo(
    () => (partida ? [...partida.jugadores].sort((a, b) => b.puntos - a.puntos) : []),
    [partida]
  );

  // ===================== Pantallas =====================
  if (!estado) {
    return (
      <Centro>
        {errorConexion ? (
          <Tarjeta icono={<AlertCircle className="w-8 h-8" />} titulo="Sin conexión con la caja"
            texto="Verifica que la PC de control esté encendida y en la misma red." peligro />
        ) : (
          <p className="text-sm font-bold text-slate-500">Cargando mesa {numero}…</p>
        )}
      </Centro>
    );
  }

  const campeonato = estado?.campeonato || null;
  const partidaCamp = campeonato?.partida_en_juego || null;
  const pendientesCamp = campeonato?.partidas_pendientes || [];
  const modoCampeonato = Boolean(campeonato && (partidaCamp || (!sesion && pendientesCamp.length > 0)));

  if (modoCampeonato && campeonato) {
    return (
      <div className="w-full h-full flex flex-col gap-3 p-3 font-['Urbanist',sans-serif] select-none overflow-hidden"
        style={{ background: 'radial-gradient(900px 600px at 20% 10%, #DFEBF7, transparent 70%), #DCE6F0' }}>
        {/* Cabecera Modo Campeonato (sin tiempo ni cobro) */}
        <div className="bg-white px-5 py-3 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between shrink-0 gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-tocano.jpg" alt="El Encuentro Tocano" className="w-11 h-11 rounded-xl object-cover border border-slate-200" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-lg text-[#28353E] leading-none">{estado.mesa.nombre}</h3>
                <span className="text-[10px] font-black tracking-widest text-amber-800 uppercase bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-full flex items-center gap-1">
                  <Trophy className="w-3 h-3" /> Campeonato
                </span>
                {errorConexion && (
                  <span className="text-[10px] font-black uppercase text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full">Sin conexión</span>
                )}
              </div>
              <p className="text-xs font-semibold text-slate-500 mt-1">
                {campeonato.torneo.nombre} · {partidaCamp ? partidaCamp.ronda_label : 'Partidas asignadas a esta mesa'}
              </p>
            </div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-[#EDF2F7] border border-slate-300 text-right shrink-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">Modalidad</span>
            <span className="text-xs font-black text-[#184A35]">Torneo Oficial · Sin tiempo</span>
          </div>
        </div>

        {/* Contenido Modo Campeonato */}
        {partidaCamp ? (() => {
          const jugadoresCamp = [
            {
              idx: 0,
              nombre: partidaCamp.jugador1_nombre,
              pts: partidaCamp.puntos1,
              meta: partidaCamp.meta1 || partidaCamp.meta_carambolas,
              sum: 'punto1' as const,
              res: 'restar1' as const,
            },
            {
              idx: 1,
              nombre: partidaCamp.jugador2_nombre,
              pts: partidaCamp.puntos2,
              meta: partidaCamp.meta2 || partidaCamp.meta_carambolas,
              sum: 'punto2' as const,
              res: 'restar2' as const,
            },
          ];

          const renderJugadorCamp = (j: (typeof jugadoresCamp)[number]) => {
            const pct = Math.min(100, (j.pts / Math.max(1, j.meta)) * 100);
            const llego = j.pts >= j.meta;
            return (
              <div
                key={j.idx}
                className={`flex-1 min-h-0 rounded-2xl border p-4 flex flex-col justify-between transition-all ${
                  llego
                    ? 'bg-[#28353E] border-[#28353E] text-white shadow-xl'
                    : 'bg-white border-slate-300 text-[#28353E] shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${
                      llego ? 'bg-emerald-400 text-[#28353E]' : 'bg-[#EDF2F7] text-[#184A35]'
                    }`}>
                      {j.idx + 1}
                    </span>
                    <span className="font-black text-base truncate">{j.nombre}</span>
                  </div>
                  <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg border shrink-0 ${
                    llego ? 'bg-emerald-400 text-[#28353E] border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}>
                    Meta: {j.meta}
                  </span>
                </div>

                <div className="text-center my-auto min-h-0">
                  <div className="font-mono font-black leading-none text-[clamp(3rem,8vw,6.5rem)]">
                    {j.pts}
                  </div>
                  <span className={`text-xs font-bold ${llego ? 'text-emerald-300' : 'text-slate-400'}`}>
                    {llego ? '¡Meta alcanzada!' : `Faltan ${Math.max(0, j.meta - j.pts)} bolas`}
                  </span>
                </div>

                <div className="space-y-2 shrink-0">
                  <div className={`h-1.5 rounded-full overflow-hidden ${llego ? 'bg-white/15' : 'bg-[#EDF2F7]'}`}>
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="grid !grid-cols-4 gap-1.5">
                    {[2, 3, 4, 5].map((d) => (
                      <button
                        key={d}
                        type="button"
                        disabled={enviando || j.pts >= j.meta}
                        onClick={() => ejecutar(() => accionPartidaTorneo(partidaCamp.id, j.sum, undefined, d))}
                        className={`py-2 rounded-xl font-black text-xs flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed ${
                          llego ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-[#EDF2F7] text-[#28353E] hover:bg-slate-200'
                        }`}
                      >
                        +{d}
                      </button>
                    ))}
                  </div>
                  <div className="grid !grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={enviando || j.pts <= 0}
                      onClick={() => ejecutar(() => accionPartidaTorneo(partidaCamp.id, j.res, undefined, 1))}
                      className={`py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed ${
                        llego ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-[#EDF2F7] text-[#28353E] hover:bg-slate-200'
                      }`}
                    >
                      <Minus className="w-4 h-4" /> 1
                    </button>
                    <button
                      type="button"
                      disabled={enviando || j.pts >= j.meta}
                      onClick={() => ejecutar(() => accionPartidaTorneo(partidaCamp.id, j.sum, undefined, 1))}
                      className="py-2.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs flex items-center justify-center gap-1 shadow-sm cursor-pointer active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-4 h-4" /> 1
                    </button>
                  </div>
                </div>
              </div>
            );
          };

          return (
            <div className="flex-1 flex gap-3 overflow-hidden">
              <div className="w-[310px] xl:w-[350px] shrink-0 flex flex-col gap-2.5 min-h-0">
                {renderJugadorCamp(jugadoresCamp[0])}
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-2 overflow-hidden">
                <CamaraRetrasada />
                <div className="bg-white rounded-2xl border border-slate-300 shadow-xs px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <p className="font-black text-xs text-[#28353E] truncate">{partidaCamp.ronda_label}</p>
                    <p className="text-[11px] font-semibold text-slate-500 truncate">Sincronizado con Caja y Smart TV</p>
                  </div>
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => ejecutar(() => accionPartidaTorneo(partidaCamp.id, 'finalizar'), 'Partida de campeonato finalizada')}
                    className="px-5 py-2.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs flex items-center gap-2 shrink-0 cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" /> Finalizar Partida
                  </button>
                </div>
              </div>

              <div className="w-[310px] xl:w-[350px] shrink-0 flex flex-col gap-2.5 min-h-0">
                {renderJugadorCamp(jugadoresCamp[1])}
              </div>
            </div>
          );
        })() : (
          <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-300 shadow-xs p-6 overflow-y-auto">
            <div className="w-full max-w-lg mx-auto space-y-3 py-2">
              <div className="text-center mb-4">
                <div className="w-14 h-14 rounded-2xl bg-[#184A35] text-white flex items-center justify-center mx-auto mb-3">
                  <Trophy className="w-7 h-7 text-amber-300" />
                </div>
                <h3 className="font-black text-xl text-[#28353E]">Partidas del Campeonato · Mesa {numero}</h3>
                <p className="text-xs font-semibold text-slate-500 mt-1">Selecciona la partida que va a iniciar en esta mesa.</p>
              </div>
              {pendientesCamp.map((p) => (
                <div key={p.id} className="p-3.5 rounded-2xl bg-[#EDF2F7] border border-slate-300 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase text-[#184A35] block">{p.ronda_label}</span>
                    <span className="font-black text-sm text-[#28353E] truncate block">
                      {p.jugador1_nombre} <span className="text-slate-400 font-bold">vs</span> {p.jugador2_nombre}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">Meta: {p.meta1} / {p.meta2}</span>
                  </div>
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => ejecutar(() => accionPartidaTorneo(p.id, 'iniciar'), 'Partida de campeonato iniciada')}
                    className="px-4 py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs shrink-0 cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    Iniciar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {aviso && <Aviso aviso={aviso} />}
      </div>
    );
  }

  if (!sesion) {
    return (
      <Centro>
        <Tarjeta icono={<Lock className="w-8 h-8" />} titulo={`${estado.mesa.nombre}`}
          etiqueta="Mesa disponible"
          texto="Acércate a la caja para abrir la mesa. Cuando esté abierta podrás elegir jugadores y anotar puntos aquí.">
          <button onClick={() => solicitar('llamado_mesero', 'Mesero en camino')}
            disabled={pendiente('llamado_mesero')}
            className="w-full mt-6 py-4 rounded-2xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-sm shadow-lg shadow-[#184A35]/25 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50">
            <Bell className="w-5 h-5" /> {pendiente('llamado_mesero') ? 'Mesero solicitado' : 'Llamar al mesero'}
          </button>
        </Tarjeta>
        {aviso && <Aviso aviso={aviso} />}
      </Centro>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-3 p-3 font-['Urbanist',sans-serif] select-none overflow-hidden"
      style={{ background: 'radial-gradient(900px 600px at 20% 10%, #DFEBF7, transparent 70%), #DCE6F0' }}>
      {/* Cabecera */}
      <div className="bg-white px-5 py-3 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between shrink-0 gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-tocano.jpg" alt="El Encuentro Tocano" className="w-11 h-11 rounded-xl object-cover border border-slate-200" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-black text-lg text-[#28353E] leading-none">{estado.mesa.nombre}</h3>
              <span className="text-[10px] font-black tracking-widest text-[#184A35] uppercase bg-[#184A35]/10 px-2.5 py-1 rounded-full">
                {partida ? `Set #${partida.numero_set}` : 'En juego'}
              </span>
              {errorConexion && (
                <span className="text-[10px] font-black uppercase text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full">Sin conexión</span>
              )}
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-1">El Encuentro Tocano · Tablet de mesa</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Kpi icono={<Timer className="w-4 h-4" />} label={restantePrepago !== null ? 'Restante' : 'Tiempo'}
            valor={fmtTiempo(restantePrepago !== null ? restantePrepago : segundos)}
            alerta={restantePrepago !== null && restantePrepago < 600} />
          <Kpi icono={<Wallet className="w-4 h-4" />} label="Acumulado" valor={COP(costoTiempo + Number(sesion.total_pedidos || 0))} />
        </div>
      </div>

      <div className="flex-1 flex gap-3 overflow-hidden">
        {!partida ? (
          <div className="flex-1 bg-white rounded-2xl border border-slate-300 shadow-xs flex items-center justify-center p-6">
            <div className="text-center max-w-sm">
              <div className="w-16 h-16 rounded-2xl bg-[#184A35] text-white flex items-center justify-center mx-auto mb-4 shadow-md shadow-[#184A35]/20">
                <Users className="w-8 h-8" />
              </div>
              <h3 className="font-black text-2xl text-[#28353E]">¿Cuántos van a jugar?</h3>
              <p className="text-xs font-semibold text-slate-500 mt-1">Elige 2, 3 o 4 jugadores y empieza a anotar las carambolas.</p>
              <button onClick={abrirConfig}
                className="w-full mt-6 py-4 rounded-2xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-sm shadow-lg shadow-[#184A35]/25 flex items-center justify-center gap-2 active:scale-95 cursor-pointer">
                Configurar partida <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        ) : (
          (() => {
            const corte = partida.num_jugadores === 2 ? 1 : 2;
            const izquierda = partida.jugadores.slice(0, corte);
            const derecha = partida.jugadores.slice(corte);

            const renderTarjetaJugador = (j: JugadorPartida, compacta: boolean) => {
              const activo = enJuego && j.posicion === partida.turno_posicion;
              const prom = j.entradas ? (j.puntos / j.entradas).toFixed(2) : '0.00';
              const pct = partida.meta_carambolas ? Math.min(100, (j.puntos / partida.meta_carambolas) * 100) : 0;
              return (
                <div
                  key={j.id}
                  onClick={() => {
                    if (!enJuego) return;
                    if (activo) {
                      ejecutar(() => kioscoAjustar(partida.id, j.id, 1));
                    } else {
                      ejecutar(async () => { await kioscoCambiarTurno(partida.id, j.posicion); setTacada(0); });
                    }
                  }}
                  className={`relative flex-1 min-h-0 rounded-2xl border flex flex-col justify-between overflow-hidden transition-all ${
                    compacta ? 'p-2.5 xl:p-3' : 'p-4'
                  } ${
                    enJuego ? 'cursor-pointer active:scale-[0.99]' : ''
                  } ${
                    activo ? 'bg-[#28353E] border-[#28353E] text-white shadow-xl' : 'bg-white border-slate-300 text-[#28353E] shadow-xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`${compacta ? 'w-6 h-6 text-[11px]' : 'w-7 h-7 text-xs'} rounded-lg flex items-center justify-center font-black shrink-0 ${activo ? 'bg-emerald-400 text-[#28353E]' : 'bg-[#EDF2F7] text-slate-600'}`}>{j.posicion}</span>
                      <span className={`font-black truncate ${compacta ? 'text-sm' : 'text-base'}`}>{j.nombre}</span>
                    </div>
                    {activo && <span className={`font-black uppercase tracking-widest bg-emerald-400 text-[#28353E] rounded-full shrink-0 ${compacta ? 'text-[9px] px-2 py-0.5' : 'text-[10px] px-2 py-1'}`}>Turno</span>}
                    {ganador?.id === j.id && <Trophy className="w-5 h-5 text-amber-400 shrink-0" />}
                  </div>

                  <div className="text-center my-auto min-h-0">
                    <div className={`font-mono font-black leading-none ${compacta ? 'text-[clamp(2rem,5vh,3.75rem)]' : 'text-[clamp(3rem,8vw,6.5rem)]'}`}>
                      {j.puntos + (activo ? tacada : 0)}
                    </div>
                    {activo && tacada > 0 && (
                      <span className={`${compacta ? 'text-[10px]' : 'text-xs'} font-black text-emerald-300`}>+{tacada} en esta tacada</span>
                    )}
                  </div>

                  <div className="shrink-0">
                    {partida.meta_carambolas && (
                      <div className={`h-1.5 rounded-full overflow-hidden ${compacta ? 'mb-1.5' : 'mb-2'} ${activo ? 'bg-white/15' : 'bg-[#EDF2F7]'}`}>
                        <div className="h-full bg-emerald-400" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                    <div className={`grid !grid-cols-3 text-center font-bold uppercase tracking-wider ${compacta ? 'text-[9px]' : 'text-[10px]'} ${activo ? 'text-[#AAC7D5]' : 'text-slate-500'}`}>
                      <span>Entradas<b className={`block font-mono ${compacta ? 'text-xs' : 'text-sm'}`}>{j.entradas}</b></span>
                      <span>Promedio<b className={`block font-mono ${compacta ? 'text-xs' : 'text-sm'}`}>{prom}</b></span>
                      <span>Mayor<b className={`block font-mono ${compacta ? 'text-xs' : 'text-sm'}`}>{j.mayor_tacada}</b></span>
                    </div>
                    {enJuego && (
                      <div className={`flex flex-col ${compacta ? 'gap-1 mt-1.5' : 'gap-1.5 mt-2.5'}`} onClick={(e) => e.stopPropagation()}>
                        <div className={`grid !grid-cols-4 ${compacta ? 'gap-1' : 'gap-1.5'}`}>
                          {[2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              title={`Sumar ${n} puntos`}
                              onClick={() => ejecutar(() => kioscoAjustar(partida.id, j.id, n))}
                              className={`${compacta ? 'py-1.5 rounded-lg text-[11px]' : 'py-2 rounded-xl text-xs'} font-black active:scale-95 transition-all cursor-pointer ${
                                activo
                                  ? 'bg-white/15 hover:bg-white/25 text-white'
                                  : 'bg-[#EDF2F7] hover:bg-slate-200 text-[#28353E]'
                              }`}
                            >
                              +{n}
                            </button>
                          ))}
                        </div>
                        <div className={`grid !grid-cols-2 ${compacta ? 'gap-1.5' : 'gap-2'}`}>
                          <button
                            title="Restar 1"
                            onClick={() => ejecutar(() => kioscoAjustar(partida.id, j.id, -1))}
                            className={`${compacta ? 'py-1.5 rounded-lg text-[11px]' : 'py-2.5 rounded-xl text-xs'} font-black flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer ${
                              activo ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-[#EDF2F7] hover:bg-slate-200 text-[#28353E]'
                            }`}
                          >
                            <Minus className={compacta ? 'w-3.5 h-3.5' : 'w-4 h-4'} /> 1
                          </button>
                          <button
                            title="Sumar 1 carambola"
                            onClick={() => ejecutar(() => kioscoAjustar(partida.id, j.id, 1))}
                            className={`${compacta ? 'py-1.5 rounded-lg text-[11px]' : 'py-2.5 rounded-xl text-xs'} bg-[#184A35] hover:bg-[#123828] text-white font-black flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-all cursor-pointer`}
                          >
                            <Plus className={compacta ? 'w-3.5 h-3.5' : 'w-4 h-4'} /> 1
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <>
                {/* Lado izquierdo */}
                <div className="w-[310px] xl:w-[350px] shrink-0 flex flex-col gap-2.5 min-h-0">
                  {izquierda.map((j) => renderTarjetaJugador(j, izquierda.length > 1))}
                </div>

                {/* Centro: Grabación grande + Solicitudes compactas (sin scroll) */}
                <div className="flex-1 min-w-0 flex flex-col gap-2 overflow-hidden">
                  <CamaraRetrasada />

                  {!enJuego && (
                    <div className="bg-white rounded-2xl border border-slate-300 shadow-xs px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Trophy className="w-6 h-6 text-amber-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-black text-xs text-[#28353E] truncate">
                            {ganador ? `¡${ganador.nombre} ganó el set #${partida.numero_set}!` : `Set #${partida.numero_set} finalizado`}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500 truncate">
                            {ordenados.map((j) => `${j.nombre} (${j.puntos})`).join(' · ')}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={abrirConfig}
                        className="px-4 py-2 rounded-xl bg-[#184A35] text-white font-black text-xs flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Nuevo set
                      </button>
                    </div>
                  )}

                  <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-3 shrink-0">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-black text-xs text-[#28353E] uppercase tracking-wider">Solicitudes a la caja</h3>
                      {estado.sets.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto">
                          {estado.sets.slice(-3).map((s) => (
                            <span
                              key={s.numero_set}
                              className="text-[10px] font-bold bg-[#EDF2F7] text-[#28353E] px-2 py-0.5 rounded-full whitespace-nowrap"
                            >
                              Set #{s.numero_set}: {s.ganador || 'Sin ganador'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="grid !grid-cols-3 gap-2">
                      <AccionCompacta
                        icono={<Receipt className="w-4 h-4" />}
                        texto="Ver cuenta"
                        onClick={() => setCuentaAbierta(true)}
                      />
                      <AccionCompacta
                        icono={<Bell className="w-4 h-4" />}
                        texto="Llamar al mesero"
                        pendiente={pendiente('llamado_mesero')}
                        onClick={() => solicitar('llamado_mesero', 'Mesero en camino')}
                      />
                      <AccionCompacta
                        icono={<RotateCcw className="w-4 h-4" />}
                        texto="Nuevo set"
                        onClick={abrirConfig}
                      />
                    </div>
                  </div>
                </div>

                {/* Lado derecho */}
                <div className="w-[310px] xl:w-[350px] shrink-0 flex flex-col gap-2.5 min-h-0">
                  {derecha.map((j) => renderTarjetaJugador(j, derecha.length > 1))}
                </div>
              </>
            );
          })()
        )}
      </div>

      {/* Modal configurar partida */}
      {configAbierta && (
        <Modal titulo={partida ? `Nuevo set #${partida.numero_set + 1}` : 'Configurar partida'} onClose={() => setConfigAbierta(false)}>
          <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block mb-2">Número de jugadores</label>
          <div className="grid !grid-cols-3 gap-2 p-1 bg-[#EDF2F7] rounded-xl border border-slate-300">
            {[2, 3, 4].map((n) => (
              <button key={n} onClick={() => setNumJug(n as 2 | 3 | 4)}
                className={`py-3 rounded-lg text-sm font-black transition-all ${numJug === n ? 'bg-[#184A35] text-white shadow' : 'text-slate-600'}`}>
                {n} jugadores
              </button>
            ))}
          </div>

          <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block mt-4 mb-2 flex items-center gap-1">
            <Target className="w-3.5 h-3.5" /> Meta de carambolas
          </label>
          <div className="grid !grid-cols-6 gap-2">
            {METAS.map((m) => (
              <button key={String(m)} onClick={() => setMeta(m)}
                className={`py-2.5 rounded-xl text-xs font-black border ${meta === m ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-[#EDF2F7] text-slate-600 border-slate-300'}`}>
                {m ?? 'Libre'}
              </button>
            ))}
          </div>

          <button onClick={iniciarSet} disabled={enviando}
            className="w-full mt-6 py-4 rounded-2xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-sm shadow-lg shadow-[#184A35]/25 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50">
            <Check className="w-5 h-5" /> Empezar a jugar
          </button>
        </Modal>
      )}

      {/* Pantalla azul de bienvenida y pausa cuando ya se pidió la cuenta */}
      {sesion.sesion_estado === 'pausada' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-6 overflow-hidden"
          style={{ background: 'linear-gradient(135deg, #0F2942 0%, #1D4E7A 55%, #0B253C 100%)' }}
        >
          <style>{`
            @keyframes caerEstrella {
              0% { transform: translateY(-10vh) scale(0.8); opacity: 0; }
              15% { opacity: 0.9; }
              85% { opacity: 0.7; }
              100% { transform: translateY(110vh) scale(1.1); opacity: 0; }
            }
          `}</style>
          {/* Puntos blancos / estrellas cayendo */}
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
            {Array.from({ length: 38 }).map((_, i) => {
              const left = `${(i * 29 + 7) % 100}%`;
              const size = 2 + (i % 4) * 1.5;
              const dur = 5 + (i % 6) * 1.4;
              const delay = -((i * 1.3) % 8);
              return (
                <span
                  key={i}
                  style={{
                    position: 'absolute',
                    top: '-20px',
                    left,
                    width: `${size}px`,
                    height: `${size}px`,
                    borderRadius: '9999px',
                    background: 'rgba(255, 255, 255, 0.85)',
                    boxShadow: '0 0 8px rgba(255, 255, 255, 0.7)',
                    animation: `caerEstrella ${dur}s linear ${delay}s infinite`,
                  }}
                />
              );
            })}
          </div>

          <div className="relative z-10 w-full max-w-lg bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-8 text-center text-white shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-tocano.jpg"
              alt="El Encuentro Tocano"
              className="w-24 h-24 rounded-full object-cover mx-auto mb-4 border-4 border-white/30 shadow-xl"
            />
            <span className="inline-block text-[11px] font-black tracking-widest uppercase bg-amber-400 text-[#0F2942] px-3.5 py-1 rounded-full">
              Juego en pausa · Cuenta solicitada
            </span>
            <h2 className="font-black text-3xl mt-4 leading-tight">
              Bienvenido a<br />El Encuentro Tocano
            </h2>
            <p className="text-xs font-bold text-[#AAC7D5] mt-1">Club de Billar &amp; Café Bar</p>
            <p className="text-sm font-semibold text-white/90 mt-4 max-w-sm mx-auto leading-relaxed">
              Tu cuenta está siendo registrada en caja. En un momento te confirmamos si queda a un jugador o a la mesa.
            </p>
            <div className="grid !grid-cols-2 gap-3 mt-6">
              <button
                onClick={() => setCuentaAbierta(true)}
                className="py-3.5 px-4 rounded-2xl bg-white text-[#0F2942] font-black text-xs flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer"
              >
                <Receipt className="w-4 h-4" /> Ver mi cuenta
              </button>
              <button
                onClick={() => solicitar('llamado_mesero', 'Mesero en camino')}
                disabled={pendiente('llamado_mesero')}
                className="py-3.5 px-4 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Bell className="w-4 h-4" /> {pendiente('llamado_mesero') ? 'Mesero solicitado' : 'Llamar al mesero'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Panel lateral derecho con el detalle de la cuenta de la mesa */}
      {cuentaAbierta && (
        <div
          className="fixed inset-0 z-50 bg-[#28353E]/45 backdrop-blur-xs flex justify-end"
          onClick={() => setCuentaAbierta(false)}
        >
          <div
            className="w-full max-w-md h-full bg-white border-l border-slate-300 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera */}
            <div className="px-5 py-4 bg-[#EDF2F7] border-b border-slate-300 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#184A35] text-white flex items-center justify-center shadow-sm">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#28353E] leading-none">Cuenta de la mesa</h3>
                  <p className="text-xs font-semibold text-slate-500 mt-1">{estado.mesa.nombre}</p>
                </div>
              </div>
              <button
                onClick={() => setCuentaAbierta(false)}
                className="w-9 h-9 rounded-xl bg-white border border-slate-300 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Contenido */}
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
              {/* Tiempo de mesa */}
              <div className="bg-[#EDF2F7] rounded-2xl border border-slate-300 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Tiempo de juego ({sesion.modalidad_tiempo === 'prepago' ? 'Prepago' : 'Libre'})
                  </span>
                  <span className="font-mono font-black text-sm text-[#184A35]">{fmtTiempo(segundos)}</span>
                </div>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Tarifa: {COP(Number(sesion.tarifa_hora_aplicada))}/hora
                  </span>
                  <span className="font-mono font-black text-base text-[#28353E]">{COP(costoTiempo)}</span>
                </div>
              </div>

              {/* Lista de productos pedidos */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-[#28353E]">
                    Pedidos a la mesa ({(estado.consumos || []).length})
                  </h4>
                  <span className="font-mono font-black text-xs text-[#184A35]">
                    {COP(Number(sesion.total_pedidos || 0))}
                  </span>
                </div>

                {!estado.consumos || estado.consumos.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs font-semibold text-slate-500">
                    No hay pedidos de bar registrados en esta mesa todavía.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                    {estado.consumos.map((item) => (
                      <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-[#28353E] text-white font-mono font-black text-[11px]">
                              {item.cantidad}x
                            </span>
                            <span className="font-black text-sm text-[#28353E] truncate">{item.producto}</span>
                          </div>
                          {(item.nota || item.deportista) && (
                            <p className="text-[11px] font-semibold text-slate-500 mt-0.5 truncate">
                              {item.nota || item.deportista}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono font-black text-sm text-[#28353E]">{COP(Number(item.subtotal))}</p>
                          <p className="font-mono text-[10px] font-semibold text-slate-400">
                            c/u {COP(Number(item.precio_unitario))}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Pie con totales */}
            <div className="p-5 bg-[#EDF2F7] border-t border-slate-300 flex flex-col gap-2 shrink-0">
              <div className="flex justify-between text-xs font-bold text-slate-600">
                <span>Tiempo</span>
                <span className="font-mono">{COP(costoTiempo)}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-slate-600">
                <span>Consumo bar</span>
                <span className="font-mono">{COP(Number(sesion.total_pedidos || 0))}</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-slate-300">
                <span className="font-black text-sm text-[#28353E] uppercase">Total estimado</span>
                <span className="font-mono font-black text-2xl text-[#184A35]">
                  {COP(costoTiempo + Number(sesion.total_pedidos || 0))}
                </span>
              </div>
              {pendiente('solicitud_cuenta') || sesion.sesion_estado === 'pausada' ? (
                <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-center mt-1">
                  Cuenta solicitada · el juego está en pausa hasta que caja registre el cobro
                </p>
              ) : (
                <button
                  onClick={() => {
                    setCuentaAbierta(false);
                    solicitar('solicitud_cuenta', 'Cuenta solicitada a la caja · juego en pausa');
                  }}
                  disabled={enviando}
                  className="w-full mt-2 py-3.5 rounded-2xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-sm shadow-lg shadow-[#184A35]/25 flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Receipt className="w-4 h-4" />
                  Pedir la cuenta
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {aviso && <Aviso aviso={aviso} />}
    </div>
  );
}

// ===================== Componentes de apoyo =====================
function Centro({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="relative w-full h-full flex items-center justify-center p-6 font-['Urbanist',sans-serif] overflow-hidden"
      style={{ background: '#F8FAFC' }}
    >
      {/* Fondo blanco sólido con múltiples logos en diagonal cubriendo toda la pantalla */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '-60%',
          display: 'grid',
          gridTemplateColumns: 'repeat(14, 110px)',
          justifyContent: 'center',
          alignContent: 'center',
          gap: '44px',
          transform: 'rotate(-28deg)',
          pointerEvents: 'none',
          opacity: 0.14,
        }}
      >
        {Array.from({ length: 140 }).map((_, idx) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={idx}
            src="/logo-tocano.jpg"
            alt=""
            style={{
              width: '104px',
              height: '104px',
              borderRadius: '50%',
              objectFit: 'cover',
              filter: 'grayscale(10%)',
            }}
          />
        ))}
      </div>
      <div className="relative z-10 w-full flex items-center justify-center">{children}</div>
    </div>
  );
}

function Tarjeta({ icono, titulo, texto, etiqueta, peligro, children }: {
  icono: React.ReactNode; titulo: string; texto: string; etiqueta?: string; peligro?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-lg bg-white rounded-3xl p-8 border border-slate-300 shadow-xl text-center">
      {/* Encabezado del local con logo y título */}
      <div className="flex items-center justify-center gap-3 pb-5 mb-5 border-b border-slate-200">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-tocano.jpg"
          alt="El Encuentro Tocano"
          className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shadow-xs"
        />
        <div className="text-left">
          <h2 className="font-black text-lg text-[#28353E] leading-tight">El Encuentro Tocano</h2>
          <p className="text-[11px] font-bold text-slate-500">Club de Billar &amp; Café Bar</p>
        </div>
      </div>

      <div className={`w-14 h-14 rounded-2xl text-white flex items-center justify-center mx-auto mb-3 shadow-md ${peligro ? 'bg-rose-600' : 'bg-[#184A35] shadow-[#184A35]/20'}`}>
        {icono}
      </div>
      {etiqueta && (
        <span className="text-[11px] font-black tracking-widest text-[#184A35] uppercase bg-[#184A35]/10 px-3 py-1 rounded-full">{etiqueta}</span>
      )}
      <h3 className="font-black text-2xl text-[#28353E] mt-3">{titulo}</h3>
      <p className="text-xs font-semibold text-slate-500 mt-1 max-w-sm mx-auto">{texto}</p>
      {children}
    </div>
  );
}

function Kpi({ icono, label, valor, alerta }: { icono: React.ReactNode; label: string; valor: string; alerta?: boolean }) {
  return (
    <div className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${alerta ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-[#EDF2F7] border-slate-300 text-[#28353E]'}`}>
      <span className="text-slate-500">{icono}</span>
      <div>
        <p className="text-[9px] font-black uppercase tracking-widest text-slate-500 leading-none">{label}</p>
        <p className="font-mono font-black text-lg leading-tight">{valor}</p>
      </div>
    </div>
  );
}

function Accion({ icono, texto, onClick, pendiente }: { icono: React.ReactNode; texto: string; onClick: () => void; pendiente?: boolean }) {
  return (
    <button onClick={onClick} disabled={pendiente}
      className="w-full px-4 py-3.5 rounded-xl bg-[#EDF2F7] border border-slate-300 text-[#28353E] font-black text-sm flex items-center gap-3 active:scale-95 transition-all disabled:opacity-60">
      <span className="w-9 h-9 rounded-lg bg-[#184A35] text-white flex items-center justify-center">{icono}</span>
      <span className="flex-1 text-left">{texto}</span>
      {pendiente && <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-1 rounded-full">Enviado</span>}
    </button>
  );
}

function AccionCompacta({ icono, texto, onClick, pendiente }: { icono: React.ReactNode; texto: string; onClick: () => void; pendiente?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={pendiente}
      className="px-3 py-2 rounded-xl bg-[#EDF2F7] hover:bg-slate-200 border border-slate-300 text-[#28353E] font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-60 cursor-pointer"
    >
      <span className="w-7 h-7 rounded-lg bg-[#184A35] text-white flex items-center justify-center shrink-0">
        {icono}
      </span>
      <span className="truncate">{pendiente ? 'Enviado' : texto}</span>
    </button>
  );
}

function Modal({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-[#28353E]/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-300 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3 className="font-black text-lg text-[#28353E]">{titulo}</h3>
          <button onClick={onClose} className="w-9 h-9 rounded-xl bg-[#EDF2F7] flex items-center justify-center text-slate-600"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

function Aviso({ aviso }: { aviso: { tipo: 'ok' | 'error'; texto: string } }) {
  return (
    <div className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-5 py-3 rounded-2xl shadow-xl text-sm font-black flex items-center gap-2 ${
      aviso.tipo === 'ok' ? 'bg-[#184A35] text-white' : 'bg-rose-50 border border-rose-200 text-rose-700'}`}>
      {aviso.tipo === 'ok' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />} {aviso.texto}
    </div>
  );
}
