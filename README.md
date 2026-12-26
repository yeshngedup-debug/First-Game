# Ninefold Sky

A 3D open-world cultivation game for the computer, built with three.js and TypeScript. All players share one world: choose one of eight characters and any of eight kinds of weapon, hunt spirit beasts together, build a sect wherever you like and go to war with it, find a master or a Dao partner, fly over a painted mountain land six kilometres across, and use your phone as the gamepad if you like.

## Play

    npm install
    npm run dev

Open the "Local" address it prints in Chrome or Edge. The game is made for a computer with a graphics card; Settings has four levels of detail, and "Auto" looks for the one your machine can hold.

At the gate, choose "Begin the path", a name and a password, whether you walk as a brother or a sister, and one of four characters for each. The name is yours alone. With the password you can come back from any computer. If this browser holds a journey from before the shared world, you can bring it along.

## One world for everybody

There is one realm, and the server keeps it. Nobody makes a world of their own.

**On the same Wi-Fi:** leave `npm run dev` running. The others open the address that the People page (P) shows, for example `http://192.168.0.20:5188`. If it does not open there, let Node.js through the computer's firewall.

**Over the internet:** the realm needs a computer that is always on and can be reached from outside. Copy the project there, with Node.js 22.18 or newer, then:

    npm install
    npm run build
    npm run realm

This serves the game and its realm together on port 5190. Put it behind a proxy with HTTPS, because passwords travel over this line.

| Setting | What it does |
|---|---|
| `PORT`, `HOST` | Where it listens: 5190, on every address |
| `REALM_DB` | The file that holds every journey, sect and bond: `data/realm.db`. Keep copies of it. |
| `REALM_PROXY=1` | Set this behind a proxy, so that each player counts by their own address |
| `REALM_ORIGINS` | Other sites whose pages may join, separated by commas |

`npm run dev` keeps its realm in `data/realm.db` as well. Only one server at a time can open the file. A plain static host can serve the pages, but not the realm.

What each player's computer reports about strength and damage is only checked roughly. Among friends that is enough; a realm open to strangers would need stricter rules.

### What you can do together

| | |
|---|---|
| Talk | Enter, then write. Tab changes between the world, those nearby, your team, your sect and a private word. `/bow`, `/wave` and `/cheer` are gestures. |
| Meet | Walk up to somebody and press E: team, duel, gift, master, pendants, private word. Y accepts what others ask, N declines. |
| Team | Up to five. You see each other on the map, share the spoils and draw in more qi when you sit together. |
| Dao partners | One man and one woman. It takes two Mirror Lotus and 30 spirit stones. Side by side they draw in twice the qi. |
| Master and disciple | Somebody at least a realm above can teach up to three. When a disciple catches up, both are rewarded. |
| Sects | Found one, or ask to join. Up to 40 members in four ranks, a shared chest and shared halls, on ground that you choose yourselves. Demons attack every quarter of an hour while somebody is at home. |
| Sect wars | One sect challenges another. Whoever breaks the other's heart stone wins. The strongest sect can take the Sky Palace. |
| Killing | Bare your blade with Z and you can strike other players. Heaven keeps count. |
| Duels | Friendly, in a ring of light. Wins count on the Renown page. |
| Stalls | Sell to each other at the Cloudharbour market, even while you are away. |
| Demon rifts | About every 18 minutes one opens somewhere for everybody. Three waves, then its master. Whoever helps to close it is thanked by the realm. |
| Spirit rain | Now and then, for five minutes, everybody who meditates draws in twice the qi. |
| Falling | Somebody near can help you up with E. |

Beasts, masters of camps, rifts and sect wars are the same for all. Quests, herbs, chests, companions and wild herds are each player's own.

### Where a sect stands

Open the Sect page and choose "Look for a place". You then walk or fly with the outline of the grounds before you: green where they fit, red where the land is too steep, too wet, too near a town or too near another sect (260 metres).

- The first place of a sect is free. A new sect in the wild pays 120 spirit stones, 16 bamboo and 6 ore, on Cloudrest Terrace 60 stones, and more where the ground has to be levelled.
- Moving costs the same, and a quarter more for every level of the Sect Hall. Halls, chest and members come along.

