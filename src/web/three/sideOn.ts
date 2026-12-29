/** Stick or keys (x right, y down) to pitch directions for the side-on camera. */
export const sideOn = (m: { x: number; y: number }) => ({ x: m.y, y: -m.x });
