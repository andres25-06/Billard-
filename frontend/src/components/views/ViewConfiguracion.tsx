'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Shield,
  DollarSign,
  Save,
  UserPlus,
  Store,
  CheckCircle2,
  Eye,
  EyeOff,
  Edit3,
  AlertTriangle,
  X,
  Trash2,
  Check,
  Database,
  Clock,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  fetchConfiguracion,
  actualizarConfiguracion,
  crearUsuarioPersonal,
  actualizarUsuarioPersonal,
  eliminarUsuarioPersonal,
  fetchEstadoBackups,
  actualizarConfigBackups,
  ejecutarBackupManual,
  fetchDetalleBackup,
  getDescargarBackupUrl,
  UsuarioPersonal,
  PermisosUsuario,
  BackupConfig,
  BackupItem,
  BackupDetalleResponse,
} from '@/lib/api';

interface ViewConfiguracionProps {
  activo?: boolean;
  onConfiguracionActualizada?: (info: { nombreClub: string; usuarios: UsuarioPersonal[] }) => void;
}

const ETIQUETA_ROL: Record<string, string> = {
  admin: 'Administrador',
  comun: 'Usuario Común',
  cajero: 'Usuario Común',
  mesero: 'Usuario Común',
};

const PERMISOS_ADMIN_DEFAULT: PermisosUsuario = {
  acciones: { crear: true, editar: true, eliminar: true },
  modulos: {
    mesas: true,
    pedidos: true,
    jugadores: true,
    inventario: true,
    caja: true,
    torneos: true,
    reportes: true,
    configuracion: true,
  },
};

const PERMISOS_COMUN_DEFAULT: PermisosUsuario = {
  acciones: { crear: true, editar: false, eliminar: false },
  modulos: {
    mesas: true,
    pedidos: true,
    jugadores: true,
    inventario: false,
    caja: true,
    torneos: true,
    reportes: false,
    configuracion: false,
  },
};

const MODULOS_LABELS: Array<{ id: keyof PermisosUsuario['modulos']; label: string }> = [
  { id: 'mesas', label: 'Mapa de mesas' },
  { id: 'pedidos', label: 'Ventas y pedidos' },
  { id: 'jugadores', label: 'Jugadores' },
  { id: 'inventario', label: 'Inventario del bar' },
  { id: 'caja', label: 'Caja y arqueo' },
  { id: 'torneos', label: 'Torneos' },
  { id: 'reportes', label: 'Reportes' },
  { id: 'configuracion', label: 'Ajustes y tarifas' },
];

