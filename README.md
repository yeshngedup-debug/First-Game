# Ninefold Sky

A 3D open-world cultivation game for the computer, built with three.js and TypeScript. Hunt spirit beasts, raise a sect, ride your sword over a painted mountain world six kilometres across, and use your phone as the gamepad if you like.

## Play

    npm install
    npm run dev

Open the "Local" address it prints in Chrome or Edge. The game is made for a computer with a graphics card; Settings has four levels of detail, and "Auto" looks for the one your machine can hold.

`npm run build` writes the finished game to `dist` (about 240 MB). Any static host can serve it.

## Use a phone as the controller

Phones cannot run the game itself, but one can steer it, held sideways like a gamepad.

1. On the computer, run `npm run dev` and open the "Local" address.
2. Choose "Use your phone as the controller" on the title screen or in Settings.
3. Scan the code with a phone on the same Wi-Fi.

In menus the phone becomes a trackpad for a pointer on the computer. If the phone sleeps or drops out, the game pauses until it is back. If the page does not open on the phone, let Node.js through the computer's firewall, or press "Try another address".

The link is part of the game's own server (`npm run dev` or `npm run preview`), so it is not available from a plain static host.

## Controls

Every key can be changed in Settings.

| | Keys |
|---|---|
| Move, look | W A S D, mouse or arrows |
| Strike (hold for a chain of five different cuts), dodge | left and right mouse button (or J, Shift) |
| Jump, again in the air, then hold to glide | Space |
| Sword arts | 1 to 9, and 0 |
| Ride your sword, once you have learnt to; from the sixth realm on, Void Step | F |
| Talk, gather, open, breathe in time | E |
| Meditate; in water, dive | C |
| In water: rise, leap out | Space |
| Mending Pill | Q |
| Break through to the next realm | R |
| The scroll: path, bag, sect, bonds, map | Tab, or K, B, T, O, M |

## What there is to find

Twenty-two kinds of land lie between Jade Hollow, where a life begins, and the walls of mountains round them. The map marks a place once you have been there, and the people of the two towns talk about the rest. A few to start with:

- **In the sky:** 45 floating isles. Rising winds lead from the plain to the largest, with the Palace of the Ninth Heaven on it.
- **Under water:** lakes and a sea to swim and dive in, and the Dragon King's court on its floor. The pearl on his seat lets you breathe water.
- **Hot ground:** flowing lava, geysers that throw you into the air, and springs that heal.
- **The Elderwood:** trees ninety metres tall. Toadstools throw off whoever lands on them, and a stair of fungus winds up the oldest trunk.
- **The Aurora Ice:** a wave that froze as it stood, under the northern lights.
- **The Hanging Cloister:** halls pinned to a cliff, a bell, and a wind that carries you on to the summit.
- **Living things:** herds of deer and water buffalo, hares, pandas in the bamboo, and cranes in a wedge over the lakes. They run from whoever runs at them. Sit in meditation and they come closer; a spirit herb wins one over.

## Realms

Ten realms of four stages each. Every few stages bring another sword art, ten in all, and each new realm changes what the body can do.

| Realm | What it brings |
|---|---|
| 1. Qi Condensation | A second jump, and gliding |
| 2. Foundation Establishment | Riding your sword |
| 3. Golden Core | Guardian Sword Array; flight costs nothing |
| 4. Nascent Soul | Heaven-Toppling Palm |
| 5. Soul Formation | Nine Heavens Thunder; twice the speed in flight |
| 6. Void Refinement | Void Step in place of the sword: 80 metres at once, standing on air between steps. Strikes cut space and reach far |
| 7. Body Integration | Dharma Form, a golden giant behind you |
| 8. Great Ascension | Sword Domain, where time slows for everyone else |
| 9. Tribulation Transcendence | Lightning falls where a Void Step ends |
| 10. True Immortal | One Sword Opens Heaven; a step of 190 metres |

A save from before this change keeps its strength: the former last realm now reads Void Refinement.

## Holy beasts

Four guardians wait at the corners of the world, and a golden qilin grazes near Jade Hollow. Each gives a blessing that lasts. The map and the Path page show which ones you have.

