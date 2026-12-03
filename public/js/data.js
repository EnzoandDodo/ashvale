// Shared game data: factions, kinds, abilities, tiles, encoding helpers, map format, default map.
export const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64I = {};
for (let i = 0; i < 64; i++) B64I[B64[i]] = i;
export const enc1 = n => B64[n & 63];
export const enc2 = n => B64[(n >> 6) & 63] + B64[n & 63];
export const dec1 = (s, i) => B64I[s[i]] ?? 0;
export const dec2 = (s, i) => ((B64I[s[i]] ?? 0) << 6) | (B64I[s[i + 1]] ?? 0);

export const TILE = { GRASS: 0, DIRT: 1, ROAD: 2, WATER: 3, ROCK: 4 };
export const TILES = [
  { name: 'Grass', col: '#4f7a2c', h: 0, walk: true },
  { name: 'Dirt', col: '#7a5b36', h: 0, walk: true },
  { name: 'Cobble', col: '#8a8476', h: 0.03, walk: true },
  { name: 'Water', col: '#1d4a5a', h: -0.9, walk: false },
  { name: 'Rock', col: '#6b665c', h: 1.7, walk: false },
];

// owners: 0-3 players, 4 = neutral passive (gold mines), 5 = neutral hostile (creeps)
export const TEAM_COLORS = ['#d8402f', '#2f6fd8', '#22a59a', '#8e4fd1', '#c9b26b', '#8c8c8c'];
export const SLOT_NAMES = ['Red', 'Blue', 'Teal', 'Violet'];
export const CREEP = 5, NEUTRAL = 4;

export const FACTIONS = [
  { id: 'crown', name: 'Ashvale Crown', hall: 'hall', barracks: 'barracks', farm: 'farm', tower: 'tower', forge: 'forge', worker: 'worker', melee: 'footman', ranged: 'archer', healer: 'priest', heroes: ['warden', 'sage'] },
  { id: 'thorn', name: 'Thornwild Clans', hall: 'lodge', barracks: 'warcamp', farm: 'burrow', tower: 'spire', forge: 'bonecraft', worker: 'gatherer', melee: 'brute', ranged: 'spearman', healer: 'mender', heroes: ['reaver', 'seer'] },
];
FACTIONS.forEach(f => { f.build = [f.hall, f.barracks, f.farm, f.tower, f.forge]; });
export const HEROES = ['warden', 'sage', 'reaver', 'seer'];
export const heroFac = id => Math.max(0, FACTIONS.findIndex(f => f.heroes.includes(id)));
export const randomHero = () => HEROES[Math.floor(Math.random() * HEROES.length)];

