'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Delete, Printer, CheckCircle2, ShieldCheck } from 'lucide-react';
import { validarPinUsuario, UsuarioPersonal } from '@/lib/api';

export interface TicketCierreResumen {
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
}

interface ModalPINProps {
  abierto: boolean;
  onCerrar?: () => void;
  onExito: (usuario?: UsuarioPersonal) => void;
  modo?: 'bloqueo' | 'arqueo_entregado';
  ticketCierre?: TicketCierreResumen | null;
}

export default function ModalPIN({
  abierto,
  onExito,
  modo = 'bloqueo',
  ticketCierre = null,
}: ModalPINProps) {
  const MAX_INTENTOS = 5;
  const [tipoLogin, setTipoLogin] = useState<'comun' | 'admin'>('comun');
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<boolean>(false);
  const [intentosFallidos, setIntentosFallidos] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    const guardado = Number(localStorage.getItem('billard_pin_intentos') || '0');
    return Number.isFinite(guardado) ? guardado : 0;
  });

  const bloqueadoPorIntentos = tipoLogin === 'comun' && intentosFallidos >= MAX_INTENTOS;

  const formatearCOP = (val: number) => {
    return '$' + Math.round(val).toLocaleString('es-CO');
  };

  const handleNumero = useCallback(
    (num: string) => {
      if (bloqueadoPorIntentos) return;
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const nuevoPin = prev + num;
        setError(false);
        if (nuevoPin.length === 4) {
          validarPinUsuario(nuevoPin, tipoLogin)
            .then((res) => {
              setPin('');
              setIntentosFallidos(0);
              try {
                localStorage.removeItem('billard_pin_intentos');
              } catch {
                // ignorar
              }
              onExito(res.usuario);
            })
            .catch(() => {
              setError(true);
              if (tipoLogin === 'comun') {
                setIntentosFallidos((prevInt) => {
                  const siguiente = prevInt + 1;
                  try {
                    localStorage.setItem('billard_pin_intentos', String(siguiente));
                  } catch {
                    // ignorar
                  }
                  return siguiente;
                });
              }
              setTimeout(() => setPin(''), 500);
            });
        }
        return nuevoPin;
      });
    },
    [onExito, bloqueadoPorIntentos, tipoLogin]
  );

  const handleBorrar = useCallback(() => {
    if (bloqueadoPorIntentos) return;
    setPin((prev) => prev.slice(0, -1));
    setError(false);
  }, [bloqueadoPorIntentos]);

  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleNumero(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBorrar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, handleNumero, handleBorrar]);

  if (!abierto) return null;

  const esArqueo = modo === 'arqueo_entregado' || Boolean(ticketCierre);

  return (
    <div
      className="overlay show"
      style={{
        zIndex: 90,
        background: '#F8FAFC',
        backdropFilter: 'none',
        overflow: 'hidden',
      }}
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

      <div
        className="modal"
        style={{
          position: 'relative',
          zIndex: 2,
          width: ticketCierre ? 'min(820px, 95vw)' : 'min(420px, 95vw)',
        }}
      >
        {/* Cabecera unificada sin botón X para impedir saltar el bloqueo */}
        <div className="m-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: '#184A35',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              {esArqueo ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <div className="m-title">
                {esArqueo
                  ? 'Sesión Cerrada · Cuentas Entregadas'
                  : 'Sesión Cerrada · Terminal Bloqueada'}
              </div>
              <div className="m-sub">
                {esArqueo
                  ? 'El arqueo fue finalizado y la caja quedó cerrada. No se permiten operaciones sin abrir nuevo turno.'
                  : 'Ingresa tu PIN de 4 dígitos para desbloquear la terminal de control.'}
              </div>
            </div>
          </div>

          <span
            style={{
              padding: '5px 11px',
              borderRadius: '999px',
              background: esArqueo ? '#FEF3C7' : '#F1F5F9',
              border: esArqueo ? '1px solid #FCD34D' : '1px solid #CBD5E1',
              color: esArqueo ? '#92400E' : '#475569',
              fontSize: '10.5px',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              flexShrink: 0,
            }}
          >
            {esArqueo ? 'Turno Finalizado' : 'Bloqueado'}
          </span>
        </div>

        {/* Cuerpo: 1 columna (bloqueo normal) o 2 columnas (cierre por arqueo con comprobante) */}
        <div
          className="m-body"
          style={{
            display: 'grid',
            gridTemplateColumns: ticketCierre ? '1fr 1.05fr' : '1fr',
            gap: '18px',
            alignItems: 'stretch',
          }}
        >
          {/* Columna PIN Pad */}
          <div
            style={{
              background: '#fff',
              borderRadius: '16px',
              border: '1px solid #CBD5E1',
              padding: '20px 18px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {esArqueo && (
              <div
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '9px',
                  marginBottom: '14px',
                }}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#065F46', lineHeight: 1.3 }}>
                  Arqueo entregado con éxito. Tu sesión se cerró automáticamente.
                </div>
              </div>
            )}

            {/* Selector de tipo de acceso: Usuario Común o Administrador */}
            <div
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '6px',
                padding: '4px',
                borderRadius: '12px',
                background: '#F1F5F9',
                border: '1px solid #CBD5E1',
                marginBottom: '14px',
              }}
            >
              {(
                [
                  { id: 'comun', label: 'Usuario Común' },
                  { id: 'admin', label: 'Administrador' },
                ] as const
              ).map((op) => {
                const activo = tipoLogin === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setTipoLogin(op.id);
                      setPin('');
                      setError(false);
                    }}
                    style={{
                      padding: '7px 10px',
                      borderRadius: '9px',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      background: activo ? '#184A35' : 'transparent',
                      color: activo ? '#ffffff' : '#475569',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {op.label}
                  </button>
                );
              })}
            </div>

            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: '#64748B',
                marginBottom: '12px',
              }}
            >
              {esArqueo ? 'PIN para Iniciar Nuevo Turno' : 'PIN de Autorización'}
            </span>

            {/* Círculos del PIN */}
            <div style={{ display: 'flex', gap: '14px', marginBottom: '18px' }}>
              {[0, 1, 2, 3].map((idx) => {
                const lleno = pin.length > idx;
                return (
                  <div
                    key={idx}
                    style={{
                      width: '16px',
                      height: '16px',
                      borderRadius: '999px',
                      transition: 'all 0.18s ease',
                      background: lleno
                        ? error
                          ? '#E11D48'
                          : '#184A35'
                        : '#E2E8F0',
                      border: lleno
                        ? error
                          ? '2px solid #E11D48'
                          : '2px solid #184A35'
                        : '2px solid #CBD5E1',
                      transform: lleno ? 'scale(1.12)' : 'scale(1)',
                    }}
                  />
                );
              })}
            </div>

            {/* Teclado numérico */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '10px',
                width: '100%',
                maxWidth: '250px',
              }}
            >
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((val, idx) => {
                if (val === '') return <div key={idx} />;
                if (val === 'del') {
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={bloqueadoPorIntentos}
                      onClick={handleBorrar}
                      style={{
                        height: '52px',
                        borderRadius: '13px',
                        background: '#F1F5F9',
                        border: '1px solid #CBD5E1',
                        color: '#475569',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: bloqueadoPorIntentos ? 'not-allowed' : 'pointer',
                        opacity: bloqueadoPorIntentos ? 0.45 : 1,
                      }}
                    >
                      <Delete className="w-5 h-5" />
                    </button>
                  );
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={bloqueadoPorIntentos}
                    onClick={() => handleNumero(val)}
                    style={{
                      height: '52px',
                      borderRadius: '13px',
                      background: '#F8FAFC',
                      border: '1px solid #CBD5E1',
                      color: '#28353E',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '19px',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: bloqueadoPorIntentos ? 'not-allowed' : 'pointer',
                      opacity: bloqueadoPorIntentos ? 0.45 : 1,
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
                    }}
                  >
                    {val}
                  </button>
                );
              })}
            </div>

            {bloqueadoPorIntentos ? (
              <div
                style={{
                  marginTop: '14px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  fontSize: '12px',
                  fontWeight: 800,
                  lineHeight: 1.45,
                }}
              >
                Límite de 5 intentos fallidos alcanzado. Debes comunicarte con el administrador para el cambio de contraseña.
              </div>
            ) : error ? (
              <p
                style={{
                  fontSize: '12px',
                  color: '#BE123C',
                  marginTop: '12px',
                  fontWeight: 800,
                }}
              >
                {tipoLogin === 'admin'
                  ? 'PIN de administrador incorrecto. Intenta nuevamente.'
                  : `PIN incorrecto. Te quedan ${MAX_INTENTOS - intentosFallidos} intento(s).`}
              </p>
            ) : null}
          </div>

          {/* Columna Comprobante de Cierre (Solo cuando se acaba de entregar arqueo) */}
          {ticketCierre && (
            <div
              style={{
                background: '#fff',
                borderRadius: '16px',
                border: '1px solid #CBD5E1',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div className="font-mono text-xs flex flex-col gap-2.5">
                <div className="text-center pb-2 border-b border-dashed border-slate-300">
                  <b className="text-sm font-black text-slate-900 block uppercase">
                    El Encuentro Tocano
                  </b>
                  <span className="text-[10px] text-slate-500 block">
                    Club de Billar & Café Bar
                  </span>
                  <div className="mt-1.5 py-0.5 px-2 bg-slate-100 rounded text-[10px] font-bold text-slate-700 inline-block">
                    ENTREGA DE CUENTAS · TURNO #{ticketCierre.id}
                  </div>
                </div>

                <div className="flex flex-col gap-1 text-[11px] text-slate-600">
                  <div className="flex justify-between">
                    <span>Cajero saliente:</span>
                    <b className="text-slate-900">{ticketCierre.cajero}</b>
                  </div>
                  <div className="flex justify-between">
                    <span>Horario turno:</span>
                    <span>
                      {new Date(ticketCierre.fechaApertura).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      -{' '}
                      {new Date(ticketCierre.fechaCierre).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                <div className="py-2 border-y border-dashed border-slate-300 flex flex-col gap-1 text-[11px]">
                  <div className="flex justify-between text-slate-700">
                    <span>Ventas Totales:</span>
                    <b className="font-bold">{formatearCOP(ticketCierre.totalVentas)}</b>
                  </div>
                  <div className="flex justify-between text-slate-500 text-[10px]">
                    <span>• Efectivo en ventas:</span>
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

                <div className="flex flex-col gap-1 text-[11px]">
                  <div className="flex justify-between text-slate-700">
                    <span>Base Inicial:</span>
                    <b>{formatearCOP(ticketCierre.baseInicial)}</b>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Gastos / Egresos:</span>
                    <b className="text-rose-600">-{formatearCOP(ticketCierre.totalEgresos)}</b>
                  </div>
                  <div className="flex justify-between text-slate-800 font-bold pt-1 border-t border-slate-200">
                    <span>Efectivo Esperado:</span>
                    <span>{formatearCOP(ticketCierre.esperado)}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-black">
                    <span>Efectivo Entregado:</span>
                    <span>{formatearCOP(ticketCierre.declarado)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-300 font-black text-xs">
                    <span>Resultado Arqueo:</span>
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
                  <p className="text-[10px] text-slate-500 italic">
                    Obs: {ticketCierre.observaciones}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="btn primary"
                style={{ width: '100%', justifyContent: 'center' }}
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Comprobante de Entrega</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
