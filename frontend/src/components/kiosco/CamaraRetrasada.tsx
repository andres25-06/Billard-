'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Video, VideoOff, Camera, RefreshCw } from 'lucide-react';

const RETRASO_MS = 5000;
const FPS = 15;
const ANCHO = 640;
const ALTO = 360;

interface Frame {
  t: number;
  img: ImageBitmap;
}

/**
 * Seguimiento de tacada: muestra la cámara en tiempo real con 5 segundos de retraso,
 * para que el jugador vea su jugada justo después de ejecutarla.
 * Los cuadros se guardan solo en memoria (no se graba ni se envía nada al servidor).
 */
export default function CamaraRetrasada() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const bufferRef = useRef<Frame[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const [activa, setActiva] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [camaras, setCamaras] = useState<MediaDeviceInfo[]>([]);
  const [camaraId, setCamaraId] = useState<string>('');
  const [cargandoBuffer, setCargandoBuffer] = useState(0);

  const detener = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    timerRef.current = null;
    rafRef.current = null;
    bufferRef.current.forEach((f) => f.img.close());
    bufferRef.current = [];
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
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

        // Captura de cuadros
        timerRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const img = await createImageBitmap(videoRef.current, { resizeWidth: ANCHO, resizeHeight: ALTO });
            bufferRef.current.push({ t: performance.now(), img });
          } catch {
            // cuadro omitido
          }
        }, 1000 / FPS);

        // Reproducción retrasada
        const pintar = () => {
          const ctx = canvasRef.current?.getContext('2d');
          const ahora = performance.now();
          const buf = bufferRef.current;
          let frame: Frame | undefined;
          while (buf.length > 1 && ahora - buf[1].t >= RETRASO_MS) {
            buf.shift()?.img.close();
          }
          if (buf.length && ahora - buf[0].t >= RETRASO_MS) frame = buf[0];
          if (ctx && frame) ctx.drawImage(frame.img, 0, 0, ANCHO, ALTO);
          const progreso = buf.length ? Math.min(100, ((ahora - buf[0].t) / RETRASO_MS) * 100) : 0;
          setCargandoBuffer((p) => (Math.abs(p - progreso) > 4 ? Math.round(progreso) : p));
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

  return (
    <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#184A35] text-white flex items-center justify-center shadow-sm">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-sm text-[#28353E] leading-none">Seguimiento de tacada</h3>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">Repetición en vivo con 5 s de retraso</p>
          </div>
        </div>
        {activa && (
          <span className="flex items-center gap-1.5 text-[10px] font-black tracking-widest uppercase text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> -5 s
          </span>
        )}
      </div>

      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#28353E] border border-slate-300">
        <video ref={videoRef} muted playsInline className="hidden" />
        <canvas ref={canvasRef} width={ANCHO} height={ALTO} className={`w-full h-full object-cover ${activa ? '' : 'hidden'}`} />
        {activa && cargandoBuffer < 100 && (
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
            <span className="text-xs font-bold">{error || 'Cámara apagada'}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {camaras.length > 1 && (
          <select
            value={camaraId}
            onChange={(e) => {
              setCamaraId(e.target.value);
              iniciar(e.target.value);
            }}
            className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#EDF2F7] border border-slate-300 text-xs font-bold text-[#28353E]"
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
          className={`flex-1 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-95 ${
            activa ? 'bg-[#EDF2F7] border border-slate-300 text-[#28353E]' : 'bg-[#184A35] hover:bg-[#123828] text-white shadow-md shadow-[#184A35]/20'
          }`}
        >
          {activa ? <VideoOff className="w-4 h-4" /> : error ? <RefreshCw className="w-4 h-4" /> : <Video className="w-4 h-4" />}
          {activa ? 'Apagar cámara' : error ? 'Reintentar' : 'Encender cámara'}
        </button>
      </div>
    </div>
  );
}
