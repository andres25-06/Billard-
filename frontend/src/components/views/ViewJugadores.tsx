'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  Check,
  Phone,
  User,
  Hash,
  Tag,
  AlertTriangle,
} from 'lucide-react';
import {
  fetchClientes,
  guardarCliente,
  actualizarCliente,
  eliminarCliente,
} from '@/lib/api';

export interface Jugador {
  id: string;
  codigo?: string | null;
  nombre: string;
  apodo?: string | null;
  referencia?: string | null;
  telefono?: string | null;
  visitas?: number;
  tiene_homonimo?: boolean;
  nombre_cuenta?: string;
}

export default function ViewJugadores() {
  const [jugadores, setJugadores] = useState<Jugador[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Jugador | null>(null);
  const [nombre, setNombre] = useState('');
  const [apodo, setApodo] = useState('');
  const [referencia, setReferencia] = useState('');
  const [telefono, setTelefono] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [jugadorAEliminar, setJugadorAEliminar] = useState<Jugador | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState('');

  const cargarJugadores = async () => {
    if (jugadores.length === 0) setCargando(true);
    try {
      const data = await fetchClientes();
      setJugadores(Array.isArray(data?.clientes) ? data.clientes : []);
    } catch {
      setJugadores([]);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarJugadores();
    window.addEventListener('billard_chamo_pedidos_actualizados', cargarJugadores);
    return () => {
      window.removeEventListener('billard_chamo_pedidos_actualizados', cargarJugadores);
    };
  }, []);

  const jugadoresFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return jugadores;
    return jugadores.filter(
      (j) =>
        j.nombre.toLowerCase().includes(q) ||
        (j.codigo || '').toLowerCase().includes(q) ||
        (j.apodo || '').toLowerCase().includes(q) ||
        (j.referencia || '').toLowerCase().includes(q) ||
        (j.telefono || '').toLowerCase().includes(q)
    );
  }, [jugadores, busqueda]);

  // Detectar en tiempo real si el nombre escrito ya existe en otro jugador
  const homonimosDetectados = useMemo(() => {
    const n = nombre.trim().toLowerCase();
    if (!n) return [];
    return jugadores.filter(
      (j) => j.nombre.trim().toLowerCase() === n && (!editando || j.id !== editando.id)
    );
  }, [jugadores, nombre, editando]);

  const abrirNuevo = () => {
    setEditando(null);
    setNombre('');
    setApodo('');
    setReferencia('');
    setTelefono('');
    setError('');
    setModalAbierto(true);
  };

  const abrirEditar = (j: Jugador) => {
    setEditando(j);
    setNombre(j.nombre || '');
    setApodo(j.apodo || '');
    setReferencia(j.referencia || '');
    setTelefono(j.telefono || '');
    setError('');
    setModalAbierto(true);
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      setError('El nombre del jugador es obligatorio.');
      return;
    }
    if (homonimosDetectados.length > 0 && !referencia.trim() && !apodo.trim()) {
      setError(
        `Ya existe un jugador llamado "${nombre.trim()}" (${
          homonimosDetectados[0].codigo ? `#${homonimosDetectados[0].codigo}` : 'registrado'
        }). Ingresa una Referencia / Distintivo o Apodo para diferenciarlos.`
      );
      return;
    }

    setGuardando(true);
    setError('');
    try {
      if (editando) {
        await actualizarCliente(
          editando.id,
          nombre.trim(),
          apodo.trim() || undefined,
          telefono.trim() || undefined,
          referencia.trim() || undefined
        );
      } else {
        await guardarCliente(
          nombre.trim(),
          apodo.trim() || undefined,
          telefono.trim() || undefined,
          referencia.trim() || undefined,
          true
        );
      }
      setModalAbierto(false);
      await cargarJugadores();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar el jugador');
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = (j: Jugador) => {
    setErrorEliminar('');
    setJugadorAEliminar(j);
  };

  const confirmarEliminar = async () => {
    if (!jugadorAEliminar) return;
    setEliminando(true);
    setErrorEliminar('');
    try {
      await eliminarCliente(jugadorAEliminar.id);
      setJugadorAEliminar(null);
      await cargarJugadores();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (err: any) {
      setErrorEliminar(err.message || 'Error al eliminar jugador');
    } finally {
      setEliminando(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col gap-4 overflow-hidden">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white rounded-2xl border border-slate-200 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Jugadores</h2>
            <p className="text-xs text-slate-500 font-medium">
              {jugadores.length} registrados en el club
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar nombre, #J-001, apodo..."
              className="pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-500 w-64"
            />
          </div>

          <button
            type="button"
            onClick={abrirNuevo}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Jugador</span>
          </button>
        </div>
      </div>

      {/* Lista de jugadores */}
      <div className="flex-1 overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        {cargando ? (
          <div className="py-12 text-center text-sm text-slate-500">Cargando jugadores...</div>
        ) : jugadoresFiltrados.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No hay jugadores para mostrar.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {jugadoresFiltrados.map((j) => (
              <div
                key={j.id}
                className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:border-emerald-300 bg-slate-50/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-sm flex items-center justify-center shrink-0">
                    {j.nombre.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {j.codigo && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-200/80 text-slate-700 font-['JetBrains_Mono',monospace] text-[10px] font-extrabold shrink-0">
                          #{j.codigo}
                        </span>
                      )}
                      <p className="text-sm font-bold text-slate-900 truncate">{j.nombre}</p>
                      {j.tiene_homonimo && (
                        <span
                          title="Existen dos o más jugadores con este mismo nombre"
                          className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold shrink-0"
                        >
                          Homónimo
                        </span>
                      )}
                    </div>
                    <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500 mt-0.5">
                      {j.apodo && <span className="truncate font-semibold text-slate-600">"{j.apodo}"</span>}
                      {j.referencia && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-semibold">
                          <Tag className="w-2.5 h-2.5" />
                          {j.referencia}
                        </span>
                      )}
                      {j.telefono && (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {j.telefono}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => abrirEditar(j)}
                    title="Editar"
                    className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEliminar(j)}
                    title="Eliminar"
                    className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Crear / Editar */}
      {modalAbierto && (
        <div
          onClick={() => setModalAbierto(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleGuardar}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-emerald-700" />
                <h3 className="text-base font-extrabold text-slate-900">
                  {editando ? 'Editar Jugador' : 'Nuevo Jugador'}
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-['JetBrains_Mono',monospace] text-[11px] font-bold">
                  <Hash className="w-3 h-3" />
                  {editando?.codigo ? editando.codigo : 'Carnet Auto'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            {homonimosDetectados.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="flex items-center gap-1.5 font-extrabold text-amber-800">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Ya existe un jugador con este mismo nombre:</span>
                </div>
                <ul className="pl-5 list-disc text-[11px] font-semibold text-amber-800">
                  {homonimosDetectados.map((h) => (
                    <li key={h.id}>
                      <span className="font-['JetBrains_Mono',monospace] font-bold">
                        #{h.codigo || 'J'}
                      </span>{' '}
                      · {h.nombre}
                      {h.apodo ? ` ("${h.apodo}")` : ''}
                      {h.referencia ? ` — Ref: ${h.referencia}` : ''}
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-amber-700 pt-0.5">
                  Agrega una <strong>Referencia / Distintivo</strong> abajo para no mezclar sus cuentas en mesas y barra.
                </p>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Carlos Mendoza"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Apodo (opcional)
                </label>
                <input
                  type="text"
                  value={apodo}
                  onChange={(e) => setApodo(e.target.value)}
                  placeholder="Ej. El Chamo"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Referencia / Distintivo{' '}
                  {homonimosDetectados.length > 0 ? (
                    <span className="text-amber-700 font-extrabold">(Recomendado por homónimo *)</span>
                  ) : (
                    <span className="text-slate-400 font-semibold">(opcional, útil si se llaman igual)</span>
                  )}
                </label>
                <input
                  type="text"
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  placeholder="Ej. Vecino centro, Hijo de Don Pedro, Turno noche..."
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none ${
                    homonimosDetectados.length > 0
                      ? 'border-amber-400 bg-amber-50/40 focus:border-amber-600'
                      : 'border-slate-200 focus:border-emerald-500'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Teléfono (opcional)
                </label>
                <input
                  type="text"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="Ej. 3001112233"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{guardando ? 'Guardando...' : 'Guardar'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Confirmar Eliminación */}
      {jugadorAEliminar && (
        <div
          onClick={() => !eliminando && setJugadorAEliminar(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-5 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Eliminar jugador</h3>
                <p className="text-xs text-slate-500">
                  ¿Seguro que deseas eliminar a{' '}
                  <span className="font-bold text-slate-800">
                    {jugadorAEliminar.codigo ? `#${jugadorAEliminar.codigo} · ` : ''}
                    {jugadorAEliminar.nombre}
                  </span>
                  ?
                </p>
              </div>
            </div>

            {errorEliminar && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {errorEliminar}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={eliminando}
                onClick={() => setJugadorAEliminar(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminando}
                onClick={confirmarEliminar}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{eliminando ? 'Eliminando...' : 'Eliminar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
