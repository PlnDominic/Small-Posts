// Reads the commentary aloud with a voice already on the device. Voices that would send the words
// to a server are left alone, and nothing is recorded or cloned.
const synth = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);

function voice(): SpeechSynthesisVoice | null {
  const own = synth()?.getVoices().filter((v) => v.localService && /^en/i.test(v.lang)) ?? [];
  const rank = (v: SpeechSynthesisVoice) => { const i = ['en-gh', 'en-ng', 'en-za', 'en-gb'].indexOf(v.lang.toLowerCase().replace('_', '-')); return i < 0 ? 9 : i; };
  return own.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Phones only speak after a tap has asked them to once. */
export function wakeVoice() { const s = synth(); if (s) { s.getVoices(); s.speak(new SpeechSynthesisUtterance('')); } }
export const hush = () => synth()?.cancel();
export function speak(text: string, volume: number, big: boolean) {
  const s = synth(), v = voice();
  if (!s || !v || volume <= 0) return;
  if (s.speaking) { if (!big) return; s.cancel(); }
  const u = new SpeechSynthesisUtterance(text.replace(/(\d+)-(\d+)/g, '$1, $2'));
  u.voice = v; u.lang = v.lang; u.volume = volume; u.rate = 1.1; u.pitch = big ? 1.15 : 1;
  s.speak(u);
}