// b: building, u: unit. Costs are [gold, lumber]. bt = build/train seconds. role drives UI and AI.
export const KINDS = [
  // ---- Ashvale Crown ----
  { id: 'hall', role: 'hall', name: 'Town Hall', b: 1, size: 3, hp: 1500, armor: 5, cost: [300, 150], bt: 45, food: 10, trains: ['worker'], drop: 1, sight: 10, desc: 'Trains workers. Workers drop gold and lumber here. +10 food.' },
  { id: 'barracks', role: 'barracks', name: 'Barracks', b: 1, size: 3, hp: 1000, armor: 5, cost: [160, 60], bt: 28, trains: ['footman', 'archer', 'priest'], sight: 7, desc: 'Trains Footmen, Archers and Priests.' },
  { id: 'farm', role: 'farm', name: 'Farm', b: 1, size: 2, hp: 500, armor: 3, cost: [80, 20], bt: 16, food: 15, sight: 6, desc: 'Raises your food limit by 15.' },
  { id: 'tower', role: 'tower', name: 'Guard Tower', b: 1, size: 2, hp: 550, armor: 5, cost: [70, 80], bt: 22, dmg: 14, range: 7, cd: 1.1, proj: 1, sight: 10, desc: 'Shoots nearby enemies.' },
  { id: 'forge', role: 'forge', name: 'Forge', b: 1, size: 2, hp: 650, armor: 5, cost: [140, 80], bt: 25, research: 1, sight: 6, desc: 'Researches weapon and armor upgrades for soldiers, and healing for healers.' },
  { id: 'worker', role: 'worker', worker: 1, name: 'Worker', u: 1, r: 0.33, hp: 220, armor: 0, spd: 2.7, dmg: 5, range: 0.45, cd: 1.3, cost: [75, 0], food: 1, bt: 10, sight: 7, xp: 15, desc: 'Gathers gold and lumber, and builds.' },
  { id: 'footman', role: 'melee', name: 'Footman', u: 1, r: 0.4, hp: 420, armor: 2, spd: 2.6, dmg: 12, range: 0.45, cd: 1.2, cost: [135, 0], food: 2, bt: 14, sight: 7, xp: 30, desc: 'Sturdy melee soldier.' },
  { id: 'archer', role: 'ranged', name: 'Archer', u: 1, r: 0.36, hp: 300, armor: 0, spd: 2.8, dmg: 16, range: 5.5, cd: 1.5, proj: 1, cost: [130, 10], food: 2, bt: 15, sight: 8, xp: 30, desc: 'Ranged attacker.' },
  // ---- Thornwild Clans ----
  { id: 'lodge', role: 'hall', name: 'Great Lodge', b: 1, size: 3, hp: 1600, armor: 4, cost: [300, 150], bt: 45, food: 10, trains: ['gatherer'], drop: 1, sight: 10, desc: 'Trains gatherers. Resources are dropped here. +10 food.' },
  { id: 'warcamp', role: 'barracks', name: 'War Camp', b: 1, size: 3, hp: 1100, armor: 4, cost: [170, 50], bt: 28, trains: ['brute', 'spearman', 'mender'], sight: 7, desc: 'Trains Brutes, Spearthrowers and Grove Menders.' },
  { id: 'burrow', role: 'farm', name: 'Burrow', b: 1, size: 2, hp: 550, armor: 3, cost: [90, 20], bt: 16, food: 15, sight: 6, desc: 'Raises your food limit by 15.' },
  { id: 'spire', role: 'tower', name: 'Thorn Spire', b: 1, size: 2, hp: 520, armor: 4, cost: [80, 70], bt: 22, dmg: 16, range: 6.5, cd: 1.3, proj: 1, sight: 10, desc: 'Hurls thorns at nearby enemies.' },
  { id: 'bonecraft', role: 'forge', name: 'Bonecraft Hut', b: 1, size: 2, hp: 650, armor: 4, cost: [140, 80], bt: 25, research: 1, sight: 6, desc: 'Researches weapon and armor upgrades for warriors, and healing for healers.' },
  { id: 'gatherer', role: 'worker', worker: 1, name: 'Gatherer', u: 1, r: 0.34, hp: 240, armor: 0, spd: 2.7, dmg: 6, range: 0.45, cd: 1.3, cost: [75, 0], food: 1, bt: 10, sight: 7, xp: 15, desc: 'Gathers gold and lumber, and builds.' },
  { id: 'brute', role: 'melee', name: 'Brute', u: 1, r: 0.44, hp: 500, armor: 1, spd: 2.6, dmg: 13, range: 0.45, cd: 1.3, cost: [140, 0], food: 2, bt: 15, sight: 7, xp: 30, desc: 'Tough melee warrior with a heavy club.' },
  { id: 'spearman', role: 'ranged', name: 'Spearthrower', u: 1, r: 0.38, hp: 320, armor: 0, spd: 2.7, dmg: 19, range: 5, cd: 1.7, proj: 1, cost: [135, 20], food: 2, bt: 16, sight: 8, xp: 30, desc: 'Throws spears from range.' },
  // ---- neutral ----
  { id: 'mine', role: 'mine', name: 'Gold Mine', b: 1, size: 3, hp: 2000, armor: 9, neutral: 1, sight: 0, desc: 'Send workers here to mine gold.' },
  // ---- heroes ----
  { id: 'warden', role: 'hero', hero: 1, name: 'Warden', u: 1, r: 0.5, hp: 820, mana: 240, armor: 4, spd: 2.9, dmg: 30, range: 0.5, cd: 1.5, food: 0, sight: 10, xp: 100, abil: ['clap', 'bulwark', 'rally'], desc: 'Armored champion of the Crown.' },
  { id: 'sage', role: 'hero', hero: 1, name: 'Lumen Sage', u: 1, r: 0.45, hp: 660, mana: 320, armor: 2, spd: 2.9, dmg: 25, range: 5.5, cd: 1.6, proj: 1, food: 0, sight: 10, xp: 100, abil: ['mend', 'haste', 'sunburst'], desc: 'Healer and caster of the Crown.' },
  { id: 'reaver', role: 'hero', hero: 1, name: 'Bloodreaver', u: 1, r: 0.5, hp: 780, mana: 220, armor: 3, spd: 3.1, dmg: 32, range: 0.5, cd: 1.35, food: 0, sight: 10, xp: 100, abil: ['whirl', 'dread', 'frenzy'], desc: 'Axe-wielding warlord of the clans.' },
  { id: 'seer', role: 'hero', hero: 1, name: 'Thornseer', u: 1, r: 0.45, hp: 640, mana: 320, armor: 2, spd: 2.9, dmg: 24, range: 5.5, cd: 1.6, proj: 1, food: 0, sight: 10, xp: 100, abil: ['snare', 'curse', 'wolves', 'renew'], desc: 'Shaman who commands brambles and spirits.' },
  // ---- creeps and summons ----
  { id: 'ashwolf', role: 'creep', creep: 1, name: 'Ashwolf', u: 1, r: 0.4, hp: 300, armor: 1, spd: 3.2, dmg: 11, range: 0.45, cd: 1.1, sight: 6, xp: 40, bounty: 14 },
  { id: 'hexer', role: 'creep', creep: 1, name: 'Hollow Hexer', u: 1, r: 0.36, hp: 260, armor: 0, spd: 2.6, dmg: 15, range: 5, cd: 1.7, proj: 1, sight: 6, xp: 50, bounty: 18 },
  { id: 'stonehide', role: 'creep', creep: 1, name: 'Stonehide', u: 1, r: 0.62, hp: 760, armor: 3, spd: 2.3, dmg: 26, range: 0.5, cd: 1.8, sight: 6, xp: 90, bounty: 32 },
  { id: 'spiritwolf', role: 'summon', summon: 1, name: 'Spirit Wolf', u: 1, r: 0.4, hp: 320, armor: 1, spd: 3.3, dmg: 13, range: 0.45, cd: 1.1, food: 0, sight: 7, xp: 20, desc: 'Summoned. Fades after a while.' },
  // ---- research (never spawned) ----
  { id: 'upw1', research: 'w', lvl: 1, name: 'Weapons I', cost: [100, 50], bt: 30, desc: '+2 attack for your soldiers.' },
  { id: 'upw2', research: 'w', lvl: 2, name: 'Weapons II', cost: [175, 100], bt: 40, desc: '+2 more attack for your soldiers.' },
  { id: 'upa1', research: 'a', lvl: 1, name: 'Armor I', cost: [100, 50], bt: 30, desc: '+2 armor for your soldiers.' },
  { id: 'upa2', research: 'a', lvl: 2, name: 'Armor II', cost: [175, 100], bt: 40, desc: '+2 more armor for your soldiers.' },
  // ---- added later (kept at the end so earlier kinds keep their numbers) ----
  // Priest: a little weaker than the Archer, and heals the most hurt ally nearby every few seconds by itself.
  { id: 'priest', role: 'healer', name: 'Priest', u: 1, r: 0.36, hp: 260, armor: 0, spd: 2.7, dmg: 10, range: 5, cd: 1.7, proj: 1, cost: [140, 30], food: 2, bt: 18, sight: 8, xp: 30,
    heal: 25, hcd: 2.5, hrange: 5.5, desc: 'Heals the most hurt ally nearby every few seconds. Weak ranged attack.' },
  // Grove Mender: the Thornwild healer, a little weaker than the Spearthrower, heals like the Priest.
  { id: 'mender', role: 'healer', name: 'Grove Mender', u: 1, r: 0.37, hp: 280, armor: 0, spd: 2.6, dmg: 12, range: 4.5, cd: 1.8, proj: 1, cost: [145, 30], food: 2, bt: 18, sight: 8, xp: 30,
    heal: 25, hcd: 2.5, hrange: 5.5, desc: 'Heals the most hurt ally nearby every few seconds. Weak ranged attack.' },
  // Weapons and Armor III-V (I and II are above): every research track goes up to level 5.
  ...['w', 'a'].flatMap(t => [[250, 150, 50], [325, 200, 60], [400, 250, 70]].map(([g, l, bt], i) => ({ id: 'up' + t + (i + 3), research: t, lvl: i + 3,
    name: (t === 'w' ? 'Weapons ' : 'Armor ') + ['III', 'IV', 'V'][i], cost: [g, l], bt, desc: t === 'w' ? '+2 more attack for your soldiers.' : '+2 more armor for your soldiers.' }))),
  // Healing research (5 levels, at the Forge / Bonecraft Hut): each level makes Priests and Grove Menders heal more and reach a little further.
  ...[[100, 50, 30], [150, 75, 35], [200, 100, 40], [250, 125, 45], [300, 150, 50]].map(([g, l, bt], i) => ({ id: 'uph' + (i + 1), research: 'h', lvl: i + 1, name: 'Healing ' + ['I', 'II', 'III', 'IV', 'V'][i], cost: [g, l], bt,
    desc: i ? '+6 more healing and +0.25 healing range for your healers.' : '+6 healing and +0.25 healing range for your healers.' })),
];
export const KI = {};
KINDS.forEach((k, i) => { k.i = i; KI[k.id] = k; });
export const upgradable = k => k.role === 'melee' || k.role === 'ranged' || k.role === 'healer'; // weapons and armor research reach every soldier type, healers included

