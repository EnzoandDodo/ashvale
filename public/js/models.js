// Ashvale models: chunky, hand-painted-looking low-poly figures in a classic fantasy-RTS spirit
// (big shoulders and hands, oversized weapons, short legs, bold team colours). All designs are original.
//
// A part is { g: geometry, s: size, p: position, c: colour | 'team', a: animation, j: joint, v: 'G'|'L', glow, r: rotation }.
// Parts that share an animation, joint and material are merged into one instanced mesh, so a model can
// have many small pieces without costing extra draw calls.
//   animations: legL legR armL swing head jaw tail cape flag spin mill bob wingL wingR sway hammer pump
//   pivot: model.piv[anim] or [anim + joint], else worked out from the first part of that group.
export const T = 'team';
// a darker shade of the team colour (roof shingle bands, trim)
export const T2 = 'team2';
const PI = Math.PI;
const P = (g, s, p, c, o = {}) => ({ g, s, p, c, a: o.a || null, j: o.j || '', v: o.v || null, glow: !!o.glow, r: o.r || null, t: o.t || null });
// Tilt a held weapon about the hand (rotation about x): positive points the tip down, negative raises it.
const held = (ang, hy, hz, parts) => parts.map(q => {
  const dy = q.p[1] - hy, dz = q.p[2] - hz, c = Math.cos(ang), s = Math.sin(ang);
  return { ...q, p: [q.p[0], hy + dy * c - dz * s, hz + dy * s + dz * c], r: [(q.r ? q.r[0] : 0) + ang, q.r ? q.r[1] : 0, q.r ? q.r[2] : 0] };
});
const SWAP = { legL: 'legR', legR: 'legL', wingL: 'wingR', wingR: 'wingL' };
// The same part on both sides of the body (x mirrored).
const both = q => [q, { ...q, p: [-q.p[0], q.p[1], q.p[2]], r: q.r ? [q.r[0], -q.r[1], -q.r[2]] : null, a: SWAP[q.a] || q.a }];

// palette
const STEEL = '#a7afba', DSTEEL = '#5f6772', BLADE = '#e4e9f0', GOLD = '#dcae3c', SKIN = '#e8b48b', NOSE = '#d89a72',
  LEATH = '#6b4a2e', DLEATH = '#4a3220', BOOT = '#3b2a1c', CLOTH = '#ece5d4', WOOD = '#7a5531', DWOOD = '#4e3420',
  STONE = '#a99f8f', DSTONE = '#7e7668', PLASTER = '#ebe1c8', TIMBER = '#5a3c22', SLATE = '#3d434c',
  OSKIN = '#6f9b3f', OSKIN2 = '#5b8433', BONE = '#efe3c2', IRON = '#55575e', HIDE = '#a7875f', DHIDE = '#77603f',
  OWOOD = '#664427', BRICK = '#9c4a32', SLATE2 = '#5b6b80', TERRA = '#b4573a', BARK = '#6e4c33', THATCH = '#8a6a44', HAIR = '#1c1612', FIRE = '#ff7a2a', LAMP = '#ffcf7a', GREEN = '#7dff5a';
export const METAL = new Set([STEEL, DSTEEL, BLADE, GOLD, IRON, '#c0c4c8', '#b9bec6', '#9aa0a8']);

// ---------------- units ----------------
// Heroic, hand-painted proportions: big heads, broad shoulders, oversized fists and weapons, short sturdy legs.
// Capes and cloaks hang on their own 'cape' joint so they flare back when running and ripple when standing.
const FUR = '#8a6a4a', DFUR = '#5e4630', WAR = '#b02a20', MOSS = '#5d7a3a', DMOSS = '#4e6b30', BLUE = '#cfd9ea';
// legs: thigh + knee + boot on both sides (the first part sets the hip pivot)
const legs = (x, y, h, w, c, boot, cuff) => [
  ...both(P('box', [w, h, w + .01], [-x, y, 0], c, { a: 'legL' })),
  ...both(P('box', [w + .04, .13, w + .1], [-x, .065, .04], boot, { a: 'legL' })),
  ...(cuff ? both(P('box', [w + .05, .05, w + .06], [-x, .15, .02], cuff, { a: 'legL' })) : []),
];
// an arm: upper arm (sets the shoulder pivot), cuff and a big fist
const arm = (a, x, y, c, cuff, fist, w = .12, z = 0) => [
  P('box', [w, .3, w + .01], [x, y, 0], c, { a }), P('box', [w + .04, .08, w + .05], [x, y - .17, 0], cuff, { a }),
  P('box', [w + .04, .12, w + .05], [x, y - .25, z], fist, { a }),
];
// a cape on the cape joint: cloth, a trim hem and two clasps at the shoulders
const cape = (w, h, top, z, c = T, hem = GOLD, clasp = GOLD) => [
  P('box', [w, h, .04], [0, top - h / 2, z], c, { a: 'cape', r: [.07, 0, 0] }),
  P('box', [w * 1.04, .06, .05], [0, top - h + .03, z - h * .07], hem, { a: 'cape', r: [.07, 0, 0] }),
  ...both(P('sph', [.08, .08, .06], [-w * .38, top - .02, z + .05], clasp)),
];
// a face: eyes and a nose on the front of a head box (w wide, at height y, front face at z)
const face = (y, z, w, nose = NOSE, eye = '#1d1410') => [
  P('box', [w * .62, .035, .02], [0, y + .03, z + .01], eye, { a: 'head' }), P('box', [w * .26, .09, .08], [0, y - .02, z + .03], nose, { a: 'head' }),
];
// orc face: under-bite jaw, tusks and a heavy brow
const oface = (y, z, w, skin = OSKIN, dark = OSKIN2, eye = '#f0c040', glow = false) => [
  P('box', [w * .96, .1, w * .8], [0, y - .1, z - w * .3], dark, { a: 'head' }),
  ...both(P('cone', [.05, .12, .05], [-w * .3, y - .04, z + .01], BONE, { a: 'head', r: [.15, 0, 0] })),
  P('box', [w * 1.08, .07, .09], [0, y + .07, z - .02], dark, { a: 'head' }),
  P('box', [w * .62, .035, .02], [0, y + .03, z + .015], eye, { a: 'head', glow }),
  P('box', [w * .22, .08, .06], [0, y - .01, z + .02], skin, { a: 'head' }),
];

const worker = { h: 1.2, parts: [
  ...legs(.09, .27, .22, .13, '#6b5a3f', BOOT, LEATH),
  P('box', [.4, .34, .3], [0, .56, 0], '#b08a55'), P('box', [.44, .12, .34], [0, .38, 0], '#9a7646'), P('box', [.43, .06, .33], [0, .45, 0], LEATH),
  P('box', [.08, .07, .03], [0, .45, .175], GOLD), P('box', [.1, .12, .07], [.15, .37, .18], DLEATH), P('box', [.28, .2, .03], [0, .58, .16], CLOTH),
  P('box', [.44, .1, .34], [0, .74, -.01], T), ...both(P('sph', [.2, .15, .2], [-.23, .71, 0], '#8b6a3a')),
  P('box', [.3, .28, .29], [0, .91, .03], SKIN, { a: 'head' }), ...face(.92, .175, .3),
  P('box', [.24, .07, .05], [0, .84, .17], '#7a4a26', { a: 'head' }), P('box', [.2, .08, .04], [0, .8, .16], '#7a4a26', { a: 'head' }),
  P('cap', [.38, .16, .38], [0, 1.04, .01], '#8b6a3a', { a: 'head' }), P('box', [.36, .05, .05], [0, 1.0, .17], '#6e5230', { a: 'head' }),
  ...arm('armL', -.27, .6, '#b08a55', LEATH, SKIN), ...arm('swing', .27, .6, '#b08a55', LEATH, SKIN, .12, .02),
  ...held(.9, .35, .02, [P('box', [.05, .05, .58], [.27, .35, .2], WOOD, { a: 'swing' }), P('box', [.09, .11, .1], [.27, .36, .47], DSTEEL, { a: 'swing' }),
    P('box', [.07, .34, .08], [.27, .37, .47], '#9aa0a8', { a: 'swing' })]),
  P('sph', [.32, .3, .26], [0, .62, -.24], '#c9a24a', { v: 'G' }), P('ico', [.14, .12, .14], [0, .8, -.24], '#ffd34d', { v: 'G', glow: 1 }),
  P('cyl', [.12, .46, .12], [-.06, .6, -.22], WOOD, { v: 'L', r: [0, 0, PI / 2] }), P('cyl', [.12, .46, .12], [.04, .72, -.22], '#8a6238', { v: 'L', r: [0, .3, PI / 2] }),
] };

const footman = { h: 1.4, parts: [
  ...legs(.11, .26, .26, .16, DSTEEL, '#3a3f47'), ...both(P('sph', [.13, .1, .09], [-.11, .32, .09], STEEL, { a: 'legL' })),
  P('box', [.5, .42, .34], [0, .65, 0], STEEL), P('box', [.4, .3, .06], [0, .71, .17], '#c4cad3'), P('box', [.3, .42, .03], [0, .44, .185], T),
  P('box', [.52, .07, .36], [0, .45, 0], LEATH), P('box', [.09, .08, .03], [0, .45, .19], GOLD), P('box', [.48, .12, .34], [0, .36, 0], DSTEEL),
  P('cyl', [.32, .08, .32], [0, .88, 0], DSTEEL),
  ...both(P('sph', [.38, .27, .4], [-.36, .87, 0], STEEL)), ...both(P('cyl', [.39, .05, .41], [-.36, .79, 0], GOLD)), ...both(P('sph', [.24, .16, .26], [-.36, .95, 0], '#c4cad3')),
  ...cape(.46, .62, .88, -.2),
  P('box', [.32, .32, .32], [0, 1.06, 0], STEEL, { a: 'head' }), P('box', [.22, .045, .02], [0, 1.06, .165], '#1d1f24', { a: 'head' }),
  P('box', [.045, .15, .03], [0, 1.0, .17], STEEL, { a: 'head' }), ...both(P('box', [.04, .17, .16], [-.165, .99, .06], STEEL, { a: 'head' })),
  P('cyl', [.36, .04, .36], [0, .92, 0], GOLD, { a: 'head' }), P('box', [.08, .04, .32], [0, 1.23, -.02], GOLD, { a: 'head' }), P('box', [.06, .2, .36], [0, 1.31, -.03], T, { a: 'head' }),
  ...arm('armL', -.36, .63, STEEL, DSTEEL, DSTEEL, .13),
  P('box', [.08, .62, .46], [-.47, .55, .08], T, { a: 'armL' }), P('box', [.09, .64, .05], [-.47, .55, .32], GOLD, { a: 'armL' }), P('box', [.09, .05, .48], [-.47, .87, .08], GOLD, { a: 'armL' }),
  P('box', [.02, .32, .07], [-.515, .58, .08], CLOTH, { a: 'armL' }), P('box', [.02, .07, .26], [-.515, .63, .08], CLOTH, { a: 'armL' }), P('sph', [.06, .13, .13], [-.52, .58, .08], GOLD, { a: 'armL' }),
  ...arm('swing', .36, .63, STEEL, DSTEEL, DSTEEL, .13),
  ...held(.3, .38, 0, [P('sph', [.08, .08, .08], [.36, .38, -.04], GOLD, { a: 'swing' }), P('box', [.05, .05, .18], [.36, .38, .1], LEATH, { a: 'swing' }),
    P('box', [.3, .06, .07], [.36, .38, .2], GOLD, { a: 'swing' }), P('box', [.065, .11, .8], [.36, .38, .62], BLADE, { a: 'swing' })]),
] };

