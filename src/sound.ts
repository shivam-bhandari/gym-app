// Short "rest complete" chime via Web Audio. iOS only allows audio after a tap,
// so unlockAudio() is called from button handlers.

type AudioCtor = typeof AudioContext;
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    const Ctor: AudioCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state !== 'running') void ctx.resume();
  } catch {
    // Sound is optional.
  }
}

export function playChime(): void {
  if (!ctx) return;
  try {
    if (ctx.state !== 'running') void ctx.resume();
    const start = ctx.currentTime + 0.02;
    [0, 0.18, 0.36].forEach((offset, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = i === 2 ? 1320 : 880;
      const t = start + offset;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  } catch {
    // Sound is optional.
  }
}
