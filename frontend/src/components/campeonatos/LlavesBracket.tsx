'use client';

import React from 'react';
import { Trophy, Check, X } from 'lucide-react';

export interface PartidaLlave {
  id: string;
  fase: 'grupos' | 'octavos' | 'cuartos' | 'semifinal' | 'final' | string;
  ronda_label: string;
  mesa_numero: number | null;
  jugador1_nombre: string;
  jugador2_nombre: string;
  puntos1: number;
  puntos2: number;
  meta_carambolas: number;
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
  estado: 'pendiente' | 'en_juego' | 'finalizada' | string;
  ganador_nombre: string | null;
}

interface Props {
  octavos: PartidaLlave[];
  cuartos: PartidaLlave[];
  semis: PartidaLlave[];
  finalP?: PartidaLlave | null;
  campeonNombre?: string | null;
  metaDefault: number;
  onClickPartida?: (p: PartidaLlave) => void;
}

function TarjetaLlave({
  partida,
  labelFallback,
  metaDefault,
  compact = false,
  onClick,
}: {
  partida?: PartidaLlave | null;
  labelFallback: string;
  metaDefault: number;
  compact?: boolean;
  onClick?: () => void;
}) {
  if (!partida) {
    return (
      <div
        className={`w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/70 flex flex-col justify-center ${
          compact ? 'px-2.5 py-2' : 'px-3 py-3'
        }`}
      >
        <div className="text-[9px] font-black uppercase tracking-wider text-slate-400">
          {labelFallback}
        </div>
        <div className="text-[11px] font-bold text-slate-400 italic mt-0.5">
          Por definir
        </div>
      </div>
    );
  }

  const finalizada = partida.estado === 'finalizada';
  const enCurso = partida.estado === 'en_juego';
  const ganadorRaw = partida.ganador_nombre;
  const ganadorValido =
    ganadorRaw &&
    ganadorRaw !== 'Por definir' &&
    (ganadorRaw === partida.jugador1_nombre || ganadorRaw === partida.jugador2_nombre)
      ? ganadorRaw
      : null;
  const ganador = finalizada
    ? ganadorValido ||
      (partida.puntos1 !== partida.puntos2
        ? partida.puntos1 > partida.puntos2
          ? partida.jugador1_nombre
          : partida.jugador2_nombre
        : partida.jugador1_nombre !== 'Por definir'
          ? partida.jugador1_nombre
          : partida.jugador2_nombre)
    : null;

  const esGanador1 = finalizada && Boolean(ganador) && ganador === partida.jugador1_nombre;
  const esGanador2 = finalizada && Boolean(ganador) && ganador === partida.jugador2_nombre;
  const esPerdedor1 = finalizada && Boolean(ganador) && !esGanador1;
  const esPerdedor2 = finalizada && Boolean(ganador) && !esGanador2;

  return (
    <div
      onClick={onClick}
      className={`w-full rounded-xl border bg-white shadow-xs transition-all ${
        onClick ? 'cursor-pointer hover:border-emerald-400 hover:shadow-md' : ''
      } ${
        enCurso
          ? 'border-emerald-500 ring-2 ring-emerald-500/20'
          : finalizada
          ? 'border-slate-300'
          : 'border-slate-200'
      } ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2'}`}
    >
      <div className="flex items-center justify-between gap-1.5 mb-1">
        <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 truncate leading-none">
          {partida.ronda_label || labelFallback}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {partida.mesa_numero ? (
            <span className="text-[9px] font-black text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded leading-none">
              M{partida.mesa_numero}
            </span>
          ) : null}
          {enCurso ? (
            <span className="text-[9px] font-black uppercase text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded leading-none animate-pulse">
              En juego
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-1">
        <div
          className={`flex items-center justify-between gap-1.5 px-2 ${
            compact ? 'py-1 text-[11px]' : 'py-1 text-xs'
          } rounded-lg border leading-tight ${
            esGanador1
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-black'
              : esPerdedor1
              ? 'bg-rose-50/80 border-rose-300 text-rose-800/80 opacity-85'
              : 'bg-slate-50 border-transparent text-slate-800 font-bold'
          }`}
        >
          <span className="truncate flex items-center gap-1 min-w-0">
            {esGanador1 && <Check className="w-3 h-3 shrink-0 text-emerald-600" />}
            {esPerdedor1 && <X className="w-3 h-3 shrink-0 text-rose-500" />}
            <span className="truncate">{partida.jugador1_nombre || 'Por definir'}</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {esGanador1 && (
              <span className="text-[8px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100 px-1 py-0.5 rounded">
                Pasa
              </span>
            )}
            {esPerdedor1 && (
              <span className="text-[8px] font-black uppercase tracking-wider text-rose-700 bg-rose-100 px-1 py-0.5 rounded">
                Eliminado
              </span>
            )}
            <span className="font-mono font-black tabular-nums text-[11px] min-w-[16px] text-right">
              {partida.puntos1}
            </span>
          </div>
        </div>

        <div
          className={`flex items-center justify-between gap-1.5 px-2 ${
            compact ? 'py-1 text-[11px]' : 'py-1 text-xs'
          } rounded-lg border leading-tight ${
            esGanador2
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-black'
              : esPerdedor2
              ? 'bg-rose-50/80 border-rose-300 text-rose-800/80 opacity-85'
              : 'bg-slate-50 border-transparent text-slate-800 font-bold'
          }`}
        >
          <span className="truncate flex items-center gap-1 min-w-0">
            {esGanador2 && <Check className="w-3 h-3 shrink-0 text-emerald-600" />}
            {esPerdedor2 && <X className="w-3 h-3 shrink-0 text-rose-500" />}
            <span className="truncate">{partida.jugador2_nombre || 'Por definir'}</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {esGanador2 && (
              <span className="text-[8px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100 px-1 py-0.5 rounded">
                Pasa
              </span>
            )}
            {esPerdedor2 && (
              <span className="text-[8px] font-black uppercase tracking-wider text-rose-700 bg-rose-100 px-1 py-0.5 rounded">
                Eliminado
              </span>
            )}
            <span className="font-mono font-black tabular-nums text-[11px] min-w-[16px] text-right">
              {partida.puntos2}
            </span>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="mt-1 flex items-center justify-between text-[9px] text-slate-400 font-semibold gap-1">
          <span className="truncate">
            {partida.num_sets === 2
              ? `2 Sets · S1: ${partida.set1_puntos1 ?? 0}-${partida.set1_puntos2 ?? 0} · S2: ${partida.set2_puntos1 ?? 0}-${partida.set2_puntos2 ?? 0}`
              : `Meta: ${partida.meta_carambolas || metaDefault}`}
          </span>
          {finalizada && ganador ? (
            <span className="text-emerald-700 font-black truncate max-w-[130px]">
              Avanza: {ganador}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}

/**
 * Dibuja líneas ortogonales (cortes cuadrados) 2-a-1 conectando cada par de llaves
 * de la fase izquierda hacia el centro de la llave correspondiente en la fase derecha.
 */
function ConectorPares({
  partidas,
  totalSlots,
}: {
  partidas: PartidaLlave[];
  totalSlots: number;
}) {
  const numPares = Math.max(1, Math.ceil(totalSlots / 2));

  return (
    <div className="w-8 xl:w-11 shrink-0 flex flex-col min-h-0">
      <div className="h-5 mb-3 shrink-0" />
      <div className="flex-1 min-h-0 flex flex-col">
        {Array.from({ length: numPares }).map((_, idx) => {
          const topP = partidas[idx * 2];
          const botP = partidas[idx * 2 + 1];
          const hasBot = idx * 2 + 1 < totalSlots;
          const topDone = topP?.estado === 'finalizada';
          const botDone = botP?.estado === 'finalizada';
          const anyDone = topDone || botDone;

          return (
            <div key={idx} className="flex-1 min-h-0 relative">
              <svg
                viewBox="0 0 40 100"
                preserveAspectRatio="none"
                className="w-full h-full overflow-visible block"
              >
                {hasBot ? (
                  <>
                    {/* Base gris */}
                    {!topDone && (
                      <path
                        d="M 0 25 H 20 V 50"
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth={2}
                        strokeLinejoin="miter"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {!botDone && (
                      <path
                        d="M 0 75 H 20 V 50"
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth={2}
                        strokeLinejoin="miter"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {!anyDone && (
                      <path
                        d="M 20 50 H 40"
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}

                    {/* Ramas completadas en verde encima */}
                    {topDone && (
                      <path
                        d="M 0 25 H 20 V 50"
                        fill="none"
                        stroke="#10b981"
                        strokeWidth={2.25}
                        strokeLinejoin="miter"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {botDone && (
                      <path
                        d="M 0 75 H 20 V 50"
                        fill="none"
                        stroke="#10b981"
                        strokeWidth={2.25}
                        strokeLinejoin="miter"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {anyDone && (
                      <path
                        d="M 20 50 H 40"
                        fill="none"
                        stroke="#10b981"
                        strokeWidth={2.25}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </>
                ) : (
                  <path
                    d="M 0 50 H 40"
                    fill="none"
                    stroke={topDone ? '#10b981' : '#cbd5e1'}
                    strokeWidth={topDone ? 2.25 : 2}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function resolverGanadorPartida(p?: PartidaLlave | null): string {
  if (!p || p.estado !== 'finalizada') return '';
  if (
    p.ganador_nombre &&
    p.ganador_nombre !== 'Por definir' &&
    (p.ganador_nombre === p.jugador1_nombre || p.ganador_nombre === p.jugador2_nombre)
  ) {
    return p.ganador_nombre;
  }
  if (p.puntos1 !== p.puntos2) {
    const g = p.puntos1 > p.puntos2 ? p.jugador1_nombre : p.jugador2_nombre;
    return g && g !== 'Por definir' ? g : '';
  }
  return p.jugador1_nombre && p.jugador1_nombre !== 'Por definir' ? p.jugador1_nombre : '';
}

function construirSiguienteFase(
  existentes: PartidaLlave[],
  prevFase: PartidaLlave[],
  totalSlots: number,
  faseNombre: string,
  prefijoLabel: string,
  metaDefault: number,
): PartidaLlave[] {
  const resultado: PartidaLlave[] = [];
  for (let idx = 0; idx < totalSlots; idx++) {
    const real = existentes[idx];
    const p1 = prevFase[idx * 2];
    const p2 = prevFase[idx * 2 + 1];
    const g1 = resolverGanadorPartida(p1);
    const g2 = resolverGanadorPartida(p2);

    if (real) {
      resultado.push({
        ...real,
        jugador1_nombre:
          real.jugador1_nombre && real.jugador1_nombre !== 'Por definir'
            ? real.jugador1_nombre
            : g1 || 'Por definir',
        jugador2_nombre:
          real.jugador2_nombre && real.jugador2_nombre !== 'Por definir'
            ? real.jugador2_nombre
            : g2 || 'Por definir',
      });
    } else if (g1 || g2) {
      resultado.push({
        id: `virtual-${faseNombre}-${idx}`,
        fase: faseNombre,
        ronda_label: faseNombre === 'final' ? 'Gran Final' : `${prefijoLabel} #${idx + 1}`,
        mesa_numero: null,
        jugador1_nombre: g1 || 'Por definir',
        jugador2_nombre: g2 || 'Por definir',
        puntos1: 0,
        puntos2: 0,
        meta_carambolas: metaDefault,
        estado: 'pendiente',
        ganador_nombre: null,
      });
    }
  }
  return resultado;
}

export default function LlavesBracket({
  octavos,
  cuartos,
  semis,
  finalP,
  campeonNombre,
  metaDefault,
  onClickPartida,
}: Props) {
  const mostrarOctavos = octavos.length > 0;
  const mostrarCuartos = cuartos.length > 0 || octavos.length > 0;

  const numOctavos = mostrarOctavos ? octavos.length : 0;
  const numCuartos = mostrarCuartos
    ? Math.max(cuartos.length, mostrarOctavos ? Math.ceil(numOctavos / 2) : 0)
    : 0;
  const numSemis = Math.max(2, semis.length, numCuartos > 0 ? Math.ceil(numCuartos / 2) : 2);

  const cuartosEfec = mostrarCuartos
    ? construirSiguienteFase(cuartos, octavos, numCuartos, 'cuartos', 'Cuartos', metaDefault)
    : cuartos;
  const semisEfec = construirSiguienteFase(
    semis,
    mostrarCuartos ? cuartosEfec : [],
    numSemis,
    'semifinal',
    'Semifinal',
    metaDefault,
  );
  const finalEfec =
    construirSiguienteFase(finalP ? [finalP] : [], semisEfec, 1, 'final', 'Gran Final', metaDefault)[0] ||
    null;

  return (
    <div
      className={`min-h-full bg-white rounded-2xl p-4 sm:p-5 border border-slate-300 shadow-xs flex items-stretch ${
        numOctavos > 4 ? 'min-h-[760px]' : 'min-h-[460px]'
      }`}
    >
      {mostrarOctavos && (
        <>
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            <h3 className="h-5 mb-3 shrink-0 flex items-center text-[11px] font-black uppercase tracking-widest text-slate-400">
              Octavos de Final
            </h3>
            <div className="flex-1 min-h-0 flex flex-col">
              {octavos.map((p, idx) => (
                <div key={p.id} className="flex-1 min-h-0 flex items-center py-1.5">
                  <TarjetaLlave
                    partida={p}
                    labelFallback={`Octavos #${idx + 1}`}
                    metaDefault={metaDefault}
                    compact={octavos.length > 4}
                    onClick={onClickPartida ? () => onClickPartida(p) : undefined}
                  />
                </div>
              ))}
            </div>
          </div>
          <ConectorPares partidas={octavos} totalSlots={numOctavos} />
        </>
      )}

      {mostrarCuartos && (
        <>
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            <h3 className="h-5 mb-3 shrink-0 flex items-center text-[11px] font-black uppercase tracking-widest text-slate-400">
              Cuartos de Final
            </h3>
            <div className="flex-1 min-h-0 flex flex-col">
              {Array.from({ length: numCuartos }).map((_, idx) => {
                const p = cuartosEfec[idx];
                return (
                  <div key={p?.id || `cf-${idx}`} className="flex-1 min-h-0 flex items-center py-2">
                    <TarjetaLlave
                      partida={p}
                      labelFallback={`Cuartos #${idx + 1}`}
                      metaDefault={metaDefault}
                      onClick={p && !p.id.startsWith('virtual-') && onClickPartida ? () => onClickPartida(p) : undefined}
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <ConectorPares partidas={cuartosEfec} totalSlots={numCuartos} />
        </>
      )}

      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <h3 className="h-5 mb-3 shrink-0 flex items-center text-[11px] font-black uppercase tracking-widest text-slate-400">
          Semifinales
        </h3>
        <div className="flex-1 min-h-0 flex flex-col">
          {Array.from({ length: numSemis }).map((_, idx) => {
            const p = semisEfec[idx];
            return (
              <div key={p?.id || `sf-${idx}`} className="flex-1 min-h-0 flex items-center py-2">
                <TarjetaLlave
                  partida={p}
                  labelFallback={`Semifinal #${idx + 1}`}
                  metaDefault={metaDefault}
                  onClick={p && !p.id.startsWith('virtual-') && onClickPartida ? () => onClickPartida(p) : undefined}
                />
              </div>
            );
          })}
        </div>
      </div>

      <ConectorPares partidas={semisEfec} totalSlots={numSemis} />

      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <h3 className="h-5 mb-3 shrink-0 flex items-center text-[11px] font-black uppercase tracking-widest text-amber-500">
          Gran Final
        </h3>
        <div className="flex-1 min-h-0 flex flex-col justify-center">
          {finalEfec ? (
            <div className="space-y-3">
              <TarjetaLlave
                partida={finalEfec}
                labelFallback="Gran Final"
                metaDefault={metaDefault}
                onClick={!finalEfec.id.startsWith('virtual-') && onClickPartida ? () => onClickPartida(finalEfec) : undefined}
              />
              {campeonNombre && (
                <div className="bg-slate-900 rounded-2xl p-4 text-center text-white border border-amber-400/50">
                  <Trophy className="w-7 h-7 text-amber-400 mx-auto mb-1" />
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                    Campeón del Torneo
                  </p>
                  <p className="text-lg font-black mt-0.5 truncate">{campeonNombre}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-800 rounded-2xl p-6 text-center text-white">
              <Trophy className="w-8 h-8 text-amber-400 mx-auto mb-2" />
              <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
                Gran Final
              </p>
              <p className="text-base font-bold mt-1">{campeonNombre || 'Por Definir'}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
