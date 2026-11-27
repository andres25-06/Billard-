'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Trophy, Tv, CircleDot, Users, Award, Check, X } from 'lucide-react';
import { fetchSmartTV, cambiarCarruselTV } from '@/lib/api';
import CamaraRetrasada from '@/components/jugadores/CamaraRetrasada';
import LlavesBracket from './LlavesBracket';

interface TVData {
  club: { nombre: string; eslogan?: string };
  torneo: {
    id: string;
    nombre: string;
    modalidad: string;
    meta_carambolas: number;
    limite_entradas?: number | null;
    clasifican_por_grupo: number;
    bolsa_premio: number;
    estado: string;
    campeon_nombre: string | null;
    vista_tv?: 'grupos' | 'llaves';
    carrusel_tv_activo?: boolean;
    carrusel_tv_inicio?: string | null;
    sorteo_tv_inicio?: string | null;
  } | null;
  grupos: Array<{
    id: string;
    nombre: string;
    mesa_numero: number | null;
    jugadores: Array<{ id: string; nombre: string; pj: number; puntos: number; prom: string; penaltis?: number | null; clasificado: boolean }>;
  }>;
  partidas: Array<{
    id: string;
    fase: string;
    grupo_id?: string | null;
    ronda_label: string;
    mesa_numero: number | null;
    jugador1_nombre: string;
    jugador2_nombre: string;
    puntos1: number;
    puntos2: number;
    meta1?: number;
    meta2?: number;
    meta_carambolas: number;
    estado: string;
    ganador_nombre: string | null;
  }>;
  mesas: Array<{
    id: string;
    numero: number;
    nombre: string;
    tipo: string;
    estado: string;
    sesion?: {
      marcador_jugadores?: Array<{ id: string; nombre: string; puntos_carambolas: number }>;
    } | null;
  }>;
}

