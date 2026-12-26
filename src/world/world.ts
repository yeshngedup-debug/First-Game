import * as THREE from 'three';
import { clamp, hash2, lerp, Rng, smooth, TAU } from '../core/math';
import { BOSSES } from '../data/content';
import { barred } from '../data/sects';
import { footing, giantSword, GLOW, hall, house, HOUSES, lampPost, ROOM, RUIN_PAL, SECT_PAL, shrine, Site, VILLAGE_PAL, WARM, type Lamp, type HouseKind, type Platform, type Solid } from './architecture';
import { Flora, type TreeKind } from './flora';
import { painted, picture } from './press';
import { loadShapes, loadSheet } from './sheets';
import { backdrop } from './backdrop';
import { hire } from './crew';
import { makeFalls, spray, type Fall } from './falls';
import { Heightfield, type Patch } from './heightfield';
import { isleTurn, isleUnder, overIsle, PALACE, rimAt, rockAt, tarnAt, turfAt, turfGeo } from './isles';
import { Deep } from './deep';
import { makeLava } from './lava';
import { bellCourt } from './bellcourt';
import { emptyCourt, lastGate, skyCave, starOrchard, STAR_TREES, swordRing } from './courts';
import { CAVE, COURT, EMPTY, HALF, haven, HEART, HOME, ISLES, LAKE, LAST_GATE, ORCHARD, PLOTS, reaches, RIFT, RIMLAND, RING, SECT, SHRINES, TOWN, VILLAGE, WATERS, ZONES, type Ground, type Water } from './layout';
import { readRanges } from './ranges';
import { ROADS } from './roads';
import { boulder, cragMat, crystal, Builder, hdr, LAMPS, propMat, U, uploadWorld } from './materials';
import { bringBody, useWolf } from '../entities/beasts';
import { FIGURES, TOWNSFOLK, type FigureId } from '../entities/figure';
import { ARMORY, ARMS, SWORDS } from '../entities/humanoid';
import { PROWL_BONES } from '../entities/prowl';
import { PERSON_BONES } from '../entities/skeleton';
import { MODELS, loadCreature, loadKit, loadModel, type Kit, type Model } from './models';
import { Life } from './life';
import { Cells, LAIR_CLEAR, Places, settle, VALLEY_HOMES, within } from './places';
import { barrel, basket, bench, clothRack, crate, handcart, jar, potPlant, sacks, woodpile } from './props';
import { Puffs } from './puffs';
import { AIR, Sky } from './sky';
import { SkySeat } from './skyseat';
import { palaceFalls, palaceTrees, palaceVents, Skyland } from './skyland';
import { Sectland, sectTrees, sectView } from './sectland';
import { Settlement, townTrees } from './settlement';
import { makeCloudSea, makeWaters, Terrain } from './terrain';
import { OLD_HOMES } from './towns';
import { placeWayside, planWayside, type Plan } from './wayside';
import { FEATURE_CLEAR, Features } from './features';
import { Cloister, CLOISTER_CLEAR } from './cloister';
import { Wilds } from './wilds';
import { Seacourt } from './seacourt';
import { makeWinds } from './winds';
import rockUrl from '../assets/rock.webp?url';
import rangesUrl from '../assets/ranges.bin?url';

/** Close-up detail of one site, shaped the first time it is needed or when the game is idle. */
interface Fine {
  site: Site;
  main: THREE.Mesh;
  mesh: THREE.Mesh | null;
}
export interface Landmark {
  mesh: THREE.Mesh;
  far: number;
  /** The full shape, and the lighter one that replaces it at a distance. */
  shapes?: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** How near the full shape is wanted, for things so big that the usual distance is not enough. */
  fine?: number;
  /** Its middle and reach in the world, measured when first needed. */
  ball?: THREE.Sphere;
}

/** How something is stood: hidden beyond `far` metres, drawn finely within `fine`, and held by `into` if not by the world itself. */
interface Stand {
  far?: number;
  fine?: number;
  scale?: number;
  tilt?: number;
  notes?: boolean;
  mat?: THREE.Material;
  afloat?: boolean;
  into?: THREE.Object3D;
}

/** Sculpted models are optional: without `src/assets/waystone.glb` the waystones are built in code. */
// The first, simpler trees stay in the folder but are no longer sent to anyone: `grove.glb` took their place.
/** How the waystone model stands: its height in metres, the turn that sets its pillars left and right, and how deep its foot sits. */
const WAYSTONE_H = 4.707;
const WAYSTONE_TURN = 0;
const WAYSTONE_SINK = -0.36;
const TEASET_H = 2.164;
// Length of each sword, and how far its pommel lies below the grip.
const SWORD = { ride: [2.968, -0.348], hand: [2.964 / 2.35, -0.344 / 2.35] } as const;
const SECTGATE_H = 9.526;
const spotKey = (g: Ground) => `${g.x} ${g.z}`;

const tint = new THREE.Color();
const tint2 = new THREE.Color();
/** The springs of the palace isle, as a water like the others. */
const SPRING: Water = { id: 'spring of heaven', x: PALACE.x, z: PALACE.z, r: 20, level: 0, c: ['#9fe6de', '#2f86a6'] };
/** The bridge heads on the isles round the palace, which are kept free of trees. */
const PALACE_WAYS: [number, number][] = [[PALACE.x, PALACE.z + 244], [PALACE.x, PALACE.z + 258], [PALACE.x - 222, PALACE.z - 37], [PALACE.x - 236, PALACE.z - 37], [PALACE.x + 222, PALACE.z - 37], [PALACE.x + 236, PALACE.z - 37]];

export class World {
  group = new THREE.Group();
  hf = new Heightfield();
  sky!: Sky;
  terrain!: Terrain;
  flora!: Flora;
  /** True when the last ground() call landed on lake water. */
  onWater = false;
  private solids: Solid[] = [];
  private plats: Platform[] = [];
  private wallsAt = new Cells<Solid>(3);
  private floorsAt = new Cells<Platform>(0.5);
  /** The places beyond the old heartland. */
  places = new Places(this);
  /** What travels the world by itself. */
  life = new Life(this);
  /** The boat that is always out on the canal, and how far through a push of the pole it is. */
  punt: { root: THREE.Object3D; readonly phase: number } | null = null;
  /** Resolves once the far places, fetched while the title shows, are all standing. */
  ready: Promise<void> = Promise.resolve();
  /** For the playtest, which walks them all. */
  readonly roads = ROADS;
  /** What stands beside them. */
  wayside!: Plan;
  /** For panes and lanterns of sculpted models. */
  readonly propMat = propMat;
  private marks: Landmark[] = [];
  /** What stands on the ground of the hero's own sect, and on every other sect's. */
  sectland!: Sectland;
  readonly grounds = new Map<string, Sectland>();
  private found!: (at: Ground) => Sectland;
  /** Where the hero's own sect stands, if it stands anywhere. */
  private mine: Ground | null = null;
  /** The palace's own kit, whose lamps and cranes a sect sets out as well. */
  private finery: Kit | null = null;
  private orbs: { id: string; mesh: THREE.Mesh; y: number }[] = [];
  private lamps: Lamp[] = [];
  private riftFx: THREE.Mesh[] = [];
  /** All that steams, smokes and drifts. */
  readonly puffs = new Puffs();
  /** What lives and drifts under water. */
  deep!: Deep;
  /** Level of the water over the spot last asked about by somebody who wades, or null. */
  water: number | null = null;
  /** The spot last asked about is molten. */
  onLava = false;
  /** Metres of water over the eye. */
  sunk = 0;
  private rip = 0;
  /** The open waters, not those under ice. */
  private sheets: THREE.Material[] = [];
  skyland!: Skyland;
  /** What a sect has put up in the Sky Palace. */
  skyseat!: SkySeat;
  /** Geysers and hot springs. */
  features!: Features;
  /** The palace at the bottom of the sea. */
  seacourt = new Seacourt(this);
  cloister!: Cloister;
  /** Giant trees and toadstools in the south-west, the frozen wave in the north-west. */
  wilds!: Wilds;

