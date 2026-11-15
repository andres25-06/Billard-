'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

export type CalendarioModo = 'dias' | 'semanas' | 'meses' | 'anios';

interface CalendarioSelectorProps {
  value: string; // YYYY-MM-DD
  onChange: (val: string) => void;
  min?: string;
  max?: string;
  modo?: CalendarioModo;
  rol?: 'desde' | 'hasta';
}

interface SemanaMes {
  numero: number;
  inicioISO: string;
  finISO: string;
  etiquetaRango: string;
}

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const MESES_CORTO = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function parseISO(iso: string): Date {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function clampISO(iso: string, min?: string, max?: string): string {
  let res = iso;
  if (min && res < min) res = min;
  if (max && res > max) res = max;
  return res;
}

function obtenerSemanasDelMes(anio: number, mes: number): SemanaMes[] {
  const diasEnMes = new Date(anio, mes + 1, 0).getDate();
  const semanas: SemanaMes[] = [];
  let dia = 1;
  let num = 1;

  while (dia <= diasEnMes) {
    const fechaInicio = new Date(anio, mes, dia);
    // Lunes=0 .. Domingo=6
    const diaSemana = (fechaInicio.getDay() + 6) % 7;
    const diasHastaDomingo = 6 - diaSemana;
    const diaFin = Math.min(diasEnMes, dia + diasHastaDomingo);
    const fechaFin = new Date(anio, mes, diaFin);

    const inicioStr = String(dia).padStart(2, '0');
    const finStr = String(diaFin).padStart(2, '0');
    const mesCorto = MESES_CORTO[mes];

    semanas.push({
      numero: num,
      inicioISO: toISO(fechaInicio),
      finISO: toISO(fechaFin),
      etiquetaRango:
        dia === diaFin ? `${inicioStr} ${mesCorto}` : `${inicioStr} – ${finStr} ${mesCorto}`,
    });

    dia = diaFin + 1;
    num += 1;
  }

  return semanas;
}

export default function CalendarioSelector({
  value,
  onChange,
  min,
  max,
  modo = 'dias',
  rol = 'desde',
}: CalendarioSelectorProps) {
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<{ top?: number; bottom?: number; left: number }>({
    top: 0,
    left: 0,
  });
  const fechaActual = parseISO(value);
  const [mesVista, setMesVista] = useState<number>(fechaActual.getMonth());
  const [anioVista, setAnioVista] = useState<number>(fechaActual.getFullYear());
  const [decadaInicio, setDecadaInicio] = useState<number>(
    Math.floor(fechaActual.getFullYear() / 10) * 10
  );
  const contenedorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const POPOVER_WIDTH = 282;
  const POPOVER_HEIGHT_EST = 335;

  const actualizarPosicion = useCallback(() => {
    if (!contenedorRef.current || typeof window === 'undefined') return;
    const rect = contenedorRef.current.getBoundingClientRect();
    const espacioAbajo = window.innerHeight - rect.bottom;
    const espacioArriba = rect.top;

    let left = rect.left;
    if (left + POPOVER_WIDTH > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - POPOVER_WIDTH - 12);
    }
    if (left < 12) left = 12;

    if (espacioAbajo >= POPOVER_HEIGHT_EST || espacioAbajo >= espacioArriba) {
      setPosicion({ top: rect.bottom + 6, left });
    } else {
      setPosicion({ bottom: window.innerHeight - rect.top + 6, left });
    }
  }, []);

  useEffect(() => {
    const f = parseISO(value);
    setMesVista(f.getMonth());
    setAnioVista(f.getFullYear());
    setDecadaInicio(Math.floor(f.getFullYear() / 10) * 10);
  }, [value]);

  useEffect(() => {
    if (!abierto) return;
    actualizarPosicion();
    const handleScrollOrResize = () => actualizarPosicion();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [abierto, actualizarPosicion]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        contenedorRef.current &&
        !contenedorRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const hoy = new Date();
  const hoyISO = toISO(hoy);
  const maxAnio = max ? parseISO(max).getFullYear() : undefined;

  const semanasDelMes = useMemo(
    () => obtenerSemanasDelMes(anioVista, mesVista),
    [anioVista, mesVista]
  );

  const primerDiaMes = new Date(anioVista, mesVista, 1);
  const offsetInicio = (primerDiaMes.getDay() + 6) % 7;
  const diasEnMes = new Date(anioVista, mesVista + 1, 0).getDate();

  const primerDiaMesSiguiente = toISO(new Date(anioVista, mesVista + 1, 1));
  const siguienteMesBloqueado = Boolean(max && primerDiaMesSiguiente > max);
  const siguienteAnioBloqueado = Boolean(maxAnio !== undefined && anioVista + 1 > maxAnio);
  const siguienteDecadaBloqueada = Boolean(maxAnio !== undefined && decadaInicio + 10 > maxAnio);

  const cambiarMes = (delta: number) => {
    if (delta > 0 && siguienteMesBloqueado) return;
    let nuevoMes = mesVista + delta;
    let nuevoAnio = anioVista;
    if (nuevoMes < 0) {
      nuevoMes = 11;
      nuevoAnio -= 1;
    } else if (nuevoMes > 11) {
      nuevoMes = 0;
      nuevoAnio += 1;
    }
    setMesVista(nuevoMes);
    setAnioVista(nuevoAnio);
  };

  const cambiarAnio = (delta: number) => {
    if (delta > 0 && siguienteAnioBloqueado) return;
    setAnioVista((a) => a + delta);
  };

  const cambiarDecada = (delta: number) => {
    if (delta > 0 && siguienteDecadaBloqueada) return;
    setDecadaInicio((d) => d + delta * 10);
  };

  const seleccionarRango = (inicioISO: string, finISO: string) => {
    const objetivo = rol === 'desde' ? inicioISO : finISO;
    onChange(clampISO(objetivo, min, max));
    setAbierto(false);
  };

  const formatearLabel = (iso: string) => {
    const d = parseISO(iso);
    if (modo === 'anios') {
      return `${d.getFullYear()}`;
    }
    if (modo === 'meses') {
      return `${MESES[d.getMonth()]} ${d.getFullYear()}`;
    }
    if (modo === 'semanas') {
      const sems = obtenerSemanasDelMes(d.getFullYear(), d.getMonth());
      const encontrada = sems.find((s) => iso >= s.inicioISO && iso <= s.finISO);
      if (encontrada) {
        return `Sem ${encontrada.numero} · ${MESES_CORTO[d.getMonth()]} ${d.getFullYear()}`;
      }
      return `${MESES_CORTO[d.getMonth()]} ${d.getFullYear()}`;
    }
    return `${String(d.getDate()).padStart(2, '0')} ${MESES_CORTO[d.getMonth()]} ${d.getFullYear()}`;
  };

  const irActual = () => {
    if (modo === 'anios') {
      const inicio = `${hoy.getFullYear()}-01-01`;
      const fin = `${hoy.getFullYear()}-12-31`;
      seleccionarRango(inicio, fin);
      return;
    }
    if (modo === 'meses') {
      const inicio = toISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
      const fin = toISO(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0));
      seleccionarRango(inicio, fin);
      return;
    }
    if (modo === 'semanas') {
      const sems = obtenerSemanasDelMes(hoy.getFullYear(), hoy.getMonth());
      const actual = sems.find((s) => hoyISO >= s.inicioISO && hoyISO <= s.finISO);
      if (actual) {
        seleccionarRango(actual.inicioISO, actual.finISO);
        return;
      }
    }
    onChange(clampISO(hoyISO, min, max));
    setAbierto(false);
  };

  const textoBotonHoy =
    modo === 'semanas'
      ? 'Semana actual'
      : modo === 'meses'
      ? 'Mes actual'
      : modo === 'anios'
      ? 'Año actual'
      : 'Ir a Hoy';

  const hoyPermitido = (!min || hoyISO >= min) && (!max || hoyISO <= max);

  const headerTitulo =
    modo === 'anios'
      ? `${decadaInicio} – ${decadaInicio + 9}`
      : modo === 'meses'
      ? `${anioVista}`
      : `${MESES[mesVista]} ${anioVista}`;

  const handleHeaderPrev = () => {
    if (modo === 'anios') return cambiarDecada(-1);
    if (modo === 'meses') return cambiarAnio(-1);
    return cambiarMes(-1);
  };

  const handleHeaderNext = () => {
    if (modo === 'anios') return cambiarDecada(1);
    if (modo === 'meses') return cambiarAnio(1);
    return cambiarMes(1);
  };

  const nextDisabled =
    modo === 'anios'
      ? siguienteDecadaBloqueada
      : modo === 'meses'
      ? siguienteAnioBloqueado
      : siguienteMesBloqueado;

  const popover =
    abierto && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: posicion.top,
              bottom: posicion.bottom,
              left: posicion.left,
              zIndex: 9999,
              width: `${POPOVER_WIDTH}px`,
              background: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #CBD5E1',
              boxShadow: '0 22px 48px rgba(15, 23, 42, 0.24)',
              overflow: 'hidden',
            }}
          >
            {/* Header del calendario */}
            <div
              style={{
                background: '#28353E',
                color: '#ffffff',
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <button
                type="button"
                onClick={handleHeaderPrev}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span style={{ fontSize: '12.5px', fontWeight: 800, letterSpacing: '0.02em' }}>
                {headerTitulo}
              </span>

              <button
                type="button"
                disabled={nextDisabled}
                onClick={handleHeaderNext}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  background: nextDisabled ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.12)',
                  color: nextDisabled ? 'rgba(255,255,255,0.35)' : '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: nextDisabled ? 'not-allowed' : 'pointer',
                }}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Cuerpo según modo */}
            <div style={{ padding: '10px 12px' }}>
              {modo === 'dias' && (
                <>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      textAlign: 'center',
                      fontSize: '10px',
                      fontWeight: 800,
                      color: '#94A3B8',
                      marginBottom: '6px',
                    }}
                  >
                    {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      gap: '3px',
                    }}
                  >
                    {Array.from({ length: offsetInicio }).map((_, i) => (
                      <div key={`empty-${i}`} />
                    ))}

                    {Array.from({ length: diasEnMes }, (_, i) => i + 1).map((dia) => {
                      const iso = toISO(new Date(anioVista, mesVista, dia));
                      const deshabilitado = Boolean((min && iso < min) || (max && iso > max));
                      const seleccionado = iso === value;
                      const esHoy = iso === hoyISO;

                      return (
                        <button
                          key={iso}
                          type="button"
                          disabled={deshabilitado}
                          onClick={() => {
                            onChange(iso);
                            setAbierto(false);
                          }}
                          style={{
                            height: '30px',
                            borderRadius: '8px',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '11.5px',
                            fontWeight: seleccionado ? 900 : 700,
                            background: seleccionado ? '#184A35' : esHoy ? '#ECFDF5' : 'transparent',
                            color: deshabilitado
                              ? '#CBD5E1'
                              : seleccionado
                              ? '#ffffff'
                              : esHoy
                              ? '#184A35'
                              : '#28353E',
                            border: esHoy && !seleccionado ? '1px solid #184A35' : '1px solid transparent',
                            cursor: deshabilitado ? 'not-allowed' : 'pointer',
                          }}
                          className={deshabilitado || seleccionado ? '' : 'hover:bg-slate-100'}
                        >
                          {dia}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {modo === 'semanas' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {semanasDelMes.map((sem) => {
                    const deshabilitado = Boolean(
                      (min && sem.finISO < min) || (max && sem.inicioISO > max)
                    );
                    const seleccionado = value >= sem.inicioISO && value <= sem.finISO;
                    const esActual = hoyISO >= sem.inicioISO && hoyISO <= sem.finISO;

                    return (
                      <button
                        key={sem.numero}
                        type="button"
                        disabled={deshabilitado}
                        onClick={() => seleccionarRango(sem.inicioISO, sem.finISO)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: '10px',
                          background: seleccionado
                            ? '#184A35'
                            : esActual
                            ? '#ECFDF5'
                            : '#F8FAFC',
                          color: deshabilitado
                            ? '#CBD5E1'
                            : seleccionado
                            ? '#ffffff'
                            : esActual
                            ? '#184A35'
                            : '#28353E',
                          border:
                            esActual && !seleccionado
                              ? '1px solid #184A35'
                              : seleccionado
                              ? '1px solid #184A35'
                              : '1px solid #E2E8F0',
                          cursor: deshabilitado ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <span style={{ fontSize: '12px', fontWeight: 800 }}>
                          {MESES_CORTO[mesVista]} · Sem {sem.numero}
                        </span>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '11px',
                            fontWeight: 700,
                            opacity: deshabilitado ? 0.7 : 0.9,
                          }}
                        >
                          {sem.etiquetaRango}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {modo === 'meses' && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: '6px',
                  }}
                >
                  {MESES_CORTO.map((nombreMes, idx) => {
                    const inicioISO = toISO(new Date(anioVista, idx, 1));
                    const finISO = toISO(new Date(anioVista, idx + 1, 0));
                    const deshabilitado = Boolean((min && finISO < min) || (max && inicioISO > max));
                    const seleccionado = value >= inicioISO && value <= finISO;
                    const esActual = hoy.getFullYear() === anioVista && hoy.getMonth() === idx;

                    return (
                      <button
                        key={nombreMes}
                        type="button"
                        disabled={deshabilitado}
                        onClick={() => seleccionarRango(inicioISO, finISO)}
                        style={{
                          height: '38px',
                          borderRadius: '10px',
                          fontSize: '12px',
                          fontWeight: seleccionado ? 900 : 700,
                          background: seleccionado
                            ? '#184A35'
                            : esActual
                            ? '#ECFDF5'
                            : '#F8FAFC',
                          color: deshabilitado
                            ? '#CBD5E1'
                            : seleccionado
                            ? '#ffffff'
                            : esActual
                            ? '#184A35'
                            : '#28353E',
                          border:
                            esActual && !seleccionado
                              ? '1px solid #184A35'
                              : seleccionado
                              ? '1px solid #184A35'
                              : '1px solid #E2E8F0',
                          cursor: deshabilitado ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {nombreMes}
                      </button>
                    );
                  })}
                </div>
              )}

              {modo === 'anios' && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: '6px',
                  }}
                >
                  {Array.from({ length: 12 }, (_, i) => decadaInicio - 1 + i).map((anio) => {
                    const inicioISO = `${anio}-01-01`;
                    const finISO = `${anio}-12-31`;
                    const deshabilitado = Boolean((min && finISO < min) || (max && inicioISO > max));
                    const seleccionado = value >= inicioISO && value <= finISO;
                    const esActual = hoy.getFullYear() === anio;

                    return (
                      <button
                        key={anio}
                        type="button"
                        disabled={deshabilitado}
                        onClick={() => seleccionarRango(inicioISO, finISO)}
                        style={{
                          height: '38px',
                          borderRadius: '10px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '12.5px',
                          fontWeight: seleccionado ? 900 : 700,
                          background: seleccionado
                            ? '#184A35'
                            : esActual
                            ? '#ECFDF5'
                            : '#F8FAFC',
                          color: deshabilitado
                            ? '#CBD5E1'
                            : seleccionado
                            ? '#ffffff'
                            : esActual
                            ? '#184A35'
                            : '#28353E',
                          border:
                            esActual && !seleccionado
                              ? '1px solid #184A35'
                              : seleccionado
                              ? '1px solid #184A35'
                              : '1px solid #E2E8F0',
                          cursor: deshabilitado ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {anio}
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '10px',
                  paddingTop: '8px',
                  borderTop: '1px solid #E2E8F0',
                }}
              >
                <button
                  type="button"
                  disabled={!hoyPermitido}
                  onClick={irActual}
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: hoyPermitido ? '#184A35' : '#94A3B8',
                    background: hoyPermitido ? '#ECFDF5' : '#F8FAFC',
                    border: hoyPermitido ? '1px solid #A7F3D0' : '1px solid #E2E8F0',
                    padding: '4px 10px',
                    borderRadius: '8px',
                    cursor: hoyPermitido ? 'pointer' : 'not-allowed',
                  }}
                >
                  {textoBotonHoy}
                </button>
                <button
                  type="button"
                  onClick={() => setAbierto(false)}
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#64748B',
                    background: 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={contenedorRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => {
          if (!abierto) actualizarPosicion();
          setAbierto((p) => !p);
        }}
        className="f-input"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          cursor: 'pointer',
          borderColor: abierto ? '#184A35' : '#CBD5E1',
          boxShadow: abierto ? '0 0 0 3px rgba(24, 74, 53, 0.12)' : 'none',
        }}
      >
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px', fontWeight: 800, color: '#28353E' }}>
          {formatearLabel(value)}
        </span>
        <Calendar className="w-4 h-4 text-[#184A35] shrink-0" />
      </button>

      {popover}
    </div>
  );
}