const archer = { h: 1.35, parts: [
  ...legs(.09, .25, .26, .12, '#4b3b2a', BOOT, LEATH),
  P('box', [.36, .36, .26], [0, .6, 0], '#3f5a35'), P('box', [.4, .14, .3], [0, .41, 0], '#344b2c'), P('box', [.38, .06, .28], [0, .47, 0], LEATH),
  P('box', [.38, .06, .28], [0, .62, 0], DLEATH, { r: [0, 0, .7] }), P('box', [.06, .06, .03], [0, .47, .15], GOLD),
  ...cape(.4, .56, .8, -.17, T, '#2f4628', DLEATH),
  P('box', [.13, .42, .13], [.13, .74, -.23], LEATH, { r: [0, 0, -.35] }), P('box', [.11, .1, .11], [.2, .96, -.23], CLOTH, { r: [0, 0, -.35] }),
  P('box', [.06, .08, .06], [.17, 1.0, -.2], WAR, { r: [0, 0, -.35] }),
  P('box', [.44, .12, .3], [0, .79, -.01], T), ...both(P('sph', [.2, .15, .22], [-.21, .76, 0], '#2f4628')),
  P('box', [.26, .26, .25], [0, .94, .03], SKIN, { a: 'head' }), ...face(.95, .155, .26),
  P('sph', [.36, .33, .36], [0, 1.0, -.01], '#3f5a35', { a: 'head' }), P('cone', [.22, .3, .2], [0, 1.16, -.14], '#3f5a35', { a: 'head', r: [-.65, 0, 0] }),
  P('box', [.3, .05, .05], [0, 1.08, .15], '#2f4628', { a: 'head' }),
  ...arm('armL', -.23, .6, '#3f5a35', LEATH, SKIN, .1, .02),
  P('box', [.05, .08, .18], [-.23, .35, .06], DWOOD, { a: 'armL' }),
  P('box', [.045, .06, .5], [-.23, .43, .34], WOOD, { a: 'armL', r: [-.42, 0, 0] }), P('box', [.045, .06, .5], [-.23, .43, -.23], WOOD, { a: 'armL', r: [.42, 0, 0] }),
  P('box', [.05, .05, .06], [-.23, .53, .56], BONE, { a: 'armL' }), P('box', [.05, .05, .06], [-.23, .53, -.45], BONE, { a: 'armL' }),
  P('box', [.012, .012, 1.0], [-.23, .52, .05], CLOTH, { a: 'armL' }),
  ...arm('swing', .23, .6, '#3f5a35', LEATH, SKIN, .1),
  P('box', [.022, .022, .56], [.23, .35, .24], '#c9b38a', { a: 'swing' }), P('box', [.06, .05, .08], [.23, .35, -.02], WAR, { a: 'swing' }), P('cone', [.05, .1, .05], [.23, .35, .55], DSTEEL, { a: 'swing', r: [PI / 2, 0, 0] }),
] };

// Priest: white and sky-blue robes, hood, a holy book and a staff crowned with a light.
const priest = { h: 1.4, parts: [
  P('cone', [.54, .7, .54], [0, .35, 0], '#e8e2d2'), P('cyl', [.56, .06, .56], [0, .04, 0], T), P('cyl', [.565, .025, .565], [0, .085, 0], GOLD),
  P('box', [.34, .32, .26], [0, .72, 0], '#e8e2d2'), ...both(P('box', [.07, .62, .03], [-.08, .5, .2], T)), P('box', [.36, .05, .28], [0, .58, 0], GOLD),
  P('sph', [.5, .2, .4], [0, .86, 0], BLUE), P('sph', [.08, .08, .05], [0, .86, .2], GOLD),
  ...cape(.38, .66, .88, -.16, BLUE, GOLD, GOLD),
  P('box', [.23, .23, .22], [0, .99, .03], SKIN, { a: 'head' }), ...face(1.0, .14, .23),
  P('sph', [.32, .31, .32], [0, 1.05, -.01], '#d9d2bf', { a: 'head' }), P('cone', [.2, .24, .18], [0, 1.2, -.1], '#d9d2bf', { a: 'head', r: [-.5, 0, 0] }),
  P('box', [.26, .04, .04], [0, 1.12, .14], GOLD, { a: 'head' }),
  ...arm('armL', -.23, .73, '#e8e2d2', '#d9d2bf', SKIN, .12),
  P('box', [.06, .18, .15], [-.27, .47, .09], '#6a2a2a', { a: 'armL' }), P('box', [.065, .19, .02], [-.27, .47, .17], GOLD, { a: 'armL' }),
  ...arm('swing', .23, .73, '#e8e2d2', '#d9d2bf', SKIN, .12, .03),
  P('box', [.05, 1.18, .05], [.23, .64, .1], '#6b4a2a', { a: 'swing' }), P('cyl', [.18, .05, .18], [.23, 1.22, .1], GOLD, { a: 'swing' }),
  ...[-.07, .07].map(x => P('cone', [.04, .16, .04], [.23 + x, 1.32, .1], GOLD, { a: 'swing', r: [0, 0, -x * 4] })),
  P('ico', [.17, .17, .17], [.23, 1.34, .1], '#fff6c8', { a: 'swing', glow: 1 }),
] };

// Grove Mender: clan shaman in a moss cloak with a bone mask, antlers, and a gnarled staff topped with a green glow.
const mender = { h: 1.4, parts: [
  P('cone', [.52, .64, .52], [0, .32, 0], MOSS), P('cyl', [.54, .05, .54], [0, .04, 0], T), P('box', [.36, .3, .28], [0, .7, 0], OSKIN),
  P('box', [.4, .2, .32], [0, .8, -.02], DMOSS), P('box', [.38, .05, .3], [0, .57, 0], LEATH),
  ...[-.1, 0, .1].map(x => P('cone', [.04, .1, .04], [x, .9, .16], BONE, { r: [.6, 0, 0] })),
  ...cape(.42, .66, .9, -.17, DMOSS, T, BONE),
  P('box', [.26, .25, .25], [0, .97, .03], OSKIN, { a: 'head' }), P('box', [.24, .17, .05], [0, .99, .16], BONE, { a: 'head' }),
  P('box', [.15, .03, .02], [0, 1.01, .19], '#9cff7a', { a: 'head', glow: 1 }),
  ...both(P('cone', [.04, .09, .04], [-.07, .88, .18], BONE, { a: 'head' })), P('cone', [.24, .2, .24], [0, 1.15, -.01], DMOSS, { a: 'head' }),
  ...both(P('box', [.03, .28, .03], [-.13, 1.24, -.02], BONE, { a: 'head', r: [0, 0, .5] })), ...both(P('box', [.03, .14, .03], [-.21, 1.3, -.02], BONE, { a: 'head', r: [0, 0, -.4] })),
  ...arm('armL', -.23, .66, OSKIN, LEATH, OSKIN2, .11),
  ...arm('swing', .23, .66, OSKIN, LEATH, OSKIN2, .11, .03),
  P('box', [.06, 1.14, .06], [.23, .6, .1], WOOD, { a: 'swing', r: [0, 0, .05] }), P('cone', [.12, .16, .12], [.23, 1.18, .1], WOOD, { a: 'swing', r: [PI, 0, 0] }),
  P('sph', [.09, .08, .09], [.27, 1.0, .1], BONE, { a: 'swing' }), P('box', [.03, .16, .03], [.29, .9, .1], T, { a: 'swing' }),
  P('ico', [.15, .15, .15], [.23, 1.28, .1], '#9cff7a', { a: 'swing', glow: 1 }),
] };

// Warden: the Crown's knight-commander: towering plate, layered spiked pauldrons, a long cape and a great warhammer.
const warden = { h: 2.0, s: 1.25, parts: [
  ...legs(.14, .28, .3, .19, STEEL, DSTEEL), ...both(P('sph', [.15, .11, .1], [-.14, .34, .1], GOLD, { a: 'legL' })),
  P('box', [.58, .5, .4], [0, .75, 0], STEEL), P('box', [.48, .38, .07], [0, .8, .2], '#c9ced6'), P('box', [.5, .06, .07], [0, .63, .22], GOLD),
  P('box', [.58, .08, .42], [0, .5, 0], LEATH), P('box', [.12, .1, .04], [0, .5, .22], GOLD), P('box', [.42, .26, .05], [0, .36, .2], T), P('box', [.06, .26, .055], [0, .36, .205], GOLD),
  P('box', [.52, .1, .38], [0, .43, 0], DSTEEL), P('cyl', [.36, .1, .36], [0, 1.03, 0], DSTEEL),
  ...both(P('sph', [.42, .3, .44], [-.42, 1.02, 0], GOLD)), ...both(P('sph', [.3, .2, .32], [-.42, 1.1, 0], STEEL)), ...both(P('cyl', [.44, .05, .46], [-.42, .92, 0], T)),
  ...both(P('cone', [.09, .24, .09], [-.47, 1.24, 0], STEEL, { r: [0, 0, .35] })),
  ...cape(.6, 1.0, 1.02, -.24),
  P('box', [.13, .11, .05], [0, .82, .24], '#7fe0ff', { glow: 1 }),
  P('box', [.3, .3, .3], [0, 1.24, .02], SKIN, { a: 'head' }), ...face(1.27, .17, .3),
  P('box', [.26, .14, .08], [0, 1.12, .15], '#e2dccd', { a: 'head' }), P('box', [.3, .05, .06], [0, 1.18, .17], '#e2dccd', { a: 'head' }),
  P('box', [.36, .2, .36], [0, 1.36, 0], STEEL, { a: 'head' }), P('cyl', [.38, .04, .38], [0, 1.27, 0], GOLD, { a: 'head' }), P('box', [.06, .22, .38], [0, 1.5, 0], GOLD, { a: 'head' }),
  ...both(P('box', [.04, .2, .16], [-.19, 1.42, -.04], '#e8e8f0', { a: 'head', r: [0, 0, .55] })),
  ...arm('armL', -.45, .78, STEEL, GOLD, DSTEEL, .16),
  ...arm('swing', .45, .78, STEEL, GOLD, DSTEEL, .16),
  ...held(.6, .53, 0, [P('sph', [.11, .11, .11], [.45, .53, -.14], GOLD, { a: 'swing' }), P('box', [.075, .075, 1.0], [.45, .53, .38], '#5a3e22', { a: 'swing' }),
    P('box', [.44, .09, .32], [.45, .53, .88], GOLD, { a: 'swing' }), P('box', [.04, .24, .24], [.21, .53, .88], GOLD, { a: 'swing' }), P('box', [.04, .24, .24], [.69, .53, .88], GOLD, { a: 'swing' }),
    P('box', [.42, .3, .3], [.45, .53, .88], '#b9bec6', { a: 'swing' })]),
] };

// Sage: archmage in layered robes and a tall star hat, a long beard, mantle and a crystal-crowned staff.
const sage = { h: 1.95, s: 1.2, parts: [
  P('cone', [.72, .98, .72], [0, .49, 0], CLOTH), P('cyl', [.74, .07, .74], [0, .06, 0], T), P('cyl', [.745, .025, .745], [0, .11, 0], GOLD),
  P('box', [.44, .42, .34], [0, 1.0, 0], '#d8cfb8'), P('box', [.46, .06, .36], [0, .84, 0], GOLD), P('box', [.12, .7, .03], [0, .55, .25], T),
  P('sph', [.62, .26, .46], [0, 1.17, 0], T), P('cyl', [.3, .06, .3], [0, 1.28, 0], GOLD),
  ...cape(.5, 1.1, 1.22, -.22, T, GOLD, GOLD),
  P('box', [.27, .28, .27], [0, 1.4, .02], SKIN, { a: 'head' }), ...face(1.42, .155, .27),
  P('cone', [.22, .36, .1], [0, 1.18, .14], '#ebe7df', { a: 'head', r: [PI, 0, 0] }), P('box', [.24, .06, .06], [0, 1.33, .16], '#ebe7df', { a: 'head' }),
  ...both(P('box', [.04, .08, .03], [-.08, 1.49, .15], '#ebe7df', { a: 'head', r: [0, 0, .3] })),
  P('cyl', [.58, .04, .58], [0, 1.54, 0], T, { a: 'head' }), P('cyl', [.38, .05, .38], [0, 1.58, 0], GOLD, { a: 'head' }),
  P('cone', [.36, .62, .36], [0, 1.88, -.07], T, { a: 'head', r: [-.28, 0, 0] }), P('ico', [.07, .07, .07], [0, 1.75, .1], '#ffe27a', { a: 'head', glow: 1 }),
  ...arm('armL', -.31, .99, CLOTH, '#d8cfb8', SKIN, .16),
  ...arm('swing', .31, .99, CLOTH, '#d8cfb8', SKIN, .16, .04),
  P('box', [.055, 1.6, .055], [.31, .86, .12], '#5a3e22', { a: 'swing' }), P('cone', [.16, .18, .16], [.31, 1.68, .12], GOLD, { a: 'swing', r: [PI, 0, 0] }),
  ...[0, 1, 2].map(i => P('cone', [.04, .2, .04], [.31 + Math.sin(i * 2.1) * .08, 1.82, .12 + Math.cos(i * 2.1) * .08], GOLD, { a: 'swing' })),
  P('ico', [.24, .24, .24], [.31, 1.86, .12], '#ffe27a', { a: 'swing', glow: 1 }),
] };