export const ABIL = {
  clap: { name: 'Stormclap', tgt: 'none', mana: 70, cd: 8, radius: 3.2, dmg: 70, per: 15, icon: 'clap', desc: 'Damages nearby enemies and slows them for 3 s.' },
  rally: { name: 'Rallying Cry', tgt: 'none', lvl: 3, mana: 60, cd: 20, radius: 7, dur: 10, icon: 'rally2', desc: 'Nearby allies deal 25% more damage and gain 3 armor for 10 s.' },
  mend: { name: 'Mend', tgt: 'none', mana: 60, cd: 6, radius: 4.5, heal: 150, per: 35, icon: 'mend', desc: 'Heals the Sage and nearby allied units.' },
  sunburst: { name: 'Sunburst', tgt: 'point', lvl: 3, mana: 90, cd: 10, range: 8, radius: 2.6, dmg: 130, per: 25, icon: 'sun', desc: 'Calls down light on a spot, damaging enemies there.' },
  whirl: { name: 'Whirling Axes', tgt: 'none', mana: 65, cd: 7, radius: 3, dmg: 85, per: 18, icon: 'whirl', desc: 'Spins and strikes every enemy nearby.' },
  frenzy: { name: 'Frenzy', tgt: 'none', lvl: 3, mana: 50, cd: 18, dur: 8, icon: 'frenzy', desc: '60% faster attacks and 20% faster movement for 8 s.' },
  snare: { name: 'Bramble Snare', tgt: 'point', mana: 70, cd: 9, range: 8, radius: 2.6, dmg: 40, per: 10, dur: 3, icon: 'snare', desc: 'Roots enemies in an area in place for 3 s.' },
  renew: { name: 'Wild Renewal', tgt: 'none', mana: 70, cd: 9, radius: 5, heal: 120, per: 30, icon: 'renew', desc: 'Heals the Thornseer and nearby allied units.' },
  wolves: { name: 'Spirit Wolves', tgt: 'none', lvl: 3, mana: 100, cd: 30, dur: 35, icon: 'wolves', desc: 'Summons two spirit wolves for 35 s.' },
  // Buffs and debuffs (unlock at hero level 2)
  bulwark: { name: 'Bulwark', tgt: 'none', lvl: 2, mana: 70, cd: 22, radius: 6, dur: 8, icon: 'bulwark', desc: 'Buff: nearby allies take 35% less damage for 8 s.' },
  haste: { name: 'Blessing of Haste', tgt: 'none', lvl: 2, mana: 80, cd: 24, radius: 6, dur: 10, icon: 'haste', desc: 'Buff: nearby allies attack 40% faster and move 25% faster for 10 s.' },
  dread: { name: 'Dread Howl', tgt: 'none', lvl: 2, mana: 70, cd: 20, radius: 5.5, dur: 8, icon: 'dread', desc: 'Debuff: nearby enemies deal 35% less damage and lose 3 armor for 8 s.' },
  curse: { name: 'Withering Curse', tgt: 'point', lvl: 2, mana: 80, cd: 20, range: 8, radius: 3, dur: 8, icon: 'curse', desc: 'Debuff: enemies in an area take 30% more damage and are slowed for 8 s.' },
};
// Heroes climb to level 20: each level needs 50 more experience than the one before (100, 250, 450, 700, ... 10450).
export const HERO_MAX = 20;
export const HERO_XP = Array.from({ length: HERO_MAX }, (_, n) => 25 * n * (n + 3));
// Soldiers earn veteran ranks 1-5 from kills: each rank +12% health, +10% damage, +1 armour at ranks 3 and 5.
export const VET_XP = [0, 60, 150, 280, 450];
// Healing done by one heal and how far a healer reaches, after Healing research (h levels) and its veteran rank.
export const HEAL_UP = 6, HRANGE_UP = 0.25;
export const healAmt = (k, h, rank) => Math.round((k.heal + (h || 0) * HEAL_UP) * (1 + 0.1 * ((rank || 1) - 1)));
export const healRange = (k, h) => k.hrange + (h || 0) * HRANGE_UP;
export const canRank = k => !!(k.u && !k.hero && !k.worker && !k.creep && !k.summon);
export const maxHpOf = (k, ex) => k.hero ? heroMaxHp(k, ex || 1) : canRank(k) && ex > 1 ? Math.round(k.hp * (1 + 0.12 * (ex - 1))) : k.hp;
export const heroMaxHp = (k, lvl) => k.hp + 110 * ((lvl || 1) - 1);
export const heroMaxMana = (k, lvl) => (k.mana || 0) + 30 * ((lvl || 1) - 1);
export const heroDmg = (k, lvl) => k.dmg + 4 * ((lvl || 1) - 1);
// Buff/debuff bits sent with snapshots (sparse map id -> bits)
export const BUFF = { rally: 1, frenzy: 2, slow: 4, root: 8, guard: 16, haste: 32, weak: 64, curse: 128, heal: 256 };
// What a unit is doing, packed with its state in snapshots
export const JOB = { idle: 0, move: 1, amove: 2, fight: 3, gold: 4, lumber: 5, build: 6, cast: 7 };
// Computer difficulty: income and build speed multipliers, starting resources, how often it thinks, when it attacks.
export const DIFFS = [
  { id: 'easy', name: 'Easy', desc: 'Computers gather 30% slower, build slower, attack late and fight simply.', smart: 0, inc: 0.7, spd: 0.8, g: 400, l: 150, think: 30, first: 330, gap: 110, base: 7, workers: 9, barracks: 1 },
  { id: 'normal', name: 'Normal', desc: 'A fair fight. Computers scout, hunt monsters, counter your army and pull back a hurt hero.', smart: 1, inc: 1, spd: 1, g: 500, l: 200, think: 20, first: 210, gap: 70, base: 5, workers: 12, barracks: 3 },
  { id: 'hard', name: 'Hard', desc: 'Computers gather 35% faster, build 25% faster and play sharp: focus fire, kiting archers, retreats.', smart: 2, inc: 1.35, spd: 1.25, g: 700, l: 300, think: 15, first: 160, gap: 55, base: 5, workers: 14, barracks: 3 },
  { id: 'insane', name: 'Insane', desc: 'Computers gather 80% faster, build 50% faster, react fastest and attack early and often.', smart: 3, inc: 1.8, spd: 1.5, g: 1000, l: 500, think: 10, first: 120, gap: 45, base: 4, workers: 16, barracks: 4 },
];
export const START_GOLD = [300, 500, 1000, 2000, 5000, 10000];
export const START_LUMBER = [100, 200, 500, 1000, 2500, 5000];
export const CAMPS = [null, ['ashwolf', 'ashwolf'], ['ashwolf', 'hexer', 'ashwolf'], ['stonehide', 'hexer', 'hexer']];