### Sect wars and the Sky Palace

- **Declaring:** an elder or the master challenges another sect on the People page. It costs 100 stones from the sect's chest. Somebody of the other sect has to be in the world.
- **Fighting:** both sides get two minutes to gather, then fight for ten. G takes you there. Break the heart stone in the middle of the enemy's grounds to win; every fallen defender weakens it as well. If it still stands at the end, the defenders win.
- **Winning:** the winner takes a quarter of the loser's chest, and renown. After that the loser is left in peace for half an hour. Nobody loses goods or gains guilt for a death in a war.
- **The Sky Palace** floats above the middle of the world. While it is empty, only the strongest sect may claim it, at the heart stone in its court. After that it changes hands only by war. Whoever holds it draws in much more qi there and keeps its own grounds below. If nobody of the sect comes for three days, it is empty again.

### Killing, and the hunt of Heaven

- **Z** bares your blade against other players, and Z again sheathes it. Your team, your sect, your Dao partner, your master and your disciples are never hit. Nobody can be attacked in the two towns, or for three minutes after being killed.
- **The slain** lose a tenth of the goods they carry to the killer, and they may take revenge without guilt.
- **Guilt:** every murder counts one, and two if the victim was at least four levels weaker. One is forgiven for every 20 minutes of play, and one for helping to close a demon rift.
- **At three** Heaven begins a hunt of ten minutes. Everybody in the world sees where you are, all the time, and no town protects you. Another murder adds two minutes, up to fifteen.
- **If the hunters kill you in time,** they share everything you carry by the damage each did. The one who did the most among those of a lower realm than yours takes your realm, and you are left with theirs.
- **If you live through it,** your guilt is gone.
- Leaving in the middle of a fight does not help: whoever is not back within 40 seconds counts as slain.

After a long journey through the whole world the game takes about 1.7 GB of graphics memory (High detail, 1080p).

## Use a phone as the controller

Phones cannot run the game itself, but one can steer it, held sideways like a gamepad.

1. On the computer, run `npm run dev` and open the "Local" address.
2. Choose "Use your phone as the controller" on the title screen or in Settings.
3. Scan the code with a phone on the same Wi-Fi.

In menus the phone becomes a trackpad for a pointer on the computer. If the phone sleeps or drops out, your hero waits until it is back. The shared world goes on meanwhile. If the page does not open on the phone, let Node.js through the computer's firewall, or press "Try another address".

The link is part of the game's own server (`npm run dev`, `npm run preview` or `npm run realm`), so it is not available from a plain static host.

## Controls

Every key can be changed in Settings.

| | Keys |
|---|---|
| Move, look | W A S D, mouse or arrows |
| Strike (hold for a chain of blows; every weapon has its own), dodge | left and right mouse button (or J, Shift) |
| Guard; raised just before a blow lands, it turns the blow | V, or the front side button of the mouse |
| Watch one enemy; flick the mouse sideways for the next | middle mouse button, or X |
| Jump, again in the air, then hold to glide | Space |
| Arts: six of your weapon, four that all share | 1 to 9, and 0 |
| Fly, once you have learnt to; from the sixth realm on, Void Step | F |
| Bare or sheathe your blade against other players | Z |
| Go to your sect when it is attacked, or to a war | G |
| Talk, gather, open, breathe in time | E |
| Meditate; in water, dive | C |
| In water: rise, leap out | Space |
| Mending Pill | Q |
| Up on your spirit beast, and down again | L |
| Take a picture | I |
| Break through to the next realm | R |
| The scroll: path, bag, sect, bonds, people, map | Tab, or K, B, T, O, P, M |
| Talk to the others | Enter |
| Accept or decline what somebody asks | Y, N |

## Characters

Each has a gift that nobody else has, and hits 12% harder with the weapon they grew up with. Settings changes the character at any time outside a fight, among those of the same gender.

