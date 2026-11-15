'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar, { ModuloId, SidebarStats } from '@/components/dueno/layout/Sidebar';
import Topbar from '@/components/dueno/layout/Topbar';
import ModalPIN, { TicketCierreResumen } from '@/components/dueno/modals/ModalPIN';
import DrawerPedidos, { Producto, Categoria } from '@/components/dueno/drawers/DrawerPedidos';

import ViewMesas, { Mesa } from '@/components/dueno/views/ViewMesas';
import ViewPedidos from '@/components/dueno/views/ViewPedidos';
import ViewJugadores from '@/components/dueno/views/ViewJugadores';
import ViewInventario from '@/components/dueno/views/ViewInventario';
import ViewCaja from '@/components/dueno/views/ViewCaja';
import ViewTorneos from '@/components/campeonatos/ViewTorneos';
import ViewReportes from '@/components/dueno/views/ViewReportes';
import ViewConfiguracion from '@/components/dueno/views/ViewConfiguracion';

import {
  fetchMesas,
  abrirMesa,
  cerrarMesa,
  toggleLuzMesa,
  actualizarPuntosJugador,
  fetchCategorias,
  fetchProductos,
  crearPedido,
  fetchAlertasActivas,
  atenderAlerta,
  fetchSidebarStats,
  fetchTurnoActivo,
  abrirTurnoCaja,
  fetchConfiguracion,
  UsuarioPersonal,
} from '@/lib/api';
import { desbloquearAudioTimbre, tocarTimbreAlerta } from '@/lib/timbre';

export interface ItemPedidoCanasta {
  productoId: string;
  cuenta: string;
  cantidad: number;
  jugadorId?: string;
}

