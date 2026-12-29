/** Stick or keys (x right, y down) to pitch directions, for a camera turned `yaw` radians right of straight ahead. */
export const toPitch = (m: { x: number; y: number }, yaw: number) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: m.x * c - m.y * s, y: m.x * s + m.y * c };
};