const gatherer = { h: 1.15, parts: [
  ...legs(.1, .21, .2, .13, OSKIN2, BOOT),
  P('box', [.4, .34, .3], [0, .5, .03], OSKIN, { r: [.18, 0, 0] }), P('box', [.38, .18, .32], [0, .33, 0], T), P('box', [.42, .05, .34], [0, .53, .03], LEATH, { r: [0, 0, .6] }),
  P('box', [.4, .05, .33], [0, .42, 0], LEATH), P('box', [.2, .2, .04], [0, .29, .17], DHIDE),
  ...both(P('sph', [.18, .13, .18], [-.22, .67, .04], OSKIN2)),
  P('box', [.29, .26, .28], [0, .79, .1], OSKIN, { a: 'head' }), ...oface(.8, .24, .29),
  ...both(P('cone', [.07, .2, .06], [-.19, .84, .07], OSKIN, { a: 'head', r: [0, 0, 1.3] })),
  P('box', [.08, .1, .12], [0, .95, .06], HAIR, { a: 'head' }),
  ...arm('armL', -.25, .58, OSKIN, LEATH, OSKIN2, .11),
  ...arm('swing', .25, .58, OSKIN, LEATH, OSKIN2, .11, .02),
  ...held(.9, .33, .02, [P('box', [.05, .05, .52], [.25, .33, .2], WOOD, { a: 'swing' }), P('box', [.08, .1, .1], [.25, .34, .44], IRON, { a: 'swing' }),
    P('box', [.07, .3, .08], [.25, .35, .44], '#a0a4aa', { a: 'swing' })]),
  P('sph', [.32, .3, .26], [0, .6, -.22], '#c9a24a', { v: 'G' }), P('ico', [.14, .12, .14], [0, .78, -.22], '#ffd34d', { v: 'G', glow: 1 }),
  P('cyl', [.12, .46, .12], [-.06, .58, -.22], WOOD, { v: 'L', r: [0, 0, PI / 2] }), P('cyl', [.12, .46, .12], [.04, .7, -.22], '#8a6238', { v: 'L', r: [0, .3, PI / 2] }),
] };

// Brute: hulking clan warrior: one great spiked iron pauldron, a fur pad, war-paint and a cleaving axe.
const brute = { h: 1.55, s: 1.1, parts: [
  ...legs(.13, .26, .26, .18, '#4b3422', BOOT, HIDE),
  P('box', [.6, .48, .38], [0, .69, 0], OSKIN), P('box', [.48, .22, .32], [0, .52, .05], OSKIN2), P('box', [.58, .08, .4], [0, .45, 0], LEATH),
  P('sph', [.13, .13, .07], [0, .45, .21], BONE), P('box', [.3, .28, .05], [0, .3, .2], T), P('box', [.3, .28, .05], [0, .3, -.2], T),
  P('box', [.64, .07, .42], [0, .72, 0], DLEATH, { r: [0, 0, .65] }), ...both(P('box', [.05, .2, .02], [-.12, .72, .2], WAR)),
  P('sph', [.4, .28, .4], [-.4, .95, 0], IRON), ...[-.08, .08].map(z => P('cone', [.08, .26, .08], [-.45, 1.13, z], BONE, { r: [0, 0, .35] })), P('cyl', [.41, .05, .41], [-.4, .85, 0], T),
  P('sph', [.32, .2, .32], [.38, .92, 0], FUR), P('sph', [.26, .14, .26], [.38, .98, 0], DFUR),
  P('box', [.32, .3, .31], [0, 1.08, .06], OSKIN, { a: 'head' }), ...oface(1.09, .215, .32),
  P('box', [.35, .1, .34], [0, 1.24, .04], IRON, { a: 'head' }), P('box', [.06, .14, .22], [0, 1.32, .02], T, { a: 'head' }),
  ...arm('armL', -.41, .69, OSKIN, IRON, OSKIN2, .16),
  ...arm('swing', .41, .69, OSKIN, IRON, OSKIN2, .16),
  ...held(.45, .44, 0, [P('box', [.075, .075, .7], [.41, .44, .28], '#5a3e22', { a: 'swing' }), P('box', [.08, .5, .4], [.41, .5, .62], '#9aa0a8', { a: 'swing' }),
    P('box', [.085, .52, .05], [.41, .5, .83], '#c8ccd2', { a: 'swing' }), P('cone', [.06, .18, .06], [.41, .8, .58], BONE, { a: 'swing' })]),
] };

const spearman = { h: 1.35, parts: [
  ...legs(.09, .24, .24, .12, OSKIN2, BOOT, HIDE),
  P('box', [.36, .38, .28], [0, .6, 0], OSKIN), P('box', [.38, .22, .3], [0, .64, 0], '#8a6a44'), P('box', [.4, .06, .32], [0, .6, 0], T, { r: [0, 0, .6] }),
  P('box', [.26, .24, .05], [0, .34, .16], T), P('box', [.38, .06, .3], [0, .45, 0], LEATH), ...both(P('box', [.04, .16, .02], [-.08, .66, .16], WAR)),
  ...[-.08, 0, .08].map(x => P('box', [.03, .7, .03], [x, .78, -.2], WOOD, { r: [0, 0, .25] })), ...[-.08, 0, .08].map(x => P('cone', [.05, .12, .05], [x + .1, 1.14, -.2], IRON, { r: [0, 0, .25] })),
  P('box', [.14, .4, .12], [0, .7, -.18], LEATH, { r: [0, 0, .25] }),
  ...both(P('sph', [.2, .14, .2], [-.22, .76, 0], HIDE)),
  P('box', [.27, .27, .26], [0, .94, .05], OSKIN, { a: 'head' }), ...oface(.95, .18, .27),
  P('box', [.05, .2, .3], [0, 1.14, 0], T, { a: 'head' }), P('box', [.06, .06, .3], [0, 1.06, 0], HAIR, { a: 'head' }),
  ...both(P('cone', [.06, .16, .05], [-.17, .97, .04], OSKIN, { a: 'head', r: [0, 0, 1.3] })),
  ...arm('armL', -.23, .6, OSKIN, LEATH, OSKIN2, .1),
  ...arm('swing', .23, .6, OSKIN, LEATH, OSKIN2, .1),
  ...held(-1.15, .35, 0, [P('box', [.045, .045, 1.1], [.23, .35, .22], WOOD, { a: 'swing' }), P('box', [.02, .12, .08], [.23, .4, .62], T, { a: 'swing' }),
    P('cone', [.09, .24, .09], [.23, .35, .86], IRON, { a: 'swing', r: [PI / 2, 0, 0] })]),
] };

// Reaver: clan blade-champion: twin cleavers, a fur mantle and war-trophies, a red war-mask and a long braided crest.
const reaver = { h: 2.0, s: 1.25, parts: [
  ...legs(.14, .28, .28, .2, '#4b3422', BOOT, HIDE),
  P('box', [.64, .52, .42], [0, .77, 0], OSKIN), P('box', [.52, .24, .38], [0, .58, .03], OSKIN2), P('box', [.62, .1, .44], [0, .49, 0], LEATH),
  P('sph', [.15, .15, .08], [0, .49, .23], BONE), P('box', [.32, .32, .05], [0, .33, .22], T), P('box', [.32, .32, .05], [0, .33, -.22], T),
  P('box', [.68, .07, .46], [0, .8, 0], DLEATH, { r: [0, 0, .6] }), ...[-.18, -.06, .06].map((x, i) => P('box', [.05, .22, .02], [x, .8 - i * .02, .215], WAR, { r: [0, 0, .2] })),
  P('sph', [.78, .3, .56], [0, 1.03, -.04], FUR), P('sph', [.6, .2, .44], [0, 1.1, -.06], DFUR),
  P('sph', [.36, .26, .38], [-.45, 1.02, 0], IRON), ...[-.07, .07].map(z => P('cone', [.08, .3, .08], [-.5, 1.2, z], BONE, { r: [0, 0, .35] })), P('cyl', [.37, .05, .39], [-.45, .92, 0], T),
  ...cape(.58, .92, 1.02, -.26, DFUR, T, BONE),
  P('box', [.34, .32, .33], [0, 1.22, .06], OSKIN, { a: 'head' }), ...oface(1.23, .225, .34, OSKIN, OSKIN2, '#ff3a2a', true),
  P('box', [.36, .1, .04], [0, 1.27, .23], WAR, { a: 'head' }),
  P('box', [.36, .05, .36], [0, 1.36, .06], T, { a: 'head' }), P('box', [.1, .3, .1], [0, 1.5, -.04], HAIR, { a: 'head' }),
  P('box', [.08, .24, .08], [0, 1.52, -.2], HAIR, { a: 'head', r: [-.95, 0, 0] }), P('cyl', [.12, .04, .12], [0, 1.4, -.04], GOLD, { a: 'head' }),
  ...arm('armL', -.47, .78, OSKIN, IRON, OSKIN2, .18),
  ...held(.55, .53, 0, [P('box', [.065, .065, .52], [-.47, .53, .2], '#5a3e22', { a: 'armL' }), P('box', [.06, .36, .28], [-.47, .59, .44], '#c0c4c8', { a: 'armL' }),
    P('box', [.065, .38, .04], [-.47, .59, .59], '#e8ecf2', { a: 'armL' })]),
  ...arm('swing', .47, .78, OSKIN, IRON, OSKIN2, .18),
  ...held(.55, .53, 0, [P('box', [.065, .065, .72], [.47, .53, .28], '#5a3e22', { a: 'swing' }), P('box', [.065, .46, .36], [.47, .6, .62], '#c0c4c8', { a: 'swing' }),
    P('box', [.075, .48, .045], [.47, .6, .81], '#e8ecf2', { a: 'swing' })]),
] };

// Seer: spirit-caller: horned bone headdress, hide robes, a fur cloak, and a skull staff burning with green spirit-fire.
const seer = { h: 1.95, s: 1.2, parts: [
  P('cone', [.68, .94, .68], [0, .47, 0], DHIDE), P('cyl', [.7, .09, .7], [0, .1, 0], T), ...[0, 1, 2, 3, 4, 5].map(i => P('box', [.08, .14, .02], [Math.sin(i * 1.05) * .3, .17, Math.cos(i * 1.05) * .3], BONE, { r: [0, i * 1.05, 0] })),
  P('box', [.46, .42, .36], [0, .98, 0], HIDE), P('box', [.48, .06, .38], [0, .8, 0], LEATH), P('sph', [.66, .26, .5], [0, 1.16, 0], '#8a8070'),
  ...[-.13, 0, .13].map(x => P('cone', [.05, .11, .05], [x, 1.02, .22], BONE, { r: [PI, 0, 0] })), P('box', [.1, .4, .03], [0, .62, .27], T),
  ...cape(.54, 1.0, 1.18, -.24, '#6a5a44', T, BONE),
  P('box', [.32, .3, .31], [0, 1.37, .04], OSKIN, { a: 'head' }), P('box', [.29, .21, .05], [0, 1.39, .21], BONE, { a: 'head' }),
  P('box', [.18, .035, .02], [0, 1.41, .24], GREEN, { a: 'head', glow: 1 }), ...both(P('cone', [.045, .1, .045], [-.09, 1.24, .2], BONE, { a: 'head' })),
  ...both(P('horn', [.07, .42, .07], [-.2, 1.62, -.02], BONE, { a: 'head', r: [0, -PI / 2, .5] })),
  ...both(P('box', [.05, .3, .03], [-.09, 1.62, -.13], T, { a: 'head', r: [-.3, 0, .25] })),
  ...arm('armL', -.33, .98, HIDE, LEATH, OSKIN, .15),
  ...arm('swing', .33, .98, HIDE, LEATH, OSKIN, .15, .04),
  P('box', [.065, 1.55, .065], [.33, .88, .12], '#5a3e22', { a: 'swing' }), P('box', [.05, .24, .03], [.4, 1.5, .12], T, { a: 'swing' }),
  P('sph', [.2, .18, .2], [.33, 1.66, .12], BONE, { a: 'swing' }), P('box', [.12, .04, .02], [.33, 1.66, .22], '#1d1410', { a: 'swing' }),
  P('ico', [.24, .24, .24], [.33, 1.86, .12], GREEN, { a: 'swing', glow: 1 }),
] };

