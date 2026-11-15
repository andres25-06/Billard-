'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Clock,
  Beer,
  Calendar,
  Download,
  Banknote,
  Smartphone,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Printer,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  History,
  FileSpreadsheet,
} from 'lucide-react';
import { fetchReportesResumen, fetchTodosCierresCaja } from '@/lib/api';
import CalendarioSelector from '@/components/ui/CalendarioSelector';

type Periodo = 'hoy' | 'semana' | 'mes' | 'personalizado';

interface PuntoGrafica {
  label: string;
  mesas: number;
  barra: number;
}

interface CierreCajaItem {
  id: string;
  turno_uuid: string;
  fecha_cierre: string;
  fecha_apertura: string;
  cajero: string;
  baseInicial: number;
  ventasMesas: number;
  ventasBarra: number;
  efectivo: number;
  transferencias: number;
  egresos: number;
  esperado: number;
  contado: number;
  diferencia: number;
  observaciones?: string;
}

interface ResumenReportes {
  rango: {
    inicio: string;
    fin: string;
    periodo: string;
  };
  kpis: {
    facturacion_total: number;
    variacion_pct: number;
    horas_juego: number;
    promedio_horas_dia: number;
    ingresos_mesas: number;
    ingresos_barra: number;
    porcentaje_barra: number;
  };
  metodos_pago: {
    efectivo: number;
    transferencias: number;
    tarjetas: number;
    total: number;
  };
  grafica: PuntoGrafica[];
  cierres: CierreCajaItem[];
  cierres_rango?: CierreCajaItem[];
  total_cierres?: number;
}

interface ViewReportesProps {
  activo?: boolean;
}

