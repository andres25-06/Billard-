'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users, Timer, Wallet, Plus, Minus, Check, Bell, Receipt, Clock, RotateCcw,
  Trophy, Target, Lock, AlertCircle, X, ChevronRight,
} from 'lucide-react';
import {
  fetchKioscoMesa, kioscoNuevaPartida, kioscoTacada, kioscoAjustar, kioscoCambiarTurno, kioscoSolicitud,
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
interface EstadoMesa {
  mesa: {
    id: string; numero: number; nombre: string; tipo: string;
    sesion: null | {
      hora_inicio: string; modalidad_tiempo: string; minutos_prepago: number;
      tarifa_hora_aplicada: number; total_pedidos: number;
      jugadores: Array<{ nombre: string }>;
    };
  };
  partida: Partida | null;
  sets: Array<{ numero_set: number; ganador: string | null }>;
  solicitudes: Solicitud[];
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
  const [tacada, setTacada] = useState(0);
  const [enviando, setEnviando] = useState(false);

  // Configuración de nuevo set
  const [configAbierta, setConfigAbierta] = useState(false);
  const [numJug, setNumJug] = useState<2 | 3 | 4>(2);
  const [nombres, setNombres] = useState<string[]>(['', '', '', '']);
  const [meta, setMeta] = useState<number | null>(null);
  const [modalTiempo, setModalTiempo] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const data = await fetchKioscoMesa(numero);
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
    const t = setInterval(() => setAhora(Date.now()), 1000);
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

  const segundos = sesion ? (ahora - new Date(sesion.hora_inicio).getTime()) / 1000 : 0;
  const costoTiempo = sesion ? (segundos / 3600) * Number(sesion.tarifa_hora_aplicada) : 0;
  const restantePrepago = sesion?.modalidad_tiempo === 'prepago' ? sesion.minutos_prepago * 60 - segundos : null;

  const abrirConfig = () => {
    const previos = partida?.jugadores.map((j) => j.nombre)
      || (sesion?.jugadores || []).map((j) => j.nombre).filter((n) => n.trim().toLowerCase() !== 'mesa');
    const base = ['', '', '', ''].map((_, i) => previos[i] || '');
    setNombres(base);
    setNumJug((partida?.num_jugadores as 2 | 3 | 4) || (previos.length >= 2 && previos.length <= 4 ? previos.length as 2 | 3 | 4 : 2));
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
    const lista = nombres.slice(0, numJug).map((n, i) => n.trim() || `Jugador ${i + 1}`);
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
        {/* Marcador */}
        <div className="flex-1 flex flex-col gap-3 overflow-hidden">
          {!partida ? (
            <div className="flex-1 bg-white rounded-2xl border border-slate-300 shadow-xs flex items-center justify-center p-6">
              <div className="text-center max-w-sm">
                <div className="w-16 h-16 rounded-2xl bg-[#184A35] text-white flex items-center justify-center mx-auto mb-4 shadow-md shadow-[#184A35]/20">
                  <Users className="w-8 h-8" />
                </div>
                <h3 className="font-black text-2xl text-[#28353E]">¿Cuántos van a jugar?</h3>
                <p className="text-xs font-semibold text-slate-500 mt-1">Elige 2, 3 o 4 jugadores y empieza a anotar las carambolas.</p>
                <button onClick={abrirConfig}
                  className="w-full mt-6 py-4 rounded-2xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-sm shadow-lg shadow-[#184A35]/25 flex items-center justify-center gap-2 active:scale-95">
                  Configurar partida <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className={`grid gap-3 flex-1 min-h-0 ${partida.num_jugadores === 2 ? 'grid-cols-2' : partida.num_jugadores === 3 ? 'grid-cols-3' : 'grid-cols-2 grid-rows-2'}`}>
                {partida.jugadores.map((j) => {
                  const activo = enJuego && j.posicion === partida.turno_posicion;
                  const prom = j.entradas ? (j.puntos / j.entradas).toFixed(2) : '0.00';
                  const pct = partida.meta_carambolas ? Math.min(100, (j.puntos / partida.meta_carambolas) * 100) : 0;
                  return (
                    <div key={j.id}
                      onClick={() => enJuego && !activo && ejecutar(async () => { await kioscoCambiarTurno(partida.id, j.posicion); setTacada(0); })}
                      className={`relative rounded-2xl border p-4 flex flex-col justify-between overflow-hidden transition-all ${
                        activo ? 'bg-[#28353E] border-[#28353E] text-white shadow-xl' : 'bg-white border-slate-300 text-[#28353E] shadow-xs cursor-pointer'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black ${activo ? 'bg-emerald-400 text-[#28353E]' : 'bg-[#EDF2F7] text-slate-600'}`}>{j.posicion}</span>
                          <span className="font-black text-base truncate">{j.nombre}</span>
                        </div>
                        {activo && <span className="text-[10px] font-black uppercase tracking-widest bg-emerald-400 text-[#28353E] px-2 py-1 rounded-full">Turno</span>}
                        {ganador?.id === j.id && <Trophy className="w-5 h-5 text-amber-400" />}
                      </div>
                      <div className="text-center">
                        <div className="font-mono font-black leading-none text-[clamp(3rem,9vw,7rem)]">
                          {j.puntos + (activo ? tacada : 0)}
                        </div>
                        {activo && tacada > 0 && (
                          <span className="text-xs font-black text-emerald-300">+{tacada} en esta tacada</span>
                        )}
                      </div>
                      <div>
                        {partida.meta_carambolas && (
                          <div className={`h-1.5 rounded-full overflow-hidden mb-2 ${activo ? 'bg-white/15' : 'bg-[#EDF2F7]'}`}>
                            <div className="h-full bg-emerald-400" style={{ width: `${pct}%` }} />
                          </div>
                        )}
                        <div className={`grid grid-cols-3 text-center text-[10px] font-bold uppercase tracking-wider ${activo ? 'text-[#AAC7D5]' : 'text-slate-500'}`}>
                          <span>Entradas<b className="block text-sm font-mono">{j.entradas}</b></span>
                          <span>Promedio<b className="block text-sm font-mono">{prom}</b></span>
                          <span>Mayor<b className="block text-sm font-mono">{j.mayor_tacada}</b></span>
                        </div>
                        {enJuego && (
                          <div className="flex justify-center gap-2 mt-2" onClick={(e) => e.stopPropagation()}>
                            <button title="Corregir -1" onClick={() => ejecutar(() => kioscoAjustar(partida.id, j.id, -1))}
                              className={`px-3 py-1 rounded-lg text-[10px] font-black ${activo ? 'bg-white/10' : 'bg-[#EDF2F7]'}`}>Corregir −1</button>
                            <button title="Corregir +1" onClick={() => ejecutar(() => kioscoAjustar(partida.id, j.id, 1))}
                              className={`px-3 py-1 rounded-lg text-[10px] font-black ${activo ? 'bg-white/10' : 'bg-[#EDF2F7]'}`}>Corregir +1</button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Controles de tacada */}
              {enJuego && jugadorTurno ? (
                <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-3 flex items-center gap-3 shrink-0">
                  <div className="min-w-0 px-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Tacada de</p>
                    <p className="font-black text-[#28353E] truncate">{jugadorTurno.nombre}</p>
                  </div>
                  <button onClick={() => setTacada((t) => Math.max(0, t - 1))} disabled={tacada === 0}
                    className="w-16 h-16 rounded-2xl bg-[#EDF2F7] border border-slate-300 text-[#28353E] flex items-center justify-center active:scale-95 disabled:opacity-40">
                    <Minus className="w-7 h-7" />
                  </button>
                  <button onClick={() => setTacada((t) => t + 1)}
                    className="flex-1 h-16 rounded-2xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-lg shadow-lg shadow-[#184A35]/25 flex items-center justify-center gap-2 active:scale-95">
                    <Plus className="w-7 h-7" /> Carambola
                  </button>
                  <button onClick={terminarEntrada} disabled={enviando}
                    className="h-16 px-5 rounded-2xl bg-[#28353E] hover:bg-[#45576D] text-white font-black text-sm flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50">
                    <Check className="w-5 h-5" /> {tacada === 0 ? 'Falló · pasar turno' : `Anotar ${tacada} y pasar`}
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-4 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3">
                    <Trophy className="w-8 h-8 text-amber-500" />
                    <div>
                      <p className="font-black text-[#28353E]">{ganador ? `¡${ganador.nombre} ganó el set #${partida.numero_set}!` : `Set #${partida.numero_set} finalizado`}</p>
                      <p className="text-xs font-semibold text-slate-500">Clasificación: {ordenados.map((j) => `${j.nombre} (${j.puntos})`).join(' · ')}</p>
                    </div>
                  </div>
                  <button onClick={abrirConfig}
                    className="px-5 py-3 rounded-2xl bg-[#184A35] text-white font-black text-sm flex items-center gap-2 active:scale-95">
                    <RotateCcw className="w-4 h-4" /> Nuevo set
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Panel lateral */}
        <div className="w-[340px] shrink-0 flex flex-col gap-3 overflow-y-auto">
          <CamaraRetrasada />

          <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-4 flex flex-col gap-2">
            <h3 className="font-black text-sm text-[#28353E] mb-1">Solicitudes a la caja</h3>
            <Accion icono={<Clock className="w-5 h-5" />} texto="Pedir tiempo" pendiente={pendiente('solicitud_tiempo')}
              onClick={() => setModalTiempo(true)} />
            <Accion icono={<Receipt className="w-5 h-5" />} texto="Pedir la cuenta" pendiente={pendiente('solicitud_cuenta')}
              onClick={() => solicitar('solicitud_cuenta', 'Cuenta solicitada a la caja')} />
            <Accion icono={<Bell className="w-5 h-5" />} texto="Llamar al mesero" pendiente={pendiente('llamado_mesero')}
              onClick={() => solicitar('llamado_mesero', 'Mesero en camino')} />
            <Accion icono={<RotateCcw className="w-5 h-5" />} texto={partida ? 'Nuevo set' : 'Configurar partida'}
              onClick={abrirConfig} />
          </div>

          {estado.sets.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-4">
              <h3 className="font-black text-sm text-[#28353E] mb-2">Sets jugados</h3>
              <div className="flex flex-col gap-1.5">
                {estado.sets.map((s) => (
                  <div key={s.numero_set} className="flex items-center justify-between text-xs font-bold bg-[#EDF2F7] rounded-xl px-3 py-2">
                    <span className="text-slate-500">Set #{s.numero_set}</span>
                    <span className="text-[#28353E] flex items-center gap-1">
                      {s.ganador ? <><Trophy className="w-3.5 h-3.5 text-amber-500" /> {s.ganador}</> : 'Sin ganador'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal configurar partida */}
      {configAbierta && (
        <Modal titulo={partida ? `Nuevo set #${partida.numero_set + 1}` : 'Configurar partida'} onClose={() => setConfigAbierta(false)}>
          <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block mb-2">Número de jugadores</label>
          <div className="grid grid-cols-3 gap-2 p-1 bg-[#EDF2F7] rounded-xl border border-slate-300">
            {[2, 3, 4].map((n) => (
              <button key={n} onClick={() => setNumJug(n as 2 | 3 | 4)}
                className={`py-3 rounded-lg text-sm font-black transition-all ${numJug === n ? 'bg-[#184A35] text-white shadow' : 'text-slate-600'}`}>
                {n} jugadores
              </button>
            ))}
          </div>

          <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block mt-4 mb-2">Nombres</label>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: numJug }).map((_, i) => (
              <input key={i} value={nombres[i]} maxLength={40} placeholder={`Jugador ${i + 1}`}
                onChange={(e) => setNombres((prev) => prev.map((v, k) => (k === i ? e.target.value : v)))}
                className="w-full px-4 py-3 rounded-xl bg-white border border-slate-300 text-sm font-bold text-[#28353E] focus:outline-none focus:ring-2 focus:ring-[#184A35]" />
            ))}
          </div>

          <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block mt-4 mb-2 flex items-center gap-1">
            <Target className="w-3.5 h-3.5" /> Meta de carambolas
          </label>
          <div className="grid grid-cols-6 gap-2">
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

      {/* Modal pedir tiempo */}
      {modalTiempo && (
        <Modal titulo="Pedir más tiempo" onClose={() => setModalTiempo(false)}>
          <p className="text-xs font-semibold text-slate-500 mb-3">La solicitud llega a la caja para que agreguen el tiempo a la mesa.</p>
          <div className="grid grid-cols-2 gap-2">
            {['30 min', '1 hora', '2 horas', 'Tiempo libre'].map((op) => (
              <button key={op} onClick={() => { setModalTiempo(false); solicitar('solicitud_tiempo', 'Tiempo solicitado a la caja', op); }}
                className="py-4 rounded-2xl bg-[#EDF2F7] border border-slate-300 text-[#28353E] font-black text-sm active:scale-95">
                {op}
              </button>
            ))}
          </div>
        </Modal>
      )}

      {aviso && <Aviso aviso={aviso} />}
    </div>
  );
}

// ===================== Componentes de apoyo =====================
function Centro({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full h-full flex items-center justify-center p-6 font-['Urbanist',sans-serif]"
      style={{ background: 'radial-gradient(900px 600px at 20% 10%, #DFEBF7, transparent 70%), #DCE6F0' }}>
      {children}
    </div>
  );
}

function Tarjeta({ icono, titulo, texto, etiqueta, peligro, children }: {
  icono: React.ReactNode; titulo: string; texto: string; etiqueta?: string; peligro?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-lg bg-white rounded-3xl p-8 border border-slate-300 shadow-xl text-center">
      <div className={`w-16 h-16 rounded-2xl text-white flex items-center justify-center mx-auto mb-4 shadow-md ${peligro ? 'bg-rose-600' : 'bg-[#184A35] shadow-[#184A35]/20'}`}>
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