// Wolves: deep-chested hunters with a shaggy ruff, a tapered muzzle and a bushy tail.
const wolfBody = (fur, dark, belly, eye) => ({ h: 0.95, piv: { head: [0, .66, .44], jaw: [0, .58, .66], tail: [0, .66, -.4] }, parts: [
  P('box', [.11, .38, .13], [-.14, .2, .32], dark, { a: 'legL', j: 'f' }), P('box', [.14, .07, .17], [-.14, .035, .36], dark, { a: 'legL', j: 'f' }),
  P('box', [.11, .38, .13], [.14, .2, .32], dark, { a: 'legR', j: 'f' }), P('box', [.14, .07, .17], [.14, .035, .36], dark, { a: 'legR', j: 'f' }),
  P('box', [.12, .38, .15], [-.14, .2, -.3], dark, { a: 'legR', j: 'b' }), P('box', [.14, .07, .17], [-.14, .035, -.27], dark, { a: 'legR', j: 'b' }),
  P('box', [.12, .38, .15], [.14, .2, -.3], dark, { a: 'legL', j: 'b' }), P('box', [.14, .07, .17], [.14, .035, -.27], dark, { a: 'legL', j: 'b' }),
  P('box', [.34, .3, .74], [0, .54, -.02], fur), P('sph', [.48, .46, .42], [0, .6, .28], belly), P('sph', [.42, .36, .3], [0, .7, .2], fur),
  ...[-.12, 0, .12].map((x, i) => P('cone', [.09, .16, .09], [x, .82 - i * .0, .14 - i * .12], dark, { r: [-.6, 0, 0] })),
  P('box', [.3, .1, .56], [0, .38, -.02], belly), P('sph', [.36, .3, .34], [0, .56, -.3], fur),
  P('box', [.28, .26, .3], [0, .7, .58], fur, { a: 'head' }), P('box', [.17, .13, .26], [0, .64, .8], dark, { a: 'head' }),
  P('box', [.08, .06, .05], [0, .68, .93], '#151515', { a: 'head' }), ...both(P('cone', [.09, .18, .07], [-.09, .9, .52], dark, { a: 'head', r: [-.15, 0, -.15] })),
  ...both(P('box', [.06, .14, .1], [-.15, .64, .52], fur, { a: 'head', r: [0, 0, .4] })),
  P('box', [.2, .04, .03], [0, .74, .735], eye, { a: 'head', glow: 1 }),
  P('box', [.15, .05, .22], [0, .56, .77], '#2a2826', { a: 'jaw' }), ...both(P('cone', [.025, .06, .025], [-.05, .6, .87], BONE, { a: 'jaw' })),
  P('box', [.1, .1, .3], [0, .66, -.58], dark, { a: 'tail', r: [.55, 0, 0] }), P('sph', [.16, .16, .26], [0, .54, -.76], fur, { a: 'tail', r: [.55, 0, 0] }),
  P('cone', [.1, .14, .1], [0, .44, -.88], belly, { a: 'tail', r: [2.2, 0, 0] }),
] });
const ashwolf = wolfBody('#5d5a58', '#46433f', '#827c75', '#ffae3a');
const spiritwolf = wolfBody('#8fdcff', '#5fb8e8', '#c4efff', '#ffffff');
spiritwolf.parts.push(P('box', [.08, .08, .4], [0, .8, -.1], T), ...[-.12, .12].map(x => P('ico', [.07, .07, .07], [x, .84, .16], '#dff6ff', { glow: 1 })));

// Hexer: hunched swamp witch in a tattered cloak, a tusked mask and a bone-fetish staff of violet fire.
const hexer = { h: 1.35, parts: [
  ...both(P('box', [.11, .22, .12], [-.09, .11, .02], '#6a6e5a', { a: 'legL' })),
  P('cone', [.58, .74, .58], [0, .45, 0], '#3e2f4a'), ...[0, 1, 2, 3, 4, 5, 6].map(i => P('box', [.1, .16, .02], [Math.sin(i * .9) * .27, .08, Math.cos(i * .9) * .27], '#2e2238', { r: [.2, i * .9, 0] })),
  P('box', [.34, .3, .27], [0, .84, .04], '#4a3a58', { r: [.2, 0, 0] }), P('box', [.38, .05, .3], [0, .7, 0], LEATH),
  ...[-.09, 0, .09].map(x => P('box', [.03, .13, .03], [x, .66, .17], BONE)), P('sph', [.06, .06, .06], [0, .58, .17], '#c07aff', { glow: 1 }),
  ...cape(.42, .7, .92, -.16, T, '#2e2238', BONE),
  P('box', [.27, .23, .27], [0, 1.03, .1], '#8a8f7a', { a: 'head' }), P('box', [.16, .11, .19], [0, .99, .27], '#767c66', { a: 'head' }),
  ...both(P('cone', [.04, .1, .04], [-.07, .93, .3], BONE, { a: 'head' })),
  P('cone', [.42, .4, .42], [0, 1.16, .04], '#2e2238', { a: 'head' }), P('cone', [.14, .22, .14], [0, 1.36, -.08], '#2e2238', { a: 'head', r: [-.8, 0, 0] }),
  P('box', [.16, .035, .02], [0, 1.06, .245], '#c07aff', { a: 'head', glow: 1 }),
  ...both(P('cone', [.06, .22, .05], [-.17, 1.1, .08], '#767c66', { a: 'head', r: [0, 0, 1.2] })),
  ...arm('armL', -.22, .84, '#4a3a58', LEATH, '#8a8f7a', .1),
  ...arm('swing', .22, .84, '#4a3a58', LEATH, '#8a8f7a', .1, .03),
  P('box', [.055, 1.2, .055], [.22, .7, .1], '#3a2a1a', { a: 'swing', r: [0, 0, .04] }), P('box', [.03, .2, .03], [.27, 1.12, .1], BONE, { a: 'swing' }),
  ...both(P('cone', [.03, .14, .03], [-.06, 1.36, .1], BONE, { a: 'swing', r: [0, 0, .5] })).map(q => ({ ...q, p: [.22 + q.p[0], q.p[1], q.p[2]] })), P('sph', [.14, .13, .14], [.22, 1.3, .1], BONE, { a: 'swing' }),
  P('ico', [.18, .18, .18], [.22, 1.44, .1], '#c07aff', { a: 'swing', glow: 1 }),
] };

// Stonehide: a walking hill of boulders with mossy shoulders, crystal veins and huge stone fists.
const stonehide = { h: 2.0, parts: [
  ...both(P('box', [.28, .36, .3], [-.23, .32, 0], '#5a5048', { a: 'legL' })), ...both(P('ico', [.36, .2, .42], [-.23, .09, .06], '#4a423a', { a: 'legL' })),
  P('box', [.9, .74, .62], [0, .98, 0], '#7a6e60', { r: [.14, 0, 0] }), P('ico', [.5, .46, .5], [-.34, 1.36, -.1], '#8c857a'), P('ico', [.46, .44, .46], [.35, 1.4, -.06], '#8c857a'),
  P('ico', [.6, .54, .54], [0, 1.24, -.34], '#6e6356'), P('ico', [.3, .26, .3], [0, .62, .28], '#6e6356'),
  P('sph', [.36, .09, .34], [-.28, 1.57, -.1], MOSS), P('sph', [.28, .08, .28], [.33, 1.6, -.05], MOSS), P('sph', [.4, .08, .36], [0, 1.5, -.36], DMOSS),
  P('ico', [.16, .32, .16], [.15, 1.54, -.32], FIRE, { glow: 1 }), P('ico', [.12, .24, .12], [-.2, 1.48, -.42], FIRE, { glow: 1 }),
  P('box', [.34, .06, .03], [0, .97, .34], '#ff5a3a', { glow: 1, r: [0, 0, .3] }), P('box', [.2, .05, .03], [.12, 1.1, .33], '#ff5a3a', { glow: 1, r: [0, 0, -.5] }),
  P('box', [.38, .32, .36], [0, 1.36, .34], '#6e6356', { a: 'head' }), P('box', [.44, .09, .14], [0, 1.47, .48], '#5a5048', { a: 'head' }),
  P('box', [.24, .045, .03], [0, 1.4, .52], '#ff5a3a', { a: 'head', glow: 1 }), P('box', [.3, .08, .1], [0, 1.24, .48], '#5a5048', { a: 'head' }),
  P('box', [.26, .62, .28], [-.6, .95, .06], '#7a6e60', { a: 'armL' }), P('ico', [.24, .2, .24], [-.6, 1.24, .04], MOSS, { a: 'armL' }), P('ico', [.46, .42, .46], [-.6, .52, .12], '#5a5048', { a: 'armL' }),
  P('box', [.26, .62, .28], [.6, .95, .06], '#7a6e60', { a: 'swing' }), P('ico', [.24, .2, .24], [.6, 1.24, .04], MOSS, { a: 'swing' }), P('ico', [.5, .46, .5], [.6, .5, .14], '#5a5048', { a: 'swing' }),
] };

// ---------------- buildings ----------------
// Bold, chunky fortress-and-village shapes in a classic fantasy-RTS spirit: heavy hand-cut stone feet, oversized roofs
// with deep eaves, thick timber, gold trim and big team-coloured banners for the Crown; hide, timber lashings, tusks,
// bone and spiked palisades for the Thornwild. All designs are original.
// Building-only animations: flag (pennant), sway (hanging banner), mill (sails), spin/bob (floating orb),
// hammer (smith's arm, works only while researching), pump (bellows / drum, only while training or researching).
const rj = i => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
const posts = (xs, y, z, h, c, w = .1) => xs.map(x => P('box', [w, h, .07], [x, y, z], c));
// a course of rough, slightly uneven stones along one face (z side) of a footing
const stonesX = (x0, x1, y, z, h, seed, c = STONE, d = .22) => {
  const out = []; let x = x0, i = 0;
  while (x < x1 - .05) { const w = Math.min(x1 - x, .3 + rj(seed + i) * .28); out.push(P('box', [w - .03, h * (.86 + rj(seed + i + 7) * .2), d], [x + w / 2, y, z], rj(seed + i + 3) < .5 ? c : DSTONE, { r: [0, 0, (rj(seed + i + 11) - .5) * .06], t: 'none' })); x += w; i++; }
  return out;
};
const stonesZ = (z0, z1, y, x, h, seed, c = STONE) => stonesX(z0, z1, y, 0, h, seed, c).map(q => ({ ...q, s: [q.s[2], q.s[1], q.s[0]], p: [x, q.p[1], q.p[0]], r: [q.r[2], 0, 0] }));
// rough boulders heaped at a corner
const boulders = (x, z, s, seed) => [0, 1, 2].map(i => P('ico', [s * (.8 + rj(seed + i) * .4), s * (.55 + rj(seed + i + 5) * .3), s * (.8 + rj(seed + i + 9) * .4)],
  [x + (rj(seed + i + 2) - .5) * s * .7, s * .22 + i * .02, z + (rj(seed + i + 4) - .5) * s * .7], i === 1 ? DSTONE : STONE));
// a hanging cloth banner with a gold rod and a painted emblem; it sways in the wind (own joint per banner)
const banner = (x, y, z, w, h, j, emblem = GOLD) => [
  P('box', [w + .14, .05, .05], [x, y + h / 2 + .03, z], GOLD), P('box', [w, h, .03], [x, y, z], T, { a: 'sway', j }),
  P('box', [w * .38, w * .38, .02], [x, y + h * .08, z + .02], emblem, { a: 'sway', j, r: [0, 0, PI / 4] }),
  P('pyr', [w * .7, h * .22, .03], [x, y - h / 2 - h * .06, z], T, { a: 'sway', j, r: [PI, 0, 0] }),
];
// a curved tusk / horn (the 'horn' shape bends toward +z; ry turns it, tilt leans it)
const tusk = (x, y, z, len, w, ry, tilt = 0, c = BONE) => P('horn', [w, len, w], [x, y + len / 2, z], c, { r: [tilt, ry, 0] });
const torch = (x, y, z, post = true) => [...(post ? [P('box', [.08, y, .08], [x, y / 2, z], DWOOD)] : []), P('cyl', [.16, .09, .16], [x, y + .02, z], IRON), P('ico', [.22, .3, .22], [x, y + .18, z], FIRE, { glow: 1 })];
const lantern = (x, y, z) => [P('box', [.05, .2, .05], [x, y + .17, z], IRON), P('box', [.16, .2, .16], [x, y, z], IRON), P('box', [.11, .15, .17], [x, y, z], LAMP, { glow: 1 }), P('pyr', [.2, .1, .2], [x, y + .14, z], IRON)];
const chimney = (x, y, z, h, c = BRICK) => [P('box', [.34, h, .34], [x, y + h / 2, z], c), P('box', [.44, .1, .44], [x, y + h, z], c), P('box', [.2, .04, .2], [x, y + h + .05, z], '#1c1814')];
const win = (x, y, z, w = .24, h = .28, ry = 0) => [P('arch', [w + .1, h + .1, .05], [x, y, z], TIMBER, { r: [0, ry, 0] }), P('arch', [w, h, .06], [x + Math.sin(ry) * .012, y, z + Math.cos(ry) * .012], LAMP, { glow: 1, r: [0, ry, 0] }),
  P('box', [w + .12, .05, .1], [x + Math.sin(ry) * .03, y - h / 2 - .03, z + Math.cos(ry) * .03], DWOOD, { r: [0, ry, 0] })];
