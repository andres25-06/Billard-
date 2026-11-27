'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Trophy, Users, Award, Play, Plus, Tv, Swords, CheckCircle2,
  CircleDot, Pencil, Trash2, X, Minus, Sparkles, RefreshCw,
} from 'lucide-react';
import {
  fetchTorneoActivo,
  crearTorneo,
  agregarGrupoTorneo,
  editarGrupoTorneo,
  eliminarGrupoTorneo,
  generarPartidasTorneo,
  crearPartidaTorneo,
  generarLlavesTorneo,
  accionPartidaTorneo,
  configurarLimiteEntradasTorneo,
  configurarPartidaTorneo,
  registrarPenaltisGrupo,
  cambiarVistaTV,
  cambiarCarruselTV,
  fetchClientes,
} from '@/lib/api';
import LlavesBracket from './LlavesBracket';

type TabTorneo = 'grupos' | 'llaves' | 'partidas';

interface ClienteBD {
  id: string;
  codigo?: string;
  nombre: string;
  apodo?: string;
  referencia?: string;
}

interface TorneoJugador {
  id: string;
  grupo_id: string;
  nombre: string;
  pj: number;
  pg: number;
  puntos: number;
  carambolas: number;
  entradas: number;
  meta_carambolas?: number;
  penaltis?: number | null;
  prom: string;
  clasificado: boolean;
}

interface TorneoGrupo {
  id: string;
  nombre: string;
  mesa_numero: number | null;
  orden: number;
  jugadores: TorneoJugador[];
}

interface TorneoPartida {
  id: string;
  fase: 'grupos' | 'octavos' | 'cuartos' | 'semifinal' | 'final';
  grupo_id: string | null;
  ronda_label: string;
  mesa_numero: number | null;
  jugador1_nombre: string;
  jugador2_nombre: string;
  puntos1: number;
  puntos2: number;
  entradas1?: number;
  entradas2?: number;
  meta1?: number;
  meta2?: number;
  meta_carambolas: number;
  limite_entradas?: number | null;
  num_sets?: number;
  set_actual?: number;
  set1_meta1?: number | null;
  set1_meta2?: number | null;
  set1_puntos1?: number;
  set1_puntos2?: number;
  set2_meta1?: number | null;
  set2_meta2?: number | null;
  set2_puntos1?: number;
  set2_puntos2?: number;
  estado: 'pendiente' | 'en_juego' | 'finalizada';
  ganador_nombre: string | null;
}

interface TorneoInfo {
  id: string;
  nombre: string;
  modalidad: string;
  meta_carambolas: number;
  limite_entradas?: number | null;
  jugadores_por_grupo: number;
  clasifican_por_grupo: number;
  bolsa_premio: number;
  estado: 'en_curso' | 'finalizado';
  campeon_nombre: string | null;
  vista_tv?: 'grupos' | 'llaves';
  carrusel_tv_activo?: boolean;
}