// ---------- Per-map object data ----------
// A map may change the numbers of any unit, building, hero, creep, research or ability. Only fields the
// object already has can be changed, each within limits (hit points stay under what snapshots can carry).
// rules = { k: { footman: { hp: 500, gold: 120 } }, a: { clap: { mana: 60 } } }
export const KFIELDS = {
  hp: [1, 4000, 1], mana: [0, 1000, 10], armor: [0, 30, 1], dmg: [0, 500, 1], range: [0.3, 12, 0.1], cd: [0.2, 10, 0.05],
  spd: [0.5, 6, 0.1], sight: [0, 16, 1], gold: [0, 2000, 5], lumber: [0, 2000, 5], bt: [1, 300, 1], food: [0, 50, 1],
  xp: [0, 500, 5], bounty: [0, 500, 1], heal: [0, 300, 1], hcd: [0.5, 20, 0.1], hrange: [1, 10, 0.5],
};
export const AFIELDS = { mana: [0, 500, 5], cd: [0.5, 120, 0.5], dmg: [0, 1000, 5], heal: [0, 1000, 5], per: [0, 200, 1], radius: [0.5, 12, 0.1], range: [1, 16, 0.5], dur: [0.5, 60, 0.5] };
export const MINE_GOLD = 6000; // default gold in a mine; snapshots carry up to 6300
const BASE_K = KINDS.map(k => ({ ...k, cost: k.cost && [...k.cost] }));
const BASE_A = Object.fromEntries(Object.entries(ABIL).map(([id, a]) => [id, { ...a }]));
export const kField = (k, f) => f === 'gold' ? (k.cost ? k.cost[0] : undefined) : f === 'lumber' ? (k.cost ? k.cost[1] : undefined) : k[f];
export const baseKind = id => BASE_K[KI[id].i];
export const baseAbil = id => BASE_A[id];
// Fields of a kind / ability that a map may change, with [min, max, step].
export function kindFields(id) {
  const b = baseKind(id), out = {};
  for (const [f, lim] of Object.entries(KFIELDS)) {
    if (kField(b, f) === undefined) continue;
    let max = lim[1];
    if (f === 'hp') max = b.hero ? 2000 : canRank(b) ? 2700 : 4000; // hero levels and veteran ranks add hit points
    out[f] = [lim[0], max, lim[2]];
  }
  return out;
}
export function abilFields(id) { const b = baseAbil(id), out = {}; for (const [f, lim] of Object.entries(AFIELDS)) if (b[f] !== undefined) out[f] = lim; return out; }
const snapTo = (v, [min, max, step]) => { v = Math.min(max, Math.max(min, +v)); return Math.round(Math.round(v / step) * step * 100) / 100; };
// Clean untrusted rules: unknown objects or fields and values equal to the default are dropped.
export function cleanRules(r) {
  const out = { k: {}, a: {} };
  if (!r || typeof r !== 'object') return out;
  for (const [kind, src, fieldsOf, base] of [['k', r.k, kindFields, f => id => kField(baseKind(id), f)], ['a', r.a, abilFields, f => id => baseAbil(id)[f]]]) {
    if (!src || typeof src !== 'object') continue;
    for (const id of Object.keys(src)) {
      if (kind === 'k' ? !KI[id] : !BASE_A[id]) continue;
      const fl = fieldsOf(id), o = {};
      for (const f of Object.keys(src[id] || {})) { const v = +src[id][f]; if (!fl[f] || !Number.isFinite(v)) continue; const c = snapTo(v, fl[f]); if (c !== base(f)(id)) o[f] = c; }
      if (Object.keys(o).length) out[kind][id] = o;
    }
  }
  return out;
}
export const hasRules = r => !!r && (Object.keys(r.k || {}).length > 0 || Object.keys(r.a || {}).length > 0);
// Put the game's object data back to the defaults, then apply a map's changes. Called when a game starts.
export function applyRules(r) {
  KINDS.forEach((k, i) => { const b = BASE_K[i]; for (const f of Object.keys(KFIELDS)) if (f !== 'gold' && f !== 'lumber') { if (b[f] === undefined) delete k[f]; else k[f] = b[f]; } k.cost = b.cost && [...b.cost]; });
  for (const id of Object.keys(ABIL)) Object.assign(ABIL[id], BASE_A[id]);
  const c = cleanRules(r);
  for (const [id, o] of Object.entries(c.k)) { const k = KI[id]; for (const [f, v] of Object.entries(o)) { if (f === 'gold') k.cost[0] = v; else if (f === 'lumber') k.cost[1] = v; else k[f] = v; } }
  for (const [id, o] of Object.entries(c.a)) Object.assign(ABIL[id], o);
}
const encRules = r => { const c = cleanRules(r), out = []; for (const [p, src] of [['', c.k], ['@', c.a]]) for (const [id, o] of Object.entries(src)) for (const [f, v] of Object.entries(o)) out.push(`${p}${id}.${f}=${v}`); return out.join(';'); };
const decRules = s => {
  const r = { k: {}, a: {} };
  for (const part of String(s || '').split(';').slice(0, 600)) {
    const m = part.match(/^(@?)([a-z0-9]{1,16})\.([a-z]{1,8})=(-?[0-9]{1,5}(?:\.[0-9]{1,2})?)$/); if (!m) continue;
    const src = m[1] ? r.a : r.k; (src[m[2]] = src[m[2]] || {})[m[3]] = +m[4];
  }
  return cleanRules(r);
};