// A roof in one of several classic shapes, drawn with tile courses (see the building shader):
//   gable (two slopes, triangular ends with a plastered gable face and trim boards), gambrel (curb roof),
//   hip (four slopes and a short ridge), wedge (lean-to). Eaves sit at y, the peak at y + h/2; the ridge runs
//   along x when ry = 0. Dark eave boards, a ridge beam and optional gold finials finish it.
const roof = (x, y, z, w, h, d, ry = 0, fin = GOLD, kind = 'gable', face = PLASTER, col = TERRA) => {
  const ca = Math.cos(ry), sa = Math.sin(ry), at = (dx, dz, yy) => [x + dx * ca + dz * sa, yy, z - dx * sa + dz * ca];
  const out = [P(kind, [w, h / 2, d], at(0, 0, y + h / 4), col, { r: [0, ry, 0], t: 'tile' })];
  const ang = Math.atan2(h / 2, d / 2), len = Math.hypot(h / 2, d / 2);
  if (ry) { /* a turned roof (dormers) keeps only its tiles and ridge */ } else if (kind !== 'wedge') for (const sd of [1, -1]) out.push(P('box', [w + .06, .07, .09], at(0, sd * (d / 2 + .02), y - .01), DWOOD, { r: [0, ry, 0] }));
  else out.push(P('box', [w + .06, .07, .09], at(0, d / 2 + .02, y - .01), DWOOD, { r: [0, ry, 0] }));
  if (kind === 'gable' || kind === 'gambrel') {
    // plastered gable faces just inside each end, framed by rake boards along both slopes (only for ry = 0)
    for (const e of [1, -1]) {
      out.push(P(kind, [.04, h / 2 * .92, d * .9], at(e * (w / 2 - .06), 0, y + h / 4 * .92), face, { r: [0, ry, 0] }));
      if (!ry) for (const sd of [1, -1]) out.push(P('box', [.1, .07, len], [x + e * (w / 2 + .01), y + h / 4 + .02, z + sd * d / 4], DWOOD, { r: [sd * ang, 0, 0] }));
    }
  }
  // the ridge cap carries the team colour
  if (kind !== 'hip' && kind !== 'wedge') out.push(P('box', [w + .1, .13, .17], at(0, 0, y + h / 2), T, { r: [0, ry, 0] }));
  if (kind === 'hip') out.push(P('box', [w * .44 + .1, .13, .17], at(0, 0, y + h / 2), T, { r: [0, ry, 0] }));
  if (kind === 'wedge') out.push(P('box', [w + .1, .1, .14], at(0, -d / 2, y + h / 2), T, { r: [0, ry, 0] }));
  if (fin) for (const e of [1, -1]) out.push(P('cone', [.12, .34, .12], at(e * (kind === 'hip' ? w * .22 : w / 2), 0, y + h / 2 + .16), fin));
  return out;
};
// a gabled dormer window sitting on a roof slope (faces +z)
const dormer = (x, y, z, w = .7, col = SLATE2) => [P('box', [w, w * .85, w], [x, y, z], PLASTER), ...roof(x, y + w * .42, z, w + .12, w * 1.0, w + .3, PI / 2, null, 'gable', PLASTER, col),
  ...win(x, y - .02, z + w / 2 + .005, w * .42, w * .5)];
// a louvred ventilator / cupola for a ridge, with a bell or pyramid cap
const louvre = (x, y, z, w = .44, cap = 'bell', col = SLATE2) => [P('box', [w, w * 1.05, w], [x, y + w * .52, z], PLASTER),
  ...[.3, .5, .7].map(t => P('box', [w * .72, .04, .02], [x, y + w * 1.05 * t + .02, z + w / 2 + .01], DWOOD, { r: [-.5, 0, 0] })),
  P('box', [w + .1, .06, w + .1], [x, y + w * 1.07, z], DWOOD), P(cap, [w * 1.35, w * 1.1, w * 1.35], [x, y + w * 1.6, z], col, { t: 'tile' }), P('box', [w * .5, .06, w * 1.38], [x, y + w * 1.12, z], T), P('cone', [.08, .3, .08], [x, y + w * 2.25, z], GOLD)];
const crenels = (cx, y, cz, r, n, c, s = .22) => Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2; return P('box', [s, s * 1.2, s * .8], [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r], c, { r: [0, -a, 0] }); });
const spikes = (pts, h, c = '#8a6a44', lean = .2) => pts.map(([x, z]) => P('cone', [.16, h, .16], [x, h / 2, z], c, { r: [z > 0 ? lean : z < 0 ? -lean : 0, 0, x > 0 ? -lean * .5 : x < 0 ? lean * .5 : 0] }));
const skull = (x, y, z, s = 1) => [P('sph', [.22 * s, .2 * s, .2 * s], [x, y, z], BONE), P('box', [.05 * s, .04 * s, .02 * s], [x - .05 * s, y, z + .1 * s], '#1c1410'), P('box', [.05 * s, .04 * s, .02 * s], [x + .05 * s, y, z + .1 * s], '#1c1410'),
  P('box', [.14 * s, .06 * s, .1 * s], [x, y - .1 * s, z + .04 * s], BONE)];
const lash = (x, y, z, w, c = '#c9a46a') => P('box', [w, .05, .05], [x, y, z], c);

// ---- Crown (stone, timber, plaster, team-coloured roofs) ----
const hall = { h: 4.8, piv: { flag: [1.0, 4.62, -.98] }, parts: [
  // hand-cut stone footing and corner buttresses
  P('box', [2.98, .36, 2.98], [0, .18, 0], DSTONE), ...stonesX(-1.42, 1.42, .55, 1.3, .36, 1), ...stonesZ(-1.3, 1.3, .55, 1.32, .36, 21), ...stonesZ(-1.3, 1.3, .55, -1.32, .36, 41),
  P('box', [2.56, 1.0, 2.5], [0, .9, 0], STONE), P('box', [2.66, .12, 2.6], [0, 1.44, 0], DSTONE),
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([x, z], i) => [P('box', [.46, 1.25, .46], [x * 1.27, .62, z * 1.24], DSTONE), P('pyr', [.56, .34, .56], [x * 1.27, 1.42, z * 1.24], STONE), ...boulders(x * 1.42, z * 1.4, .34, i * 9)]),
  // overhanging timber-framed upper floor
  P('box', [2.82, .13, 2.7], [0, 1.56, 0], TIMBER), P('box', [2.7, .95, 2.58], [0, 2.08, 0], PLASTER), P('box', [2.84, .11, 2.72], [0, 2.6, 0], TIMBER),
  ...posts([-1.33, -.66, .66, 1.33], 2.08, 1.3, .95, TIMBER), ...both(P('box', [.08, 1.12, .06], [-1.0, 2.08, 1.31], TIMBER, { r: [0, 0, .62] })),
  ...posts([-1.36, -.45, .45, 1.36], 2.08, 0, .95, TIMBER).map(q => ({ ...q, s: [.07, .95, .1], p: [1.36, 2.08, q.p[0] * .95] })),
  // great roof with a cross gable over the entrance
  ...roof(0, 2.62, -.05, 3.3, 1.85, 3.15, 0, GOLD, 'gable', PLASTER, SLATE2),
  // a dormer on the front slope and a gilded lantern-spire on the ridge
  ...dormer(-.15, 3.0, .95, .7),
  ...louvre(-.15, 3.48, -.05, .46),
  // keep tower at the back corner
  P('box', [.95, 3.3, .95], [1.0, 1.65, -.98], STONE), ...stonesX(.55, 1.45, 3.1, -.5, .2, 61, DSTONE, .06), P('box', [1.12, .2, 1.12], [1.0, 3.32, -.98], DSTONE),
  ...[-1, 1].flatMap(a => [P('box', [.26, .3, .14], [1.0 + a * .43, 3.55, -.55], STONE), P('box', [.26, .3, .14], [1.0 + a * .43, 3.55, -1.41], STONE), P('box', [.14, .3, .26], [1.43, 3.55, -.98 + a * .43], STONE), P('box', [.14, .3, .26], [.57, 3.55, -.98 + a * .43], STONE)]),
  P('pyr', [1.05, 1.0, 1.05], [1.0, 3.95, -.98], SLATE2, { t: 'tile' }), P('box', [1.0, .1, 1.0], [1.0, 3.48, -.98], T), P('cone', [.1, .3, .1], [1.0, 4.58, -.98], GOLD), P('box', [.04, .6, .04], [1.0, 4.62, -.98], DWOOD),
  P('box', [.5, .3, .02], [1.27, 4.72, -.98], T, { a: 'flag' }), ...win(1.0, 2.55, -.49, .16, .3),
  // grand arched entrance with a crest and two great banners
  P('arch', [1.06, 1.25, .2], [0, .82, 1.3], DSTONE), P('arch', [.82, 1.05, .14], [0, .74, 1.36], '#3a2618'), P('box', [.05, .9, .02], [0, .64, 1.44], IRON),
  ...both(P('box', [.12, .1, .03], [-.2, .55, 1.44], IRON)), P('ico', [.3, .3, .1], [0, 1.52, 1.4], GOLD), P('box', [.18, .18, .08], [0, 1.52, 1.44], T, { r: [0, 0, PI / 4] }),
  ...banner(-.88, .92, 1.33, .4, .8, 'L'), ...banner(.88, .92, 1.33, .4, .8, 'R'),
  ...win(-.95, 2.12, 1.3, .26, .34), ...win(.95, 2.12, 1.3, .26, .34), ...win(1.37, 2.12, .3, .22, .3, PI / 2), ...win(-1.37, 2.12, 0, .22, .3, -PI / 2),
  ...chimney(-.8, 2.6, -.75, 1.15), ...torch(-1.72, 1.0, 1.72), ...torch(1.72, 1.0, 1.72),
  P('cyl', [.3, .36, .3], [-1.32, .18, 1.75], WOOD), P('cyl', [.32, .04, .32], [-1.32, .3, 1.75], IRON), P('box', [.34, .3, .34], [1.3, .15, 1.76], '#8a6a40'),
] };

