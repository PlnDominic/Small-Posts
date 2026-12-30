// Highlights: the last goals, skills and tackles of yours, kept as moments to watch again and
// record into a short video you can share. Nothing is uploaded: the clip is made on this device.

export interface Moment<F> { kind: 'Goal' | 'Skill' | 'Tackle'; who: string; clock: string; frames: F[] }
export const KEPT = 8;

/** Keep the newest, but never let skills and tackles push the goals out. */
export function keepMoment<F>(list: Moment<F>[], next: Moment<F>): Moment<F>[] {
  const all = [...list, next];
  while (all.length > KEPT) {
    const spare = all.findIndex((m) => m.kind !== 'Goal');
    all.splice(spare >= 0 && spare < all.length - 1 ? spare : 0, 1);
  }
  return all;
}

export const caption = <F>(m: Moment<F>) => `${m.kind.toUpperCase()} · ${m.who} · ${m.clock}`;

// MP4 first: iPhones play and share it; the others are for browsers that cannot make one
const TYPES = [['video/mp4;codecs=avc1.42E01E', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']] as const;
export function clipType(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  const found = TYPES.find(([mime]) => MediaRecorder.isTypeSupported(mime));
  return found ? { mime: found[0], ext: found[1] } : null;
}

/**
 * Record what is drawn on `source`, with the game's name and the moment written over it.
 * Call `frame` after each picture is drawn and `stop` at the end.
 */
export function recordClip(source: HTMLCanvasElement, words: string) {
  const type = clipType();
  if (!type) return null;
  const wide = Math.min(1280, source.width || 640), tall = Math.round((wide * (source.height || 360)) / (source.width || 640) / 2) * 2;
  const out = Object.assign(document.createElement('canvas'), { width: wide - (wide % 2), height: tall });
  const g = out.getContext('2d');
  if (!g) return null;
  const chunks: Blob[] = [];
  let recorder: MediaRecorder, stream: MediaStream;
  try {
    stream = out.captureStream(30);
    recorder = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 5_000_000 });
  } catch { return null; }
  recorder.addEventListener('dataavailable', (e) => { if (e.data.size) chunks.push(e.data); });
  const size = Math.max(14, Math.round(out.height / 20));
  const frame = () => {
    g.drawImage(source, 0, 0, out.width, out.height);
    g.font = `800 ${size}px system-ui, sans-serif`;
    g.fillStyle = 'rgba(8,12,24,.7)';
    g.fillRect(0, out.height - size * 1.8, out.width, size * 1.8);
    g.fillStyle = '#f5b81c'; g.textAlign = 'left'; g.fillText('SMALL POLES', size * 0.6, out.height - size * 0.55);
    g.fillStyle = '#ffffff'; g.textAlign = 'right'; g.fillText(words, out.width - size * 0.6, out.height - size * 0.55);
  };
  frame();
  recorder.start();
  return {
    frame,
    stop: () => new Promise<File | null>((done) => {
      recorder.addEventListener('stop', () => {
        stream.getTracks().forEach((t) => t.stop());
        done(chunks.length ? new File(chunks, `small-poles.${type.ext}`, { type: type.mime.split(';')[0]! }) : null);
      }, { once: true });
      recorder.stop();
    }),
  };
}

/** Hand the clip to the phone's share sheet, or save it where sharing files is not possible. */
export async function shareClip(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Small Poles' }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