export default function VistaSmartTV() {
  const [data, setData] = useState<TVData | null>(null);
  const [hora, setHora] = useState('');
  const [anunciosCola, setAnunciosCola] = useState<Array<{
    id: string;
    tipo: 'clasificados' | 'penaltis';
    grupo: string;
    jugadores: string[];
    detalle: string;
  }>>([]);
  const [ganadorPartidaCola, setGanadorPartidaCola] = useState<Array<{
    id: string;
    fase: string;
    ronda_label: string;
    mesa_numero: number | null;
    ganador_nombre: string;
    perdedor_nombre: string;
    puntosGanador: number;
    puntosPerdedor: number;
    meta: number;
  }>>([]);
  const [grupoCompletoCola, setGrupoCompletoCola] = useState<Array<{
    id: string;
    grupoNombre: string;
    jugadores: TVData['grupos'][number]['jugadores'];
    partidas: TVData['partidas'];
  }>>([]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const estadoGruposRef = useRef<Record<string, string>>({});
  const inicializadoRef = useRef(false);
  const partidasFinalizadasRef = useRef<Set<string>>(new Set());
  const partidasInitRef = useRef(false);

  const cargar = useCallback(async () => {
    try {
      const res = await fetchSmartTV();
      setData(res);
    } catch (e) {
      console.warn('Smart TV sin conexión:', e);
    }
  }, []);

  useEffect(() => {
    cargar();
    const i = setInterval(cargar, 3000);
    const r = setInterval(() => {
      setHora(new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }));
    }, 1000);
    return () => {
      clearInterval(i);
      clearInterval(r);
    };
  }, [cargar]);

  const torneo = data?.torneo || null;
  const enVivo = (data?.partidas || []).filter((p) => p.estado === 'en_juego');
  const octavos = (data?.partidas || []).filter((p) => p.fase === 'octavos');
  const cuartos = (data?.partidas || []).filter((p) => p.fase === 'cuartos');
  const semis = (data?.partidas || []).filter((p) => p.fase === 'semifinal');
  const finalP = (data?.partidas || []).find((p) => p.fase === 'final');
  const hayLlaves = octavos.length > 0 || cuartos.length > 0 || semis.length > 0 || !!finalP;
  const vistaTV: 'grupos' | 'llaves' = torneo?.vista_tv === 'llaves' && hayLlaves ? 'llaves' : 'grupos';

  // Auto-scroll lento en Fase de Grupos
  useEffect(() => {
    if (!torneo || vistaTV === 'llaves') return;
    const el = scrollRef.current;
    if (!el) return;

    let pausaHasta = Date.now() + 1500;
    const timer = setInterval(() => {
      const node = scrollRef.current;
      if (!node) return;
      const maxScroll = node.scrollHeight - node.clientHeight;
      if (maxScroll <= 4) return;
      if (Date.now() < pausaHasta) return;

      if (node.scrollTop >= maxScroll - 2) {
        pausaHasta = Date.now() + 2500;
        setTimeout(() => {
          scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        }, 1800);
      } else {
        node.scrollTop += 1;
      }
    }, 45);

    return () => clearInterval(timer);
  }, [torneo, vistaTV, data?.grupos?.length]);

  // Detectar cuando pasan clasificados de un grupo o pasan a penaltis
  useEffect(() => {
    if (!data?.grupos) return;
    const nuevosAnuncios: Array<{
      id: string;
      tipo: 'clasificados' | 'penaltis';
      grupo: string;
      jugadores: string[];
      detalle: string;
    }> = [];

    for (const g of data.grupos) {
      const nombresGrupo = new Set(g.jugadores.map((j) => j.nombre.trim().toLowerCase()));
      const partidasGrupo = (data.partidas || []).filter(
        (p) =>
          p.fase === 'grupos' &&
          (p.grupo_id === g.id ||
            (nombresGrupo.has(p.jugador1_nombre.trim().toLowerCase()) &&
              nombresGrupo.has(p.jugador2_nombre.trim().toLowerCase()))),
      );
      const todasFinalizadas = partidasGrupo.length > 0 && partidasGrupo.every((p) => p.estado === 'finalizada');
      const conPuntos = g.jugadores.filter((j) => j.puntos > 0);
      const hayEmpateSinPenaltis =
        todasFinalizadas &&
        conPuntos.length > 1 &&
        new Set(conPuntos.map((j) => j.puntos)).size < conPuntos.length &&
        g.jugadores.every((j) => j.penaltis == null);
      const clasificados = g.jugadores.filter((j) => j.clasificado);
      const penKey = g.jugadores.map((j) => `${j.id}:${j.penaltis ?? 'n'}`).join(',');
      const firma = `${todasFinalizadas}|${hayEmpateSinPenaltis}|${clasificados.map((c) => c.nombre).join(',')}|${penKey}`;

      const prev = estadoGruposRef.current[g.id];
      estadoGruposRef.current[g.id] = firma;

      if (!inicializadoRef.current || prev === firma) continue;

      if (hayEmpateSinPenaltis) {
        nuevosAnuncios.push({
          id: `${g.id}-pen-${Date.now()}`,
          tipo: 'penaltis',
          grupo: g.nombre,
          jugadores: conPuntos.map((j) => j.nombre),
          detalle: 'Empate en puntos · Se define en 1 sola tacada (Penaltis)',
        });
      } else if (todasFinalizadas && clasificados.length > 0) {
        const huboPenaltis = g.jugadores.some((j) => j.penaltis != null);
        nuevosAnuncios.push({
          id: `${g.id}-clas-${Date.now()}`,
          tipo: 'clasificados',
          grupo: g.nombre,
          jugadores: clasificados.map((j) => j.nombre),
          detalle: huboPenaltis
            ? 'Clasificados tras desempate por penaltis'
            : 'Clasifican a la siguiente ronda',
        });
        setGrupoCompletoCola((prevCola) => [
          ...prevCola,
          {
            id: `${g.id}-res-${Date.now()}`,
            grupoNombre: g.nombre,
            jugadores: g.jugadores,
            partidas: partidasGrupo,
          },
        ]);
      }
    }

    inicializadoRef.current = true;
    if (nuevosAnuncios.length > 0) {
      setAnunciosCola((prev) => [...prev, ...nuevosAnuncios]);
    }
  }, [data]);

  // Detectar cuando finaliza cualquier partida para mostrar ganador a pantalla completa
  useEffect(() => {
    const lista = data?.partidas || [];
    if (!data) return;

    if (!partidasInitRef.current) {
      for (const p of lista) {
        if (p.estado === 'finalizada') {
          partidasFinalizadasRef.current.add(p.id);
        }
      }
      partidasInitRef.current = true;
      return;
    }

    const recienFinalizadas: typeof ganadorPartidaCola = [];
    for (const p of lista) {
      if (p.estado === 'finalizada' && !partidasFinalizadasRef.current.has(p.id)) {
        partidasFinalizadasRef.current.add(p.id);
        const ganador =
          p.ganador_nombre || (p.puntos1 >= p.puntos2 ? p.jugador1_nombre : p.jugador2_nombre);
        const gano1 = ganador === p.jugador1_nombre;
        recienFinalizadas.push({
          id: `${p.id}-${Date.now()}`,
          fase: p.fase,
          ronda_label: p.ronda_label,
          mesa_numero: p.mesa_numero,
          ganador_nombre: ganador,
          perdedor_nombre: gano1 ? p.jugador2_nombre : p.jugador1_nombre,
          puntosGanador: gano1 ? p.puntos1 : p.puntos2,
          puntosPerdedor: gano1 ? p.puntos2 : p.puntos1,
          meta: p.meta_carambolas,
        });
      }
    }
    if (recienFinalizadas.length > 0) {
      setGanadorPartidaCola((prev) => [...prev, ...recienFinalizadas]);
    }
  }, [data]);

  // Rotar y ocultar cada anuncio después de 8 segundos
  useEffect(() => {
    if (anunciosCola.length === 0) return;
    const t = setTimeout(() => {
      setAnunciosCola((prev) => prev.slice(1));
    }, 8000);
    return () => clearTimeout(t);
  }, [anunciosCola]);

  // Rotar ganador en pantalla completa después de 7 segundos
  useEffect(() => {
    if (ganadorPartidaCola.length === 0) return;
    const t = setTimeout(() => {
      setGanadorPartidaCola((prev) => prev.slice(1));
    }, 7000);
    return () => clearTimeout(t);
  }, [ganadorPartidaCola]);

  // Rotar resumen de grupo finalizado después de 10 segundos
  useEffect(() => {
    if (grupoCompletoCola.length === 0) return;
    const t = setTimeout(() => {
      setGrupoCompletoCola((prev) => prev.slice(1));
    }, 10000);
    return () => clearTimeout(t);
  }, [grupoCompletoCola]);

  const anuncioActual = anunciosCola[0] || null;
  const ganadorActual = ganadorPartidaCola[0] || null;
  const grupoCompletoActual = !ganadorActual ? grupoCompletoCola[0] || null : null;

  // Carrusel de Mesas en TV (1 minuto por mesa, con transición desvanecida)
  const mesasCarrusel = useMemo(() => {
    const tb = (data?.mesas || []).filter((m) => m.tipo === 'tres_bandas');
    const items = tb.map((m) => {
      const pEnJuego = (data?.partidas || []).find((p) => p.estado === 'en_juego' && p.mesa_numero === m.numero) || null;
      const pPendiente = !pEnJuego
        ? (data?.partidas || []).find((p) => p.estado === 'pendiente' && p.mesa_numero === m.numero) || null
        : null;
      return { mesa: m, partida: pEnJuego || pPendiente, enJuego: Boolean(pEnJuego) };
    });
    const activas = items.filter((x) => x.enJuego || (x.mesa.sesion?.marcador_jugadores?.length || 0) > 0);
    return activas.length > 0 ? activas : items;
  }, [data?.mesas, data?.partidas]);

  const carruselActivo = Boolean(torneo?.carrusel_tv_activo && mesasCarrusel.length > 0);
  const [carruselMontado, setCarruselMontado] = useState(false);
  const [carruselVisible, setCarruselVisible] = useState(false);
  const [indiceCarrusel, setIndiceCarrusel] = useState(0);
  const [segundosMesa, setSegundosMesa] = useState(60);
  const [slideVisible, setSlideVisible] = useState(true);
  const cerrandoAutoRef = useRef(false);

  // Transición de entrada y salida desvanecida
  useEffect(() => {
    if (carruselActivo) {
      cerrandoAutoRef.current = false;
      setIndiceCarrusel(0);
      setSegundosMesa(60);
      setSlideVisible(true);
      setCarruselMontado(true);
      const t = setTimeout(() => setCarruselVisible(true), 30);
      return () => clearTimeout(t);
    }
    setCarruselVisible(false);
    const t = setTimeout(() => setCarruselMontado(false), 700);
    return () => clearTimeout(t);
  }, [carruselActivo]);

  // Temporizador fluido de 1 minuto (60s) por mesa y auto-apagado al terminar todas
  useEffect(() => {
    if (!carruselActivo || !torneo) return;
    const total = mesasCarrusel.length;
    if (total === 0) return;

    const timer = setInterval(() => {
      setSegundosMesa((prev) => {
        if (prev > 0.25) return Math.max(0, prev - 0.25);
        setIndiceCarrusel((idx) => {
          const siguiente = idx + 1;
          if (siguiente >= total) {
            if (!cerrandoAutoRef.current) {
              cerrandoAutoRef.current = true;
              cambiarCarruselTV(torneo.id, false).catch(() => {});
            }
            return idx;
          }
          setSlideVisible(false);
          setTimeout(() => setSlideVisible(true), 350);
          return siguiente;
        });
        return 60;
      });
    }, 250);

    return () => clearInterval(timer);
  }, [carruselActivo, torneo, mesasCarrusel.length]);

  const slideActual = mesasCarrusel[Math.min(indiceCarrusel, Math.max(0, mesasCarrusel.length - 1))] || null;

  // Animación de Sorteo en Vivo en TV cuando se sortean las llaves
  const [sorteoVisible, setSorteoVisible] = useState(false);
  const [sorteoMontado, setSorteoMontado] = useState(false);
  const [sorteoPaso, setSorteoPaso] = useState(0);
  const ultimoSorteoRef = useRef<string | null>(null);
  const sorteoInicializadoRef = useRef(false);

  const partidasSorteo = useMemo(() => {
    if (octavos.length > 0) return octavos;
    if (cuartos.length > 0) return cuartos;
    if (semis.length > 0) return semis;
    return finalP ? [finalP] : [];
  }, [octavos, cuartos, semis, finalP]);

  useEffect(() => {
    const marca = torneo?.sorteo_tv_inicio || null;
    if (!marca || !torneo?.id || partidasSorteo.length === 0) return;

    const claveStorage = `tv_sorteo_visto_${torneo.id}`;
    const yaVisto = typeof window !== 'undefined' ? window.sessionStorage.getItem(claveStorage) : null;
    if (ultimoSorteoRef.current === marca || yaVisto === marca) return;

    const edadMs = Date.now() - new Date(marca).getTime();
    if (!sorteoInicializadoRef.current && edadMs > 60000) {
      sorteoInicializadoRef.current = true;
      ultimoSorteoRef.current = marca;
      return;
    }

    sorteoInicializadoRef.current = true;
    ultimoSorteoRef.current = marca;
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(claveStorage, marca);
    }

    setSorteoPaso(0);
    setSorteoMontado(true);
    const tFade = setTimeout(() => setSorteoVisible(true), 30);

    const totalPasos = partidasSorteo.length * 2;
    const iv = setInterval(() => {
      setSorteoPaso((p) => (p < totalPasos ? p + 1 : p));
    }, 1100);

    const duracionTotalMs = totalPasos * 1100 + 5000;
    const tFin = setTimeout(() => {
      setSorteoVisible(false);
      setTimeout(() => setSorteoMontado(false), 700);
    }, duracionTotalMs);

    return () => {
      clearTimeout(tFade);
      clearInterval(iv);
      clearTimeout(tFin);
    };
  }, [torneo?.id, torneo?.sorteo_tv_inicio, partidasSorteo.length]);

  return (
    <div className="w-screen h-screen bg-[#EDF2F7] text-[#28353E] font-['Urbanist',sans-serif] flex flex-col p-4 gap-3 overflow-hidden select-none">
      {/* Header */}
      <header className="bg-white border border-slate-300 rounded-2xl shadow-xs px-5 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3.5">
          <img src="/logo-tocano.jpg" alt="El Encuentro Tocano" className="w-12 h-12 rounded-xl object-cover border border-slate-200" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight text-[#28353E]">
                {torneo ? torneo.nombre : data?.club?.nombre || 'El Encuentro Tocano'}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase flex items-center gap-1">
                <Tv className="w-3 h-3" /> En Vivo
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              {data?.club?.nombre || 'El Encuentro Tocano'} ·{' '}
              {torneo
                ? `${torneo.modalidad} · A ${torneo.meta_carambolas} carambolas · ${
                    torneo.limite_entradas && torneo.limite_entradas > 0
                      ? `Límite ${torneo.limite_entradas} entradas`
                      : 'Sin límite de entradas'
                  }`
                : 'Marcador en vivo'}
            </p>
          </div>
        </div>

        <div className="bg-[#EDF2F7] border border-slate-300 rounded-xl px-4 py-2 text-right">
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Hora local</div>
          <div className="font-mono text-xl font-black text-[#28353E] leading-none mt-0.5">{hora || '--:--'}</div>
        </div>
      </header>

      {/* Campeón Banner */}
      {torneo?.campeon_nombre && (
        <div className="bg-[#28353E] text-white rounded-2xl px-6 py-3 flex items-center justify-center gap-3 shadow-xs shrink-0">
          <Trophy className="w-6 h-6 text-amber-300" />
          <span className="text-lg font-black tracking-wide">
            CAMPEÓN: <span className="text-amber-300">{torneo.campeon_nombre.toUpperCase()}</span>
          </span>
        </div>
      )}

      {/* Anuncio en vivo en TV: Clasificados o Penaltis */}
      {anuncioActual && (
        <div
          className={`rounded-2xl px-6 py-4 flex items-center justify-between gap-4 shadow-lg shrink-0 border ${
            anuncioActual.tipo === 'penaltis'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-[#184A35] border-[#123828] text-white'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                anuncioActual.tipo === 'penaltis' ? 'bg-amber-200 text-amber-900' : 'bg-white/15 text-amber-300'
              }`}
            >
              <Trophy className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-widest opacity-80">
                  {anuncioActual.tipo === 'penaltis' ? '¡Desempate por Penaltis!' : '¡Clasificados Confirmados!'}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-black/15">
                  {anuncioActual.grupo}
                </span>
              </div>
              <p className="text-lg font-black truncate mt-0.5">
                {anuncioActual.jugadores.join('  ·  ')}
              </p>
              <p className="text-xs font-semibold opacity-80">{anuncioActual.detalle}</p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full bg-black/15 shrink-0">
            En vivo
          </span>
        </div>
      )}

      {/* Contenido Principal: Fase de Grupos / Llaves a pantalla completa */}
      <section className="flex-1 min-h-0 flex flex-col gap-2.5 relative">
        {sorteoMontado && partidasSorteo.length > 0 && (
          <div
            className={`absolute inset-0 z-40 bg-[#EDF2F7] rounded-2xl flex flex-col gap-3 transition-all duration-700 ease-in-out ${
              sorteoVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.985] pointer-events-none'
            }`}
          >
            <div className="bg-[#28353E] text-white rounded-2xl px-6 py-3 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <Trophy className="w-5 h-5 text-amber-300" />
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300 block">
                    Sorteo Oficial en Vivo · 1 vs 1
                  </span>
                  <h3 className="text-base font-black leading-tight">
                    {octavos.length > 0
                      ? 'Octavos de Final (Líderes vs Clasificados)'
                      : cuartos.length > 0
                        ? 'Cuartos de Final'
                        : semis.length > 0
                          ? 'Semifinales'
                          : 'Gran Final'}
                  </h3>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-[11px] font-black uppercase">
                {sorteoPaso >= partidasSorteo.length * 2 ? 'Sorteo Completado' : 'Sorteando cruces…'}
              </span>
            </div>

            <div className={`flex-1 min-h-0 grid ${partidasSorteo.length > 4 ? '!grid-cols-2' : '!grid-cols-1'} gap-2.5 overflow-y-auto`}>
              {partidasSorteo.map((p, idx) => {
                const n = partidasSorteo.length;
                const muestraLider = sorteoPaso >= idx + 1;
                const muestraRival = sorteoPaso >= n + idx + 1;
                const sorteandoEste = sorteoPaso === n + idx;

                return (
                  <div
                    key={p.id}
                    className={`bg-white border rounded-2xl px-4 py-3 flex items-center justify-between gap-3 transition-all duration-500 ${
                      muestraRival ? 'border-emerald-300 shadow-xs' : sorteandoEste ? 'border-amber-300 shadow-md' : 'border-slate-200 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-lg bg-[#28353E] text-white text-[11px] font-black">
                        {p.ronda_label}
                      </span>
                      {p.mesa_numero && (
                        <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                          Mesa {p.mesa_numero}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 flex items-center justify-center gap-3 min-w-0">
                      <div className={`flex-1 px-3 py-2 rounded-xl border text-center transition-all duration-500 ${
                        muestraLider ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'
                      }`}>
                        <span className="text-[9px] font-black uppercase text-emerald-700 block">Líder de grupo</span>
                        <span className="font-black text-sm text-[#28353E] truncate block">
                          {muestraLider ? p.jugador1_nombre : '•••'}
                        </span>
                      </div>

                      <span className="font-black text-xs text-slate-400 uppercase shrink-0">VS</span>

                      <div className={`flex-1 px-3 py-2 rounded-xl border text-center transition-all duration-500 ${
                        muestraRival ? 'bg-[#EDF2F7] border-slate-300' : sorteandoEste ? 'bg-amber-50 border-amber-300 animate-pulse' : 'bg-slate-50 border-slate-200'
                      }`}>
                        <span className="text-[9px] font-black uppercase text-slate-500 block">Rival sorteado</span>
                        <span className="font-black text-sm text-[#28353E] truncate block">
                          {muestraRival ? p.jugador2_nombre : sorteandoEste ? 'Sorteando…' : '•••'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {carruselMontado && slideActual && (
          <div
            className={`absolute inset-0 z-30 bg-[#EDF2F7] rounded-2xl flex flex-col gap-2.5 transition-all duration-700 ease-in-out ${
              carruselVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.985] pointer-events-none'
            }`}
          >
            {/* Barra superior compacta: Mesa, Jugadores, Marcador y Progreso fluido */}
            <div
              className={`bg-white border border-slate-300 rounded-2xl px-4 py-2 shadow-xs flex flex-col gap-1.5 shrink-0 transition-opacity duration-500 ${
                slideVisible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-sm font-black text-[#28353E]">{slideActual.mesa.nombre}</span>
                  {slideActual.partida && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase">
                      {slideActual.partida.ronda_label}
                    </span>
                  )}
                </div>

                {/* Jugadores y puntos en la parte superior */}
                {slideActual.partida ? (
                  <div className="flex-1 flex items-center justify-center gap-3 min-w-0">
                    <div className="flex items-center gap-2.5 bg-[#EDF2F7] border border-slate-200 rounded-xl px-3.5 py-1.5 min-w-0">
                      <span className="font-black text-sm text-[#28353E] truncate">{slideActual.partida.jugador1_nombre}</span>
                      <span className="font-mono font-black text-xl text-[#184A35] shrink-0">
                        {slideActual.partida.puntos1}
                        <span className="text-[11px] text-slate-400 font-bold"> / {slideActual.partida.meta1 ?? slideActual.partida.meta_carambolas}</span>
                      </span>
                    </div>
                    <span className="text-xs font-black text-slate-400 uppercase shrink-0">vs</span>
                    <div className="flex items-center gap-2.5 bg-[#EDF2F7] border border-slate-200 rounded-xl px-3.5 py-1.5 min-w-0">
                      <span className="font-black text-sm text-[#28353E] truncate">{slideActual.partida.jugador2_nombre}</span>
                      <span className="font-mono font-black text-xl text-[#28353E] shrink-0">
                        {slideActual.partida.puntos2}
                        <span className="text-[11px] text-slate-400 font-bold"> / {slideActual.partida.meta2 ?? slideActual.partida.meta_carambolas}</span>
                      </span>
                    </div>
                  </div>
                ) : (slideActual.mesa.sesion?.marcador_jugadores?.length || 0) > 0 ? (
                  <div className="flex-1 flex items-center justify-center gap-2.5 min-w-0 flex-wrap">
                    {(slideActual.mesa.sesion?.marcador_jugadores || []).map((j) => (
                      <div key={j.id} className="flex items-center gap-2 bg-[#EDF2F7] border border-slate-200 rounded-xl px-3 py-1">
                        <span className="font-bold text-xs text-[#28353E] truncate">{j.nombre}</span>
                        <span className="font-mono font-black text-base text-[#184A35]">{j.puntos_carambolas}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs font-bold text-slate-400">Sin partida iniciada en esta mesa</span>
                )}

                <div className="flex items-center gap-2 text-xs font-bold text-slate-500 shrink-0">
                  <span>Mesa {Math.min(indiceCarrusel + 1, mesasCarrusel.length)} de {mesasCarrusel.length}</span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#28353E] text-white font-mono text-[11px] font-black">
                    {Math.ceil(segundosMesa)}s
                  </span>
                </div>
              </div>

              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#184A35] transition-[width] duration-200 ease-linear"
                  style={{ width: `${(segundosMesa / 60) * 100}%` }}
                />
              </div>
            </div>

            {/* Cámara en vivo a pantalla amplia */}
            <div
              className={`flex-1 min-h-0 flex flex-col transition-opacity duration-500 ${
                slideVisible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <CamaraRetrasada modoTV />
            </div>
          </div>
        )}
        <div className="bg-white border border-slate-300 rounded-2xl px-4 py-2.5 flex items-center justify-between shrink-0">
          <h2 className="text-xs font-black uppercase tracking-wider text-[#28353E] flex items-center gap-2">
            {vistaTV === 'llaves' ? (
              <><Award className="w-4 h-4 text-[#184A35]" /> Llaves / Eliminatorias</>
            ) : (
              <><Users className="w-4 h-4 text-[#184A35]" /> Fase de Grupos</>
            )}
          </h2>
          <div className="flex items-center gap-3">
            {enVivo.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-black flex items-center gap-1.5">
                <CircleDot className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                {enVivo.length} {enVivo.length === 1 ? 'partida en vivo' : 'partidas en vivo'}
              </span>
            )}
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
          {!torneo ? (
            <div className="h-full bg-white border border-slate-300 rounded-2xl flex flex-col items-center justify-center text-center p-8">
              <Trophy className="w-12 h-12 text-slate-300 mb-3" />
              <p className="text-lg font-black text-[#28353E]">Sin torneo activo en este momento</p>
              <p className="text-xs font-semibold text-slate-500 mt-1">Inicia un campeonato desde el panel de Torneos en Caja.</p>
            </div>
          ) : vistaTV === 'llaves' ? (
            <LlavesBracket
              octavos={octavos}
              cuartos={cuartos}
              semis={semis}
              finalP={finalP}
              campeonNombre={torneo.campeon_nombre}
              metaDefault={torneo.meta_carambolas}
            />
          ) : (
            <div className="grid !grid-cols-3 gap-3">
              {(data?.grupos || []).map((g) => {
                const nombresGrupo = new Set(g.jugadores.map((j) => j.nombre.trim().toLowerCase()));
                const partidasGrupo = (data?.partidas || []).filter(
                  (p) =>
                    p.fase === 'grupos' &&
                    (p.grupo_id === g.id ||
                      (nombresGrupo.has(p.jugador1_nombre.trim().toLowerCase()) &&
                        nombresGrupo.has(p.jugador2_nombre.trim().toLowerCase()))),
                );
                const partidaGrupoEnVivo = (data?.partidas || []).find(
                  (p) =>
                    p.estado === 'en_juego' &&
                    (p.grupo_id === g.id ||
                      (nombresGrupo.has(p.jugador1_nombre.trim().toLowerCase()) &&
                        nombresGrupo.has(p.jugador2_nombre.trim().toLowerCase()))),
                );
                const partidaGrupoPendiente = !partidaGrupoEnVivo
                  ? (data?.partidas || []).find(
                      (p) =>
                        p.estado === 'pendiente' &&
                        (p.grupo_id === g.id ||
                          (nombresGrupo.has(p.jugador1_nombre.trim().toLowerCase()) &&
                            nombresGrupo.has(p.jugador2_nombre.trim().toLowerCase()))),
                    )
                  : null;
                const mesaActiva = partidaGrupoEnVivo?.mesa_numero || partidaGrupoPendiente?.mesa_numero || g.mesa_numero;
                const todasFinalizadasGrupo =
                  partidasGrupo.length > 0 && partidasGrupo.every((p) => p.estado === 'finalizada');
                const conPts = g.jugadores.filter((j) => j.puntos > 0);
                const vaAPenaltis =
                  todasFinalizadasGrupo &&
                  conPts.length > 1 &&
                  new Set(conPts.map((j) => j.puntos)).size < conPts.length &&
                  g.jugadores.every((j) => j.penaltis == null);
                const grupoCerrado = todasFinalizadasGrupo && !vaAPenaltis;

                return (
                  <div key={g.id} className="bg-white border border-slate-300 rounded-2xl shadow-xs overflow-hidden flex flex-col">
                    <div className="px-4 py-2.5 bg-[#28353E] text-white flex items-center justify-between">
                      <span className="font-black text-xs">{g.nombre}</span>
                      <div className="flex items-center gap-2">
                        {vaAPenaltis && (
                          <span className="text-[10px] font-black uppercase text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-md">
                            A Penaltis
                          </span>
                        )}
                        {partidaGrupoEnVivo && (
                          <span className="text-[10px] font-black uppercase text-emerald-300 flex items-center gap-1">
                            <CircleDot className="w-3 h-3 animate-pulse" /> Jugando ahora
                          </span>
                        )}
                        {mesaActiva && (
                          <span className="text-[10px] font-bold text-emerald-300 bg-white/10 px-2 py-0.5 rounded-md">
                            Mesa {mesaActiva}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bloque: Quién está jugando y en qué mesa */}
                    {partidaGrupoEnVivo ? (
                      <div className="mx-3 mt-3 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-black uppercase text-emerald-800">
                          <span className="flex items-center gap-1">
                            <CircleDot className="w-3 h-3 text-emerald-600 animate-pulse" />
                            En juego · {partidaGrupoEnVivo.mesa_numero ? `Mesa ${partidaGrupoEnVivo.mesa_numero}` : g.mesa_numero ? `Mesa ${g.mesa_numero}` : 'Sin mesa'}
                          </span>
                          <span>{partidaGrupoEnVivo.ronda_label}</span>
                        </div>
                        <div className="grid !grid-cols-2 gap-2">
                          <div className="bg-white rounded-lg px-2.5 py-1.5 border border-emerald-200 flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#28353E] truncate">{partidaGrupoEnVivo.jugador1_nombre}</span>
                            <span className="font-mono font-black text-sm text-[#184A35] shrink-0">
                              {partidaGrupoEnVivo.puntos1}
                              <span className="text-[10px] text-slate-400">/{partidaGrupoEnVivo.meta1 ?? partidaGrupoEnVivo.meta_carambolas}</span>
                            </span>
                          </div>
                          <div className="bg-white rounded-lg px-2.5 py-1.5 border border-emerald-200 flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#28353E] truncate">{partidaGrupoEnVivo.jugador2_nombre}</span>
                            <span className="font-mono font-black text-sm text-[#28353E] shrink-0">
                              {partidaGrupoEnVivo.puntos2}
                              <span className="text-[10px] text-slate-400">/{partidaGrupoEnVivo.meta2 ?? partidaGrupoEnVivo.meta_carambolas}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : partidaGrupoPendiente ? (
                      <div className="mx-3 mt-3 px-3 py-2 rounded-xl bg-[#EDF2F7] border border-slate-200 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-600 truncate">
                          Próximo: <span className="text-[#28353E]">{partidaGrupoPendiente.jugador1_nombre}</span> vs <span className="text-[#28353E]">{partidaGrupoPendiente.jugador2_nombre}</span>
                        </span>
                        <span className="font-mono font-bold text-slate-500 shrink-0 ml-2">
                          {mesaActiva ? `Mesa ${mesaActiva}` : 'Por asignar'}
                        </span>
                      </div>
                    ) : (
                      <div className="mx-3 mt-3 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                        <span>Sin partida en curso</span>
                        <span>{g.mesa_numero ? `Mesa ${g.mesa_numero}` : 'Sin mesa'}</span>
                      </div>
                    )}

                    <div className="p-3 space-y-1.5">
                      {g.jugadores.map((j, idx) => {
                        const jugandoAhora =
                          partidaGrupoEnVivo &&
                          (j.nombre.trim().toLowerCase() === partidaGrupoEnVivo.jugador1_nombre.trim().toLowerCase() ||
                            j.nombre.trim().toLowerCase() === partidaGrupoEnVivo.jugador2_nombre.trim().toLowerCase());
                        const eliminado = grupoCerrado && !j.clasificado;
                        return (
                          <div key={j.id} className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                            jugandoAhora
                              ? 'bg-emerald-50 border-emerald-300 text-slate-900'
                              : j.clasificado
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : eliminado
                                  ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className={`font-mono font-black text-[11px] ${eliminado ? 'text-rose-600' : 'text-[#184A35]'}`}>{idx + 1}.</span>
                                <span className="font-bold truncate">{j.nombre}</span>
                                {jugandoAhora && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase shrink-0">
                                    En mesa
                                  </span>
                                )}
                                {grupoCerrado && j.clasificado && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase shrink-0">
                                    Pasa
                                  </span>
                                )}
                                {eliminado && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-black uppercase shrink-0">
                                    Eliminado
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                                PJ: {j.pj} · Prom: {j.prom}
                                {j.penaltis != null && (
                                  <span className="ml-1.5 text-amber-700 font-bold">· Penaltis: {j.penaltis}</span>
                                )}
                              </span>
                            </div>
                            <span className="font-mono font-black text-xs px-2 py-0.5 rounded-md bg-white border border-slate-200 shrink-0">
                              {j.puntos} pts
                            </span>
                          </div>
                        );
                      })}

                      {grupoCerrado && partidasGrupo.length > 0 && (
                        <div className="pt-2 mt-2 border-t border-slate-200 space-y-1">
                          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Marcadores del grupo
                          </p>
                          {partidasGrupo.map((pg) => {
                            const ganador =
                              pg.ganador_nombre ||
                              (pg.puntos1 >= pg.puntos2 ? pg.jugador1_nombre : pg.jugador2_nombre);
                            const gano1 = ganador === pg.jugador1_nombre;
                            const nomGanador = gano1 ? pg.jugador1_nombre : pg.jugador2_nombre;
                            const nomPerdedor = gano1 ? pg.jugador2_nombre : pg.jugador1_nombre;
                            const ptsG = gano1 ? pg.puntos1 : pg.puntos2;
                            const ptsP = gano1 ? pg.puntos2 : pg.puntos1;
                            return (
                              <div
                                key={pg.id}
                                className="flex items-center justify-between gap-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                              >
                                <span className="truncate font-bold text-emerald-800 min-w-0">
                                  {nomGanador}
                                </span>
                                <span className="font-mono font-black text-[#28353E] shrink-0">
                                  {ptsG} - {ptsP}
                                </span>
                                <span className="truncate text-rose-700/80 min-w-0 text-right">
                                  {nomPerdedor}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Pantalla completa: Ganador de Partida */}
      {ganadorActual && (
        <div className="fixed inset-0 z-50 bg-[#EDF2F7]/95 backdrop-blur-sm flex items-center justify-center p-8 text-[#28353E]">
          <div className="w-full max-w-4xl bg-white border border-slate-300 rounded-3xl p-8 shadow-xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                  <Trophy className="w-7 h-7 text-[#184A35]" />
                </div>
                <div>
                  <span className="text-xs font-black uppercase tracking-widest text-[#184A35] block">
                    Partida Finalizada
                  </span>
                  <h2 className="text-2xl font-black text-[#28353E]">
                    {ganadorActual.ronda_label}
                    {ganadorActual.mesa_numero ? ` · Mesa ${ganadorActual.mesa_numero}` : ''}
                  </h2>
                </div>
              </div>
              <span className="px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#184A35] text-xs font-black uppercase tracking-wider">
                Avanza a siguiente fase
              </span>
            </div>

            <div className="grid !grid-cols-2 gap-5">
              <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-black uppercase">
                    <Check className="w-4 h-4" /> Ganador · Pasa
                  </span>
                  <span className="text-xs font-bold text-emerald-800">
                    Meta {ganadorActual.meta}
                  </span>
                </div>
                <p className="text-3xl font-black text-emerald-950 mt-5 truncate">
                  {ganadorActual.ganador_nombre}
                </p>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-6xl font-black text-[#184A35] tabular-nums">
                    {ganadorActual.puntosGanador}
                  </span>
                  <span className="text-sm font-bold text-emerald-800/80">carambolas</span>
                </div>
              </div>

              <div className="bg-rose-50/80 border border-rose-300 rounded-2xl p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-black uppercase">
                    <X className="w-4 h-4" /> Eliminado
                  </span>
                </div>
                <p className="text-3xl font-black text-rose-950/90 mt-5 truncate">
                  {ganadorActual.perdedor_nombre}
                </p>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-6xl font-black text-rose-600 tabular-nums">
                    {ganadorActual.puntosPerdedor}
                  </span>
                  <span className="text-sm font-bold text-rose-700/70">carambolas</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pantalla completa: Resumen de Grupo Finalizado */}
      {grupoCompletoActual && (
        <div className="fixed inset-0 z-50 bg-[#EDF2F7]/95 backdrop-blur-sm flex items-center justify-center p-8 text-[#28353E]">
          <div className="w-full max-w-5xl bg-white border border-slate-300 rounded-3xl p-8 shadow-xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                  <Users className="w-7 h-7 text-[#184A35]" />
                </div>
                <div>
                  <span className="text-xs font-black uppercase tracking-widest text-[#184A35] block">
                    Fase de Grupos Completada
                  </span>
                  <h2 className="text-2xl font-black text-[#28353E]">{grupoCompletoActual.grupoNombre}</h2>
                </div>
              </div>
              <span className="px-4 py-1.5 rounded-full bg-[#EDF2F7] border border-slate-300 text-[#28353E] text-xs font-black uppercase">
                Clasificados y Resultados
              </span>
            </div>

            <div className="grid !grid-cols-2 gap-6">
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                  Posiciones Finales del Grupo
                </h3>
                {grupoCompletoActual.jugadores.map((j, idx) => (
                  <div
                    key={j.id}
                    className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                      j.clasificado
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                        : 'bg-rose-50/80 border-rose-300 text-rose-950'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-black text-base ${j.clasificado ? 'text-[#184A35]' : 'text-rose-600'}`}>
                          {idx + 1}.
                        </span>
                        <span className="text-lg font-black truncate">{j.nombre}</span>
                        {j.clasificado ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase shrink-0">
                            <Check className="w-3 h-3" /> Pasa
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black uppercase shrink-0">
                            <X className="w-3 h-3" /> Eliminado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-mono mt-1">
                        PJ: {j.pj} · Prom: {j.prom}
                        {j.penaltis != null ? ` · Penaltis: ${j.penaltis}` : ''}
                      </p>
                    </div>
                    <span className="font-mono font-black text-xl px-3 py-1 rounded-xl bg-white border border-slate-200 text-[#28353E] shrink-0">
                      {j.puntos} pts
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                  Resultados de Cada Juego
                </h3>
                {grupoCompletoActual.partidas.map((pg) => {
                  const ganador =
                    pg.ganador_nombre ||
                    (pg.puntos1 >= pg.puntos2 ? pg.jugador1_nombre : pg.jugador2_nombre);
                  const gano1 = ganador === pg.jugador1_nombre;
                  const nomGanador = gano1 ? pg.jugador1_nombre : pg.jugador2_nombre;
                  const nomPerdedor = gano1 ? pg.jugador2_nombre : pg.jugador1_nombre;
                  const ptsG = gano1 ? pg.puntos1 : pg.puntos2;
                  const ptsP = gano1 ? pg.puntos2 : pg.puntos1;
                  return (
                    <div
                      key={pg.id}
                      className="rounded-2xl p-4 bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                        <span>{pg.ronda_label}</span>
                        {pg.mesa_numero && <span>Mesa {pg.mesa_numero}</span>}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-black uppercase text-emerald-700 block">Ganó</span>
                          <span className="text-base font-black text-[#28353E] truncate block">{nomGanador}</span>
                        </div>
                        <div className="font-mono text-2xl font-black px-3 py-1 rounded-xl bg-white border border-slate-300 shrink-0">
                          <span className="text-[#184A35]">{ptsG}</span>
                          <span className="text-slate-400 mx-1.5">-</span>
                          <span className="text-rose-600">{ptsP}</span>
                        </div>
                        <div className="min-w-0 flex-1 text-right">
                          <span className="text-[10px] font-black uppercase text-rose-600 block">Perdió</span>
                          <span className="text-base font-bold text-slate-600 truncate block">{nomPerdedor}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
