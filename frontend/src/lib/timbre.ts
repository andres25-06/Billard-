// Sintetizador de timbre de alerta (Web Audio API, funciona 100% offline)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

export function desbloquearAudioTimbre(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // El navegador aún requiere interacción previa
    });
  }
}

function tocarNotaCampana(
  ctx: AudioContext,
  freq: number,
  inicio: number,
  duracion: number,
  gananciaMax = 0.28,
  brillo = 2
) {
  const osc = ctx.createOscillator();
  const oscArm = ctx.createOscillator();
  const gain = ctx.createGain();
  const gainArm = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, inicio);

  oscArm.type = 'triangle';
  oscArm.frequency.setValueAtTime(freq * brillo, inicio);

  gain.gain.setValueAtTime(0.0001, inicio);
  gain.gain.exponentialRampToValueAtTime(gananciaMax, inicio + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

  gainArm.gain.setValueAtTime(0.0001, inicio);
  gainArm.gain.exponentialRampToValueAtTime(gananciaMax * 0.3, inicio + 0.008);
  gainArm.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion * 0.6);

  osc.connect(gain);
  oscArm.connect(gainArm);
  gain.connect(ctx.destination);
  gainArm.connect(ctx.destination);

  osc.start(inicio);
  oscArm.start(inicio);
  osc.stop(inicio + duracion + 0.02);
  oscArm.stop(inicio + duracion + 0.02);
}

/** Opción anterior: "Ding - Dong" doble (Si5 -> Sol5) */
export function tocarTimbreDingDong(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const ahora = ctx.currentTime;
  tocarNotaCampana(ctx, 987.77, ahora, 0.45);
  tocarNotaCampana(ctx, 783.99, ahora + 0.22, 0.7);
  tocarNotaCampana(ctx, 987.77, ahora + 0.95, 0.45);
  tocarNotaCampana(ctx, 783.99, ahora + 1.17, 0.75);
}

/** Opción actual: Campanilla de mostrador brillante (3 notas ascendentes Do6 -> Mi6 -> Sol6) */
export function tocarTimbreAlerta(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const ahora = ctx.currentTime;
  // Primer toque ascendente brillante
  tocarNotaCampana(ctx, 1046.5, ahora, 0.32, 0.26, 2.5); // Do6
  tocarNotaCampana(ctx, 1318.51, ahora + 0.12, 0.35, 0.26, 2.5); // Mi6
  tocarNotaCampana(ctx, 1567.98, ahora + 0.24, 0.65, 0.3, 2.5); // Sol6

  // Repetición corta para llamar la atención
  tocarNotaCampana(ctx, 1318.51, ahora + 0.75, 0.28, 0.24, 2.5); // Mi6
  tocarNotaCampana(ctx, 1567.98, ahora + 0.88, 0.75, 0.3, 2.5); // Sol6
}
