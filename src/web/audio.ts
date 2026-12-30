let ctx: AudioContext | null = null;
let muted = false;
let volume = 1, master: GainNode | null = null;
export function setVolume(v: number) {
  volume = v; muted = v === 0;
  if (master) master.gain.value = v;
}
/** Where other sounds plug in, once a touch has allowed sound. */
export const output = () => (ctx && master && !muted ? { ctx, master } : null);

export function unlockAudio() {
  try {
    ctx ??= new AudioContext(); void ctx.resume();
    if (!master) { master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination); }
  } catch { /* no sound on this device */ }
}
