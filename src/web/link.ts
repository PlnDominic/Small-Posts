// The direct line between two phones (WebRTC). /api/room only introduces them; the match itself
// does not pass through our server. There is no relay, so some mobile networks will not connect.
const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };

export interface Link { send(message: object): void; close(): void }
export interface Handlers { open(link: Link): void; message(data: unknown): void; lost(why: string): void; code?(code: string): void }

export const canLink = () => location.protocol === 'https:' && location.hostname.endsWith('.vercel.app') && typeof RTCPeerConnection !== 'undefined';
const APART = 'The two phones could not reach each other. Some mobile networks block a direct link: try the same Wi-Fi.';

const post = async (body: object) => {
  const res = await fetch('/api/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, data: res.status === 200 ? await res.json() : null };
};
/** The offer or answer with its addresses in it, or what has been found after three seconds. */
const gathered = (pc: RTCPeerConnection) => new Promise<string>((done) => {
  const end = () => done(pc.localDescription!.sdp);
  if (pc.iceGatheringState === 'complete') return end();
  pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && end());
  setTimeout(end, 3000);
});

/** Returns a function that gives up the line. */
function open(as: 'host' | 'guest', code: string, on: Handlers) {
  const pc = new RTCPeerConnection(ICE);
  let over = false, timer = 0, heard = 0, beat = 0;
  const close = () => { over = true; clearTimeout(timer); clearInterval(heard); clearInterval(beat); pc.close(); };
  const fail = (why: string) => { if (!over) { close(); on.lost(why); } };
  const use = (dc: RTCDataChannel) => {
    let last = Date.now();
    dc.onopen = () => {
      joined = true; clearTimeout(timer);
      // each side says it is still there, also at full time when the match sends nothing
      beat = window.setInterval(() => { if (dc.readyState === 'open') dc.send('{"t":"hb"}'); }, 1500);
      heard = window.setInterval(() => { if (Date.now() - last > 15_000) fail('Your friend has gone quiet. The match is over.'); }, 1000);
      on.open({ send: (m) => { if (dc.readyState === 'open') dc.send(JSON.stringify(m)); }, close });
    };
    dc.onmessage = (e) => {
      last = Date.now();
      if (typeof e.data !== 'string' || e.data.length > 20_000) return;
      let data: unknown;
      try { data = JSON.parse(e.data); } catch { return; }
      on.message(data);
    };
    dc.onclose = () => fail('Your friend left the match.');
  };
  // a first failure is not the end: the other phone may only be away in Messages. The timers below decide.
  let joined = false;
  pc.onconnectionstatechange = () => { if (joined && pc.connectionState === 'failed') fail(APART); };

  const host = async () => {
    use(pc.createDataChannel('match'));
    await pc.setLocalDescription(await pc.createOffer());
    const made = await post({ offer: await gathered(pc) });
    if (!made.data) return fail(made.status === 429 ? 'Too many tries. Wait a little and try again.' : 'Could not make a code. Try again later.');
    if (over) return;
    on.code?.(made.data.code);
    let looks = 0;
    const look = async () => {
      if (over) return;
      if (++looks > 40) return fail('Nobody joined. Make a new code when your friend is ready.');
      const res = await fetch(`/api/room?code=${made.data.code}&want=answer`).catch(() => null);
      if (over) return;
      if (res?.ok) {
        await pc.setRemoteDescription({ type: 'answer', sdp: (await res.json()).sdp });
        timer = window.setTimeout(() => fail(APART), 20_000);
      } else timer = window.setTimeout(() => look().catch(() => fail('The internet dropped. Try again.')), 3000);
    };
    timer = window.setTimeout(() => look().catch(() => fail('The internet dropped. Try again.')), 3000);
  };
  const guest = async () => {
    const res = await fetch(`/api/room?code=${encodeURIComponent(code)}&want=offer`);
    if (!res.ok) return fail('No match with that code. Check the letters, or ask for a new one.');
    pc.ondatachannel = (e) => use(e.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: (await res.json()).sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    const sent = await post({ code, answer: await gathered(pc) });
    if (sent.status !== 204) return fail(sent.status === 409 ? 'Someone else has already joined that match.' : 'Could not join. Ask your friend for a new code.');
    timer = window.setTimeout(() => fail(APART), 90_000);
  };
  (as === 'host' ? host() : guest()).catch(() => fail('The internet dropped. Try again.'));
  return close;
}
export const hostLink = (on: Handlers) => open('host', '', on);
export const joinLink = (code: string, on: Handlers) => open('guest', code, on);
