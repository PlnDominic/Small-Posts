import { addHead, loadHeads } from '../src/web/three/faces';
import { it, expect } from 'vitest';
import * as THREE from 'three';
import { buildScene } from '../src/web/three/render3d';
import { pose, person } from '../src/web/three/people';
import { toPitch } from '../src/web/three/heading';
import { hairStyle } from '../src/web/three/hair';
import { AVATARS, avatarIndex, BOOTS, loadSquad, clean, defaults, HAIR, proportions } from '../src/web/three/look';
import { createState, goalY, FIELD } from '../src/game/sim';
import { hdrSky } from '../src/web/three/sky';
import { subdivide } from '../src/web/three/subdivide';
import { rainAt } from '../src/web/three/weather';
import { normalsFrom } from '../src/web/three/textures';

it('keeps its lights after the scenery is baked', () => {
  // no canvas in tests: textures fall back to flat colours
  (globalThis as { document?: unknown }).document = { createElement: () => ({ getContext: () => null }) };
  const lights = buildScene(false).scene.children.filter((o) => o instanceof THREE.Light);
  expect(lights.length).toBe(2);
});

it('builds every body shape with full skin weights', () => {
  for (const shape of ['player', 'elder', 'woman'] as const)
    for (const far of [false, true]) {
      const mesh = person({ shirt: '#000', shorts: '#000', skin: '#000', shape, far }).root.children[0] as THREE.SkinnedMesh;
      const w = mesh.geometry.attributes.skinWeight;
      for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 1);
      const index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i++) expect(index.getX(i)).toBeLessThan(w.count);
    }
});

it('watches from the side, close, attacking left to right', () => {
  const world = buildScene(false);
  world.setAspect(1.8);
  const s = createState();
  world.update(s, 0.016, true);
  world.camera.updateMatrixWorld(true);
  const me = s.players[s.active];
  const you = new THREE.Vector3((me.pos.x - FIELD.w / 2) * 0.3, 1, (me.pos.y - FIELD.h / 2) * 0.3);
  expect(world.camera.position.x).toBeGreaterThan(you.x + 4); // on the touchline
  expect(world.camera.position.distanceTo(you)).toBeLessThan(12); // and close
  expect(Math.abs(you.clone().project(world.camera).x)).toBeLessThan(0.8);
  const ahead = you.clone().setZ(you.z - 3).project(world.camera).x; // toward the goal you attack
  expect(ahead).toBeGreaterThan(you.clone().project(world.camera).x);
  expect(toPitch({ x: 1, y: 0 }, -Math.PI / 2).y).toBeCloseTo(-1); // stick right attacks
});

it('keeps the planted foot on the ground while walking and running', () => {
  const p = person({ shirt: '#000', shorts: '#000', skin: '#000' });
  for (const speed of [0, 1.5, 6])
    for (let i = 0; i < 16; i++) {
      pose(p, { speed, stride: (i / 16) * Math.PI * 2 });
      p.root.updateMatrixWorld(true);
      const low = Math.min(...(['footL', 'footR'] as const).map((n) => p.bones[n].getWorldPosition(new THREE.Vector3()).y));
      expect(low).toBeGreaterThan(-0.02);
      expect(low).toBeLessThan(0.25);
    }
});

it('patches the body shader where three.js expects it, and makes a finite HDR sky', () => {
  const mesh = person({ shirt: '#000', shorts: '#000', skin: '#000' }).root.children[0] as THREE.SkinnedMesh;
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  (mesh.material as THREE.Material).onBeforeCompile(shader as never, undefined as never);
  expect(shader.vertexShader).toContain('vSurface = bodyKind');
  for (const bit of ['roughnessFactor = vSurface.x', 'grain(vBody', 'totalEmissiveRadiance += vSurface.y']) expect(shader.fragmentShader).toContain(bit);
  const sky = hdrSky(new THREE.Vector3(14, 20, 12)).image.data as Uint16Array;
  const values = Array.from(sky, (h) => THREE.DataUtils.fromHalfFloat(h));
  expect(values.every(Number.isFinite)).toBe(true);
  expect(values.some((x) => x > 5)).toBe(true); // the sun is far brighter than white
});