| | Weapon | Gift |
|---|---|---|
| Cloud, the Wandering Sword | Sword | The first blow after a dodge is always critical |
| Night, the Wild Sabre | Sabre | Below 40% health, attack is 30% higher |
| Storm, the Dragon Spear | Spear | Runs 12% faster and dodges again 30% sooner |
| Tiger, the Iron Fist | Gauntlets | Health 12% higher, and every blow hurts 10% less |
| Plum, the Twin Swallows | Twin swords | Critical strikes come 10% more often |
| Ember, the Phoenix Dancer | War fans | Every enemy that falls gives back 5% of her health |
| Moon, the Frost Flute | Flute | Spirit returns 35% faster |
| Falcon, the Star Archer | Bow | Attack 18% higher against anybody more than 9 metres away |

## Weapons

Anybody can carry any weapon. Each kind has its own blows, its own six arts and its own way to fly.

| | How it fights | How it flies |
|---|---|---|
| Sword | Quick cuts and a long lunge | Standing on the blade |
| Sabre | Few blows, wide and heavy | Surfing low and wide on the broad of it |
| Spear | Thrusts from far off | Balancing on the shaft on one foot |
| Gauntlets | The fastest, at arm's length | With folded arms on a thundercloud |
| Twin swords | Two cuts to every blow | Skating, one blade under each foot |
| War fans | Sweeps of fire at everybody in front | On two wings of fire |
| Flute | Waves of sound that slow whoever hears them | Sitting in a crescent moon, playing |
| Bow | Arrows of starlight | Kneeling on an arrow as long as a boat |

There are three designs of every kind, 24 weapons in all. Bag (B) → Weapons shows them, what each costs to forge, and lets you change what you carry. The second design needs level 8 and a Sword Forge in your sect, the third level 20 and the forge at its third level. Tempering in the forge counts for all of them.

## Fighting

- **Red marks on the ground** fill up, and the blow lands when they are full. Dodge through it, or raise your guard just before.
- **A turned blow** costs nothing. It lays the attacker open, gives back spirit, and your next strike answers with the point for heavy damage. Bolts fly back to whoever threw them.
- **A held guard** lets a fifth of the damage through and costs spirit. Without spirit it breaks.
- **Footing** is the thin gold bar under an enemy's health. Heavy blows and turned blows fill it. When it is full the enemy reels, and everything hits harder until it recovers.
- **From the air:** strike from more than about two metres up to come down point first on everyone below. The higher you start, the harder you land.

## What there is to find

Twenty-two kinds of land lie between Jade Hollow, where a life begins, and the walls of mountains round them. The map marks a place once you have been there, and the people of the two towns talk about the rest. A few to start with:

- **In the sky:** about fifty floating isles. Rising winds lead from the plain to the largest, with the Palace of the Ninth Heaven on it.
- **Under water:** lakes and a sea to swim and dive in, and the Dragon King's court on its floor. The pearl on his seat lets you breathe water.
- **Hot ground:** flowing lava, geysers that throw you into the air, and springs that heal.
- **The Elderwood:** trees ninety metres tall. Toadstools throw off whoever lands on them, and a stair of fungus winds up the oldest trunk.
- **The Aurora Ice:** a wave that froze as it stood, under the northern lights.
- **The Hanging Cloister:** halls pinned to a cliff, a bell, and a wind that carries you on to the summit.
- **What the land gives:** spirit herbs, iron bamboo, black jade ore, mirror lotuses, immortal peaches, soul lilies, sky jade and chests. E walks up to it and takes it; step away before the hand closes and it stays where it is. All but the chests grow again.
- **Spoils:** what a beast or a chest gives leaps out, hangs in the air for a moment, each thing in its own shape, and then comes to you by itself. The brighter it shines, the more it is worth.
- **Living things:** herds of deer and water buffalo, hares, pandas in the bamboo, and cranes in a wedge over the lakes. They run from whoever runs at them. Sit in meditation and they come closer; a spirit herb wins one over.

## What there is to do besides the story

### Jobs for your sect

Every day three small jobs hang on the board of your sect: something to hunt, something to gather and something to carry to a waystone. Sect (T) → Tasks shows them and leads you there. Each pays spirit stones, qi and a little renown. When all three are done the elders open a chest, and every seventh full day a better one.