// ---------- Map format ----------
// { name, w, h, tiles: Uint8Array, trees: Set<tileIndex>, mines: [[x,y,gold]], starts: [[x,y]], camps: [[x,y,level]], rules }
export function blankMap(size = 48, name = 'Untitled') {
  const w = size, h = size, tiles = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) tiles[y * w + x] = TILE.ROCK;
  return { name, w, h, tiles, trees: new Set(), mines: [], starts: [], camps: [], rules: { k: {}, a: {} } };
}
export function cloneMap(m) {
  return { name: m.name, w: m.w, h: m.h, tiles: new Uint8Array(m.tiles), trees: new Set(m.trees),
    mines: m.mines.map(a => [...a]), starts: m.starts.map(a => [...a]), camps: (m.camps || []).map(a => [...a]), rules: cleanRules(m.rules) };
}
const cleanName = s => String(s || 'Untitled').replace(/[|\u0000-\u001f]/g, '').slice(0, 32) || 'Untitled';

export function encodeMap(m) {
  let rle = '';
  for (let i = 0; i < m.tiles.length;) {
    const t = m.tiles[i]; let n = 1;
    while (i + n < m.tiles.length && m.tiles[i + n] === t && n < 64) n++;
    rle += t + B64[n - 1]; i += n;
  }
  const trees = [...m.trees].sort((a, b) => a - b).map(enc2).join('');
  const pts = a => a.map(([x, y]) => enc1(x) + enc1(y)).join('');
  const camps = (m.camps || []).map(([x, y, l]) => enc1(x) + enc1(y) + Math.max(1, Math.min(3, l))).join('');
  const base = [cleanName(m.name), m.w, m.h, rle, trees, pts(m.mines), pts(m.starts), camps];
  // A3 adds gold per mine and object data; maps without them stay A2 so their codes don't change.
  const gold = m.mines.map(a => mineGold(a)), rules = encRules(m.rules);
  if (rules || gold.some(g => g !== MINE_GOLD)) return ['A3', ...base, gold.map(g => enc1(g / 100)).join(''), rules].join('|');
  return ['A2', ...base].join('|');
}
export const mineGold = a => a[2] >= 100 ? Math.min(6300, Math.round(a[2] / 100) * 100) : MINE_GOLD;
// Untrusted input: validate everything, return null on failure. Accepts A1 (no camps), A2 and A3.
export function decodeMap(code) {
  try {
    const p = String(code).trim().split('|');
    if (!((p[0] === 'A1' && p.length === 8) || (p[0] === 'A2' && p.length === 9) || (p[0] === 'A3' && p.length === 11))) return null;
    const w = +p[2], h = +p[3];
    if (![32, 48, 64].includes(w) || w !== h) return null;
    const tiles = new Uint8Array(w * h);
    let i = 0;
    for (let j = 0; j + 1 < p[4].length; j += 2) {
      const t = +p[4][j], n = dec1(p[4], j + 1) + 1;
      if (!(t >= 0 && t <= 4)) return null;
      for (let k = 0; k < n && i < tiles.length; k++) tiles[i++] = t;
    }
    if (i !== tiles.length) return null;
    const trees = new Set();
    for (let j = 0; j + 1 < p[5].length; j += 2) { const t = dec2(p[5], j); if (t < w * h && TILES[tiles[t]].walk) trees.add(t); }
    const pts = s => { const a = []; for (let j = 0; j + 1 < s.length; j += 2) a.push([dec1(s, j) % w, dec1(s, j + 1) % h]); return a; };
    const camps = [];
    if (p[8]) for (let j = 0; j + 2 < p[8].length + 0 && camps.length < 24; j += 3) { const l = +p[8][j + 2]; if (l >= 1 && l <= 3) camps.push([dec1(p[8], j) % w, dec1(p[8], j + 1) % h, l]); }
    const mines = pts(p[6]).slice(0, 16).map(([x, y], j) => { const g = p[0] === 'A3' ? dec1(p[9], j) * 100 : 0; return [x, y, g >= 100 ? g : MINE_GOLD]; });
    return { name: cleanName(p[1]), w, h, tiles, trees, mines, starts: pts(p[7]).slice(0, 4), camps, rules: p[0] === 'A3' ? decRules(p[10]) : { k: {}, a: {} } };
  } catch { return null; }
}

