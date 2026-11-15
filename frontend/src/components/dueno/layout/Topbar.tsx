'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  ShoppingCart,
  Calendar,
  Lock,
  Check,
  ChevronDown,
} from 'lucide-react';
import { ModuloId } from './Sidebar';

export interface AlertaTopbar {
  id: string;
  mensaje: string;
  tipo?: string;
  mesa_numero?: number;
  mesa_nombre?: string;
  creado_el?: string;
}

interface TopbarProps {
  moduloActivo: ModuloId;
  onCambiarModulo: (modulo: ModuloId) => void;
  alertas: AlertaTopbar[];
  onAtenderAlerta: (alertaId: string) => void;
  onVentaBarra: () => void;
  onVentaMesa?: () => void;
  onBloquearTerminal?: () => void;
  cajaAbierta?: boolean;
}

const MODULO_TITULOS: Record<ModuloId, { titulo: string; sub: string }> = {
  mesas: { titulo: 'Mapa de mesas', sub: 'Control de tiempos, luces y cuentas en tiempo real' },
  pedidos: { titulo: 'Ventas y pedidos', sub: 'Historial y registro de ventas del billar y bar' },
  jugadores: { titulo: 'Directorio de jugadores', sub: 'Deportistas, niveles y registro del club' },
  inventario: { titulo: 'Inventario del bar', sub: 'Stock de licores, bebidas, snacks y alertas' },
  caja: { titulo: 'Caja y arqueo', sub: 'Turno activo, base en efectivo y cuadre de jornada' },
  torneos: { titulo: 'Torneos y campeonatos', sub: 'Fases clasificatorias y llaves de eliminación' },
  reportes: { titulo: 'Reportes y estadísticas', sub: 'Métricas de rendimiento, afluencia e ingresos' },
  configuracion: { titulo: 'Ajustes y tarifas', sub: 'Precios por hora, fracciones y accesos con PIN' },
};

export default function Topbar({
  moduloActivo,
  alertas,
  onAtenderAlerta,
  onVentaBarra,
  onBloquearTerminal,
  cajaAbierta = true,
}: TopbarProps) {
  const [alertasAbiertas, setAlertasAbiertas] = useState(false);
  const alertasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (alertas.length === 0) setAlertasAbiertas(false);
  }, [alertas.length]);

  useEffect(() => {
    if (!alertasAbiertas) return;
    const onDown = (e: MouseEvent) => {
      if (alertasRef.current && !alertasRef.current.contains(e.target as Node)) {
        setAlertasAbiertas(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [alertasAbiertas]);

  const hoy = new Intl.DateTimeFormat('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const info = MODULO_TITULOS[moduloActivo] || { titulo: 'Billar Club', sub: 'PC de Control' };

  return (
    <header className="relative z-40 w-full flex items-center justify-between px-7 py-4 border-b border-[#D6D9E8] bg-white/70 backdrop-blur-sm select-none shrink-0 gap-4">
      {/* 1. Título dinámico del módulo actual */}
      <div className="flex flex-col">
        <h2 className="text-xl font-bold text-[var(--ink)] tracking-tight">
          {info.titulo}
        </h2>
        <p className="text-xs font-medium text-[var(--label)]">
          {info.sub}
        </p>
      </div>

      {/* 2. Acciones Rápidas: Fecha, Alertas, Venta Barra, Bloqueo */}
      <div className="flex items-center gap-3">
        {/* Fecha */}
        <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--slate)]/20 text-xs font-semibold text-[var(--navy)]">
          <Calendar className="w-3.5 h-3.5 text-[var(--label)]" />
          <span className="capitalize">{hoy}</span>
        </div>

        {/* Estado de Caja */}
        <div
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
            cajaAbierta
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              cajaAbierta ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
            }`}
          />
          <span className="hidden sm:inline">
            {cajaAbierta ? 'Caja Abierta' : 'Caja Cerrada'}
          </span>
        </div>

        {/* Alertas */}
        {alertas.length > 0 && (
          <div ref={alertasRef} className="relative">
            <div
              onClick={() => setAlertasAbiertas((v) => !v)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setAlertasAbiertas((v) => !v);
                }
              }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 shadow-sm cursor-pointer hover:bg-amber-100/80 transition-colors ${
                alertasAbiertas ? '' : 'animate-bounce'
              }`}
              title="Clic para ver todas las mesas que están llamando"
            >
              <Bell className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              {alertas.length > 1 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black leading-none">
                  {alertas.length}
                </span>
              )}
              <span className="max-w-[220px] truncate">{alertas[0].mensaje}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-amber-700 shrink-0 transition-transform ${
                  alertasAbiertas ? 'rotate-180' : ''
                }`}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAtenderAlerta(alertas[0].id);
                }}
                className="text-[11px] font-black underline hover:text-amber-950 shrink-0 cursor-pointer ml-0.5"
              >
                Atender
              </button>
            </div>

            {alertasAbiertas && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-300 shadow-2xl z-50 overflow-hidden">
                <div className="px-4 py-3 bg-[#EDF2F7] border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-black text-[#28353E] uppercase tracking-wider">
                      Llamados activos ({alertas.length})
                    </span>
                  </div>
                  {alertas.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        alertas.forEach((a) => onAtenderAlerta(a.id));
                        setAlertasAbiertas(false);
                      }}
                      className="text-[11px] font-black text-[#184A35] hover:underline cursor-pointer"
                    >
                      Atender todas
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {alertas.map((alerta) => {
                    const hora = alerta.creado_el
                      ? new Intl.DateTimeFormat('es-CO', {
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(new Date(alerta.creado_el))
                      : null;
                    return (
                      <div
                        key={alerta.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {alerta.mesa_numero && (
                              <span className="text-[10px] font-black uppercase bg-[#28353E] text-white px-2 py-0.5 rounded-md shrink-0">
                                Mesa {alerta.mesa_numero}
                              </span>
                            )}
                            {hora && (
                              <span className="text-[10px] font-mono font-bold text-slate-400">
                                {hora}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-[#28353E] mt-1 leading-snug">
                            {alerta.mensaje}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAtenderAlerta(alerta.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white text-[11px] font-black flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Atender
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Botón Venta en Barra */}
        {onVentaBarra && (
          <button
            onClick={onVentaBarra}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--ink)] text-white hover:bg-[var(--navy)] active:scale-95 text-xs font-bold shadow-sm transition-all"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Venta Barra</span>
          </button>
        )}

        {/* Separador */}
        <div className="w-[1px] h-6 bg-[var(--slate)]/30 hidden sm:block" />

        {/* Bloqueo rápido de terminal */}
        {onBloquearTerminal && (
          <button
            onClick={onBloquearTerminal}
            title="Bloquear Terminal"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--label)] hover:text-rose-600 hover:bg-rose-50 transition-all border border-[var(--slate)]/20 active:scale-95"
          >
            <Lock className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
}