  async load(progress: (p: number, label: string) => void) {
    // Fetched while the land is being raised, so it costs no extra wait.
    // The cliffs are read as plain numbers: they scale the land's own colour.
    const rock = fetch(rockUrl).then((r) => r.blob()).then((b) => picture(b, { holds: 'plain', turn: true, sharp: 4 })).then((t) => {
      U.uRock.value = t;
    }).catch((e) => console.warn('Cliffs stay plain:', e));
    const waystone = loadModel(MODELS['../assets/waystone.glb'], WAYSTONE_H, WAYSTONE_TURN);
    const teaset = loadModel(MODELS['../assets/teaset.glb'], TEASET_H);
    const sectgate = loadModel(MODELS['../assets/sectgate.glb'], SECTGATE_H);
    const blades = (['ride', 'hand'] as const).map(async (k) => {
      const m = await loadModel(MODELS[k === 'ride' ? '../assets/flysword.glb' : '../assets/sword.glb'], SWORD[k][0]);
      if (m) {
        m.geo.translate(0, SWORD[k][1], 0);
        // Spirit steel gives off a little light of its own, so the blade never goes dark from below.
        m.mat.emissiveMap = m.mat.map;
        m.mat.emissive.set('#6c7f79');
      }
      SWORDS[k] = m;
    });
    const arms = Promise.all([loadKit(MODELS['../assets/arms.glb']).then((k) => (ARMS.kit = k)), loadKit(MODELS['../assets/armory.glb']).then((k) => {
      ARMORY.kit = k;
      if (!k) return;
      // Spirit steel gives off a little light of its own, so that it never goes dark from below.
      k.mat.emissiveMap = k.mat.map;
      k.mat.emissive.set('#5a615f');
    })]);
    const wolf = loadCreature(MODELS['../assets/wolf.glb'], PROWL_BONES).then(useWolf);
    // One sculpted beast, so that its shaders can be made ready. The others come when somebody goes near them.
    const boar = bringBody('boar');
    const people = (Object.keys(FIGURES) as FigureId[]).filter((k) => !TOWNSFOLK.includes(k)).map((k) => this.dress(k));
    const homes = Promise.all((Object.keys(HOUSES) as HouseKind[]).map(async (k) => [k, await loadModel(MODELS[`../assets/${k}.glb`])] as const));
    const woods = Promise.all([loadShapes(MODELS['../assets/grove.glb']), loadShapes(MODELS['../assets/wild.glb']), loadSheet('trees'), loadSheet('herbs'), loadSheet('wild')]);
    const kit = (k: string, grit = false) => loadKit(MODELS[`../assets/${k}.glb`], grit);
    const near = Promise.all([kit('crags'), kit('harbour'), kit('pavilion'), kit('skyisle'), kit('sect')]);
    const crew = hire();
    const res = await fetch(rangesUrl);
    if (!res.ok) throw new Error(`The mountains could not be fetched: ${res.status}`);
    await this.hf.generate((p) => progress(p * 0.78, 'Raising the mountains'), await readRanges(await res.arrayBuffer()), crew);
    crew?.dismiss();
    // Pieces of the finished ranges stand again far out in the clouds: cut while the land's colours are still at hand.
    const far = backdrop(this.hf);
    uploadWorld(this.hf);
    this.wayside = planWayside(this.hf);
    await wolf;
    progress(0.8, 'Gathering the clouds');
    await new Promise((r) => setTimeout(r, 0));
    this.sky = new Sky();
    this.terrain = new Terrain(this.hf);
    this.cloister = new Cloister(this);
    this.wilds = new Wilds(this);
    progress(0.86, 'Planting ten thousand trees');
    await new Promise((r) => setTimeout(r, 0));
    const [crags, harbour, pavilion, rockbed, sect] = await near;
    const [grown, wild] = await woods;
    this.flora = new Flora(this.hf, grown, wild, [...this.isleTrees(), ...palaceTrees(), ...sectTrees(SECT, (x, z) => this.hf.at(x, z)), ...townTrees((x, z) => this.hf.at(x, z)), ...this.wayside.shade], [...this.wayside.clear, ...sectView(SECT), ...FEATURE_CLEAR, ...CLOISTER_CLEAR, ...LAIR_CLEAR, ...this.wilds.clear]);
    // What the title looks out over; the rest follows while it shows.
    this.flora.grow(SECT.x, SECT.z, 450, 1500);
    const waters = makeWaters();
    this.sheets = waters.children.map((m) => (m as THREE.Mesh).material as THREE.Material).filter((m) => m instanceof THREE.ShaderMaterial);
    this.group.add(this.sky.group, this.terrain.group, this.flora.group, makeCloudSea(), waters, far);
    progress(0.93, 'Hanging the lanterns');
    await new Promise((r) => setTimeout(r, 0));
    const houses = Object.fromEntries(await homes) as Record<string, Model | null>;
    this.village(houses, harbour);
    this.sectGrounds(await sectgate, sect);
    this.landmarks(houses, harbour, pavilion);
    this.isles(crags, rockbed, pavilion);
    this.skyland = new Skyland(this);
    this.nature();
    this.shrines(await waystone);
    this.teaCorners(await teaset, pavilion ? 0.63 : 0.87);
    if (harbour) this.places.town(harbour, houses);
    if (crags) this.places.hiddenGate(crags);
    if (crags) this.places.heaven(crags);
    await Promise.all([rock, arms, ...blades, ...people, boar]);
    this.ready = this.beyond(harbour, pavilion).then(() => painted(4000)).then(() => {});
  }

  private async dress(k: FigureId) {
    FIGURES[k] = await loadCreature(MODELS[k === 'demon' ? '../assets/demon.glb' : `../assets/hero-${k}.glb`], PERSON_BONES);
  }