// Tiles covered by a building of `size` placed at tile (tx,ty).
export function footprint(size, tx, ty) {
  const x0 = tx - Math.floor(size / 2), y0 = ty - Math.floor(size / 2);
  return { x0, y0, x1: x0 + size - 1, y1: y0 + size - 1, cx: x0 + size / 2, cz: y0 + size / 2 };
}
export function validateMap(m) {
  const issues = [];
  if (m.starts.length < 2) issues.push('Place at least 2 start locations.');
  if (m.mines.length < 1) issues.push('Place at least 1 gold mine.');
  return issues;
}

// ---------- Built-in maps ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noise(w, h, cell, r) {
  const gw = Math.ceil(w / cell) + 2, g = Array.from({ length: gw * gw }, r);
  return (x, y) => {
    const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const s = v => v * v * (3 - 2 * v), a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
    return (a + (b - a) * s(tx)) + ((c + (d - c) * s(tx)) - (a + (b - a) * s(tx))) * s(ty);
  };
}
// Built-in maps share one generator: roads between the given points, ponds, mines, camps and starts,
// then forest and rock from seeded noise, kept clear around bases, mines, roads and camps.
function buildMap({ size, name, seed, starts, mines, camps, ponds, roads, clear = 8.5 }) {
  const m = blankMap(size, name), { w, h, tiles } = m, r = rng(seed);
  const n1 = noise(w, h, 7, r), n2 = noise(w, h, 5, r), n3 = noise(w, h, 9, r);
  m.starts = starts; m.mines = mines; m.camps = camps;
  const segDist = (x, y, [ax, ay, bx, by]) => {
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, rd = Math.min(...roads.map(s => segDist(x, y, s)));
    const nearStart = Math.min(...m.starts.map(([sx, sy]) => Math.hypot(x - sx, y - sy)));
    const nearMine = Math.min(...m.mines.map(([sx, sy]) => Math.max(Math.abs(x - sx), Math.abs(y - sy))));
    const nearCamp = Math.min(...m.camps.map(([sx, sy]) => Math.hypot(x - sx, y - sy)));
    const pond = Math.min(...ponds.map(([px, py]) => Math.hypot(x - px, y - py)));
    if (n2(x, y) > 0.62) tiles[i] = 1;
    if (rd < 1.3) tiles[i] = 2;
    if (pond < 2.8) { tiles[i] = 3; continue; }
    const ok = nearStart < clear || nearMine < 3 || rd < 2.6 || pond < 4 || nearCamp < 2.6;
    if (!ok && n3(x, y) > 0.74) { tiles[i] = 4; continue; }
    if (!ok && (n1(x, y) > 0.5 || r() < 0.04)) m.trees.add(i);
    if (nearStart > 4 && nearStart < clear + 0.5 && rd > 2.6 && nearMine >= 3 && (x < 6 || y < 6 || x > w - 7 || y > h - 7)) m.trees.add(i);
  }
  return m;
}