it('subdivides without opening gaps, and shares points between neighbours', () => {
  const quad = { position: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], normal: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], bone: Array(16).fill(0), weight: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], region: [0, 0, 0, 0], ao: [1, 1, 1, 1], index: [0, 1, 2, 0, 2, 3] };
  const all = subdivide(quad, () => true);
  expect(all.index.length).toBe(8 * 3);
  expect(all.region.length).toBe(9); // 4 corners and 5 edge midpoints, the diagonal shared
  expect(all.weight.length).toBe(9 * 4);
  expect(subdivide(quad, (a, b) => a === 0 && b === 1).index.length).toBe(5 * 3);
});

it('rains in the middle of a changing match, and never or always when set', () => {
  expect([rainAt('Changing', 0), rainAt('Changing', 40), rainAt('Changing', 70), rainAt('Clear', 40), rainAt('Rain', 0)]).toEqual([0, 1, 0, 0, 1]);
});

it('turns a flat height painting into a flat normal map', () => {
  expect(Array.from(normalsFrom(new Uint8ClampedArray(4 * 4 * 4).fill(200), 4, 2).slice(0, 4))).toEqual([128, 128, 255, 255]);
});

it('builds every hairstyle and checks a saved squad before using it', () => {
  const scalp = Array.from({ length: 80 }, (_, i) => new THREE.Vector3(Math.cos(i) * 0.08, 0.14 + (i % 5) * 0.01, Math.sin(i * 1.7) * 0.09));
  const built = HAIR.filter((style) => hairStyle(style, scalp));
  expect(built).toEqual(['Afro', 'Short twists', 'Dreadlocks', 'Braids', 'High top', 'Tied locs', 'Coils']);
  expect(clean({ name: '  A very long name indeed ', number: 500, hair: 99, skin: 2 }, 0)).toEqual({ ...defaults(0), name: 'A very long', skin: 2 });
  expect(clean('nonsense', 1)).toEqual(defaults(1));
});

it('lays a fallen player down and stands them up again', () => {
  const p = person({ shirt: '#000', shorts: '#000', skin: '#000' });
  p.root.rotation.x = 0;
  pose(p, { fall: 0.4 });
  expect(p.root.rotation.x).toBeGreaterThan(1);
  p.root.rotation.x = 0;
  pose(p, { fall: 0.99 });
  expect(p.root.rotation.x).toBeLessThan(0.2);
});

it('keeps your player clear of the foot of the screen and brings the goal into view', () => {
  const world = buildScene(false);
  world.setAspect(2.1);
  const s = createState();
  const me = s.players[s.active], project = (x: number, y: number, h = 0) => new THREE.Vector3((x - FIELD.w / 2) * 0.3, h, (y - FIELD.h / 2) * 0.3).project(world.camera);
  for (const [x, y, ballX] of [[72, 75, 10], [10, 75, 70], [38, 36, 38], [60, 30, 20]]) {
    me.pos = { x, y }; s.ball.pos = { x: ballX, y }; s.ball.owner = null;
    world.update(s, 0.016, true); world.camera.updateMatrixWorld(true);
    const feet = project(x, y);
    expect(feet.y).toBeGreaterThan(-0.75);
    expect(Math.abs(feet.x)).toBeLessThan(0.8);
  }
  me.pos = { x: 38, y: 40 }; s.ball.pos = { x: 38, y: 34 };
  world.update(s, 0.016, true); world.camera.updateMatrixWorld(true);
  expect(Math.abs(project(38, goalY(1), 0.4).x)).toBeLessThan(0.95); // the goal is in view
  expect(world.goalOff()).toBeNull();
  me.pos = { x: 38, y: 110 }; s.ball.pos = { x: 38, y: 108 };
  world.update(s, 0.016, true);
  expect(world.goalOff()?.side).toBe('right');
});

it('switches park and time of day, and shows only the players in the match', () => {
  const world = buildScene(false);
  world.setAspect(0.55);
  world.setPark('astro', true);
  const pitch = world.scene.getObjectByName('ground') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const dim = pitch.material.userData.lineDim;
  expect(dim.value).toBeGreaterThan(0);
  expect(dim.value).toBeLessThan(1);
  world.setPark('astro', false);
  expect(dim.value).toBe(0);
  for (const teamSize of [1, 5]) {
    const s = createState('normal', Math.random, { ...createState().rules, teamSize });
    for (const park of ['astro', 'clay', 'sand'] as const) { world.setPark(park, park === 'astro'); world.update(s, 0.016, true); }
    expect(world.scene.children.filter((o) => o.visible && o.scale.y > 1.05 && o.children.some((c) => c instanceof THREE.SkinnedMesh)).length).toBeGreaterThanOrEqual(teamSize * 2);
  }
});