  /** The far places are fetched once the title is up, so a slow line does not keep anyone from the gate. */
  private async beyond(harbour: Kit | null, pavilion: Kit | null) {
    const p = this.places;
    // Whoever is in a hurry has to wait for walls and floors, but only a little for their paint.
    const kit = (k: string, grit = false) => loadKit(MODELS[`../assets/${k}.glb`], grit, true);
    const rest = () => new Promise((r) => setTimeout(r, 30));
    const soon = <T>(q: Promise<T>, f: (v: T) => void) => q.then(async (v) => {
      // One at a time, with a breath between, so the title keeps moving.
      await rest();
      f(v);
    });
    const soul = kit('soulbridge');
    const towns = new Settlement(this);
    const wares = Promise.all([loadShapes(MODELS['../assets/wares.glb']), loadSheet('wares', true)]);
    await Promise.all([
      // First the village, where a new life begins.
      soon(kit('street'), (k) => k && towns.streets(k)),
      ...TOWNSFOLK.map((k) => this.dress(k)),
      soon(kit('canal'), (k) => k && towns.waterside(k)),
      soon(wares, ([shapes]) => shapes && towns.goods(shapes)),
      soon(Promise.all([soul, kit('wayside')]), ([k, way]) => {
        placeWayside(this, this.wayside, way, { street: harbour, soul: k });
        if (k) p.springs(k, pavilion);
      }),
      soon(Promise.all([kit('skyhalls'), kit('skycourt')]), ([halls, court]) => {
        if (halls && court) this.skyland.raise(halls, court);
        if (court) {
          this.finery = court;
          for (const s of this.grounds.values()) s.furnish(court);
        }
        if (court) p.lairs(court);
      }),
      soon(Promise.all([kit('springs'), kit('crags')]), ([k, rocks]) => k && this.features.raise(k, rocks)),
      soon(Promise.all([kit('seacourt'), kit('reef'), kit('crags')]), ([k, reef, rocks]) => k && this.seacourt.raise(k, reef, rocks)),
      soon(kit('cloister'), (k) => k && this.cloister.raise(k, pavilion)),
      soon(Promise.all([kit('wilds'), loadShapes(MODELS['../assets/giants.glb'])]), ([k, giants]) => k && this.wilds.raise(k, giants)),
      soon(kit('skyship'), (k) => k && p.fleet(k)),
      soon(kit('pools'), (k) => k && p.pools(k)),
      soon(loadModel(MODELS['../assets/suntree.glb'], 0, 0, true), (m) => m && p.sunTree(m)),
      soon(kit('bones'), (k) => k && p.dragonfall(k, pavilion)),
      soon(kit('drum'), (k) => k && p.marsh(k)),
      soon(kit('palace'), (k) => k && p.penglai(k)),
      soon(kit('blades', true), (k) => {
        if (k) p.titan(k);
        if (k) p.tomb(k);
        else this.one(-606, -339, (s) => giantSword(s, 96), 1600);
      }),
      soon(kit('pagoda'), (k) => {
        if (k) this.stand(k, 'pagoda', 70, this.hf.at(70, -460) - 0.4, -460, 0.35, { far: 1500 });
        else this.one(70, -460, (s) => s.at(0, 0, 0, 0.3, () => hall(s, { w: 10, d: 10, pal: RUIN_PAL, floors: 5, plinth: 1.2 })), 1300);
      }),
      soon(kit('demongate'), (k) => (k ? this.stand(k, 'demongate', RIFT.x, this.hf.at(RIFT.x, RIFT.z), RIFT.z, 0, { far: 1300 }) : this.brokenArch())),
    ]);
  }

