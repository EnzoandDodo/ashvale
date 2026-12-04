// Three.js WebGPU renderer for Ashvale (falls back to WebGL 2 automatically).
import * as THREE from 'three/webgpu';
import { pass, time, positionWorld, positionLocal, positionGeometry, sin, mix, color, texture, uniform, float, vec2, vec3, vec4, screenUV, smoothstep, pow, step, normalView, positionViewDirection, dot, clamp, attribute, fract, floor, normalGeometry, abs } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { KINDS, KI, TILES, TEAM_COLORS, footprint, heroMaxHp, BUFF, JOB, canRank, maxHpOf } from './data.js';
import { FX, makeCloudTex } from './fx.js';
import { MODELS, CAP, CRITTERS, METAL, AXIS, T, T2, pivots, SCAFFOLD, RUBBLE } from './models.js';
const CREEP = 5, NEUTRAL = 4;
const hitName = k => k.b ? 'hitBuilding' : (k.armor >= 2 || k.hero || k.id === 'stonehide') ? 'hitMetal' : 'hitFlesh';
const shotName = k => k.role === 'tower' ? 'tower' : k.id === 'spearman' ? 'throw' : (k.id === 'hexer' || k.id === 'sage' || k.id === 'seer' || k.id === 'priest' || k.id === 'mender') ? 'magic' : 'bow';
const dieName = k => k.b ? 'collapse' : (k.id === 'ashwolf' || k.id === 'spiritwolf') ? 'dieBeast' : k.id === 'stonehide' ? 'dieStone' : 'dieHuman';

const PI = Math.PI;
const tmpM = new THREE.Matrix4(), tmpA = new THREE.Matrix4(), tmpB = new THREE.Matrix4(), tmpP = new THREE.Matrix4(), tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const tmpE = new THREE.Euler(), tmpV2 = new THREE.Vector3(), tmpQ2 = new THREE.Quaternion(), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const rnd = (a, b) => a + Math.random() * (b - a);
const hash = i => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
// Ranged attacks that fly as glowing bolts: core colour (HDR) and light colour.
// Friend-or-foe colours (you / allies / enemies) and job colours for your own units.
export const FOF = { me: '#3d8bff', ally: '#25c7b0', enemy: '#e4392e', creep: '#ff9a3a', neutral: '#ffd34d' };
export const JOB_COL = { [JOB.idle]: '#f2f2f2', [JOB.move]: '#7cc8ff', [JOB.amove]: '#7cc8ff', [JOB.fight]: '#ff7a1a', [JOB.gold]: '#ffd23a', [JOB.lumber]: '#62d65a', [JOB.build]: '#c08cff', [JOB.cast]: '#ff7a1a' };
const PROJ = {
  tower: { c: [3.4, 1.5, 0.45], L: [1, 0.5, 0.15], s: 0.34 },
  spire: { c: [1.3, 3.2, 0.5], L: [0.45, 1, 0.2], s: 0.3 },
  sage: { c: [3.2, 2.8, 1.4], L: [1, 0.88, 0.5], s: 0.3 },
  seer: { c: [1.1, 3.2, 1.5], L: [0.4, 1, 0.55], s: 0.3 },
  hexer: { c: [2.3, 0.8, 3.4], L: [0.7, 0.3, 1], s: 0.27 },
  priest: { c: [2.6, 2.6, 2.0], L: [0.9, 0.9, 0.7], s: 0.22 },
  mender: { c: [1.4, 2.8, 1.0], L: [0.5, 1.0, 0.4], s: 0.22 },
};
// Weapon trails for heroes; everyone else gets a faint grey streak.
const TRAIL = { warden: [1.2, 1.5, 2.1], reaver: [2.2, 0.8, 0.35] };
const growOf = (k, ex) => k.hero ? 1 + ((ex || 1) - 1) * 0.021 : canRank(k) ? 1 + ((ex || 1) - 1) * 0.075 : 1;
const AURA = { warden: [0.5, 0.9, 1.2], sage: [1.2, 1.0, 0.45], reaver: [1.2, 0.35, 0.15], seer: [0.45, 1.2, 0.35] };
// Chimneys and smoke holes (model space) that puff smoke on finished buildings.
const CHIMNEY = { forge: [0.48, 2.3, -0.5], barracks: [-1.0, 2.82, -0.6], lodge: [0.7, 3.52, -0.5], bonecraft: [-0.42, 2.1, -0.5], farm: [-0.65, 1.62, -0.6], burrow: [0.42, 1.56, -0.25],
  hall: [-0.8, 3.82, -0.75], tower: [0.38, 3.92, -0.38], warcamp: [-0.8, 2.67, -0.65], spire: [0.32, 3.98, 0.32] };
// Surface drawing for building parts, in the manner of an old architectural plate:
// 1 roof tiles / shingles, 2 lap siding and planks, 3 cut stone blocks, 4 brick.
const ROOFG = new Set(['ridge', 'pyr', 'cone', 'cap', 'gable', 'gambrel', 'wedge', 'hip', 'mansard', 'bell']);
const PAT_COL = { '#ebe1c8': 2, '#5e4128': 2, '#a7875f': 2, '#77603f': 2, '#a99f8f': 3, '#7e7668': 3, '#9c4a32': 4, '#b85a3c': 4 };
function patOf(q) {
  if (q.t) return { tile: 1, side: 2, stone: 3, brick: 4 }[q.t] || 0;
  if ((q.c === 'team' || q.c === 'team2') && ROOFG.has(q.g)) return 1;
  if (q.g === 'ico' || q.g === 'sph' || q.g === 'horn' || Math.min(...q.s) < 0.12) return 0;
  return PAT_COL[q.c] || 0;
}
// Where the smith's hammer lands (model space), for sparks in time with the strike.
const ANVIL = { forge: [0.5, 0.52, 1.0], bonecraft: [-0.05, 0.32, 0.98] };
const lerpAng = (a, b, t) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return a + d * t; };

// an extruded profile: pts are (z, y) corners; the prism runs along x from -.5 to .5
function prism(pts) {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const [a, b] of pts.slice(1)) sh.lineTo(a, b); sh.lineTo(pts[0][0], pts[0][1]);
  return new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5).rotateY(PI / 2);
}
// a hipped roof: four slopes meeting at a short ridge along x
function hipRoof() {
  const v = (x, y, z) => [x, y, z], A = v(-.5, -.5, -.5), B = v(.5, -.5, -.5), C = v(.5, -.5, .5), D = v(-.5, -.5, .5), E = v(-.22, .5, 0), F = v(.22, .5, 0);
  const tris = [[D, C, F], [D, F, E], [B, A, E], [B, E, F], [C, B, F], [A, D, E], [A, B, C], [A, C, D]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); g.computeVertexNormals(); return g;
}
function geo(kind) {
  switch (kind) {
    case 'cone': return new THREE.ConeGeometry(.5, 1, 8).translate(0, 0, 0);
    case 'pyr': return new THREE.ConeGeometry(.707, 1, 4).rotateY(PI / 4);
    case 'cyl': return new THREE.CylinderGeometry(.5, .5, 1, 10);
    case 'ico': return new THREE.IcosahedronGeometry(.5, 0);
    case 'ridge': return new THREE.BoxGeometry(1, .7071, .7071).rotateX(PI / 4);
    case 'sph': return new THREE.IcosahedronGeometry(.5, 1);
    case 'cap': return new THREE.SphereGeometry(.5, 9, 4, 0, PI * 2, 0, PI / 2).scale(1, 2, 1).translate(0, -.5, 0);
    // a round-topped arch (doorways, windows): flat bottom at -.5, half-round top reaching +.5, depth along z
    case 'arch': {
      const sh = new THREE.Shape(); sh.moveTo(-.5, -.5); sh.lineTo(.5, -.5); sh.lineTo(.5, 0); sh.absarc(0, 0, .5, 0, PI, false); sh.lineTo(-.5, -.5);
      return new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -.5);
    }
    // a curved tusk or horn: a cone bending toward +z as it rises
    case 'horn': {
      const g = new THREE.ConeGeometry(.5, 1, 7, 5), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5; p.setZ(i, p.getZ(i) + .55 * t * t); }
      g.computeVertexNormals(); return g;
    }
    // Roof shapes (unit box, base at y -.5; ridges run along x). Profiles are drawn in (z, y) and extruded along x.
    case 'gable': return prism([[-.5, -.5], [.5, -.5], [0, .5]]);
    case 'gambrel': return prism([[-.5, -.5], [.5, -.5], [.4, .05], [0, .5], [-.4, .05]]);
    case 'wedge': return prism([[.5, -.5], [-.5, -.5], [.5, .5]]); // lean-to: high at the back, low at the front
    case 'hip': return hipRoof();
    // four-sided mansard: steep lower slopes, then a low cap
    case 'mansard': return new THREE.LatheGeometry([[.707, -.5], [.6, .22], [.34, .42], [.001, .5]].map(([r, y]) => new THREE.Vector2(r, y)), 4).rotateY(PI / 4);
    // bell / ogee roof for towers and cupolas: flared foot, swelling shoulder, pointed top
    case 'bell': return new THREE.LatheGeometry([[.56, -.5], [.5, -.42], [.47, -.28], [.42, -.12], [.32, .05], [.2, .2], [.12, .32], [.07, .42], [.001, .5]].map(([r, y]) => new THREE.Vector2(r, y)), 10);
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