export default function PCControlPage() {
  const [moduloActivo, setModuloActivo] = useState<ModuloId>('mesas');
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [alertas, setAlertas] = useState<Array<{ id: string; mensaje: string }>>([]);

  // Estadísticas del sidebar
  const [stats, setStats] = useState<SidebarStats>({
    mesas_en_juego: 0,
    pedidos_pendientes: 0,
    stock_bajo: 0,
    caja_abierta: false,
    alertas: 0,
  });

  // Drawer de Pedidos
  const [drawerPedidos, setDrawerPedidos] = useState<boolean>(false);
  const [mesaPedidoSeleccionada, setMesaPedidoSeleccionada] = useState<string>('');
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<string>('');
  const [canasta, setCanasta] = useState<{ [itemKey: string]: ItemPedidoCanasta }>({});

  // Modal PIN y cierre de sesión por entrega de cuentas (Arqueo)
  const [verificandoSesion, setVerificandoSesion] = useState<boolean>(true);
  const [modalPinAbierto, setModalPinAbierto] = useState<boolean>(false);
  const [modoPin, setModoPin] = useState<'bloqueo' | 'arqueo_entregado'>('bloqueo');
  const [ticketArqueoReciente, setTicketArqueoReciente] = useState<TicketCierreResumen | null>(null);

  // Configuración del club y usuario activo en el menú lateral
  const [nombreClub, setNombreClub] = useState<string>('El Encuentro Tocano');
  const [usuarioActivo, setUsuarioActivo] = useState<UsuarioPersonal | null>(null);

  const bloquearTerminal = useCallback(() => {
    try {
      sessionStorage.setItem('billard_sesion_bloqueada', '1');
    } catch {
      // ignorar
    }
    setModalPinAbierto(true);
  }, []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('billard_sesion_bloqueada') === '1') {
        setModalPinAbierto(true);
      }
    } catch {
      // ignorar
    } finally {
      setVerificandoSesion(false);
    }

    fetchConfiguracion()
      .then((res) => {
        if (res.configuracion?.nombre_club) {
          setNombreClub(res.configuracion.nombre_club);
        }
        const activos = (res.usuarios || []).filter((u) => u.activo);
        if (activos.length > 0) {
          let guardadoId: string | null = null;
          try {
            guardadoId = sessionStorage.getItem('billard_usuario_activo_id');
          } catch {
            // ignorar
          }
          setUsuarioActivo((prev) => {
            const targetId = prev?.id || guardadoId;
            if (targetId) {
              const actualizado = activos.find((u) => u.id === targetId);
              if (actualizado) return actualizado;
            }
            return activos[0];
          });
        }
      })
      .catch(() => {
        // Silencioso si el backend aún está iniciando
      });
  }, []);

  useEffect(() => {
    if (!usuarioActivo || usuarioActivo.rol === 'admin' || !usuarioActivo.permisos) return;
    const modulos = usuarioActivo.permisos.modulos;
    if (modulos[moduloActivo] === false) {
      const orden: ModuloId[] = ['mesas', 'pedidos', 'jugadores', 'inventario', 'caja', 'torneos', 'reportes', 'configuracion'];
      const primeroPermitido = orden.find((m) => modulos[m] !== false);
      if (primeroPermitido) {
        setModuloActivo(primeroPermitido);
      }
    }
  }, [usuarioActivo, moduloActivo]);

  // Modal de notificación elegante (reemplaza alert nativo)
  const [modalNotificacion, setModalNotificacion] = useState<{ titulo: string; mensaje: string } | null>(null);

  useEffect(() => {
    if (!modalNotificacion) return;
    const timer = setTimeout(() => setModalNotificacion(null), 6000);
    return () => clearTimeout(timer);
  }, [modalNotificacion]);

  // Modal Apertura de Caja Obligatoria al iniciar sesión
  const [requiereAperturaCaja, setRequiereAperturaCaja] = useState<boolean>(false);
  const [baseInicialDia, setBaseInicialDia] = useState<number>(100000);
  const [abriendoCajaDia, setAbriendoCajaDia] = useState<boolean>(false);

  useEffect(() => {
    fetchTurnoActivo()
      .then((res) => {
        if (!res.turno) {
          setRequiereAperturaCaja(true);
          try {
            const guardado = sessionStorage.getItem('billard_arqueo_entregado');
            if (guardado) {
              setTicketArqueoReciente(JSON.parse(guardado));
              setModoPin('arqueo_entregado');
              setModalPinAbierto(true);
            }
          } catch {
            // ignorar
          }
        } else {
          try {
            sessionStorage.removeItem('billard_arqueo_entregado');
          } catch {
            // ignorar
          }
        }
      })
      .catch((err) => console.warn('No se pudo verificar turno activo (backend sin conexión):', err));
  }, []);

  const handleArqueoCompletado = useCallback((ticket: TicketCierreResumen) => {
    setDrawerPedidos(false);
    setTicketArqueoReciente(ticket);
    setModoPin('arqueo_entregado');
    setModalPinAbierto(true);
    setRequiereAperturaCaja(true);
    try {
      sessionStorage.setItem('billard_arqueo_entregado', JSON.stringify(ticket));
    } catch {
      // ignorar
    }
  }, []);

  const handleConfirmarAperturaDia = async () => {
    if (baseInicialDia < 0) return;
    try {
      setAbriendoCajaDia(true);
      await abrirTurnoCaja(Math.max(0, baseInicialDia));
      setRequiereAperturaCaja(false);
      setTicketArqueoReciente(null);
      setModoPin('bloqueo');
      try {
        sessionStorage.removeItem('billard_arqueo_entregado');
      } catch {
        // ignorar
      }
      await cargarDatos();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (e: any) {
      setModalNotificacion({
        titulo: 'Error al abrir turno',
        mensaje: e.message || 'No se pudo iniciar el turno de caja',
      });
    } finally {
      setAbriendoCajaDia(false);
    }
  };

  const alertasVistasRef = useRef<Set<string>>(new Set());
  const alertasInicializadasRef = useRef(false);

  // Desbloquear Web Audio API tras la primera interacción del usuario en la terminal
  useEffect(() => {
    window.addEventListener('pointerdown', desbloquearAudioTimbre, { passive: true });
    window.addEventListener('keydown', desbloquearAudioTimbre, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', desbloquearAudioTimbre);
      window.removeEventListener('keydown', desbloquearAudioTimbre);
    };
  }, []);

  const sesionActiva = Boolean(usuarioActivo) && !modalPinAbierto;

  const procesarAlertas = useCallback(
    (listaAlertas: Array<{ id: string; mensaje: string }>) => {
      setAlertas(listaAlertas);
      const hayNueva = listaAlertas.some((a) => !alertasVistasRef.current.has(a.id));
      alertasVistasRef.current = new Set(listaAlertas.map((a) => a.id));
      if (!sesionActiva) return;
      if (!alertasInicializadasRef.current) {
        alertasInicializadasRef.current = true;
        if (listaAlertas.length > 0) {
          tocarTimbreAlerta();
        }
      } else if (hayNueva) {
        tocarTimbreAlerta();
      }
    },
    [sesionActiva]
  );

  // Carga de datos
  const cargarDatos = useCallback(async () => {
    if (!sesionActiva) return;
    try {
      const [resMesas, resAlertas, resCats, resProds, resStats] = await Promise.all([
        fetchMesas(),
        fetchAlertasActivas(),
        fetchCategorias(),
        fetchProductos(undefined, false),
        fetchSidebarStats(),
      ]);

      setMesas(resMesas.mesas || []);
      procesarAlertas(resAlertas.alertas || []);
      setCategorias(resCats.categorias || []);
      setProductos(resProds.productos || []);
      if (resStats) {
        setStats(resStats);
        if (!resStats.caja_abierta) {
          setRequiereAperturaCaja(true);
        }
      }
    } catch (e) {
      console.warn('No se pudo sincronizar datos (backend sin conexión):', e);
    }
  }, [procesarAlertas]);

  useEffect(() => {
    if (!sesionActiva) {
      alertasInicializadasRef.current = false;
      return;
    }
    cargarDatos();
    const interval = setInterval(cargarDatos, 3000);
    // Polling rápido cada 1s solo para alertas para que el timbre suene casi al instante
    const intervalAlertas = setInterval(async () => {
      try {
        const resAlertas = await fetchAlertasActivas();
        procesarAlertas(resAlertas.alertas || []);
      } catch {
        // silencioso si el backend no responde
      }
    }, 1000);
    window.addEventListener('billard_chamo_pedidos_actualizados', cargarDatos);
    return () => {
      clearInterval(interval);
      clearInterval(intervalAlertas);
      window.removeEventListener('billard_chamo_pedidos_actualizados', cargarDatos);
    };
  }, [sesionActiva, cargarDatos, procesarAlertas]);

  // Manejadores de Mesas
  const handleAbrirMesa = async (mesaId: string, data: any) => {
    try {
      await abrirMesa(mesaId, data);
      await cargarDatos();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (err: any) {
      alert(err.message);
      throw err;
    }
  };

  const handleCerrarMesa = async (mesaId: string, metodoPago: string, deportista?: string) => {
    try {
      await cerrarMesa(mesaId, { metodo_pago: metodoPago, deportista });
      await cargarDatos();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (err: any) {
      alert(err.message);
      throw err;
    }
  };

  const handleToggleLuz = async (mesaId: string) => {
    try {
      await toggleLuzMesa(mesaId);
      await cargarDatos();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (err: any) {
      alert(err.message);
      throw err;
    }
  };

  const handleCarambola = async (jugadorId: string, delta: number) => {
    try {
      await actualizarPuntosJugador(jugadorId, delta);
      await cargarDatos();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  // Manejadores de Canasta / Pedido
  const handleAgregarACanasta = (prodId: string, cuenta: string = 'Mesa', jugadorId?: string) => {
    const prod = productos.find((p) => p.id === prodId);
    const itemKey = `${prodId}:::${cuenta}`;
    setCanasta((prev) => {
      const totalEnCanasta = Object.values(prev)
        .filter((i) => i.productoId === prodId)
        .reduce((acc, i) => acc + i.cantidad, 0);
      if (prod && totalEnCanasta >= prod.stock_actual) {
        return prev;
      }
      return {
        ...prev,
        [itemKey]: {
          productoId: prodId,
          cuenta,
          cantidad: (prev[itemKey]?.cantidad || 0) + 1,
          jugadorId,
        },
      };
    });
  };

  const handleQuitarDeCanasta = (itemKey: string) => {
    setCanasta((prev) => {
      const copy = { ...prev };
      if (!copy[itemKey]) return copy;
      if (copy[itemKey].cantidad > 1) {
        copy[itemKey] = {
          ...copy[itemKey],
          cantidad: copy[itemKey].cantidad - 1,
        };
      } else {
        delete copy[itemKey];
      }
      return copy;
    });
  };

  const handleEliminarItemCanasta = (itemKey: string) => {
    setCanasta((prev) => {
      const copy = { ...prev };
      delete copy[itemKey];
      return copy;
    });
  };

  const handleCambiarTitularCanasta = (nuevaCuenta: string) => {
    setCanasta((prev) => {
      const nueva: { [itemKey: string]: ItemPedidoCanasta } = {};
      for (const item of Object.values(prev)) {
        const newKey = `${item.productoId}:::${nuevaCuenta}`;
        if (nueva[newKey]) {
          nueva[newKey].cantidad += item.cantidad;
        } else {
          nueva[newKey] = {
            ...item,
            cuenta: nuevaCuenta,
          };
        }
      }
      return nueva;
    });
  };

  const handleEnviarPedido = async () => {
    const items = Object.values(canasta).map((item) => ({
      producto_id: item.productoId,
      cantidad: item.cantidad,
      nota: item.cuenta ? `Cuenta: ${item.cuenta}` : undefined,
      jugador_id: item.jugadorId,
    }));
    if (items.length === 0) return;

    try {
      await crearPedido({
        mesa_id: mesaPedidoSeleccionada || undefined,
        origen: mesaPedidoSeleccionada ? 'caja' : 'barra',
        items,
      });
      setCanasta({});
      setDrawerPedidos(false);
      await cargarDatos();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
      setModalNotificacion({
        titulo: '¡Pedido Enviado!',
        mensaje: 'La comanda fue cargada y despachada correctamente.',
      });
    } catch (err: any) {
      alert(err.message);
      throw err;
    }
  };

  const handleAtenderAlerta = async (alertaId: string) => {
    try {
      await atenderAlerta(alertaId);
      await cargarDatos();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('billard_chamo_pedidos_actualizados'));
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  if (verificandoSesion) {
    return <div className="w-screen h-screen bg-[#F8FAFC]" />;
  }

  return (
    <div className="w-screen h-screen m-0 p-0 flex flex-row overflow-hidden bg-transparent">
      {/* 1. Menú lateral izquierdo con el diseño exacto de Billar Club */}
      <Sidebar
        moduloActivo={moduloActivo}
        onCambiarModulo={setModuloActivo}
        stats={stats}
        onBloquearTerminal={bloquearTerminal}
        nombreClub={nombreClub}
        usuarioActivo={usuarioActivo}
      />

      {/* 2. Área Principal de Contenido */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent">
        {/* Cabecera Superior limpia con título del módulo y acciones */}
        <Topbar
          moduloActivo={moduloActivo}
          onCambiarModulo={setModuloActivo}
          alertas={alertas}
          onAtenderAlerta={handleAtenderAlerta}
          onVentaMesa={() => {
            const primeraEnJuego = mesas.find((m) => m.estado === 'en_juego') || mesas[0];
            setMesaPedidoSeleccionada(primeraEnJuego ? primeraEnJuego.id : '');
            setDrawerPedidos(true);
          }}
          onVentaBarra={() => {
            setMesaPedidoSeleccionada('');
            setDrawerPedidos(true);
          }}
          onBloquearTerminal={bloquearTerminal}
          cajaAbierta={stats.caja_abierta}
        />

        {/* Vista Activa Dinámica con scroll vertical habilitado (mantiene las vistas montadas para cambio instantáneo) */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 h-[calc(100vh-65px)]">
          <div className={moduloActivo === 'mesas' ? 'block h-full' : 'hidden'}>
            <ViewMesas
              mesas={mesas}
              onAbrirMesa={handleAbrirMesa}
              onCerrarMesa={handleCerrarMesa}
              onAbrirPedidoMesa={(mesaId) => {
                setMesaPedidoSeleccionada(mesaId);
                setDrawerPedidos(true);
              }}
            />
          </div>

          <div className={moduloActivo === 'pedidos' ? 'block h-full' : 'hidden'}>
            <ViewPedidos />
          </div>
          <div className={moduloActivo === 'jugadores' ? 'block h-full' : 'hidden'}>
            <ViewJugadores />
          </div>
          <div className={moduloActivo === 'inventario' ? 'block h-full' : 'hidden'}>
            <ViewInventario />
          </div>
          <div className={moduloActivo === 'caja' ? 'block h-full' : 'hidden'}>
            <ViewCaja
              activo={moduloActivo === 'caja'}
              onIrAModulo={setModuloActivo}
              onArqueoCompletado={handleArqueoCompletado}
            />
          </div>
          <div className={moduloActivo === 'torneos' ? 'block h-full' : 'hidden'}>
            <ViewTorneos />
          </div>
          <div className={moduloActivo === 'reportes' ? 'block h-full' : 'hidden'}>
            <ViewReportes activo={moduloActivo === 'reportes'} />
          </div>
          <div className={moduloActivo === 'configuracion' ? 'block h-full' : 'hidden'}>
            <ViewConfiguracion
              activo={moduloActivo === 'configuracion'}
              onConfiguracionActualizada={({ nombreClub: nuevoNombre, usuarios: listaUsuarios }) => {
                if (nuevoNombre) setNombreClub(nuevoNombre);
                if (listaUsuarios && listaUsuarios.length > 0) {
                  setUsuarioActivo((prev) => {
                    if (prev) {
                      const actualizado = listaUsuarios.find((u) => u.id === prev.id);
                      if (actualizado) return actualizado;
                    }
                    return listaUsuarios.find((u) => u.activo) || listaUsuarios[0];
                  });
                }
                cargarDatos();
              }}
            />
          </div>
        </main>
      </div>

      {/* 3. Drawer Lateral de Pedidos */}
      <DrawerPedidos
        abierto={drawerPedidos}
        onCerrar={() => setDrawerPedidos(false)}
        mesas={mesas}
        categorias={categorias}
        productos={productos}
        mesaSeleccionada={mesaPedidoSeleccionada}
        onSeleccionarMesa={setMesaPedidoSeleccionada}
        categoriaSeleccionada={categoriaSeleccionada}
        onSeleccionarCategoria={setCategoriaSeleccionada}
        canasta={canasta}
        onAgregarACanasta={handleAgregarACanasta}
        onQuitarDeCanasta={handleQuitarDeCanasta}
        onEliminarItemCanasta={handleEliminarItemCanasta}
        onCambiarTitularCanasta={handleCambiarTitularCanasta}
        onEnviarPedido={handleEnviarPedido}
      />

      {/* 4. Modal PIN de Bloqueo / Cierre de Sesión por Arqueo */}
      <ModalPIN
        abierto={modalPinAbierto}
        modo={modoPin}
        ticketCierre={ticketArqueoReciente}
        onExito={(usuarioValidado) => {
          if (usuarioValidado) {
            setUsuarioActivo(usuarioValidado);
            try {
              sessionStorage.setItem('billard_usuario_activo_id', usuarioValidado.id);
            } catch {
              // ignorar
            }
          }
          setModalPinAbierto(false);
          setModoPin('bloqueo');
          setTicketArqueoReciente(null);
          try {
            sessionStorage.removeItem('billard_sesion_bloqueada');
            sessionStorage.removeItem('billard_arqueo_entregado');
          } catch {
            // ignorar
          }
        }}
      />

      {/* Modal de Confirmación / Notificación */}
      {modalNotificacion && (
        <div
          onClick={() => setModalNotificacion(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150 cursor-pointer font-['Urbanist',sans-serif]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-6 border border-slate-300 shadow-2xl text-center cursor-default"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#184A35] text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-[#184A35]/20">
              <svg className="w-6 h-6 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2.8" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h4 className="font-black text-lg text-[#28353E]">{modalNotificacion.titulo}</h4>
            <p className="text-xs font-semibold text-slate-500 mt-1">{modalNotificacion.mensaje}</p>
            <button
              type="button"
              onClick={() => setModalNotificacion(null)}
              className="w-full mt-5 py-2.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs cursor-pointer transition-all"
            >
              Aceptar
            </button>
          </div>
        </div>
      )}

      {/* 5. Modal Obligatorio de Apertura de Caja (Bloquea toda operación cuando no hay turno activo) */}
      {requiereAperturaCaja && !modalPinAbierto && (
        <div
          className="overlay show"
          style={{
            zIndex: 80,
            background: 'rgba(20, 28, 34, 0.82)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div className="modal" style={{ width: 'min(480px, 95vw)' }}>
            <div className="m-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '11px',
                    background: '#184A35',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                  </svg>
                </div>
                <div>
                  <div className="m-title">Apertura de Nuevo Turno de Caja</div>
                  <div className="m-sub">
                    La caja está cerrada. Debes abrir turno para habilitar mesas y ventas.
                  </div>
                </div>
              </div>
              <span
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: '#FEF2F2',
                  border: '1px solid #FECDD3',
                  color: '#BE123C',
                  fontSize: '10px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  flexShrink: 0,
                }}
              >
                Caja Cerrada
              </span>
            </div>

            <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <span className="f-label">Base Inicial en Efectivo Físico (COP)</span>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span
                    style={{
                      position: 'absolute',
                      left: '14px',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 900,
                      fontSize: '18px',
                      color: '#64748B',
                    }}
                  >
                    $
                  </span>
                  <input
                    type="number"
                    min={0}
                    onKeyDown={(e) => {
                      if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
                    }}
                    value={baseInicialDia || ''}
                    onChange={(e) => setBaseInicialDia(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="100000"
                    className="f-input"
                    style={{
                      paddingLeft: '32px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '20px',
                      fontWeight: 900,
                    }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                  {[50000, 100000, 200000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBaseInicialDia(preset)}
                      style={{
                        flex: 1,
                        padding: '8px 10px',
                        borderRadius: '10px',
                        border: baseInicialDia === preset ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                        background: baseInicialDia === preset ? '#184A35' : '#fff',
                        color: baseInicialDia === preset ? '#fff' : '#28353E',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      ${preset.toLocaleString('es-CO')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setModoPin('bloqueo');
                  setModalPinAbierto(true);
                }}
              >
                Bloquear Terminal
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={handleConfirmarAperturaDia}
                disabled={abriendoCajaDia || baseInicialDia < 0}
              >
                {abriendoCajaDia ? 'Iniciando Turno...' : 'Confirmar Base e Iniciar Turno'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