export default function ViewTorneos() {
  const [tab, setTab] = useState<TabTorneo>('grupos');
  const [filtroFasePartidas, setFiltroFasePartidas] = useState<'todas' | TorneoPartida['fase']>('todas');
  const [cargando, setCargando] = useState(true);
  const [torneo, setTorneo] = useState<TorneoInfo | null>(null);
  const [torneos, setTorneos] = useState<TorneoInfo[]>([]);
  const [grupos, setGrupos] = useState<TorneoGrupo[]>([]);
  const [partidas, setPartidas] = useState<TorneoPartida[]>([]);
  const [clientesBD, setClientesBD] = useState<ClienteBD[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modales
  const [modalNuevoTorneo, setModalNuevoTorneo] = useState(false);
  const [formTorneo, setFormTorneo] = useState({
    nombre: 'Campeonato Tres Bandas',
    modalidad: 'Tres Bandas',
    meta_carambolas: 30,
    jugadores_por_grupo: 3,
    clasifican_por_grupo: 2,
    bolsa_premio: 0,
    num_grupos_iniciales: 4,
    sin_limite_entradas: true,
    limite_entradas: 25,
  });
  const [modalEntradasTorneo, setModalEntradasTorneo] = useState(false);
  const [formEntradasTorneo, setFormEntradasTorneo] = useState({ sin_limite: true, limite: 25 });
  const [partidaEditando, setPartidaEditando] = useState<TorneoPartida | null>(null);
  const [formConfigPartida, setFormConfigPartida] = useState({
    puntos1: 0,
    puntos2: 0,
    entradas1: 0,
    entradas2: 0,
    meta1: 30,
    meta2: 30,
    sin_limite_entradas: true,
    limite_entradas: 25,
    num_sets: 1,
    set_actual: 1,
    set1_meta1: 15,
    set1_meta2: 15,
    set1_puntos1: 0,
    set1_puntos2: 0,
    set2_meta1: 20,
    set2_meta2: 20,
    set2_puntos1: 0,
    set2_puntos2: 0,
  });

  const [grupoModalAbierto, setGrupoModalAbierto] = useState(false);
  const [grupoEditando, setGrupoEditando] = useState<TorneoGrupo | null>(null);
  const [jugadorMenuIdx, setJugadorMenuIdx] = useState<number | null>(null);
  const [partidaMenuCampo, setPartidaMenuCampo] = useState<1 | 2 | null>(null);
  const [formGrupo, setFormGrupo] = useState<{
    nombre: string;
    mesa_numero: string;
    jugadores: Array<{ nombre: string; meta_carambolas: number }>;
  }>({
    nombre: '',
    mesa_numero: '1',
    jugadores: [],
  });

  const [modalNuevaPartida, setModalNuevaPartida] = useState(false);
  const [formPartida, setFormPartida] = useState({
    ronda_label: 'Partida Amistosa / Desempate',
    mesa_numero: '1',
    jugador1_nombre: '',
    jugador2_nombre: '',
  });
  const [grupoPenaltis, setGrupoPenaltis] = useState<TorneoGrupo | null>(null);
  const [formPenaltis, setFormPenaltis] = useState<Record<string, number>>({});

  const abrirPenaltis = (g: TorneoGrupo) => {
    const mapa: Record<string, number> = {};
    g.jugadores.forEach((j) => {
      mapa[j.id] = j.penaltis ?? 0;
    });
    setFormPenaltis(mapa);
    setGrupoPenaltis(g);
  };

  const handleGuardarPenaltis = async () => {
    if (!grupoPenaltis) return;
    const resultados = grupoPenaltis.jugadores.map((j) => ({
      jugador_id: j.id,
      bolas: Math.max(0, Number(formPenaltis[j.id] ?? 0)),
    }));
    await ejecutar(() => registrarPenaltisGrupo(grupoPenaltis.id, resultados));
    setGrupoPenaltis(null);
  };

  const aplicarDatos = (data: {
    torneo: TorneoInfo | null;
    torneos: TorneoInfo[];
    grupos: TorneoGrupo[];
    partidas: TorneoPartida[];
  }) => {
    setTorneo(data.torneo);
    setTorneos(data.torneos || []);
    setGrupos(data.grupos || []);
    setPartidas(data.partidas || []);
  };

  const cargar = useCallback(async (tid?: string) => {
    try {
      const data = await fetchTorneoActivo(tid);
      aplicarDatos(data);
      setErrorMsg(null);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Error cargando campeonatos');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    fetchClientes()
      .then((res) => setClientesBD((res?.clientes || []).filter((c: any) => c.activo !== false)))
      .catch(() => {});
  }, [cargar]);

  useEffect(() => {
    if (!torneo) return;
    const t = setInterval(() => cargar(torneo.id), 5000);
    return () => clearInterval(t);
  }, [torneo, cargar]);

  const ejecutar = async (fn: () => Promise<any>) => {
    try {
      const data = await fn();
      if (data && 'torneo' in data) aplicarDatos(data);
      setErrorMsg(null);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Ocurrió un error');
    }
  };

  const handleCrearTorneo = async () => {
    if (!formTorneo.nombre.trim()) return;
    await ejecutar(() =>
      crearTorneo({
        nombre: formTorneo.nombre,
        modalidad: formTorneo.modalidad,
        meta_carambolas: formTorneo.meta_carambolas,
        jugadores_por_grupo: formTorneo.jugadores_por_grupo,
        clasifican_por_grupo: formTorneo.clasifican_por_grupo,
        bolsa_premio: formTorneo.bolsa_premio,
        num_grupos_iniciales: formTorneo.num_grupos_iniciales,
        limite_entradas: formTorneo.sin_limite_entradas ? null : Math.max(1, formTorneo.limite_entradas),
      }),
    );
    setModalNuevoTorneo(false);
  };

  const abrirConfigPartida = (p: TorneoPartida) => {
    const lim = p.limite_entradas ?? torneo?.limite_entradas ?? null;
    const m1 = p.meta1 ?? p.meta_carambolas;
    const m2 = p.meta2 ?? p.meta_carambolas;
    setFormConfigPartida({
      puntos1: p.puntos1,
      puntos2: p.puntos2,
      entradas1: p.entradas1 ?? 0,
      entradas2: p.entradas2 ?? 0,
      meta1: m1,
      meta2: m2,
      sin_limite_entradas: !lim || lim <= 0,
      limite_entradas: lim && lim > 0 ? lim : 25,
      num_sets: p.num_sets === 2 ? 2 : 1,
      set_actual: p.set_actual === 2 ? 2 : 1,
      set1_meta1: p.set1_meta1 ?? Math.max(5, Math.round(m1 / 2)),
      set1_meta2: p.set1_meta2 ?? Math.max(5, Math.round(m2 / 2)),
      set1_puntos1: p.set1_puntos1 ?? 0,
      set1_puntos2: p.set1_puntos2 ?? 0,
      set2_meta1: p.set2_meta1 ?? Math.max(5, Math.round(m1 / 2)),
      set2_meta2: p.set2_meta2 ?? Math.max(5, Math.round(m2 / 2)),
      set2_puntos1: p.set2_puntos1 ?? 0,
      set2_puntos2: p.set2_puntos2 ?? 0,
    });
    setPartidaEditando(p);
  };

  const handleAgregarGrupo = () => {
    if (!torneo) return;
    const letra = String.fromCharCode(65 + grupos.length);
    setGrupoEditando(null);
    setFormGrupo({
      nombre: `Grupo ${letra}`,
      mesa_numero: String((grupos.length % 4) + 1),
      jugadores: Array.from({ length: torneo.jugadores_por_grupo }, () => ({
        nombre: '',
        meta_carambolas: torneo.meta_carambolas,
      })),
    });
    setGrupoModalAbierto(true);
  };

  const handleAbrirEditarGrupo = (g: TorneoGrupo) => {
    setFormGrupo({
      nombre: g.nombre,
      mesa_numero: g.mesa_numero ? String(g.mesa_numero) : '',
      jugadores: g.jugadores.map((j) => ({
        nombre: j.nombre,
        meta_carambolas: j.meta_carambolas || torneo?.meta_carambolas || 30,
      })),
    });
    setGrupoEditando(g);
    setGrupoModalAbierto(true);
  };

  const handleGuardarEdicionGrupo = async () => {
    if (!torneo) return;
    const detalle = formGrupo.jugadores
      .map((j) => ({
        nombre: j.nombre.trim(),
        meta_carambolas: Math.max(1, Number(j.meta_carambolas) || torneo.meta_carambolas),
      }))
      .filter((j) => j.nombre.length > 0);
    if (detalle.length < 2) {
      setErrorMsg('El grupo debe tener al menos 2 jugadores.');
      return;
    }
    const unicos = new Set(detalle.map((d) => d.nombre.toLowerCase()));
    if (unicos.size !== detalle.length) {
      setErrorMsg('No se puede repetir el mismo jugador en el mismo grupo.');
      return;
    }
    const enOtrosGrupos = new Set(
      grupos
        .filter((g) => g.id !== grupoEditando?.id)
        .flatMap((g) => g.jugadores.map((j) => j.nombre.trim().toLowerCase()))
        .filter(Boolean),
    );
    const yaRegistrado = detalle.find((d) => enOtrosGrupos.has(d.nombre.toLowerCase()));
    if (yaRegistrado) {
      setErrorMsg(`El jugador '${yaRegistrado.nombre}' ya pertenece a otro grupo de este torneo.`);
      return;
    }
    const payload = {
      nombre: formGrupo.nombre.trim() || (grupoEditando?.nombre ?? 'Grupo'),
      mesa_numero: formGrupo.mesa_numero ? Number(formGrupo.mesa_numero) : null,
      jugadores: detalle.map((d) => d.nombre),
      jugadores_detalle: detalle,
    };
    if (grupoEditando) {
      await ejecutar(() => editarGrupoTorneo(grupoEditando.id, payload));
    } else {
      await ejecutar(() => agregarGrupoTorneo(torneo.id, payload));
    }
    setGrupoModalAbierto(false);
    setGrupoEditando(null);
  };

  const handleCrearPartidaManual = async () => {
    if (!torneo || !formPartida.jugador1_nombre.trim() || !formPartida.jugador2_nombre.trim()) return;
    if (formPartida.jugador1_nombre.trim().toLowerCase() === formPartida.jugador2_nombre.trim().toLowerCase()) {
      setErrorMsg('No se puede enfrentar al mismo jugador contra sí mismo.');
      return;
    }
    await ejecutar(() =>
      crearPartidaTorneo(torneo.id, {
        fase: 'grupos',
        ronda_label: formPartida.ronda_label.trim() || 'Partida',
        mesa_numero: formPartida.mesa_numero ? Number(formPartida.mesa_numero) : null,
        jugador1_nombre: formPartida.jugador1_nombre.trim(),
        jugador2_nombre: formPartida.jugador2_nombre.trim(),
      }),
    );
    setModalNuevaPartida(false);
    setFormPartida({ ronda_label: 'Partida Amistosa / Desempate', mesa_numero: '1', jugador1_nombre: '', jugador2_nombre: '' });
  };

  const totalJugadores = grupos.reduce((acc, g) => acc + g.jugadores.length, 0);
  const partidasEnJuego = partidas.filter((p) => p.estado === 'en_juego');
  const octavos = partidas.filter((p) => p.fase === 'octavos');
  const cuartos = partidas.filter((p) => p.fase === 'cuartos');
  const semifinales = partidas.filter((p) => p.fase === 'semifinal');
  const finalPartida = partidas.find((p) => p.fase === 'final');

  return (
    <div className="w-full h-full flex flex-col gap-3 font-['Urbanist',sans-serif] select-none overflow-hidden">
      {/* 1. Barra Superior del Torneo */}
      <div className="bg-white px-5 py-3 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between shrink-0 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#184A35] text-white flex items-center justify-center shadow-xs shrink-0">
            <Trophy className="w-5 h-5 text-amber-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {torneos.length > 1 ? (
                <select
                  value={torneo?.id || ''}
                  onChange={(e) => cargar(e.target.value)}
                  className="font-black text-base text-[#28353E] bg-transparent border-b border-slate-300 focus:outline-none cursor-pointer"
                >
                  {torneos.map((t) => (
                    <option key={t.id} value={t.id}>{t.nombre}</option>
                  ))}
                </select>
              ) : (
                <h3 className="font-black text-base text-[#28353E] leading-none truncate">
                  {torneo ? torneo.nombre : 'Campeonatos · El Encuentro Tocano'}
                </h3>
              )}
              {torneo && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                  torneo.estado === 'finalizado'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}>
                  {torneo.estado === 'finalizado' ? 'Finalizado' : 'En Curso'}
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold text-slate-500 mt-1 flex items-center gap-2 truncate">
              {torneo ? (
                <>
                  <span>{totalJugadores} jugadores inscritos</span>
                  <span>•</span>
                  <span>Grupos de {torneo.jugadores_por_grupo} (clasifican {torneo.clasifican_por_grupo})</span>
                  <span>•</span>
                  <span>A {torneo.meta_carambolas} carambolas</span>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => {
                      const lim = torneo.limite_entradas ?? null;
                      setFormEntradasTorneo({
                        sin_limite: !lim || lim <= 0,
                        limite: lim && lim > 0 ? lim : 25,
                      });
                      setModalEntradasTorneo(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[#28353E] font-bold cursor-pointer"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    {torneo.limite_entradas && torneo.limite_entradas > 0
                      ? `Límite ${torneo.limite_entradas} entradas`
                      : 'Sin límite de entradas'}
                  </button>
                </>
              ) : (
                <span>Crea un torneo para gestionar grupos, llaves y transmitir a la Smart TV</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setModalNuevoTorneo(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#28353E] font-bold text-xs flex items-center gap-1.5 border border-slate-300 cursor-pointer transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo Torneo</span>
          </button>

          {torneo && (
            <>
              <div className="flex items-center bg-[#EDF2F7] border border-slate-300 rounded-xl p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => ejecutar(() => cambiarVistaTV(torneo.id, 'grupos'))}
                  className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all ${
                    (torneo.vista_tv || 'grupos') === 'grupos'
                      ? 'bg-[#28353E] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#28353E]'
                  }`}
                >
                  TV: Grupos
                </button>
                <button
                  type="button"
                  onClick={() => ejecutar(() => cambiarVistaTV(torneo.id, 'llaves'))}
                  className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all ${
                    torneo.vista_tv === 'llaves'
                      ? 'bg-[#28353E] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#28353E]'
                  }`}
                >
                  TV: Llaves
                </button>
              </div>

              <button
                type="button"
                onClick={() => ejecutar(() => cambiarCarruselTV(torneo.id, !torneo.carrusel_tv_activo))}
                className={`px-3 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 border cursor-pointer transition-all ${
                  torneo.carrusel_tv_activo
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                    : 'bg-slate-100 text-[#28353E] border-slate-300 hover:bg-slate-200'
                }`}
              >
                <CircleDot className={`w-3.5 h-3.5 ${torneo.carrusel_tv_activo ? 'text-emerald-600 animate-pulse' : 'text-slate-500'}`} />
                <span>{torneo.carrusel_tv_activo ? 'Detener Carrusel TV' : 'Carrusel Mesas TV'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => window.open('/tv', '_blank', 'noopener,noreferrer')}
            className="px-4 py-2 rounded-xl bg-[#28353E] hover:bg-[#1a2329] text-white font-black text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
          >
            <Tv className="w-3.5 h-3.5 text-emerald-400" />
            <span>Transmitir a Smart TV</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-between shrink-0">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {cargando ? (
        <div className="flex-1 bg-white rounded-2xl border border-slate-300 flex items-center justify-center text-slate-400 text-sm font-bold gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" /> Cargando campeonatos...
        </div>
      ) : !torneo ? (
        <div className="flex-1 bg-white rounded-2xl border border-slate-300 flex flex-col items-center justify-center p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#184A35] text-white flex items-center justify-center mb-4 shadow-lg">
            <Trophy className="w-8 h-8 text-amber-300" />
          </div>
          <h3 className="font-black text-xl text-[#28353E]">Aún no hay campeonatos creados</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md">
            Crea un torneo con grupos y meta de carambolas para llevar el marcador en vivo y proyectarlo en la Smart TV.
          </p>
          <button
            type="button"
            onClick={() => setModalNuevoTorneo(true)}
            className="mt-5 px-6 py-3 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-sm flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Crear Primer Torneo
          </button>
        </div>
      ) : (
        <>
          {/* 2. Pestañas de Navegación + Resumen */}
          <div className="bg-white px-4 py-2 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between shrink-0 gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {[
                { id: 'grupos', label: 'Fase de Grupos', icon: Users },
                { id: 'llaves', label: 'Llaves / Eliminatorias', icon: Award },
                { id: 'partidas', label: `Partidas (${partidas.length})`, icon: Swords },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id as TabTorneo)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      active ? 'bg-[#28353E] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 text-xs font-bold text-slate-600">
              {tab === 'grupos' && (() => {
                const partidasYaGeneradas = partidas.some((p) => p.fase === 'grupos');
                const torneoIniciado = partidas.length > 0;
                return (
                  <>
                    <button
                      type="button"
                      disabled={partidasYaGeneradas}
                      onClick={() => ejecutar(() => generarPartidasTorneo(torneo.id))}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed text-[#28353E] font-bold text-xs flex items-center gap-1 border border-slate-300 cursor-pointer"
                    >
                      <Swords className="w-3.5 h-3.5" /> {partidasYaGeneradas ? 'Partidas Generadas' : 'Generar Partidas'}
                    </button>
                    <button
                      type="button"
                      disabled={torneoIniciado}
                      onClick={handleAgregarGrupo}
                      className="px-3 py-1.5 rounded-xl bg-[#184A35] hover:bg-[#123828] disabled:opacity-45 disabled:cursor-not-allowed text-white font-black text-xs flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar Grupo
                    </button>
                  </>
                );
              })()}
              {tab === 'llaves' && (
                <button
                  type="button"
                  onClick={() => ejecutar(() => generarLlavesTorneo(torneo.id))}
                  className="px-3 py-1.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Sortear Llaves (1 vs 1)
                </button>
              )}
              {tab === 'partidas' && (
                <button
                  type="button"
                  disabled={partidas.length > 0}
                  onClick={() => setModalNuevaPartida(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#184A35] hover:bg-[#123828] disabled:opacity-45 disabled:cursor-not-allowed text-white font-black text-xs flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Nueva Partida
                </button>
              )}
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {partidasEnJuego.length} en curso
              </span>
            </div>
          </div>

          {/* 3. Contenido según Pestaña */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {/* TAB 1: FASE DE GRUPOS */}
            {tab === 'grupos' && (
              <div
                className="grid grid-cols-4 gap-3 pb-2"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
              >
                {grupos.map((g) => (
                  <div
                    key={g.id}
                    className="bg-white rounded-2xl border border-slate-300 shadow-xs flex flex-col overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-[#28353E] text-white flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-black text-xs truncate">{g.nombre}</span>
                        {g.mesa_numero && (
                          <span className="text-[10px] font-bold text-emerald-300 bg-white/10 px-2 py-0.5 rounded-md shrink-0">
                            Mesa {g.mesa_numero}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAbrirEditarGrupo(g)}
                          className="p-1 rounded-md hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
                          title="Editar grupo"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => ejecutar(() => eliminarGrupoTorneo(g.id))}
                          className="p-1 rounded-md hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 cursor-pointer"
                          title="Eliminar grupo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-2">
                        {g.jugadores.map((j, jIdx) => (
                          <div
                            key={j.id}
                            className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                              j.clasificado
                                ? 'bg-emerald-50/70 border-emerald-200 text-slate-900'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-[11px] text-[#184A35]">{jIdx + 1}.</span>
                                <span className="font-bold truncate">{j.nombre}</span>
                              </div>
                              <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                                PJ: {j.pj} · Prom: {j.prom} · Meta: {j.meta_carambolas || torneo.meta_carambolas}
                                {j.penaltis != null && (
                                  <span className="ml-1.5 text-amber-700 font-bold">· Penaltis: {j.penaltis} bolas</span>
                                )}
                              </span>
                            </div>
                            <span className="font-mono font-black text-xs px-2 py-0.5 rounded-md bg-white border border-slate-200 shrink-0">
                              {j.puntos} pts
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[10.5px] font-bold text-slate-400 gap-2">
                        <span>Clasifican top {torneo.clasifican_por_grupo}</span>
                        <div className="flex items-center gap-2">
                          {(() => {
                            const conPuntos = g.jugadores.filter((j) => j.puntos > 0);
                            const hayEmpate = new Set(conPuntos.map((j) => j.puntos)).size < conPuntos.length;
                            return (
                              <button
                                type="button"
                                onClick={() => abrirPenaltis(g)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black border cursor-pointer ${
                                  hayEmpate
                                    ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {hayEmpate ? 'Desempatar (Penaltis)' : 'Penaltis'}
                              </button>
                            );
                          })()}
                          <span className="text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Activo
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 2: LLAVES / ELIMINATORIAS */}
            {tab === 'llaves' && (
              octavos.length === 0 && cuartos.length === 0 && semifinales.length === 0 && !finalPartida ? (
                <div className="h-full bg-white rounded-2xl p-5 border border-slate-300 shadow-xs flex flex-col items-center justify-center text-center">
                  <Award className="w-12 h-12 text-slate-300 mb-3" />
                  <p className="font-black text-base text-[#28353E]">Aún no se han sorteado las llaves eliminatorias</p>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    Usa el botón &quot;Sortear Llaves (1 vs 1)&quot; para emparejar al azar a los clasificados.
                  </p>
                </div>
              ) : (
                <LlavesBracket
                  octavos={octavos}
                  cuartos={cuartos}
                  semis={semifinales}
                  finalP={finalPartida}
                  campeonNombre={torneo.campeon_nombre}
                  metaDefault={torneo.meta_carambolas}
                  onClickPartida={() => setTab('partidas')}
                />
              )
            )}

            {/* TAB 3: PARTIDAS EN VIVO */}
            {tab === 'partidas' && (
              partidas.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-300 p-10 text-center">
                  <Swords className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="font-black text-sm text-[#28353E]">No hay partidas creadas todavía</p>
                  <p className="text-xs text-slate-500 mt-1">Genera las partidas desde &quot;Fase de Grupos&quot; o crea una partida nueva.</p>
                </div>
              ) : (() => {
                const fasesOrden: Array<{ id: TorneoPartida['fase']; label: string }> = [
                  { id: 'grupos', label: 'Fase de Grupos' },
                  { id: 'octavos', label: 'Octavos de Final' },
                  { id: 'cuartos', label: 'Cuartos de Final' },
                  { id: 'semifinal', label: 'Semifinales' },
                  { id: 'final', label: 'Gran Final' },
                ];
                const fasesConPartidas = fasesOrden
                  .map((f) => ({
                    ...f,
                    lista: partidas.filter((p) => p.fase === f.id),
                  }))
                  .filter((f) => f.lista.length > 0);
                const secciones =
                  filtroFasePartidas === 'todas'
                    ? fasesConPartidas
                    : fasesConPartidas.filter((f) => f.id === filtroFasePartidas);

                return (
                <div className="space-y-4 pb-2">
                  {/* Filtros por fase en orden */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setFiltroFasePartidas('todas')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                        filtroFasePartidas === 'todas'
                          ? 'bg-[#28353E] text-white border-[#28353E]'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Todas ({partidas.length})
                    </button>
                    {fasesConPartidas.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFiltroFasePartidas(f.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                          filtroFasePartidas === f.id
                            ? 'bg-[#28353E] text-white border-[#28353E]'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {f.label} ({f.lista.length})
                      </button>
                    ))}
                  </div>

                  {secciones.map((sec) => (
                    <div key={sec.id} className="space-y-2.5">
                      <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white border border-slate-300">
                        <span className="text-xs font-black uppercase tracking-wider text-[#28353E]">
                          {sec.label}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          {sec.lista.filter((x) => x.estado === 'finalizada').length} / {sec.lista.length} finalizadas
                        </span>
                      </div>
                      <div
                        className="grid grid-cols-3 gap-3"
                        style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
                      >
                        {sec.lista.map((p) => {
                    const es2Sets = p.num_sets === 2;
                    const setAct = p.set_actual === 2 ? 2 : 1;
                    const limEnt = p.limite_entradas ?? torneo?.limite_entradas ?? null;
                    const meta1Act = es2Sets
                      ? setAct === 1
                        ? (p.set1_meta1 ?? p.meta1 ?? p.meta_carambolas)
                        : (p.set2_meta1 ?? p.meta1 ?? p.meta_carambolas)
                      : (p.meta1 ?? p.meta_carambolas);
                    const meta2Act = es2Sets
                      ? setAct === 1
                        ? (p.set1_meta2 ?? p.meta2 ?? p.meta_carambolas)
                        : (p.set2_meta2 ?? p.meta2 ?? p.meta_carambolas)
                      : (p.meta2 ?? p.meta_carambolas);
                    const pts1Act = es2Sets
                      ? setAct === 1
                        ? (p.set1_puntos1 ?? 0)
                        : (p.set2_puntos1 ?? 0)
                      : p.puntos1;
                    const pts2Act = es2Sets
                      ? setAct === 1
                        ? (p.set1_puntos2 ?? 0)
                        : (p.set2_puntos2 ?? 0)
                      : p.puntos2;

                    return (
                    <div
                      key={p.id}
                      className={`rounded-2xl p-4 border shadow-xs flex flex-col justify-between ${
                        p.estado === 'finalizada' ? 'bg-slate-50 border-slate-200 opacity-85' : 'bg-white border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200 gap-2">
                        <span className="font-black text-sm text-[#28353E]">
                          {p.mesa_numero ? `Mesa ${p.mesa_numero}` : 'Sin mesa'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {p.estado !== 'finalizada' && (
                            <button
                              type="button"
                              onClick={() => abrirConfigPartida(p)}
                              title="Ajustar marcador, metas, entradas o 2 sets"
                              className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[#28353E] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              {p.fase === 'final' ? 'Sets / Ajustar' : 'Ajustar'}
                            </button>
                          )}
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                            p.estado === 'en_juego'
                              ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                              : p.estado === 'finalizada'
                                ? 'text-slate-600 bg-slate-100 border-slate-200'
                                : 'text-amber-700 bg-amber-50 border-amber-200'
                          }`}>
                            {p.estado === 'en_juego' && <CircleDot className="w-3 h-3 animate-pulse" />}
                            {p.ronda_label}
                          </span>
                        </div>
                      </div>

                      {es2Sets && (
                        <div className="mt-2.5 flex items-center justify-between gap-2 bg-[#EDF2F7] rounded-xl p-1.5 text-[10px] font-bold">
                          <div className="flex items-center gap-1">
                            {[1, 2].map((s) => (
                              <button
                                key={s}
                                type="button"
                                disabled={p.estado === 'finalizada'}
                                onClick={() => ejecutar(() => accionPartidaTorneo(p.id, 'cambiar_set', undefined, s))}
                                className={`px-2 py-1 rounded-lg cursor-pointer transition-all ${
                                  setAct === s
                                    ? 'bg-[#28353E] text-white'
                                    : 'bg-white text-slate-600 border border-slate-200'
                                }`}
                              >
                                Set {s} ({s === 1 ? `${p.set1_puntos1 ?? 0}-${p.set1_puntos2 ?? 0}` : `${p.set2_puntos1 ?? 0}-${p.set2_puntos2 ?? 0}`})
                              </button>
                            ))}
                          </div>
                          <span className="text-slate-500 px-1">
                            Total: {p.puntos1}-{p.puntos2}
                          </span>
                        </div>
                      )}

                      <div className="my-3 space-y-2.5">
                        {[
                          {
                            nombre: p.jugador1_nombre,
                            pts: pts1Act,
                            meta: meta1Act,
                            ent: p.entradas1 ?? 0,
                            sum: 'punto1' as const,
                            res: 'restar1' as const,
                            entSum: 'entrada1' as const,
                            entRes: 'restar_entrada1' as const,
                            gano: p.ganador_nombre === p.jugador1_nombre,
                          },
                          {
                            nombre: p.jugador2_nombre,
                            pts: pts2Act,
                            meta: meta2Act,
                            ent: p.entradas2 ?? 0,
                            sum: 'punto2' as const,
                            res: 'restar2' as const,
                            entSum: 'entrada2' as const,
                            entRes: 'restar_entrada2' as const,
                            gano: p.ganador_nombre === p.jugador2_nombre,
                          },
                        ].map((jug, i) => (
                          <div key={i} className={`p-2.5 rounded-xl border space-y-1.5 ${
                            jug.gano ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                          }`}>
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-bold text-sm text-[#28353E] truncate block">{jug.nombre}</span>
                                <span className="text-[10px] font-mono text-slate-400">
                                  Meta{es2Sets ? ` Set ${setAct}` : ''}: {jug.meta}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {p.estado !== 'finalizada' && (
                                  <button
                                    type="button"
                                    disabled={jug.pts <= 0}
                                    onClick={() => ejecutar(() => accionPartidaTorneo(p.id, jug.res))}
                                    className="w-7 h-7 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center text-slate-600 cursor-pointer"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <span className="font-mono font-black text-xl text-[#184A35] w-8 text-center">{jug.pts}</span>
                                {p.estado !== 'finalizada' && (
                                  <button
                                    type="button"
                                    disabled={jug.pts >= jug.meta}
                                    onClick={() => ejecutar(() => accionPartidaTorneo(p.id, jug.sum))}
                                    className="w-7 h-7 rounded-lg bg-[#184A35] hover:bg-[#123828] disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pt-1 border-t border-slate-200/70">
                              <span>
                                Entradas: <strong className="text-[#28353E]">{jug.ent}</strong>
                                {limEnt && limEnt > 0 ? ` / ${limEnt}` : ' · Sin límite'}
                              </span>
                              {p.estado !== 'finalizada' && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={jug.ent <= 0}
                                    onClick={() => ejecutar(() => accionPartidaTorneo(p.id, jug.entRes))}
                                    className="px-1.5 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    disabled={Boolean(limEnt && limEnt > 0 && jug.ent >= limEnt)}
                                    onClick={() => ejecutar(() => accionPartidaTorneo(p.id, jug.entSum))}
                                    className="px-1.5 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                  >
                                    +1
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 font-semibold gap-2">
                        <span>
                          {es2Sets
                            ? `2 Sets · S1(${p.set1_meta1 ?? p.meta_carambolas}) S2(${p.set2_meta1 ?? p.meta_carambolas})`
                            : p.meta1 && p.meta2 && p.meta1 !== p.meta2
                              ? `A ${p.meta1} / ${p.meta2}`
                              : `Meta: ${p.meta_carambolas}`}
                        </span>
                        {p.estado === 'pendiente' && (
                          <button
                            type="button"
                            onClick={() => ejecutar(() => accionPartidaTorneo(p.id, 'iniciar'))}
                            className="px-3 py-1 rounded-lg bg-[#28353E] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" /> Iniciar
                          </button>
                        )}
                        {p.estado === 'en_juego' && (
                          <button
                            type="button"
                            onClick={() => ejecutar(() => accionPartidaTorneo(p.id, 'finalizar'))}
                            className="px-3 py-1 rounded-lg bg-[#184A35] text-white font-bold text-[11px] cursor-pointer"
                          >
                            Finalizar
                          </button>
                        )}
                        {p.estado === 'finalizada' && (
                          <span className="text-[11px] font-black text-emerald-700">Ganó: {p.ganador_nombre}</span>
                        )}
                      </div>
                    </div>
                    );
                  })}
                      </div>
                    </div>
                  ))}
                </div>
                );
              })()
            )}
          </div>
        </>
      )}

      {/* Modal Nuevo Torneo */}
      {modalNuevoTorneo && (
        <div onClick={() => setModalNuevoTorneo(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white rounded-3xl p-5 border border-slate-300 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h4 className="font-black text-sm text-[#28353E]">Crear Nuevo Torneo</h4>
              <button type="button" onClick={() => setModalNuevoTorneo(false)} className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Nombre del torneo</label>
                <input type="text" value={formTorneo.nombre} onChange={(e) => setFormTorneo({ ...formTorneo, nombre: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-bold text-[#28353E]" />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Meta carambolas</label>
                <input type="number" value={formTorneo.meta_carambolas} onChange={(e) => setFormTorneo({ ...formTorneo, meta_carambolas: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-bold text-[#28353E]" />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Entradas del torneo</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFormTorneo({ ...formTorneo, sin_limite_entradas: true })}
                    className={`flex-1 py-2 rounded-xl border font-bold text-xs cursor-pointer ${
                      formTorneo.sin_limite_entradas ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-slate-50 text-slate-600 border-slate-300'
                    }`}
                  >
                    Sin límite
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormTorneo({ ...formTorneo, sin_limite_entradas: false })}
                    className={`flex-1 py-2 rounded-xl border font-bold text-xs cursor-pointer ${
                      !formTorneo.sin_limite_entradas ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-slate-50 text-slate-600 border-slate-300'
                    }`}
                  >
                    Con límite
                  </button>
                  {!formTorneo.sin_limite_entradas && (
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={formTorneo.limite_entradas}
                      onChange={(e) => setFormTorneo({ ...formTorneo, limite_entradas: Number(e.target.value) })}
                      className="w-20 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold text-center text-[#28353E]"
                    />
                  )}
                </div>
              </div>
              <div className="grid !grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Grupos iniciales</label>
                  <input type="number" min={1} max={8} value={formTorneo.num_grupos_iniciales} onChange={(e) => setFormTorneo({ ...formTorneo, num_grupos_iniciales: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-bold text-[#28353E]" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Jug. x grupo</label>
                  <input type="number" min={2} max={6} value={formTorneo.jugadores_por_grupo} onChange={(e) => setFormTorneo({ ...formTorneo, jugadores_por_grupo: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-bold text-[#28353E]" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Clasifican</label>
                  <input type="number" min={1} max={4} value={formTorneo.clasifican_por_grupo} onChange={(e) => setFormTorneo({ ...formTorneo, clasifican_por_grupo: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-bold text-[#28353E]" />
                </div>
              </div>
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setModalNuevoTorneo(false)} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer">Cancelar</button>
              <button type="button" onClick={handleCrearTorneo} className="flex-1 py-2.5 rounded-xl bg-[#184A35] text-white font-black text-xs cursor-pointer">Crear Torneo</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Grupo */}
      {grupoModalAbierto && (() => {
        const nombresNorm = formGrupo.jugadores.map((j) => j.nombre.trim().toLowerCase()).filter(Boolean);
        const hayDuplicado = new Set(nombresNorm).size !== nombresNorm.length;
        const usadosEnOtrosGrupos = new Set(
          grupos
            .filter((g) => g.id !== grupoEditando?.id)
            .flatMap((g) => g.jugadores.map((j) => j.nombre.trim().toLowerCase()))
            .filter(Boolean),
        );
        const hayEnOtroGrupo = nombresNorm.some((n) => usadosEnOtrosGrupos.has(n));
        const invalidoGrupo = hayDuplicado || hayEnOtroGrupo;

        const renderMenuClientes = (query: string, idxActual: number, onSelect: (nombre: string) => void) => {
          const usados = new Set([
            ...usadosEnOtrosGrupos,
            ...formGrupo.jugadores
              .filter((_, i) => i !== idxActual)
              .map((j) => j.nombre.trim().toLowerCase())
              .filter(Boolean),
          ]);
          const q = query.trim().toLowerCase();
          const filtrados = clientesBD
            .filter((c) => !usados.has(c.nombre.trim().toLowerCase()))
            .filter((c) =>
              c.nombre.toLowerCase().includes(q) ||
              (c.codigo || '').toLowerCase().includes(q) ||
              (c.apodo || '').toLowerCase().includes(q) ||
              (c.referencia || '').toLowerCase().includes(q),
            )
            .slice(0, 8);
          if (filtrados.length === 0) return null;
          return (
            <div className="absolute left-0 right-0 top-9 z-40 max-h-44 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-2xl p-1.5 space-y-1">
              {filtrados.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelect(c.nombre);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-slate-100 text-left text-xs font-bold text-[#28353E] flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {c.codigo && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600 font-['JetBrains_Mono',monospace] text-[10px] font-bold shrink-0">
                        #{c.codigo}
                      </span>
                    )}
                    <span className="truncate">{c.nombre}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold shrink-0 ml-2">
                    {c.apodo ? `"${c.apodo}"` : 'Registrado'}
                  </span>
                </button>
              ))}
            </div>
          );
        };

        return (
          <div onClick={() => { setGrupoModalAbierto(false); setGrupoEditando(null); setJugadorMenuIdx(null); }} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white rounded-3xl p-5 border border-slate-300 shadow-2xl flex flex-col gap-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h4 className="font-black text-sm text-[#28353E]">{grupoEditando ? 'Editar Grupo' : 'Crear Grupo'}</h4>
                <button type="button" onClick={() => { setGrupoModalAbierto(false); setGrupoEditando(null); setJugadorMenuIdx(null); }} className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="grid !grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Nombre</label>
                    <input type="text" value={formGrupo.nombre} onChange={(e) => setFormGrupo((f) => ({ ...f, nombre: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-bold text-[#28353E]" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Mesa (Tres Bandas)</label>
                    <select
                      value={formGrupo.mesa_numero || '1'}
                      onChange={(e) => setFormGrupo((f) => ({ ...f, mesa_numero: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-bold text-[#28353E] cursor-pointer"
                    >
                      <option value="1">Mesa 1</option>
                      <option value="2">Mesa 2</option>
                      <option value="3">Mesa 3</option>
                    </select>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase">Jugadores (BD) y Puntos / Meta</label>
                    <button
                      type="button"
                      onClick={() => setFormGrupo((f) => ({
                        ...f,
                        jugadores: [...f.jugadores, { nombre: '', meta_carambolas: torneo?.meta_carambolas || 30 }],
                      }))}
                      className="text-[10px] font-black text-[#184A35] cursor-pointer"
                    >
                      + Añadir
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {formGrupo.jugadores.map((jug, jIdx) => (
                      <div key={jIdx} className={`flex items-center gap-1.5 relative ${jugadorMenuIdx === jIdx ? 'z-30' : ''}`}>
                        <div className="flex-1 min-w-0 relative">
                          <input
                            type="text"
                            value={jug.nombre}
                            onFocus={() => setJugadorMenuIdx(jIdx)}
                            onBlur={() => setJugadorMenuIdx((prev) => (prev === jIdx ? null : prev))}
                            onChange={(e) => {
                              const copia = [...formGrupo.jugadores];
                              copia[jIdx] = { ...copia[jIdx], nombre: e.target.value };
                              setFormGrupo((f) => ({ ...f, jugadores: copia }));
                              setJugadorMenuIdx(jIdx);
                            }}
                            placeholder={`Buscar jugador ${jIdx + 1} en BD...`}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-[#28353E]"
                          />
                          {jugadorMenuIdx === jIdx && renderMenuClientes(jug.nombre, jIdx, (nombreElegido) => {
                            const copia = [...formGrupo.jugadores];
                            copia[jIdx] = { ...copia[jIdx], nombre: nombreElegido };
                            setFormGrupo((f) => ({ ...f, jugadores: copia }));
                            setJugadorMenuIdx(null);
                          })}
                        </div>
                        <input
                          type="number"
                          min={1}
                          title="Puntos / Meta del jugador"
                          value={jug.meta_carambolas}
                          onChange={(e) => {
                            const copia = [...formGrupo.jugadores];
                            copia[jIdx] = { ...copia[jIdx], meta_carambolas: Number(e.target.value) };
                            setFormGrupo((f) => ({ ...f, jugadores: copia }));
                          }}
                          className="w-16 px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-mono font-black text-center text-[#184A35]"
                        />
                        {formGrupo.jugadores.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setFormGrupo((f) => ({
                              ...f,
                              jugadores: f.jugadores.filter((_, i) => i !== jIdx),
                            }))}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {(hayDuplicado || hayEnOtroGrupo) && (
                <p className="text-[11px] font-bold text-rose-600">
                  {hayDuplicado
                    ? 'No se puede repetir el mismo jugador en el grupo.'
                    : 'Uno de los jugadores ya pertenece a otro grupo de este torneo.'}
                </p>
              )}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => { setGrupoModalAbierto(false); setGrupoEditando(null); setJugadorMenuIdx(null); }} className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer">Cancelar</button>
                <button
                  type="button"
                  disabled={invalidoGrupo}
                  onClick={handleGuardarEdicionGrupo}
                  className="flex-1 py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Nueva Partida */}
      {modalNuevaPartida && (() => {
        const renderMenuPartida = (query: string, excluirNombre: string, onSelect: (nombre: string) => void) => {
          const q = query.trim().toLowerCase();
          const excl = excluirNombre.trim().toLowerCase();
          const filtrados = clientesBD
            .filter((c) => !excl || c.nombre.trim().toLowerCase() !== excl)
            .filter((c) =>
              c.nombre.toLowerCase().includes(q) ||
              (c.codigo || '').toLowerCase().includes(q) ||
              (c.apodo || '').toLowerCase().includes(q),
            )
            .slice(0, 8);
          if (filtrados.length === 0) return null;
          return (
            <div className="absolute left-0 right-0 top-9 z-40 max-h-44 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-2xl p-1.5 space-y-1">
              {filtrados.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelect(c.nombre);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-slate-100 text-left text-xs font-bold text-[#28353E] flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {c.codigo && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600 font-['JetBrains_Mono',monospace] text-[10px] font-bold shrink-0">
                        #{c.codigo}
                      </span>
                    )}
                    <span className="truncate">{c.nombre}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-semibold shrink-0 ml-2">
                    {c.apodo ? `"${c.apodo}"` : 'Registrado'}
                  </span>
                </button>
              ))}
            </div>
          );
        };

        return (
          <div onClick={() => { setModalNuevaPartida(false); setPartidaMenuCampo(null); }} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-white rounded-3xl p-5 border border-slate-300 shadow-2xl space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h4 className="font-black text-sm text-[#28353E]">Nueva Partida en Vivo</h4>
                <button type="button" onClick={() => { setModalNuevaPartida(false); setPartidaMenuCampo(null); }} className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="grid !grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Ronda / Etiqueta</label>
                    <input type="text" value={formPartida.ronda_label} onChange={(e) => setFormPartida({ ...formPartida, ronda_label: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-bold text-[#28353E]" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Mesa (Tres Bandas)</label>
                    <select
                      value={formPartida.mesa_numero || '1'}
                      onChange={(e) => setFormPartida({ ...formPartida, mesa_numero: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-bold text-[#28353E] cursor-pointer"
                    >
                      <option value="1">Mesa 1</option>
                      <option value="2">Mesa 2</option>
                      <option value="3">Mesa 3</option>
                    </select>
                  </div>
                </div>
                <div className="relative">
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Jugador 1</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={formPartida.jugador1_nombre}
                      onFocus={() => setPartidaMenuCampo(1)}
                      onBlur={() => setPartidaMenuCampo((p) => (p === 1 ? null : p))}
                      onChange={(e) => { setFormPartida({ ...formPartida, jugador1_nombre: e.target.value }); setPartidaMenuCampo(1); }}
                      placeholder="Buscar jugador en BD..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-[#28353E]"
                    />
                    {partidaMenuCampo === 1 && renderMenuPartida(formPartida.jugador1_nombre, formPartida.jugador2_nombre, (n) => {
                      setFormPartida((f) => ({ ...f, jugador1_nombre: n }));
                      setPartidaMenuCampo(null);
                    })}
                  </div>
                </div>
                <div className="relative">
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Jugador 2</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={formPartida.jugador2_nombre}
                      onFocus={() => setPartidaMenuCampo(2)}
                      onBlur={() => setPartidaMenuCampo((p) => (p === 2 ? null : p))}
                      onChange={(e) => { setFormPartida({ ...formPartida, jugador2_nombre: e.target.value }); setPartidaMenuCampo(2); }}
                      placeholder="Buscar jugador en BD..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-[#28353E]"
                    />
                    {partidaMenuCampo === 2 && renderMenuPartida(formPartida.jugador2_nombre, formPartida.jugador1_nombre, (n) => {
                      setFormPartida((f) => ({ ...f, jugador2_nombre: n }));
                      setPartidaMenuCampo(null);
                    })}
                  </div>
                </div>
              </div>
              <div className="flex gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setModalNuevaPartida(false)} className="flex-1 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer">Cancelar</button>
                <button type="button" onClick={handleCrearPartidaManual} className="flex-1 py-2 rounded-xl bg-[#184A35] text-white font-black text-xs cursor-pointer">Iniciar</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Penaltis (Desempate en 1 Tacada) */}
      {grupoPenaltis && (
        <div onClick={() => setGrupoPenaltis(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-white rounded-3xl p-5 border border-slate-300 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div>
                <h4 className="font-black text-sm text-[#28353E]">Penaltis · {grupoPenaltis.nombre}</h4>
                <p className="text-[11px] font-semibold text-slate-500">Bolas hechas en 1 sola tacada (pasa quien haga más)</p>
              </div>
              <button type="button" onClick={() => setGrupoPenaltis(null)} className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {grupoPenaltis.jugadores.map((j) => {
                const val = formPenaltis[j.id] ?? 0;
                return (
                  <div key={j.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-[#28353E] truncate block">{j.nombre}</span>
                      <span className="text-[10px] font-mono text-slate-400">{j.puntos} pts · Prom: {j.prom}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setFormPenaltis((prev) => ({ ...prev, [j.id]: Math.max(0, (prev[j.id] ?? 0) - 1) }))}
                        className="w-7 h-7 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={val}
                        onChange={(e) => setFormPenaltis((prev) => ({ ...prev, [j.id]: Math.max(0, Number(e.target.value) || 0) }))}
                        className="w-12 py-1 rounded-lg bg-white border border-slate-300 font-mono font-black text-center text-[#184A35]"
                      />
                      <button
                        type="button"
                        onClick={() => setFormPenaltis((prev) => ({ ...prev, [j.id]: (prev[j.id] ?? 0) + 1 }))}
                        className="w-7 h-7 rounded-lg bg-[#184A35] hover:bg-[#123828] text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setGrupoPenaltis(null)} className="flex-1 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer">Cancelar</button>
              <button type="button" onClick={handleGuardarPenaltis} className="flex-1 py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs cursor-pointer">Guardar Penaltis</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Límite de Entradas del Torneo */}
      {modalEntradasTorneo && torneo && (
        <div onClick={() => setModalEntradasTorneo(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-white rounded-3xl p-5 border border-slate-300 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h4 className="font-black text-sm text-[#28353E]">Límite de Entradas del Torneo</h4>
              <button type="button" onClick={() => setModalEntradasTorneo(false)} className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormEntradasTorneo({ ...formEntradasTorneo, sin_limite: true })}
                  className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                    formEntradasTorneo.sin_limite ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-slate-50 text-slate-600 border-slate-300'
                  }`}
                >
                  Sin límite
                </button>
                <button
                  type="button"
                  onClick={() => setFormEntradasTorneo({ ...formEntradasTorneo, sin_limite: false })}
                  className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                    !formEntradasTorneo.sin_limite ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-slate-50 text-slate-600 border-slate-300'
                  }`}
                >
                  Con límite
                </button>
              </div>
              {!formEntradasTorneo.sin_limite && (
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Máximo de entradas</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={formEntradasTorneo.limite}
                    onChange={(e) => setFormEntradasTorneo({ ...formEntradasTorneo, limite: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold text-[#28353E]"
                  />
                </div>
              )}
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setModalEntradasTorneo(false)} className="flex-1 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer">Cancelar</button>
              <button
                type="button"
                onClick={async () => {
                  await ejecutar(() =>
                    configurarLimiteEntradasTorneo(
                      torneo.id,
                      formEntradasTorneo.sin_limite ? null : Math.max(1, formEntradasTorneo.limite),
                    ),
                  );
                  setModalEntradasTorneo(false);
                }}
                className="flex-1 py-2 rounded-xl bg-[#184A35] text-white font-black text-xs cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ajustar Partida / Sets de Final */}
      {partidaEditando && (
        <div onClick={() => setPartidaEditando(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-white rounded-3xl p-5 border border-slate-300 shadow-2xl space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div>
                <h4 className="font-black text-sm text-[#28353E]">Ajustar Marcador y Sets</h4>
                <p className="text-[11px] font-semibold text-slate-500">
                  {partidaEditando.ronda_label} · {partidaEditando.jugador1_nombre} vs {partidaEditando.jugador2_nombre}
                </p>
              </div>
              <button type="button" onClick={() => setPartidaEditando(null)} className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Modo 1 Set vs 2 Sets */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Formato de la partida</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFormConfigPartida({ ...formConfigPartida, num_sets: 1 })}
                    className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                      formConfigPartida.num_sets === 1 ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-slate-50 text-slate-600 border-slate-300'
                    }`}
                  >
                    1 Set (Normal)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormConfigPartida({ ...formConfigPartida, num_sets: 2 })}
                    className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                      formConfigPartida.num_sets === 2 ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-slate-50 text-slate-600 border-slate-300'
                    }`}
                  >
                    2 Sets (Puntos distintos)
                  </button>
                </div>
              </div>

              {formConfigPartida.num_sets === 1 ? (
                <div className="grid !grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div>
                    <p className="font-black text-[#28353E] truncate mb-1.5">{partidaEditando.jugador1_nombre}</p>
                    <label className="text-[10px] font-bold text-slate-500 block">Puntos actuales</label>
                    <input
                      type="number"
                      min={0}
                      value={formConfigPartida.puntos1}
                      onChange={(e) => setFormConfigPartida({ ...formConfigPartida, puntos1: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-mono font-bold mb-2"
                    />
                    <label className="text-[10px] font-bold text-slate-500 block">Meta carambolas</label>
                    <input
                      type="number"
                      min={1}
                      value={formConfigPartida.meta1}
                      onChange={(e) => setFormConfigPartida({ ...formConfigPartida, meta1: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <p className="font-black text-[#28353E] truncate mb-1.5">{partidaEditando.jugador2_nombre}</p>
                    <label className="text-[10px] font-bold text-slate-500 block">Puntos actuales</label>
                    <input
                      type="number"
                      min={0}
                      value={formConfigPartida.puntos2}
                      onChange={(e) => setFormConfigPartida({ ...formConfigPartida, puntos2: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-mono font-bold mb-2"
                    />
                    <label className="text-[10px] font-bold text-slate-500 block">Meta carambolas</label>
                    <input
                      type="number"
                      min={1}
                      value={formConfigPartida.meta2}
                      onChange={(e) => setFormConfigPartida({ ...formConfigPartida, meta2: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-mono font-bold"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-xs text-[#28353E]">Set 1</span>
                      <button
                        type="button"
                        onClick={() => setFormConfigPartida({ ...formConfigPartida, set_actual: 1 })}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                          formConfigPartida.set_actual === 1 ? 'bg-[#184A35] text-white' : 'bg-white border border-slate-300 text-slate-600'
                        }`}
                      >
                        {formConfigPartida.set_actual === 1 ? 'Set Activo' : 'Activar Set 1'}
                      </button>
                    </div>
                    <div className="grid !grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 truncate block">{partidaEditando.jugador1_nombre} (Pts / Meta)</span>
                        <div className="flex gap-1.5 mt-0.5">
                          <input type="number" min={0} value={formConfigPartida.set1_puntos1}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set1_puntos1: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                          <input type="number" min={1} value={formConfigPartida.set1_meta1}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set1_meta1: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 truncate block">{partidaEditando.jugador2_nombre} (Pts / Meta)</span>
                        <div className="flex gap-1.5 mt-0.5">
                          <input type="number" min={0} value={formConfigPartida.set1_puntos2}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set1_puntos2: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                          <input type="number" min={1} value={formConfigPartida.set1_meta2}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set1_meta2: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-xs text-[#28353E]">Set 2</span>
                      <button
                        type="button"
                        onClick={() => setFormConfigPartida({ ...formConfigPartida, set_actual: 2 })}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                          formConfigPartida.set_actual === 2 ? 'bg-[#184A35] text-white' : 'bg-white border border-slate-300 text-slate-600'
                        }`}
                      >
                        {formConfigPartida.set_actual === 2 ? 'Set Activo' : 'Activar Set 2'}
                      </button>
                    </div>
                    <div className="grid !grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 truncate block">{partidaEditando.jugador1_nombre} (Pts / Meta)</span>
                        <div className="flex gap-1.5 mt-0.5">
                          <input type="number" min={0} value={formConfigPartida.set2_puntos1}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set2_puntos1: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                          <input type="number" min={1} value={formConfigPartida.set2_meta1}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set2_meta1: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 truncate block">{partidaEditando.jugador2_nombre} (Pts / Meta)</span>
                        <div className="flex gap-1.5 mt-0.5">
                          <input type="number" min={0} value={formConfigPartida.set2_puntos2}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set2_puntos2: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                          <input type="number" min={1} value={formConfigPartida.set2_meta2}
                            onChange={(e) => setFormConfigPartida({ ...formConfigPartida, set2_meta2: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Entradas de la partida */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-xs text-[#28353E]">Límite de entradas</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormConfigPartida({ ...formConfigPartida, sin_limite_entradas: true })}
                      className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer ${
                        formConfigPartida.sin_limite_entradas ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      Sin límite
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormConfigPartida({ ...formConfigPartida, sin_limite_entradas: false })}
                      className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer ${
                        !formConfigPartida.sin_limite_entradas ? 'bg-[#28353E] text-white border-[#28353E]' : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      Con límite
                    </button>
                    {!formConfigPartida.sin_limite_entradas && (
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={formConfigPartida.limite_entradas}
                        onChange={(e) => setFormConfigPartida({ ...formConfigPartida, limite_entradas: Math.max(1, Number(e.target.value) || 1) })}
                        className="w-16 px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold text-center"
                      />
                    )}
                  </div>
                </div>
                <div className="grid !grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block">Entradas {partidaEditando.jugador1_nombre}</label>
                    <input type="number" min={0} value={formConfigPartida.entradas1}
                      onChange={(e) => setFormConfigPartida({ ...formConfigPartida, entradas1: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold mt-0.5" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block">Entradas {partidaEditando.jugador2_nombre}</label>
                    <input type="number" min={0} value={formConfigPartida.entradas2}
                      onChange={(e) => setFormConfigPartida({ ...formConfigPartida, entradas2: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold mt-0.5" />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setPartidaEditando(null)} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer">Cancelar</button>
              <button
                type="button"
                onClick={async () => {
                  await ejecutar(() =>
                    configurarPartidaTorneo(partidaEditando.id, {
                      puntos1: formConfigPartida.puntos1,
                      puntos2: formConfigPartida.puntos2,
                      entradas1: formConfigPartida.entradas1,
                      entradas2: formConfigPartida.entradas2,
                      meta1: formConfigPartida.meta1,
                      meta2: formConfigPartida.meta2,
                      sin_limite_entradas: formConfigPartida.sin_limite_entradas,
                      limite_entradas: formConfigPartida.sin_limite_entradas ? null : formConfigPartida.limite_entradas,
                      num_sets: formConfigPartida.num_sets,
                      set_actual: formConfigPartida.set_actual,
                      set1_meta1: formConfigPartida.set1_meta1,
                      set1_meta2: formConfigPartida.set1_meta2,
                      set1_puntos1: formConfigPartida.set1_puntos1,
                      set1_puntos2: formConfigPartida.set1_puntos2,
                      set2_meta1: formConfigPartida.set2_meta1,
                      set2_meta2: formConfigPartida.set2_meta2,
                      set2_puntos1: formConfigPartida.set2_puntos1,
                      set2_puntos2: formConfigPartida.set2_puntos2,
                    }),
                  );
                  setPartidaEditando(null);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#184A35] text-white font-black text-xs cursor-pointer"
              >
                Guardar Ajustes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