### The Frozen Pagoda

Ring its bells in the Frostjade Range and the sound carries you up to a court above the clouds, where somebody stronger answers on every floor.

- A master waits on every fifth floor. Behind each of them a later run can begin.
- The first time you clear a floor it pays. Every tenth floor makes attack and health 2% higher for good, up to ten times.
- Nobody can fly there. Whoever falls wakes at the door and keeps the floors they have cleared.
- Your team can join at any time, and whoever has fallen can go back up to them. Floors count for each player in order, so nobody is carried past their own. The page of the pagoda shows who has been highest.

### Two ways for every art

Three stages after you learn an art you can teach it one of two ways, on the Path page (K). It may hit harder, rest shorter, burn, freeze or heal you. The first choice is free; changing your mind costs spirit stones.

### The stories of your companions

Each of the four has a story in three chapters. They begin to tell it when you have grown close enough, and some of it is told where it happened, so travel there together. Whoever hears a story to its end is given a keepsake that lasts.

### A spirit beast

A spirit egg comes to you on reaching Foundation Establishment, Nascent Soul and Void Refinement. Bonds (O) → Spirit beasts lets you choose what hatches.

| | In a fight |
|---|---|
| Moon wolf | Bites fast |
| Maple fox | Throws foxfire from a distance |
| Mountain tiger | Strikes slowly and hard, at everything in front of it |
| Spirit deer | Closes your wounds |

It grows by eating and by hunting beside you. When it is grown it carries you with L, much faster than you can run. While you fly or swim it stays behind.

### The Ring of Nine Swords

An isle east of Cloudharbour. Every Monday nine names are written in its book, and you meet them one after another, alone and on foot. Nobody dies there, and a lost bout can be fought again at once. Each bout pays the first time you win it in a week, and there is no last one. On Monday the three who have won most are given a title, and the ten best a prize.

### What sleeps under the Aurora Ice

A colossus wakes there every Monday, one of three in turn. It is always as strong as whoever stands before it, and its health is counted in blows, so a beginner's strike is worth as much as an immortal's. Everybody in the realm strikes at the same one, and the more players have been around lately, the longer it lasts. When it falls, all who helped have a share. Alone it takes a good ten minutes, and what you have struck off stays off until the week is out.

### A cave of your own

From Foundation Establishment on, the map (M) offers you a cave for 1,500 spirit stones. Nobody else can go there. Twelve pieces of furniture can be bought for it, each in three styles, and set down wherever you like. Some are useful: tea once a day, herbs to pick, a censer that brings more qi from fights, a spring that heals.

### Clothes

The tailor at the Cloudharbour market sells ten dyes, and things to wear on the head, back and belt, for you, your companions and your spirit beasts. Two pieces cannot be bought and have to be won. The bag (B) → Clothes is where you put them on, and where you choose the title under your name.

### The upper heavens, and beginning again

The story goes on after you become a True Immortal: eight more steps, on three isles above the Frostjade Range. At their end waits a seat, and whoever sits down in it a second time may let go of everything and be born again. You keep your bag, sect, companions, cave, clothes and waystones, and one gift out of eight. Your realm and the story begin anew, in a world that hits harder and gives more. It can be done eight times.

### Pictures

I lets the eye go for a walk while your hero holds a pose. Choose the lens, the hour, the light and the shape of the picture, then press I again to save it. Alone, the world stands still; in the shared world it goes on, and a blow ends the picture.

## Realms

Ten realms of four stages each. Every few stages bring another art, ten in all, and each new realm changes what the body can do. The first six arts belong to the weapon in your hand; the table names those of the sword.