const barracks = { h: 3.1, piv: { flag: [1.25, 2.95, .1] }, parts: [
  P('box', [2.95, .3, 2.4], [0, .15, 0], DSTONE), ...stonesX(-1.42, 1.42, .4, 1.12, .28, 71),
  P('box', [2.65, .95, 2.15], [0, .78, 0], STONE), P('box', [2.74, .1, 2.24], [0, 1.28, 0], TIMBER),
  P('box', [2.6, .55, 2.1], [0, 1.6, 0], PLASTER), ...posts([-1.27, -.42, .42, 1.27], 1.6, 1.06, .55, TIMBER),
  ...[-1, 1].flatMap(sx => [P('box', [.44, 1.4, .44], [sx * 1.25, .7, 1.0], DSTONE), P('box', [.52, .1, .52], [sx * 1.25, 1.42, 1.0], STONE), ...crenels(sx * 1.25, 1.55, 1.0, .18, 4, STONE, .14)]),
  ...roof(0, 1.9, 0, 3.15, 1.6, 2.65, 0, GOLD, 'hip', PLASTER, TERRA), ...louvre(0, 2.62, 0, .4, 'pyr', TERRA),
  // fortified gate with a portcullis and a shield-and-swords crest
  P('arch', [1.0, 1.15, .18], [0, .72, 1.12], DSTONE), P('arch', [.78, .96, .1], [0, .64, 1.18], '#2a1c12'),
  ...[-.27, -.09, .09, .27].map(x => P('box', [.04, .86, .04], [x, .56, 1.24], IRON)), ...[.35, .62, .89].map(y => P('box', [.7, .04, .04], [0, y, 1.24], IRON)),
  P('box', [.42, .46, .06], [0, 1.6, 1.1], T), P('pyr', [.42, .2, .06], [0, 1.33, 1.1], T, { r: [PI, 0, 0] }), P('box', [.46, .05, .07], [0, 1.84, 1.1], GOLD),
  ...both(P('box', [.05, .78, .04], [-.12, 1.6, 1.15], BLADE, { r: [0, 0, .75] })), ...both(P('box', [.18, .05, .05], [-.24, 1.33, 1.16], GOLD, { r: [0, 0, .75] })),
  ...banner(-.7, .98, 1.13, .3, .62, 'L'), ...banner(.7, .98, 1.13, .3, .62, 'R'),
  // weapon rack and training dummy
  P('box', [.66, .06, .06], [1.25, .66, 1.48], WOOD), ...both(P('box', [.06, .7, .06], [-.3, .35, 0], WOOD)).map(q => ({ ...q, p: [q.p[0] + 1.25, q.p[1], 1.48] })),
  ...[1.08, 1.25, 1.42].map(x => P('box', [.03, .95, .03], [x, .52, 1.44], WOOD)), ...[1.08, 1.25, 1.42].map(x => P('cone', [.06, .16, .06], [x, 1.06, 1.44], STEEL)),
  P('box', [.07, .95, .07], [-1.25, .47, 1.5], WOOD), P('box', [.28, .38, .2], [-1.25, .86, 1.5], '#c9a85a'), P('box', [.56, .07, .07], [-1.25, .94, 1.5], WOOD), P('sph', [.2, .2, .2], [-1.25, 1.14, 1.5], '#c9a85a'),
  P('box', [.05, .9, .05], [1.25, 2.6, .1], DWOOD), P('box', [.5, .3, .02], [1.5, 2.95, .1], T, { a: 'flag' }),
  ...chimney(-1.0, 2.0, -.6, .75), ...win(-1.31, 1.6, .45, .2, .26, -PI / 2), ...win(1.31, 1.6, -.45, .2, .26, PI / 2), ...torch(-.62, 1.08, 1.2, false), ...torch(.62, 1.08, 1.2, false),
] };

const farm = { h: 2.6, piv: { mill: [.55, 1.95, .72] }, parts: [
  P('box', [1.25, .22, 1.0], [-.35, .11, -.32], DSTONE), P('box', [1.15, .7, .9], [-.35, .55, -.32], PLASTER), ...posts([-.9, -.35, .2], .55, .13, .7, TIMBER),
  P('box', [1.2, .08, .95], [-.35, .92, -.32], TIMBER), ...roof(-.35, .96, -.32, 1.42, 1.15, 1.3, 0, null, 'gambrel', PLASTER, TERRA), P('box', [.3, .46, .06], [-.35, .38, .14], '#5d4128'),
  // stout stone mill with a cap roof and big canvas sails
  P('cyl', [.7, .3, .7], [.55, .15, .32], DSTONE), P('cyl', [.62, 1.55, .62], [.55, .95, .32], STONE), P('cyl', [.68, .08, .68], [.55, 1.32, .32], DSTONE),
  P('cyl', [.7, .1, .7], [.55, 1.74, .32], TIMBER), P('cone', [.86, .62, .86], [.55, 2.08, .32], SLATE2, { t: 'tile' }), P('cyl', [.72, .06, .72], [.55, 1.8, .32], T), P('cone', [.08, .24, .08], [.55, 2.48, .32], GOLD),
  P('box', [.16, .16, .2], [.55, 1.95, .7], DWOOD, { a: 'mill' }),
  ...[0, 1, 2, 3].flatMap(i => { const a = i * PI / 2 + PI / 4, cx = Math.sin(a) * .42, cy = Math.cos(a) * .42; return [P('box', [.04, .9, .04], [.55 + cx, 1.95 + cy, .74], DWOOD, { a: 'mill', r: [0, 0, -a] }), P('box', [.2, .66, .02], [.55 + Math.sin(a) * .5 + Math.cos(a) * .1, 1.95 + Math.cos(a) * .5 - Math.sin(a) * .1, .76], '#efe4c8', { a: 'mill', r: [0, 0, -a] })]; }),
  // crops, haystack, fence
  P('box', [1.9, .06, .62], [-.05, .03, .74], '#6b5230'), ...[-.8, -.5, -.2, .1, .4, .7].map(x => P('cone', [.14, .3, .14], [x - .05, .16, .74], '#b8bd4a')),
  P('cone', [.46, .52, .46], [-.82, .26, .28], '#d8c060'), P('cone', [.3, .18, .3], [-.82, .55, .28], '#c9b050'),
  ...[-.95, -.45, .05, .55].map(x => P('box', [.06, .32, .06], [x, .16, 1.0], WOOD)), P('box', [1.6, .05, .05], [-.2, .24, 1.0], WOOD), P('box', [1.6, .05, .05], [-.2, .12, 1.0], WOOD),
  ...chimney(-.65, 1.05, -.6, .5), ...win(-.75, .58, .14, .18, .22), ...torch(.05, .7, .2), ...lantern(-.35, .78, .19),
] };

const tower = { h: 5.3, piv: { flag: [0, 5.32, 0] }, parts: [
  P('cyl', [1.5, .5, 1.5], [0, .25, 0], DSTONE), ...boulders(-.7, .55, .32, 81), ...boulders(.7, .5, .3, 91), ...boulders(.55, -.7, .28, 99),
  P('cyl', [1.15, 1.3, 1.15], [0, 1.1, 0], STONE), P('cyl', [1.22, .12, 1.22], [0, 1.78, 0], DSTONE),
  P('cyl', [1.0, 1.25, 1.0], [0, 2.42, 0], STONE), P('cyl', [1.08, .1, 1.08], [0, 3.05, 0], DSTONE),
  // overhanging fighting platform on corbels, crenellated
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * PI / 4; return P('box', [.16, .32, .3], [Math.cos(a) * .62, 3.08, Math.sin(a) * .62], DSTONE, { r: [0, -a, 0] }); }),
  P('cyl', [1.6, .22, 1.6], [0, 3.3, 0], STONE), ...crenels(0, 3.56, 0, .7, 8, STONE, .26),
  P('bell', [1.62, 1.5, 1.62], [0, 4.37, 0], SLATE2, { t: 'tile' }), P('cyl', [1.52, .06, 1.52], [0, 3.62, 0], GOLD), P('cyl', [1.0, .12, 1.0], [0, 4.2, 0], T), P('cone', [.1, .4, .1], [0, 5.22, 0], GOLD),
  P('box', [.04, .5, .04], [0, 5.25, 0], DWOOD), P('box', [.46, .26, .02], [.23, 5.32, 0], T, { a: 'flag' }),
  // arrow slits, lit
  P('box', [.08, .42, .05], [0, 1.2, .58], LAMP, { glow: 1 }), P('box', [.08, .4, .05], [0, 2.45, .5], LAMP, { glow: 1 }), P('box', [.08, .4, .05], [-.5, 2.45, 0], LAMP, { glow: 1, r: [0, PI / 2, 0] }),
  P('arch', [.4, .62, .1], [0, .62, .58], '#3a2618'), ...banner(0, 2.0, .62, .32, .5, 'C'),
  P('ico', [.26, .26, .26], [.5, 3.62, .5], FIRE, { glow: 1 }), P('cyl', [.3, .08, .3], [.5, 3.48, .5], IRON), ...chimney(.38, 3.62, -.38, .25, IRON),
] };

const forge = { h: 2.7, piv: { hammer: [.5, .6, .6] }, parts: [
  P('box', [1.85, .26, 1.6], [0, .13, -.1], DSTONE), ...stonesX(-.9, .9, .35, .68, .22, 101),
  P('box', [1.6, .85, 1.35], [0, .66, -.15], STONE), P('box', [1.68, .08, 1.42], [0, 1.1, -.15], TIMBER), ...roof(0, 1.1, -.15, 1.72, 1.3, 1.5, 0, null, 'wedge', PLASTER, SLATE2),
  // great chimney stack with a glowing hearth mouth
  P('box', [.56, 1.9, .56], [.48, 1.2, -.5], DSTONE), P('box', [.66, .12, .66], [.48, 2.18, -.5], STONE), P('box', [.3, .06, .3], [.48, 2.26, -.5], '#1c1814'),
  P('arch', [.66, .46, .08], [0, .5, .54], DSTONE), P('arch', [.5, .36, .06], [0, .47, .58], FIRE, { glow: 1 }),
  // open lean-to workshop: anvil, quench barrel, bellows and a smith's hammer that strikes while researching
  P('box', [1.2, .06, .72], [0, 1.05, .96], T, { r: [.3, 0, 0] }), ...both(P('box', [.07, 1.0, .07], [-.55, .5, 1.25], DWOOD)),
  P('box', [.36, .14, .18], [.5, .42, 1.0], '#4a4a50'), P('box', [.18, .28, .16], [.5, .2, 1.0], '#3a3a40'), P('cone', [.09, .16, .09], [.27, .44, 1.0], '#4a4a50', { r: [0, 0, PI / 2] }),
  P('box', [.05, .05, .4], [.5, .6, .8], DWOOD, { a: 'hammer' }), P('box', [.12, .1, .14], [.5, .56, 1.0], IRON, { a: 'hammer' }),
  P('box', [.16, .05, .12], [.62, .5, 1.0], '#ff9a3a', { glow: 1 }),
  P('cyl', [.32, .34, .32], [-.55, .17, 1.05], WOOD), P('cyl', [.28, .03, .28], [-.55, .33, 1.05], '#3b6a8a'),
  P('box', [.3, .1, .34], [-.15, .3, .78], LEATH, { a: 'pump' }), P('box', [.06, .06, .24], [-.15, .36, .98], DWOOD, { a: 'pump' }),
  P('box', [.05, .65, .05], [.85, .33, .75], STEEL, { r: [0, 0, .22] }), P('box', [.05, .62, .05], [.93, .31, .66], STEEL, { r: [0, 0, .3] }), P('box', [.22, .3, .04], [.89, .45, .7], T),
  ...win(-.81, .7, -.1, .2, .24, -PI / 2), ...torch(-.95, .95, .95),
] };

// ---- Thornwild (hide, timber, tusks, bone, palisades) ----
const lodge = { h: 4.3, piv: { flag: [1.38, 2.35, 1.12] }, parts: [
  P('cyl', [3.0, .3, 3.0], [0, .15, 0], '#5e4128'), ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const a = i / 10 * PI * 2 + .3; return P('ico', [.42, .3, .42], [Math.cos(a) * 1.42, .2, Math.sin(a) * 1.42], i % 2 ? DSTONE : '#6a5a48'); }),
  P('cyl', [2.7, 1.15, 2.7], [0, .87, 0], HIDE), ...[.45, .85, 1.25].map(y => P('cyl', [2.76, .07, 2.76], [0, y, 0], DHIDE)),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i / 8 * PI * 2; return P('box', [.14, 1.4, .14], [Math.cos(a) * 1.36, .75, Math.sin(a) * 1.36], OWOOD); }),
  // two-tier hide roof lashed to a timber crown
  P('cone', [3.6, 1.6, 3.6], [0, 2.2, 0], THATCH, { t: 'tile' }), P('cyl', [3.0, .1, 3.0], [0, 1.72, 0], T), P('cone', [2.3, 1.4, 2.3], [0, 2.95, 0], DHIDE, { t: 'tile' }), P('cyl', [1.6, .07, 1.6], [0, 2.6, 0], '#c9a46a'),
  ...[[.35, 0], [-.35, 0], [0, .35], [0, -.35], [.25, .25], [-.25, -.25]].map(([rx, rz]) => P('box', [.11, 1.4, .11], [0, 3.6, 0], DWOOD, { r: [rx, 0, rz] })),
  // great tusks arching over the doorway and around the hall
  ...both(tusk(-.62, .2, 1.32, 1.8, .26, PI / 2, .15)), ...[0, 1, 2, 3].map(i => { const a = i / 4 * PI * 2 + PI / 4 + .5; return tusk(Math.cos(a) * 1.55, .1, Math.sin(a) * 1.55, 1.2, .2, -a + PI / 2); }),
  P('box', [.86, 1.0, .12], [0, .52, 1.36], '#2a1c12'), P('box', [.98, .1, .14], [0, 1.06, 1.36], OWOOD), ...skull(0, 1.28, 1.44, 1.4),
  P('box', [.6, .5, .04], [0, 1.68, 1.42], T, { r: [-.18, 0, 0] }), P('box', [.1, .5, .03], [0, 1.68, 1.45], '#e8d8b0', { r: [-.18, 0, 0] }),
  P('box', [.09, 2.4, .09], [1.36, 1.2, 1.12], DWOOD), ...skull(1.36, 2.48, 1.12, .8), P('box', [.55, .85, .03], [1.66, 1.95, 1.12], T, { a: 'flag' }),
  P('cyl', [.6, .12, .6], [-1.2, .08, 1.36], DSTONE), P('ico', [.36, .34, .36], [-1.2, .26, 1.36], '#ff8a3a', { glow: 1 }),
  ...both(P('box', [.06, .55, .06], [-.24, .27, 0], DWOOD)).map(q => ({ ...q, p: [q.p[0] - 1.2, q.p[1], 1.36] })), P('box', [.52, .05, .05], [-1.2, .54, 1.36], DWOOD),
  ...chimney(.7, 2.55, -.5, .9, '#6a5a48'), ...win(-1.0, .85, .95, .3, .28, -.8), ...win(1.0, .85, .95, .3, .28, .8), ...torch(-.82, 1.1, 1.68), ...torch(.82, 1.1, 1.68),
] };

