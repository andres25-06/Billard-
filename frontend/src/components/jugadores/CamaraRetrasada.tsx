'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Video, VideoOff, Camera, RefreshCw, Play, Pause, RotateCcw, SkipBack, SkipForward, X, History,
} from 'lucide-react';

const RETRASO_MS = 5000;
const MAX_HISTORIAL_MS = 30000; // Guarda últimos 30 s en memoria para repetición
const FPS = 15;
const ANCHO = 640;
const ALTO = 360;

interface Frame {
  t: number;
  img: ImageBitmap;
}

/**
 * Seguimiento de tacada: muestra la cámara en tiempo real con 5 segundos de retraso,
 * y permite abrir un modal en pantalla completa para revisar y mover el tiempo de la repetición.
 * Los cuadros se guardan solo en memoria (no se graba ni se envía nada al servidor).
 */
export default function CamaraRetrasada({ modoTV = false }: { modoTV?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const replayCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const bufferRef = useRef<Frame[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const replayAbiertoRef = useRef(false);

  const [activa, setActiva] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [camaras, setCamaras] = useState<MediaDeviceInfo[]>([]);
  const [camaraId, setCamaraId] = useState<string>('');
  const [cargandoBuffer, setCargandoBuffer] = useState(0);

  // Estado del modal de repetición en pantalla completa
  const [replayAbierto, setReplayAbierto] = useState(false);
  const [replayFrames, setReplayFrames] = useState<Frame[]>([]);
  const [replayIdx, setReplayIdx] = useState(0);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [velocidad, setVelocidad] = useState<0.25 | 0.5 | 1>(0.5);

  const detener = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    timerRef.current = null;
    rafRef.current = null;
    bufferRef.current.forEach((f) => f.img.close());
    bufferRef.current = [];
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    replayAbiertoRef.current = false;
    setReplayAbierto(false);
    setReplayFrames([]);
    setReproduciendo(false);
    setActiva(false);
    setCargandoBuffer(0);
  }, []);

  const iniciar = useCallback(
    async (deviceId?: string) => {
      detener();
      setError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador no permite usar la cámara (requiere localhost o HTTPS).');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: ANCHO },
            height: { ideal: ALTO },
            frameRate: { ideal: FPS },
            ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' }),
          },
          audio: false,
        });
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();

        const lista = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        setCamaras(lista);
        const actual = stream.getVideoTracks()[0]?.getSettings().deviceId;
        if (actual) setCamaraId(actual);

        // Captura de cuadros (pausada mientras el modal de repetición está abierto)
        timerRef.current = window.setInterval(async () => {
          if (replayAbiertoRef.current) return;
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const img = await createImageBitmap(videoRef.current, { resizeWidth: ANCHO, resizeHeight: ALTO });
            bufferRef.current.push({ t: performance.now(), img });
          } catch {
            // cuadro omitido
          }
        }, 1000 / FPS);

        // Reproducción retrasada 5s conservando últimos 30s para repetición
        const pintar = () => {
          if (!replayAbiertoRef.current) {
            const ctx = canvasRef.current?.getContext('2d');
            const ahora = performance.now();
            const buf = bufferRef.current;
            while (buf.length > 1 && ahora - buf[1].t > MAX_HISTORIAL_MS) {
              buf.shift()?.img.close();
            }
            let frame: Frame | undefined;
            for (let i = 0; i < buf.length; i++) {
              if (ahora - buf[i].t >= RETRASO_MS) frame = buf[i];
              else break;
            }
            if (ctx && frame) ctx.drawImage(frame.img, 0, 0, ANCHO, ALTO);
            const progreso = buf.length ? Math.min(100, Math.round(((ahora - buf[0].t) / RETRASO_MS) * 100)) : 0;
            setCargandoBuffer((p) => {
              if (progreso >= 100) return p === 100 ? p : 100;
              return Math.abs(p - progreso) >= 5 ? progreso : p;
            });
          }
          rafRef.current = requestAnimationFrame(pintar);
        };
        rafRef.current = requestAnimationFrame(pintar);
        setActiva(true);
      } catch (e) {
        const nombre = (e as DOMException)?.name;
        setError(
          nombre === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Autorízalo en el navegador.'
            : nombre === 'NotFoundError'
            ? 'No se encontró ninguna cámara conectada.'
            : 'No se pudo iniciar la cámara.'
        );
        detener();
      }
    },
    [detener]
  );

  useEffect(() => detener, [detener]);

  const abrirRepeticion = () => {
    const frames = [...bufferRef.current];
    if (frames.length === 0) return;
    replayAbiertoRef.current = true;
    setReplayFrames(frames);
    // Inicia unos 5s antes del final (o al principio si hay menos)
    const inicioSugerido = Math.max(0, frames.length - FPS * 5);
    setReplayIdx(inicioSugerido);
    setReproduciendo(false);
    setReplayAbierto(true);
  };

  const cerrarRepeticion = () => {
    replayAbiertoRef.current = false;
    setReplayAbierto(false);
    setReproduciendo(false);
    setReplayFrames([]);
  };

  // Pintar cuadro seleccionado en el canvas del modal
  useEffect(() => {
    if (!replayAbierto || replayFrames.length === 0) return;
    const ctx = replayCanvasRef.current?.getContext('2d');
    const frame = replayFrames[Math.min(replayIdx, replayFrames.length - 1)];
    if (ctx && frame) {
      ctx.drawImage(frame.img, 0, 0, ANCHO, ALTO);
    }
  }, [replayAbierto, replayFrames, replayIdx]);

  // Reproducción automática en el modal según velocidad
  useEffect(() => {
    if (!replayAbierto || !reproduciendo || replayFrames.length <= 1) return;
    const intervalo = Math.round(1000 / (FPS * velocidad));
    const id = window.setInterval(() => {
      setReplayIdx((prev) => {
        if (prev >= replayFrames.length - 1) {
          setReproduciendo(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalo);
    return () => window.clearInterval(id);
  }, [replayAbierto, reproduciendo, replayFrames.length, velocidad]);

  // Auto-iniciar en modo Smart TV
  useEffect(() => {
    if (!modoTV) return;
    iniciar();
    return () => detener();
  }, [modoTV, iniciar, detener]);

  const duracionSeg = replayFrames.length > 1
    ? (replayFrames[replayFrames.length - 1].t - replayFrames[0].t) / 1000
    : 0;
  const tiempoActualSeg = replayFrames.length > 1 && replayFrames[replayIdx]
    ? (replayFrames[replayIdx].t - replayFrames[0].t) / 1000
    : 0;

  return (
    <>
      <div className={`flex-1 min-h-0 bg-white rounded-2xl border border-slate-300 shadow-xs flex flex-col ${modoTV ? 'p-1.5' : 'p-2.5 gap-2'}`}>
        {!modoTV && (
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#184A35] text-white flex items-center justify-center shadow-sm">
                <Camera className="w-4 h-4" />
              </div>
              <div className="flex items-baseline gap-2">
                <h3 className="font-black text-sm text-[#28353E] leading-none">Seguimiento de tacada</h3>
                <p className="text-[11px] font-semibold text-slate-500">· Repetición 5 s de retraso</p>
              </div>
            </div>
            {activa && (
              <span className="flex items-center gap-1.5 text-[10px] font-black tracking-widest uppercase text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> -5 s
              </span>
            )}
          </div>
        )}

        <div className="relative w-full flex-1 min-h-[260px] rounded-xl overflow-hidden bg-[#28353E] border border-slate-300">
          <video
            ref={videoRef}
            muted
            playsInline
            className={modoTV && activa ? 'w-full h-full object-cover' : 'hidden'}
          />
          <canvas
            ref={canvasRef}
            width={ANCHO}
            height={ALTO}
            className={`w-full h-full object-cover ${!modoTV && activa ? '' : 'hidden'}`}
          />
          {!modoTV && activa && cargandoBuffer < 100 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#28353E]/90 text-white">
              <span className="text-xs font-bold">Preparando repetición…</span>
              <div className="w-40 h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div className="h-full bg-emerald-400 transition-all" style={{ width: `${cargandoBuffer}%` }} />
              </div>
            </div>
          )}
          {!activa && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#AAC7D5] p-4 text-center">
              <VideoOff className="w-8 h-8" />
              <span className="text-xs font-bold">
                {error || (modoTV ? 'Cámara de mesa en espera de señal' : 'Cámara apagada')}
              </span>
            </div>
          )}
        </div>

        {!modoTV && (
          <div className="flex items-center gap-2 shrink-0">
          {camaras.length > 1 && (
            <select
              value={camaraId}
              onChange={(e) => {
                setCamaraId(e.target.value);
                iniciar(e.target.value);
              }}
              className="w-36 min-w-0 px-2.5 py-2.5 rounded-xl bg-[#EDF2F7] border border-slate-300 text-xs font-bold text-[#28353E]"
            >
              {camaras.map((c, i) => (
                <option key={c.deviceId} value={c.deviceId}>
                  {c.label || `Cámara ${i + 1}`}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => (activa ? detener() : iniciar(camaraId || undefined))}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer ${
              activa ? 'bg-[#EDF2F7] border border-slate-300 text-[#28353E]' : 'bg-[#184A35] hover:bg-[#123828] text-white shadow-md shadow-[#184A35]/20'
            }`}
          >
            {activa ? <VideoOff className="w-4 h-4" /> : error ? <RefreshCw className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            {activa ? 'Apagar cámara' : error ? 'Reintentar' : 'Encender cámara'}
          </button>
          <button
            onClick={abrirRepeticion}
            disabled={!activa}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#28353E] hover:bg-[#45576D] text-white text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-40 cursor-pointer"
          >
            <History className="w-4 h-4" />
            Ver repetición
          </button>
          </div>
        )}
      </div>

      {/* Modal pantalla completa para mover el tiempo de la tacada */}
      {replayAbierto && (
        <div className="fixed inset-0 z-50 bg-[#1B242B]/95 backdrop-blur-sm flex flex-col p-4 gap-3 font-['Urbanist',sans-serif]">
          {/* Cabecera */}
          <div className="bg-white/10 border border-white/15 rounded-2xl px-5 py-3 flex items-center justify-between gap-4 shrink-0 text-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#184A35] flex items-center justify-center">
                <History className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base leading-none">Repetición de tacada</h3>
                <p className="text-xs font-semibold text-[#AAC7D5] mt-1">
                  Desliza la línea de tiempo para revisar la jugada cuadro a cuadro
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#AAC7D5] mr-1">Velocidad</span>
              {([0.25, 0.5, 1] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setVelocidad(v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    velocidad === v ? 'bg-[#184A35] text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  {v}x
                </button>
              ))}
              <button
                onClick={cerrarRepeticion}
                className="ml-3 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 active:scale-95 cursor-pointer"
              >
                <X className="w-4 h-4" /> Cerrar
              </button>
            </div>
          </div>

          {/* Video en pantalla completa */}
          <div className="flex-1 min-h-0 rounded-2xl bg-black border border-white/15 overflow-hidden flex items-center justify-center">
            <canvas ref={replayCanvasRef} width={ANCHO} height={ALTO} className="w-full h-full object-contain" />
          </div>

          {/* Barra de control de tiempo */}
          <div className="bg-white rounded-2xl border border-slate-300 p-4 flex flex-col gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <span className="font-mono font-black text-xs text-[#28353E] w-14 text-right">
                {tiempoActualSeg.toFixed(1)}s
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0, replayFrames.length - 1)}
                value={replayIdx}
                onChange={(e) => {
                  setReproduciendo(false);
                  setReplayIdx(Number(e.target.value));
                }}
                className="flex-1 accent-[#184A35] h-2.5 cursor-pointer"
              />
              <span className="font-mono font-black text-xs text-slate-500 w-14">
                {duracionSeg.toFixed(1)}s
              </span>
            </div>

            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => {
                  setReproduciendo(false);
                  setReplayIdx(0);
                }}
                className="px-4 py-2.5 rounded-xl bg-[#EDF2F7] border border-slate-300 text-[#28353E] text-xs font-black flex items-center gap-1.5 active:scale-95 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Inicio
              </button>
              <button
                onClick={() => {
                  setReproduciendo(false);
                  setReplayIdx((i) => Math.max(0, i - FPS));
                }}
                className="px-4 py-2.5 rounded-xl bg-[#EDF2F7] border border-slate-300 text-[#28353E] text-xs font-black flex items-center gap-1.5 active:scale-95 cursor-pointer"
              >
                <SkipBack className="w-4 h-4" /> -1 s
              </button>
              <button
                onClick={() => {
                  if (replayIdx >= replayFrames.length - 1) setReplayIdx(0);
                  setReproduciendo((r) => !r);
                }}
                className="px-7 py-2.5 rounded-xl bg-[#184A35] hover:bg-[#123828] text-white text-sm font-black flex items-center gap-2 shadow-md active:scale-95 cursor-pointer"
              >
                {reproduciendo ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {reproduciendo ? 'Pausar' : 'Reproducir'}
              </button>
              <button
                onClick={() => {
                  setReproduciendo(false);
                  setReplayIdx((i) => Math.min(replayFrames.length - 1, i + FPS));
                }}
                className="px-4 py-2.5 rounded-xl bg-[#EDF2F7] border border-slate-300 text-[#28353E] text-xs font-black flex items-center gap-1.5 active:scale-95 cursor-pointer"
              >
                +1 s <SkipForward className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