// ---------- Default map: "Ashvale Crossing" (64x64, 4 players) ----------
export function defaultMap() {
  return buildMap({ size: 64, name: 'Ashvale Crossing', seed: 11,
    starts: [[11, 11], [52, 11], [11, 52], [52, 52]],
    mines: [[19, 5], [44, 5], [19, 58], [44, 58], [32, 32], [5, 32], [58, 32], [32, 9], [32, 54]],
    camps: [[9, 32, 2], [54, 32, 2], [32, 13, 2], [32, 50, 2], [32, 36, 3], [19, 19, 1], [44, 19, 1], [19, 44, 1], [44, 44, 1]],
    ponds: [[32, 21], [32, 43], [21, 32], [43, 32]],
    roads: [[11, 11, 32, 32], [52, 11, 32, 32], [11, 52, 32, 32], [52, 52, 32, 32], [11, 11, 52, 11], [11, 52, 52, 52], [11, 11, 11, 52], [52, 11, 52, 52]] });
}
// "Ember Glade" (32x32, 2 players): a quick duel across one glade, a contested mine in the middle.
export function emberGlade() {
  return buildMap({ size: 32, name: 'Ember Glade', seed: 23, clear: 6.5,
    starts: [[7, 7], [24, 24]],
    mines: [[13, 3], [18, 28], [4, 23], [27, 8], [16, 16]],
    camps: [[22, 10, 1], [9, 21, 1], [12, 19, 2], [19, 12, 2]],
    ponds: [[22, 4], [9, 27]],
    roads: [[7, 7, 24, 24], [7, 7, 4, 23], [24, 24, 27, 8], [7, 7, 27, 8], [24, 24, 4, 23]] });
}
// "Four Corners" (48x48, 4 players): a base in each corner, ponds between neighbours, a guarded mine at the centre.
export function fourCorners() {
  return buildMap({ size: 48, name: 'Four Corners', seed: 37, clear: 7.5,
    starts: [[9, 9], [38, 9], [9, 38], [38, 38]],
    mines: [[16, 3], [31, 3], [16, 44], [31, 44], [3, 23], [44, 23], [23, 23]],
    camps: [[23, 15, 1], [23, 32, 1], [12, 23, 2], [35, 23, 2], [23, 28, 3]],
    ponds: [[23, 9], [23, 38]],
    roads: [[9, 9, 23, 23], [38, 9, 23, 23], [9, 38, 23, 23], [38, 38, 23, 23], [9, 9, 38, 9], [9, 38, 38, 38], [9, 9, 9, 38], [38, 9, 38, 38]] });
}
// Every built-in map; the first is the default choice in menus.
export const BUILTIN_MAPS = [defaultMap, fourCorners, emberGlade];
