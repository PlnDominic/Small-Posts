// Who this phone has blocked. Players have no public identity, so each phone keeps a random number
// that goes with its match setup; blocking remembers the other phone's number here.
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const ME = 'small-poles-player', BLOCKED = 'small-poles-blocked';

function list(store: Store): string[] {
  try { const x = JSON.parse(store.getItem(BLOCKED) ?? '[]'); return Array.isArray(x) ? x : []; } catch { return []; }
}
export function playerId(store: Store): string {
  let id = store.getItem(ME);
  if (!id) store.setItem(ME, (id = crypto.randomUUID()));
  return id;
}
export const isBlocked = (store: Store, id = '') => !!id && list(store).includes(id);
export function block(store: Store, id: string) {
  if (id && !isBlocked(store, id)) store.setItem(BLOCKED, JSON.stringify([...list(store), id].slice(-200)));
}