// Flag an instanced mesh's first n instances for upload (not the whole buffer, which can hold hundreds more).
function markUsed(mesh, n) {
  const m = mesh.instanceMatrix, c = mesh.instanceColor;
  m.clearUpdateRanges(); m.addUpdateRange(0, n * 16); m.needsUpdate = true;
  if (c) { c.clearUpdateRanges(); c.addUpdateRange(0, n * 3); c.needsUpdate = true; }
}
// Bake a list of [geometry, matrix, colour] into one geometry with vertex colours.
// shadeH (buildings): bake a hand-painted look into the vertex colours: darker, cooler feet fading up into
// sunlit tops, brighter upward faces, darker undersides, and a small colour wobble from part to part.
// unit (figures): a gentler version of the same bake, so feet sit in shade and shoulders and heads catch the light.
function mergeParts(list, shadeH, unit) {
  const pos = [], nor = [], col = [], pat = [], c = new THREE.Color();
  let pi = 0;
  for (const [g0, B, hex, pt] of list) {
    const g = (g0.index ? g0.toNonIndexed() : g0.clone()).applyMatrix4(B), p = g.attributes.position.array, n = g.attributes.normal.array;
    c.set(hex); for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    if (shadeH) {
      const wob = 0.94 + 0.12 * ((Math.sin(++pi * 12.9898) * 43758.5453) % 1 + 1) % 1, foot = Math.min(1.3, shadeH * 0.4);
      for (let i = 0; i < p.length / 3; i++) {
        const y = p[i * 3 + 1], ny = n[i * 3 + 1], t = Math.max(0, Math.min(1, y / foot)), sm = t * t * (3 - 2 * t);
        const k = unit ? (0.97 + (wob - 1) * 0.4) * (0.7 + 0.3 * sm + 0.12 * Math.max(0, y / shadeH - 0.55)) * (ny > 0.55 ? 1.1 : ny < -0.5 ? 0.72 : 1)
          : wob * (0.58 + 0.42 * sm + 0.1 * Math.max(0, y / shadeH - 0.5)) * (ny > 0.55 ? 1.12 : ny < -0.5 ? 0.66 : 1);
        col.push(c.r * k * (0.94 + 0.06 * sm), c.g * k * (0.96 + 0.04 * sm), c.b * k);
      }
    } else for (let i = 0; i < p.length / 3; i++) col.push(c.r, c.g, c.b);
    if (shadeH && !unit) for (let i = 0; i < p.length / 3; i++) pat.push(pt || 0);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (shadeH && !unit) out.setAttribute('pat', new THREE.Float32BufferAttribute(pat, 1));
  out.computeBoundingSphere(); return out;
}

export class View {
  constructor(canvas, overlay) {
    this.canvas = canvas; this.ov = overlay; this.ctx = overlay.getContext('2d');
    this.an = {}; this.whiteC = new THREE.Color(1, 1, 1); this.anDead = { swing: -0.6, armL: -0.4, headX: 0.4, cape: 0.5, legL: -0.25, legR: 0.15 }; this.pctx = {};
    this.ents = new Map(); this.sel = new Set(); this.hover = 0; this.mySlot = 0; this.teams = [1, 2, 3, 4];
    this.cam = { x: 32, z: 40, d: 30, tx: 32, tz: 40, td: 30, pitch: 0.98 };
    this.snapInt = 0.05; this.clock = 0; this.fxMax = 0; this.trSeen = 0; this.removed = new Set();
    this.floaters = []; this.parts = []; this.arrows = []; this.rings = []; this.markers = []; this.showAllBars = false;
    this.onFx = () => {}; this.onSound = () => {}; this.onAlert = () => {}; this.onEvent = () => {};
    this.marks = []; this.corpses = []; this.fof = true; this.jobs = 'all'; this.ocols = TEAM_COLORS.map(c => new THREE.Color(c));
    this.quiet = false; this.combat = 0; this.appliedOnce = false; this.pings = [];
    this.opts = { shadows: true, bloom: true, scale: 1 };
    this.fogOn = false; this.fogT = 0; this.vis = null; this.explored = null;
  }
  async init(opts = {}) {
    Object.assign(this.opts, opts);
    // Some browsers (in-car and older embedded Chromium) report WebGPU but fail to start it. Try it first on a scratch
    // canvas, so the real canvas is still free to fall back to WebGL 2 if that fails.
    let force = !!opts.forceWebGL;
    if (!force) {
      try {
        const t = new THREE.WebGPURenderer({ canvas: document.createElement('canvas'), antialias: true });
        await Promise.race([t.init(), new Promise((_, no) => setTimeout(() => no(new Error('WebGPU start timed out')), 8000))]);
        t.dispose();
      } catch (e) { console.warn('WebGPU could not start, using WebGL 2', e); force = true; }
    }
    this.fellBack = force && !opts.forceWebGL;
    if (force) {
      // WebGL 2 must hand out a context; if a scratch canvas gets none, the browser has 3D switched off or blocked
      // (often after the graphics chip crashed), so say that instead of failing deep inside the renderer.
      const t = document.createElement('canvas'), gl2 = t.getContext('webgl2');
      if (!gl2) { const e = new Error(document.createElement('canvas').getContext('webgl') ? 'WebGL 2 is not available (only WebGL 1)' : 'WebGL is switched off or blocked in this browser'); e.code = 'nogl'; throw e; }
      const lose = gl2.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    }
    const r = this.renderer = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: true, forceWebGL: force });
    await r.init();
    // if the graphics chip gives up mid-game, remember it, so the next start uses lighter settings
    this.canvas.addEventListener('webglcontextlost', () => this.onGpuLost && this.onGpuLost());
    if (r.backend && r.backend.device && r.backend.device.lost) r.backend.device.lost.then(i => { if (i && i.reason !== 'destroyed' && this.onGpuLost) this.onGpuLost(); });
    this.backend = r.backend && r.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.08;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color('#2b3636');
    sc.fog = new THREE.Fog('#2b3636', 40, 90);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 220);
    // Painterly lighting: a cool sky and warm bounce, a golden key sun from the front left,
    // and a cool rim light from behind that outlines roofs, walls and figures.
    sc.add(new THREE.HemisphereLight('#c4d8ff', '#56402a', 1.0));
    const rim = this.rimL = new THREE.DirectionalLight('#9cc0ff', 0.85); sc.add(rim, rim.target);
    const sun = this.sun = new THREE.DirectionalLight('#ffe2b4', 2.75);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const S = sun.shadow.camera; S.left = -28; S.right = 28; S.top = 28; S.bottom = -28; S.near = 1; S.far = 90;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    sc.add(sun, sun.target);
    this.geos = Object.fromEntries(['box', 'cone', 'pyr', 'cyl', 'ico', 'ridge', 'sph', 'cap', 'arch', 'horn', 'gable', 'gambrel', 'wedge', 'hip', 'mansard', 'bell'].map(g => [g, geo(g)]));
    // Fog of war: one small texture (a texel per tile) sampled by every world material.
    this.fogTex = this.makeFogTex(1, 1); this.fogTex.image.data.fill(255); this.fogTex.needsUpdate = true;
    this.fogSize = uniform(new THREE.Vector2(64, 64)); this.fogU = uniform(0);
    this.fogNode = texture(this.fogTex, positionWorld.xz.div(this.fogSize));
    // Outside the map the fog texture would smear its edge outward, so use a flat 'explored' dimming there.
    const fp = positionWorld.xz.div(this.fogSize), inside = step(0, fp.x).mul(step(fp.x, 1)).mul(step(0, fp.y)).mul(step(fp.y, 1));
    this.fogF = mix(float(1), mix(float(0.36), this.fogNode.r, inside), this.fogU);
    // Cloud shadows: two layers of tiling noise drifting at different speeds.
    this.cloudTex = makeCloudTex();
    const cw = positionWorld.xz;
    const n1 = texture(this.cloudTex, cw.mul(0.011).add(time.mul(vec2(0.0042, 0.0026)))).r, n2 = texture(this.cloudTex, cw.mul(0.029).sub(time.mul(vec2(0.0021, 0.0034)))).r;
    this.cloudF = mix(float(0.7), float(1), smoothstep(0.36, 0.6, n1.mul(0.65).add(n2.mul(0.35))));
    this.envF = this.fogF.mul(this.cloudF);
    this.tcols = TEAM_COLORS.map(c => new THREE.Color(c));
    this.buildModels();
    this.buildFx();
    this.setupPost();
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  makeFogTex(w, h) {
    const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace;
    return t;
  }
  // Hand-drawn surface lines for buildings (see patOf), worked out from the model-space position so they stay put.
  patNode() {
    // joints run across a face: along x on faces turned toward z, along z on faces turned toward x
    const pt = attribute('pat', 'float'), p = positionGeometry, n = normalGeometry, xz = mix(p.x, p.z, step(abs(n.z), abs(n.x)));
    const rnd2 = (a, b) => fract(sin(a.mul(12.9898).add(b.mul(78.233))).mul(43758.5453));
    const band = (r, w) => smoothstep(0, w, r); // 0 on the line at the bottom of each course, 1 above it
    const joint = (c, w) => smoothstep(0, w, c).mul(smoothstep(1, 1 - w, c));
    // roof tiles: courses with a dark lip under each, staggered joints, each tile a little different
    const tr = p.y.mul(7.5), trow = floor(tr), tc = xz.mul(4.2).add(trow.mul(0.5)), tf = fract(tr);
    const tile = mix(float(0.55), float(1.04), band(tf, 0.2)).mul(mix(float(0.7), float(1), joint(fract(tc), 0.07))).mul(float(0.88).add(rnd2(trow, floor(tc)).mul(0.22)));
    // lap siding / planks: thin shadow lines and a soft gradient down each board
    const sr = fract(p.y.mul(9));
    const side = mix(float(0.6), float(1.04), band(sr, 0.16)).mul(float(0.95).add(sr.mul(0.05)));
    // cut stone: tall blocks, staggered, with mortar lines and some blocks darker than others
    const kr = p.y.mul(4.4), krow = floor(kr), kc = xz.mul(2.3).add(krow.mul(0.5));
    const stone = mix(float(0.62), float(1), band(fract(kr), 0.08)).mul(mix(float(0.65), float(1), joint(fract(kc), 0.05))).mul(float(0.86).add(rnd2(krow, floor(kc)).mul(0.24)));
    // brick: small courses with pale mortar
    const br = p.y.mul(11), brow = floor(br), bc = xz.mul(5.5).add(brow.mul(0.5));
    const brick = mix(float(1.45), float(1), band(fract(br), 0.12).mul(joint(fract(bc), 0.06))).mul(float(0.9).add(rnd2(brow, floor(bc)).mul(0.18)));
    const is = n => step(n - 0.5, pt).mul(step(pt, n + 0.5));
    const f = float(1).add(is(1).mul(tile.sub(1))).add(is(2).mul(side.sub(1))).add(is(3).mul(stone.sub(1))).add(is(4).mul(brick.sub(1)));
    return vec3(f, f, f);
  }
  mat(c, o = {}) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: o.rough ?? 0.75, metalness: o.metal ?? 0.05, flatShading: !!o.flat, vertexColors: !!o.vc, transparent: !!o.transparent, opacity: o.opacity ?? 1 });
    m.colorNode = (o.colorNode || color(c)).mul(o.noCloud ? this.fogF : this.envF);
    if (o.glow) m.emissiveNode = color(c).mul(o.glow).mul(this.fogF);
    // a soft warm rim where surfaces turn away from the camera, so chunky models read clearly against the ground
    else if (o.rim) m.emissiveNode = color('#ffd9a8').mul(pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), 3).mul(o.rim)).mul(this.fogF);
    return m;
  }
  setFog(on, mySlot, teams) {
    this.fogOn = !!on && mySlot >= 0; this.fogU.value = this.fogOn ? 1 : 0; this.fogT = 0;
    this.myTeam = mySlot >= 0 ? teams[mySlot] : -1;
  }
  visAt(x, z) { if (!this.fogOn || !this.vis) return true; const m = this.map, tx = Math.floor(x), tz = Math.floor(z); return tx >= 0 && tz >= 0 && tx < m.w && tz < m.h && this.vis[tz * m.w + tx] === 1; }
  ally(e) { return e.o < 4 && this.teams[e.o] === this.myTeam; }
  updateFog() {
    const m = this.map; if (!m) return;
    const W = m.w, H = m.h, vis = this.vis, ex = this.explored; vis.fill(0);
    for (const e of this.ents.values()) {
      if (e.st === 'd' || !this.ally(e)) continue;
      const k = KINDS[e.k], r = (k.sight || 6) * (k.b && e.st === 'c' ? 0.6 : 1), cx = Math.floor(e.x), cz = Math.floor(e.z), R = Math.ceil(r);
      for (let y = Math.max(0, cz - R); y <= Math.min(H - 1, cz + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(W - 1, cx + R); x++) {
        const dx = x + .5 - e.x, dz = y + .5 - e.z; if (dx * dx + dz * dz <= r * r) { vis[y * W + x] = 1; ex[y * W + x] = 1; }
      }
    }
    const d = this.fogTex.image.data;
    for (let i = 0; i < W * H; i++) { const v = vis[i] ? 255 : ex[i] ? 105 : 22; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    this.fogTex.needsUpdate = true;
    for (const e of this.ents.values()) { e.vis = this.ally(e) || this.visAt(e.x, e.z) || (KINDS[e.k].b && this.visAt(e.x + .9, e.z + .9)); if (e.vis && KINDS[e.k].b) e.seen = true; }
  }
  shown(e) { return !this.fogOn || e.vis || (KINDS[e.k].b && e.seen); }
  setupPost() {
    this.post = null;
    try {
      const p = new THREE.RenderPipeline(this.renderer), sp = pass(this.scene, this.camera), col = sp.getTextureNode('output');
      const lit = this.opts.bloom ? col.add(bloom(col, 0.62, 0.42, 0.86)) : col;
      // Gentle vignette and a slightly warm grade pull the eye to the middle of the battlefield.
      const vig = float(1).sub(smoothstep(0.38, 0.95, screenUV.sub(0.5).mul(vec2(1.15, 1)).length()).mul(0.3));
      p.outputNode = vec4(lit.rgb.mul(vec3(1.03, 1.0, 0.96)).mul(vig), lit.a);
      this.post = p;
    } catch (e) { console.warn('post effects off', e); this.post = null; }
  }
  setQuality(o) {
    Object.assign(this.opts, o);
    this.sun.castShadow = !!this.opts.shadows;
    this.fx.lights.enable(!!this.opts.bloom);
    this.setupPost(); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 2) * (this.opts.scale || 1);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.ov.width = w * dpr; this.ov.height = h * dpr; this.ov.style.width = w + 'px'; this.ov.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.W = w; this.H = h;
  }

  // ---------- map / terrain ----------
  setMap(map) {
    this.map = map; const W = map.w, H = map.h;
    if (this.terrain) { this.scene.remove(this.terrain, this.water, this.outer, this.rockMesh); this.terrain.geometry.dispose(); this.terrain.material.dispose(); this.water.material.dispose(); }
    const vw = W + 1, n = vw * (H + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const idx = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = y * vw + x, b = a + 1, c = a + vw, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setIndex(idx);
    this.hv = new Float32Array(n);
    this.terrain = new THREE.Mesh(g, this.mat('#ffffff', { vc: true, rough: 0.96, metal: 0 }));
    this.terrain.receiveShadow = true;
    const wm = new THREE.MeshStandardNodeMaterial({ roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.86 });
    const px = positionWorld.x, pz = positionWorld.z;
    const w1 = sin(px.mul(1.7).add(time.mul(1.3))).mul(sin(pz.mul(1.25).sub(time.mul(0.9)))).mul(0.5).add(0.5);
    const w2 = sin(px.add(pz).mul(0.9).add(time.mul(0.7))).mul(0.5).add(0.5), w3 = texture(this.cloudTex, positionWorld.xz.mul(0.06).add(time.mul(vec2(0.01, 0.006)))).r;
    wm.colorNode = mix(color('#1a5164'), color('#3b8ea3'), w1.mul(0.45).add(w2.mul(0.25)).add(w3.mul(0.3))).mul(this.envF);
    // Sun glints dancing on the surface (bright enough to bloom), dimmed under cloud shadow.
    const g1 = texture(this.cloudTex, positionWorld.xz.mul(0.21).add(time.mul(vec2(0.021, 0.013)))).r, g2 = texture(this.cloudTex, positionWorld.xz.mul(0.29).sub(time.mul(vec2(0.017, 0.026)))).r;
    wm.emissiveNode = color('#fff0c8').mul(smoothstep(0.47, 0.6, g1.mul(g2)).mul(2.0)).mul(this.fogF.mul(this.cloudF.sub(0.6).mul(2.5)));
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-PI / 2), wm); this.water.position.set(W / 2, -0.32, H / 2);
    this.outer = new THREE.Mesh(new THREE.PlaneGeometry(W * 4, H * 4).rotateX(-PI / 2), this.outerMat ||= this.mat('#33402a', { rough: 1 }));
    this.outer.position.set(W / 2, -0.4, H / 2);
    this.scene.add(this.terrain, this.water, this.outer);
    this.removed = new Set(); this.trSeen = 0;
    const old = this.fogTex; this.fogTex = this.makeFogTex(W, H); this.fogNode.value = this.fogTex; old.dispose();
    this.fogSize.value.set(W, H); this.vis = new Uint8Array(W * H); this.explored = new Uint8Array(W * H); this.fogTex.image.data.fill(255); this.fogTex.needsUpdate = true;
    this.refreshTerrain(); this.setTrees(map.trees); this.rebuildBlk(); this.spawnCritters();
  }
  refreshTerrain() {
    const m = this.map, W = m.w, H = m.h, vw = W + 1, pos = this.terrain.geometry.attributes.position, col = this.terrain.geometry.attributes.color;
    const tc = TILES.map(t => new THREE.Color(t.col));
    const rand = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
      let hs = 0, n = 0, r = 0, gg = 0, b = 0, allWalk = true;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const tx = Math.min(W - 1, Math.max(0, x + dx)), ty = Math.min(H - 1, Math.max(0, y + dy)), t = m.tiles[ty * W + tx];
        hs += TILES[t].h; r += tc[t].r; gg += tc[t].g; b += tc[t].b; n++; if (!TILES[t].walk) allWalk = false;
      }
      const v = y * vw + x, nz = rand(x, y), h = hs / n + (allWalk ? (nz - 0.5) * 0.05 : (nz - 0.5) * 0.35);
      this.hv[v] = h; pos.setXYZ(v, x, h, y);
      const k = 0.88 + nz * 0.24; col.setXYZ(v, r / n * k, gg / n * k, b / n * k);
    }
    pos.needsUpdate = true; col.needsUpdate = true; this.terrain.geometry.computeVertexNormals();
    this.terrain.geometry.computeBoundingSphere();
    this.buildRocks();
    this.buildGrass();
    this.buildDecor();
    this.miniBase = null;
  }
  heightAt(x, z) {
    const m = this.map; if (!m) return 0;
    const W = m.w, vw = W + 1; x = Math.max(0, Math.min(W - 0.001, x)); z = Math.max(0, Math.min(m.h - 0.001, z));
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, hv = this.hv;
    const a = hv[iz * vw + ix], b = hv[iz * vw + ix + 1], c = hv[(iz + 1) * vw + ix], d = hv[(iz + 1) * vw + ix + 1];
    return Math.max(-0.3, (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz);
  }
  buildRocks() {
    if (this.rockMesh) { this.scene.remove(this.rockMesh); this.rockMesh.dispose(); }
    const m = this.map, list = [];
    for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i] === 4) { const s = Math.sin(i * 12.9898) * 43758.5; if (s - Math.floor(s) < 0.35) list.push(i); }
    const mesh = this.rockMesh = new THREE.InstancedMesh(this.geos.ico, this.rockMat ||= this.mat('#77716a', { rough: 0.9, flat: true }), Math.max(1, list.length));
    list.forEach((i, j) => {
      const x = i % m.w + .5, z = ((i / m.w) | 0) + .5, r = (Math.sin(i * 7.7) + 1) / 2, s = 0.7 + r * 0.9;
      tmpM.compose(tmpV.set(x, this.heightAt(x, z) + 0.1, z), tmpQ.setFromAxisAngle(UP, r * 6), tmpS.set(s, s * 0.8, s)); mesh.setMatrixAt(j, tmpM);
    });
    mesh.count = list.length; mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
  }
  // Tufts of grass on grass tiles, swaying in a wind that rolls across the map.
  buildGrass() {
    const m = this.map, W = m.w;
    if (!this.grass) {
      const P = [], N = [];
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * PI * 2 + hash(i) * 0.6, r = 0.05 + hash(i + 9) * 0.07, bx = Math.cos(a) * r, bz = Math.sin(a) * r, ht = 0.2 + hash(i + 3) * 0.17;
        const sx = -Math.sin(a) * 0.035, sz = Math.cos(a) * 0.035;
        P.push(bx - sx, 0, bz - sz, bx + sx, 0, bz + sz, bx + Math.cos(a) * 0.07, ht, bz + Math.sin(a) * 0.07);
        N.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      const gm = this.mat('#ffffff', { rough: 1 }); gm.side = THREE.DoubleSide;
      gm.colorNode = mix(float(0.62), float(1.18), positionGeometry.y.div(0.37).clamp(0, 1)).mul(this.envF);
      const wv = sin(time.mul(1.9).sub(positionLocal.x.mul(0.45)).sub(positionLocal.z.mul(0.3))).mul(0.5).add(0.5), bend = positionGeometry.y.mul(positionGeometry.y).mul(0.9);
      gm.positionNode = positionLocal.add(vec3(wv.mul(0.9).add(0.15).mul(bend), 0, wv.mul(0.35).mul(bend)));
      this.grass = new THREE.InstancedMesh(g, gm, 9000);
      this.grass.receiveShadow = true; this.grass.frustumCulled = false; this.grass.setColorAt(0, tmpC.set(1, 1, 1));
      this.scene.add(this.grass);
    }
    const gm = this.grass, cols = ['#5d8a32', '#6e9a3a', '#4f7c2c', '#82a845'].map(c => new THREE.Color(c));
    let n = 0;
    for (let i = 0; i < m.tiles.length && n < 9000; i++) {
      if (m.tiles[i] !== 0) continue;
      const tx = i % W, tz = (i / W) | 0;
      for (let j = 0; j < 2; j++) {
        const r1 = hash(i * 3 + j), r2 = hash(i * 7 + j * 13), r3 = hash(i * 11 + j * 5);
        const x = tx + 0.1 + r1 * 0.8, z = tz + 0.1 + r2 * 0.8, sc = 0.75 + r3 * 0.7;
        tmpM.compose(tmpV.set(x, this.heightAt(x, z) - 0.02, z), tmpQ.setFromAxisAngle(UP, r3 * 6.28), tmpS.set(sc, sc * (0.8 + r1 * 0.5), sc)); gm.setMatrixAt(n, tmpM);
        gm.setColorAt(n++, tmpC.copy(cols[(r1 * 4) | 0]).multiplyScalar(0.85 + r2 * 0.3));
      }
    }
    gm.count = n; gm.visible = n > 0; gm.instanceMatrix.needsUpdate = true; gm.instanceColor.needsUpdate = true;
  }
  // Tree and plant shapes, baked once into vertex-coloured geometry.
  plantGeos() {
    if (this.pgeo) return this.pgeo;
    const G = { ...this.geos, sph: this.lowSph ||= new THREE.SphereGeometry(.5, 7, 4) }, M = (g, sz, p, c, r) => [G[g], new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))), new THREE.Vector3(...sz)), c];
    const T7 = new THREE.ConeGeometry(.5, 1, 7), cone7 = (sz, p, c) => [T7, new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion(), new THREE.Vector3(...sz)), c];
    const oak = c => [M('cyl', [.24, .95, .24], [0, .47, 0], '#5b4129'), M('box', [.1, .5, .1], [.18, .95, 0], '#5b4129', [0, 0, -.7]),
      M('sph', [1.25, 1.0, 1.25], [0, 1.45, 0], c[0]), M('sph', [.85, .72, .85], [.38, 1.72, .16], c[1]), M('sph', [.8, .7, .8], [-.32, 1.7, -.22], c[2]), M('sph', [.62, .52, .62], [0, 2.05, 0], c[3])];
    const flower = (x, z, c, h = .2) => [M('box', [.02, h, .02], [x, h / 2, z], '#4f7c2c'), M('ico', [.09, .07, .09], [x, h, z], c)];
    return this.pgeo = {
      pine: mergeParts([M('cyl', [.2, .75, .2], [0, .37, 0], '#5b4129'), cone7([1.35, 1.0, 1.35], [0, 1.0, 0], '#2c5a29'), cone7([1.05, .9, 1.05], [0, 1.52, 0], '#336a2e'), cone7([.7, .82, .7], [0, 2.0, 0], '#3d7834'), cone7([.32, .4, .32], [0, 2.42, 0], '#478440')]),
      oak: mergeParts(oak(['#3f7a30', '#4a8a38', '#386b2d', '#56993f'])),
      ash: mergeParts(oak(['#b8642a', '#cf8a34', '#a64f24', '#dba443'])),
      stump: mergeParts([M('cyl', [.28, .22, .28], [0, .11, 0], '#6b4a2e'), M('cyl', [.24, .02, .24], [0, .225, 0], '#c9a46a'), M('box', [.08, .06, .2], [.12, .03, .1], '#5b4129', [0, .5, 0])]),
      bush: mergeParts([M('sph', [.62, .46, .62], [0, .2, 0], '#3d6e2c'), M('sph', [.46, .4, .46], [.26, .2, .1], '#4a7d33'), M('sph', [.42, .34, .42], [-.22, .16, -.12], '#356326'),
        M('sph', [.07, .07, .07], [.12, .4, .22], '#c03a3a'), M('sph', [.07, .07, .07], [-.1, .36, .2], '#c03a3a'), M('sph', [.07, .07, .07], [.3, .34, -.05], '#c03a3a')]),
      flowers: mergeParts([...flower(0, 0, '#ffd84a'), ...flower(.14, .08, '#f4f0ff', .16), ...flower(-.1, .12, '#b07aff', .22), ...flower(.05, -.14, '#ff6a5a', .18), ...flower(-.16, -.06, '#ffd84a', .15), ...flower(.2, -.1, '#f4f0ff', .2),
        M('sph', [.32, .08, .32], [0, .03, 0], '#4f7c2c')]),
      shroom: mergeParts([M('cyl', [.06, .14, .06], [0, .07, 0], '#efe8d8'), M('cap', [.18, .08, .18], [0, .17, 0], '#b8322a'), M('sph', [.03, .02, .03], [.04, .2, .03], '#ffffff'),
        M('cyl', [.05, .1, .05], [.12, .05, .08], '#efe8d8'), M('cap', [.13, .06, .13], [.12, .12, .08], '#c4482a'), M('cyl', [.04, .08, .04], [-.1, .04, .06], '#efe8d8'), M('cap', [.1, .05, .1], [-.1, .1, .06], '#a63a24')]),
      log: mergeParts([M('cyl', [.22, 1.0, .22], [0, .11, 0], '#6b4a2e', [0, 0, PI / 2]), M('cyl', [.2, .02, .2], [.5, .11, 0], '#c9a46a', [0, 0, PI / 2]), M('sph', [.3, .08, .18], [-.15, .21, 0], '#5d7a3a'), M('box', [.06, .2, .06], [.2, .26, .04], '#6b4a2e', [0, 0, .5])]),
      fern: mergeParts([0, 1, 2, 3, 4, 5].map(i => M('box', [.07, .02, .42], [Math.sin(i * 1.05) * .17, .1, Math.cos(i * 1.05) * .17], '#4f8a35', [-.5 * Math.cos(0), i * 1.05, 0])).map(([g, B, c], i) => [g, new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(i * 1.05) * .17, .1, Math.cos(i * 1.05) * .17), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.5, i * 1.05, 0, 'YXZ')), new THREE.Vector3(.07, .02, .42)), i % 2 ? '#4f8a35' : '#5e9a3e'])),
      pebbles: mergeParts([M('ico', [.3, .2, .28], [0, .08, 0], '#8a8478'), M('ico', [.18, .14, .18], [.2, .06, .1], '#7a746a'), M('ico', [.12, .1, .12], [-.15, .04, .12], '#968f82')]),
    };
  }
  setTrees(trees) {
    for (const m of this.treeMeshes || []) { this.scene.remove(m); m.dispose(); }
    const list = [...trees], W = this.map.w, H = this.map.h, border = [];
    // A band of forest outside the playable area so the world doesn't end at a cliff.
    for (let z = -9; z < H + 9; z++) for (let x = -9; x < W + 9; x++) {
      if (x >= 0 && z >= 0 && x < W && z < H) continue;
      const d = Math.max(-x, -z, x - W + 1, z - H + 1), r = hash(x * 31 + z * 57 + 3);
      if (r < 0.62 - d * 0.035) border.push(x * 1000 + z);
    }
    if (!this.treeMat) {
      // Canopies sway with the same rolling wind as the grass; higher leaves move more.
      const can = this.mat('#ffffff', { rough: 0.9, flat: true, vc: true }), lift = positionLocal.y.sub(0.5).max(0);
      can.positionNode = positionLocal.add(vec3(sin(time.mul(1.3).sub(positionLocal.x.mul(0.31)).sub(positionLocal.z.mul(0.17))).mul(0.04).mul(lift), 0, sin(time.mul(1.05).add(positionLocal.z.mul(0.29))).mul(0.028).mul(lift)));
      this.treeMat = can; this.stumpMat = this.mat('#ffffff', { rough: 0.9, flat: true, vc: true });
    }
    const G = this.plantGeos(), kinds = ['pine', 'oak', 'ash'], items = [];
    const pick = (r, edge) => edge ? (r < 0.75 ? 0 : r < 0.93 ? 1 : 2) : (r < 0.55 ? 0 : r < 0.85 ? 1 : 2);
    list.forEach(t => { const r1 = hash(t * 0.913), r2 = hash(t * 1.71 + 4), r3 = hash(t * 2.37 + 9);
      items.push({ t, ty: pick(r3), x: t % W + .5 + (r1 - .5) * .3, z: ((t / W) | 0) + .5 + (r2 - .5) * .3, s: 0.85 + r1 * 0.45, rot: r2 * 6.28, tint: r1 }); });
    border.forEach(c => { const bx = Math.round(c / 1000), bz = c - bx * 1000, r1 = hash(c * 1.7), r2 = hash(c * 2.3 + 1), r3 = hash(c * 3.1 + 2);
      items.push({ t: -1, ty: pick(r3, 1), x: bx + .5 + (r1 - .5) * .6, z: bz + .5 + (r2 - .5) * .6, s: 0.95 + r1 * 0.6, rot: r2 * 6.28, tint: r1 * 0.7, out: 1 }); });
    const n = [0, 0, 0]; for (const it of items) it.j = n[it.ty]++;
    this.treeMeshes = kinds.map((id, ti) => { const m = new THREE.InstancedMesh(G[id], this.treeMat, Math.max(1, n[ti])); m.castShadow = true; m.receiveShadow = true; m.count = n[ti]; m.frustumCulled = false; this.scene.add(m); return m; });
    this.stumps = new THREE.InstancedMesh(G.stump, this.stumpMat, Math.max(1, list.length)); this.stumps.count = 0; this.stumps.castShadow = true; this.stumps.frustumCulled = false; this.scene.add(this.stumps); this.treeMeshes.push(this.stumps);
    this.treeIdx = new Map();
    for (const it of items) {
      const m = this.treeMeshes[it.ty], y = it.out ? -0.4 : this.heightAt(it.x, it.z);
      tmpM.compose(tmpV.set(it.x, y, it.z), tmpQ.setFromAxisAngle(UP, it.rot), tmpS.set(it.s, it.s * (0.9 + it.tint * 0.25), it.s)); m.setMatrixAt(it.j, tmpM);
      m.setColorAt(it.j, tmpC.setRGB(0.88 + it.tint * 0.2, 0.9 + it.tint * 0.16, 0.85 + it.tint * 0.1).multiplyScalar(it.out ? 0.85 : 1));
      if (it.t >= 0) this.treeIdx.set(it.t, it);
    }
    for (const m of this.treeMeshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    if (this.fx) this.fx.trees = list.map(t => [t % W + .5, ((t / W) | 0) + .5, t]);
    this.miniBase = null;
  }
  // A felled tree leaves a stump and a burst of leaves.
  hideTree(t) {
    const it = this.treeIdx && this.treeIdx.get(t); if (!it || it.gone) return; it.gone = true;
    const m = this.treeMeshes[it.ty]; m.setMatrixAt(it.j, ZERO); m.instanceMatrix.needsUpdate = true;
    const st = this.stumps, y = this.heightAt(it.x, it.z);
    if (st.count < st.instanceMatrix.count) { tmpM.compose(tmpV.set(it.x, y, it.z), tmpQ.setFromAxisAngle(UP, it.rot), tmpS.set(it.s, it.s, it.s)); st.setMatrixAt(st.count, tmpM); st.setColorAt(st.count++, tmpC.setScalar(1)); st.instanceMatrix.needsUpdate = true; if (st.instanceColor) st.instanceColor.needsUpdate = true; }
    if (this.fx && this.appliedOnce) {
      const leaf = it.ty === 2 ? [0.75, 0.42, 0.15] : [0.28, 0.5, 0.2];
      for (let i = 0; i < 14; i++) this.fx.add({ smoke: 1, x: it.x + rnd(-.6, .6), y: y + rnd(1, 2.2), z: it.z + rnd(-.6, .6), vx: rnd(-1, 1), vy: rnd(-.2, .6), vz: rnd(-1, 1), life: rnd(1, 1.8), s0: rnd(.06, .1), s1: .05, c: leaf, a: 0.95, g: 0.9, drag: 1.2 });
      this.sound('rustle', it.x, it.z, 0.8);
    }
    this.miniBase = null;
  }
  // Bushes, wildflowers, mushrooms, ferns, fallen logs and pebbles scattered over the grass (cleared under buildings).
  buildDecor() {
    for (const m of this.decor || []) { this.scene.remove(m); m.dispose(); }
    const m = this.map, W = m.w, G = this.plantGeos(), types = ['bush', 'flowers', 'shroom', 'fern', 'log', 'pebbles'], odds = [0.05, 0.07, 0.02, 0.05, 0.008, 0.03];
    const items = types.map(() => []);
    for (let i = 0; i < m.tiles.length; i++) {
      if (m.trees.has(i)) continue; const tile = m.tiles[i]; if (tile !== 0 && tile !== 1) continue;
      const tx = i % W, tz = (i / W) | 0, nearTree = m.trees.has(i - 1) || m.trees.has(i + 1) || m.trees.has(i - W) || m.trees.has(i + W);
      let r = hash(i * 5.13 + 2);
      for (let ty = 0; ty < types.length; ty++) {
        const o = odds[ty] * (nearTree ? 3 : 1) * (tile === 1 && ty < 4 ? 0.3 : 1);
        if (r < o) { const r1 = hash(i * 9.7 + ty), r2 = hash(i * 3.3 + ty * 7); items[ty].push({ i, x: tx + .2 + r1 * .6, z: tz + .2 + r2 * .6, s: 0.75 + r2 * 0.5, rot: r1 * 6.28 }); break; }
        r -= o;
      }
    }
    this.decorMat ||= this.mat('#ffffff', { rough: 0.95, flat: true, vc: true });
    this.decorItems = items;
    this.decor = types.map((id, ty) => {
      const mesh = new THREE.InstancedMesh(G[id], this.decorMat, Math.max(1, items[ty].length)); mesh.count = items[ty].length; mesh.receiveShadow = true; mesh.castShadow = ty === 0 || ty === 4; mesh.frustumCulled = false;
      items[ty].forEach((it, j) => { it.M = new THREE.Matrix4().compose(new THREE.Vector3(it.x, this.heightAt(it.x, it.z) - 0.02, it.z), new THREE.Quaternion().setFromAxisAngle(UP, it.rot), new THREE.Vector3(it.s, it.s, it.s)); mesh.setMatrixAt(j, it.M); mesh.setColorAt(j, tmpC.setScalar(0.9 + hash(it.i) * 0.2)); });
      this.scene.add(mesh); return mesh;
    });
    this.decorBlk = null;
  }
  // Hide decorations wherever a building now stands.
  refreshDecor() {
    if (!this.decor || !this.blk) return;
    this.decor.forEach((mesh, ty) => { let ch = false; this.decorItems[ty].forEach((it, j) => { const hid = this.blk[it.i] === 3; if (hid !== !!it.hid) { it.hid = hid; mesh.setMatrixAt(j, hid ? ZERO : it.M); ch = true; } }); if (ch) mesh.instanceMatrix.needsUpdate = true; });
  }
  // ---------- wildlife: rabbits nibble and hop, deer graze, birds wheel over the woods; all flee from armies ----------
  spawnCritters() {
    const m = this.map, W = m.w, H = m.h, out = [], free = i => this.blk && this.blk[i] === 0 && m.tiles[i] === 0;
    const spot = near => { for (let k = 0; k < 60; k++) { const i = (hash(k * 7.1 + out.length * 13.3 + this.clock) * W * H) | 0; if (!free(i)) continue; if (near && !(m.trees.has(i - 1) || m.trees.has(i + 1) || m.trees.has(i - W) || m.trees.has(i + W) || m.trees.has(i - 2) || m.trees.has(i + 2))) continue; return [i % W + .5, ((i / W) | 0) + .5]; } return null; };
    const add = (type, n, near) => { for (let k = 0; k < n; k++) { const p = spot(near) || spot(false); if (p) out.push({ type, x: p[0], z: p[1], rf: Math.random() * 6.28, tx: p[0], tz: p[1], st: 'idle', t: Math.random() * 3, walk: 0, spd: 0, look: 0, ax: p[0], az: p[1], h: 3.5 + Math.random() * 2, ang: Math.random() * 6.28, r: 3 + Math.random() * 3 }); } };
    add('rabbit', Math.round(W * H / 650), true); add('deer', Math.round(W * H / 1500), true); add('bird', Math.round(W * H / 1000), true);
    this.critters = out;
  }
  updCritters(dt, now) {
    if (!this.critters || !this.ckm) return;
    const m = this.map, W = m.w, counts = { rabbit: 0, deer: 0, bird: 0 }, an = this.anC || (this.anC = {}), white = tmpC.clone ? new THREE.Color(1, 1, 1) : null;
    const walkable = (x, z) => { const tx = Math.floor(x), tz = Math.floor(z); if (tx < 0 || tz < 0 || tx >= W || tz >= m.h) return false; const b = this.blk[tz * W + tx]; return b === 0; };
    for (const c of this.critters) {
      if ((c.chk = (c.chk || 0) - dt) <= 0) {
        // look for armies close by every quarter second
        c.chk = 0.25; c.threat = null; let bd = c.type === 'deer' ? 4.5 : 3.2;
        if (c.type !== 'bird') for (const e of this.ents.values()) { const k = KINDS[e.k]; if (!k.u || e.st === 'd') continue; const d = Math.hypot(e.rx - c.x, e.rz - c.z); if (d < bd) { bd = d; c.threat = e; } }
      }
      let speed = 0;
      if (c.type === 'bird') {
        c.ang += dt * 3.2 / c.r; c.x = c.ax + Math.cos(c.ang) * c.r; c.z = c.az + Math.sin(c.ang) * c.r; c.rf = -c.ang;
        if (Math.random() < dt * 0.05) { c.ax = Math.max(4, Math.min(W - 4, c.ax + rnd(-8, 8))); c.az = Math.max(4, Math.min(m.h - 4, c.az + rnd(-8, 8))); }
      } else {
        if (c.threat) {
          const dx = c.x - c.threat.rx, dz = c.z - c.threat.rz, L = Math.hypot(dx, dz) || 1; c.tx = c.x + dx / L * 4; c.tz = c.z + dz / L * 4; c.st = 'flee';
          if (!c.fled && this.onScreenXZ(c.x, c.z)) { c.fled = 1; if (c.type === 'deer') this.sound('rustle', c.x, c.z, 0.6); }
        } else if (c.st === 'flee') { c.st = 'idle'; c.t = 1 + Math.random() * 2; c.fled = 0; }
        if (c.st === 'idle' && (c.t -= dt) <= 0) {
          const a = Math.random() * 6.28, d = c.type === 'deer' ? 2 + Math.random() * 3 : 1 + Math.random() * 2.5;
          c.tx = c.x + Math.cos(a) * d; c.tz = c.z + Math.sin(a) * d; c.st = 'go';
        }
        if (c.st === 'go' || c.st === 'flee') {
          const dx = c.tx - c.x, dz = c.tz - c.z, L = Math.hypot(dx, dz);
          speed = c.st === 'flee' ? (c.type === 'deer' ? 4.2 : 3.6) : c.type === 'deer' ? 0.9 : 1.6;
          if (L < 0.15) { c.st = 'idle'; c.t = 2 + Math.random() * 5; speed = 0; }
          else {
            const nx = c.x + dx / L * speed * dt, nz = c.z + dz / L * speed * dt;
            if (walkable(nx, nz)) { c.x = nx; c.z = nz; c.rf = lerpAng(c.rf, Math.atan2(dx, dz), Math.min(1, dt * 10)); }
            else { c.st = 'idle'; c.t = 0.3; speed = 0; }
          }
        }
      }
      c.walk += speed * dt * (c.type === 'rabbit' ? 2.6 : 3.2);
      if (this.fogOn && !this.visAt(c.x, c.z)) continue;
      const km = this.ckm[c.type], i = counts[c.type]; if (i >= km.cap) continue; counts[c.type]++;
      let y = c.type === 'bird' ? c.h + Math.sin(now * 1.3 + c.r) * 0.3 : this.heightAt(c.x, c.z);
      for (const key in an) an[key] = 0;
      if (c.type === 'rabbit') { if (speed) y += Math.abs(Math.sin(c.walk * PI)) * 0.25; else { an.headX = Math.sin(now * 6 + c.r) > 0.3 ? 0.35 : 0; } }
      else if (c.type === 'deer') {
        const lg = Math.sin(c.walk) * (speed > 2 ? 0.9 : 0.45) * (speed ? 1 : 0); an.legL = lg; an.legR = -lg; an.tail = Math.sin(now * 5 + c.r) * 0.3;
        if (!speed && c.st === 'idle') { const graze = Math.sin(now * 0.4 + c.r) > -0.2; an.headX = graze ? 0.95 : 0; an.head = graze ? 0 : Math.sin(now * 0.7 + c.r) * 0.5; }
        if (speed > 2) y += Math.abs(Math.sin(c.walk)) * 0.18;
      } else { const f = Math.sin(now * 16 + c.r * 3) * 0.9; an.wingL = f; an.wingR = -f; }
      tmpM.compose(tmpV.set(c.x, y, c.z), tmpQ.setFromAxisAngle(UP, c.rf), tmpS.set(1, 1, 1));
      this.pose(km, i, tmpM, an, this.whiteC, 1, null);
    }
    for (const id in this.ckm) { const km = this.ckm[id], n = counts[id]; for (const p of km.meshes) { p.mesh.count = n; p.mesh.visible = n > 0; if (n) { p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true; } } }
  }
  onScreenXZ(x, z) { return Math.abs(x - this.cam.x) < this.cam.d * 0.8 && Math.abs(z - this.cam.z + 3) < this.cam.d * 0.6; }
  rebuildBlk() {
    const m = this.map; if (!m) return;
    const b = this.blk = new Uint8Array(m.w * m.h);
    for (let i = 0; i < b.length; i++) if (!TILES[m.tiles[i]].walk) b[i] = 1;
    for (const t of m.trees) if (!this.removed.has(t) && !b[t]) b[t] = 2;
    for (const e of this.ents.values()) { const k = KINDS[e.k]; if (!k.b) continue; const f = footprint(k.size, Math.floor(e.x), Math.floor(e.z)); for (let y = f.y0; y <= f.y1; y++) for (let x = f.x0; x <= f.x1; x++) if (x >= 0 && y >= 0 && x < m.w && y < m.h) b[y * m.w + x] = 3; }
    this.refreshDecor();
  }
  isTree(tx, ty) { const m = this.map; const i = ty * m.w + tx; return tx >= 0 && ty >= 0 && tx < m.w && ty < m.h && this.blk[i] === 2 ? i : -1; }
  canPlace(kind, tx, ty) {
    const f = footprint(KI[kind].size, tx, ty), m = this.map, out = [];
    for (let y = f.y0; y <= f.y1; y++) for (let x = f.x0; x <= f.x1; x++) out.push([x, y, x >= 0 && y >= 0 && x < m.w && y < m.h && this.blk[y * m.w + x] === 0]);
    return out;
  }

  // ---------- models ----------
  buildModels() {
    this.km = KINDS.map(k => MODELS[k.id] ? this.makeKM(MODELS[k.id], CAP[k.id], !!k.b) : null);
    this.skm = this.makeKM(SCAFFOLD, 32, true); this.rkm = this.makeKM(RUBBLE, 48, true); this.rubble = [];
    this.ckm = Object.fromEntries(Object.entries(CRITTERS).map(([id, M]) => [id, this.makeKM(M, id === 'bird' ? 40 : 60, false)]));
  }
  // Merge a model's parts into a few instanced meshes: one per animation group and material, plus one per glowing part.
  makeKM(M, cap, isB, ghost) {
    const pv = pivots(M), groups = [], byKey = new Map();
    // ghost: a see-through copy of a building, shown where a worker has been sent to build it
    const gh = ghost && (this.ghostMat ||= new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false }));
    const mv = this.vcMats ||= { plain: this.mat('#ffffff', { flat: true, vc: true, rim: 0.22 }), metal: this.mat('#ffffff', { flat: true, vc: true, metal: 0.5, rough: 0.42, rim: 0.22 }),
      plainB: this.mat('#ffffff', { flat: true, vc: true, rim: 0.18, colorNode: this.patNode() }), metalB: this.mat('#ffffff', { flat: true, vc: true, metal: 0.5, rough: 0.42, rim: 0.18 }) };
    const gm = this.glowMats ||= new Map();
    let tip = null;
    for (const [qi, q] of M.parts.entries()) {
      const B = new THREE.Matrix4().compose(new THREE.Vector3(...q.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(q.r || [0, 0, 0]))), new THREE.Vector3(...q.s));
      const team = q.c === T || q.c === T2, metal = !team && METAL.has(q.c), key = q.glow ? `g|${q.c}|${q.a}|${q.j}|${q.v}` : `${q.a}|${q.j}|${q.v}|${team}|${metal}`;
      if (q.a === 'swing' && !q.glow) tip = q;
      let g = byKey.get(key); if (!g) { g = { a: q.a, j: q.j, v: q.v, team, metal, glow: q.glow, parts: [] }; byKey.set(key, g); groups.push(g); }
      g.parts.push([q, B]);
    }
    const meshes = groups.map(g => {
      const [q0, B0] = g.parts[0]; let geom, mat, B = new THREE.Matrix4();
      if (g.glow) { geom = mergeParts(g.parts.map(([q, Bq]) => [this.geos[q.g], Bq, '#ffffff'])); if (!gm.has(q0.c)) gm.set(q0.c, this.mat(q0.c, { flat: true, glow: 2.4 })); mat = gm.get(q0.c); }
      else { geom = mergeParts(g.parts.map(([q, Bq]) => [this.geos[q.g], Bq, g.team ? (q.c === T2 ? '#8a8a8a' : '#ffffff') : q.c, isB ? patOf(q) : 0]), M.h, !isB); mat = isB ? (g.metal ? mv.metalB : mv.plainB) : g.metal ? mv.metal : mv.plain; }
      if (gh) mat = gh;
      const mesh = new THREE.InstancedMesh(geom, mat, cap);
      mesh.castShadow = !gh; mesh.receiveShadow = isB && !gh; if (gh) mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, tmpC.set(1, 1, 1));
      this.scene.add(mesh);
      const P0 = g.a && pv[g.a + g.j], gc = g.glow ? new THREE.Color(q0.c) : null;
      const hot = !!gc && gc.r > 0.8 && gc.g < 0.6 && gc.b < 0.3;
      // every glowing piece of the group keeps its own spot, so each window or torch gets its own halo and light
      const items = g.glow ? g.parts.map(([q]) => { const gs = Math.max(...q.s); return { pos: new THREE.Vector3(...q.p).applyEuler(new THREE.Euler(0, 0, 0)), gs, fire: hot && gs >= 0.2, win: q.c === '#ffcf7a' }; }) : null;
      return { mesh, B, anim: g.a, ax: g.a ? AXIS[g.a] : null, pv: P0 ? new THREE.Vector3(...P0) : null, vis: g.v, team: g.team, glow: g.glow, gc: gc && [gc.r, gc.g, gc.b], items };
    });
    return { meshes, model: M, cap, tip: tip ? new THREE.Vector3(tip.p[0], tip.p[1], tip.p[2] + tip.s[2] * 0.4) : null };
  }
  // Pose one instance: base matrix Mx, animation angles an, team colour and brightness. ctx (optional) drives glows and weapon trails.
  pose(km, i, Mx, an, tcol, mul, ctx) {
    for (const p of km.meshes) {
      if (p.vis && (p.vis[0] === '>' ? (an.rank || 1) < +p.vis.slice(1) : an.carry !== p.vis)) { p.mesh.setMatrixAt(i, ZERO); continue; }
      const ang = p.anim ? an[p.anim] || 0 : 0, hx = p.anim === 'head' ? an.headX || 0 : 0;
      if (ang || hx) {
        const v = p.pv; tmpP.makeTranslation(v.x, v.y, v.z);
        if (p.ax === 'x') tmpB.makeRotationX(ang); else if (p.ax === 'y') tmpB.makeRotationFromEuler(tmpE.set(hx, ang, 0, 'YXZ'));
        else if (p.ax === 'z') tmpB.makeRotationZ(ang); else tmpB.makeTranslation(0, ang, 0);
        tmpP.multiply(tmpB).multiply(tmpB.makeTranslation(-v.x, -v.y, -v.z));
        tmpA.multiplyMatrices(Mx, tmpP).multiply(p.B);
      } else tmpA.multiplyMatrices(Mx, p.B);
      p.mesh.setMatrixAt(i, tmpA);
      if (p.team) tmpC.copy(tcol).multiplyScalar(mul); else tmpC.setScalar(mul);
      p.mesh.setColorAt(i, tmpC);
      if (!ctx) continue;
      const { e, k } = ctx;
      if (p.glow && !ctx.cons) for (const it of p.items) { tmpV2.copy(it.pos).applyMatrix4(tmpA); this.glowPart(e, k, p, it, tmpV2.x, tmpV2.y, tmpV2.z, ctx.now, ctx.near); }
      else if (p.anim === 'swing' && km.tip && e.swingT > 0 && !k.proj && ctx.near) {
        tmpV2.copy(km.tip).applyMatrix4(tmpA);
        if (e.swingT > 0.3 && e.swingT < 0.75) this.trail(e, k, tmpV2);
        if (e.swingT > 0.5 && !e.struck) { e.struck = 1; this.strikeFx(e, k, tmpV2); }
      }
    }
  }
  buildFx() {
    this.selMesh = new THREE.InstancedMesh(new THREE.RingGeometry(.86, 1, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false }), 128);
    this.selMesh.frustumCulled = false; this.selMesh.count = 0; this.selMesh.setColorAt(0, tmpC.set(1, 1, 1)); this.scene.add(this.selMesh);
    // Coloured ground rings under units: job colours for yours, teal for allies, red for enemies.
    const urm = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    this.uRing = new THREE.InstancedMesh(new THREE.RingGeometry(.74, .95, 32).rotateX(-PI / 2), urm, 600);
    this.uRing.frustumCulled = false; this.uRing.count = 0; this.uRing.setColorAt(0, tmpC.set(1, 1, 1)); this.scene.add(this.uRing);
    this.ghost = new THREE.InstancedMesh(new THREE.PlaneGeometry(.94, .94).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }), 64);
    this.ghost.frustumCulled = false; this.ghost.count = 0; this.ghost.setColorAt(0, tmpC.set(1, 1, 1)); this.scene.add(this.ghost);
    this.pMesh = new THREE.InstancedMesh(this.geos.box, new THREE.MeshBasicMaterial({ color: '#ffffff' }), 700);
    this.pMesh.frustumCulled = false; this.pMesh.count = 0; this.pMesh.setColorAt(0, tmpC.set(1, 1, 1)); this.scene.add(this.pMesh);
    this.aMesh = new THREE.InstancedMesh(this.geos.box, new THREE.MeshStandardMaterial({ color: '#d8c79a', emissive: '#ffcf7a', emissiveIntensity: 0.22 }), 96);
    this.aMesh.frustumCulled = false; this.aMesh.count = 0; this.scene.add(this.aMesh);
    this.ringMesh = new THREE.InstancedMesh(new THREE.RingGeometry(.8, 1, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 24);
    this.ringMesh.frustumCulled = false; this.ringMesh.count = 0; this.ringMesh.setColorAt(0, tmpC.set(1, 1, 1)); this.scene.add(this.ringMesh);
    // Rune circles under high-level heroes and elite soldiers: eight glowing arc segments that slowly turn.
    const arcs = []; for (let i = 0; i < 8; i++) arcs.push([new THREE.RingGeometry(.8, 1, 6, 1, i / 8 * PI * 2 + 0.06, PI / 4 - 0.12).rotateX(-PI / 2), new THREE.Matrix4(), '#ffffff']);
    arcs.push([new THREE.RingGeometry(.62, .67, 48).rotateX(-PI / 2), new THREE.Matrix4(), '#ffffff']);
    this.auraMesh = new THREE.InstancedMesh(mergeParts(arcs), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 160);
    this.auraMesh.frustumCulled = false; this.auraMesh.count = 0; this.auraMesh.setColorAt(0, tmpC.set(1, 1, 1)); this.scene.add(this.auraMesh);
    this.fx = new FX(this.scene, this.fogF, (x, z) => this.heightAt(x, z));
    this.fx.treeGone = t => this.removed.has(t);
    this.fx.lights.enable(!!this.opts.bloom);
  }

  // Owner colours: slot colours, or you / allies / enemies when friend-or-foe colours are on.
  rel(o) {
    if (o === NEUTRAL) return 'neutral'; if (o === CREEP) return 'creep';
    if (this.mySlot < 0 || o > 3) return 'other';
    return o === this.mySlot ? 'me' : this.teams[o] === this.teams[this.mySlot] ? 'ally' : 'enemy';
  }
  ownerHex(o) { const r = this.rel(o); return this.fof && FOF[r] ? FOF[r] : o === NEUTRAL ? FOF.neutral : o === CREEP ? FOF.creep : TEAM_COLORS[o] || '#999'; }
  refreshCols() { for (let o = 0; o < 6; o++) this.ocols[o].set(this.ownerHex(o)); }
  // ---------- state from snapshots ----------
  // A building the player has ordered: drawn as a see-through ghost on its site until the worker starts it
  // (or the order is dropped). k: kind index, tx/ty: the tile clicked, w: the worker's id.
  addPlan(k, tx, ty, w) { (this.plans ||= []).push({ k, tx, ty, w, t: this.clock || 0 }); }
  drawPlans(now) {
    const ps = this.plans || (this.plans = []), used = new Map();
    this.plans = ps.filter(pl => {
      const k = KINDS[pl.k], f = footprint(k.size, pl.tx, pl.ty), w = this.ents.get(pl.w), age = now - pl.t;
      if (!w || w.st === 'd' || age > 120 || (age > 1.2 && w.job !== JOB.build)) return false;
      for (const e of this.ents.values()) if (e.k === pl.k && Math.abs(e.x - f.cx) < 0.1 && Math.abs(e.z - f.cz) < 0.1) return false; // started
      const km = (this.gkm ||= [])[pl.k] || (this.gkm[pl.k] = this.makeKM(MODELS[k.id], 8, true, true));
      const i = used.get(pl.k) || 0; if (i >= 8) return true; used.set(pl.k, i + 1);
      const M = km.model, s = M.s || 1, rise = Math.min(1, age * 4);
      tmpM.compose(tmpV.set(f.cx, this.heightAt(f.cx, f.cz) - (1 - rise) * 0.4, f.cz), tmpQ.identity(), tmpS.set(s, s * (0.9 + 0.1 * rise), s));
      this.pose(km, i, tmpM, this.anPlan ||= { sway: 0, flag: 0 }, (this.ocols || this.tcols)[w.o] || this.tcols[4], 1, null);
      return true;
    });
    if (this.ghostMat) this.ghostMat.opacity = 0.34 + 0.1 * Math.sin(now * 3.2);
    for (const [ki, km] of (this.gkm || []).entries()) if (km) { const n = used.get(ki) || 0; for (const p of km.meshes) { p.mesh.count = n; p.mesh.visible = n > 0; if (n) { p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true; } } }
  }
  reset() { this.plans = []; this.appliedOnce = false; this.pings = []; this.marks = []; this.corpses = []; this.combat = 0; if (this.explored) this.explored.fill(0); this.ents.clear(); this.sel.clear(); this.fxMax = 0; this.trSeen = 0; this.parts.length = 0; this.arrows.length = 0; this.fx.clear(); this.rings.length = 0; this.floaters.length = 0; this.last = null; }
  apply(s, opt = {}) {
    const now = this.clock, seen = new Set(); let bChanged = false;
    this.last = s;
    for (const d of s.ents) {
      let e = this.ents.get(d.id);
      if (!e || e.k !== d.k || e.o !== d.o) {
        if (e && KINDS[e.k].b) bChanged = true;
        e = { ...d, rx: d.x, rz: d.z, rf: d.face, vx: 0, vz: 0, ta: now, flash: 0, swingT: 0, walk: Math.random() * 6, spd: 0, born: now, bf: (s.bf && s.bf[d.id]) | 0 };
        e.vis = !this.fogOn || this.ally(e) || this.visAt(d.x, d.z); if (e.vis && KINDS[d.k].b) e.seen = true;
        if (!opt.silent && this.appliedOnce && e.vis) {
          const k = KINDS[d.k];
          if (k.b && d.st === 'c') this.sound('place', d.x, d.z);
          else if (k.u && !k.summon && !k.creep && d.o === this.mySlot) this.sound(k.hero ? 'readyHero' : 'ready', d.x, d.z);
          if (k.u && !k.summon && !k.creep && d.o === this.mySlot) this.onEvent('ready', e);
        }
        this.ents.set(d.id, e); if (KINDS[d.k].b) bChanged = true;
      } else {
        const dt = Math.max(0.03, Math.min(0.5, now - e.ta));
        e.vx = (d.x - e.x) / dt; e.vz = (d.z - e.z) / dt;
        if (Math.hypot(e.vx, e.vz) > 9) { e.vx = e.vz = 0; e.rx = d.x; e.rz = d.z; }
        if (!opt.silent && (e.vis || !this.fogOn)) {
          if (d.hp < e.hp - 0.5) { this.sound(hitName(KINDS[e.k]), e.rx, e.rz); this.combat++; e.flash = 1; e.hitA = 1; this.hitFx(e, e.hp - d.hp); }
          if (d.ac !== e.ac) { e.swingT = 0.0001; e.struck = 0; const k = KINDS[e.k]; if (this.onScreen(e)) this.attackFx(e, k); this.sound(k.proj ? shotName(k) : 'swing', e.rx, e.rz); this.voice(e, k); if (k.proj) { const t = this.ents.get(d.tg); if (t) this.shoot(e, t); } }
        } else if (!opt.silent && d.ac !== e.ac && KINDS[e.k].proj) { const t = this.ents.get(d.tg); if (t && (t.vis || this.ally(t))) this.shoot(e, t);
        }
        if (!opt.silent && d.hp < e.hp - 0.5 && e.o < 4 && this.rel(e.o) !== 'enemy') this.onAlert(e);
        if (!opt.silent && e.o === this.mySlot) {
          if (d.st === 'd' && e.st !== 'd' && KINDS[e.k].hero) this.onEvent('heroDown', e);
          if (KINDS[e.k].worker && d.job === JOB.idle && e.job !== JOB.idle && !d.ex) this.onEvent('idle', e);
        }
        Object.assign(e, { x: d.x, z: d.z, hp: d.hp, face: d.face, st: d.st, ac: d.ac, tg: d.tg, ex: d.ex, job: d.job, bf: (s.bf && s.bf[d.id]) | 0, ta: now });
      }
      seen.add(d.id);
    }
    for (const [id, e] of this.ents) if (!seen.has(id)) {
      if (!opt.silent && (e.vis || !this.fogOn)) { this.deathFx(e); this.sound(dieName(KINDS[e.k]), e.rx, e.rz); if (this.corpses.length < 80 && !KINDS[e.k].neutral) this.corpses.push({ k: e.k, o: e.o, rx: e.rx, rz: e.rz, rf: e.rf, ex: e.ex, t: this.clock, side: Math.random() < 0.5 ? -1 : 1 }); }
      if (!opt.silent && (e.o === this.mySlot || (KINDS[e.k].neutral && (e.vis || !this.fogOn)))) this.onEvent('lost', e);
      this.ents.delete(id); this.sel.delete(id); if (KINDS[e.k].b) bChanged = true;
    }
    for (let i = this.trSeen; i < s.tr.length; i++) { const t = s.tr[i]; if (!this.removed.has(t)) { this.removed.add(t); this.hideTree(t); bChanged = true; } }
    this.trSeen = s.tr.length; this.appliedOnce = true;
    if (bChanged) this.rebuildBlk();
    for (const f of s.fx) if (f.i > this.fxMax) {
      this.fxMax = f.i; if (opt.silent) continue;
      const y = this.heightAt(f.x, f.z), seen = this.visAt(f.x, f.z), mine = f.o === this.mySlot;
      const snd = { clap: 'clap', whirl: 'whirl', rally: 'rally', mend: 'mend', frenzy: 'frenzy', sun: 'sun', snare: 'snare', wolves: 'wolves', lvl: 'lvl', rank: 'upg', revive: 'lvl', done: 'done', bulwark: 'bulwark', haste: 'haste', dread: 'dread', curse: 'curse' }[f.k];
      if (snd && seen) this.sound(snd, f.x, f.z, f.k === 'done' && !mine ? 0.5 : 1);
      if (mine && f.k === 'upg') this.sound('upg', f.x, f.z, 1.2);
      if (mine && f.k === 'bounty') this.sound('bounty', f.x, f.z, 1.2);
      if (mine && f.k === 'dep') this.sound(f.v > 0 ? 'depGold' : 'depWood', f.x, f.z);
      if (seen) this.spellFx(f, y);
      this.onFx(f);
    }
  }
  // Ability and event visuals: shock rings, light columns, motes and real light on the ground.
  spellFx(f, y) {
    const fx = this.fx, x = f.x, z = f.z;
    switch (f.k) {
      case 'clap': // Stormclap: blue-white shockwave with crackling arcs
        this.ring(x, z, [1.4, 2.6, 3.2], 3.4, 0.5); this.ring(x, z, [0.8, 1.4, 2], 2.2, 0.35);
        fx.flash(x, y + 1.2, z, [0.45, 0.7, 1], 30, 0.45, 9, 3.2, 0.9);
        for (let a = 0; a < 7; a++) {
          let px = x, pz = z; const ang = a / 7 * PI * 2 + rnd(-.3, .3);
          for (let i = 0; i < 7; i++) { px += Math.cos(ang) * 0.45 + rnd(-.2, .2); pz += Math.sin(ang) * 0.45 + rnd(-.2, .2); fx.add({ x: px, y: y + 0.2 + rnd(0, .3), z: pz, vx: 0, vy: 0, vz: 0, life: 0.22 + i * 0.02, s0: 0.26, s1: 0.05, c: [1.6, 2.4, 3.4], w: 1, g: 0, drag: 0 }); }
        }
        fx.spark(x, y + 0.3, z, 26, [1.6, 2.3, 3], 6, 0.14, { life: 0.5, g: 6 });
        break;
      case 'whirl': // Whirling Axes: a spinning ring of sparks
        this.ring(x, z, [3, 1.1, 0.6], 3.1, 0.4); fx.flash(x, y + 1, z, [1, 0.45, 0.2], 18, 0.35, 7, 2.8, 1.2);
        for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2; fx.add({ x: x + Math.cos(a) * 1.2, y: y + 0.8, z: z + Math.sin(a) * 1.2, vx: -Math.sin(a) * 7 + Math.cos(a) * 2, vy: rnd(0, 1), vz: Math.cos(a) * 7 + Math.sin(a) * 2, life: 0.35, s0: 0.22, s1: 0.02, c: [2.6, 1.3, 0.6], w: 1, g: 0, drag: 2.5 }); }
        break;
      case 'rally': // Rallying Cry: golden burst and rising motes
        this.ring(x, z, [1.5, 1.2, 0.45], 7, 0.7); fx.flash(x, y + 1.5, z, [1, 0.8, 0.35], 22, 0.6, 9, 4, 1.6);
        for (let i = 0; i < 36; i++) { const a = rnd(0, 6.3), r = rnd(0, 3.5); fx.add({ x: x + Math.cos(a) * r, y: y + 0.2, z: z + Math.sin(a) * r, vx: 0, vy: rnd(1.2, 2.6), vz: 0, life: rnd(0.8, 1.3), s0: 0.16, s1: 0.03, c: [3, 2.4, 0.9], w: 1, g: 0, drag: 0.3, fade: 'in' }); }
        break;
      case 'pheal': // a Priest's heal: a small green glow and a few motes on the healed unit
        fx.flash(x, y + 0.9, z, [0.5, 1, 0.5], 6, 0.35, 3, 1.2, 0);
        for (let i = 0; i < 10; i++) { const a = rnd(0, 6.3), r = rnd(0, 0.45); fx.add({ x: x + Math.cos(a) * r, y: y + 0.3, z: z + Math.sin(a) * r, vx: 0, vy: rnd(0.8, 1.6), vz: 0, life: rnd(0.6, 0.9), s0: 0.16, s1: 0.02, c: [0.8, 2.4, 0.9], w: 1, g: 0, drag: 0 }); }
        break;
      case 'mend': // Mend: soft green-gold light rising from the healed
        this.ring(x, z, [1, 3, 1.2], 4.5, 0.7); fx.flash(x, y + 1.2, z, [0.55, 1, 0.55], 16, 0.8, 9, 4.6, 0);
        for (let i = 0; i < 46; i++) { const a = rnd(0, 6.3), r = rnd(0, 4.5); fx.add({ x: x + Math.cos(a) * r, y: y + 0.1, z: z + Math.sin(a) * r, vx: 0, vy: rnd(0.9, 2), vz: 0, life: rnd(0.9, 1.5), s0: 0.18, s1: 0.03, c: [1.3, 3, 1.4], w: 1, g: 0, drag: 0.2, fade: 'in' }); }
        break;
      case 'frenzy':
        fx.flash(x, y + 1, z, [1, 0.25, 0.1], 14, 0.5, 6, 2, 1);
        fx.spark(x, y + 1, z, 28, [3, 0.5, 0.25], 3, 0.18, { life: 0.6, g: -1, drag: 1 });
        break;
      case 'sun': // Sunburst: a pillar of light falls on the spot
        this.ring(x, z, [3.2, 2.8, 1.4], 2.8, 0.55); this.ring(x, z, [2, 1.6, 0.6], 3.6, 0.8);
        fx.flash(x, y + 2, z, [1, 0.9, 0.6], 50, 0.65, 11, 3, 2.2);
        for (let i = 0; i < 26; i++) fx.add({ x: x + rnd(-.25, .25), y: y + 9 - i * 0.34, z: z + rnd(-.25, .25), vx: 0, vy: -7, vz: 0, life: 0.3 + i * 0.012, s0: 0.9, s1: 0.4, c: [2.6, 2.3, 1.3], w: 1, g: 0, drag: 0 });
        fx.spark(x, y + 0.3, z, 40, [3.4, 3, 1.6], 4, 0.16, { life: 0.8, g: 3 });
        break;
      case 'snare': // Bramble Snare: glowing thorns burst from the ground
        this.ring(x, z, [0.9, 2.6, 0.5], 2.8, 0.9); fx.flash(x, y + 0.8, z, [0.45, 1, 0.25], 12, 0.9, 7, 3.2, 0);
        for (let i = 0; i < 30; i++) { const a = rnd(0, 6.3), r = rnd(0.2, 2.8); fx.add({ x: x + Math.cos(a) * r, y: y + 0.05, z: z + Math.sin(a) * r, vx: 0, vy: rnd(1.5, 3), vz: 0, life: rnd(0.4, 0.8), s0: 0.2, s1: 0.04, c: [0.8, 2.6, 0.5], w: 1, g: 4, drag: 0 }); }
        break;
      case 'wolves':
        fx.flash(x, y + 0.8, z, [0.4, 0.75, 1], 18, 0.6, 7, 2.6, 1.6);
        fx.spark(x, y + 0.5, z, 34, [1.1, 2.4, 3.4], 3, 0.16, { life: 0.7, g: 1 });
        break;
      case 'rank': // a soldier earns a veteran rank: a ring of gold chevron sparks
        this.ring(x, z, [2.4, 1.9, 0.6], 1.4, 0.6); fx.spark(x, y + 1, z, 16, [3, 2.4, 0.7], 1.8, 0.1, { life: 0.8, g: 1, vy: 2 }); fx.flash(x, y + 1, z, [1, 0.85, 0.4], 4, 0.4, 5, 1.2, 0.6);
        break;
      case 'lvl': // Level up: golden column
        this.ring(x, z, [3, 2.5, 0.8], 1.6, 0.7); fx.flash(x, y + 1.5, z, [1, 0.82, 0.35], 20, 0.8, 7, 2, 1.4);
        for (let i = 0; i < 24; i++) { const a = rnd(0, 6.3); fx.add({ x: x + Math.cos(a) * 0.55, y: y + rnd(0, 0.6), z: z + Math.sin(a) * 0.55, vx: 0, vy: rnd(2.5, 4.5), vz: 0, life: rnd(0.6, 1), s0: 0.2, s1: 0.03, c: [3, 2.5, 0.9], w: 1, g: 0, drag: 0.5 }); }
        break;
      case 'revive':
        this.ring(x, z, [2, 2.4, 3], 1.6, 0.7); fx.flash(x, y + 1.5, z, [0.8, 0.9, 1], 18, 0.8, 7, 2, 1.4);
        for (let i = 0; i < 20; i++) { const a = rnd(0, 6.3); fx.add({ x: x + Math.cos(a) * 0.5, y: y + rnd(0, 0.5), z: z + Math.sin(a) * 0.5, vx: 0, vy: rnd(2, 4), vz: 0, life: rnd(0.6, 1), s0: 0.2, s1: 0.03, c: [2.2, 2.5, 3], w: 1, g: 0, drag: 0.5 }); }
        break;
      case 'bulwark': // Bulwark: a dome of blue light settles over nearby allies
        this.ring(x, z, [0.8, 1.6, 3.2], 6, 0.7); this.ring(x, z, [1.4, 2, 3.2], 1.8, 0.5); fx.flash(x, y + 1.4, z, [0.5, 0.7, 1], 22, 0.7, 8, 4.5, 1.4);
        for (let i = 0; i < 40; i++) { const a = i / 40 * PI * 2, r = 5.5; fx.add({ x: x + Math.cos(a) * r, y: y + 0.2, z: z + Math.sin(a) * r, vx: -Math.cos(a) * 1.2, vy: rnd(1.2, 2.4), vz: -Math.sin(a) * 1.2, life: 0.9, s0: 0.2, s1: 0.03, c: [0.9, 1.6, 3.2], w: 1, g: 0, drag: 0.6 }); }
        break;
      case 'haste': // Blessing of Haste: golden streaks spiral outward
        this.ring(x, z, [3, 2.6, 0.8], 6, 0.55); fx.flash(x, y + 1.2, z, [1, 0.9, 0.4], 20, 0.6, 8, 4, 1.2);
        for (let i = 0; i < 36; i++) { const a = i / 36 * PI * 2; fx.add({ x: x + Math.cos(a) * 0.6, y: y + 0.6, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * 7 - Math.sin(a) * 3, vy: rnd(0.2, 1), vz: Math.sin(a) * 7 + Math.cos(a) * 3, life: 0.6, s0: 0.2, s1: 0.02, c: [3, 2.6, 0.9], w: 1, g: 0, drag: 2 }); }
        break;
      case 'dread': // Dread Howl: a dark purple shockwave
        this.ring(x, z, [1.6, 0.3, 2], 5.5, 0.6); this.ring(x, z, [0.8, 0.1, 1.2], 3, 0.45); fx.flash(x, y + 1, z, [0.6, 0.15, 0.8], 16, 0.5, 7, 3.6, 0.9);
        fx.puff(x, y + 0.4, z, 12, [0.18, 0.08, 0.22], 0.55, 0.6, 2.4, 1.4, 2.4, 0.4);
        fx.spark(x, y + 0.6, z, 26, [1.8, 0.4, 2.4], 5, 0.16, { life: 0.5, g: 1 });
        break;
      case 'curse': // Withering Curse: sickly green motes and a dark stain on the ground
        this.ring(x, z, [0.8, 2.4, 0.3], 3, 0.8); fx.flash(x, y + 0.8, z, [0.4, 1, 0.2], 14, 0.9, 7, 3.4, 0);
        fx.puff(x, y + 0.2, z, 10, [0.12, 0.2, 0.08], 0.5, 0.7, 2, 1.6, 1.4, 0.3);
        for (let i = 0; i < 30; i++) { const a = rnd(0, 6.3), r = rnd(0, 3); fx.add({ x: x + Math.cos(a) * r, y: y + 0.1, z: z + Math.sin(a) * r, vx: 0, vy: rnd(0.6, 1.6), vz: 0, life: rnd(0.8, 1.3), s0: 0.18, s1: 0.03, c: [0.8, 2.6, 0.4], w: 1, g: 0, drag: 0.3, fade: 'in' }); }
        break;
      case 'done':
        // scaffolding comes down: planks fly, dust rolls out, a bright flash of a job well done
        this.debris(x, y + 1.2, z, 16, [0.62, 0.45, 0.26], 3.2, 0.1); fx.puff(x, y + 0.3, z, 10, [0.6, 0.55, 0.48], 0.5, 0.6, 2.6, 2.4, 1.6, 0.4);
        this.ring(x, z, [2.2, 2, 1.4], 3.2, 0.6); fx.flash(x, y + 2, z, [1, 0.9, 0.6], 10, 0.5, 8, 2.5, 1.2);
        this.debris(x, y + .4, z, 18, [0.9, 0.8, 0.6], 3, 0.12);
        fx.spark(x, y + 1, z, 18, [2.6, 2.2, 1.1], 2.5, 0.14, { life: 0.8, g: 2 });
        break;
      case 'bounty':
        fx.spark(x, y + 1, z, 14, [3, 2.4, 0.6], 1.5, 0.12, { life: 0.9, g: 3, vy: 2.5 });
        break;
    }
  }
  deathFx(e) {
    const k = KINDS[e.k], y = this.heightAt(e.rx, e.rz), tc = this.ocols[e.o] || this.ocols[4], fx = this.fx;
    if (k.b) {
      this.debris(e.rx, y + 1, e.rz, 40, [0.75, 0.7, 0.62], 5, 0.18);
      fx.puff(e.rx, y + 0.6, e.rz, 14, [0.42, 0.39, 0.35], 0.6, 0.9, 3.2, 2.2, 1.6, 0.8);
      fx.spark(e.rx, y + 1, e.rz, 30, [2.8, 1.2, 0.35], 4, 0.14, { life: 1.1, g: 4 });
      fx.flash(e.rx, y + 1.5, e.rz, [1, 0.55, 0.2], 26, 0.8, 10, k.size * 1.4, 2);
      // a fireball, a ring of dust rolling outward, and a heap of rubble that keeps burning for a while
      for (let i = 0; i < 16; i++) fx.add({ x: e.rx + rnd(-.5, .5), y: y + 1.2, z: e.rz + rnd(-.5, .5), vx: rnd(-1.5, 1.5), vy: rnd(1, 3), vz: rnd(-1.5, 1.5), life: rnd(0.5, 0.9), s0: rnd(0.5, 0.8), s1: 0.2, c: [3, 1.3, 0.35], w: 1, g: -0.5, drag: 1.5 });
      this.ring(e.rx, e.rz, [1.4, 1.2, 1], k.size * 1.6, 0.7);
      if (!k.neutral && this.rubble.length < 48) this.rubble.push({ x: e.rx, z: e.rz, s: k.size * 0.9, t: this.clock, rot: Math.random() * 6.28 });
    } else {
      fx.spark(e.rx, y + 0.6, e.rz, 12, [tc.r * 2, tc.g * 2, tc.b * 2], 3, 0.14, { life: 0.6, g: 5 });
      this.debris(e.rx, y + 0.6, e.rz, 7, [0.6, 0.06, 0.04], 3, 0.07);
      fx.flash(e.rx, y + 0.8, e.rz, [tc.r, tc.g, tc.b], 3, 0.25, 4, 0, 0.7);
      if (k.hero) for (let i = 0; i < 20; i++) fx.add({ x: e.rx + rnd(-.3, .3), y: y + 0.4, z: e.rz + rnd(-.3, .3), vx: 0, vy: rnd(1.5, 3.5), vz: 0, life: rnd(0.8, 1.4), s0: 0.22, s1: 0.04, c: [tc.r * 2.5 + 0.5, tc.g * 2.5 + 0.5, tc.b * 2.5 + 0.5], w: 1, g: 0, drag: 0.4 });
    }
  }
  sound(name, x, z, g) { if (!this.quiet) this.onSound(name, x, z, g); }
  workSound(e) {
    if (e.st === 'b') return this.sound('hammer', e.rx, e.rz, 0.8);
    for (const m of this.ents.values()) if (KINDS[m.k].neutral && Math.abs(m.x - e.x) < 2.6 && Math.abs(m.z - e.z) < 2.6) return this.sound('mine', e.rx, e.rz, 0.8);
    this.sound('chop', e.rx, e.rz, 0.8);
  }
  ping(x, z, col = '#ff4632') { this.pings.push({ x, z, t: this.clock, col }); }
  // A place to point at from the screen edge for a few seconds (attacks you can't see).
  mark(x, z, col = '#ff4632', dur = 6) { this.marks.push({ x, z, col, t: this.clock, dur }); this.ping(x, z, col); }
  debris(x, y, z, n, c, sp, size) {
    for (let i = 0; i < n && this.parts.length < 700; i++) {
      const a = Math.random() * PI * 2, u = Math.random() * sp;
      this.parts.push({ x, y, z, vx: Math.cos(a) * u, vy: 1 + Math.random() * sp, vz: Math.sin(a) * u, life: 0.5 + Math.random() * 0.5, max: 1, s: size * (0.6 + Math.random()), c });
    }
  }
  ring(x, z, c, r, dur) { this.rings.push({ x, z, c, r, t: 0, dur }); }
  marker(x, z, attack) { this.rings.push({ x, z, c: attack ? [2.4, 0.4, 0.3] : [0.4, 2.2, 0.6], r: 0.7, t: 0, dur: 0.45, shrink: 1 }); }
  shoot(e, t) {
    const k = KINDS[e.k], M = MODELS[k.id], st = PROJ[k.id], d = Math.hypot(t.rx - e.rx, t.rz - e.rz);
    const sy = this.heightAt(e.rx, e.rz) + (k.b ? M.h * 0.8 : st ? M.h * (M.s || 1) * 0.78 : 1);
    this.arrows.push({ sx: e.rx, sy, sz: e.rz, tid: t.id, tx: t.rx, tz: t.rz, t: 0, dur: Math.max(0.12, d / (st ? 11 : 14)), st, len: k.id === 'spearman' ? 0.9 : 0.55 });
    if (st) this.fx.flash(e.rx, sy, e.rz, st.L, 4, 0.16, 4, 0, 0.8);
    else if (!k.b) this.fx.add({ x: e.rx + Math.sin(e.rf) * 0.4, y: sy, z: e.rz + Math.cos(e.rf) * 0.4, vx: 0, vy: 0, vz: 0, life: 0.1, s0: 0.3, s1: 0.05, c: [1.5, 1.3, 0.9], w: 1, g: 0, drag: 0 });
  }
  floater(x, z, text, col) { this.floaters.push({ x, z, y: this.heightAt(x, z) + 1.6, text, col, t: 0 }); }

  // ---------- camera ----------
  pan(dx, dz) { const m = this.map; this.cam.tx = Math.max(0, Math.min(m ? m.w : 64, this.cam.tx + dx)); this.cam.tz = Math.max(0, Math.min(m ? m.h + 6 : 70, this.cam.tz + dz)); }
  zoom(f) { this.cam.td = Math.max(14, Math.min(this.maxD || 46, this.cam.td * f)); }
  centerOn(x, z, snap) { this.cam.tx = x; this.cam.tz = z + 3; if (snap) { this.cam.x = this.cam.tx; this.cam.z = this.cam.tz; } }
  updCamera(dt) {
    const c = this.cam, k = Math.min(1, dt * 10);
    c.x += (c.tx - c.x) * k; c.z += (c.tz - c.z) * k; c.d += (c.td - c.d) * k;
    // Zooming in tilts the camera towards the horizon for a closer, more cinematic view.
    c.pitch = 0.8 + 0.18 * Math.max(0, Math.min(1, (c.d - 14) / ((this.maxD || 46) - 14)));
    const lookZ = c.z - 3;
    this.camera.position.set(c.x, Math.sin(c.pitch) * c.d, lookZ + Math.cos(c.pitch) * c.d);
    this.camera.lookAt(c.x, 0, lookZ);
    this.sun.position.set(c.x - 14, 30, lookZ + 12); this.sun.target.position.set(c.x, 0, lookZ);
    this.rimL.position.set(c.x + 12, 16, lookZ - 30); this.rimL.target.position.set(c.x, 0, lookZ);
    this.scene.fog.near = c.d + 12; this.scene.fog.far = c.d + 70;
  }

  // ---------- picking ----------
  ray(sx, sy) {
    tmpV.set(sx / this.W * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(this.camera);
    const o = this.camera.position, d = tmpV.sub(o).normalize();
    return { o: o.clone(), d: d.clone() };
  }
  pickGround(sx, sy) {
    const { o, d } = this.ray(sx, sy); if (d.y > -1e-4) return null;
    let y = 0, p = null;
    for (let i = 0; i < 3; i++) { const t = (y - o.y) / d.y; p = { x: o.x + d.x * t, z: o.z + d.z * t }; y = this.heightAt(p.x, p.z); }
    return p;
  }
  project(x, y, z) { tmpV.set(x, y, z).project(this.camera); return { x: (tmpV.x + 1) / 2 * this.W, y: (1 - tmpV.y) / 2 * this.H, z: tmpV.z }; }
  pickEnt(sx, sy, slop = 1) {
    let best = null, bd = 1e9; const g = this.pickGround(sx, sy);
    for (const e of this.ents.values()) {
      if (e.st === 'd' || (this.fogOn && !e.vis)) continue;
      const k = KINDS[e.k], M = MODELS[k.id], y = this.heightAt(e.rx, e.rz);
      if (k.b && g) { const h = k.size / 2; if (Math.abs(g.x - e.rx) < h && Math.abs(g.z - e.rz) < h) { const dd = Math.hypot(g.x - e.rx, g.z - e.rz); if (dd < bd) { bd = dd; best = e; } continue; } }
      const p = this.project(e.rx, y + M.h * 0.45, e.rz); if (p.z > 1) continue;
      const ppu = this.H / (2 * Math.tan(this.camera.fov * PI / 360) * this.camera.position.distanceTo(tmpV.set(e.rx, y, e.rz)));
      const rad = Math.max(16 * slop, (k.b ? k.size * 0.5 : k.r * 1.6 + 0.25) * ppu * slop);
      const dd = Math.hypot(p.x - sx, p.y - sy);
      if (dd < rad && dd / ppu < bd) { bd = dd / ppu; best = e; }
    }
    return best;
  }
  inRect(x0, y0, x1, y1) {
    const out = [], a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1);
    for (const e of this.ents.values()) {
      if (e.st === 'd' || (this.fogOn && !e.vis)) continue;
      const p = this.project(e.rx, this.heightAt(e.rx, e.rz) + 0.5, e.rz);
      if (p.x >= a && p.x <= b && p.y >= c && p.y <= d) out.push(e);
    }
    return out;
  }
  onScreen(e) { const p = this.project(e.rx, 0, e.rz); return p.x > 0 && p.x < this.W && p.y > 0 && p.y < this.H; }
  setGhost(tiles) {
    const g = this.ghost; g.count = Math.min(64, tiles.length);
    tiles.slice(0, 64).forEach(([x, y, ok], i) => {
      tmpM.makeTranslation(x + .5, this.heightAt(x + .5, y + .5) + 0.06, y + .5); g.setMatrixAt(i, tmpM);
      g.setColorAt(i, tmpC.set(ok ? '#4cd964' : '#ff4b3a'));
    });
    g.instanceMatrix.needsUpdate = true; if (g.instanceColor) g.instanceColor.needsUpdate = true;
  }

  // ---------- light & particle effects ----------
  // Halo, ground light and (for fires) embers for every glowing part of a model.
  glowPart(e, k, p, it, x, y, z, now, near) {
    const fx = this.fx, c = p.gc, gs = it.gs, fire = it.fire;
    let f = 0.85 + 0.15 * Math.sin(now * 2.2 + e.id), sz = gs * 2.6;
    if (gs < 0.2) { sz = gs * 2.2; f *= 0.7; }
    if (fire) f = 0.78 + 0.22 * Math.sin(now * 13 + e.id + x * 3) * Math.sin(now * 7.1 + e.id * 2.3 + z);
    // windows of a wrecked building flicker and go dark
    if (k.b && !k.neutral && it.win) { const hr = e.hp / k.hp; if (hr < 0.25) f *= Math.random() < 0.3 ? 0.1 : 0.6; else if (hr < 0.5) f *= 0.75 + 0.25 * Math.sin(now * 17 + x * 9); }
    fx.glow.add(x, y, z, sz, c[0] * f * 1.3, c[1] * f * 1.3, c[2] * f * 1.3, 0.5);
    if (k.b || k.neutral) fx.pools.add(x, this.heightAt(x, z) + 0.05, z, 1.4 + gs, c[0] * f * 0.2, c[1] * f * 0.2, c[2] * f * 0.2);
    if (!near) return;
    const dt = this.dt;
    if (fire) {
      if (Math.random() < 6 * dt) fx.add({ x: x + rnd(-.15, .15), y, z: z + .1, vx: rnd(-.2, .2), vy: rnd(0.8, 1.6), vz: rnd(-.2, .2), life: rnd(0.6, 1.2), s0: 0.09, s1: 0.02, c: [2.6, 0.9, 0.2], w: 1, g: -0.2, drag: 0.5 });
      fx.lights.add(x, y + 0.4, z + 0.5, 1, 0.5, 0.18, 1.8 * f, 5);
    } else if ((k.b || k.neutral) && gs >= 0.3 && Math.random() < 1.4 * dt) {
      fx.add({ x: x + rnd(-.25, .25), y: y + 0.1, z: z + rnd(-.25, .25), vx: 0, vy: rnd(0.3, 0.7), vz: 0, life: rnd(0.8, 1.4), s0: 0.1, s1: 0.02, c: [c[0] * 2.4, c[1] * 2.4, c[2] * 2.4], w: 1, g: 0, drag: 0, fade: 'in' });
    }
  }
  // Glowing streak behind a melee weapon while it swings.
  // The instant a melee blow lands: sparks off the weapon, a flash for heroes, a ground-shaking slam for the stone giant.
  strikeFx(e, k, v) {
    const fx = this.fx, big = k.hero || k.id === 'stonehide' || k.id === 'brute', c = TRAIL[k.id] || [1.8, 1.5, 1.0];
    fx.spark(v.x, v.y, v.z, big ? 7 : 3, c, big ? 2.6 : 1.6, 0.07, { life: 0.25, w: 1, g: 6 });
    if (k.hero) fx.flash(v.x, v.y, v.z, c.map(q => q / 2.2), 2.6, 0.12, 4, 0, 0.55);
    if (k.id === 'stonehide') { const gy = this.heightAt(v.x, v.z); fx.puff(v.x, gy + 0.1, v.z, 4, [0.55, 0.5, 0.42], 0.45, 0.45, 1.5, 1.3, 0.8, 0.3); fx.ring && fx.ring(v.x, gy + 0.05, v.z); this.sound('stomp', e.rx, e.rz, 0.9); }
  }
  // Battle cries and snarls that go with an attack (not every swing, so fights don't turn into a choir).
  voice(e, k) {
    if (!this.onScreen(e)) return; const r = Math.random();
    if (k.id === 'ashwolf' || k.id === 'spiritwolf') { if (r < 0.45) this.sound('growl', e.rx, e.rz, 0.8); }
    else if (k.id === 'stonehide') { if (r < 0.3) this.sound('roar', e.rx, e.rz, 0.8); }
    else if (k.id === 'brute' || k.id === 'reaver' || k.id === 'gatherer') { if (r < (k.hero ? 0.35 : 0.2)) this.sound('grunt', e.rx, e.rz, 0.8); }
    else if (k.id === 'footman' || k.id === 'warden') { if (r < (k.hero ? 0.3 : 0.12)) this.sound('shout', e.rx, e.rz, 0.6); }
  }
  trail(e, k, v) {
    const hc = TRAIL[k.id], big = k.hero || k.id === 'stonehide' || k.id === 'brute';
    this.fx.add({ x: v.x, y: v.y, z: v.z, vx: 0, vy: 0, vz: 0, life: hc ? 0.24 : 0.15, s0: hc ? 0.36 : big ? 0.26 : 0.2, s1: 0.04,
      c: hc || (big ? [0.7, 0.62, 0.5] : [0.42, 0.4, 0.36]), w: 0.8, g: 0, drag: 0 });
  }
  // Hero auras, buff glows, spirit wolves, chimney smoke, burning buildings, gold glitter.
  entFx(e, k, M, y, s, now) {
    const fx = this.fx, dt = this.dt;
    if (k.u) {
      // wounded: flesh drips blood, armour and stone shed sparks or grit; a hero near death glows red underfoot
      const hr = e.hp / maxHpOf(k, e.ex);
      if (hr < 0.4 && Math.random() < (0.4 - hr) * 8 * dt) {
        const hy = y + M.h * s * 0.55, stone = k.id === 'stonehide', spirit = k.summon;
        fx.add({ smoke: 1, x: e.rx + rnd(-.15, .15), y: hy, z: e.rz + rnd(-.15, .15), vx: rnd(-.3, .3), vy: rnd(0, .5), vz: rnd(-.3, .3), life: rnd(0.5, 0.8), s0: 0.06, s1: 0.03,
          c: stone ? [0.45, 0.4, 0.35] : spirit ? [0.6, 0.9, 1.4] : [0.45, 0.03, 0.03], a: 0.9, g: 6, drag: 0.3 });
      }
      if (k.hero && hr < 0.3) { const pu = 0.5 + 0.5 * Math.sin(now * 7); fx.pools.add(e.rx, y + 0.05, e.rz, 1.6, 0.5 * pu, 0.04, 0.02); }
    }
    if (k.b && e.repT && now - e.repT < 0.6 && Math.random() < 5 * dt) {
      // being repaired: hammer sparks and fresh wood dust here and there on the walls
      const px = e.rx + rnd(-k.size * .4, k.size * .4), pz = e.rz + k.size * 0.45, py = y + rnd(0.4, M.h * s * 0.7);
      fx.spark(px, py, pz, 5, [2.6, 2, 0.9], 1.6, 0.07, { life: 0.35, w: 1, g: 6 }); fx.puff(px, py, pz, 1, [0.75, 0.62, 0.42], 0.35, 0.2, 0.8, 1.2, 0.3, 0.3);
    }
    if (k.hero) {
      const tc = this.ocols[e.o] || this.ocols[4], pu = 0.26 + 0.06 * Math.sin(now * 2.4 + e.id);
      fx.pools.add(e.rx, y + 0.05, e.rz, 1.5, tc.r * pu, tc.g * pu, tc.b * pu);
      const hs = this.last && this.last.hs && this.last.hs[e.id], b = hs ? hs[6] | 0 : 0;
      if (b & 1) {
        fx.pools.add(e.rx, y + 0.05, e.rz, 2.2, 0.45, 0.34, 0.08);
        if (Math.random() < 10 * dt) { const a = rnd(0, 6.3); fx.add({ x: e.rx + Math.cos(a) * 0.7, y: y + 0.2, z: e.rz + Math.sin(a) * 0.7, vx: 0, vy: rnd(1, 1.8), vz: 0, life: 0.9, s0: 0.14, s1: 0.03, c: [2.6, 2, 0.6], w: 1, g: 0, drag: 0 }); }
      }
      if (b & 2) {
        fx.pools.add(e.rx, y + 0.05, e.rz, 1.9, 0.6, 0.08, 0.03);
        if (Math.random() < 20 * dt) { const a = rnd(0, 6.3); fx.add({ x: e.rx + Math.cos(a) * 0.35, y: y + rnd(0.3, 1.4), z: e.rz + Math.sin(a) * 0.35, vx: 0, vy: rnd(0.8, 1.6), vz: 0, life: 0.45, s0: 0.36, s1: 0.05, c: [2.6, 0.45, 0.15], w: 0.8, g: 0, drag: 0 }); }
      }
    } else if (k.id === 'spiritwolf') {
      fx.pools.add(e.rx, y + 0.05, e.rz, 1.1, 0.1, 0.28, 0.42);
      fx.glow.add(e.rx, y + 0.5, e.rz, 1.3, 0.1, 0.26, 0.45, 0);
      if (Math.random() < 8 * dt) fx.add({ x: e.rx + rnd(-.3, .3), y: y + 0.5, z: e.rz + rnd(-.3, .3), vx: 0, vy: rnd(0.5, 1), vz: 0, life: 0.7, s0: 0.16, s1: 0.02, c: [0.8, 2, 3], w: 1, g: 0, drag: 0 });
    }
    const bf = e.bf | 0;
    if (bf && k.u) {
      if (bf & BUFF.guard) { fx.pools.add(e.rx, y + 0.05, e.rz, 1.1, 0.12, 0.26, 0.5); if (Math.random() < 5 * dt) fx.add({ x: e.rx + rnd(-.35, .35), y: y + rnd(0.3, 1.1), z: e.rz + rnd(-.35, .35), vx: 0, vy: 0.3, vz: 0, life: 0.6, s0: 0.22, s1: 0.05, c: [0.6, 1.2, 2.4], w: 1, g: 0, drag: 0 }); }
      if (bf & BUFF.haste && Math.random() < 9 * dt) { const a = rnd(0, 6.3); fx.add({ x: e.rx + Math.cos(a) * 0.4, y: y + rnd(0.1, 0.9), z: e.rz + Math.sin(a) * 0.4, vx: -Math.sin(e.rf) * 1.5, vy: 0.2, vz: -Math.cos(e.rf) * 1.5, life: 0.35, s0: 0.14, s1: 0.02, c: [2.6, 2.3, 0.7], w: 1, g: 0, drag: 0 }); }
      if (bf & BUFF.weak) { fx.pools.add(e.rx, y + 0.05, e.rz, 1, 0.3, 0.05, 0.35); if (Math.random() < 3 * dt) fx.puff(e.rx, y + 0.9, e.rz, 1, [0.25, 0.1, 0.3], 0.45, 0.25, 0.7, 1.1, 0.1, 0.4); }
      if (bf & BUFF.curse) { fx.pools.add(e.rx, y + 0.05, e.rz, 1, 0.16, 0.4, 0.08); if (Math.random() < 6 * dt) { const a = now * 4 + e.id; fx.add({ x: e.rx + Math.cos(a) * 0.45, y: y + 0.4 + Math.sin(now * 3) * 0.2, z: e.rz + Math.sin(a) * 0.45, vx: 0, vy: 0.4, vz: 0, life: 0.6, s0: 0.15, s1: 0.03, c: [0.6, 2, 0.3], w: 1, g: 0, drag: 0 }); } }
      if (bf & BUFF.root) fx.pools.add(e.rx, y + 0.05, e.rz, 0.9, 0.1, 0.32, 0.05);
      if (bf & BUFF.slow && !(bf & BUFF.curse)) fx.pools.add(e.rx, y + 0.05, e.rz, 0.8, 0.1, 0.2, 0.4);
    }
    if (!k.b) return;
    if (k.id === 'stonehide' && e.spd > 0.4) { const ph = Math.sin(e.walk); if ((e.stepS || 0) * ph < 0) this.sound('stomp', e.rx, e.rz, 0.5); e.stepS = ph; }
    if (k.b && !k.neutral && e.hp / k.hp < 0.55 && Math.random() < 0.6 * dt) this.sound('crackle', e.rx, e.rz, 0.7);
    const ch = CHIMNEY[k.id], working = e.st === 't';
    if (ch && Math.random() < (working ? 5 : 2.2) * dt) fx.puff(e.rx + ch[0] * s, y + ch[1] * s, e.rz + ch[2] * s, 1, [0.62, 0.6, 0.58], working ? 0.42 : 0.32, 0.25, working ? 1.7 : 1.4, 3, 0.12, 0.55);
    if (working && !k.neutral) {
      // a building at work: warm light spilling from the door, and anvil sparks at the forge
      const pu = 0.75 + 0.25 * Math.sin(now * 4 + e.id), dz = e.rz + k.size * 0.55;
      fx.pools.add(e.rx, y + 0.05, dz, 1.6, 0.42 * pu, 0.3 * pu, 0.1 * pu);
      if (k.research) {
        // sparks fly exactly when the smith's hammer lands (same beat as the hammer animation)
        const ph = (now * 1.6 + e.id * 0.37) % 1, hit = ANVIL[k.id];
        if (hit && e.hamPh != null && ph < e.hamPh) {
          const hx = e.rx + hit[0] * s, hy = y + hit[1] * s, hz = e.rz + hit[2] * s, bone = k.id === 'bonecraft';
          this.sound('anvil', e.rx, e.rz, 0.7);
          fx.spark(hx, hy, hz, 16, bone ? [1.2, 3, 0.6] : [3, 1.6, 0.4], 2.8, 0.09, { life: 0.45, w: 1, g: 7 });
          fx.flash(hx, hy + 0.1, hz, bone ? [0.5, 1, 0.3] : [1, 0.6, 0.25], 2.4, 0.15, 4, 0, 0.35);
        }
        e.hamPh = ph;
      } else if (Math.random() < 1.2 * dt) fx.add({ x: e.rx + rnd(-0.6, 0.6), y: y + M.h * s * 0.9, z: e.rz + rnd(-0.6, 0.6), vx: 0, vy: 0.6, vz: 0, life: 1, s0: 0.12, s1: 0.03, c: [2.2, 1.9, 1], w: 1, g: 0, drag: 0, fade: 'in' });
    }
    const hpR = e.hp / k.hp;
    if (hpR < 0.8 && hpR >= 0.55 && Math.random() < 1.6 * dt) {
      // light damage: thin smoke wisps from a crack
      const ox = (hash(e.id * 7) - 0.5) * k.size * 0.5; fx.puff(e.rx + ox, y + M.h * s * 0.6, e.rz + k.size * 0.3, 1, [0.4, 0.39, 0.37], 0.3, 0.2, 0.9, 2, 0.1, 0.6);
    }
    if (hpR < 0.55) {
      const n = hpR < 0.25 ? 3 : hpR < 0.4 ? 2 : 1, fl = 0.8 + 0.2 * Math.sin(now * 17 + e.id) * Math.sin(now * 9 + e.id);
      for (let j = 0; j < n; j++) {
        // Flames sit on the roof (near the top and towards the front so they aren't hidden inside it).
        const ox = (hash(e.id * 3 + j) - 0.5) * k.size * 0.4, oz = 0.15 + hash(e.id * 5 + j * 7) * k.size * 0.25;
        const fx0 = e.rx + ox, fz0 = e.rz + oz, fy = y + M.h * s * (0.88 - Math.hypot(ox, oz) / (k.size * 1.2));
        if (Math.random() < 18 * dt) fx.add({ x: fx0 + rnd(-.2, .2), y: fy, z: fz0 + rnd(-.2, .2), vx: rnd(-.15, .15), vy: rnd(1.2, 2.2), vz: rnd(-.15, .15), life: rnd(0.35, 0.7), s0: rnd(0.55, 0.85), s1: 0.1, c: [2.4, 0.95, 0.25], w: 0.9, g: 0, drag: 0.6 });
        if (Math.random() < 3.5 * dt) fx.puff(fx0, fy + 0.6, fz0, 1, [0.16, 0.15, 0.14], 0.55, 0.5, 1.8, 2.5, 0.2, 0.9);
        if (Math.random() < 3 * dt) fx.add({ x: fx0, y: fy, z: fz0, vx: rnd(-.6, .6), vy: rnd(1.5, 2.8), vz: rnd(-.6, .6), life: rnd(0.8, 1.5), s0: 0.08, s1: 0.02, c: [2.8, 1.1, 0.3], w: 1, g: 0.6, drag: 0.4 });
      }
      fx.lights.add(e.rx, y + M.h * s + 0.8, e.rz + k.size * 0.6, 1, 0.48, 0.16, 2 + 2.5 * fl * n, 9);
      fx.pools.add(e.rx, y + 0.05, e.rz, k.size * 1.1 + 0.6, 0.45 * fl, 0.18 * fl, 0.05 * fl);
      if (hpR < 0.25) {
        // near collapse: falling debris, heavy black smoke, crackling embers
        if (Math.random() < 2.5 * dt) this.debris(e.rx + rnd(-1, 1), y + M.h * s * 0.8, e.rz + rnd(-1, 1), 2, [0.3, 0.27, 0.24], 1.5, 0.08);
        if (Math.random() < 4 * dt) fx.puff(e.rx + rnd(-.6, .6), y + M.h * s, e.rz + rnd(-.6, .6), 1, [0.1, 0.09, 0.09], 0.7, 0.7, 2.4, 3, 0.25, 1.1);
        if (Math.random() < 6 * dt) fx.add({ x: e.rx + rnd(-1, 1), y: y + M.h * s * 0.7, z: e.rz + rnd(-1, 1), vx: rnd(-.8, .8), vy: rnd(2, 3.5), vz: rnd(-.8, .8), life: rnd(1, 1.8), s0: 0.09, s1: 0.02, c: [3, 1.2, 0.3], w: 1, g: 0.8, drag: 0.4 });
      }
    }
  }
  // Sparks and a quick flash where a blow lands.
  // Where a blow lands: metal sparks on armour, blood on flesh, chips and dust on buildings, with a quick light.
  hitFx(e, dmg = 10) {
    const k = KINDS[e.k], fx = this.fx, gy = this.heightAt(e.rx, e.rz), y = gy + (k.b ? 1.2 : 0.75 * (MODELS[k.id].s || 1)), big = dmg > 25;
    if (k.b) {
      const thorn = ['lodge', 'warcamp', 'burrow', 'spire', 'bonecraft'].includes(k.id), col = thorn ? [0.45, 0.3, 0.16] : [0.62, 0.58, 0.5];
      const hx = e.rx + rnd(-k.size * 0.35, k.size * 0.35), hz = e.rz + k.size * 0.35;
      this.debris(hx, y, hz, big ? 7 : 4, col, 2.4, 0.08);
      fx.puff(hx, y - 0.3, hz, big ? 3 : 2, thorn ? [0.42, 0.33, 0.24] : [0.6, 0.57, 0.52], 0.45, 0.4, 1.3, 1.1, 0.5, 0.5);
      fx.spark(hx, y, hz, 3, [2.2, 1.6, 0.9], 2, 0.08, { life: 0.3, w: 1, g: 7 });
      fx.flash(hx, y, hz, [1, 0.8, 0.55], 2.4, 0.14, 4, 0, 0.5);
      return;
    }
    const metal = k.hero || (k.armor || 0) >= 2 || k.id === 'stonehide' || k.summon;
    if (metal) {
      fx.spark(e.rx, y, e.rz, big ? 10 : 6, k.summon ? [1, 2, 3] : [2.6, 2.2, 1.4], 3, 0.1, { life: 0.3, w: 1, g: 8 });
      fx.flash(e.rx, y, e.rz, [1, 0.9, 0.7], big ? 4 : 2.6, 0.14, 4, 0, big ? 0.8 : 0.55);
    } else {
      for (let i = 0; i < (big ? 8 : 5); i++) fx.add({ smoke: 1, x: e.rx, y, z: e.rz, vx: rnd(-1.6, 1.6), vy: rnd(0.6, 2.2), vz: rnd(-1.6, 1.6), life: rnd(0.35, 0.6), s0: rnd(0.07, 0.12), s1: 0.04, c: [0.42, 0.03, 0.03], a: 0.95, g: 7, drag: 0.5 });
      fx.flash(e.rx, y, e.rz, [1, 0.6, 0.5], 1.8, 0.12, 3.5, 0, 0.4);
    }
    // feet scuffle up a little dust
    fx.puff(e.rx, gy + 0.15, e.rz, big ? 2 : 1, [0.55, 0.5, 0.42], 0.3, 0.3, 0.9, 0.7, 0.6, 0.2);
  }
  // The moment an attack starts: dust from a heavy swing, a glint off a bow, a glow under a casting staff.
  attackFx(e, k) {
    const fx = this.fx, y = this.heightAt(e.rx, e.rz), fxd = Math.sin(e.rf), fzd = Math.cos(e.rf);
    if (k.b) return;
    if (!k.proj) {
      const heavy = k.hero || ['brute', 'stonehide', 'footman'].includes(k.id);
      if (heavy) fx.puff(e.rx + fxd * 0.5, y + 0.1, e.rz + fzd * 0.5, k.hero ? 2 : 1, [0.55, 0.5, 0.42], 0.35, 0.35, 1.1, 0.8, 0.8, 0.25);
    } else if (PROJ[k.id]) {
      const st = PROJ[k.id]; fx.pools.add(e.rx, y + 0.05, e.rz, 1.3, st.L[0] * 0.5, st.L[1] * 0.5, st.L[2] * 0.5);
      fx.flash(e.rx, y + 0.1, e.rz, st.L, 3, 0.35, 4, 1.4, 0);
    } else fx.add({ x: e.rx + fxd * 0.45, y: y + 1, z: e.rz + fzd * 0.45, vx: 0, vy: 0, vz: 0, life: 0.12, s0: 0.35, s1: 0.1, c: [1.4, 1.25, 0.9], w: 1, g: 0, drag: 0 });
  }
  // Under construction: dust at the base, sparks where the frame is rising, warm work light.
  // Construction finished: the scaffolding falls away in a ring of dust, golden motes rise and a warm flash lights the site.
  doneFx(e, k, M, y, s) {
    const fx = this.fx, r = k.size * 0.62; e.doneT = this.clock;
    for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; fx.puff(e.rx + Math.cos(a) * r, y + 0.15, e.rz + Math.sin(a) * r, 1, [0.66, 0.56, 0.42], 0.34, 0.3, 0.9, 2.2, 0.12, 0.5); }
    for (let i = 0; i < 26; i++) fx.add({ x: e.rx + rnd(-r, r), y: y + rnd(0.2, M.h * s * 0.8), z: e.rz + rnd(-r, r), vx: rnd(-.3, .3), vy: rnd(1, 2.4), vz: rnd(-.3, .3), life: rnd(0.7, 1.3), s0: 0.1, s1: 0.02, c: [2.6, 2.0, 0.8], w: 1, g: 0, drag: 0.6 });
    this.debris(e.rx, y + M.h * s * 0.5, e.rz, 8, [0.55, 0.4, 0.24], 2.2, 0.06);
    fx.flash(e.rx, y + M.h * s * 0.6, e.rz, [1, 0.8, 0.45], 3, 0.3, 7, 0, 0.5);
  }
  // A building slips into a worse damage stage: chunks break off, dust bursts out, something cracks.
  crackFx(e, k, M, y, s, tier) {
    const fx = this.fx, top = y + M.h * s * 0.7, n = 6 + tier * 5;
    this.debris(e.rx, top, e.rz, n, [0.5, 0.46, 0.4], 2.6 + tier * 0.6, 0.12 + tier * 0.03);
    fx.puff(e.rx, y + 0.5, e.rz, 3 + tier * 2, [0.55, 0.5, 0.44], 0.5, 0.6, 2 + tier * 0.4, 1.6, 0.9, 0.5);
    if (tier >= 2) { fx.spark(e.rx, top, e.rz, 10 * tier, [3, 1.3, 0.35], 3, 0.1, { life: 0.9, g: 4 }); fx.flash(e.rx, top, e.rz, [1, 0.55, 0.2], 6 + tier * 3, 0.4, 7, k.size, 1); }
    this.sound(tier >= 3 ? 'dieStone' : 'hitBuilding', e.rx, e.rz, tier >= 3 ? 0.6 : 1);
  }
  // Rubble left by destroyed buildings: burning and smoking at first, then settling and fading away.
  updRubble(dt, now) {
    let n = 0;
    this.rubble = this.rubble.filter(r => now - r.t < 45);
    for (const r of this.rubble) {
      const a = now - r.t, y = this.heightAt(r.x, r.z), sink = Math.max(0, a - 38) * 0.06;
      if (this.fogOn && !this.visAt(r.x, r.z)) continue;
      if (n < 48) { tmpM.compose(tmpV.set(r.x, y - sink, r.z), tmpQ.setFromAxisAngle(UP, r.rot), tmpS.set(r.s, r.s * 0.9, r.s)); this.pose(this.rkm, n++, tmpM, this.anDead, this.whiteC, Math.max(0.35, 1 - a * 0.015), null); }
      if (!this.onScreenXZ(r.x, r.z)) continue;
      const fx = this.fx, heat = Math.max(0, 1 - a / 14);
      // secondary blasts shortly after the collapse
      if (!r.b1 && a > 0.35) { r.b1 = 1; fx.spark(r.x + rnd(-.6, .6), y + 1, r.z + rnd(-.6, .6), 24, [3, 1.2, 0.3], 3.5, 0.13, { life: 1, g: 4 }); fx.flash(r.x, y + 1, r.z, [1, 0.5, 0.15], 18, 0.6, 9, r.s, 1.6); this.sound('thump', r.x, r.z, 0.8); }
      if (!r.b2 && a > 0.9) { r.b2 = 1; fx.puff(r.x, y + 0.3, r.z, 12, [0.5, 0.46, 0.42], 0.55, 1.0, 3.6, 2.4, 2.2, 0.35); }
      if (heat > 0) {
        if (Math.random() < 5 * heat * dt) fx.puff(r.x + rnd(-.6, .6), y + 0.4, r.z + rnd(-.6, .6), 1, [0.12, 0.11, 0.1], 0.6 * heat + 0.2, 0.5, 2.2, 3.2, 0.2, 0.9);
        if (Math.random() < 8 * heat * dt) fx.add({ x: r.x + rnd(-.8, .8), y: y + 0.3, z: r.z + rnd(-.8, .8), vx: rnd(-.4, .4), vy: rnd(1.2, 2.6), vz: rnd(-.4, .4), life: rnd(0.8, 1.5), s0: 0.08, s1: 0.02, c: [3, 1.1, 0.3], w: 1, g: 0.6, drag: 0.4 });
        fx.pools.add(r.x, y + 0.05, r.z, r.s * 1.2, 0.5 * heat, 0.2 * heat, 0.05 * heat);
        if (heat > 0.5 && Math.random() < 0.5 * dt) this.sound('crackle', r.x, r.z, 0.5);
      } else if (Math.random() < 0.6 * dt) fx.puff(r.x + rnd(-.5, .5), y + 0.3, r.z + rnd(-.5, .5), 1, [0.4, 0.38, 0.36], 0.25, 0.3, 1.4, 3, 0.1, 0.5);
    }
    for (const p of this.rkm.meshes) { p.mesh.count = n; p.mesh.visible = n > 0; if (n) { p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true; } }
  }
  consFx(e, k, M, y, s, grow, now) {
    const fx = this.fx, dt = this.dt, r = k.size * 0.5, top = y + M.h * s * grow;
    fx.pools.add(e.rx, y + 0.05, e.rz, k.size * 0.8, 0.22, 0.16, 0.06);
    if (Math.random() < 3 * dt) fx.puff(e.rx + rnd(-r, r), y + 0.15, e.rz + rnd(-r, r), 1, [0.62, 0.56, 0.46], 0.4, 0.3, 1.2, 1.4, 0.3, 0.35);
    if (Math.random() < 5 * dt) fx.spark(e.rx + rnd(-r, r) * 0.8, top, e.rz + rnd(-r, r) * 0.8, 3, [2.6, 2, 0.8], 1.6, 0.07, { life: 0.4, w: 1, g: 6 });
    // wood chips and plaster flecks flying off the scaffolding
    if (Math.random() < 3 * dt) fx.add({ smoke: 1, x: e.rx + rnd(-r, r), y: top * 0.6 + y * 0.4, z: e.rz + r * 1.05, vx: rnd(-1, 1), vy: rnd(1, 2.4), vz: rnd(0.2, 1), life: rnd(0.6, 1), s0: 0.06, s1: 0.05, c: [0.7, 0.52, 0.3], a: 1, g: 7, drag: 0.2 });
    if (Math.random() < 0.6 * dt) fx.add({ x: e.rx, y: top + 0.2, z: e.rz, vx: 0, vy: 0.5, vz: 0, life: 1.2, s0: 0.2, s1: 0.05, c: [2.4, 2.1, 1], w: 1, g: 0, drag: 0, fade: 'in' });
  }
  impact(a, x, y, z) {
    if (a.st) {
      const c = a.st.c;
      this.fx.spark(x, y, z, 12, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], 2.5, 0.16, { life: 0.5, w: 1, g: 4 });
      this.fx.flash(x, y + 0.3, z, a.st.L, 9, 0.3, 5, 1.4, 1.1);
    } else this.fx.spark(x, y, z, 4, [1.6, 1.3, 0.8], 1.6, 0.08, { life: 0.3, w: 1, g: 6 });
  }

  // ---------- frame ----------
  frame(dt) {
    this.clock += dt; this.dt = dt; const now = this.clock;
    this.updCamera(dt);
    this.fx.begin();
    const cx = this.cam.x, cz = this.cam.z - 3, nx = this.cam.d * 0.75 + 4, nz = this.cam.d * 0.6 + 4;
    if (this.fogOn && (this.fogT -= dt) <= 0) { this.fogT = 0.2; this.updateFog(); }
    const counts = new Array(KINDS.length).fill(0), selList = []; this.scafN = 0; let auraN = 0;
    this.refreshCols(); const tcols = this.ocols, ur = this.uRing; let urN = 0;
    for (const e of this.ents.values()) {
      const k = KINDS[e.k], km = this.km[e.k], M = km && km.model;
      const age = Math.min(now - e.ta, this.snapInt * 1.3);
      const px = e.x + e.vx * age, pz = e.z + e.vz * age, ox = e.rx, oz = e.rz, f = Math.min(1, dt * 14);
      e.rx += (px - e.rx) * f; e.rz += (pz - e.rz) * f;
      const sp = Math.hypot(e.rx - ox, e.rz - oz) / Math.max(dt, 1e-3);
      e.spd += (sp - e.spd) * Math.min(1, dt * 10);
      e.rf = lerpAng(e.rf, e.face, Math.min(1, dt * 12));
      if (e.st === 'd' || !km || !this.shown(e)) continue;
      const i = counts[e.k]++; if (i >= km.cap) continue;
      e.walk += e.spd * dt * 5.5;
      if (e.swingT > 0) { e.swingT += dt / 0.38; if (e.swingT >= 1) e.swingT = 0; }
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 6);
      const moving = e.spd > 0.4 ? 1 : 0, an = this.an;
      const caster = k.proj && (k.hero || k.id === 'hexer' || k.id === 'priest' || k.id === 'mender'), bow = k.proj && !caster && k.id !== 'spearman', beast = !!(this.km[e.k].model.piv && this.km[e.k].model.piv.jaw);
      const leg = Math.sin(e.walk) * (beast ? 0.85 : k.hero ? 0.6 : 0.7) * moving, bob = Math.abs(Math.sin(e.walk)) * (beast ? 0.07 : 0.05) * moving;
      let swing = 0, armL = 0, head = 0, headX = 0, jaw = 0, tilt = 0, lunge = 0, roll = 0, breathe = 0, twist = 0, hop = 0, squash = 0, cape = 0;
      if (!k.b) {
        // walking: a heavy, bouncy stride, arms pumping against the legs, hips rolling and shoulders turning with each step;
        // standing still: breathing, shifting weight from foot to foot and glancing around
        if (moving) {
          armL = -leg * 0.8; swing = leg * 0.6; tilt += beast ? 0.02 : k.hero ? 0.09 : 0.07;
          if (!beast) { roll += Math.sin(e.walk) * 0.045; twist = Math.sin(e.walk) * 0.1; squash = -Math.cos(e.walk * 2) * 0.025; }
          else { tilt += Math.sin(e.walk * 2) * 0.05; squash = Math.cos(e.walk * 2) * 0.02; }
          cape = 0.32 + 0.1 * Math.sin(e.walk * 2 + 0.6);
        } else {
          breathe = Math.sin(now * 2.2 + e.id) * 0.02; roll += Math.sin(now * 0.8 + e.id * 1.7) * 0.018;
          cape = 0.05 + 0.05 * Math.sin(now * 1.6 + e.id) + 0.02 * Math.sin(now * 4.1 + e.id * 2);
          if ((e.lookT = (e.lookT || 0) - dt) <= 0) { e.lookT = 2 + Math.random() * 4; e.lookTo = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 1.3; }
          e.look = (e.look || 0) + ((e.lookTo || 0) - (e.look || 0)) * Math.min(1, dt * 3); head = e.look;
          // now and then an idle flourish: soldiers heft their weapon, casters raise their staff, beasts sniff the ground and shake
          if (e.job !== JOB.fight && !(e.swingT > 0) && e.st !== 'g' && e.st !== 'b' && e.st !== 's') {
            e.fidT = (e.fidT ?? 4 + (e.id % 7)) - dt;
            if (e.fidT < 0) {
              const t = -e.fidT / 1.3, p = Math.sin(Math.min(1, t) * PI);
              if (beast) { headX = 0.6 * p; head = Math.sin(t * 18) * 0.3 * p; roll += Math.sin(t * 30) * 0.06 * p; }
              else if (caster) { swing = -1.3 * p; armL = -0.3 * p; headX = -0.2 * p; }
              else { swing = -1.1 * p + Math.sin(t * PI * 2) * 0.2 * p; twist = 0.25 * p; headX = 0.1 * p; }
              if (t >= 1) e.fidT = 6 + Math.random() * 8;
            }
          }
        }
        // battle stance: weapons raised, bows drawn, staffs held out, beasts crouched and snarling
        if (e.job === JOB.fight && !moving && !(e.swingT > 0)) {
          head = 0; const bb = Math.sin(now * 5 + e.id);
          if (bow) { armL = -1.45; swing = -1.3 + Math.sin(now * 3 + e.id) * 0.04; twist = -0.25; }
          else if (caster) { swing = -0.7 + Math.sin(now * 4 + e.id) * 0.06; armL = -0.5 + Math.sin(now * 4 + e.id + 1) * 0.08; twist = 0.1; }
          else if (beast) { headX = 0.2; jaw = 0.15 + 0.1 * Math.sin(now * 9 + e.id); tilt += 0.08; squash = -0.04; }
          else { swing = -0.6 + bb * 0.1; armL = -0.5; tilt += 0.07; twist = -0.12; squash = -0.03 + bb * 0.012; }
        }
        if (e.swingT > 0) {
          const t = e.swingT, p = Math.sin(t * PI); head = 0;
          if (bow) {
            // draw back, loose with a snap of recoil
            armL = -1.5; swing = t < 0.2 ? -1.5 + t * 2 : -1.1 - (t - 0.2) * 0.3; twist = -0.3 + 0.15 * p;
            const rc = t > 0.18 && t < 0.5 ? Math.sin((t - 0.18) / 0.32 * PI) : 0; tilt -= 0.14 * rc; lunge -= 0.09 * rc;
          } else if (caster) {
            // gather power low, then thrust the staff up and forward
            const up = t < 0.35 ? -0.4 * (t / 0.35) : -0.4 + -1.6 * Math.sin(Math.min(1, (t - 0.35) / 0.3) * PI / 2) * (t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1);
            swing = up; armL = -0.9 * p; tilt += t < 0.35 ? 0.08 * t / 0.35 : -0.14 * p; headX = -0.2 * p; squash = t < 0.35 ? -0.05 * t / 0.35 : 0.04 * p; cape += 0.3 * p;
          } else if (beast) {
            // crouch, pounce and snap
            const cr = t < 0.3 ? t / 0.3 : 0, le = t >= 0.3 ? Math.sin(Math.min(1, (t - 0.3) / 0.6) * PI) : 0;
            headX = 0.4 * le - 0.15 * cr; jaw = 0.9 * le; lunge += 0.34 * le - 0.06 * cr; tilt += 0.14 * le - 0.08 * cr; hop = 0.12 * le; squash = -0.07 * cr;
          } else {
            // anticipation: coil back and wind up overhead; strike down hard turning the shoulders through; follow through and recover
            swing = t < 0.4 ? -2.6 * (t / 0.4) ** 0.8 : t < 0.52 ? -2.6 + 2.9 * ((t - 0.4) / 0.12) : 0.3 - 0.3 * ((t - 0.52) / 0.48) ** 0.6;
            const st = t > 0.4 && t < 0.72 ? Math.sin((t - 0.4) / 0.32 * PI) : 0, wu = t < 0.4 ? t / 0.4 : 0;
            armL = -0.55 - 0.3 * wu + 0.2 * st; tilt += -0.12 * wu + 0.28 * st; lunge += -0.05 * wu + 0.26 * st; headX = 0.2 * st - 0.1 * wu;
            twist = -0.35 * wu + 0.42 * st; squash = -0.06 * st + 0.03 * wu; cape += 0.35 * st;
          }
        }
        if (e.st === 's') { swing = -2.6 - 0.2 * Math.sin(now * 10); armL = -2.4 - 0.2 * Math.sin(now * 10 + 1); tilt -= 0.14; headX = -0.3; cape = 0.25 + 0.12 * Math.sin(now * 9 + e.id); squash = 0.03 * Math.sin(now * 10); }
        else if (e.st === 'g' || e.st === 'b') {
          const ph = Math.abs(Math.sin(now * 5 + e.id)); swing = -ph * 1.7; armL = swing * 0.85; tilt += ph * 0.14; head = 0; headX = 0.2; squash = -(1 - ph) * 0.04; twist = -ph * 0.12;
          if (e.wph > 0.2 && ph <= 0.2 && !this.quiet && this.onScreen(e)) this.workSound(e);
          e.wph = ph;
        }
        // flinch when hit; sway and hang the head when nearly dead
        if (e.hitA > 0) { e.hitA = Math.max(0, e.hitA - dt * 5); const h = e.hitA * e.hitA; tilt -= 0.34 * h; lunge -= 0.14 * h; headX -= 0.3 * h; squash -= 0.05 * h; twist += 0.15 * h * (e.id % 2 ? 1 : -1); cape += 0.25 * h; }
        const hr = e.hp / maxHpOf(k, e.ex);
        if (hr < 0.3 && !moving) { roll = Math.sin(now * 2.2 + e.id) * 0.06; headX += 0.2; }
        // badly wounded units limp: one stiff leg, a lurching gait, head down
        if (hr < 0.5 && moving && !beast) { e.limp = 1; roll += Math.sin(e.walk) * 0.07; headX += 0.12; } else e.limp = 0;
      }
      an.legL = e.limp ? leg * 0.35 : leg; an.legR = -leg; an.armL = armL; an.swing = swing; an.head = head; an.headX = headX; an.jaw = jaw; an.cape = cape;
      if (!k.b && !moving && !beast && (e.job === JOB.fight || e.swingT > 0)) { an.legL = -0.18; an.legR = 0.22; } // feet planted in a fighting stance
      an.tail = Math.sin(now * (moving ? 11 : 3) + e.id) * (moving ? 0.25 : 0.4);
      const bhr = k.b ? e.hp / k.hp : 1;
      an.flag = (Math.sin(now * 3.2 + e.id) * 0.32 + Math.sin(now * 7.7 + e.id * 2) * 0.1) * (bhr < 0.25 ? 0.3 : 1);
      an.mill = k.b && e.st !== 'c' && bhr >= 0.5 ? now * (e.st === 't' ? 2.4 : 1.2) + e.id : (e.millA || 0);
      if (k.b && bhr >= 0.5) e.millA = an.mill; an.spin = now * 1.6 + e.id;
      // hanging banners sway in the breeze; at work the smith's hammer falls in sharp strikes and bellows / drums pump
      const busy = k.b && e.st === 't';
      an.sway = (Math.sin(now * 1.9 + e.id * 1.3) * 0.09 + Math.sin(now * 4.3 + e.id) * 0.03) * (bhr < 0.25 ? 0.4 : 1);
      { const ph = (now * 1.6 + e.id * 0.37) % 1; an.hammer = busy ? (ph < 0.72 ? -1.0 * (ph / 0.72) ** 1.5 : -1.0 * (1 - (ph - 0.72) / 0.28) ** 3) : -0.15; }
      an.pump = busy ? -Math.abs(Math.sin(now * 5.2 + e.id)) * 0.5 : 0;
      an.carry = k.worker ? (e.ex === 1 ? 'G' : e.ex === 2 ? 'L' : null) : null;
      an.rank = k.hero ? 1 + Math.floor((e.ex || 1) / 5) : canRank(k) ? e.ex || 1 : 1;
      // bigger with every hero level (level 20 is about 40% larger) and every veteran rank (rank 5 about 30% larger)
      const grown = growOf(k, e.ex);
      const y = this.heightAt(e.rx, e.rz), s = (M.s || 1) * grown;
      if (k.u && auraN < 158 && (e.vis || !this.fogOn) && e.st !== 'd' && ((k.hero && e.ex >= 10) || (canRank(k) && e.ex >= 4))) {
        // glowing rune circle underfoot: one ring from hero level 10 / rank 4, a second counter-turning ring at level 20 / rank 5
        const top = k.hero ? e.ex >= 20 : e.ex >= 5, col = k.hero ? AURA[k.id] || [1, 0.85, 0.4] : [1, 0.78, 0.3], pu = 0.75 + 0.25 * Math.sin(now * 3 + e.id), r = k.r * (k.hero ? 1.95 : 2.1) * grown;
        const am = this.auraMesh, b = (k.hero ? 0.62 : 0.75) * pu;
        tmpM.compose(tmpV.set(e.rx, y + 0.06, e.rz), tmpQ2.setFromAxisAngle(UP, now * 0.7 + e.id), tmpS.set(r, 1, r)); am.setMatrixAt(auraN, tmpM); am.setColorAt(auraN++, tmpC.setRGB(col[0] * b, col[1] * b, col[2] * b));
        if (top) { tmpM.compose(tmpV.set(e.rx, y + 0.07, e.rz), tmpQ2.setFromAxisAngle(UP, -now * 1.1 - e.id), tmpS.set(r * 0.7, 1, r * 0.7)); am.setMatrixAt(auraN, tmpM); am.setColorAt(auraN++, tmpC.setRGB(col[0] * b * 1.3, col[1] * b * 1.3, col[2] * b * 1.3)); }
        if (Math.abs(e.rx - cx) < nx && Math.abs(e.rz - cz) < nz) { this.fx.pools.add(e.rx, y + 0.05, e.rz, r * 1.2, col[0] * 0.25 * pu, col[1] * 0.25 * pu, col[2] * 0.25 * pu);
          if (top && Math.random() < 6 * dt) { const a = Math.random() * 6.28; this.fx.add({ x: e.rx + Math.cos(a) * r * 0.8, y: y + 0.1, z: e.rz + Math.sin(a) * r * 0.8, vx: 0, vy: rnd(0.8, 1.6), vz: 0, life: rnd(0.6, 1), s0: 0.1, s1: 0.02, c: [col[0] * 2.5, col[1] * 2.5, col[2] * 2.5], w: 1, g: 0, drag: 0.2 }); } }
      }
      const cons = k.b && e.st === 'c', rise = cons ? 1 - e.ex / 63 : 0, grow = 1 - rise * 0.9;
      tmpQ.setFromAxisAngle(UP, k.b ? 0 : e.rf + twist);
      if (k.b && !k.neutral && !cons) {
        // damage stages: crossing 75%, 50%, 25% shakes loose a burst of rubble; below 25% the building leans
        const tier = bhr > 0.75 ? 0 : bhr > 0.5 ? 1 : bhr > 0.25 ? 2 : 3;
        if (e.tier != null && tier > e.tier && (e.vis || !this.fogOn)) this.crackFx(e, k, M, y, s, tier);
        e.tier = tier;
        if (tier === 3) tmpQ.multiply(tmpQ2.setFromAxisAngle(XAX, (e.id % 2 ? 0.04 : -0.04))).multiply(tmpQ2.setFromAxisAngle(ZAX, (e.id % 3 ? 0.03 : -0.03)));
        if (e.lastHp != null && e.hp > e.lastHp + 0.3) e.repT = now;
        e.lastHp = e.hp;
      }
      if (cons && this.scafN < 32 && (e.vis || !this.fogOn)) {
        tmpM.compose(tmpV.set(e.rx, y, e.rz), tmpQ2.identity(), tmpS.set(k.size * 1.04, M.h * s * 0.8, k.size * 1.04));
        this.pose(this.skm, this.scafN++, tmpM, this.anDead, this.whiteC, 1, null);
      }
      if (tilt || roll) tmpQ.multiply(tmpQ2.setFromAxisAngle(XAX, tilt)).multiply(tmpQ2.setFromAxisAngle(ZAX, roll));
      let jx = 0, jz = 0;
      if (k.b) {
        // buildings shake when struck, and tremble constantly when nearly destroyed
        const hr = e.hp / k.hp, sh = (e.flash || 0) * 0.07 + (hr < 0.25 && !cons ? 0.025 : 0);
        if (sh) { jx = (Math.random() - 0.5) * sh; jz = (Math.random() - 0.5) * sh; }
      } else if (lunge) { jx = Math.sin(e.rf) * lunge; jz = Math.cos(e.rf) * lunge; }
      // a finished building settles with a springy bounce
      let pop = 0; if (e.doneT != null) { const a = now - e.doneT; if (a < 0.9) pop = Math.sin(a * 17) * Math.exp(-a * 5.5) * 0.09; else e.doneT = null; }
      tmpM.compose(tmpV.set(e.rx + jx, y + bob + hop - rise * M.h * s * 0.92, e.rz + jz), tmpQ, tmpS.set(s * (1 - pop * 0.5 - squash * 0.5), s * (1 + breathe + pop + squash), s * (1 - pop * 0.5 - squash * 0.5)));
      // damaged buildings char darker; badly hurt units pulse red
      const char = k.b && !k.neutral && !cons ? 0.55 + 0.45 * Math.min(1, e.hp / k.hp / 0.7) : 1;
      const fl = 1 + e.flash * 1.6, dim = (cons ? 0.55 : 1) * char;
      const near = Math.abs(e.rx - cx) < nx && Math.abs(e.rz - cz) < nz;
      const cx2 = this.pctx; cx2.e = e; cx2.k = k; cx2.near = near; cx2.cons = cons; cx2.now = now;
      this.pose(km, i, tmpM, an, tcols[e.o] || tcols[4], fl * dim, cx2);
      if (near && !cons) this.entFx(e, k, M, y, s, now);
      if (k.b) { if (e.wasCons && !cons && (e.vis || !this.fogOn)) this.doneFx(e, k, M, y, s); e.wasCons = cons; }
      if (near && cons) this.consFx(e, k, M, y, s, grow, now);
      if ((this.sel.has(e.id) || this.hover === e.id) && (e.vis || !this.fogOn)) selList.push(e);
      if (k.u && urN < 600 && (e.vis || !this.fogOn) && (this.sel.has(e.id) || this.hover === e.id)) {
        const rl = this.rel(e.o), mine = rl === 'me';
        if ((mine && this.jobs !== 'off') || (!mine && this.fof && rl !== 'neutral' && rl !== 'other')) {
          let col = mine ? JOB_COL[e.job] || JOB_COL[0] : FOF[rl], pulse = 1;
          if (mine && e.job === JOB.idle && !k.hero) pulse = 0.55 + 0.45 * Math.abs(Math.sin(now * 3 + e.id));
          if (mine && (e.job === JOB.fight || e.st === 'a')) { col = JOB_COL[JOB.fight]; pulse = 0.75 + 0.25 * Math.sin(now * 9 + e.id); }
          const r = k.r * 1.4 + 0.08;
          tmpM.compose(tmpV.set(e.rx, y + 0.04, e.rz), tmpQ.identity(), tmpS.set(r, 1, r)); ur.setMatrixAt(urN, tmpM);
          ur.setColorAt(urN++, tmpC.set(col).multiplyScalar(pulse * (k.hero ? 1.25 : 1)));
        }
      }
    }
    // Fallen units topple and sink; destroyed buildings tilt and collapse into the ground.
    this.drawPlans(now);
    this.corpses = this.corpses.filter(c => now - c.t < (KINDS[c.k].b ? 2.2 : 1.8));
    for (const c of this.corpses) {
      const k = KINDS[c.k], km = this.km[c.k]; if (!km) continue; const i = counts[c.k]; if (i >= km.cap) continue; counts[c.k]++;
      const M = km.model, s = M.s || 1, a = now - c.t, y = this.heightAt(c.rx, c.rz);
      if (k.b) {
        const f = Math.min(1, a / 1.8); tmpQ.setFromAxisAngle(XAX, 0.18 * f * c.side).multiply(tmpQ2.setFromAxisAngle(ZAX, 0.12 * f));
        tmpM.compose(tmpV.set(c.rx, y - f * f * M.h * s * 0.9, c.rz), tmpQ, tmpS.set(s * (1 + 0.08 * f), s * (1 - 0.55 * f), s * (1 + 0.08 * f)));
      } else {
        const st = Math.min(1, a / 0.16), fl = Math.max(0, Math.min(1, (a - 0.12) / 0.38)), ff = fl * fl, bn = a > 0.5 ? Math.sin(Math.min(1, (a - 0.5) / 0.25) * PI) * 0.12 : 0;
        const beastC = !!(M.piv && M.piv.jaw), sink = Math.max(0, a - 0.95) * 0.7;
        if (beastC) tmpQ.setFromAxisAngle(UP, c.rf).multiply(tmpQ2.setFromAxisAngle(ZAX, (ff * 1.5 - bn) * c.side)).multiply(tmpQ2.setFromAxisAngle(XAX, 0.15 * st));
        else tmpQ.setFromAxisAngle(UP, c.rf + 0.2 * st * c.side).multiply(tmpQ2.setFromAxisAngle(XAX, -0.2 * st * (1 - fl) - ff * 1.5 + bn)).multiply(tmpQ2.setFromAxisAngle(ZAX, 0.3 * ff * c.side));
        const buck = (1 - fl) * st * 0.08;
        tmpM.compose(tmpV.set(c.rx - Math.sin(c.rf) * 0.18 * st, y + 0.1 * ff + bn * 0.3 - sink, c.rz - Math.cos(c.rf) * 0.18 * st), tmpQ, tmpS.set(s * (1 + buck * 0.5), s * (1 - buck), s * (1 + buck * 0.5)));
      }
      const dimc = Math.max(0.15, 0.6 - a * 0.25);
      this.pose(km, i, tmpM, this.anDead, tcols[c.o] || tcols[4], dimc, null);
    }
    this.updCritters(dt, now);
    this.updRubble(dt, now);
    for (const p of this.skm.meshes) { p.mesh.count = this.scafN; p.mesh.visible = this.scafN > 0; if (this.scafN) { p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true; } }
    ur.count = urN; ur.visible = urN > 0; if (urN) { ur.instanceMatrix.needsUpdate = true; ur.instanceColor.needsUpdate = true; }
    this.km.forEach((km, ki) => { if (!km) return; const n = Math.min(km.cap, counts[ki]); for (const p of km.meshes) { p.mesh.count = n; p.mesh.visible = n > 0; if (n) markUsed(p.mesh, n); } });
    // selection rings
    { const am = this.auraMesh; am.count = auraN; am.visible = auraN > 0; if (auraN) { am.instanceMatrix.needsUpdate = true; am.instanceColor.needsUpdate = true; } }
    const sm = this.selMesh; sm.count = Math.min(128, selList.length);
    selList.slice(0, 128).forEach((e, i) => {
      const k = KINDS[e.k], r = k.b ? k.size * 0.78 : k.r * 1.5 + 0.1, y = this.heightAt(e.rx, e.rz) + 0.05;
      tmpM.compose(tmpV.set(e.rx, y, e.rz), tmpQ.identity(), tmpS.set(r, 1, r)); sm.setMatrixAt(i, tmpM);
      const own = e.o === this.mySlot, ally = e.o < 4 && this.teams[e.o] === this.teams[this.mySlot];
      tmpC.set(e.o === NEUTRAL ? '#ffd34d' : e.o === CREEP ? '#ff9a3a' : own ? '#5cff6a' : ally ? '#7fd0ff' : '#ff5040'); if (!this.sel.has(e.id)) tmpC.multiplyScalar(0.45);
      sm.setColorAt(i, tmpC);
    });
    sm.instanceMatrix.needsUpdate = true; if (sm.instanceColor) sm.instanceColor.needsUpdate = true;
    this.updParticles(dt);
    if (this.post) this.post.render(); else this.renderer.render(this.scene, this.camera);
    this.drawOverlay(dt);
  }
  updParticles(dt) {
    const pm = this.pMesh; let n = 0;
    this.parts = this.parts.filter(p => (p.life -= dt) > 0);
    for (const p of this.parts) {
      p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const gy = this.heightAt(p.x, p.z); if (p.y < gy) { p.y = gy; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      const s = p.s * Math.min(1, p.life * 2);
      tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.identity(), tmpS.set(s, s, s)); pm.setMatrixAt(n, tmpM); pm.setColorAt(n, tmpC.setRGB(p.c[0], p.c[1], p.c[2])); n++;
    }
    pm.count = n; pm.instanceMatrix.needsUpdate = true; if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
    const am = this.aMesh, fx = this.fx; n = 0;
    let j = 0;
    for (const a of this.arrows) {
      const t = this.ents.get(a.tid); if (t) { a.tx = t.rx; a.tz = t.rz; }
      a.t += dt / a.dur;
      const ty = this.heightAt(a.tx, a.tz) + 0.8;
      if (a.t >= 1) { this.impact(a, a.tx, ty, a.tz); continue; }
      this.arrows[j++] = a;
      const k = a.t, x = a.sx + (a.tx - a.sx) * k, z = a.sz + (a.tz - a.sz) * k;
      const arc = Math.sin(k * PI) * Math.hypot(a.tx - a.sx, a.tz - a.sz) * (a.st ? 0.05 : 0.12), y = a.sy + (ty - a.sy) * k + arc;
      if (a.st) { // glowing bolt: hot core, wide halo, sparkling trail, and a light that travels with it
        const c = a.st.c;
        fx.glow.add(x, y, z, a.st.s, c[0], c[1], c[2], 1);
        fx.glow.add(x, y, z, a.st.s * 3.2, c[0] * 0.22, c[1] * 0.22, c[2] * 0.22, 0);
        fx.add({ x, y, z, vx: rnd(-.3, .3), vy: rnd(-.3, .3), vz: rnd(-.3, .3), life: 0.3, s0: a.st.s * 0.9, s1: 0, c: [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], w: 0.5, g: 0, drag: 1 });
        fx.lights.add(x, y, z, a.st.L[0], a.st.L[1], a.st.L[2], 5, 6);
      } else if (n < 96) {
        tmpQ.setFromAxisAngle(UP, Math.atan2(a.tx - a.sx, a.tz - a.sz));
        tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(.05, .05, a.len)); am.setMatrixAt(n++, tmpM);
        fx.add({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.14, s0: 0.11, s1: 0.02, c: [0.4, 0.34, 0.24], w: 0.3, g: 0, drag: 0 });
      }
    }
    this.arrows.length = j;
    am.count = n; am.instanceMatrix.needsUpdate = true;
    const rm = this.ringMesh; n = 0;
    this.rings = this.rings.filter(r => (r.t += dt / r.dur) < 1);
    for (const r of this.rings) {
      const s = r.shrink ? r.r * (1 - r.t * 0.6) : r.r * (0.2 + r.t * 0.8), fade = 1 - r.t;
      tmpM.compose(tmpV.set(r.x, this.heightAt(r.x, r.z) + 0.08, r.z), tmpQ.identity(), tmpS.set(s, 1, s)); rm.setMatrixAt(n, tmpM);
      rm.setColorAt(n, tmpC.setRGB(r.c[0] * fade, r.c[1] * fade, r.c[2] * fade)); if (++n >= 24) break;
    }
    rm.count = n; rm.instanceMatrix.needsUpdate = true; if (rm.instanceColor) rm.instanceColor.needsUpdate = true;
    fx.update(dt, { x: this.cam.x, z: this.cam.z - 3, d: this.cam.d, pos: this.camera.position });
  }
  // Small round job badge: crossed swords (fighting), pick (gold), axe (lumber), hammer (building), arrow (moving), Zz (idle).
  drawBadge(c, x, y, r, job, now, id) {
    const col = job === 'heal' ? '#5fe07a' : JOB_COL[job] || JOB_COL[0];
    let s = 1; if (job === JOB.fight) s = 1 + 0.15 * Math.sin(now * 10 + id); else if (job === JOB.idle) s = 1 + 0.12 * Math.sin(now * 3 + id); else if (job === 'heal') s = 1 + 0.14 * Math.sin(now * 4 + id);
    r *= s;
    c.save(); c.translate(x, y);
    if (job === 'heal') {
      // healing: a soft green halo that breathes, and little + signs floating up and fading
      const g = c.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.1); g.addColorStop(0, 'rgba(95,224,122,.55)'); g.addColorStop(1, 'rgba(95,224,122,0)');
      c.globalAlpha = 0.6 + 0.4 * Math.sin(now * 4 + id); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2.1, 0, 6.283); c.fill(); c.globalAlpha = 1;
      for (let i = 0; i < 3; i++) {
        const t = (now * 0.7 + i / 3 + id * 0.13) % 1, px = Math.sin(i * 2.1 + id) * r * 0.9 + Math.sin(now * 3 + i) * r * 0.15, py = -r * 1.1 - t * r * 2.6, q = r * 0.5 * (1 - t * 0.35);
        c.globalAlpha = Math.sin(t * Math.PI) * 0.95; c.fillStyle = '#9dffb0';
        c.fillRect(px - q * 0.3, py - q, q * 0.6, q * 2); c.fillRect(px - q, py - q * 0.3, q * 2, q * 0.6);
      }
      c.globalAlpha = 1;
    }
    c.beginPath(); c.arc(0, 0, r, 0, 6.283); c.fillStyle = col; c.fill(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(0,0,0,.75)'; c.stroke();
    const d = '#1b1b1b'; c.strokeStyle = d; c.fillStyle = d; c.lineCap = 'round'; c.lineWidth = Math.max(1.2, r * 0.22);
    const u = r * 0.55;
    c.beginPath();
    if (job === JOB.fight || job === JOB.cast) { c.moveTo(-u, -u); c.lineTo(u, u); c.moveTo(u, -u); c.lineTo(-u, u); c.moveTo(-u * 0.9, u * 0.3); c.lineTo(-u * 0.3, u * 0.9); c.moveTo(u * 0.9, u * 0.3); c.lineTo(u * 0.3, u * 0.9); c.stroke(); }
    else if (job === JOB.gold) { c.moveTo(-u, u); c.lineTo(u * 0.4, -u * 0.4); c.stroke(); c.beginPath(); c.arc(u * 0.35, -u * 0.35, u * 0.9, 3.5, 6.2); c.stroke(); }
    else if (job === JOB.lumber) { c.moveTo(-u, u); c.lineTo(u * 0.5, -u * 0.5); c.stroke(); c.beginPath(); c.moveTo(u * 0.1, -u * 0.9); c.lineTo(u, -u * 0.2); c.lineTo(u * 0.5, u * 0.2); c.closePath(); c.fill(); }
    else if (job === JOB.build) { c.moveTo(-u, u); c.lineTo(u * 0.3, -u * 0.3); c.stroke(); c.fillRect(-u * 0.1, -u * 1.0, u * 1.1, u * 0.65); }
    else if (job === 'heal') { const w = u * 0.42; c.fillRect(-w, -u, w * 2, u * 2); c.fillRect(-u, -w, u * 2, w * 2); }
    else if (job === JOB.move || job === JOB.amove) { c.moveTo(-u, 0); c.lineTo(u * 0.7, 0); c.stroke(); c.beginPath(); c.moveTo(u, 0); c.lineTo(u * 0.1, -u * 0.7); c.lineTo(u * 0.1, u * 0.7); c.closePath(); c.fill(); }
    else { c.font = `800 ${Math.round(r * 1.15)}px "Alegreya Sans", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('z', -r * 0.2, r * 0.1); c.font = `800 ${Math.round(r * 0.8)}px "Alegreya Sans", sans-serif`; c.fillText('z', r * 0.42, -r * 0.3); c.textBaseline = 'alphabetic'; }
    c.restore();
  }
  // Alert locations: a pulsing ring when on screen, an arrow on the screen edge when not.
  drawMarks(c, now) {
    this.marks = this.marks.filter(m => now - m.t < m.dur);
    const top = 70, bottom = this.H - (this.W < 700 ? 190 : 230);
    for (const m of this.marks) {
      const a = 0.55 + 0.45 * Math.sin((now - m.t) * 8), p = this.project(m.x, this.heightAt(m.x, m.z) + 0.5, m.z);
      c.globalAlpha = Math.min(1, (m.dur - (now - m.t)) * 1.5);
      if (p.z < 1 && p.x > 20 && p.x < this.W - 20 && p.y > top && p.y < bottom) {
        c.strokeStyle = m.col; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y, 22 + 8 * a, 0, 6.283); c.stroke();
        continue;
      }
      let dx = p.x - this.W / 2, dy = p.y - (top + bottom) / 2; if (p.z >= 1) { dx = -dx; dy = -dy; }
      const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const hw = this.W / 2 - 34, hh = (bottom - top) / 2 - 24, t = Math.min(hw / Math.abs(dx || 1e-6), hh / Math.abs(dy || 1e-6));
      const x = this.W / 2 + dx * t, y = (top + bottom) / 2 + dy * t, ang = Math.atan2(dy, dx);
      c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = m.col; c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = 2;
      const sz = 16 + 5 * a; c.beginPath(); c.moveTo(sz, 0); c.lineTo(-sz * 0.7, -sz * 0.75); c.lineTo(-sz * 0.35, 0); c.lineTo(-sz * 0.7, sz * 0.75); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    c.globalAlpha = 1;
  }
  drawOverlay(dt) {
    const c = this.ctx; c.clearRect(0, 0, this.W, this.H);
    const zoomK = Math.max(0.65, Math.min(1.3, 30 / this.cam.d)), now = this.clock;
    for (const e of this.ents.values()) {
      if (e.st === 'd' || (this.fogOn && !e.vis)) continue;
      const k = KINDS[e.k]; if (k.neutral && !this.sel.has(e.id) && this.hover !== e.id) continue;
      const max = maxHpOf(k, e.ex), hpR = Math.max(0, Math.min(1, e.hp / max)), rl = this.rel(e.o);
      const badge = rl === 'me' && k.u && this.jobs !== 'off' && (this.jobs === 'all' || (e.bf & BUFF.heal) || e.job === JOB.idle || e.job === JOB.fight || e.st === 'a');
      // computer-controlled units (computer players and monsters) at full health show no bar
      const cpu = e.o === CREEP || (e.o < 4 && this.humans && !this.humans[e.o]);
      const show = this.sel.has(e.id) || this.hover === e.id || this.showAllBars || (hpR < 0.999 && !k.neutral) || (k.b && e.st === 'c') || (this.fof && rl === 'enemy' && k.u && !cpu);
      if (!show && !badge) continue;
      const M = MODELS[k.id], p = this.project(e.rx, this.heightAt(e.rx, e.rz) + M.h * (M.s || 1) * growOf(k, e.ex) + 0.25, e.rz);
      if (p.z > 1 || p.x < -50 || p.x > this.W + 50 || p.y < -20 || p.y > this.H + 20) continue;
      const w = (k.b ? 58 : k.hero ? 40 : 28) * zoomK, h = 4.5 * zoomK + 1;
      if (badge) this.drawBadge(c, p.x, p.y - (show ? 6 : 0) - 9 * zoomK, (k.worker ? 6 : 7.5) * zoomK, (e.bf & BUFF.heal) ? 'heal' : e.st === 'a' ? JOB.fight : e.job, now, e.id);
      if (!show) continue;
      c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, h + 2);
      if (k.neutral) { c.fillStyle = '#e8c14a'; c.fillRect(p.x - w / 2, p.y, w * Math.min(1, e.ex / 60), h); continue; }
      if (this.fof && (rl === 'enemy' || rl === 'creep')) {
        c.fillStyle = rl === 'enemy' ? '#ff3b2e' : '#ff9a3a'; c.fillRect(p.x - w / 2, p.y, w * hpR, h);
        c.strokeStyle = rl === 'enemy' ? 'rgba(255,70,50,.9)' : 'rgba(255,154,58,.7)'; c.lineWidth = 1; c.strokeRect(p.x - w / 2 - 1.5, p.y - 1.5, w + 3, h + 3);
      } else if (this.fof && rl === 'ally') { c.fillStyle = hpR > 0.3 ? '#2fd0b5' : '#ff9b2f'; c.fillRect(p.x - w / 2, p.y, w * hpR, h); }
      else if (this.fof && rl === 'me') { c.fillStyle = hpR > 0.6 ? '#46d160' : hpR > 0.3 ? '#e8d14a' : '#ff9b2f'; c.fillRect(p.x - w / 2, p.y, w * hpR, h); }
      else { c.fillStyle = hpR > 0.6 ? '#46d160' : hpR > 0.3 ? '#e8c14a' : '#e8483a'; c.fillRect(p.x - w / 2, p.y, w * hpR, h); }
      if (k.b && (e.st === 'c' || e.st === 't') && (e.o === this.mySlot || e.st === 'c')) {
        c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(p.x - w / 2 - 1, p.y + h + 2, w + 2, 4);
        c.fillStyle = '#6fb6ff'; c.fillRect(p.x - w / 2, p.y + h + 3, w * e.ex / 63, 2.5);
      }
      if (k.hero) { c.font = `600 ${Math.round(11 * zoomK)}px "Alegreya Sans", sans-serif`; c.fillStyle = '#f2e3b3'; c.textAlign = 'center'; c.fillText('Lv ' + e.ex, p.x + (badge ? 14 * zoomK : 0), p.y - 4); }
      else if (canRank(k) && e.ex > 1) {
        // veteran rank: one gold chevron per rank above 1
        const n = e.ex - 1, w = 6 * zoomK, x0 = p.x - (n - 1) * w * 0.55; c.strokeStyle = '#ffd34d'; c.lineWidth = 2 * zoomK; c.lineCap = 'round';
        for (let i = 0; i < n; i++) { const xx = x0 + i * w * 1.1, yy = p.y - 6 * zoomK; c.beginPath(); c.moveTo(xx - w / 2, yy - w * 0.35); c.lineTo(xx, yy + w * 0.15); c.lineTo(xx + w / 2, yy - w * 0.35); c.stroke(); }
      }
    }
    this.drawMarks(c, now);
    this.floaters = this.floaters.filter(f => (f.t += dt) < 1.1);
    c.textAlign = 'center'; c.font = '700 15px "Alegreya Sans", sans-serif';
    for (const f of this.floaters) {
      const p = this.project(f.x, f.y + f.t * 0.9, f.z); if (p.z > 1) continue;
      c.globalAlpha = Math.min(1, (1.1 - f.t) * 2.5); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(f.text, p.x, p.y); c.fillStyle = f.col; c.fillText(f.text, p.x, p.y);
    }
    c.globalAlpha = 1;
    if (this.box) { const b = this.box; c.strokeStyle = '#7dff8a'; c.lineWidth = 1.5; c.fillStyle = 'rgba(125,255,138,.08)'; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); c.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); }
    if (this.labels) for (const L of this.labels) { const p = this.project(L.x, this.heightAt(L.x, L.z) + 4.2, L.z); c.font = '700 20px Cinzel, serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.8)'; c.strokeText(L.t, p.x, p.y); c.fillStyle = L.c; c.fillText(L.t, p.x, p.y); }
  }

  // ---------- minimap ----------
  drawMinimap(cv) {
    const m = this.map; if (!m) return;
    const ctx = cv.getContext('2d'), S = cv.width;
    if (!this.miniBase) {
      const b = this.miniBase = document.createElement('canvas'); b.width = m.w; b.height = m.h; const bc = b.getContext('2d'), img = bc.createImageData(m.w, m.h);
      const tc = TILES.map(t => [parseInt(t.col.slice(1, 3), 16), parseInt(t.col.slice(3, 5), 16), parseInt(t.col.slice(5, 7), 16)]);
      for (let i = 0; i < m.tiles.length; i++) {
        let c = tc[m.tiles[i]]; if (m.trees.has(i) && !this.removed.has(i)) c = [34, 70, 30];
        img.data.set([c[0], c[1], c[2], 255], i * 4);
      }
      bc.putImageData(img, 0, 0);
    }
    ctx.imageSmoothingEnabled = false; ctx.drawImage(this.miniBase, 0, 0, S, S);
    if (this.fogOn && this.vis) {
      const fc = this.miniFog ||= document.createElement('canvas'); if (fc.width !== m.w) { fc.width = m.w; fc.height = m.h; }
      const fx = fc.getContext('2d'), img = fx.createImageData(m.w, m.h);
      for (let i = 0; i < m.w * m.h; i++) img.data[i * 4 + 3] = this.vis[i] ? 0 : this.explored[i] ? 120 : 235;
      fx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(fc, 0, 0, S, S); ctx.imageSmoothingEnabled = false;
    }
    const k = S / m.w;
    for (const e of this.ents.values()) {
      if (e.st === 'd' || !this.shown(e)) continue; const K = KINDS[e.k];
      ctx.fillStyle = this.ownerHex(e.o);
      if (K.b) { const s = K.size * k; ctx.fillRect(e.rx * k - s / 2, e.rz * k - s / 2, s, s); }
      else { const s = Math.max(2, k * 0.9); ctx.fillRect(e.rx * k - s / 2, e.rz * k - s / 2, s, s); }
    }
    this.pings = this.pings.filter(p => this.clock - p.t < 3);
    for (const p of this.pings) { const a = (this.clock - p.t) / 3, r = 4 + a * 14; ctx.globalAlpha = 1 - a; ctx.strokeStyle = p.col || '#ff4632'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x * k, p.z * k, r, 0, 6.283); ctx.stroke(); } ctx.globalAlpha = 1;
    const pts = [[0, 0], [this.W, 0], [this.W, this.H], [0, this.H]].map(([x, y]) => this.pickGround(x, y) || this.pickGround(x, this.H * 0.12));
    if (pts.every(Boolean)) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x * k, p.z * k) : ctx.moveTo(p.x * k, p.z * k)); ctx.closePath(); ctx.stroke(); }
  }
}