  /** Stands a sculpted landmark for good, with all it brings: walls, floors, lights and lit windows. */
  stand(kit: Kit, name: string, x: number, y: number, z: number, turn = 0, o: Stand = {}) {
    const q = this.raise(kit, name, x, y, z, turn, o);
    if (!q) return null;
    this.watch(q.marks);
    this.heed(q);
    return q.marks[0].mesh;
  }
  /** The same, but whoever asks has to take note of what it brings, and can take it down again. */
  raise(kit: Kit, name: string, x: number, y: number, z: number, turn = 0, o: Stand = {}) {
    const p = kit.pieces.get(name);
    if (!p) return null;
    const k = o.scale ?? 1;
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.position.set(x, y, z);
      m.rotation.set(0, turn, o.tilt ?? 0, 'YXZ');
      m.scale.setScalar(k);
      m.updateMatrixWorld();
      m.matrixAutoUpdate = false;
      (o.into ?? this.group).add(m);
      return m;
    };
    const body = make(p.geo, o.mat ?? kit.mat);
    body.castShadow = body.receiveShadow = true;
    const marks: Landmark[] = [{ mesh: body, far: o.far ?? 520, shapes: p.far && [p.geo, p.far], fine: o.fine }];
    if (p.lit) marks.push({ mesh: make(p.lit, propMat), far: o.far ?? 520 });
    const q = settle(o.notes === false ? {} : p.notes, x, y, z, turn, k);
    // Piers, ships and bridges do not rest on the ground below them.
    if (o.afloat) for (const s of q.solids) s.free = true;
    return { marks, ...q };
  }
  /** Hides things that are too far off to be seen, and draws the rest as finely as their distance asks for. */
  watch(marks: Landmark[]) {
    this.marks.push(...marks);
  }
  forget(marks: Landmark[]) {
    const gone = new Set(marks);
    this.marks = this.marks.filter((m) => !gone.has(m));
  }
  /** Takes note of walls, floors and lights. */
  heed(q: { solids: Solid[]; plats: Platform[]; lamps: Lamp[] }) {
    for (const s of q.solids) this.wallsAt.add(s);
    for (const s of q.plats) this.floorsAt.add(s);
    this.solids.push(...q.solids);
    this.plats.push(...q.plats);
    this.lamps.push(...q.lamps);
  }
  /** Hides a thing beyond `far` metres. */
  mark(mesh: THREE.Mesh, far: number) {
    this.marks.push({ mesh, far });
  }

  /** How far the small carved work is drawn, set by the graphics level. */
  fineR = 70;
  /** True while nothing is being played, when a slow frame goes unnoticed. */
  idle = true;
  private fines = new Set<Fine>();
  private addSite(s: Site, far = 520) {
    const mesh = s.mesh();
    this.group.add(mesh);
    if (!s.f.empty) this.fines.add({ site: s, main: mesh, mesh: null });
    this.marks.push({ mesh, far });
    this.heed(s);
  }
  /** One landmark built in code, standing on the ground. */
  private one(x: number, z: number, fn: (s: Site) => void, far = 600, y = this.hf.at(x, z)) {
    const s = new Site(x, y, z);
    fn(s);
    this.addSite(s, far);
  }
  /** A house with what the game adds to it: walls, lanterns and paper that glows. */
  home(kind: string, model: Model | null | undefined, x: number, y: number, z: number, r: number) {
    const k = kind as HouseKind;
    if (model) this.place(kind, model, x, y, z, r, 520);
    const q = new Site(x, y, z);
    q.at(0, 0, 0, r, () => {
      if (model) house(q, k, 1);
      else hall(q, { w: HOUSES[k][0], d: HOUSES[k][1], pal: VILLAGE_PAL, floors: k === 'manor' ? 2 : 1, plinth: 0.45 });
    });
    this.addSite(q);
  }

  private village(models: Record<string, Model | null>, harbour: Kit | null) {
    const s = new Site(VILLAGE.x, VILLAGE.h, VILLAGE.z);
    // The street of shops, the inn and the elder's court are in settlement.ts: these are the farms round about.
    OLD_HOMES.forEach(([k, x, z, r], i) => {
      const kind = k as HouseKind;
      const model = models[kind];
      const [w, d] = HOUSES[kind];
      if (model) this.place(kind, model, VILLAGE.x + x, VILLAGE.h, VILLAGE.z + z, r, 520);
      const q = new Site(VILLAGE.x, VILLAGE.h, VILLAGE.z);
      q.at(x, 0, z, r, () => {
        if (model) house(q, kind, 1);
        else hall(q, { w, d, pal: VILLAGE_PAL, plinth: 0.45 });
        // Every household keeps its own things along the side walls and by the step.
        const e = w / 2 + 1.75;
        const back = -d / 2;
        const f = d / 2 + 1.75;
        // Keep the lakeward house clear of the road beside it.
        const side = i % 2 && i !== 1 ? 1 : -1;
        if (i % 3 === 0) {
          woodpile(q, side * e, back + 1.6, Math.PI / 2);
          barrel(q, side * e, back + 3.2);
          jar(q, side * (e - 0.1), back + 4);
        } else if (i % 3 === 1) {
          crate(q, side * e, back + 1.2, 0.1);
          crate(q, side * e, back + 2.05, -0.15, 0.6);
          sacks(q, side * (e + 0.1) - 0.25, back + 3.4);
        } else {
          jar(q, side * e, back + 1, 1.25, '#4a5a5a');
          jar(q, side * (e + 0.15), back + 1.8);
          barrel(q, side * e, back + 2.8, 0.9);
          basket(q, side * e, back + 3.7, '#c0432e', '#ef8a4a');
        }
        if (i % 2) clothRack(q, 0, back - 3, 0.1);
        else if (i) handcart(q, -side * (e + 0.9), 0.4, Math.PI / 2 + 0.3);
        potPlant(q, side * (w / 2 + 0.6), f, i % 2 ? '#ee86a8' : '');
        basket(q, -side * (w / 2 + 0.3), f, '#7d9a3c', '#c8d880');
        bench(q, side * w * 0.36, f + 0.1, 0);
      });
      this.addSite(q);
    });
    for (const [x, z] of [[-12.5, -50.5], [-21.5, -49], [-15.4, 5.4], [24, 0], [-10, 24], [14, 28]]) {
      if (harbour) this.stand(harbour, 'streetlamp', VILLAGE.x + x, VILLAGE.h, VILLAGE.z + z, (x * z) % 6, { far: 420 });
      else s.at(x, 0, z, (x * z) % 6, () => lampPost(s));
    }
    if (!harbour) this.addSite(s);
  }

  private sectGrounds(portal: Model | null, kit: Kit | null) {
    this.found = (at) => new Sectland(this, at, kit, portal, this.finery);
    this.sectland = this.found(SECT);
    this.skyseat = new SkySeat(this, kit);
    this.grounds.set(spotKey(SECT), this.sectland);
    this.dream();
  }

  /** The sect as it may one day be: what the title shows. */
  dream() {
    this.sectland.set(true, Object.fromEntries(Object.keys(PLOTS).map((id) => [id, 3])));
  }

  /** Stands the halls the hero's own sect has raised. With `show` a new one rises out of the ground. */
  setSect(founded: boolean, levels: Record<string, number>, broken: Record<string, unknown> = {}, show = false) {
    return this.sectland.set(founded, levels, broken, show);
  }

  /** The hero's sect stands here from now on: demons, disciples and the way home all go by this. Without a place, by the old foundations. */
  moveHome(at: Ground | null) {
    const to = at ?? SECT;
    this.mine = at;
    Object.assign(HOME, { x: to.x, z: to.z, h: to.h });
    this.sectland = this.settle(to);
  }
  /** The ground of a sect, levelled and cleared if nobody has settled there before. */
  settle(at: Ground) {
    const key = spotKey(at);
    let g = this.grounds.get(key);
    if (!g) {
      this.shape(at, true);
      g = this.found({ x: at.x, z: at.z, h: at.h });
      this.grounds.set(key, g);
    }
    return g;
  }
  /** Shows where every sect stands and what it has raised. Ground that nobody holds any more goes back to the wild. The hero's own sect tells for itself how it stands. */
  neighbours(lands: { at: Ground | null; name: string; lv: Record<string, number>; broken: Record<string, unknown>; palace?: boolean }[]) {
    this.skyseat.hold(lands.find((q) => q.palace)?.name ?? null);
    const mine = this.mine && spotKey(this.mine);
    const held = new Set([spotKey(SECT)]);
    if (mine) held.add(mine);
    for (const q of lands) {
      if (!q.at) continue;
      held.add(spotKey(q.at));
      if (spotKey(q.at) === mine) continue;
      const g = this.settle(q.at);
      g.style(q.name);
      g.show(true, q.lv, q.broken);
    }
    for (const [key, g] of [...this.grounds]) {
      if (held.has(key)) continue;
      g.leave();
      this.grounds.delete(key);
      this.shape(g.at, false);
    }
    // The old foundations lie bare again as soon as nobody builds on them.
    if (mine !== spotKey(SECT) && !lands.some((q) => q.at && spotKey(q.at) === spotKey(SECT))) this.grounds.get(spotKey(SECT))?.show(false, {}, {});
  }
  /** Changes the land itself: its height, its paint, its woods, and where feet and eyes find it. */
  private shape(at: Ground, on: boolean) {
    const p = this.hf.lay(at, on);
    if (!p) return;
    this.fresh.push(p);
    const r = SECT.r + RIMLAND;
    this.terrain.heed(this.hf, at.x, at.z, r);
    this.flora.lay(at.x, at.z, r, on ? [[at.x, at.z, SECT.r], ...sectView(at)] : null, on ? sectTrees(at, (x, z) => this.hf.at(x, z)) : []);
    this.shaped?.(at, on);
  }
  /** Pieces of land that the graphics card has not seen yet. */
  readonly fresh: Patch[] = [];
  /** Told when the land has changed, for herbs and beasts that stood there. */
  shaped: ((at: Ground, on: boolean) => void) | null = null;
  /** The sect ground round a spot, if there is one. */
  landAt(x: number, z: number, r = 100) {
    for (const g of this.grounds.values()) if (Math.abs(g.at.x - x) < r && Math.abs(g.at.z - z) < r) return g;
    return null;
  }
  /** Why no sect can stand here, or how high its ground would lie and how uneven the land is: metres it has to be raised or cut on average. */
  survey(x: number, z: number): { why: string } | { at: Ground; rough: number } {
    const { hf } = this;
    if (Math.hypot(x - SECT.x, z - SECT.z) < 70) return { at: { x: SECT.x, z: SECT.z, h: SECT.h }, rough: 0 };
    [x, z] = [Math.round(x / 2) * 2, Math.round(z / 2) * 2];
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 140) return { why: 'The world ends here' };
    const no = barred(x, z, [...this.grounds.values()].filter((g) => g.at !== SECT && spotKey(g.at) !== (this.mine && spotKey(this.mine))).map((g) => g.at));
    if (no) return { why: no };
    if (BOSSES.some((q) => Math.hypot(q.x - x, q.z - z) < 150)) return { why: 'A great beast lives here' };
    // The sect that is about to move still stands there, and its ground is not what the land is like.
    if (this.mine && Math.hypot(this.mine.x - x, this.mine.z - z) < SECT.r + RIMLAND + 70) return { why: 'The sect stands here already' };
    const all: number[] = [];
    let [wet, road, hot] = [false, false, false];
    for (let j = -11; j <= 11; j++) for (let i = -11; i <= 11; i++) {
      const [px, pz] = [x + i * 6, z + j * 6];
      if (i * i + j * j > 122) continue;
      const y = hf.at(px, pz);
      all.push(y);
      if (hf.waterAt(px, pz) || y < 21) wet = true;
      if (hf.lavaAt(px, pz) !== null || hf.heatAt(px, pz) > 0.02) hot = true;
      if (i * i + j * j < 90 && hf.vergeAt(px, pz) < 5) road = true;
    }
    if (hot) return { why: 'The ground burns here' };
    if (wet) return { why: 'Water stands here' };
    if (road) return { why: 'A road runs through here' };
    const h = all.reduce((p, q) => p + q, 0) / all.length;
    const most = Math.max(...all.map((y) => Math.abs(y - h)));
    if (most > 46) return { why: 'The land is too steep here' };
    for (const s of this.wallsAt.within(x, z, SECT.r + 20)) if (Math.hypot(s.x - x, s.z - z) < SECT.r + 14 && s.y0 < h + 40) return { why: 'Something stands here already' };
    for (const s of this.floorsAt.within(x, z, SECT.r + 20)) if (Math.hypot(s.x - x, s.z - z) < SECT.r + 14 && s.y < h + 40) return { why: 'Something stands here already' };
    return { at: { x, z, h: Math.round(h * 10) / 10 }, rough: all.reduce((p, y) => p + Math.abs(y - h), 0) / all.length };
  }

  plotPos(id: string, out = new THREE.Vector3()) {
    const [x, z] = PLOTS[id];
    return out.set(HOME.x + x, HOME.h, HOME.z + z);
  }

  /** What the old heartland is known for, apart from the pieces that `beyond` brings later. */
  private landmarks(houses: Record<string, Model | null>, harbour: Kit | null, pavilion: Kit | null) {
    const g = (x: number, z: number) => this.hf.at(x, z);
    // Lake: a pier out to an open pavilion.
    const out = Math.atan2(26, -12);
    if (pavilion) this.stand(pavilion, 'pavilion', -300, LAKE.level + 0.15, 470, out, { far: 700, afloat: true });
    else this.one(-300, 470, (s) => s.at(0, 0.5, 0, 0.6, () => hall(s, { w: 6, d: 6, pal: SECT_PAL, open: true, plinth: 0.6, fh: 3.1 })), 600, LAKE.level);
    for (let i = 0; i < 3; i++) {
      const d = 11 + i * 12;
      const [x, z] = [-300 + Math.sin(out) * d, 470 + Math.cos(out) * d];
      // The pier ends where the bank rises to meet it.
      if (g(x, z) > LAKE.level + 0.5) break;
      if (harbour) this.stand(harbour, 'quay', x, LAKE.level + 0.95, z, out, { far: 520, afloat: true });
      else this.one(x, z, (s) => s.at(0, 0.6, 0, out, () => {
        s.b.box(3.6, 0.14, 12, { c: '#8a6242', kind: 9.5, p: [0, 0, 0] });
        s.plat(0, 0, 1.8, 6, 0.08);
      }), 520, LAKE.level);
    }
    this.home('cottage', houses.cottage, -528, g(-528, 72), 72, 0.8);
    for (const [kind, x, z, r] of VALLEY_HOMES) this.home(kind, houses[kind], x, g(x, z), z, r);
    if (pavilion) this.stand(pavilion, 'pavilion', 462, g(462, 224), 224, -0.6, { far: 700 });
    else this.one(462, 224, (s) => s.at(0, 0, 0, -0.6, () => hall(s, { w: 7, d: 7, pal: { ...SECT_PAL, roof: '#4a2a26', roof2: '#8a4a36' }, open: true, floors: 2, plinth: 0.8 })));
    // The demon rift: a tear in the air.
    for (const [r, o] of [[7.6, 0.9], [5.2, 1]] as const) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), riftMat(o));
      m.position.set(RIFT.x, this.hf.at(RIFT.x, RIFT.z) + 7, RIFT.z + (r > 6 ? 0 : 0.4));
      m.scale.y = 1.3;
      this.riftFx.push(m);
      this.group.add(m);
    }
  }
  /** The rift's gate as it was before it was sculpted: a broken ring of black stones. */
  private brokenArch() {
    this.one(RIFT.x, RIFT.z, (s) => {
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * (0.02 + (i / 11) * 0.96);
        if (i === 7) continue;
        s.b.add(boulder(2, i), { c: '#2c2026', c2: '#6a3f4a', kind: 6, p: [Math.cos(a) * 9, Math.sin(a) * 12 + 0.4, 0], s: [1.7, 2.1, 1.7], r: [0, i, a] });
      }
      s.solid(-9, 0, 2, 0, 10);
      s.solid(9, 0, 2, 0, 10);
    }, 1300);
  }

  /** Blossom trees for the floating isles, set out before the woods are planted. The palace has a gardener of its own: see skyland.ts. */
  private isleTrees() {
    const out: { x: number; y: number; z: number; s: number; kind: TreeKind }[] = [];
    ISLES.forEach((q, i) => {
      if (q.grand || q.arena) return;
      const n = Math.round(q.r / 3.4);
      for (let k = 0; k < n; k++) {
        const a = k * 2.399 + i;
        const d = q.r * (0.3 + 0.5 * hash2(k, i));
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        // The main isles keep their middle clear for what stands there, Penglai the walk up to its palace, and the last step the way to the bridge.
        if (q.main && (Math.hypot(x, z) < 17 || (q.r > 60 && Math.abs(x - 4) < 24 && z > -34 && z < 36))) continue;
        if (q.name && Math.min(...PALACE_WAYS.map(([px, pz]) => Math.hypot(px - q.x - x, pz - q.z - z))) < 13) continue;
        // Pines on the high cold isles, blossom on the rest.
        const pine = q.top > 400 && !q.name ? k % 4 !== 3 : k % 4 === 3;
        out.push({ x: q.x + x, z: q.z + z, y: turfAt(q, q.x + x, q.z + z) - 0.15, s: 0.75 + hash2(i, k) * 0.55, kind: pine ? 'pine' : 'blossom' });
      }
    });
    for (const [x, z, s] of STAR_TREES) out.push({ x: ORCHARD.x + x, z: ORCHARD.z + z, y: turfAt(ORCHARD, ORCHARD.x + x, ORCHARD.z + z) - 0.15, s, kind: 'blossom' });
    return out;
  }
  private isles(crags: Kit | null, rockbed: Kit | null, pavilion: Kit | null) {
    const under = cragMat({ c: '#8a8272', top: '#86a14e' });
    const far = 3600;
    ISLES.forEach((q, i) => {
      const [fine, rough] = [turfGeo(q), turfGeo(q, true)];
      const m = new THREE.Mesh(fine, propMat);
      m.position.set(q.x, q.top, q.z);
      m.receiveShadow = true;
      this.group.add(m);
      this.marks.push({ mesh: m, far: q.grand ? 5200 : far, shapes: [fine, rough], fine: q.grand ? 150 : 110 });
      if (q.grand) {
        if (rockbed) this.stand(rockbed, 'skyisle', q.x, q.top, q.z, 0, { far: 5200, mat: cragMat({ c: '#8d8678', top: '#86a14e', grand: true }), fine: 420 });
      } else if (crags) this.stand(crags, i % 2 ? 'isle2' : 'isle1', q.x, q.top, q.z, isleTurn(q.r), { far, scale: q.r, mat: under, fine: 160 });
    });
    this.one(COURT.x, COURT.z, (s) => bellCourt(s, (x, z) => turfAt(COURT, COURT.x + x, COURT.z + z) - COURT.top), 1500, COURT.top);
    for (const [q, fn, far] of [[LAST_GATE, lastGate, 2600], [ORCHARD, starOrchard, 1600], [EMPTY, emptyCourt, 2000], [RING, swordRing, 1500], [CAVE, skyCave, 900]] as const) this.one(q.x, q.z, fn, far, q.top);
    const main = ISLES[0];
    if (pavilion) this.stand(pavilion, 'pavilion', main.x, main.top + 1.2, main.z, 0.5, { far: 900, scale: 1.25 });
    else {
      const s = new Site(main.x, main.top + 1.2, main.z);
      s.at(0, 0, 0, 0.5, () => hall(s, { w: 7, d: 7, pal: SECT_PAL, open: true, floors: 2, plinth: 0.6 }));
      this.addSite(s, 900);
    }
  }

  /** Where water goes over an edge: rivers at the end of the land and at the great cliff, and the springs of the floating isles. */
  private falls() {
    const g = (x: number, z: number) => this.hf.at(x, z);
    const mouth = (id: string, wide: number, drop: number, dash: number, fray = false): Fall => {
      const q = WATERS.find((w) => w.id === id)!;
      const [a, b] = q.line!.slice(-2);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      // It leaves the lip where the ground first drops away.
      let d = 0;
      while (d < 40 && g(b[0] + dx * d, b[1] + dz * d) > q.level - 6) d++;
      return { x: b[0] + dx * (d + 1), y: q.level, z: b[1] + dz * (d + 1), way: Math.atan2(dx, dz), wide, drop, dash, fray };
    };
    const plunge = WATERS.find((w) => w.id === 'plunge')!;
    return [
      mouth('canal', 21, 60, 4, true), mouth('ghost', 27, 54, 4, true),
      mouth('highmoor', 18, WATERS.find((w) => w.id === 'highmoor')!.level - plunge.level, 5.5),
      mouth('rim1', 30, 90, 6, true), mouth('rim2', 34, 90, 6, true), mouth('rim3', 28, 90, 6, true),
      ...palaceFalls,
      // Every other isle has a spring that thins to mist on its way down.
      ...ISLES.flatMap((q, i): Fall[] => {
        if (q.grand || q.arena || i % 2) return [];
        const a = i * 1.7;
        const e = rimAt(q, a);
        const [x, z] = [q.x + Math.cos(a) * (e + 0.3), q.z + Math.sin(a) * (e + 0.3)];
        return [{ x, y: turfAt(q, x, z) + 0.25, z, way: Math.PI / 2 - a, wide: q.r * 0.13, drop: q.r * 2.3, dash: 2.2, fray: true }];
      }),
    ];
  }
  /** What never stands still: falls, lava, mist and rising winds. */
  private nature() {
    const falls = this.falls();
    const lava = makeLava(this.hf);
    const winds = makeWinds((x, z) => this.hf.at(x, z));
    this.features = new Features(this);
    this.lamps.push(...lava.lamps);
    this.puffs.add([...falls.flatMap(spray), ...lava.vents, ...winds.vents, ...palaceVents, ...this.features.vents, ...this.wilds.vents]);
    this.deep = new Deep(this.hf);
    this.group.add(makeFalls(falls), lava.mesh, winds.mesh, this.puffs.mesh, this.deep.group, this.features.group);
  }

  /** Table, stools and folding screen: by the village well, and in the maple pavilion. */
  private teaCorners(set: Model | null, floor: number) {
    if (!set) return;
    // Place, turn, and the height of the floor above the ground.
    for (const [x, z, r, up] of [[57.6, 429.6, 2.4, 0], [462, 224, -0.6, floor]]) {
      const y = this.hf.at(x, z);
      this.place('teaset', set, x, y + up, z, r, 130);
      const s = new Site(x, y, z);
      s.at(0, 0, 0, r, () => {
        s.solid(0, 0.5, 0.48, 0.48, up + 0.57);
        for (const q of [-1, 1]) s.solid(q * 0.98, 0.48, 0.24, 0.24, up + 0.52);
        s.solid(0, -0.56, 0.88, 0.2, up + 2.1);
      });
      this.heed(s);
    }
  }

  /** Stands a sculpted model in the world, hidden beyond `far` metres. */
  private place(name: string, model: Model, x: number, y: number, z: number, turn: number, far: number, stretch = 1) {
    const body = new THREE.Mesh(model.geo, model.mat);
    body.name = name;
    body.position.set(x, y, z);
    body.rotation.y = turn;
    body.scale.x = stretch;
    body.castShadow = body.receiveShadow = true;
    body.updateMatrixWorld();
    body.matrixAutoUpdate = false;
    this.group.add(body);
    this.marks.push({ mesh: body, far, shapes: model.far && [model.geo, model.far] });
  }

  private shrines(stone: Model | null) {
    // A cut jade bead held in crossed bronze rings: dull stone until someone wakes it.
    const bead = (lit: boolean) => {
      const b = new Builder().add(crystal(4), lit ? { c: '#12a596', c2: '#a8fff0', kind: 7, s: [0.33, 0.52, 0.33] } : { c: '#5f6c6a', c2: '#9aa8a2', s: [0.31, 0.5, 0.31] });
      const ring = lit ? { c: '#d9b066', c2: '#ffe6a8' } : { c: '#7d6a48', c2: '#a08a60' };
      b.add(new THREE.TorusGeometry(0.62, 0.028, 5, 28), { ...ring, r: [1.2, 0.3, 0] }).add(new THREE.TorusGeometry(0.7, 0.024, 5, 28), { ...ring, r: [1.75, -0.5, 0] });
      if (lit) for (let i = 0; i < 4; i++) b.add(crystal(i + 6), { c: '#6fe8d2', c2: '#eafff8', kind: 5, s: [0.05, 0.13, 0.05], p: [Math.cos((i * TAU) / 4) * 0.66, (i % 2) * 0.3 - 0.15, Math.sin((i * TAU) / 4) * 0.66] });
      return b.build();
    };
    const orbGeo = bead(true);
    const dimGeo = bead(false);
    for (const q of SHRINES) {
      // The courts of the palace are laid later, so there the height is given.
      const y = q.sky ? Math.max(q.sky + 0.02, this.ground(q.x, q.z, q.sky + 6)) : this.ground(q.x, q.z, 400);
      const all = new Site(q.x, y, q.z);
      all.at(0, 0, 0, q.x * 0.1, () => shrine(all, !!stone));
      this.addSite(all, 500);
      if (stone) {
        this.place('waystone', stone, q.x, y + WAYSTONE_SINK, q.z, q.x * 0.1, 500);
      }
      const mesh = new THREE.Mesh(dimGeo, propMat);
      mesh.userData.lit = orbGeo;
      mesh.position.set(q.x, y + 2.3, q.z);
      this.group.add(mesh);
      this.orbs.push({ id: q.id, mesh, y: y + 2.3 });
    }
  }
  lightShrine(id: string) {
    const o = this.orbs.find((q) => q.id === id);
    if (o) o.mesh.geometry = o.mesh.userData.lit;
  }

  /** Walkable height under a point. `y` is the feet height, so roofs overhead are ignored. */
  ground(x: number, z: number, y: number, wade = false) {
    let g = this.hf.at(x, z);
    this.onWater = this.onLava = false;
    this.water = null;
    const q = this.hf.waterAt(x, z);
    if (q) {
      // Ice bears whoever walks on it.
      if (wade && !q.ice) this.water = q.level;
      else {
        g = q.level;
        this.onWater = !q.ice;
      }
    }
    const hot = this.hf.lavaAt(x, z);
    if (hot !== null && hot - 0.35 > g) {
      g = hot - 0.35;
      this.onLava = true;
    }
    for (const q of ISLES) {
      if (y < q.top - 14 || !overIsle(q, x, z)) continue;
      let h = turfAt(q, x, z);
      const w = q.grand ? tarnAt(x, z) : null;
      if (w && !wade) h = w.y;
      if (h <= g || y < h - 4) continue;
      g = h;
      this.onWater = !!w && !wade;
      this.onLava = false;
      this.water = w && wade ? w.y : null;
    }
    const test = (p: Platform) => {
      // A ramp may fall as well as rise from where it is measured.
      const rise = p.rise ?? 0;
      if (p.y + Math.max(rise, 0) <= g || y < p.y + Math.min(rise, 0) - 0.95) return;
      const h = footing(p, x, z);
      // On a ramp a fast runner may be a good step lower than the spot he is running to.
      if (h === null || h <= g || y < h - (p.rise ? 1.5 : 0.95)) return;
      g = h;
      this.onWater = this.onLava = false;
    };
    for (const p of this.floorsAt.at(x, z)) test(p);
    const sect = this.landAt(x, z);
    if (sect) for (const p of sect.floors.at(x, z)) test(p);
    return g;
  }

  /** The water over a spot, for somebody at height `y`: how high it stands, and which water it is. */
  waterAt(x: number, z: number, y: number): { level: number; q: Water } | null {
    if (y > PALACE.top - 20 && overIsle(PALACE, x, z)) {
      const w = tarnAt(x, z);
      return w && w.deep > 0 ? { level: w.y, q: SPRING } : null;
    }
    const q = this.hf.waterAt(x, z);
    return q && !q.ice && y < q.level + 60 ? { level: q.level, q } : null;
  }
  /** Something has touched the water: rings spread from there. */
  ripple(x: number, z: number, k = 1) {
    U.uRip.value[this.rip++ % 10].set(x, z, U.uTime.value, k);
  }
  /** Tells every surface whether the eye is under water, and how the sun plays on the bottom. */
  private wet(cam: THREE.Vector3, focus: THREE.Vector3) {
    const over = this.waterAt(cam.x, cam.z, cam.y);
    const near = over ?? this.waterAt(focus.x, focus.z, focus.y) ?? (this.deep.near && { level: this.deep.near.level, q: this.deep.near });
    const day = 1 - U.uNight.value * 0.82;
    U.uSurf.value.set(near ? near.level : -1e4, U.uTime.value, near ? clamp(U.uClear.value) * day : 0, near ? reaches(near.q) : 0);
    const under = over && cam.y < over.level;
    // From below, the surface hides whatever hangs in the air beyond it.
    if (!!under !== this.sunk > 0) for (const m of this.sheets) m.depthWrite = !!under;
    this.sunk = under ? over.level - cam.y : 0;
    if (!under) {
      U.uDive.value.w = 0;
      return;
    }
    const q = over.q;
    const sea = q.id === 'sea' || q.id.startsWith('rim');
    tint.set(q.c[1]).lerp(tint2.set(q.c[0]), sea ? 0.46 : 0.34).multiplyScalar((sea ? 1.12 : 0.95) * day);
    U.uDive.value.set(tint.r, tint.g, tint.b, sea ? 0.021 : q.id === 'ghost' || q.id === 'marsh' ? 0.12 : 0.045);
  }

  collide(p: THREE.Vector3, r: number) {
    this.flora.collide(p, r);
    const push = (s: Solid) => {
      if (p.y > s.y1 || p.y + 1.6 < s.y0) return;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      if (s.hd === 0) {
        const d = Math.hypot(dx, dz);
        const R = s.hw + r;
        if (d < R && d > 1e-4) {
          p.x = s.x + (dx / d) * R;
          p.z = s.z + (dz / d) * R;
        }
        return;
      }
      const reach = s.hw + s.hd + r;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) return;
      const c = Math.cos(s.rot);
      const n = Math.sin(s.rot);
      let lx = dx * c - dz * n;
      let lz = dx * n + dz * c;
      const ox = s.hw + r - Math.abs(lx);
      const oz = s.hd + r - Math.abs(lz);
      if (ox <= 0 || oz <= 0) return;
      if (ox < oz) lx = (lx < 0 ? -1 : 1) * (s.hw + r);
      else lz = (lz < 0 ? -1 : 1) * (s.hd + r);
      p.x = s.x + lx * c + lz * n;
      p.z = s.z - lx * n + lz * c;
    };
    for (const s of this.wallsAt.at(p.x, p.z)) push(s);
    const sect = this.landAt(p.x, p.z);
    if (sect) for (const s of sect.walls.at(p.x, p.z)) push(s);
    // The rock under a floating isle: a ceiling to whoever comes from below, a wall to whoever comes from the side.
    for (const q of ISLES) {
      if (p.y > q.top + (q.grand ? 76 : 2) || p.y < q.top - (q.grand ? 190 : q.r * 1.2)) continue;
      const dx = p.x - q.x;
      const dz = p.z - q.z;
      const d = Math.hypot(dx, dz);
      if (d > q.r * 1.1 + r) continue;
      const inside = (x: number, z: number) => {
        const k = rockAt(q, x, z);
        return k && p.y < k[1] - 0.6 && p.y + 1.6 > k[0] ? k : null;
      };
      const rock = inside(p.x, p.z);
      if (!rock) continue;
      const [ux, uz] = d > 0.01 ? [dx / d, dz / d] : [1, 0];
      let out = 0.5;
      while (out < 14 && inside(p.x + ux * out, p.z + uz * out)) out += 0.5;
      const down = p.y + 1.62 - rock[0];
      if (down < out) p.y -= down;
      else {
        p.x += ux * out;
        p.z += uz * out;
      }
    }
  }

  /** Solids within reach of a point, for the camera to test against. */
  /** How brightly dust over a spot is lit, 1 in the open: trees throw their shade on it. Asked for often, so it is remembered for a stride. */
  shine(x: number, y: number, z: number) {
    const q = this.lit;
    if (Math.abs(q.x - x) + Math.abs(q.z - z) > 1.2) [q.x, q.z, q.v] = [x, z, 1 - 0.45 * this.flora.shade(x, y, z, this.sky.light)];
    return q.v;
  }
  private lit = { x: 1e9, z: 0, v: 1 };
  solidsNear(p: THREE.Vector3, r: number) {
    const out: Solid[] = [];
    const near = (s: Solid) => Math.hypot(s.x - p.x, s.z - p.z) < r + s.hw + s.hd && out.push(s);
    for (const s of this.wallsAt.within(p.x, p.z, r)) near(s);
    const sect = this.landAt(p.x, p.z, 110 + r);
    if (sect) for (const s of sect.walls.within(p.x, p.z, r)) near(s);
    return out;
  }

  zoneName(x: number, z: number, y: number) {
    const isle = isleUnder(x, y, z, 10);
    if (isle) return isle.name ?? 'Sky Isle';
    const town = haven(x, z);
    if (town) return town.name;
    const sect = this.landAt(x, z, 90);
    if (sect && Math.hypot(x - sect.at.x, z - sect.at.z) < 90 && Math.abs(y - sect.at.h) < 60) return sect.at === SECT ? 'Cloudrest Terrace' : sect.title;
    if (y < 20 && this.hf.at(x, z) < 6) return 'Sea of Clouds';
    return this.region(x, z);
  }
  /** The land a spot belongs to, whatever has been built there. */
  region(x: number, z: number) {
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 60) return 'Mirror Lake';
    const b = this.hf.biomeAt(x, z);
    return ZONES.find((q) => q.id === b)?.name ?? 'Azure Plain';
  }

  /** How strongly each land with weather of its own is felt where the player is. */
  readonly felt: Record<string, number> = {};
  private near: { l: Lamp; d: number }[] = [];
  /** Lights that people have lit, and may put out or carry off again. */
  readonly extra = new Set<Lamp>();
  /** A light held up for a picture, as on a stage: where, how far it reaches, its colour. */
  key: Lamp | null = null;
  /** Give the shaders the nearest lamps, each fading out before another takes its place. By day only those in rooms burn, and pearls. */
  private light(at: THREE.Vector3) {
    const near = this.near;
    near.length = 0;
    const night = U.uNight.value;
    const reach = lerp(46, 110, smooth(0, 0.1, night));
    const add = (l: Lamp) => {
      if (night < 0.02 && l.c !== ROOM && l.c !== GLOW) return;
      const d = Math.hypot(l.x - at.x, l.y - at.y, l.z - at.z);
      if (d < reach) near.push({ l, d });
    };
    this.lamps.forEach(add);
    this.extra.forEach(add);
    const sect = this.landAt(at.x, at.z, 190);
    if (sect) {
      for (const m of sect.built.values()) m.lamps.forEach(add);
      if (sect.heart.group.visible) add(sect.heart.lamp);
    }
    add(this.skyseat.heart.lamp);
    near.sort((a, b) => a.d - b.d);
    const { key } = this;
    const most = key ? LAMPS - 1 : LAMPS;
    const end = Math.min(reach, near[most]?.d ?? reach);
    const n = Math.min(near.length, most);
    for (let i = 0; i < n; i++) {
      const { l, d } = near[i];
      const k = clamp((end - d) / (end * 0.18)) * (l.c === WARM ? 0.94 + 0.06 * Math.sin(U.uTime.value * 7 + l.x) : 1) * (l.c === ROOM ? Math.max(night, 0.42) : l.c === GLOW ? Math.max(night, 0.7) : night);
      U.uLampP.value[i].set(l.x, l.y, l.z, l.r);
      U.uLampC.value[i].set(...l.c).multiplyScalar(k);
    }
    if (key) {
      U.uLampP.value[n].set(key.x, key.y, key.z, key.r);
      U.uLampC.value[n].set(...key.c);
    }
    U.uLampN.value = n + (key ? 1 : 0);
  }

  update(dt: number, cam: THREE.PerspectiveCamera, yaw: number, focus: THREE.Vector3) {
    U.uTime.value += dt;
    const t = U.uTime.value;
    U.uPlayer.value.copy(focus);
    this.wet(cam.position, focus);
    this.deep.update(dt, cam, this.sunk);
    for (const q of ZONES) if (q.id in AIR) this.felt[q.id] = within(q, focus.x, focus.z) * clamp(((AIR[q.id].top ?? 230) - focus.y) / 110);
    this.sky.breathe(this.felt, dt || 9);
    this.sky.snow = 0.85 * Math.max(this.felt.aurora ?? 0, this.felt.roof ?? 0, this.felt.frost ?? 0, this.felt.heaven ?? 0);
    this.sky.update(dt);
    this.terrain.update(cam);
    const hf = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect);
    // Looking steeply down widens the ground footprint.
    const pitch = Math.asin(clamp(cam.matrixWorld.elements[9], -1, 1));
    this.flora.grow(cam.position.x, cam.position.z, this.idle ? 5 : 1.5);
    this.flora.update(cam.position, yaw, hf + Math.max(0, pitch - 0.3) * 1.4);
    for (const l of this.marks) {
      if (!l.ball) {
        const geo = l.shapes?.[0] ?? l.mesh.geometry;
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        l.mesh.updateMatrixWorld();
        l.ball = geo.boundingSphere!.clone().applyMatrix4(l.mesh.matrixWorld);
      }
      const { center: c, radius } = l.ball;
      l.mesh.visible = Math.hypot(c.x - cam.position.x, c.z - cam.position.z) - radius < l.far;
      if (l.shapes && l.mesh.visible) l.mesh.geometry = l.shapes[c.distanceTo(cam.position) - radius < Math.max(this.fineR, l.fine ?? 0) ? 0 : 1];
    }
    let next: Fine | null = null;
    let nd = Infinity;
    for (const f of this.fines) {
      const p = f.main.position;
      const bs = f.main.geometry.boundingSphere!;
      const d = Math.hypot(p.x + bs.center.x - cam.position.x, p.y + bs.center.y - cam.position.y, p.z + bs.center.z - cam.position.z) - bs.radius;
      if (f.mesh) f.mesh.visible = d < this.fineR;
      else if (d < nd) {
        nd = d;
        next = f;
      }
    }
    // At most one site a frame: at once when it is wanted, otherwise in the title screen's spare time.
    if (next && (nd < this.fineR + 25 || this.idle)) {
      next.mesh = next.site.fine();
      if (next.mesh) {
        next.mesh.visible = nd < this.fineR;
        this.group.add(next.mesh);
      } else this.fines.delete(next);
    }
    for (const o of this.orbs) {
      o.mesh.rotation.y = t;
      o.mesh.position.y = o.y + Math.sin(t * 1.6) * 0.09;
    }
    this.light(focus);
    this.places.update(dt, cam, this.fineR, this.sky.time);
    this.life.update(dt, cam);
    this.skyland.update(cam);
    this.skyseat.update(cam.position, t);
    this.features.update();
    this.seacourt.update(cam.position);
    this.cloister.update(dt);
    this.wilds.update(dt);
    // The lights of the north: over the ice every clear night, and seen from the mountains before it.
    this.sky.aurora = Math.max(this.felt.aurora ?? 0, (this.felt.roof ?? 0) * 0.9, 0.62 * smooth(120, -1100, focus.z));
    // The paving is drawn round the nearest sects, and halls go up as one comes near.
    const courts = [...this.grounds.values()].sort((p, q) => Math.hypot(p.at.x - focus.x, p.at.z - focus.z) - Math.hypot(q.at.x - focus.x, q.at.z - focus.z));
    U.uCourts.value.forEach((v, i) => (courts[i] ? v.set(courts[i].at.x + HEART[0], courts[i].at.z + HEART[1]) : v.set(1e5, 1e5)));
    for (const g of courts) {
      g.tend(focus);
      g.heart.turn(t);
    }
    this.riftFx.forEach((m, i) => {
      m.quaternion.copy(cam.quaternion);
      m.rotateZ(t * (i ? -0.3 : 0.2));
    });
  }
}

function riftMat(o: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uDetail: U.uDetail, uO: { value: o } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main(){ vU=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: hdr(`uniform sampler2D uDetail; uniform float uTime,uO; varying vec2 vU; void main(){
      float r=length(vU), a=atan(vU.y,vU.x);
      float n=texture2D(uDetail,vec2(a*0.32+r*0.6-uTime*0.05, r*0.35-uTime*0.09)).g;
      float k=smoothstep(1.0,0.55,r)*smoothstep(0.32,0.7,n+0.25*(1.0-r));
      gl_FragColor=vec4(mix(vec3(0.75,0.05,0.16),vec3(1.0,0.5,0.28),smoothstep(0.55,0.85,n))*k*1.6, k*uO); }`, 2.4),
  });
}