| Realm | What it brings |
|---|---|
| 1. Qi Condensation | A second jump, and gliding |
| 2. Foundation Establishment | Flying on your weapon |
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
| `src/data/heroes.ts`, `weapons.ts`, `arts.ts` | The eight characters, the 24 weapons, and the blows and arts of each kind. |
| `src/data/blood.ts`, `sects.ts`, `war.ts` | The rules of killing, of where a sect may stand, and of war. The server reads the same files. |
| `src/data/folk.ts` | The people of the towns: what they do, sell and say. |
| `src/data/tasks.ts`, `tower.ts`, `paths.ts`, `tales.ts`, `pets.ts` | The jobs of the day, the floors of the pagoda, the two ways of each art, the stories of the companions, and the spirit beasts. Each has a file of the same name or purpose in `src/systems`: `board.ts`, `tower.ts`, `tales.ts`, `pet.ts`. |
| `src/data/week.ts`, `home.ts`, `dress.ts`, `lives.ts` | The ring and the colossus, the cave and its furniture, clothes and dyes, and what a new life brings. In `src/systems`: `ring.ts`, `week.ts`, `home.ts`, `courts.ts` (the upper heavens) and `mirror.ts` (the tailor's mirror). |
| `src/world/layout.ts` | Where everything stands: lands, waters, isles, roads, winds. |
| `src/world/heightfield.ts` | Raises the land from that plan, in worker threads. |
| `src/world/*.ts` | One file for each thing in the world: `terrain`, `flora`, `sky`, `deep` (life under water), `lava`, `winds`, `falls`, `isles`, `skyland` (the palace), `sectland`, `settlement` (both towns), `features` (geysers and baths), `seacourt`, `cloister`, `wilds` (giants and ice), `courts` (the ring and the upper heavens), `hearth` (furniture). |
| `src/world/models.ts` | Loads sculpted models and says how each material takes the light. |
| `src/world/press.ts`, `blocks.ts` | Compress every picture while it loads, on the graphics card itself, to a quarter of the memory (BC7 for colour, BC5 for normals). The files stay small WebP pictures, so no extra build step is needed. Far places stand first and get their pictures a moment later. A card that cannot read such pictures gets the plain ones. |
| `src/world/life.ts` | Boats, birds, banners and mills, moved by three.js animation clips. |
| `src/entities` | People and beasts: skeletons, how they move (`stride.ts` for people, `prowl.ts` for four legs, `fiend.ts` for two, `critters.ts` for wings, coils and eight legs), what makes one movement flow into the next (`flow.ts`), the strokes of the sword (`blows.ts`) and of the other weapons (`heavy.ts`, `light.ts`), how each kind is held (`styles.ts`) and flown (`mounts.ts`), cloth and hair (`drape.ts`), how they flinch when struck (`jolt.ts`), faces (`figure.ts`), dyes and finery (`garb.ts`). |
| `src/systems` | Player, enemies, wild animals, townspeople, sect, partners, wonders, tribulation, quests, effects (`vfx.ts`; `strokefx.ts` and `trail.ts` for the sword, `sparks.ts` for struck steel), the arts of the other weapons (`schools.ts`, with `shapes.ts`, `flakes.ts` and `spirits.ts`), choosing ground for a sect (`survey.ts`), and taking pictures (`photo.ts`). |
| `server/realm.mjs` | The rules of the shared world: who is there, talk, teams, sects, bonds, trade, rifts, and whose computer moves which beasts. `blood.mjs` keeps the rules of killing and `war.mjs` those of sect wars, `week.mjs` counts what begins anew every Monday. `realm-link.mjs` carries it over the network, `host.mjs` serves the finished game with it. |
| `src/net` | The player's side of it: `realm.ts` (the line), `fellow.ts` (the others as you see them), `herd.ts` (shared beasts and rifts), `duel.ts`, `blood.ts` and `foe.ts` (killing and the hunt), `war.ts`, `pose.ts`. |
| `src/ui` | The display, the scroll and the map; `society.ts` for everything about other players, `leisure.ts` for the ring, the cave, clothes and new lives. |
| `src/core/keys.ts` | Everything the player can do, and its key. |
| `src/pad`, `pad.html`, `server/phone-link.mjs` | The phone controller and its link to the game. |

Add `?debug` to the address to reach the running game as `game` in the browser console.

## Make or change a model

Models are sculpted by scripts in `art`, run with the free program [Blender](https://www.blender.org) 5.3. The command is at the top of each script, for example:

    blender -b --factory-startup --python art/wilds.py -- src/assets/wilds.glb

Set `DRAFT=1` for a quick look. A model that is missing or damaged is left out or replaced by a plain one built in code, so the game still opens.

| | |
|---|---|
| People | `hero.py`, `heroes.py`, `folk.py`, `townsfolk.py`; what they carry: `sword.py`, `armory.py` (the weapons of the players, and what they fly on), `arms.py` (those of the companions), with the tools in `forge.py`; the hand of the Heaven-Toppling Palm: `hand.py`; their tailor's kit: `robe.py` |
| Demons | `demons.py` (beasts, generals, gaolers, the king), `ghosts.py` (corpse and bride); their tools: `flesh.py`, `anatomy.py` |
| Animals | `beasts.py` (boar, fox, crane, ape, tortoise), `monsters.py` (tigers, serpent, spider, scorpion, warden), `wildlife.py` (deer, hare, panda, buffalo), `myths.py` (dragon, phoenix, qilin, black tortoise), `wolf.py`. The white tiger is in `monsters.py` |
| Towns and sect | `street.py`, `canal.py`, `harbour.py`, `house.py`, `sect.py`, `sectgate.py`, `wayside.py`, `waystone.py`, `teaset.py` |
| Sky | `skypalace.py`, `skyisle.py`, `skyship.py`, `towers.py`; the palace's ground plan: `skyplan.py` |
| Far places | `wilds.py`, `cloister.py`, `seacourt.py`, `springs.py`, `soulbridge.py`, `pools.py`, `bones.py`, `drum.py`, `blades.py`, `demongate.py` |
| Nature | `grove.py` (trees and giants), `sprays.py` (leaves), `crags.py`, `rockface.py`, `tree.py` (the tree of ten suns) |
| Shared tools | `kit.py`, `timber.py`, `halls.py`, `yard.py`, `dragon.py`, `press.py` |
| From Poly Haven | `surfaces.py` (materials), `scans.py` (rocks, plants, goods) |

The skeleton of the people is set out twice, in `art/robe.py` and `src/entities/skeleton.ts`, and the two must stay in step.

Five scripts run with Node instead: `roads.mjs`, `ranges.mjs` (the mountains), `chart.mjs` (the map), `faces.mjs` (portraits, and the pictures of the weapons) and `ink.mjs` (paper, silk and brush marks of the menus). After moving a place in `layout.ts`, run them in this order:

    node art/roads.mjs
    node art/ranges.mjs
    node art/roads.mjs
    npm run build && node art/chart.mjs

## Test

    npm run build
    npm run playtest

`tests/play.mjs` plays the built game in the installed Chrome: a new life, all eight characters, every blow and art of every weapon, what the land, the fallen and the chests give, both towns, the sect and choosing its ground, a duel with every kind of guard, the demons, the animals, the four guardians, the jobs of a sect, the pagoda, the ways of the arts, a spirit beast, taking a picture, the ring and the colossus, a cave and its furniture, clothes, the upper heavens and a second life, the far places, every road on foot. The whole run takes about a quarter of an hour. Add names to run only some, for example `node tests/play.mjs wilds roads`. Two journeys run side by side; set `SIDE=1` on a machine with less than 16 GB of memory. Screenshots go to `artifacts`.

`tests/controls.mjs` checks keyboard, mouse and settings. `tests/phone.mjs` plays with a real local server and an emulated phone as the controller. `tests/realm-server.mjs` checks the rules of the shared world without a browser, and `tests/realm.mjs` sends two players into it, each in a browser of their own. The tests open the game with `?debug&solo`, which leaves the shared world out.

## Credits

- Scanned rocks, plants, goods and surface materials: [Poly Haven](https://polyhaven.com), CC0. They live from [donations](https://polyhaven.com/support-us).
- Fonts: Marcellus, Alegreya Sans and Kaushan Script, all under the SIL Open Font License 1.1, through [Fontsource](https://fontsource.org).
- Music and sounds are generated by code.