it('keeps saved players and applies each avatar independently of the shirt number', () => {
  expect(clean({ build: 99 }, 0).build).toBe(defaults(0).build);
  expect(clean({ hair: 6 }, 0)).toEqual({ ...defaults(0), hair: 6 });
  AVATARS.forEach((a, i) => {
    const player = clean({ ...defaults(8), ...a }, 8);
    expect(avatarIndex(player)).toBe(i);
    expect(player.name).toBe(defaults(8).name);
    expect(player.number).toBe(defaults(8).number);
    expect(proportions({ ...player, number: 99 })).toEqual(proportions(player));
  });
});

it('keeps the football boots on the animated feet and shares the pair geometry', () => {
  const kit = { shirt: '#fff', shorts: '#111', skin: '#63391f', shoes: '#a8461f', number: 7 };
  const player = person(kit);
  const left = player.bones.footL.getObjectByName('BootL') as THREE.Mesh;
  const right = player.bones.footR.getObjectByName('BootR') as THREE.Mesh;
  expect(left.geometry).toBe(right.geometry);
  expect(left.geometry.index!.count / 3).toBeLessThan(700);
  pose(player, { kick: 0.65 });
  player.root.updateMatrixWorld(true);
  expect(right.getWorldPosition(new THREE.Vector3()).distanceTo(player.bones.footR.getWorldPosition(new THREE.Vector3()))).toBeCloseTo(0.008);
  expect(person({ ...kit, far: true }).root.getObjectByName('BootL')).toBeUndefined();
});

it('keeps the two laceless designs selectable without changing older colour slots', () => {
  expect(BOOTS.slice(0, 5)).toEqual(['#cfcabd', '#1d1d24', '#a8461f', '#7f9230', '#8c2222']);
  const designs = AVATARS.slice(0, 2).map((avatar, i) => {
    const look = clean(avatar, i);
    expect(look.boots).toBe(5 + i);
    const p = person({ shirt: '#fff', shorts: '#111', skin: '#63391f', shoes: BOOTS[look.boots], number: 7 });
    const boot = p.bones.footL.getObjectByName('BootL') as THREE.Mesh;
    expect(boot.geometry.attributes.uv.count).toBe(boot.geometry.attributes.position.count);
    return boot;
  });
  expect(designs[0].geometry).toBe(designs[1].geometry);
  expect(designs[0].material).not.toBe(designs[1].material);
});

it('gives Kudom the Tetteh preset and every roster member a different face', () => {
  const squad = loadSquad();
  expect(squad[0].name).toBe('Kudom');
  expect(AVATARS[avatarIndex(squad[0])].title).toBe('Tetteh');
  expect(squad.map(c => AVATARS[avatarIndex(c)].title)).toEqual([
    'Tetteh', 'Kweku', 'Nii', 'Kobby', 'Kofi', 'Mensah',
    'Ben', 'Anokye', 'Suncity', 'Richie', 'Kojo', 'Damptey',
  ]);
  expect(new Set(squad.map(avatarIndex)).size).toBe(12);
  expect(squad.map(c => c.name)).toEqual(Array.from({ length: 12 }, (_, i) => defaults(i).name));
  expect(new Set(squad.map(c => c.face)).size).toBe(12);
});

it('supports the seven reference boot designs on both feet', () => {
  expect(BOOTS.slice(5)).toHaveLength(7);
  for (const shoes of BOOTS.slice(5)) {
    const p = person({ shirt: '#fff', shorts: '#111', skin: '#63391f', shoes, number: 9 });
    const l = p.bones.footL.getObjectByName('BootL') as THREE.Mesh;
    const r = p.bones.footR.getObjectByName('BootR') as THREE.Mesh;
    expect(l.geometry).toBe(r.geometry);
    expect(l.geometry.index!.count / 3).toBeLessThan(750);
    l.geometry.computeBoundingBox();
    const box = l.geometry.boundingBox!;
    const size = box.getSize(new THREE.Vector3());
    expect(size.x).toBeLessThan(.098);
    expect(size.z).toBeGreaterThan(.24);
    expect(size.z).toBeLessThan(.26);
    expect(box.min.z).toBeGreaterThan(-.055); // heel behind ankle pivot
    expect(box.min.y).toBeCloseTo(-.0951, 4); // studs still reach the ground
  }
});