const warcamp = { h: 3.0, piv: { flag: [1.18, 2.55, -1.0], pump: [-1.15, .52, 1.12] }, parts: [
  P('box', [2.7, .2, 2.2], [0, .1, -.1], '#5e4128'),
  P('box', [2.55, 1.15, 1.95], [0, .72, -.15], '#5e4128'), ...[.4, .8, 1.15].map(y => P('box', [2.6, .07, 2.0], [0, y, -.15], DWOOD)),
  ...posts([-1.27, -.42, .42, 1.27], .7, .83, 1.3, OWOOD, .16),
  ...roof(0, 1.42, -.15, 2.95, 1.6, 2.5, 0, BONE, 'gable', DHIDE, BARK), ...[-.9, -.3, .3, .9].map(x => P('cone', [.1, .5, .1], [x, 2.35, -.15], BONE)),
  P('box', [.4, 1.4, 2.6], [-1.42, .7, -.15], OWOOD, { r: [0, 0, .12] }), ...[-.9, -.3, .3].map(z => tusk(-1.55, .5, z, .9, .16, -PI / 2)),
  // spiked palisade out front with a gate gap
  ...spikes([[-1.38, 1.2], [-1.08, 1.28], [-.78, 1.3], [.78, 1.3], [1.08, 1.28], [1.38, 1.2]], 1.0), lash(-1.08, .5, 1.3, .7), lash(1.08, .5, 1.3, .7),
  P('box', [.86, 1.0, .12], [0, .5, .85], '#2a1c12'), ...skull(0, 1.15, .95, 1.2), ...both(tusk(-.55, 0, .98, 1.4, .2, PI / 2, .1)),
  // war drum that pounds while training
  P('cyl', [.56, .5, .56], [-1.15, .3, 1.12], HIDE), P('cyl', [.6, .06, .6], [-1.15, .56, 1.12], DHIDE), P('cyl', [.6, .06, .6], [-1.15, .06, 1.12], DHIDE),
  P('box', [.05, .05, .4], [-1.15, .64, 1.0], BONE, { a: 'pump', r: [.5, 0, 0] }), P('sph', [.1, .1, .1], [-1.15, .66, .82], DHIDE, { a: 'pump' }),
  P('box', [.36, 2.2, .36], [1.15, 1.1, -1.0], '#7a5a3a'), P('box', [.7, .12, .7], [1.15, 2.22, -1.0], DWOOD), ...skull(1.15, 2.4, -1.0),
  P('box', [.05, .7, .05], [1.18, 2.55, -1.0], DWOOD), P('box', [.55, .36, .03], [1.46, 2.55, -1.0], T, { a: 'flag' }),
  P('box', [.66, .06, .06], [.55, .95, 1.0], DWOOD), ...[.38, .55, .72].map(x => P('box', [.07, .45, .22], [x, .74, 1.02], '#9aa0a8')),
  ...chimney(-.8, 1.65, -.65, .95, '#6a5a48'), ...win(-.7, .75, .84, .24, .26), ...win(.7, .75, .84, .24, .26), ...torch(-.48, 1.12, 1.0, false), ...torch(.48, 1.12, 1.0, false),
] };

const burrow = { h: 2.0, piv: { flag: [.7, 1.3, .58] }, parts: [
  P('cap', [2.0, 1.2, 2.0], [0, .6, 0], '#7a6248'), P('cap', [1.4, .44, 1.4], [0, 1.1, -.05], '#6a8a3a'), P('cap', [.7, .2, .7], [.2, 1.3, -.2], '#7f9f42'),
  ...[0, 1, 2, 3, 4, 5].map(i => { const a = i / 6 * PI * 2 + .2; return P('ico', [.36, .26, .36], [Math.cos(a) * .95, .14, Math.sin(a) * .95], i % 2 ? DSTONE : '#6a5a48'); }),
  P('arch', [.6, .64, .12], [0, .32, .9], '#2a1c12'), ...both(tusk(-.4, 0, .95, .85, .14, PI / 2, .1)), P('box', [.7, .08, .08], [0, .7, .94], OWOOD),
  P('box', [.5, .3, .03], [0, .9, .86], T, { r: [-.5, 0, 0] }),
  P('cyl', [.18, .6, .18], [.42, 1.2, -.25], DWOOD), P('cyl', [.24, .07, .24], [.42, 1.52, -.25], IRON),
  P('box', [.07, 1.4, .07], [.7, .7, .58], DWOOD), ...skull(.7, 1.48, .58, .75), P('box', [.03, .4, .44], [.7, 1.08, .8], T, { a: 'flag' }),
  ...both(P('box', [.05, .55, .05], [-.6, .27, .55], DWOOD)).map(q => ({ ...q, p: [q.p[0] * .6 - .7, q.p[1], .55] })), P('box', [.42, .04, .04], [-.7, .52, .55], DWOOD),
  P('sph', [.13, .17, .1], [-.77, .4, .55], '#9a3a2a'), P('sph', [.11, .15, .09], [-.62, .4, .55], '#a8472f'),
  ...win(-.52, .55, .78, .2, .18, -.5), ...win(.52, .53, .76, .18, .16, .5), ...torch(-.36, .8, 1.1),
] };

const spire = { h: 5.0, piv: { spin: [0, 4.45, 0], bob: [0, 4.45, 0] }, parts: [
  ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => P('box', [.2, 2.9, .2], [x * .45, 1.4, z * .45], '#5a3c22', { r: [z * -.1, 0, x * .1] })),
  ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => P('ico', [.42, .3, .42], [x * .58, .14, z * .58], DSTONE)),
  P('box', [1.1, .08, .08], [0, 1.2, .5], DWOOD, { r: [0, 0, .7] }), P('box', [1.1, .08, .08], [0, 1.2, -.5], DWOOD, { r: [0, 0, -.7] }),
  P('box', [.08, .08, 1.1], [.5, 1.9, 0], DWOOD, { r: [.7, 0, 0] }), P('box', [.08, .08, 1.1], [-.5, 1.9, 0], DWOOD, { r: [-.7, 0, 0] }),
  ...[.7, 1.5, 2.3].map(y => lash(0, y, .48, .9)),
  P('cyl', [1.55, .22, 1.55], [0, 2.8, 0], DWOOD), P('box', [1.0, .66, 1.0], [0, 3.2, 0], HIDE), P('cone', [1.45, .95, 1.45], [0, 3.95, 0], THATCH, { t: 'tile' }), P('cyl', [1.2, .1, 1.2], [0, 3.6, 0], T),
  ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => tusk(x * .62, 2.85, z * .62, .8, .14, Math.atan2(x, z), .3)),
  ...[0, 1, 2].map(i => P('cone', [.06, .44, .06], [Math.cos(i * 2.1) * .2, 4.32, Math.sin(i * 2.1) * .2], BONE, { r: [Math.sin(i * 2.1) * -.4, 0, Math.cos(i * 2.1) * .4] })),
  P('ico', [.4, .4, .4], [0, 4.45, 0], '#9dff5a', { a: 'spin', glow: 1 }), P('ico', [.16, .16, .16], [0, 4.45, .32], '#c8ff9a', { a: 'spin', glow: 1 }),
  ...skull(0, 2.5, .62, .9), P('cyl', [.1, .45, .1], [.32, 3.72, .32], IRON), P('cyl', [.16, .05, .16], [.32, 3.95, .32], IRON),
  ...win(0, 3.2, .51, .26, .22), ...win(0, 3.2, -.51, .26, .22, PI), ...torch(-.6, 2.92, .6, false),
] };

const bonecraft = { h: 2.6, piv: { hammer: [-.05, .45, .6] }, parts: [
  P('box', [1.8, .2, 1.6], [0, .1, -.1], '#5e4128'), P('box', [1.6, .85, 1.35], [0, .6, -.15], '#5e4128'), ...[.35, .7].map(y => P('box', [1.64, .06, 1.4], [0, y, -.15], DWOOD)),
  ...roof(0, 1.12, -.15, 1.75, 1.0, 1.75, 0, BONE, 'gable', DHIDE, BARK), ...[-.55, 0, .55].map(x => P('cone', [.08, .36, .08], [x, 1.75, -.15], BONE)),
  P('cyl', [.34, 1.1, .34], [-.42, 1.5, -.5], DSTONE), P('cyl', [.42, .1, .42], [-.42, 2.05, -.5], IRON),
  // bone arch, a glowing green cauldron and a bone mallet that pounds while researching
  P('cyl', [.12, 1.0, .12], [-.78, .5, .78], BONE), P('cyl', [.12, 1.0, .12], [-.42, .5, .82], BONE), P('box', [.46, .09, .09], [-.6, 1.02, .8], BONE), ...skull(-.6, 1.17, .82, .7),
  P('cyl', [.56, .32, .56], [.52, .16, .92], '#4a4a50'), P('cyl', [.5, .12, .5], [.52, .34, .92], GREEN, { glow: 1 }), ...both(P('box', [.05, .3, .05], [-.3, .15, 0], IRON)).map(q => ({ ...q, p: [q.p[0] + .52, .15, .92] })),
  P('box', [.38, .3, .26], [-.05, .15, .98], DSTONE), P('box', [.05, .05, .4], [-.05, .45, .8], BONE, { a: 'hammer' }), P('sph', [.14, .12, .16], [-.05, .38, .98], BONE, { a: 'hammer' }),
  P('box', [.62, .4, .05], [0, .5, .54], '#2a1c12'), P('box', [.6, .04, .6], [.1, 1.0, .85], T, { r: [.35, 0, 0] }), ...both(tusk(-.42, 0, .6, .9, .14, PI / 2, .1)),
  ...win(.52, .6, .54, .22, .2), ...win(-.81, .52, -.1, .2, .22, -PI / 2), ...torch(-.72, 1.0, 1.05),
] };

const mine = { h: 2.5, parts: [
  P('ico', [3.0, 1.8, 3.0], [0, .55, 0], '#7a6e5e'), P('ico', [1.7, 1.55, 1.5], [-.8, 1.0, -.4], '#8a7e6c'), P('ico', [1.35, 1.2, 1.3], [.9, .85, -.6], '#6e6354'),
  P('sph', [.75, .16, .62], [-.6, 1.72, -.4], '#5d7a3a'), P('sph', [.5, .12, .4], [.95, 1.42, -.55], '#5d7a3a'),
  // timbered adit with a lantern
  ...both(P('box', [.22, 1.25, .22], [-.52, .62, 1.3], WOOD)), P('box', [1.4, .22, .3], [0, 1.24, 1.3], WOOD), ...both(P('box', [.1, .72, .1], [-.34, .98, 1.33], DWOOD, { r: [0, 0, .7] })),
  P('arch', [.86, 1.05, .1], [0, .52, 1.24], '#17110c'), ...lantern(-.7, 1.1, 1.48),
  P('ico', [.5, .42, .5], [.95, 1.0, .5], '#ffd34d', { glow: 1 }), P('ico', [.4, .34, .4], [-.85, 1.05, .1], '#ffd34d', { glow: 1 }), P('ico', [.44, .38, .44], [.25, 1.45, -.35], '#ffd34d', { glow: 1 }),
  P('ico', [.3, .24, .3], [-.3, 1.65, .25], '#ffe27a', { glow: 1 }),
  // ore cart on rails
  P('box', [1.5, .03, .1], [1.0, .03, 1.45], IRON, { r: [0, PI / 2, 0] }), P('box', [.55, .32, .4], [1.0, .32, 1.55], '#5a3e22'), P('ico', [.46, .24, .34], [1.0, .52, 1.55], '#ffd34d', { glow: 1 }),
  ...[[.76, 1.42], [1.24, 1.42], [.76, 1.68], [1.24, 1.68]].map(([x, z]) => P('cyl', [.2, .06, .2], [x, .12, z], '#2a2a2a', { r: [0, 0, PI / 2] })),
] };