const NOMBRES_MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const NOMBRES_MESES_LARGO = [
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

const toLocalISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function ViewReportes({ activo = true }: ViewReportesProps) {
  const hoy = new Date();
  const hoyLocalISO = toLocalISO(hoy);
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const [rangoAbierto, setRangoAbierto] = useState<boolean>(false);
  const [agrupacionRango, setAgrupacionRango] = useState<'dias' | 'meses'>('dias');
  const [calMesIdx, setCalMesIdx] = useState<number>(hoy.getMonth());
  const [calAnio, setCalAnio] = useState<number>(hoy.getFullYear());
  const [diaInicio, setDiaInicio] = useState<number>(1);
  const [diaFin, setDiaFin] = useState<number | null>(hoy.getDate());
  const [mesInicioIdx, setMesInicioIdx] = useState<number>(Math.max(0, hoy.getMonth() - 3));
  const [mesFinIdx, setMesFinIdx] = useState<number | null>(hoy.getMonth());

  const [resumen, setResumen] = useState<ResumenReportes | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [turnoDetalle, setTurnoDetalle] = useState<CierreCajaItem | null>(null);
  const [modalCierresAbierto, setModalCierresAbierto] = useState<boolean>(false);
  const [todosCierres, setTodosCierres] = useState<CierreCajaItem[]>([]);
  const [cargandoCierres, setCargandoCierres] = useState<boolean>(false);
  const [busquedaCierres, setBusquedaCierres] = useState<string>('');
  const [filtroEstadoCierres, setFiltroEstadoCierres] = useState<'todos' | 'cuadrados' | 'descuadre'>('todos');

  // Modal Previsualización y Exportación CSV
  const [modalExportarAbierto, setModalExportarAbierto] = useState<boolean>(false);
  const [exportAgrupacion, setExportAgrupacion] = useState<'dias' | 'semanas' | 'meses' | 'anios'>('dias');
  const [exportDesde, setExportDesde] = useState<string>(hoy.toISOString().slice(0, 10));
  const [exportHasta, setExportHasta] = useState<string>(hoy.toISOString().slice(0, 10));
  const [exportPreview, setExportPreview] = useState<ResumenReportes | null>(null);
  const [cargandoExportPreview, setCargandoExportPreview] = useState<boolean>(false);

  const rangoRef = useRef<HTMLDivElement>(null);

  const cargarPreviewExportacion = useCallback(
    async (desde: string, hasta: string, agrup: 'dias' | 'semanas' | 'meses' | 'anios') => {
      if (!desde || !hasta) return;
      setCargandoExportPreview(true);
      try {
        const data = await fetchReportesResumen({
          periodo: 'personalizado',
          fecha_inicio: desde,
          fecha_fin: hasta,
          agrupacion: agrup,
        });
        setExportPreview(data);
      } catch (e) {
        console.error('Error cargando previsualización CSV:', e);
      } finally {
        setCargandoExportPreview(false);
      }
    },
    []
  );

  const handleAbrirModalExportar = () => {
    const ini = resumen?.rango?.inicio || toLocalISO(hoy);
    const fin = resumen?.rango?.fin || toLocalISO(hoy);
    setExportDesde(ini);
    setExportHasta(fin);
    setExportAgrupacion('dias');
    setModalExportarAbierto(true);
  };

  useEffect(() => {
    if (!modalExportarAbierto) return;
    cargarPreviewExportacion(exportDesde, exportHasta, exportAgrupacion);
  }, [modalExportarAbierto, exportDesde, exportHasta, exportAgrupacion, cargarPreviewExportacion]);

  const handleAbrirTodosCierres = async () => {
    setModalCierresAbierto(true);
    setCargandoCierres(true);
    try {
      const data = await fetchTodosCierresCaja();
      setTodosCierres(data.cierres || []);
    } catch (e) {
      console.error('Error cargando todos los cierres:', e);
      setTodosCierres(resumen?.cierres || []);
    } finally {
      setCargandoCierres(false);
    }
  };

  useEffect(() => {
    const handleClickAfuera = (e: MouseEvent) => {
      if (rangoRef.current && !rangoRef.current.contains(e.target as Node)) {
        setRangoAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickAfuera);
    return () => document.removeEventListener('mousedown', handleClickAfuera);
  }, []);

  const calcularFechasPersonalizadas = useCallback(() => {
    if (agrupacionRango === 'meses') {
      const mIni = mesInicioIdx;
      const mFin = mesFinIdx ?? mesInicioIdx;
      const fIni = `${calAnio}-${String(mIni + 1).padStart(2, '0')}-01`;
      const ultimoDia = new Date(calAnio, mFin + 1, 0).getDate();
      const fFin = `${calAnio}-${String(mFin + 1).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;
      return { fecha_inicio: fIni, fecha_fin: fFin };
    }
    const maxDiasMes = new Date(calAnio, calMesIdx + 1, 0).getDate();
    const dIni = Math.min(diaInicio, maxDiasMes);
    const dFin = Math.min(diaFin ?? diaInicio, maxDiasMes);
    const fIni = `${calAnio}-${String(calMesIdx + 1).padStart(2, '0')}-${String(dIni).padStart(2, '0')}`;
    const fFin = `${calAnio}-${String(calMesIdx + 1).padStart(2, '0')}-${String(dFin).padStart(2, '0')}`;
    return { fecha_inicio: fIni, fecha_fin: fFin };
  }, [agrupacionRango, calAnio, calMesIdx, diaInicio, diaFin, mesInicioIdx, mesFinIdx]);

  const cargarReportes = useCallback(async () => {
    try {
      setCargando(true);
      const custom = periodo === 'personalizado' ? calcularFechasPersonalizadas() : {};
      const data = await fetchReportesResumen({
        periodo,
        agrupacion: agrupacionRango,
        ...custom,
      });
      setResumen(data);
    } catch (e) {
      console.error('Error cargando reportes:', e);
    } finally {
      setCargando(false);
    }
  }, [periodo, agrupacionRango, calcularFechasPersonalizadas]);

  useEffect(() => {
    cargarReportes();
  }, [cargarReportes]);

  useEffect(() => {
    if (activo) {
      cargarReportes();
    }
  }, [activo, cargarReportes]);

  useEffect(() => {
    const handler = () => cargarReportes();
    window.addEventListener('billard_chamo_pedidos_actualizados', handler);
    return () => window.removeEventListener('billard_chamo_pedidos_actualizados', handler);
  }, [cargarReportes]);

  const diasEnMes = new Date(calAnio, calMesIdx + 1, 0).getDate();

  const handleClickDia = (dia: number) => {
    if (diaFin !== null || dia < diaInicio) {
      setDiaInicio(dia);
      setDiaFin(null);
    } else {
      setDiaFin(dia);
    }
  };

  const handleClickMes = (idx: number) => {
    if (mesFinIdx !== null || idx < mesInicioIdx) {
      setMesInicioIdx(idx);
      setMesFinIdx(null);
    } else {
      setMesFinIdx(idx);
    }
  };

  const formatearCOP = (val: number) => '$' + Math.round(val || 0).toLocaleString('es-CO');

  const formatearFechaCorta = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }) +
      ' · ' +
      d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatearHoraCorta = (iso: string) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatearFechaTablaExport = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }) + ' ' + d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  };

  const handleExportarCSV = () => {
    const fuente = exportPreview || resumen;
    if (!fuente) return;
    const nombreAgrup =
      exportAgrupacion === 'dias'
        ? 'Por Días'
        : exportAgrupacion === 'semanas'
        ? 'Por Semanas'
        : exportAgrupacion === 'meses'
        ? 'Por Meses'
        : 'Por Años';
    const cierresExport = fuente.cierres_rango ?? fuente.cierres;

    const limpiar = (txt: string) => String(txt || '').replace(/[;\r\n]+/g, ' ').trim();
    const lineas: string[] = [];
    lineas.push('sep=;');
    lineas.push('CLUB DE BILLAR & CAFÉ BAR EL ENCUENTRO TOCANO;;;');
    lineas.push(`Reporte Financiero (${nombreAgrup});Desde ${fuente.rango.inicio};Hasta ${fuente.rango.fin};`);
    lineas.push('');
    lineas.push('1. RESUMEN GENERAL;;;');
    lineas.push('Indicador;Valor;;');
    lineas.push(`Facturación Total;${formatearCOP(fuente.kpis.facturacion_total)};;`);
    lineas.push(`Ingresos Mesas;${formatearCOP(fuente.kpis.ingresos_mesas)};;`);
    lineas.push(`Ingresos Barra;${formatearCOP(fuente.kpis.ingresos_barra)};;`);
    lineas.push(`Horas de Juego;${fuente.kpis.horas_juego} h;;`);
    lineas.push('');
    lineas.push('2. RECAUDO POR MÉTODO DE PAGO;;;');
    lineas.push('Método de Pago;Total Recaudado;;');
    lineas.push(`Efectivo;${formatearCOP(fuente.metodos_pago.efectivo)};;`);
    lineas.push(`Nequi / Transferencias;${formatearCOP(fuente.metodos_pago.transferencias)};;`);
    lineas.push(`Datáfono / Tarjetas;${formatearCOP(fuente.metodos_pago.tarjetas)};;`);
    lineas.push('');
    lineas.push(`3. DETALLE DE INGRESOS (${nombreAgrup.toUpperCase()});;;`);
    lineas.push('Período;Mesas;Barra;Total');
    fuente.grafica.forEach((g) => {
      lineas.push(
        `${limpiar(g.label)};${formatearCOP(g.mesas)};${formatearCOP(g.barra)};${formatearCOP(g.mesas + g.barra)}`
      );
    });
    lineas.push('');
    lineas.push('4. CIERRES DE CAJA Y ARQUEOS EN EL RANGO;;;');
    lineas.push(
      'Turno;Cajero;Apertura;Cierre;Base Inicial;Efectivo;Transferencias;Egresos;Esperado;Contado;Diferencia;Observaciones'
    );
    cierresExport.forEach((c) => {
      lineas.push(
        [
          c.id,
          limpiar(c.cajero),
          formatearFechaTablaExport(c.fecha_apertura),
          formatearFechaTablaExport(c.fecha_cierre),
          formatearCOP(c.baseInicial),
          formatearCOP(c.efectivo),
          formatearCOP(c.transferencias),
          formatearCOP(c.egresos),
          formatearCOP(c.esperado),
          formatearCOP(c.contado),
          c.diferencia === 0 ? '$0 (Cuadrada)' : formatearCOP(c.diferencia),
          limpiar(c.observaciones || 'Sin novedades'),
        ].join(';')
      );
    });

    const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-tocano-${exportAgrupacion}-${fuente.rango.inicio}-a-${fuente.rango.fin}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportarExcel = () => {
    const fuente = exportPreview || resumen;
    if (!fuente) return;
    const nombreAgrup =
      exportAgrupacion === 'dias'
        ? 'Por Días'
        : exportAgrupacion === 'semanas'
        ? 'Por Semanas'
        : exportAgrupacion === 'meses'
        ? 'Por Meses'
        : 'Por Años';
    const cierresExport = fuente.cierres_rango ?? fuente.cierres;

    const filasSerie = fuente.grafica
      .map(
        (g, idx) => `
      <tr style="background:${idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC'};">
        <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;color:#28353E;">${g.label}</td>
        <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;color:#28353E;">${formatearCOP(g.mesas)}</td>
        <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;color:#28353E;">${formatearCOP(g.barra)}</td>
        <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:800;color:#184A35;">${formatearCOP(g.mesas + g.barra)}</td>
      </tr>`
      )
      .join('');

    const filasCierres = cierresExport.length
      ? cierresExport
          .map((c, idx) => {
            const colorDif = c.diferencia === 0 ? '#15803D' : c.diferencia > 0 ? '#1D4ED8' : '#BE123C';
            const txtDif =
              c.diferencia === 0
                ? 'Cuadrada ($0)'
                : `${c.diferencia > 0 ? '+' : ''}${formatearCOP(c.diferencia)}`;
            return `
          <tr style="background:${idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC'};">
            <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:800;color:#28353E;">${c.id}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;color:#28353E;">${c.cajero}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;color:#475569;">${formatearFechaTablaExport(c.fecha_apertura)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;color:#475569;">${formatearFechaTablaExport(c.fecha_cierre)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;">${formatearCOP(c.baseInicial)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;color:#15803D;">${formatearCOP(c.efectivo)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;color:#6D28D9;">${formatearCOP(c.transferencias)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;color:#BE123C;">-${formatearCOP(c.egresos)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:700;">${formatearCOP(c.esperado)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:800;">${formatearCOP(c.contado)}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:800;color:${colorDif};">${txtDif}</td>
            <td style="padding:7px 10px;border:1px solid #CBD5E1;color:#475569;">${c.observaciones || 'Sin novedades'}</td>
          </tr>`;
          })
          .join('')
      : `<tr><td colspan="12" style="padding:10px;border:1px solid #CBD5E1;text-align:center;color:#64748B;">Sin cierres de caja en este rango</td></tr>`;

    const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body style="font-family:Calibri,Arial,sans-serif;color:#28353E;">
  <table style="border-collapse:collapse;width:100%;">
    <tr>
      <td colspan="12" style="background:#184A35;color:#FFFFFF;font-size:16px;font-weight:800;padding:12px 14px;">
        CLUB DE BILLAR &amp; CAFÉ BAR EL ENCUENTRO TOCANO · REPORTE FINANCIERO
      </td>
    </tr>
    <tr>
      <td colspan="12" style="background:#EDF2F7;color:#28353E;font-size:12px;font-weight:700;padding:8px 14px;border-bottom:2px solid #CBD5E1;">
        Rango: ${fuente.rango.inicio} al ${fuente.rango.fin} &nbsp;|&nbsp; Agrupación: ${nombreAgrup}
      </td>
    </tr>
    <tr><td colspan="12" style="height:12px;"></td></tr>
    <tr>
      <td colspan="2" style="background:#28353E;color:#FFFFFF;font-weight:800;padding:8px 10px;border:1px solid #28353E;">RESUMEN GENERAL</td>
      <td colspan="2" style="background:#28353E;color:#FFFFFF;font-weight:800;padding:8px 10px;border:1px solid #28353E;">RECAUDO POR MÉTODO</td>
    </tr>
    <tr>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Facturación Total</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:800;color:#184A35;">${formatearCOP(fuente.kpis.facturacion_total)}</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Efectivo</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:800;color:#15803D;">${formatearCOP(fuente.metodos_pago.efectivo)}</td>
    </tr>
    <tr>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Ingresos Mesas</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;">${formatearCOP(fuente.kpis.ingresos_mesas)}</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Nequi / Transferencias</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:800;color:#6D28D9;">${formatearCOP(fuente.metodos_pago.transferencias)}</td>
    </tr>
    <tr>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Ingresos Barra</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;">${formatearCOP(fuente.kpis.ingresos_barra)}</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Datáfono / Tarjetas</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;">${formatearCOP(fuente.metodos_pago.tarjetas)}</td>
    </tr>
    <tr>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Horas de Juego</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;">${fuente.kpis.horas_juego} h</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;font-weight:700;">Total Recaudado</td>
      <td style="padding:7px 10px;border:1px solid #CBD5E1;text-align:right;font-weight:800;color:#184A35;">${formatearCOP(fuente.metodos_pago.total)}</td>
    </tr>
    <tr><td colspan="12" style="height:14px;"></td></tr>
    <tr>
      <td colspan="4" style="background:#184A35;color:#FFFFFF;font-weight:800;padding:8px 10px;">DETALLE DE INGRESOS (${nombreAgrup.toUpperCase()})</td>
    </tr>
    <tr style="background:#28353E;color:#FFFFFF;font-weight:800;">
      <td style="padding:7px 10px;border:1px solid #28353E;">Período</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Mesas</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Barra</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Total</td>
    </tr>
    ${filasSerie}
    <tr><td colspan="12" style="height:14px;"></td></tr>
    <tr>
      <td colspan="12" style="background:#184A35;color:#FFFFFF;font-weight:800;padding:8px 10px;">CIERRES DE CAJA Y ARQUEOS EN EL RANGO</td>
    </tr>
    <tr style="background:#28353E;color:#FFFFFF;font-weight:800;">
      <td style="padding:7px 10px;border:1px solid #28353E;">Turno</td>
      <td style="padding:7px 10px;border:1px solid #28353E;">Cajero</td>
      <td style="padding:7px 10px;border:1px solid #28353E;">Apertura</td>
      <td style="padding:7px 10px;border:1px solid #28353E;">Cierre</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Base Inicial</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Efectivo</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Transf.</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Egresos</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Esperado</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Contado</td>
      <td style="padding:7px 10px;border:1px solid #28353E;text-align:right;">Diferencia</td>
      <td style="padding:7px 10px;border:1px solid #28353E;">Observaciones</td>
    </tr>
    ${filasCierres}
  </table>
</body>
</html>`;

    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-tocano-${exportAgrupacion}-${fuente.rango.inicio}-a-${fuente.rango.fin}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const datosActuales: PuntoGrafica[] = resumen?.grafica || [];
  const maxValor = Math.max(...datosActuales.map((d) => d.mesas + d.barra), 10000);

  const formatearEjeY = (val: number) => {
    if (val === 0) return '$0';
    if (val >= 1000000) return `$${(val / 1000000).toFixed(1).replace('.0', '')}M`;
    if (val >= 1000) return `$${Math.round(val / 1000)}k`;
    return `$${Math.round(val)}`;
  };

  const ticksEjeY = [1, 0.75, 0.5, 0.25, 0].map((factor) => Math.round(maxValor * factor));

  const kpis = resumen?.kpis || {
    facturacion_total: 0,
    variacion_pct: 0,
    horas_juego: 0,
    promedio_horas_dia: 0,
    ingresos_mesas: 0,
    ingresos_barra: 0,
    porcentaje_barra: 0,
  };

  const metodos = resumen?.metodos_pago || {
    efectivo: 0,
    transferencias: 0,
    tarjetas: 0,
    total: 0,
  };

  const pctEfectivo = metodos.total > 0 ? Math.round((metodos.efectivo / metodos.total) * 100) : 0;
  const pctTransf = metodos.total > 0 ? Math.round((metodos.transferencias / metodos.total) * 100) : 0;
  const pctTarjetas = metodos.total > 0 ? Math.max(0, 100 - pctEfectivo - pctTransf) : 0;

  const cierres = resumen?.cierres || [];

  return (
    <div className="w-full h-full flex flex-col gap-3 font-['Urbanist',sans-serif] select-none overflow-hidden">
      {/* 1. Barra Superior de Filtros y Exportación */}
      <div className="bg-white px-5 py-3 rounded-2xl border border-slate-300 shadow-xs flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#28353E] text-white flex items-center justify-center shadow-xs">
            <BarChart3 className="w-5 h-5 text-[#AAC7D5]" />
          </div>
          <div>
            <h3 className="font-black text-base text-[#28353E] leading-none">
              Reportes & Analítica del Club
            </h3>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">
              {resumen
                ? `Datos reales del ${resumen.rango.inicio} al ${resumen.rango.fin}`
                : 'Consolidado real de mesas, barra y auditoría de arqueos'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 relative" ref={rangoRef}>
          {/* Selector de Período */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            {[
              { id: 'hoy', label: 'Hoy' },
              { id: 'semana', label: 'Esta Semana' },
              { id: 'mes', label: 'Este Mes' },
              { id: 'personalizado', label: 'Rango' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  const p = item.id as Periodo;
                  if (p === 'personalizado') {
                    if (periodo === 'personalizado') {
                      setRangoAbierto((prev) => !prev);
                    } else {
                      setPeriodo('personalizado');
                      setRangoAbierto(true);
                    }
                  } else {
                    setPeriodo(p);
                    setRangoAbierto(false);
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  periodo === item.id
                    ? 'bg-[#28353E] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={cargarReportes}
            title="Actualizar reportes"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleAbrirModalExportar}
            disabled={!resumen}
            className="px-3.5 py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          {/* Popover Flotante de Calendario Visual */}
          {periodo === 'personalizado' && rangoAbierto && (
            <div className="absolute right-0 top-12 z-40 w-[290px] bg-white rounded-2xl p-3.5 border border-slate-300 shadow-2xl flex flex-col gap-3 animate-in fade-in duration-150">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <span className="font-black text-xs text-[#28353E] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#184A35]" />
                  Rango
                </span>
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setAgrupacionRango('dias')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      agrupacionRango === 'dias'
                        ? 'bg-[#28353E] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Días
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgrupacionRango('meses')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      agrupacionRango === 'meses'
                        ? 'bg-[#28353E] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Meses
                  </button>
                </div>
              </div>

              {agrupacionRango === 'dias' ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => setCalMesIdx((m) => (m === 0 ? 11 : m - 1))}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-black text-xs text-[#28353E]">
                      {NOMBRES_MESES_LARGO[calMesIdx]} {calAnio}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCalMesIdx((m) => (m === 11 ? 0 : m + 1))}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div
                    className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}
                  >
                    {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>

                  <div
                    className="grid grid-cols-7 gap-1 text-xs"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}
                  >
                    {Array.from({ length: diasEnMes }, (_, i) => i + 1).map((dia) => {
                      const esInicio = dia === diaInicio;
                      const esFin = dia === diaFin;
                      const enRango = diaFin !== null && dia > diaInicio && dia < diaFin;
                      return (
                        <button
                          key={dia}
                          type="button"
                          onClick={() => handleClickDia(dia)}
                          className={`h-7 rounded-lg font-mono text-[11px] font-bold transition-all cursor-pointer ${
                            esInicio || esFin
                              ? 'bg-[#184A35] text-white font-black shadow-xs'
                              : enRango
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          {dia}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-center font-semibold text-slate-500">
                    {diaFin !== null
                      ? `Del ${diaInicio} al ${diaFin} de ${NOMBRES_MESES[calMesIdx]}`
                      : `Inicio: ${diaInicio} de ${NOMBRES_MESES[calMesIdx]} (elige fin)`}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => setCalAnio((a) => a - 1)}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-black text-xs text-[#28353E]">{calAnio}</span>
                    <button
                      type="button"
                      onClick={() => setCalAnio((a) => a + 1)}
                      className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div
                    className="grid grid-cols-3 gap-1.5 text-xs"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
                  >
                    {NOMBRES_MESES.map((mes, idx) => {
                      const esInicio = idx === mesInicioIdx;
                      const esFin = idx === mesFinIdx;
                      const enRango = mesFinIdx !== null && idx > mesInicioIdx && idx < mesFinIdx;
                      return (
                        <button
                          key={mes}
                          type="button"
                          onClick={() => handleClickMes(idx)}
                          className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            esInicio || esFin
                              ? 'bg-[#184A35] text-white font-black shadow-xs'
                              : enRango
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          {mes}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-center font-semibold text-slate-500">
                    {mesFinIdx !== null
                      ? `De ${NOMBRES_MESES[mesInicioIdx]} a ${NOMBRES_MESES[mesFinIdx]} ${calAnio}`
                      : `Inicio: ${NOMBRES_MESES[mesInicioIdx]} (elige mes fin)`}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setRangoAbierto(false);
                  cargarReportes();
                }}
                className="w-full py-2 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white font-black text-xs cursor-pointer transition-all"
              >
                Aplicar Rango
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Fila de 3 Tarjetas KPI */}
      <div
        className="grid grid-cols-3 gap-3 shrink-0"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
      >
        <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-black uppercase tracking-wider">Facturación Total</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2">
            <span className="font-mono font-black text-2xl text-[#28353E]">
              {formatearCOP(kpis.facturacion_total)}
            </span>
            <p
              className={`text-[10.5px] font-bold mt-0.5 flex items-center gap-1 ${
                kpis.variacion_pct >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {kpis.variacion_pct >= 0 ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              {kpis.variacion_pct >= 0 ? '+' : ''}
              {kpis.variacion_pct}% vs período anterior
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-black uppercase tracking-wider">Horas de Juego</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2">
            <span className="font-mono font-black text-2xl text-[#28353E]">
              {kpis.horas_juego} h
            </span>
            <p className="text-[10.5px] font-semibold text-slate-400 mt-0.5">
              Promedio {kpis.promedio_horas_dia} h / día · {formatearCOP(kpis.ingresos_mesas)}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-black uppercase tracking-wider">Consumo en Barra</span>
            <Beer className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2">
            <span className="font-mono font-black text-2xl text-[#28353E]">
              {formatearCOP(kpis.ingresos_barra)}
            </span>
            <p className="text-[10.5px] font-semibold text-slate-400 mt-0.5">
              {kpis.porcentaje_barra}% del ingreso total del club
            </p>
          </div>
        </div>
      </div>

      {/* 3. Cuerpo Central: Gráfico de Barras + Desglose */}
      <div className="flex-1 flex gap-3 min-h-0 overflow-hidden">
        {/* Izquierda: Gráfico Comparativo Mesas vs Barra */}
        <div className="flex-1 bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 shrink-0">
            <div>
              <h4 className="font-black text-sm text-[#28353E]">
                Ingresos: Mesas vs. Barra
              </h4>
              <p className="text-[11px] font-semibold text-slate-400">
                Distribución por origen de venta en el período seleccionado
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#184A35]" /> Mesas ({formatearCOP(kpis.ingresos_mesas)})
              </span>
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#45576D]" /> Barra ({formatearCOP(kpis.ingresos_barra)})
              </span>
            </div>
          </div>

          <div className="flex-1 flex gap-3 pt-4 pb-1 px-1 min-h-0">
            {/* Eje Y */}
            <div className="flex flex-col justify-between items-end pr-2 pb-6 text-[10px] font-mono font-bold text-slate-400 shrink-0 select-none">
              {ticksEjeY.map((tick, idx) => (
                <span key={idx}>{formatearEjeY(tick)}</span>
              ))}
            </div>

            {/* Área de Barras */}
            <div className="flex-1 relative flex items-end justify-between gap-2 pb-6 min-h-0">
              <div className="absolute inset-0 bottom-6 flex flex-col justify-between pointer-events-none">
                {ticksEjeY.map((_, idx) => (
                  <div key={idx} className="w-full border-b border-dashed border-slate-200/80" />
                ))}
              </div>

              {datosActuales.length === 0 ? (
                <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-slate-400 z-10">
                  Sin ventas registradas en este período.
                </div>
              ) : (
                datosActuales.map((d) => {
                  const total = d.mesas + d.barra;
                  const pctMesas = total > 0 ? Math.max(2, Math.round((d.mesas / maxValor) * 100)) : 0;
                  const pctBarra = total > 0 ? Math.max(2, Math.round((d.barra / maxValor) * 100)) : 0;
                  return (
                    <div
                      key={d.label}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group relative z-10 min-w-0"
                    >
                      <span className="font-mono text-[10px] font-bold text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        {formatearEjeY(total)}
                      </span>
                      <div className="w-full max-w-[44px] flex-1 flex flex-col justify-end gap-0.5">
                        {d.barra > 0 && (
                          <div
                            style={{ height: `${pctBarra}%` }}
                            className="w-full bg-[#45576D] rounded-t-md transition-all group-hover:brightness-110"
                            title={`Barra: ${formatearCOP(d.barra)}`}
                          />
                        )}
                        {d.mesas > 0 && (
                          <div
                            style={{ height: `${pctMesas}%` }}
                            className={`w-full bg-[#184A35] transition-all group-hover:brightness-110 ${
                              d.barra > 0 ? 'rounded-b-md' : 'rounded-md'
                            }`}
                            title={`Mesas: ${formatearCOP(d.mesas)}`}
                          />
                        )}
                      </div>
                      <span className="absolute -bottom-6 text-[10.5px] font-extrabold text-slate-600 truncate max-w-full">
                        {d.label}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Derecha: Métodos de Pago */}
        <div className="w-[340px] flex flex-col shrink-0 overflow-hidden">
          <div className="flex-1 h-full bg-white rounded-2xl p-4 border border-slate-300 shadow-xs flex flex-col justify-between">
            <div>
              <h4 className="font-black text-sm text-[#28353E] pb-1.5 border-b border-slate-200 mb-4">
                Recaudo por Método de Pago
              </h4>

              <div className="space-y-4 text-xs">
                <div>
                  <div className="flex justify-between font-bold text-slate-700 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Banknote className="w-3.5 h-3.5 text-emerald-600" /> Efectivo
                    </span>
                    <span className="font-mono">
                      {formatearCOP(metodos.efectivo)} ({pctEfectivo}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all"
                      style={{ width: `${pctEfectivo}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-700 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-purple-600" /> Nequi / Transferencias
                    </span>
                    <span className="font-mono">
                      {formatearCOP(metodos.transferencias)} ({pctTransf}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-600 rounded-full transition-all"
                      style={{ width: `${pctTransf}%` }}
                    />
                  </div>
                </div>

                {metodos.tarjetas > 0 && (
                  <div>
                    <div className="flex justify-between font-bold text-slate-700 mb-1.5">
                      <span className="flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-blue-600" /> Datáfono / Tarjetas
                      </span>
                      <span className="font-mono">
                        {formatearCOP(metodos.tarjetas)} ({pctTarjetas}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all"
                        style={{ width: `${pctTarjetas}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                Total Recaudado
              </span>
              <span className="font-mono font-black text-base text-[#184A35]">
                {formatearCOP(metodos.total)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Tabla Inferior: Auditoría de Cierres Recientes */}
      <div className="bg-white rounded-2xl p-4 border border-slate-300 shadow-xs shrink-0">
        <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200">
          <h4 className="font-black text-sm text-[#28353E] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#45576D]" />
            Últimos Cierres de Caja y Arqueos
          </h4>
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-bold text-slate-400">
              {(resumen?.total_cierres ?? cierres.length) > 0
                ? `${resumen?.total_cierres ?? cierres.length} arqueo${(resumen?.total_cierres ?? cierres.length) === 1 ? '' : 's'} registrado${(resumen?.total_cierres ?? cierres.length) === 1 ? '' : 's'}`
                : 'Sin arqueos cerrados aún'}
            </span>
            {cierres.length > 0 && (
              <button
                type="button"
                onClick={handleAbrirTodosCierres}
                style={{
                  padding: '5px 11px',
                  borderRadius: '9px',
                  background: '#EDF2F7',
                  border: '1px solid #CBD5E1',
                  color: '#28353E',
                  fontSize: '11px',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: 'pointer',
                }}
              >
                <History className="w-3.5 h-3.5 text-[#184A35]" />
                <span>Ver todos</span>
              </button>
            )}
          </div>
        </div>

        {cierres.length === 0 ? (
          <div className="py-4 text-center text-xs font-semibold text-slate-400">
            Aún no hay turnos cerrados. Cuando realices un arqueo en Caja, aparecerá aquí para auditoría.
          </div>
        ) : (
          <div
            className="grid grid-cols-3 gap-3"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
          >
            {cierres.slice(0, 3).map((c) => (
              <button
                key={c.turno_uuid}
                type="button"
                onClick={() => setTurnoDetalle(c)}
                style={{
                  background: '#F8FAFC',
                  border: '1px solid #CBD5E1',
                  borderRadius: '12px',
                  padding: '10px 12px',
                }}
                className="hover:bg-slate-100 hover:border-[#28353E]/50 flex items-center justify-between text-xs text-left transition-all cursor-pointer"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-black text-[#28353E]">{c.id}</span>
                    <span className="text-[10px] text-slate-400 font-semibold truncate">
                      · {formatearFechaCorta(c.fecha_cierre)}
                    </span>
                  </div>
                  <p className="font-bold text-slate-700 mt-0.5 truncate">{c.cajero}</p>
                </div>

                <div className="text-right shrink-0">
                  <span className="font-mono font-black text-slate-800 block">
                    {formatearCOP(c.contado)}
                  </span>
                  {c.diferencia === 0 ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700">
                      <CheckCircle2 className="w-3 h-3" /> Cuadrada
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-black ${
                        c.diferencia < 0 ? 'text-rose-600' : 'text-blue-600'
                      }`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {c.diferencia > 0 ? '+' : ''}
                      {formatearCOP(c.diferencia)}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Modal Unificado: Todos los Cierres de Caja y Arqueos */}
      {modalCierresAbierto && (
        <div
          className="overlay show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalCierresAbierto(false);
          }}
        >
          <div className="modal" style={{ width: 'min(820px, 95vw)' }}>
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
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <div className="m-title">Historial de Cierres y Arqueos de Caja</div>
                  <div className="m-sub">
                    Ordenados del más reciente al más antiguo · Haz clic en cualquiera para ver el detalle
                  </div>
                </div>
              </div>
              <button className="x" onClick={() => setModalCierresAbierto(false)}>
                ✕
              </button>
            </div>

            <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Barra de búsqueda y filtro */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
                  <Search
                    className="w-4 h-4 text-slate-400"
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
                  />
                  <input
                    type="text"
                    value={busquedaCierres}
                    onChange={(e) => setBusquedaCierres(e.target.value)}
                    placeholder="Buscar por turno (TUR-...) o cajero..."
                    className="f-input"
                    style={{ paddingLeft: '36px' }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    background: '#fff',
                    padding: '3px',
                    borderRadius: '11px',
                    border: '1px solid #CBD5E1',
                    gap: '3px',
                  }}
                >
                  {[
                    { id: 'todos', label: 'Todos' },
                    { id: 'cuadrados', label: 'Cuadrados' },
                    { id: 'descuadre', label: 'Con Descuadre' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroEstadoCierres(f.id as any)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        background: filtroEstadoCierres === f.id ? '#28353E' : 'transparent',
                        color: filtroEstadoCierres === f.id ? '#fff' : '#64748B',
                        cursor: 'pointer',
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lista de cierres */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  maxHeight: '420px',
                  overflowY: 'auto',
                  paddingRight: '4px',
                }}
              >
                {cargandoCierres ? (
                  <div className="py-10 text-center text-xs font-bold text-slate-400">
                    Cargando historial de arqueos...
                  </div>
                ) : (
                  (() => {
                    const q = busquedaCierres.trim().toLowerCase();
                    const filtrados = todosCierres.filter((c) => {
                      if (
                        q &&
                        !c.id.toLowerCase().includes(q) &&
                        !c.cajero.toLowerCase().includes(q) &&
                        !(c.observaciones || '').toLowerCase().includes(q)
                      ) {
                        return false;
                      }
                      if (filtroEstadoCierres === 'cuadrados' && c.diferencia !== 0) return false;
                      if (filtroEstadoCierres === 'descuadre' && c.diferencia === 0) return false;
                      return true;
                    });

                    if (filtrados.length === 0) {
                      return (
                        <div className="py-10 text-center text-xs font-semibold text-slate-400 bg-white rounded-xl border border-slate-200">
                          No se encontraron cierres con ese filtro.
                        </div>
                      );
                    }

                    return filtrados.map((c) => (
                      <button
                        key={c.turno_uuid}
                        type="button"
                        onClick={() => setTurnoDetalle(c)}
                        style={{
                          width: '100%',
                          padding: '12px 14px',
                          borderRadius: '13px',
                          background: '#fff',
                          border: '1px solid #CBD5E1',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                        className="hover:border-[#184A35] transition-all"
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '11px',
                                fontWeight: 900,
                                padding: '2px 8px',
                                borderRadius: '6px',
                                background: '#28353E',
                                color: '#fff',
                              }}
                            >
                              {c.id}
                            </span>
                            <span style={{ fontSize: '13px', fontWeight: 800, color: '#28353E' }}>
                              {c.cajero}
                            </span>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748B' }}>
                              · {formatearHoraCorta(c.fecha_apertura)} – {formatearFechaCorta(c.fecha_cierre)}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: '11px',
                              fontWeight: 600,
                              color: '#64748B',
                              marginTop: '4px',
                              display: 'flex',
                              gap: '12px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>Base: <b className="font-mono text-slate-700">{formatearCOP(c.baseInicial)}</b></span>
                            <span>Efectivo: <b className="font-mono text-emerald-700">{formatearCOP(c.efectivo)}</b></span>
                            <span>Transf.: <b className="font-mono text-purple-700">{formatearCOP(c.transferencias)}</b></span>
                            <span>Egresos: <b className="font-mono text-rose-600">-{formatearCOP(c.egresos)}</b></span>
                          </div>
                        </div>

                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '14px',
                              fontWeight: 900,
                              color: '#28353E',
                            }}
                          >
                            {formatearCOP(c.contado)}
                          </div>
                          {c.diferencia === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" /> Cuadrada ($0)
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 text-[10.5px] font-black ${
                                c.diferencia < 0 ? 'text-rose-600' : 'text-blue-600'
                              }`}
                            >
                              <AlertTriangle className="w-3 h-3" />
                              {c.diferencia > 0 ? '+' : ''}
                              {formatearCOP(c.diferencia)}
                            </span>
                          )}
                        </div>
                      </button>
                    ));
                  })()
                )}
              </div>
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setModalCierresAbierto(false)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Unificado de Detalle del Turno de Caja */}
      {turnoDetalle && (
        <div
          className="overlay show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTurnoDetalle(null);
          }}
        >
          <div className="modal" style={{ width: 'min(540px, 95vw)' }}>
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
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <div className="m-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>Detalle de Cierre</span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11px',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: '#28353E',
                        color: '#fff',
                      }}
                    >
                      {turnoDetalle.id}
                    </span>
                  </div>
                  <div className="m-sub">
                    Cajero: {turnoDetalle.cajero} · {formatearHoraCorta(turnoDetalle.fecha_apertura)} –{' '}
                    {formatearFechaCorta(turnoDetalle.fecha_cierre)}
                  </div>
                </div>
              </div>
              <button className="x" onClick={() => setTurnoDetalle(null)}>
                ✕
              </button>
            </div>

            <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '10px',
                }}
              >
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Mesas</span>
                  <b className="font-mono text-sm text-[#28353E]">
                    {formatearCOP(turnoDetalle.ventasMesas)}
                  </b>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Barra</span>
                  <b className="font-mono text-sm text-[#28353E]">
                    {formatearCOP(turnoDetalle.ventasBarra)}
                  </b>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                    Efectivo en Ventas
                  </span>
                  <b className="font-mono text-sm text-emerald-800">
                    {formatearCOP(turnoDetalle.efectivo)}
                  </b>
                </div>
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                  <span className="text-[10px] font-bold text-purple-700 uppercase block">
                    Nequi / Transferencias
                  </span>
                  <b className="font-mono text-sm text-purple-800">
                    {formatearCOP(turnoDetalle.transferencias)}
                  </b>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-slate-300 flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Base Inicial:</span>
                  <b className="font-mono text-slate-800">{formatearCOP(turnoDetalle.baseInicial)}</b>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Gastos / Egresos:</span>
                  <b className="font-mono text-rose-600">-{formatearCOP(turnoDetalle.egresos)}</b>
                </div>
                <div className="flex justify-between text-slate-700 font-bold pt-1.5 border-t border-slate-200">
                  <span>Saldo Esperado:</span>
                  <span className="font-mono">{formatearCOP(turnoDetalle.esperado)}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-black">
                  <span>Efectivo Contado:</span>
                  <span className="font-mono">{formatearCOP(turnoDetalle.contado)}</span>
                </div>
                <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 font-black">
                  <span>Diferencia:</span>
                  <span
                    className={`font-mono px-2 py-0.5 rounded-md ${
                      turnoDetalle.diferencia === 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : turnoDetalle.diferencia < 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {turnoDetalle.diferencia === 0
                      ? 'Cuadrada ($0)'
                      : `${turnoDetalle.diferencia > 0 ? '+' : ''}${formatearCOP(
                          turnoDetalle.diferencia
                        )}`}
                  </span>
                </div>
              </div>

              {turnoDetalle.observaciones && (
                <div className="text-xs text-slate-600 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200">
                  <b>Observaciones:</b> {turnoDetalle.observaciones}
                </div>
              )}
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setTurnoDetalle(null)}
              >
                Cerrar
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => window.print()}
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Unificado: Previsualización y Exportación CSV */}
      {modalExportarAbierto && (
        <div
          className="overlay show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalExportarAbierto(false);
          }}
        >
          <div className="modal" style={{ width: 'min(860px, 95vw)' }}>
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
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <div className="m-title">Previsualización y Exportación de Reporte CSV</div>
                  <div className="m-sub">
                    Elige si deseas agrupar por días, semanas, meses o años y define el rango de fechas
                  </div>
                </div>
              </div>
              <button className="x" onClick={() => setModalExportarAbierto(false)}>
                ✕
              </button>
            </div>

            <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Controles de Agrupación y Fechas */}
              <div
                style={{
                  background: '#fff',
                  border: '1px solid #CBD5E1',
                  borderRadius: '14px',
                  padding: '14px',
                  display: 'grid',
                  gridTemplateColumns: '1.15fr 1fr',
                  gap: '14px',
                  alignItems: 'end',
                }}
              >
                <div>
                  <span className="f-label">Agrupar reporte por</span>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: '6px',
                    }}
                  >
                    {[
                      { id: 'dias', label: 'Días' },
                      { id: 'semanas', label: 'Semanas' },
                      { id: 'meses', label: 'Meses' },
                      { id: 'anios', label: 'Años' },
                    ].map((op) => {
                      const sel = exportAgrupacion === op.id;
                      return (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => setExportAgrupacion(op.id as any)}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '10px',
                            border: sel ? '1.5px solid #184A35' : '1px solid #CBD5E1',
                            background: sel ? '#184A35' : '#F8FAFC',
                            color: sel ? '#fff' : '#28353E',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {op.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '10px',
                  }}
                >
                  <div>
                    <span className="f-label">
                      {exportAgrupacion === 'semanas'
                        ? 'Desde semana'
                        : exportAgrupacion === 'meses'
                        ? 'Desde mes'
                        : exportAgrupacion === 'anios'
                        ? 'Desde año'
                        : 'Desde fecha'}
                    </span>
                    <CalendarioSelector
                      value={exportDesde}
                      max={exportHasta < hoyLocalISO ? exportHasta : hoyLocalISO}
                      modo={exportAgrupacion}
                      rol="desde"
                      onChange={(nuevaFecha) => setExportDesde(nuevaFecha)}
                    />
                  </div>
                  <div>
                    <span className="f-label">
                      {exportAgrupacion === 'semanas'
                        ? 'Hasta semana'
                        : exportAgrupacion === 'meses'
                        ? 'Hasta mes'
                        : exportAgrupacion === 'anios'
                        ? 'Hasta año'
                        : 'Hasta fecha'}
                    </span>
                    <CalendarioSelector
                      value={exportHasta}
                      min={exportDesde}
                      max={hoyLocalISO}
                      modo={exportAgrupacion}
                      rol="hasta"
                      onChange={(nuevaFecha) => setExportHasta(nuevaFecha)}
                    />
                  </div>
                </div>

                {/* Atajos rápidos de rango */}
                <div
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap',
                    paddingTop: '4px',
                    borderTop: '1px dashed #E2E8F0',
                  }}
                >
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>
                    Atajos de fecha:
                  </span>
                  {[
                    {
                      label: 'Hoy',
                      aplicar: () => {
                        const h = toLocalISO(new Date());
                        setExportDesde(h);
                        setExportHasta(h);
                        setExportAgrupacion('dias');
                      },
                    },
                    {
                      label: 'Últimos 7 días',
                      aplicar: () => {
                        const fin = new Date();
                        const ini = new Date();
                        ini.setDate(fin.getDate() - 6);
                        setExportDesde(toLocalISO(ini));
                        setExportHasta(toLocalISO(fin));
                        setExportAgrupacion('dias');
                      },
                    },
                    {
                      label: 'Este Mes (Semanas)',
                      aplicar: () => {
                        const ahora = new Date();
                        const ini = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
                        setExportDesde(toLocalISO(ini));
                        setExportHasta(toLocalISO(ahora));
                        setExportAgrupacion('semanas');
                      },
                    },
                    {
                      label: 'Este Año (Meses)',
                      aplicar: () => {
                        const ahora = new Date();
                        setExportDesde(`${ahora.getFullYear()}-01-01`);
                        setExportHasta(toLocalISO(ahora));
                        setExportAgrupacion('meses');
                      },
                    },
                  ].map((atajo) => (
                    <button
                      key={atajo.label}
                      type="button"
                      onClick={atajo.aplicar}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: '1px solid #CBD5E1',
                        background: '#F8FAFC',
                        fontSize: '11px',
                        fontWeight: 700,
                        color: '#475569',
                        cursor: 'pointer',
                      }}
                    >
                      {atajo.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Resumen Previsualizado */}
              {!exportPreview ? (
                <div className="py-10 text-center text-xs font-bold text-slate-400 bg-white rounded-2xl border border-slate-200">
                  Generando previsualización del reporte...
                </div>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                    opacity: cargandoExportPreview ? 0.65 : 1,
                    transition: 'opacity 150ms ease',
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                      gap: '10px',
                    }}
                  >
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        Facturado Rango
                      </span>
                      <b className="font-mono text-sm text-[#184A35]">
                        {formatearCOP(exportPreview.kpis.facturacion_total)}
                      </b>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        Ingresos Mesas
                      </span>
                      <b className="font-mono text-sm text-[#28353E]">
                        {formatearCOP(exportPreview.kpis.ingresos_mesas)}
                      </b>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        Ingresos Barra
                      </span>
                      <b className="font-mono text-sm text-[#28353E]">
                        {formatearCOP(exportPreview.kpis.ingresos_barra)}
                      </b>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        Horas / Cierres
                      </span>
                      <b className="font-mono text-sm text-[#28353E]">
                        {exportPreview.kpis.horas_juego} h ·{' '}
                        {(exportPreview.cierres_rango ?? []).length} arqueos
                      </b>
                    </div>
                  </div>

                  {/* Tabla de Previsualización CSV */}
                  <div
                    style={{
                      background: '#fff',
                      border: '1px solid #CBD5E1',
                      borderRadius: '14px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        padding: '10px 14px',
                        borderBottom: '1px solid #E2E8F0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: '#F8FAFC',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 800, color: '#28353E' }}>
                        Vista Previa de Filas del CSV ({exportPreview.grafica.length} registros)
                      </span>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>
                        {cargandoExportPreview
                          ? 'Actualizando...'
                          : `${exportPreview.rango.inicio} al ${exportPreview.rango.fin}`}
                      </span>
                    </div>

                    <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                            <th className="text-left py-2 px-3 font-extrabold">Período</th>
                            <th className="text-right py-2 px-3 font-extrabold">Mesas</th>
                            <th className="text-right py-2 px-3 font-extrabold">Barra</th>
                            <th className="text-right py-2 px-3 font-extrabold">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {exportPreview.grafica.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-slate-400 font-semibold">
                                No hay movimientos registrados en este rango.
                              </td>
                            </tr>
                          ) : (
                            exportPreview.grafica.map((fila, idx) => (
                              <tr
                                key={`${fila.label}-${idx}`}
                                className="border-b border-slate-100 hover:bg-slate-50/80"
                              >
                                <td className="py-2 px-3 font-bold text-[#28353E]">{fila.label}</td>
                                <td className="py-2 px-3 text-right font-mono text-slate-700">
                                  {formatearCOP(fila.mesas)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-slate-700">
                                  {formatearCOP(fila.barra)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-black text-[#184A35]">
                                  {formatearCOP(fila.mesas + fila.barra)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn"
                onClick={() => setModalExportarAbierto(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={cargandoExportPreview || !exportPreview}
                onClick={() => {
                  handleExportarExcel();
                  setModalExportarAbierto(false);
                }}
              >
                <Download className="w-4 h-4" />
                <span>Descargar CSV</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