| | Where | What it is like | Blessing |
|---|---|---|---|
| Azure Dragon | Far east, where the plain meets the sea | Flies in long waves, throws thunder that follows you, calls lightning | Spirit returns 40% faster |
| Vermilion Bird | Far south, beyond Cloudharbour | Dives, rains fire, and rises once from its own ashes | Once every five minutes you rise again where you fall |
| White Tiger | Far west, above Skyfall Gorge | Up to three leaps in a row, and claws that cut the air | Attack 12% higher, and more critical strikes |
| Black Tortoise | Far north, on the high roof | A tortoise with a living snake; its ice holds your feet | Health 15% higher, and every blow against you a tenth weaker |
| Golden Qilin | The meadows south of Jade Hollow | Does not fight. Sit still, and it may come to you | You draw in 10% more qi |

## Monsters of the wilds

| | Where | How they fight |
|---|---|---|
| Amber Tiger, Nightmist Tiger | Crimson Maple Hills and the outer plain; Thousand Pillar Vale and the Elderwood | Stalk, bite, and leap from a distance |
| Jade Horned Serpent, Tidecoil Serpent | Jade Pool Terraces, Thunder Marsh; Skyfall Gorge and the coast | Rear up, strike, and spit |
| Moonsilk Spider, Gravesilk Spider | Whispering Bamboo, the Elderwood, Thunder Marsh; the sword tomb and Yellow Springs | Bind your feet with silk, then pounce |
| Sunsting Scorpion, Cinder Scorpion | Dragonfall Sands, Valley of Ten Suns; Nine Fires Abyss | Sting over the head, sweep with the claws |
| Mountain, Rime and Cinder Warden | Thousand Pillar Vale and the outer plain; the lands of ice; Nine Fires Abyss | Boulders that woke up: slow, heavy slams and charges |

The boar, fox, crane, ape and tortoise live here too, each with cousins in the far lands. The strongest of a kind is marked on the map in red.

## Demons

| | Where | How they fight |
|---|---|---|
| Rift Imp | Emberwaste, Nine Fires Abyss | Pounces |
| Pit Hound | Emberwaste, Nine Fires Abyss, war bands | Hunts in packs; bursts into fire a moment after it falls, and burns its own kind too |
| Blood Bat | Skyfall Gorge, the sword tomb, Nine Fires Abyss | Circles overhead, dives, climbs again |
| Demon Brute | Emberwaste, Nine Fires Abyss | Slams and charges |
| Hopping Corpse | Yellow Springs, the sword tomb, war bands | Goes only in leaps and takes hold; dodge to break free |
| Ghost Bride | With the corpses | Floats, throws curses, and calls each fallen demon back once |
| Ox-Head and Horse-Face | Yellow Springs, Nine Fires Abyss, war bands | One sweeps with a halberd and charges, the other hauls you in on a hooked chain |
| Demon General | Nine Fires Abyss, war bands | Glaive: chop, lunge, sweep |
| Luohou, King of the Asuras | The foot of Nine Fires | Three faces, six weapons; turns to the next face, and another way of fighting, at two thirds and at one third of his health |

War bands roam the outermost plains and suit the later realms. Attacks on your sect come in three kinds by turns: the pit, the restless dead, and the gaolers. From the fourth on, the king may lead them himself.

## Where things are

| | |
|---|---|
| `src/data/content.ts` | Realms, beasts, bosses, buildings, pills, partners, the wonders and their lore. Start here to tune the game. |
| `src/data/folk.ts` | The people of the towns: what they do, sell and say. |
| `src/world/layout.ts` | Where everything stands: lands, waters, isles, roads, winds. |
| `src/world/heightfield.ts` | Raises the land from that plan, in worker threads. |
| `src/world/*.ts` | One file for each thing in the world: `terrain`, `flora`, `sky`, `deep` (life under water), `lava`, `winds`, `falls`, `isles`, `skyland` (the palace), `sectland`, `settlement` (both towns), `features` (geysers and baths), `seacourt`, `cloister`, `wilds` (giants and ice). |
| `src/world/models.ts` | Loads sculpted models and says how each material takes the light. |
| `src/world/life.ts` | Boats, birds, banners and mills, moved by three.js animation clips. |
| `src/entities` | People and beasts: skeletons, how they move (`stride.ts` for people, `prowl.ts` for four legs, `fiend.ts` for two, `critters.ts` for wings, coils and eight legs), what makes one movement flow into the next (`flow.ts`), the strokes of the sword (`blows.ts`), cloth and hair (`drape.ts`), faces (`figure.ts`). |
| `src/systems` | Player, enemies, wild animals, townspeople, sect, partners, wonders, tribulation, quests, effects (`vfx.ts`; `strokefx.ts` and `trail.ts` for the sword). |
| `src/ui` | The display, the scroll and the map. |
| `src/core/keys.ts` | Everything the player can do, and its key. |
| `src/pad`, `pad.html`, `server/phone-link.mjs` | The phone controller and its link to the game. |