// Scaffolding put up around a building while it is being raised (unit footprint, unit height; scaled per building).
export const SCAFFOLD = { h: 1, parts: [
  ...[[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]].map(([x, z]) => P('box', [.05, 1, .05], [x, .5, z], '#8a6238')),
  ...[.35, .72].flatMap(y => [P('box', [1.05, .04, .06], [0, y, .52], '#9a7244'), P('box', [1.05, .04, .06], [0, y, -.52], '#9a7244'), P('box', [.06, .04, 1.05], [.52, y, 0], '#9a7244'), P('box', [.06, .04, 1.05], [-.52, y, 0], '#9a7244')]),
  P('box', [.04, .7, .04], [0, .38, .53], '#8a6238', { r: [0, 0, .9] }), P('box', [.04, .7, .04], [.53, .38, 0], '#8a6238', { r: [.9, 0, 0] }),
  P('box', [.25, .05, .12], [.3, .37, .58], '#b08850'), P('box', [.12, .05, .25], [-.58, .74, .2], '#b08850'),
] };
// The heap of rubble a destroyed building leaves behind.
export const RUBBLE = { h: .5, parts: [
  P('ico', [.9, .35, .8], [0, .1, 0], '#4a4540'), P('ico', [.5, .3, .5], [.35, .2, .25], '#5e5850'), P('ico', [.45, .25, .5], [-.3, .15, -.25], '#3c3834'),
  P('box', [.7, .06, .08], [.05, .3, -.1], '#2a1e14', { r: [0, .6, .3] }), P('box', [.6, .06, .08], [-.1, .25, .2], '#2a1e14', { r: [0, -.9, -.25] }),
  P('ico', [.25, .15, .25], [-.4, .1, .35], '#5e5850'), P('ico', [.2, .12, .2], [.45, .08, -.35], '#4a4540'),
] };

// ---------------- critters (purely visual wildlife) ----------------
export const CRITTERS = {
  rabbit: { h: .4, piv: { head: [0, .2, .1] }, parts: [
    P('sph', [.22, .18, .28], [0, .14, 0], '#9a8a76'), P('sph', [.1, .1, .1], [0, .17, -.15], '#f2eee6'), ...both(P('box', [.05, .05, .12], [-.07, .04, .08], '#8a7a66')),
    P('sph', [.15, .14, .15], [0, .24, .14], '#a3937e', { a: 'head' }), ...both(P('box', [.04, .15, .03], [-.04, .36, .12], '#a3937e', { a: 'head', r: [-.2, 0, .15] })),
    P('box', [.03, .03, .02], [0, .24, .22], '#2a1a14', { a: 'head' }),
  ] },
  deer: { h: 1.1, piv: { head: [0, .68, .28], tail: [0, .62, -.3] }, parts: [
    P('box', [.05, .42, .06], [-.09, .21, .22], '#6a4a2a', { a: 'legL', j: 'f' }), P('box', [.05, .42, .06], [.09, .21, .22], '#6a4a2a', { a: 'legR', j: 'f' }),
    P('box', [.05, .42, .06], [-.09, .21, -.22], '#6a4a2a', { a: 'legR', j: 'b' }), P('box', [.05, .42, .06], [.09, .21, -.22], '#6a4a2a', { a: 'legL', j: 'b' }),
    P('box', [.24, .24, .6], [0, .56, 0], '#9a6a3a'), P('box', [.18, .08, .46], [0, .45, 0], '#e8dcc8'),
    P('box', [.1, .32, .1], [0, .76, .32], '#9a6a3a', { a: 'head', r: [-.45, 0, 0] }), P('box', [.13, .13, .22], [0, .92, .42], '#9a6a3a', { a: 'head' }),
    P('box', [.06, .05, .03], [0, .9, .54], '#1a1410', { a: 'head' }), ...both(P('cone', [.05, .1, .04], [-.07, 1.0, .36], '#9a6a3a', { a: 'head', r: [0, 0, .8] })),
    ...both(P('box', [.03, .28, .03], [-.06, 1.12, .38], '#d8c8a8', { a: 'head', r: [-.2, 0, .35] })), ...both(P('box', [.03, .12, .03], [-.1, 1.18, .44], '#d8c8a8', { a: 'head', r: [.6, 0, .2] })),
    P('box', [.08, .12, .05], [0, .6, -.32], '#f2eee6', { a: 'tail' }),
  ] },
  bird: { h: .2, piv: { wingL: [-.05, 0, 0], wingR: [.05, 0, 0] }, parts: [
    P('sph', [.12, .1, .22], [0, 0, 0], '#4a3e34'), P('sph', [.09, .09, .09], [0, .03, .11], '#5a4e44'), P('cone', [.03, .06, .03], [0, .03, .17], '#e0a030', { r: [PI / 2, 0, 0] }),
    P('box', [.08, .02, .1], [0, 0, -.14], '#3a3028'),
    P('box', [.28, .02, .12], [-.18, .01, 0], '#3e342c', { a: 'wingL' }), P('box', [.28, .02, .12], [.18, .01, 0], '#3e342c', { a: 'wingR' }),
  ] },
};

// ---------------- veteran ranks and hero tiers ----------------
// Extra pieces that appear as a soldier ranks up (rank 2-5) or a hero passes levels 5, 10, 15 and 20 (tiers 2-5).
// v: '>n' shows the piece from rank/tier n upwards.
function addRanks(M, orc, hero, accent) {
  const pv = pivots(M), pL = pv.armL, pR = pv.swing, trim = orc ? BONE : GOLD;
  const head = M.parts.filter(q => q.a === 'head' && !q.glow), top = Math.max(...head.map(q => q.p[1] + q.s[1] / 2)), hz = head[0].p[2];
  const body = M.parts.filter(q => !q.a && !q.v && !q.glow).sort((a, b) => b.s[0] * b.s[1] - a.s[0] * a.s[1])[0], cy = body.p[1] + body.s[1] * 0.15, cz = body.p[2] + body.s[2] / 2 + .015;
  const tipQ = [...M.parts].reverse().find(q => q.a === 'swing' && !q.glow), tip = tipQ.p;
  const add = (lvl, q) => M.parts.push({ ...q, v: '>' + lvl });
  if (!hero) {
    add(2, P('cyl', [.17, .06, .17], [pL[0], pL[1] - .12, pL[2]], T, { a: 'armL' }));
    add(2, P('box', [.13, .04, .025], [-.045, cy, cz], trim, { r: [0, 0, -.6] })); add(2, P('box', [.13, .04, .025], [.045, cy, cz], trim, { r: [0, 0, .6] }));
    add(3, P('cone', [.07, .2, .07], [pL[0], pL[1] + .08, 0], trim, { r: [0, 0, .35] })); add(3, P('cone', [.07, .2, .07], [pR[0], pR[1] + .08, 0], trim, { r: [0, 0, -.35] }));
    add(3, P('box', [.13, .04, .025], [-.045, cy - .07, cz], trim, { r: [0, 0, -.6] })); add(3, P('box', [.13, .04, .025], [.045, cy - .07, cz], trim, { r: [0, 0, .6] }));
    add(4, P('box', [.05, .17, .28], [0, top + .08, hz - .02], T, { a: 'head' })); add(4, P('cyl', [.2, .05, .2], [0, top + .005, hz], trim, { a: 'head' }));
    add(5, P('ico', [.13, .13, .13], tip, accent, { a: 'swing', glow: 1 })); add(5, P('box', [.09, .09, .03], [0, cy + .08, cz + .01], accent, { glow: 1 }));
  } else {
    add(2, P('ico', [.11, .11, .11], [pL[0], pL[1] + .1, .02], accent, { glow: 1 })); add(2, P('ico', [.11, .11, .11], [pR[0], pR[1] + .1, .02], accent, { glow: 1 }));
    if (orc) { add(3, P('cone', [.08, .34, .08], [-.17, top + .08, hz], BONE, { a: 'head', r: [0, 0, .7] })); add(3, P('cone', [.08, .34, .08], [.17, top + .08, hz], BONE, { a: 'head', r: [0, 0, -.7] })); }
    else for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; add(3, P('cone', [.06, .14, .06], [Math.sin(a) * .15, top + .07, hz + Math.cos(a) * .15], GOLD, { a: 'head' })); }
    add(3, P('cyl', [.34, .05, .34], [0, top + .01, hz], trim, { a: 'head' }));
    add(4, P('cone', [.09, .26, .09], [pL[0] * 1.05, pL[1] + .18, -.06], trim, { r: [0, 0, .4] })); add(4, P('cone', [.09, .26, .09], [pR[0] * 1.05, pR[1] + .18, -.06], trim, { r: [0, 0, -.4] }));
    add(4, P('ico', [.17, .17, .17], tip, accent, { a: 'swing', glow: 1 }));
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; add(5, P('ico', [.07, .07, .07], [Math.sin(a) * .22, top + .3, hz + Math.cos(a) * .22], accent, { a: 'head', glow: 1 })); }
  }
}
addRanks(footman, 0, 0, '#ffd34d'); addRanks(archer, 0, 0, '#ffd34d'); addRanks(priest, 0, 0, '#ffd34d'); addRanks(brute, 1, 0, '#ff6a2a'); addRanks(spearman, 1, 0, '#ff6a2a'); addRanks(mender, 1, 0, '#ff6a2a');
addRanks(warden, 0, 1, '#7fe0ff'); addRanks(sage, 0, 1, '#ffe27a'); addRanks(reaver, 1, 1, '#ff3a2a'); addRanks(seer, 1, 1, GREEN);

export const MODELS = { worker, footman, archer, priest, warden, sage, gatherer, brute, spearman, mender, reaver, seer, ashwolf, spiritwolf, hexer, stonehide,
  hall, barracks, farm, tower, forge, lodge, warcamp, burrow, spire, bonecraft, mine };
// How many of each can be drawn at once (all players together). Only the part in use is sent to the GPU each frame.
export const CAP = { worker: 800, footman: 600, archer: 600, priest: 400, gatherer: 800, brute: 600, spearman: 600, mender: 400, warden: 8, sage: 8, reaver: 8, seer: 8, hall: 24, barracks: 32, farm: 72, tower: 40, forge: 16,
  lodge: 24, warcamp: 32, burrow: 72, spire: 40, bonecraft: 16, mine: 24, ashwolf: 60, hexer: 60, stonehide: 24, spiritwolf: 48 };
// Which axis each animation turns about.
export const AXIS = { legL: 'x', legR: 'x', armL: 'x', swing: 'x', jaw: 'x', head: 'y', tail: 'y', flag: 'y', spin: 'y', mill: 'z', wingL: 'z', wingR: 'z', bob: 't', sway: 'z', hammer: 'x', pump: 'x', cape: 'x' };

// Pivot for each animation group: explicit, or from the first part of the group.
export function pivots(M) {
  const out = {};
  for (const q of M.parts) {
    if (!q.a) continue; const key = q.a + q.j; if (out[key]) continue;
    const ex = M.piv && (M.piv[key] || M.piv[q.a]); if (ex) { out[key] = ex; continue; }
    const [x, y, z] = q.p, [sx, sy, sz] = q.s;
    out[key] = q.a === 'head' ? [x, y - sy / 2, z] : q.a === 'tail' ? [x, y, z + sz / 2] : q.a === 'flag' ? [x - sx / 2, y, z]
      : q.a === 'jaw' ? [x, y + sy / 2, z - sz / 2] : q.a === 'wingL' ? [x + sx / 2, y, z] : q.a === 'wingR' ? [x - sx / 2, y, z]
      : ['spin', 'mill', 'bob'].includes(q.a) ? [x, y, z] : [x, y + sy / 2, z];
  }
  return out;
}