it('uses a reduced match face and the same animated portrait on each return to the squad', () => {
  const heads = loadHeads();
  expect(new Set(AVATARS.map(a => a.face)).size).toBe(17);
  AVATARS.forEach((preset) => {
    const look = clean(preset, 0);
    const p = person({ shirt: '#fff', shorts: '#eee', skin: '#75442a', style: HAIR[look.hair], face: look.face });
    const show = addHead(p, heads, look);
    const portrait = p.bones.head.getObjectByName('Portrait') as THREE.Mesh;
    const field = portrait.geometry;
    expect(field.index!.count / 3).toBeLessThan(7000);
    const mood = { blink: .5, shout: 0, grin: .2, dismay: 0 };
    show(false, mood);
    expect(portrait.morphTargetInfluences).toEqual([.5, 0, .2, 0]);
    show(true, mood);
    const detail = portrait.geometry;
    expect(detail.index!.count).toBeGreaterThan(field.index!.count);
    expect(detail.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(portrait.morphTargetInfluences).toEqual([.5, 0, .2, 0]);
    show(false, { ...mood, dismay: .7 });
    expect(portrait.morphTargetInfluences).toEqual([.5, 0, .2, .7]);
    expect(portrait.geometry).toBe(field);
    show(true, mood);
    expect(portrait.geometry).toBe(detail);
  });
});

it('keeps the neckline and waistband closed as the shirt moves', () => {
  const p = person({ shirt: '#fff', shorts: '#222', skin: '#75442a', number: 10, shoes: BOOTS[7] });
  const body = p.root.children[0] as THREE.SkinnedMesh;
  const pos = body.geometry.attributes.position;
  const regions: Uint8Array = p.root.userData.region;
  const key = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)].join();
  const shirt = new Map<string, number>();
  regions.forEach((r, i) => { if (r === 1) shirt.set(key(i), i); });
  const seams: [number, number][] = [];
  regions.forEach((r, i) => {
    const other = shirt.get(key(i));
    if (other !== undefined && (r === 2 || (r === 0 && Math.abs(pos.getX(i)) < .12))) seams.push([i, other]);
  });
  for (const region of [0, 2]) expect(seams.filter(([i]) => regions[i] === region).length).toBeGreaterThan(20);
  const idle = body.morphTargetInfluences!.slice();
  for (const motion of [{ speed: 7, stride: 1.5 }, { kick: .6 }]) {
    pose(p, motion);
    p.root.updateMatrixWorld(true);
    expect(body.morphTargetInfluences).not.toEqual(idle);
    for (const [a, b] of seams) {
      const vertex = (i: number) => body.getVertexPosition(i, new THREE.Vector3());
      expect(vertex(a).distanceTo(vertex(b))).toBeLessThan(.00001);
    }
  }
});

it('turns heads and shoulders toward the ball, not to behind them', async () => {
  const { gazeAt, watchFor } = await import('../src/web/three/people');
  expect(gazeAt(0.5)).toBeCloseTo(0.5);
  expect(gazeAt(2)).toBeCloseTo(1.15);
  expect(gazeAt(3)).toBe(0);
  const p = person({ shirt: '#000', shorts: '#000', skin: '#000' });
  const ahead = () => { p.root.updateMatrixWorld(true); return new THREE.Vector3(0, 0, 1).applyQuaternion(p.bones.head.getWorldQuaternion(new THREE.Quaternion())); };
  pose(p, {}); const before = ahead();
  pose(p, {}); watchFor(p, 1); const after = ahead();
  expect(Math.atan2(after.x, after.z) - Math.atan2(before.x, before.z)).toBeCloseTo(1, 0);
  expect(after.x).toBeGreaterThan(before.x + 0.5); // the side the ball is on
});