function AvatarUsuario({ genero }: { genero?: 'M' | 'F' }) {
  if (genero === 'F') {
    return (
      <svg viewBox="0 0 64 64" className="w-8 h-8 rounded-lg shrink-0" aria-hidden="true">
        <circle cx="32" cy="32" r="32" fill="#E9D5FF" />
        <path
          d="M17 38c0-15 6-25 15-25s15 10 15 25c-2-2-4-3-6-3-2 0-3-7-9-7s-7 7-9 7c-2 0-4 1-6 3z"
          fill="#28353E"
        />
        <circle cx="32" cy="26" r="9.5" fill="#F1D5BF" />
        <path
          d="M22 24c1-6 5-9 10-9s9 3 10 9c-3-3-6-4-10-4s-7 1-10 4z"
          fill="#28353E"
        />
        <path d="M12 58c2-11 10-17 20-17s18 6 20 17z" fill="#184A35" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="w-8 h-8 rounded-lg shrink-0" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#AAC7D5" />
      <circle cx="32" cy="25" r="10" fill="#F1D5BF" />
      <path
        d="M21 24c0-8 6-12 12-11 6 0 10 4 10 11-3-4-8-6-14-5-4 1-6 3-8 5z"
        fill="#28353E"
      />
      <path d="M10 58c2-12 11-18 22-18s20 6 22 18z" fill="#45576D" />
    </svg>
  );
}

export default function ViewConfiguracion({
  activo = true,
  onConfiguracionActualizada,
}: ViewConfiguracionProps) {
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);

  // Tarifas editables
  const [tarifaTresBandas, setTarifaTresBandas] = useState(18000);
  const [tarifaPool, setTarifaPool] = useState(14000);
  const [fraccionMinima, setFraccionMinima] = useState(15);
  const [minutosGracia, setMinutosGracia] = useState(5);

  // Datos del Club
  const [nombreClub, setNombreClub] = useState('El Encuentro Tocano');
  const [nitClub, setNitClub] = useState('900.824.112-1');
  const [direccionClub, setDireccionClub] = useState('Tocancipá, Cundinamarca');
  const [mensajeTicket, setMensajeTicket] = useState('¡Gracias por su visita! Vuelva pronto.');

  // Personal
  const [usuarios, setUsuarios] = useState<UsuarioPersonal[]>([]);
  const [verPinId, setVerPinId] = useState<string | null>(null);

  // Modal de Crear / Editar Usuario
  const [modalUsuarioAbierto, setModalUsuarioAbierto] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<UsuarioPersonal | null>(null);
  const [formNombre, setFormNombre] = useState('');
  const [formRol, setFormRol] = useState<'admin' | 'comun'>('comun');
  const [formGenero, setFormGenero] = useState<'M' | 'F'>('M');
  const [formPin, setFormPin] = useState('');
  const [formActivo, setFormActivo] = useState(true);
  const [formPermisos, setFormPermisos] = useState<PermisosUsuario>(PERMISOS_COMUN_DEFAULT);
  const [guardandoUsuario, setGuardandoUsuario] = useState(false);
  const [errorUsuario, setErrorUsuario] = useState<string | null>(null);

  // Modal de Eliminar Usuario
  const [usuarioAEliminar, setUsuarioAEliminar] = useState<UsuarioPersonal | null>(null);
  const [eliminandoUsuario, setEliminandoUsuario] = useState(false);

  // Estado de Backups / Copias de Seguridad
  const [backupConfig, setBackupConfig] = useState<BackupConfig>({
    habilitado: false,
    frecuencia: 'diario',
    hora_ejecucion: '23:00',
    dia_semana: 6,
    dia_mes_1: 1,
    dia_mes_2: 15,
  });
  const [ultimaCopia, setUltimaCopia] = useState<BackupItem | null>(null);
  const [historialBackups, setHistorialBackups] = useState<BackupItem[]>([]);
  const [modalBackupsAbierto, setModalBackupsAbierto] = useState(false);
  const [guardandoBackupCfg, setGuardandoBackupCfg] = useState(false);
  const [ejecutandoBackup, setEjecutandoBackup] = useState(false);
  const [mensajeBackup, setMensajeBackup] = useState<string | null>(null);

  // Modal de Ver Contenido de una Copia de Seguridad
  const [detalleBackup, setDetalleBackup] = useState<BackupDetalleResponse | null>(null);
  const [cargandoDetalleBackup, setCargandoDetalleBackup] = useState(false);
  const [tablaBackupActiva, setTablaBackupActiva] = useState<string>('usuarios');

  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      setErrorGeneral(null);
      const data = await fetchConfiguracion();
      const c = data.configuracion;
      setTarifaTresBandas(c.tarifa_tres_bandas);
      setTarifaPool(c.tarifa_pool);
      setFraccionMinima(c.fraccion_minima);
      setMinutosGracia(c.minutos_gracia);
      setNombreClub(c.nombre_club);
      setNitClub(c.nit_club);
      setDireccionClub(c.direccion_club);
      setMensajeTicket(c.mensaje_ticket);
      setUsuarios(data.usuarios || []);

      try {
        const bData = await fetchEstadoBackups();
        if (bData.config) setBackupConfig(bData.config);
        setUltimaCopia(bData.ultima_copia || null);
        setHistorialBackups(bData.historial || []);
      } catch {
        // Silencioso si backups aún no responde
      }
    } catch (e: any) {
      setErrorGeneral(e?.message || 'No se pudo cargar la configuración del club');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (activo) {
      cargar();
    }
  }, [activo, cargar]);

  const handleGuardar = async () => {
    try {
      setGuardando(true);
      setErrorGeneral(null);
      await actualizarConfiguracion({
        tarifa_tres_bandas: Number(tarifaTresBandas),
        tarifa_pool: Number(tarifaPool),
        fraccion_minima: Number(fraccionMinima),
        minutos_gracia: Number(minutosGracia),
        nombre_club: nombreClub,
        nit_club: nitClub,
        direccion_club: direccionClub,
        mensaje_ticket: mensajeTicket,
      });
      onConfiguracionActualizada?.({ nombreClub, usuarios });
      setGuardado(true);
      setTimeout(() => setGuardado(false), 2500);
    } catch (e: any) {
      setErrorGeneral(e?.message || 'Error al guardar cambios');
    } finally {
      setGuardando(false);
    }
  };

  const abrirModalNuevoUsuario = () => {
    setUsuarioEditando(null);
    setFormNombre('');
    setFormRol('comun');
    setFormGenero('M');
    setFormPin('');
    setFormActivo(true);
    setFormPermisos(JSON.parse(JSON.stringify(PERMISOS_COMUN_DEFAULT)));
    setErrorUsuario(null);
    setModalUsuarioAbierto(true);
  };

  const abrirModalEditarUsuario = (u: UsuarioPersonal) => {
    const rolNormalizado: 'admin' | 'comun' = u.rol === 'admin' ? 'admin' : 'comun';
    setUsuarioEditando(u);
    setFormNombre(u.nombre);
    setFormRol(rolNormalizado);
    setFormGenero(u.genero === 'F' ? 'F' : 'M');
    setFormPin(u.pin_acceso);
    setFormActivo(u.activo);
    setFormPermisos(
      u.permisos
        ? JSON.parse(JSON.stringify(u.permisos))
        : JSON.parse(
            JSON.stringify(rolNormalizado === 'admin' ? PERMISOS_ADMIN_DEFAULT : PERMISOS_COMUN_DEFAULT)
          )
    );
    setErrorUsuario(null);
    setModalUsuarioAbierto(true);
  };

  const handleGuardarUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(formPin)) {
      setErrorUsuario('El PIN debe tener exactamente 4 dígitos numéricos');
      return;
    }
    try {
      setGuardandoUsuario(true);
      setErrorUsuario(null);
      const permisosEnviar = formRol === 'admin' ? PERMISOS_ADMIN_DEFAULT : formPermisos;
      let listaActualizada: UsuarioPersonal[] = [];
      if (usuarioEditando) {
        const res = await actualizarUsuarioPersonal(usuarioEditando.id, {
          nombre: formNombre,
          rol: formRol,
          genero: formGenero,
          pin_acceso: formPin,
          permisos: permisosEnviar,
          activo: formActivo,
        });
        listaActualizada = usuarios.map((item) =>
          item.id === usuarioEditando.id ? res.usuario : item
        );
      } else {
        const res = await crearUsuarioPersonal({
          nombre: formNombre,
          rol: formRol,
          genero: formGenero,
          pin_acceso: formPin,
          permisos: permisosEnviar,
        });
        listaActualizada = [...usuarios, res.usuario];
      }
      setUsuarios(listaActualizada);
      onConfiguracionActualizada?.({ nombreClub, usuarios: listaActualizada });
      setModalUsuarioAbierto(false);
    } catch (err: any) {
      setErrorUsuario(err?.message || 'Error al guardar usuario');
    } finally {
      setGuardandoUsuario(false);
    }
  };

  const handleConfirmarEliminarUsuario = async () => {
    if (!usuarioAEliminar) return;
    try {
      setEliminandoUsuario(true);
      const res = await eliminarUsuarioPersonal(usuarioAEliminar.id);
      let listaActualizada: UsuarioPersonal[];
      if (res.archivado) {
        listaActualizada = usuarios.map((u) =>
          u.id === usuarioAEliminar.id ? { ...u, activo: false } : u
        );
      } else {
        listaActualizada = usuarios.filter((u) => u.id !== usuarioAEliminar.id);
      }
      setUsuarios(listaActualizada);
      onConfiguracionActualizada?.({ nombreClub, usuarios: listaActualizada });
      setUsuarioAEliminar(null);
    } catch (err: any) {
      setErrorGeneral(err?.message || 'No se pudo eliminar el usuario');
      setUsuarioAEliminar(null);
    } finally {
      setEliminandoUsuario(false);
    }
  };

  const formatearFechaHoraBackup = (iso?: string) => {
    if (!iso) return 'Sin registros';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const describirFrecuenciaBackup = (cfg: BackupConfig) => {
    if (!cfg.habilitado) return 'Automático desactivado';
    const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    if (cfg.frecuencia === 'diario') return `Todos los días · ${cfg.hora_ejecucion}`;
    if (cfg.frecuencia === 'semanal')
      return `Cada ${dias[cfg.dia_semana] || 'Domingo'} · ${cfg.hora_ejecucion}`;
    if (cfg.frecuencia === 'mensual')
      return `1 vez al mes (día ${cfg.dia_mes_1}) · ${cfg.hora_ejecucion}`;
    return `2 veces al mes (días ${cfg.dia_mes_1} y ${cfg.dia_mes_2}) · ${cfg.hora_ejecucion}`;
  };

  const handleGuardarConfigBackups = async () => {
    try {
      setGuardandoBackupCfg(true);
      setMensajeBackup(null);
      const res = await actualizarConfigBackups(backupConfig);
      if (res.config) setBackupConfig(res.config);
      setMensajeBackup('Programación de copias de seguridad guardada.');
      setTimeout(() => setMensajeBackup(null), 3000);
    } catch (e: any) {
      setErrorGeneral(e?.message || 'No se pudo guardar la configuración de backups');
    } finally {
      setGuardandoBackupCfg(false);
    }
  };

  const handleEjecutarBackupAhora = async () => {
    try {
      setEjecutandoBackup(true);
      setMensajeBackup(null);
      const res = await ejecutarBackupManual();
      if (res.copia) {
        setUltimaCopia(res.copia);
        setHistorialBackups((prev) => [res.copia, ...prev].slice(0, 20));
      }
      setMensajeBackup('Copia de seguridad generada y guardada en base de datos.');
      setTimeout(() => setMensajeBackup(null), 3500);
    } catch (e: any) {
      setErrorGeneral(e?.message || 'Error al generar copia de seguridad');
    } finally {
      setEjecutandoBackup(false);
    }
  };

  const handleVerDetalleBackup = async (backupId: string) => {
    try {
      setCargandoDetalleBackup(true);
      const det = await fetchDetalleBackup(backupId);
      setDetalleBackup(det);
      const primeraTabla = Object.keys(det.contenido || {})[0] || 'usuarios';
      setTablaBackupActiva(primeraTabla);
    } catch (e: any) {
      setErrorGeneral(e?.message || 'No se pudo cargar el contenido de la copia');
    } finally {
      setCargandoDetalleBackup(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 font-['Urbanist',sans-serif] select-none overflow-hidden">
      {/* 1. Barra Superior */}
      <div className="bg-white px-5 py-3 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#28353E] text-white flex items-center justify-center shadow-xs">
            <Settings className="w-5 h-5 text-[#AAC7D5]" />
          </div>
          <div>
            <h3 className="font-black text-base text-[#28353E] leading-none">
              Ajustes y Tarifas del Club
            </h3>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">
              Configuración de precios por hora, personal y ticket
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModalBackupsAbierto(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[#28353E] font-black text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
          >
            <Database className="w-4 h-4 text-[#184A35]" />
            <span>Copias de Seguridad</span>
          </button>

          <button
            type="button"
            disabled={guardando || cargando}
            onClick={handleGuardar}
            className="px-4 py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] disabled:opacity-60 text-white font-black text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
          >
            {guardado ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>Cambios Guardados</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{guardando ? 'Guardando...' : 'Guardar Cambios'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Tarjeta de Estado de Última Copia de Seguridad */}
      <div className="bg-white px-4 py-2.5 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#184A35] flex items-center justify-center shrink-0">
            <Database className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black text-[#28353E]">Última Copia de Seguridad:</span>
              {ultimaCopia ? (
                <span className="text-xs font-bold text-[#184A35]">
                  {formatearFechaHoraBackup(ultimaCopia.creado_el)} ·{' '}
                  <span className="font-mono">
                    {ultimaCopia.resumen_tablas?.total_registros ?? 0} registros
                  </span>{' '}
                  ({ultimaCopia.tamano_kb} KB)
                </span>
              ) : (
                <span className="text-xs font-semibold text-slate-400">
                  Aún no se ha generado ninguna copia
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  backupConfig.habilitado
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500 border border-slate-200'
                }`}
              >
                {describirFrecuenciaBackup(backupConfig)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {ultimaCopia && (
            <button
              type="button"
              disabled={cargandoDetalleBackup}
              onClick={() => handleVerDetalleBackup(ultimaCopia.id)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[#28353E] font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#184A35]" />
              <span>{cargandoDetalleBackup ? 'Cargando...' : 'Ver Contenido'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={ejecutandoBackup}
            onClick={handleEjecutarBackupAhora}
            className="px-3 py-1.5 rounded-xl bg-[#28353E] hover:bg-[#1E293B] disabled:opacity-60 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ejecutandoBackup ? 'animate-spin' : ''}`} />
            <span>{ejecutandoBackup ? 'Respaldando...' : 'Respaldar Ahora'}</span>
          </button>
        </div>
      </div>

      {errorGeneral && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorGeneral}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorGeneral(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Cuerpo Principal: 2 Columnas */}
      <div
        className="flex-1 grid grid-cols-2 gap-3 min-h-0 overflow-hidden"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
      >
        {/* Columna Izquierda: Tarifas por Hora y Reglas de Tiempo */}
        <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between overflow-y-auto">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-[#184A35]" />
                <h4 className="font-black text-sm text-[#28353E]">Tarifas por Hora de Mesas</h4>
              </div>
              <span className="text-[10px] font-bold text-slate-400 uppercase">COP / Hora</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="font-bold text-slate-800 block">Mesas Tres Bandas</span>
                  <span className="text-[10px] text-slate-400">Carambola profesional (Mesas 1, 2 y 3)</span>
                </div>
                <div className="flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-300">
                  <span className="font-mono font-bold text-slate-400">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tarifaTresBandas ? tarifaTresBandas.toLocaleString('es-CO') : ''}
                    onChange={(e) => {
                      const soloDigitos = e.target.value.replace(/\D/g, '');
                      setTarifaTresBandas(soloDigitos ? Number(soloDigitos) : 0);
                    }}
                    className="w-24 font-mono font-black text-right text-[#28353E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="font-bold text-slate-800 block">Mesas Pool</span>
                  <span className="text-[10px] text-slate-400">Bola 8 / Bola 9 (Mesa 4)</span>
                </div>
                <div className="flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-300">
                  <span className="font-mono font-bold text-slate-400">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tarifaPool ? tarifaPool.toLocaleString('es-CO') : ''}
                    onChange={(e) => {
                      const soloDigitos = e.target.value.replace(/\D/g, '');
                      setTarifaPool(soloDigitos ? Number(soloDigitos) : 0);
                    }}
                    className="w-24 font-mono font-black text-right text-[#28353E] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] font-semibold text-[#184A35]">
              Al guardar, las tarifas de las mesas en base de datos se sincronizan automáticamente.
            </div>
          </div>
        </div>

        {/* Columna Derecha: Personal y PIN de Acceso */}
        <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between overflow-y-auto">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#184A35]" />
                <h4 className="font-black text-sm text-[#28353E]">Personal y PIN de Acceso</h4>
              </div>
              <button
                type="button"
                onClick={abrirModalNuevoUsuario}
                className="px-2.5 py-1 rounded-lg bg-[#184A35] hover:bg-[#123828] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-all"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Nuevo Usuario</span>
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {cargando && usuarios.length === 0 ? (
                <div className="py-8 text-center text-slate-400 font-semibold">
                  Cargando personal registrado...
                </div>
              ) : usuarios.length === 0 ? (
                <div className="py-8 text-center text-slate-400 font-semibold">
                  No hay usuarios registrados.
                </div>
              ) : (
                usuarios.map((u) => {
                  const mostrarPin = verPinId === u.id;
                  const modulosActivos =
                    u.rol === 'admin'
                      ? MODULOS_LABELS.length
                      : MODULOS_LABELS.filter((m) => u.permisos?.modulos?.[m.id] !== false).length;
                  return (
                    <div
                      key={u.id}
                      className={`flex items-center justify-between p-2.5 rounded-xl border ${
                        u.activo ? 'bg-slate-50 border-slate-200' : 'bg-slate-100/70 border-slate-200 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarUsuario genero={u.genero} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <b className="text-slate-800 leading-tight truncate">{u.nombre}</b>
                            {!u.activo && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-200 text-slate-600 uppercase">
                                Inactivo
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span
                              className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                u.rol === 'admin'
                                  ? 'bg-[#28353E] text-white'
                                  : 'bg-[#ECFDF5] text-[#184A35] border border-[#A7F3D0]'
                              }`}
                            >
                              {ETIQUETA_ROL[u.rol] || 'Usuario Común'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">
                              · {u.rol === 'admin' ? 'Acceso total' : `${modulosActivos} módulos`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono font-bold bg-white border border-slate-300 text-slate-700 px-2.5 py-1 rounded-lg text-[11px]">
                          PIN: {mostrarPin ? u.pin_acceso : '••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setVerPinId(mostrarPin ? null : u.id)}
                          className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
                          title="Mostrar u ocultar PIN"
                        >
                          {mostrarPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirModalEditarUsuario(u)}
                          className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
                          title="Editar usuario y permisos"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setUsuarioAEliminar(u)}
                          className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-500 cursor-pointer"
                          title="Eliminar usuario"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#EDF2F7] border border-slate-300 text-[11px] text-slate-600 font-semibold mt-3">
            El PIN de 4 dígitos se solicita al desbloquear la terminal o al realizar arqueos de caja.
          </div>
        </div>
      </div>

      {/* 3. Franja Inferior: Datos del Club & Ticket Térmico */}
      <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs shrink-0">
        <div className="flex items-center gap-2 pb-2 mb-2.5 border-b border-slate-200">
          <Store className="w-4 h-4 text-[#45576D]" />
          <h4 className="font-black text-sm text-[#28353E]">Datos del Club & Ticket Térmico</h4>
        </div>

        <div
          className="grid grid-cols-4 gap-3 text-xs"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
        >
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Nombre del Club</label>
            <input
              type="text"
              value={nombreClub}
              onChange={(e) => setNombreClub(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 font-bold text-[#28353E] focus:outline-none focus:ring-1 focus:ring-[#184A35]"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">NIT</label>
            <input
              type="text"
              value={nitClub}
              onChange={(e) => setNitClub(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold text-[#28353E] focus:outline-none focus:ring-1 focus:ring-[#184A35]"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Dirección / Ciudad</label>
            <input
              type="text"
              value={direccionClub}
              onChange={(e) => setDireccionClub(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#28353E] focus:outline-none focus:ring-1 focus:ring-[#184A35]"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Pie de Ticket</label>
            <input
              type="text"
              value={mensajeTicket}
              onChange={(e) => setMensajeTicket(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#28353E] focus:outline-none focus:ring-1 focus:ring-[#184A35]"
            />
          </div>
        </div>
      </div>

      {/* Modal Unificado: Nuevo / Editar Personal y Permisos */}
      {modalUsuarioAbierto && (
        <div className="overlay show">
          <div className="modal" style={{ maxWidth: '600px', maxHeight: '90vh' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="m-badge">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3>{usuarioEditando ? 'Editar Usuario y Permisos' : 'Nuevo Usuario y Permisos'}</h3>
                  <p>Define el rol (Administrador o Usuario Común), PIN de 4 dígitos y accesos</p>
                </div>
              </div>
              <button
                type="button"
                className="m-x"
                onClick={() => setModalUsuarioAbierto(false)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarUsuario}
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
              }}
            >
              <div
                className="m-body"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'auto',
                }}
              >
                {errorUsuario && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{errorUsuario}</span>
                  </div>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1.4fr 1fr',
                    gap: '10px',
                  }}
                >
                  <div>
                    <label className="f-label">Nombre Completo</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      placeholder="Ej: Laura Gómez"
                      value={formNombre}
                      onChange={(e) => setFormNombre(e.target.value)}
                      className="f-input"
                    />
                  </div>

                  <div>
                    <label className="f-label">PIN de Acceso (4 dígitos)</label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      minLength={4}
                      maxLength={4}
                      title="Debe tener exactamente 4 dígitos numéricos"
                      placeholder="4 dígitos"
                      value={formPin}
                      onChange={(e) => setFormPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="f-input"
                      style={{ fontFamily: 'var(--font-mono)', fontWeight: 800 }}
                    />
                  </div>
                </div>

                {/* Selector estilizado de Rol (sin select nativo) */}
                <div>
                  <label className="f-label">Tipo de Rol</label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '8px',
                    }}
                  >
                    {[
                      {
                        id: 'admin' as const,
                        titulo: 'Administrador',
                        desc: 'Control total del club',
                      },
                      {
                        id: 'comun' as const,
                        titulo: 'Usuario Común',
                        desc: 'Permisos y módulos a medida',
                      },
                    ].map((r) => {
                      const sel = formRol === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setFormRol(r.id)}
                          style={{
                            textAlign: 'left',
                            padding: '9px 12px',
                            borderRadius: '12px',
                            border: sel ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                            background: sel ? '#184A35' : '#F8FAFC',
                            color: sel ? '#ffffff' : '#28353E',
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                          }}
                        >
                          <div style={{ fontSize: '12.5px', fontWeight: 800 }}>{r.titulo}</div>
                          <div
                            style={{
                              fontSize: '10.5px',
                              opacity: sel ? 0.85 : 0.65,
                              fontWeight: 600,
                            }}
                          >
                            {r.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="f-label">Género (Icono del menú)</label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '8px',
                    }}
                  >
                    {[
                      { id: 'M', label: 'Hombre' },
                      { id: 'F', label: 'Mujer' },
                    ].map((g) => {
                      const sel = formGenero === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setFormGenero(g.id as 'M' | 'F')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            padding: '7px 10px',
                            borderRadius: '10px',
                            border: sel ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                            background: sel ? '#ECFDF5' : '#F8FAFC',
                            color: sel ? '#184A35' : '#28353E',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          <AvatarUsuario genero={g.id as 'M' | 'F'} />
                          <span>{g.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Panel de Permisos Granulares */}
                <div
                  style={{
                    padding: '12px',
                    borderRadius: '14px',
                    background: '#F8FAFC',
                    border: '1px solid #CBD5E1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="f-label" style={{ marginBottom: 0 }}>
                      Permisos del Usuario
                    </span>
                    <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>
                      {formRol === 'admin'
                        ? 'Administrador tiene acceso total'
                        : 'Selecciona acciones y módulos'}
                    </span>
                  </div>

                  {/* Acciones: Crear / Editar / Eliminar */}
                  <div>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#64748B',
                        textTransform: 'uppercase',
                        display: 'block',
                        marginBottom: '6px',
                      }}
                    >
                      Acciones permitidas
                    </span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                        gap: '6px',
                      }}
                    >
                      {(
                        [
                          { key: 'crear', label: 'Crear' },
                          { key: 'editar', label: 'Editar' },
                          { key: 'eliminar', label: 'Eliminar' },
                        ] as const
                      ).map((acc) => {
                        const activo =
                          formRol === 'admin' ? true : Boolean(formPermisos.acciones[acc.key]);
                        return (
                          <button
                            key={acc.key}
                            type="button"
                            disabled={formRol === 'admin'}
                            onClick={() =>
                              setFormPermisos((prev) => ({
                                ...prev,
                                acciones: {
                                  ...prev.acciones,
                                  [acc.key]: !prev.acciones[acc.key],
                                },
                              }))
                            }
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              padding: '7px 8px',
                              borderRadius: '9px',
                              border: activo ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                              background: activo ? '#ECFDF5' : '#ffffff',
                              color: activo ? '#184A35' : '#64748B',
                              fontSize: '11.5px',
                              fontWeight: 800,
                              cursor: formRol === 'admin' ? 'default' : 'pointer',
                              opacity: formRol === 'admin' ? 0.85 : 1,
                            }}
                          >
                            {activo && <Check className="w-3.5 h-3.5" />}
                            <span>{acc.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Módulos con acceso */}
                  <div>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#64748B',
                        textTransform: 'uppercase',
                        display: 'block',
                        marginBottom: '6px',
                      }}
                    >
                      Acceso a Módulos
                    </span>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                        gap: '6px',
                      }}
                    >
                      {MODULOS_LABELS.map((mod) => {
                        const activo =
                          formRol === 'admin' ? true : Boolean(formPermisos.modulos[mod.id]);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            disabled={formRol === 'admin'}
                            onClick={() =>
                              setFormPermisos((prev) => ({
                                ...prev,
                                modulos: {
                                  ...prev.modulos,
                                  [mod.id]: !prev.modulos[mod.id],
                                },
                              }))
                            }
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '7px 10px',
                              borderRadius: '9px',
                              border: activo ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                              background: activo ? '#ECFDF5' : '#ffffff',
                              color: activo ? '#184A35' : '#64748B',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: formRol === 'admin' ? 'default' : 'pointer',
                              opacity: formRol === 'admin' ? 0.85 : 1,
                            }}
                          >
                            <span>{mod.label}</span>
                            {activo && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {usuarioEditando && (
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: '#F8FAFC',
                      border: '1px solid #CBD5E1',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#28353E' }}>
                      Usuario activo en el sistema
                    </span>
                    <input
                      type="checkbox"
                      checked={formActivo}
                      onChange={(e) => setFormActivo(e.target.checked)}
                      className="w-4 h-4 accent-[#184A35]"
                    />
                  </label>
                )}
              </div>

              <div className="m-foot">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setModalUsuarioAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoUsuario}
                  className="btn primary"
                >
                  <Save className="w-4 h-4" />
                  <span>{guardandoUsuario ? 'Guardando...' : 'Guardar Usuario'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmación: Eliminar Usuario */}
      {usuarioAEliminar && (
        <div className="overlay show">
          <div className="modal" style={{ maxWidth: '420px' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="m-badge" style={{ background: '#FEE2E2', color: '#DC2626' }}>
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3>Eliminar Usuario</h3>
                  <p>Esta acción quitará el acceso de este perfil</p>
                </div>
              </div>
              <button
                type="button"
                className="m-x"
                onClick={() => setUsuarioAEliminar(null)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="m-body">
              <p className="text-xs font-semibold text-slate-600 leading-relaxed">
                ¿Seguro que deseas eliminar a <b className="text-[#28353E]">{usuarioAEliminar.nombre}</b>?
                Si tiene historial de caja o movimientos registrados, se desactivará para conservar la auditoría.
              </p>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setUsuarioAEliminar(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminandoUsuario}
                onClick={handleConfirmarEliminarUsuario}
                className="btn"
                style={{ background: '#DC2626', color: '#ffffff', borderColor: '#DC2626' }}
              >
                <Trash2 className="w-4 h-4" />
                <span>{eliminandoUsuario ? 'Eliminando...' : 'Sí, Eliminar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Configuración e Historial de Copias de Seguridad */}
      {modalBackupsAbierto && (
        <div className="overlay show">
          <div className="modal" style={{ maxWidth: '720px', maxHeight: '90vh' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="m-badge">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3>Copias de Seguridad (Backups)</h3>
                  <p>Programa respaldos automáticos en base de datos y consulta el historial</p>
                </div>
              </div>
              <button
                type="button"
                className="m-x"
                onClick={() => setModalBackupsAbierto(false)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="m-body"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
              }}
            >
              {mensajeBackup && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{mensajeBackup}</span>
                </div>
              )}

              {/* Interruptor Habilitar / Deshabilitar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  background: backupConfig.habilitado ? '#ECFDF5' : '#F8FAFC',
                  border: backupConfig.habilitado ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#28353E' }}>
                    Copias de seguridad automáticas
                  </div>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748B' }}>
                    {backupConfig.habilitado
                      ? 'El sistema generará respaldos automáticamente según el horario elegido.'
                      : 'Desactivado: solo se harán copias cuando pulses "Respaldar Ahora".'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setBackupConfig((prev) => ({ ...prev, habilitado: !prev.habilitado }))
                  }
                  style={{
                    padding: '6px 14px',
                    borderRadius: '999px',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    border: 'none',
                    cursor: 'pointer',
                    background: backupConfig.habilitado ? '#184A35' : '#CBD5E1',
                    color: backupConfig.habilitado ? '#ffffff' : '#334155',
                  }}
                >
                  {backupConfig.habilitado ? 'Habilitado' : 'Deshabilitado'}
                </button>
              </div>

              {/* Frecuencia y Horario */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '14px',
                  background: '#ffffff',
                  border: '1px solid #CBD5E1',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  opacity: backupConfig.habilitado ? 1 : 0.65,
                }}
              >
                <span className="f-label" style={{ marginBottom: 0 }}>
                  ¿Cada cuánto hacer la copia de seguridad?
                </span>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: '8px',
                  }}
                >
                  {(
                    [
                      { id: 'diario', label: 'Cada día' },
                      { id: 'semanal', label: '1 día / semana' },
                      { id: 'mensual', label: '1 vez al mes' },
                      { id: 'quincenal', label: '2 veces al mes' },
                    ] as const
                  ).map((op) => {
                    const sel = backupConfig.frecuencia === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() =>
                          setBackupConfig((prev) => ({ ...prev, frecuencia: op.id }))
                        }
                        style={{
                          padding: '8px 10px',
                          borderRadius: '10px',
                          border: sel ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                          background: sel ? '#184A35' : '#F8FAFC',
                          color: sel ? '#ffffff' : '#28353E',
                          fontSize: '11.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {op.label}
                      </button>
                    );
                  })}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      backupConfig.frecuencia === 'diario' ? '1fr' : '1fr 1fr',
                    gap: '10px',
                  }}
                >
                  <div>
                    <label className="f-label">Hora exacta de ejecución</label>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#184A35] shrink-0" />
                      <input
                        type="time"
                        value={backupConfig.hora_ejecucion}
                        onChange={(e) =>
                          setBackupConfig((prev) => ({
                            ...prev,
                            hora_ejecucion: e.target.value || '23:00',
                          }))
                        }
                        className="f-input"
                        style={{ fontFamily: 'var(--font-mono)', fontWeight: 800 }}
                      />
                    </div>
                  </div>

                  {backupConfig.frecuencia === 'semanal' && (
                    <div>
                      <label className="f-label">Día de la semana</label>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                          gap: '4px',
                        }}
                      >
                        {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((d, idx) => {
                          const sel = backupConfig.dia_semana === idx;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() =>
                                setBackupConfig((prev) => ({ ...prev, dia_semana: idx }))
                              }
                              style={{
                                height: '38px',
                                borderRadius: '9px',
                                border: sel ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                                background: sel ? '#184A35' : '#F8FAFC',
                                color: sel ? '#ffffff' : '#28353E',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              {d}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {backupConfig.frecuencia === 'mensual' && (
                    <div>
                      <label className="f-label">Día del mes (1 a 28)</label>
                      <input
                        type="number"
                        min={1}
                        max={28}
                        value={backupConfig.dia_mes_1}
                        onChange={(e) =>
                          setBackupConfig((prev) => ({
                            ...prev,
                            dia_mes_1: Math.min(28, Math.max(1, Number(e.target.value) || 1)),
                          }))
                        }
                        className="f-input"
                        style={{ fontFamily: 'var(--font-mono)', fontWeight: 800 }}
                      />
                    </div>
                  )}

                  {backupConfig.frecuencia === 'quincenal' && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <label className="f-label">Primer día (1–28)</label>
                        <input
                          type="number"
                          min={1}
                          max={28}
                          value={backupConfig.dia_mes_1}
                          onChange={(e) =>
                            setBackupConfig((prev) => ({
                              ...prev,
                              dia_mes_1: Math.min(28, Math.max(1, Number(e.target.value) || 1)),
                            }))
                          }
                          className="f-input"
                          style={{ fontFamily: 'var(--font-mono)', fontWeight: 800 }}
                        />
                      </div>
                      <div>
                        <label className="f-label">Segundo día (1–28)</label>
                        <input
                          type="number"
                          min={1}
                          max={28}
                          value={backupConfig.dia_mes_2}
                          onChange={(e) =>
                            setBackupConfig((prev) => ({
                              ...prev,
                              dia_mes_2: Math.min(28, Math.max(1, Number(e.target.value) || 15)),
                            }))
                          }
                          className="f-input"
                          style={{ fontFamily: 'var(--font-mono)', fontWeight: 800 }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Historial de Copias */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #CBD5E1',
                  borderRadius: '14px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '10px 14px',
                    background: '#F8FAFC',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#28353E' }}>
                    Historial de Copias Guardadas ({historialBackups.length})
                  </span>
                  <button
                    type="button"
                    disabled={ejecutandoBackup}
                    onClick={handleEjecutarBackupAhora}
                    className="px-2.5 py-1 rounded-lg bg-[#28353E] hover:bg-[#1E293B] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${ejecutandoBackup ? 'animate-spin' : ''}`} />
                    <span>{ejecutandoBackup ? 'Respaldando...' : 'Crear Copia Ahora'}</span>
                  </button>
                </div>

                <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
                  {historialBackups.length === 0 ? (
                    <div className="py-8 text-center text-xs font-semibold text-slate-400">
                      No hay copias de seguridad registradas todavía.
                    </div>
                  ) : (
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                          <th className="text-left py-2 px-3 font-extrabold">Fecha y Hora</th>
                          <th className="text-left py-2 px-3 font-extrabold">Tipo</th>
                          <th className="text-right py-2 px-3 font-extrabold">Registros</th>
                          <th className="text-right py-2 px-3 font-extrabold">Tamaño</th>
                          <th className="text-right py-2 px-3 font-extrabold">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historialBackups.map((b) => (
                          <tr key={b.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                            <td className="py-2 px-3 font-bold text-[#28353E]">
                              {formatearFechaHoraBackup(b.creado_el)}
                            </td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  b.tipo === 'automatico'
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {b.tipo === 'automatico' ? 'Automática' : 'Manual'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-700">
                              {b.resumen_tablas?.total_registros ?? 0}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-500">
                              {b.tamano_kb} KB
                            </td>
                            <td className="py-2 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleVerDetalleBackup(b.id)}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#28353E] font-bold text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Ver</span>
                                </button>
                                <a
                                  href={getDescargarBackupUrl(b.id)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#184A35] font-bold text-[10.5px] inline-flex items-center gap-1"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>JSON</span>
                                </a>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setModalBackupsAbierto(false)}
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={guardandoBackupCfg}
                onClick={handleGuardarConfigBackups}
                className="btn primary"
              >
                <Save className="w-4 h-4" />
                <span>{guardandoBackupCfg ? 'Guardando...' : 'Guardar Programación'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Ver Información / Contenido de la Copia de Seguridad */}
      {detalleBackup && (
        <div className="overlay show" style={{ zIndex: 95 }}>
          <div className="modal" style={{ maxWidth: '820px', maxHeight: '90vh' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="m-badge">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3>Contenido de la Copia de Seguridad</h3>
                  <p>
                    {formatearFechaHoraBackup(detalleBackup.creado_el)} ·{' '}
                    {detalleBackup.resumen_tablas?.total_registros ?? 0} registros ·{' '}
                    {detalleBackup.tamano_kb} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="m-x"
                onClick={() => setDetalleBackup(null)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="m-body"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
              }}
            >
              {/* Selector de tablas dentro del respaldo */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {Object.entries(detalleBackup.resumen_tablas?.tablas || {}).map(
                  ([key, info]) => {
                    const sel = tablaBackupActiva === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTablaBackupActiva(key)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '10px',
                          border: sel ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                          background: sel ? '#184A35' : '#F8FAFC',
                          color: sel ? '#ffffff' : '#28353E',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {info.label} ({info.cantidad})
                      </button>
                    );
                  }
                )}
              </div>

              {/* Vista previa de filas de la tabla seleccionada */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #CBD5E1',
                  borderRadius: '14px',
                  overflow: 'auto',
                  maxHeight: '360px',
                }}
              >
                {(() => {
                  const filas = detalleBackup.contenido?.[tablaBackupActiva] || [];
                  if (filas.length === 0) {
                    return (
                      <div className="py-10 text-center text-xs font-semibold text-slate-400">
                        No hay registros en esta tabla dentro de la copia de seguridad.
                      </div>
                    );
                  }
                  const columnas = Object.keys(filas[0]).slice(0, 6);
                  return (
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                          {columnas.map((col) => (
                            <th key={col} className="text-left py-2 px-3 font-extrabold whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filas.slice(0, 50).map((fila, idx) => (
                          <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50/70">
                            {columnas.map((col) => {
                              const val = fila[col];
                              const texto =
                                val === null || val === undefined
                                  ? '—'
                                  : typeof val === 'object'
                                  ? JSON.stringify(val)
                                  : String(val);
                              return (
                                <td
                                  key={col}
                                  className="py-1.5 px-3 font-mono text-slate-700 max-w-[200px] truncate"
                                  title={texto}
                                >
                                  {texto}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>

            <div className="m-foot">
              <a
                href={getDescargarBackupUrl(detalleBackup.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
              >
                <Download className="w-4 h-4" />
                <span>Descargar JSON</span>
              </a>
              <button
                type="button"
                className="btn primary"
                onClick={() => setDetalleBackup(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