Add `?debug` to the address to reach the running game as `game` in the browser console.

## Make or change a model

Models are sculpted by scripts in `art`, run with the free program [Blender](https://www.blender.org) 5.3. The command is at the top of each script, for example:

    blender -b --factory-startup --python art/wilds.py -- src/assets/wilds.glb

Set `DRAFT=1` for a quick look. A model that is missing or damaged is left out or replaced by a plain one built in code, so the game still opens.

| | |
|---|---|
| People | `hero.py`, `folk.py`, `townsfolk.py`; what they carry: `sword.py`, `arms.py`; the hand of the Heaven-Toppling Palm: `hand.py`; their tailor's kit: `robe.py` |
| Demons | `demons.py` (beasts, generals, gaolers, the king), `ghosts.py` (corpse and bride); their tools: `flesh.py`, `anatomy.py` |
| Animals | `beasts.py` (boar, fox, crane, ape, tortoise), `monsters.py` (tigers, serpent, spider, scorpion, warden), `wildlife.py` (deer, hare, panda, buffalo), `myths.py` (dragon, phoenix, qilin, black tortoise), `wolf.py`. The white tiger is in `monsters.py` |
| Towns and sect | `street.py`, `canal.py`, `harbour.py`, `house.py`, `sect.py`, `sectgate.py`, `wayside.py`, `waystone.py`, `teaset.py` |
| Sky | `skypalace.py`, `skyisle.py`, `skyship.py`, `towers.py`; the palace's ground plan: `skyplan.py` |
| Far places | `wilds.py`, `cloister.py`, `seacourt.py`, `springs.py`, `soulbridge.py`, `pools.py`, `bones.py`, `drum.py`, `blades.py`, `demongate.py` |
| Nature | `grove.py` (trees and giants), `sprays.py` (leaves), `crags.py`, `rockface.py`, `tree.py` (the tree of ten suns) |
| Shared tools | `kit.py`, `timber.py`, `halls.py`, `yard.py`, `dragon.py`, `press.py` |
| From Poly Haven | `surfaces.py` (materials), `scans.py` (rocks, plants, goods) |

The skeleton of the people is set out twice, in `art/robe.py` and `src/entities/skeleton.ts`, and the two must stay in step.

Five scripts run with Node instead: `roads.mjs`, `ranges.mjs` (the mountains), `chart.mjs` (the map), `faces.mjs` (portraits) and `ink.mjs` (paper, silk and brush marks of the menus). After moving a place in `layout.ts`, run them in this order:

    node art/roads.mjs
    node art/ranges.mjs
    node art/roads.mjs
    npm run build && node art/chart.mjs

## Test

    npm run build
    npm run playtest

`tests/play.mjs` plays the built game in the installed Chrome: a new life, both towns, the sect, the demons, the animals, the four guardians, the far places, every road on foot. The whole run takes about ten minutes. Add names to run only some, for example `node tests/play.mjs wilds roads`. Two journeys run side by side; set `SIDE=1` on a machine with less than 16 GB of memory. Screenshots go to `artifacts`.

`tests/controls.mjs` checks keyboard, mouse and settings. `tests/phone.mjs` plays with a real local server and an emulated phone as the controller.

## Credits

- Scanned rocks, plants, goods and surface materials: [Poly Haven](https://polyhaven.com), CC0. They live from [donations](https://polyhaven.com/support-us).
- Fonts: Marcellus, Alegreya Sans and Kaushan Script, all under the SIL Open Font License 1.1, through [Fontsource](https://fontsource.org).
- Music and sounds are generated by code.
