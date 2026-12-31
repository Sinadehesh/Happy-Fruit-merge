// --- HAPPY FRUIT MERGE ---
// Drop fruit, merge two of the same into the next one, and don't let the box fill up.

const Engine = Matter.Engine,
      Render = Matter.Render,
      Runner = Matter.Runner,
      Bodies = Matter.Bodies,
      Body = Matter.Body,
      Composite = Matter.Composite,
      Events = Matter.Events,
      Vertices = Matter.Vertices;

// Game events for the metagame (meta.js: levels, quests, Gem Rush, home menu, tutorial)
const gameEvents = {};
function onGame(name, fn) { (gameEvents[name] = gameEvents[name] || []).push(fn); }
function emitGame(name, ...args) { (gameEvents[name] || []).forEach(fn => fn(...args)); }

const GAME_WIDTH = 450;
const GAME_HEIGHT = 640;   // 20% shorter than the original 800
const DANGER_Y = 150;      // keep in sync with .danger-line in index.html
const DROP_TIERS = 5;      // random drops come from the 5 smallest items

// Modes, picked with ?mode=fruit / ?mode=animal / ?mode=cars / ?mode=rocks / ?mode=sweets
// (cars-flat, cars-candy are other car art styles).
// Sprite index = tier.
// `tiers` is the size (radius) of each tier; its length is the number of merge levels.
const ELEVEN_TIERS = [20, 30, 40, 55, 70, 85, 100, 120, 145, 170, 200];
const CAR_TIERS = [22, 30, 40, 52, 64, 78, 92, 108, 125, 145, 168, 195];
const CAR_SPRITES = ['01_toyota_corolla', '02_fiat_500', '03_vw_bus', '04_jeep_wrangler', '05_ford_mustang', '06_toyota_supra', '07_nissan_gtr', '08_mercedes_g_class', '09_porsche_911', '10_lamborghini_aventador', '11_ferrari_laferrari', '12_bugatti_chiron'];
const MODES = {
    'fruit': {
        background: '#e8f8f5',
        tiers: ELEVEN_TIERS,
        sprites: [
            'assets/farm/01_seed.webp', 'assets/farm/02_sprout.webp', 'assets/farm/03_strawberry.webp',
            'assets/farm/04_tomato.webp', 'assets/farm/05_corn.webp', 'assets/farm/06_carrot.webp',
            'assets/farm/07_cabbage.webp', 'assets/farm/08_pumpkin.webp', 'assets/farm/09_watermelon.webp',
            'assets/farm/10_golden_apple.webp', 'assets/farm/11_sunflower.webp'
        ]
    },
    'animal': {
        background: '#fdedec',
        tiers: ELEVEN_TIERS,
        sprites: [
            'assets/barn/01_egg.webp', 'assets/barn/02_chick.webp', 'assets/barn/03_chicken.webp',
            'assets/barn/04_piglet.webp', 'assets/barn/05_pig.webp', 'assets/barn/06_calf.webp',
            'assets/barn/08_cow.webp', 'assets/barn/09_horse.webp', 'assets/barn/10_alpaca.webp',
            'assets/barn/11_bull.webp', 'assets/barn/12_unicorn.webp'
        ]
    },
    'cars': {
        background: '#eaf2f8',
        tiers: CAR_TIERS,
        sprites: CAR_SPRITES.map(name => `assets/cars/${name}.webp`)
    },
    'cars-flat': {
        background: '#eaf2f8',
        tiers: CAR_TIERS,
        sprites: CAR_SPRITES.map(name => `assets/cars_flat/${name}.webp`)
    },
    'cars-candy': {
        background: '#fdf2f8',
        tiers: CAR_TIERS,
        sprites: CAR_SPRITES.map(name => `assets/cars_candy/${name}.webp`)
    },
    'rocks': {
        background: '#f4ecf7',
        // rocks fill their whole picture, so they're drawn a bit smaller than the fruit for the same level
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: [
            'assets/rocks/01_pebble.webp', 'assets/rocks/02_sandstone.webp', 'assets/rocks/03_coal.webp',
            'assets/rocks/04_malachite.webp', 'assets/rocks/05_rose_quartz.webp', 'assets/rocks/06_amethyst_geode.webp',
            'assets/rocks/07_turquoise.webp', 'assets/rocks/08_gold_nugget.webp', 'assets/rocks/09_ruby.webp',
            'assets/rocks/10_opal.webp', 'assets/rocks/11_star_sapphire.webp', 'assets/rocks/12_diamond.webp'
        ]
    },
    // Gem Jar's unlockable gem sets (GAME.skins): same sizes and levels as rocks, another look
    'crystal': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: [
            'assets/crystal/01_frosted_quartz.webp', 'assets/crystal/02_clear_quartz.webp', 'assets/crystal/03_citrine.webp',
            'assets/crystal/04_fluorite.webp', 'assets/crystal/05_celestite.webp', 'assets/crystal/06_pink_spinel.webp',
            'assets/crystal/07_lapis_lazuli.webp', 'assets/crystal/08_fire_agate.webp', 'assets/crystal/09_bismuth.webp',
            'assets/crystal/10_watermelon_tourmaline.webp', 'assets/crystal/11_ametrine.webp', 'assets/crystal/12_crystal_heart.webp'
        ]
    },
    'ocean': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_sea_glass', '02_pearl', '03_red_coral', '04_abalone', '05_amber', '06_larimar', '07_jellyfish', '08_black_pearl',
            '09_ammolite', '10_paraiba', '11_conch_pearl', '12_ocean_diamond'].map(n => `assets/ocean/${n}.webp`)
    },
    'royal': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_jade', '02_carnelian', '03_citrine', '04_aquamarine', '05_amethyst_heart', '06_pink_sapphire', '07_emerald', '08_tanzanite',
            '09_ruby', '10_black_opal', '11_star_sapphire', '12_royal_diamond'].map(n => `assets/royal/${n}.webp`)
    },
    'cosmic': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_space_pebble', '02_asteroid', '03_comet', '04_moon', '05_mars', '06_earth', '07_gas_giant', '08_saturn',
            '09_sun', '10_black_hole', '11_galaxy', '12_universe_gem'].map(n => `assets/cosmic/${n}.webp`)
    },
    'volcano': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_pumice', '02_obsidian', '03_sulfur', '04_garnet', '05_blue_fire', '06_peridot', '07_fire_opal', '08_magma_glass',
            '09_sunstone', '10_molten_gold', '11_phoenix_egg', '12_dragons_eye'].map(n => `assets/volcano/${n}.webp`)
    },
    // Gem Jar's sets that open with stars in the Gem Mine (GAME.skins mineStars)
    'pixel': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_pebble', '02_copper_coin', '03_slime', '04_potion', '05_heart', '06_gold_coin', '07_magic_orb', '08_emerald',
            '09_ruby', '10_chest', '11_crown', '12_pixel_diamond'].map(n => `assets/pixel/${n}.webp`)
    },
    'odd': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_pillow', '02_cube', '03_pyramid', '04_cloud', '05_mushroom', '06_drop', '07_spiral_shell', '08_clover',
            '09_spinning_top', '10_bell', '11_infinity', '12_crystal_planet'].map(n => `assets/odd/${n}.webp`)
    },
    'cyber': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_circuit_stone', '02_chip', '03_power_cell', '04_gear', '05_led_dome', '06_data_crystal', '07_energy_orb', '08_holo_cube',
            '09_robot_heart', '10_chrome_star', '11_processor', '12_quantum_diamond'].map(n => `assets/cyber/${n}.webp`)
    },
    'neon': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_pebble', '02_heart', '03_triangle', '04_hexagon', '05_drop', '06_moon', '07_star', '08_rhombus',
            '09_cloud', '10_cats_eye', '11_crown', '12_rainbow_diamond'].map(n => `assets/neon/${n}.webp`)
    },
    'pets': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_bunny', '02_chick', '03_duckling', '04_piglet', '05_frog', '06_hamster', '07_fox', '08_kitten',
            '09_whale', '10_lion_cub', '11_unicorn', '12_baby_dragon'].map(n => `assets/pets/${n}.webp`)
    },
    // Gem Jar's set that opens with a level (GAME.skins level): real things in their true order of size, from a
    // quark to a one-celled animal (a quark, two quarks, a proton, a helium nucleus, an atom, water, sugar, DNA, a
    // virus, a bacterium, a cell with a nucleus, an amoeba)
    'atoms': {
        background: '#f4ecf7',
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: ['01_quark', '02_pion', '03_proton', '04_helium_nucleus', '05_atom', '06_water', '07_glucose', '08_dna',
            '09_virus', '10_bacterium', '11_living_cell', '12_amoeba'].map(n => `assets/atoms/${n}.webp`),
        // what each level is called, and a true line about it (shown when it is made for the first time: THE SWIRL)
        names: ['Quark', 'Pion', 'Proton', 'Helium nucleus', 'Atom', 'Water', 'Glucose', 'DNA', 'Virus', 'Bacterium', 'Living cell', 'Amoeba'],
        facts: ['The smallest building block of matter.', 'A quark and an antiquark, bound together.', 'Three quarks. Every atom has protons.',
            'Two protons and two neutrons. Stars make these.', 'A nucleus with electrons around it.', 'Two hydrogen atoms and one oxygen: H2O.',
            'Sugar: the fuel of living cells.', 'The code of life, only 2 nanometres wide.', 'Tiny, and not alive on its own.',
            'A whole living thing in one tiny cell.', 'A cell with a nucleus, like the cells in you.', 'A one-celled creature, almost big enough to see!']
    },
    'sweets': {
        background: '#fdf2f8',
        // like rocks, sweets fill most of their picture
        tiers: [20, 28, 37, 48, 60, 73, 87, 102, 118, 136, 156, 178],
        sprites: [
            'assets/sweets/01_jelly_bean.webp', 'assets/sweets/02_gummy_bear.webp', 'assets/sweets/03_peppermint.webp',
            'assets/sweets/04_marshmallow.webp', 'assets/sweets/05_macaron.webp', 'assets/sweets/06_chocolate_truffle.webp',
            'assets/sweets/07_cupcake.webp', 'assets/sweets/08_donut.webp', 'assets/sweets/09_ice_cream.webp',
            'assets/sweets/10_caramel_pudding.webp', 'assets/sweets/11_lollipop.webp', 'assets/sweets/12_celebration_cake.webp'
        ]
    }
};
const params = new URLSearchParams(location.search);
// Rocks became its own game (gems/): old links go there
if (!GAME.mode && params.get('mode') === 'rocks') location.replace('gems/' + (params.get('size') ? '?size=' + params.get('size') : ''));
const MODE = GAME.mode || (MODES[params.get('mode')] ? params.get('mode') : 'fruit');
// Gem sets (GAME.skins): the same game and saves with another look. The first is always open; each next one
// opens by making the gems GAME.unlocks asks for (counted from the moment the set before it opened), in order.
// The chosen set is remembered.
const UNLOCK_KEY = `${GAME.id}.unlock`;
const UNLOCK = (() => { try { const v = JSON.parse(localStorage.getItem(UNLOCK_KEY)); return v && typeof v === 'object' ? { ...v } : {}; } catch (e) { return {}; } })();
UNLOCK.opened = UNLOCK.opened | 0;                                 // how many sets after the first are open
UNLOCK.made = Array.isArray(UNLOCK.made) ? UNLOCK.made.map(n => n | 0) : [];      // gems made toward the next one, per level
// The unlock link, to try every set without playing for it: ?unlock=all opens all the gem sets in this browser
// (UNLOCK.all), ?unlock=off closes them again; the sets earned by playing stay open and their progress is kept.
// (The app has no address bar, so it works on the web only.)
const UNLOCK_LINK = ['all', 'off'].includes(params.get('unlock')) ? params.get('unlock') : null;
if (UNLOCK_LINK) {
    UNLOCK.all = UNLOCK_LINK === 'all';
    try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(UNLOCK)); } catch (e) {}
    params.delete('unlock');
    try { history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash); } catch (e) {}
}
const SKINS = (GAME.skins || []).filter(sk => MODES[sk.id]);
// (a set with `mineStars` opens with that many stars in the Gem Mine instead, mine.js; one with `level` at that
// level of the player, meta.js, whose profile is read here since this runs first)
const playerLevel = () => { try { return (JSON.parse(localStorage.getItem(`${GAME.id}.profile`)) || {}).level | 0; } catch (e) { return 0; } };
const skinOpen = i => UNLOCK.all ? !!SKINS[i] : !SKINS[i] ? false : SKINS[i].mineStars ? Mine.totalStars() >= SKINS[i].mineStars
    : SKINS[i].level ? playerLevel() >= SKINS[i].level : i <= UNLOCK.opened;
const SKIN = (() => {
    if (!SKINS.length) return null;
    let id = null;
    try { id = localStorage.getItem(`${GAME.id}.skin`); } catch (e) {}
    return SKINS.find((sk, i) => sk.id === id && skinOpen(i)) || SKINS[0];
})();
const SPRITES = MODES[SKIN ? SKIN.id : MODE].sprites;
// A floating set (GAME.skins float: the Cosmic Gems) turns gravity around: gems are let go at the bottom of the
// jar and float up, the higher the level the faster and harder they rise (the weight below, the other way up),
// the jar fills from the top down and the line is near the bottom. In every mode (the Gem Mine's jars are turned
// upside down too). The physics is the plain game's mirror image, so it is just as hard.
const FLOAT = !!(SKIN && SKIN.float);
const DOWN = FLOAT ? -1 : 1;                        // the way gems fall: down (1) or up (-1)
const flipY = y => FLOAT ? GAME_HEIGHT - y : y;     // a height in a plain jar, measured from its top, in this jar
// Daily Challenge (GAME.daily, opened with ?daily): one special game a day, see DAILY CHALLENGE below
const DAILY = !!GAME.daily && params.has('daily');
// Gem Rush (GAME.rush, opened with ?rush): a 90-second race for points (the clock is in meta.js); not saved
const RUSH = !!GAME.rush && params.has('rush') && !DAILY;
// Gem Mine (GAME.mine, opened with ?mine=N): stage N, with its goal, drops, crates and jar shape (mine.js). Not saved.
const MINE = Mine.N;
// A water set (GAME.skins water: the Ocean Jewels): the jar is full of water and every gem floats or sinks by its
// level, see WATER below. Not in the Gem Mine, whose stages are built for gems that fall to the floor.
// (water: true, or an object that changes some of these numbers)
const WATER = SKIN && SKIN.water && !FLOAT && !MINE ? Object.assign({
    y: 195,            // where the water's surface is (the line is at DANGER_Y)
    floaters: 3,       // how many of the lowest levels float
    light: -0.75,      // what the lowest level weighs under water, x its weight in the air (below 0: it floats)
    lightTop: -0.2,    // ... and the highest level that still floats
    heavy: 0.5,        // ... the first level that sinks
    heavyTop: 1,       // ... and the highest level of all
    drag: 0.016,       // how much the water slows a gem (added to its air friction), and
    dragFast: 0.003    // ... how much more for every px a step it moves, so a gem that plunges in is braked hard
}, SKIN.water === true ? null : SKIN.water) : null;
// A volcano set (GAME.skins erupt: the Volcano Gems): merges heat the volcano, and when it is full the player gets a
// lava bomb to drop, see LAVA BOMB below. Not in the Gem Mine, whose stages are measured without it.
// (erupt: true, or an object that changes these numbers)
const ERUPT = SKIN && SKIN.erupt && !MINE ? Object.assign({
    full: 70,     // how much heat fills the bar; a merge adds the level of the gem it makes
    blast: 110,   // the bomb burns the gems whose middle is within this many px of where it goes off...
    burns: 5,     // ...of this many lowest levels (the ones that are dropped); the gems made by merging are too tough
    size: 24      // the bomb's own size (its radius, like TIERS)
}, SKIN.erupt === true ? null : SKIN.erupt) : null;
// A shock-wave set (GAME.skins wave: the Crystal Cave): every merge goes off with a blast that throws the gems
// near it away, see SHATTER WAVE below. Not in the Gem Mine, whose stages are measured without it.
// (wave: true, or an object that changes these numbers)
const WAVE = SKIN && SKIN.wave && !MINE ? Object.assign({
    reach: 3.2,     // how far the blast goes: this x the size of the gem that was made...
    extra: 70,      // ...and this many px more
    push: 9,        // how hard it throws a gem right at the merge, px a step, for the smallest gem made...
    more: 1.1,      // ...and this much harder for every level above it
    lift: 0.9,      // every gem it throws is also tossed up by this much of its throw (so one on the floor flies too)
    most: 17,       // no gem is thrown faster than this by one blast...
    fastest: 22     // ...nor faster than this by several that add up (22 is enough to fly from the floor to the rim)
}, SKIN.wave === true ? null : SKIN.wave) : null;
// A rubber set (GAME.skins rubber: the Odd Shapes): everything is bouncy, see RUBBER below. Not in the Gem Mine,
// whose stages are measured without it. (rubber: true, or an object that changes these numbers)
const RUBBER = SKIN && SKIN.rubber && !MINE ? Object.assign({
    bounce: 0.9,    // how much of its speed the smallest gem keeps when it bounces...
    less: 0.03,     // ...each level above it keeps this much less...
    least: 0.55     // ...but never less than this
}, SKIN.rubber === true ? null : SKIN.rubber) : null;
// A blocks set (GAME.skins blocks: the Pixel Treasure): every gem is a square block that falls straight down and
// never rolls or turns, see BLOCKS below. Not in the Gem Mine, whose stages are built for gems that roll.
// (blocks: true, or an object that changes these numbers)
const BLOCKS = SKIN && SKIN.blocks && !MINE && !FLOAT ? Object.assign({
    side: 1.6,      // a block's side, x the gem's size (its radius): a little less room than the round gem takes
    drops: 5        // how many of the smallest kinds are dropped
}, SKIN.blocks === true ? null : SKIN.blocks) : null;
// A clash set (GAME.skins clash: the Volcano Gems): a gem let go onto one far above it in level burns up with it and
// leaves a cinder, see FIRE AND STONE below. Not in the Gem Mine. (clash: true, or an object that changes these numbers)
const CLASH = SKIN && SKIN.clash && !MINE ? Object.assign({
    apart: 4,       // the two burn when their levels are more than this apart
    any: false,     // false: only a gem that is let go burns, with the gem it lands on. true: any two such gems that touch
    cinder: 1,      // what is left is a cinder as big as a gem this many levels under the bigger one (0: nothing is left)
    breaks: 7,      // a cinder breaks when a gem of this level or more is made right beside it:
    fresh: 70,      // ...within this many steps of being made (it grows for 30 and settles),
    beside: 10,     // ...with no more than this many px between the two
    points: 0,      // points for every level of each gem that burns
    broken: 60      // points for breaking a cinder
}, SKIN.clash === true ? null : SKIN.clash) : null;
// A lava set (GAME.skins lava: the Volcano Gems): the volcano asks for a stone, and its lava rises with every drop
// until it is made, or it erupts, see THE VOLCANO below. Not in the Gem Mine, nor in the Daily Challenge (whose goal
// is the day's own). (lava: true, or an object that changes these numbers)
const LAVA = SKIN && SKIN.lava && !MINE && !FLOAT && !DAILY ? Object.assign({
    top: 120,           // how high the lava can rise, px above the floor: there the volcano erupts
    asks: [3, 4, 4, 5, 4, 5, 6, 5, 4, 6, 5, 6, 5, 7],   // the stones it asks for, by level, in this order...
    again: 10,          // ...and when they are through, the last this many again, and again
    drops: { 3: 4, 4: 5, 5: 7, 6: 9, 7: 12 },     // by the level asked: the lava is at the top after this many drops without it
    wait: 110,          // physics steps from that last drop until it erupts (the stone may still be made meanwhile)
    up: 0.5,            // how fast the lava rises to where it should be, px a step...
    down: 2.5,          // ...and how fast it sinks
    sunk: 7,            // the gems lie this deep in it (the picture only: the floor is that much under its surface)
    bonus: 25,          // points for making the stone: this x its level
    cinders: 3,         // an eruption throws this many cinders into the jar...
    cinder: 32,         // ...of this size (their radius, px)
    toss: 9             // ...and tosses the gems up this fast, px a step, for the smallest (less for bigger ones)
}, SKIN.lava === true ? null : SKIN.lava) : null;
let lavaAsk = 0;        // (THE VOLCANO) how many stones it has asked for before this one
let lavaDrops = 0;      // ...how many gems have been let go since it asked
let lavaY = 0;          // ...how high the lava stands now, px above the floor
let eruptIn = -1;       // ...steps until it erupts (-1: it is not about to)
// A heat set (GAME.skins heat: the Volcano Gems): the jar stands on lava and is hotter the nearer to it; every stone
// stands so much heat, and one that is left in more melts and raises the lava, see THE HEAT below. Not in the Gem
// Mine. (heat: true, or an object that changes these numbers)
const HEAT = SKIN && SKIN.heat && !SKIN.lava && !MINE && !FLOAT ? Object.assign({
    base: 26,           // the lava the jar starts with, px above the floor
    range: 200,         // the heat reaches this far above the lava: full at its surface, none from this height up
    // by level: how much of the full heat a stone stands (pumice 30% ... fire opal 90%; from magma glass on, all of it).
    // From blue fire (level 5) on a stone can lie on the lava itself: its middle is high enough over it.
    stands: [0.3, 0.4, 0.5, 0.6, 0.75, 0.82, 0.9, 1, 1, 1, 1, 1],
    gain: 0.36,         // with every gem that is let go, a stone in too much heat gets hotter by this x how much too hot its place is...
    least: 0.04,        // ...but never by less than this...
    cool: 0.25,         // ...and a stone in heat it stands cools by this much; at 1 it melts
    volume: 2,          // a stone that melts raises the lava by its size (its area / the jar's width) x this: molten, it takes more room
    up: 0.5,            // how fast the lava rises to where it should be, px a step
    sunk: 7             // the gems lie this deep in it (the picture only: the floor is that much under its surface)
}, SKIN.heat === true ? null : SKIN.heat) : null;
let lavaWant = HEAT ? HEAT.base : 0;   // (THE HEAT) how high the lava should stand: it comes up as stones melt
// A glitch set (GAME.skins glitch: the Pixel Treasure): at every merge gems vanish and come back somewhere else, at
// random, see GLITCH below. Not in the Gem Mine. (glitch: true, or an object that changes these numbers)
const GLITCH = SKIN && SKIN.glitch && !MINE && !FLOAT ? Object.assign({
    gems: 1,        // how many gems jump at each merge
    wait: 16,       // physics steps from the merge until they go (the merge is seen first)
    tries: 50       // tries at finding a free place for one (none found: it stays where it is)
}, SKIN.glitch === true ? null : SKIN.glitch) : null;
// A wired set (GAME.skins wires: the Cyber Circuit): touching gems are wires, and a spark merges two alike gems that
// a short chain of them links, see WIRES below. Not in the Gem Mine, whose stages are measured without it.
// (wires: true, or an object that changes these numbers)
const WIRES = SKIN && SKIN.wires && !MINE ? Object.assign({
    links: 2,       // how many gems may lie between the two (they touch each other in a row)
    live: 45,       // physics steps a gem that has just landed can send its spark...
    chain: false,   // ...and whether a gem that has just been made can too (with it a test bot's score triples)
    every: 4,       // steps between two looks for a pair to link
    hop: 5          // steps the spark takes from one gem to the next
}, SKIN.wires === true ? null : SKIN.wires) : null;
// A beat set (GAME.skins beat: the Neon Nights): the jar pulses to a beat and the gems dance to it: on every beat
// alike gems hop toward each other, or apart when the last gem was let go off the beat; a gem let go on the beat also
// doubles the points of the merge it makes, see THE BEAT below. Not in the Gem Mine.
// (beat: true, or an object that changes these numbers)
const BEAT = SKIN && SKIN.beat && !MINE ? Object.assign({
    within: 95,     // how close to a beat the gem must be let go, ms either side
    times: 2,       // the points of its merge are multiplied by this
    hop: 1.8,       // on every beat a gem with a like in the jar hops toward it: this fast, px a step, for the smallest gem...
    up: 2.6,        // ...and this fast up, so it clears the bumps of the pile...
    less: 0.2,      // ...a bigger gem less: both divided by 1 + this x the levels it is above the smallest
    reach: 300,     // a like further off than this does not call it (px between their middles)
    apart: 170      // out of tune, a gem hops away only from a like nearer than this
}, SKIN.beat === true ? null : SKIN.beat) : null;
let inTune = true;   // (THE BEAT) the last gem was let go on the beat (or none has been yet): alike gems hop together; false: apart
// Reverse size (?size=reverse): the higher the level, the smaller the item.
// (Not in the Daily Challenge, which is the same game for everyone, nor in Gem Rush or the Gem Mine.)
const REVERSE = params.get('size') === 'reverse' && !DAILY && !RUSH && !MINE;
// A swirl set (GAME.skins swirl: the Spiral Atoms): a round jar with no pile in it, which holds a set number of
// items (the seats): every item circles a bigger one, in orbits within orbits, by a law that every merge changes,
// see THE SWIRL below. Not in the Gem Mine, nor with reversed sizes (those are a pile's: the set is plain gems then).
// (swirl: true, or an object that changes these numbers)
const SWIRL = SKIN && SKIN.swirl && !MINE && !FLOAT && !REVERSE ? Object.assign({
    // the sizes of the items, px, from the first level to the last: a gentler ladder than the other sets' 20 to 178,
    // so that orbits within orbits fit in the jar, and gentler still at the top, so that every level can be made:
    // two of a level fit beside the one in the middle that is a level bigger, up to the last but one
    // (76 + 6 + 2 x 68 = 218, inside the wall at 219; two of the last but one meet in the middle)
    sizes: [16, 19, 23, 28, 34, 40, 48, 56, 62, 68, 76, 86],
    x: 225, y: 416,   // the middle of the jar
    ring: 222,        // the jar: round, this big (the inside of its wall); it touches the sides and the bottom of the board
    mouth: 45,        // ...and open at the top, this many degrees either side of straight up: items are let go through there
    edge: 3,          // everything keeps this far inside the wall, px
    seats: 12,        // THE SEATS: the jar holds this many items, whatever their size;
    grace: 180,       // ...with more than that in it for this many steps (the countdown: 3, 2, 1), the jar is full
    free: 5,          // Keep Going takes the smallest items out until this many seats are free
    swell: 0.5,       // the orbits take up this much of the jar when it is all but empty, and all of it when every seat is taken,
    far: 90,          // ...with never more room than this between one orbit and the next, px
    chaos: 12,        // the first merges of a game the orbits are wild: the items stray from their places, a little less with each one
    order: 0.25,      // ...how much order there is at the very start (1: all of it)
    wander: 40,       // ...and how far an item strays when there is none, px
    ones: 4,          // only level 1 is dropped until an item of this level has been made,
    twos: 6,          // ...then levels 1 and 2 until one of this level has; from then on the usual kinds, at random
    gap: 6,           // room between an item (with all that circles it) and the next, px
    turn: 2.1,        // how fast: an item on an orbit of r px round the middle goes round at turn / (r + soft) a step,
    soft: 60,         // ...so a small orbit is quicker than a wide one, but never wild
    most: 3.4,        // no item goes round its orbit faster than this, px a step,
    spin: 0.07,       // ...nor than this, a step (a full turn in about a second)
    near: 24,         // an item that takes its place on an orbit this near its like (px between the two) comes together with it,
    meet: 300,        // ...and the two take one seat between them for as long as it takes, but no longer than this many steps
    close: 0.003,     // how fast two items that are to meet close up on their orbit, each (the angle a step: from opposite sides in 7 s)
    spread: 0.04,     // how fast the items on an orbit spread out evenly round it (the part of the difference made up each step)
    hold: 0.14,       // an item that is not at its place goes this part of the way there each step,
    reach: 4.5,       // ...but no faster than this, px a step
    touch: 0.97,      // alike items merge when they are this near (x the two sizes together)
    drop: 10,         // how fast an item that was let go falls into the jar, px a step
    blend: 94,        // steps over which the orbits go from one law to the next after a merge (1.2 s)
    breath: 0.025,    // how much the one in the middle swells and shrinks as it turns (the picture only)
    trail: 7          // every item leaves a faint trail this many seconds long, which draws the figure it makes (0: none)
}, SKIN.swirl === true ? null : SKIN.swirl) : null;
let swirlMerges = 0;   // (THE SWIRL) how many merges this game has had: the swirl's pattern follows it
let swirlTop = 0;      // ...and the highest level made in it so far (0: level 1): what is dropped follows it
// A pairs set (GAME.skins twins: the Royal Treasury): every drop is a pair of gems, mirrored left and right, see
// ROYAL PAIRS below. Not in the Gem Mine, whose stages count on one gem a drop.
// (twins: true, or an object that changes this)
const TWINS = SKIN && SKIN.twins && !FLOAT && !MINE ? Object.assign({
    same: false     // false: the two are of different levels (a set of two unlike jewels); true: twins, the same gem twice
}, SKIN.twins === true ? null : SKIN.twins) : null;
// A calling set (GAME.skins call: the Gem Pets): the same gems in the jar jump to the finger, while a gem is held
// and when it is dropped, see COME HERE below. In every mode. (call: true, or an object that changes these numbers)
const CALL = SKIN && SKIN.call && !FLOAT ? Object.assign({
    wait: 12,       // physics steps a gem is held before the others answer
    after: 30,      // steps the call lasts after the finger let go, the dropped gem landed and the last pet on its way got there
    longest: 300,   // ...but never more than this many steps after the finger let go
    apart: 5,       // steps between one pet setting off and the next
    rest: 8,        // steps a pet stays on the ground between two hops
    least: 30,      // no hop is lower than this (px), if the pet can jump that high at all...
    over: 12,       // ...it clears what lies in its way by this much...
    arc: 0.3,       // ...and it is at least this high for its length (a hop, not a dash)
    land: 0.3,      // a pet lands on its feet: it keeps this much of its speed across when it touches down
    stride: 1,      // one hop takes it at most this far across, x the height its push lifts it
    toss: 0.9,      // what lies on its back goes up with it, at this much of its speed (and off to the side)
    // Each pet, by level: its weight (x what a gem of its level and size weighs: every level is about 3 times the
    // one before) and its jump: how high its push lifts it straight up, in px (the jar is 640 high). One hop takes
    // it as far across as that at the most, so a better jumper gets there in fewer hops. It also pushes harder: a
    // pet can throw off what lies on it up to `push` x its own weight x its jump / 100 (a bunny: a chick and a
    // duckling; a duckling: a piglet; a piglet: a frog; a frog: nearly all).
    push: 5,
    pets: [
        { name: 'bunny',       weight: 0.8, jump: 260 },   // light, a great jumper
        { name: 'chick',       weight: 0.6, jump: 200 },   // the lightest for its size, flutters a fair way
        { name: 'duckling',    weight: 0.9, jump: 160 },   // waddles: low hops
        { name: 'piglet',      weight: 1.6, jump: 100 },   // heavy: it only gets over the small ones
        { name: 'frog',        weight: 1.0, jump: 340 },   // the best jumper of all
        { name: 'hamster',     weight: 0.9, jump: 120 },
        { name: 'fox',         weight: 1.0, jump: 280 },
        { name: 'kitten',      weight: 0.9, jump: 300 },
        { name: 'whale',       weight: 1.8, jump: 60 },    // the heaviest for its size: it barely leaves the ground
        { name: 'lion cub',    weight: 1.3, jump: 260 },
        { name: 'unicorn',     weight: 1.1, jump: 340 },
        { name: 'baby dragon', weight: 1.4, jump: 420 }
    ]
}, SKIN.call === true ? null : SKIN.call) : null;
const petOf = tier => (CALL && CALL.pets[tier]) || { weight: 1, jump: 200 };
const weightOf = tier => CALL ? petOf(tier).weight : 1;   // x the weight its level gives it (see WEIGHT)
const strengthOf = gem => CALL.push * gem.mass * petOf(gem.tier).jump / 100;   // the weight it can throw off its back

const DROPS = (BLOCKS && BLOCKS.drops) || DROP_TIERS;   // how many of the smallest kinds are dropped

// Reverse size (REVERSE, above): not a plain flip of the normal sizes, which would make the dropped items nearly
// box-wide: level 1 starts at a normal drop size and each level shrinks by the same ratio down to the last.
const REVERSE_LARGEST = 80;
const REVERSE_SMALLEST = 18;
function reverseTiers(count) {
    return Array.from({ length: count }, (_, i) =>
        Math.round(REVERSE_LARGEST * Math.pow(REVERSE_SMALLEST / REVERSE_LARGEST, i / (count - 1))));
}
const TIERS = REVERSE ? reverseTiers(MODES[MODE].tiers.length)
    : SWIRL ? MODES[MODE].tiers.map((r, i) => SWIRL.sizes[i] || Math.round(r * 0.5)) : MODES[MODE].tiers;
const SPRITE_SIZE = 256;   // px, every sprite is a 256x256 square
const SPRITE_FIT = 1.08;   // draw slightly bigger than the collider so art touches neighbours
SPRITES.forEach((src, t) => { const img = new Image(); img.fetchPriority = t < 5 ? 'high' : 'auto'; img.src = src; });   // preload: those that drop first

function spriteScale(radius) {
    return (radius * 2 * SPRITE_FIT) / SPRITE_SIZE;
}

// Drops are random; in the Daily Challenge they are the same sequence for everyone that day (seeded by the date)
function localDate(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const TODAY = localDate(0), YESTERDAY = localDate(-1);
const DAY_SEED = +TODAY.replace(/-/g, '');
// mulberry32: small and fast, and its whole state is one number, saved with the game
function seededRandom(seed) {
    let a = seed >>> 0;
    const next = () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.getState = () => a;
    next.setState = st => { a = st >>> 0; };
    return next;
}
// (and in a Gem Mine stage, the same sequence on every try of that stage)
const dropRandom = DAILY ? seededRandom(DAY_SEED) : MINE ? seededRandom(Mine.seed) : Math.random;

// One drop in RAINBOW.odds is a Rainbow gem (GAME.rainbow: Gem Jar), which joins any gem: see THE RAINBOW GEM below. The
// chance is the same for everyone, in every set and at every moment; in the Daily Challenge it comes with the day's own
// drops, so it comes to all at the same place. Not in the Gem Mine, whose stages are measured without it.
const RAINBOW = GAME.rainbow && !MINE && !BLOCKS ? {
    odds: 50,        // one drop in this many
    size: 2,         // it is as big as a gem of this level (0 is level 1)
    frames: 12,      // pictures of its colours going round
    url: '',         // its picture
    strip: '',       // all its pictures in a row, for the tray and the hand (updateUI)
} : null;
const rainbow = { now: false, next: false };   // is the gem in hand one, and the next? (the first two gems of a game are plain)
const rollRainbow = () => !!RAINBOW && RAINBOW.odds > 0 && dropRandom() * RAINBOW.odds < 1;

// The first gems of the very first game are a lesson (meta.js THE FIRST GAME): a row of levels made by hand, the same for
// every new player. As long as it lasts the next gem comes from it, and no Rainbow gem comes in between.
let dropRow = [];

// Game state
let isGameOver = false;
let currentTier = randomDropTier();
let nextTier = randomDropTier();
let afterTier = MINE ? randomDropTier() : 0;   // the Gem Mine shows the gem after the next one too
let currentMate = TWINS ? mateFor(currentTier) : 0;   // a pairs set (ROYAL PAIRS): the gem that falls with the one in hand,
let nextMate = TWINS ? mateFor(nextTier) : 0;         // ...and the one that will fall with the next
let dropX = GAME_WIDTH / 2;

// A game that used to be a mode of another one (GAME.oldId) keeps its best score and game in progress,
// copied over once
if (GAME.oldId) try {
    const done = `${GAME.id}.carriedOver`;
    if (!localStorage.getItem(done)) {
        ['', '.reverse'].forEach(r => [[`${GAME.oldId}.best.${MODE}${r}`, `${GAME.id}.best${r}`],
                                       [`${GAME.oldId}.save.${MODE}${r}`, `${GAME.id}.save.${MODE}${r}`]].forEach(([from, to]) => {
            if (localStorage.getItem(from) !== null && localStorage.getItem(to) === null) localStorage.setItem(to, localStorage.getItem(from));
        }));
        localStorage.setItem(done, '1');
    }
} catch (e) {}

// Score: Suika-style triangular points for every merge, best kept across games
// Every gem set has a best score of its own: its rule makes it another game (in one a game hardly ends, in another
// it is over soon), so a best made in one says nothing in another. The first set keeps the best there was before.
const SET_BEST = `${GAME.id}.best` + (SKIN && SKINS.indexOf(SKIN) > 0 ? `.set.${SKIN.id}` : '');
const BEST_KEY = RUSH ? `${GAME.id}.best.rush` : DAILY ? `${GAME.id}.best.daily` : MINE ? `${GAME.id}.best.mine`
    : (GAME.mode || MODE === 'fruit' ? SET_BEST : `${GAME.id}.best.${MODE}`) + (REVERSE ? '.reverse' : '');
let score = 0;
let bestScore = 0;
try { bestScore = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) {}
let startBest = bestScore;     // best before this game; the shown best counts up with the score once beaten
let isNewBest = false;
let shownScore = 0;            // the big score counts up to `score` (Block Blast style)

// UI Elements
const board = document.getElementById('board');
const scoreEl = document.getElementById('score-val');
const bestEl = document.getElementById('best-val');
const inWords = new Intl.NumberFormat().format;   // 14430 -> 14,430, as the panels write it
const nextImg = document.getElementById('next-img');
const dropGuide = document.getElementById('drop-guide');
const aimLine = document.getElementById('aim-line');
board.classList.toggle('float', FLOAT);   // (the line, the guide and messages sit the other way up: index.html)
if (WATER) { board.classList.add('water'); board.style.setProperty('--water', `${WATER.y / GAME_HEIGHT * 100}%`); }   // (the water's tint)
if (SWIRL) {   // (the ring, in place of the line: index.html)
    board.classList.add('swirl');
    board.style.setProperty('--ring-x', `${(SWIRL.x - SWIRL.ring) / GAME_WIDTH * 100}%`);
    board.style.setProperty('--ring-y', `${(SWIRL.y - SWIRL.ring) / GAME_HEIGHT * 100}%`);
    board.style.setProperty('--ring-w', `${SWIRL.ring * 2 / GAME_WIDTH * 100}%`);
}

function randomDropTier() {
    if (dropRow.length) return dropRow.shift();
    return Math.floor(dropRandom() * (SWIRL ? swirlDrops() : DROPS));
}
// a swirl set starts small (THE SWIRL): how many of the lowest levels are dropped at this point of the game
// (not in Gem Rush: 90 seconds are too short for a slow start)
function swirlDrops() {
    return RUSH ? DROPS : swirlTop < SWIRL.ones - 1 ? 1 : swirlTop < SWIRL.twos - 1 ? Math.min(2, DROPS) : DROPS;
}
// the gem that falls with a gem of level `tier` in a pairs set: any other of the kinds that are dropped (or its twin)
function mateFor(tier) {
    return TWINS.same || DROPS < 2 ? tier : (tier + 1 + Math.floor(dropRandom() * (DROPS - 1))) % DROPS;
}

// Combo (Block Blast rule): every merge adds 1; dropping COMBO_BREAK items in a row without
// any merge breaks it. Long combos earn more points and show praise words.
const COMBO_BREAK = 2;
// combo count -> praise step (GAME.praise / GAME.praiseAt in config.js); after the last step, every 5 merges
let combo = 0, dropsWithoutMerge = 0;
function breakCombo() {   // it is over: the event `comboBreak` (how long it was)
    const was = combo;
    combo = 0;
    if (was > 1) emitGame('comboBreak', was);
}
const LAST_PRAISE = GAME.praiseAt[GAME.praiseAt.length - 1];
const praiseFor = n => GAME.praiseAt.includes(n) ? GAME.praiseAt.indexOf(n)
    : (n > LAST_PRAISE && (n - LAST_PRAISE) % 5 === 0 ? GAME.praise.length - 1 : undefined);
const comboMultiplier = () => 1 + 0.2 * (Math.max(1, Math.min(combo, 11)) - 1);   // x1, x1.2 ... x3 (a merge outside any combo, THE SWIRL: x1)

function addScore(tier, times = 1) {   // (times: 2 for a merge made on the beat, BEAT)
    const points = Math.round((tier * (tier + 1) / 2) * 10 * comboMultiplier()) * times * (fever > 0 ? FEVER.times : 1);
    score += points;
    if (score > bestScore) {
        isNewBest = true;
        bestScore = score;
        try { localStorage.setItem(BEST_KEY, bestScore); } catch (e) {}
    }
    return points;
}

// Count the big score up toward the real score, less the points still flying to it (fx.js); the best (crown) follows
// once it's beaten
function tickScore() {
    const due = shownScore < score ? score - FX.flying() : 0;
    if (shownScore < due) {
        shownScore = Math.min(due, shownScore + Math.max(1, Math.ceil((due - shownScore) * 0.2)));
        scoreEl.textContent = inWords(shownScore);
        if (shownScore > startBest && !MINE) {   // (a stage has stars, not a best score)
            if (!tickScore.crowned) {   // first time past the old best: bounce the crown
                tickScore.crowned = true;
                if (startBest > 0) { Sound.play('newBest'); Haptics.play('newBest'); }
                document.getElementById('best-box').classList.add('new-best');
            }
            bestEl.textContent = inWords(shownScore);
        }
    }
    requestAnimationFrame(tickScore);
}

// "+30" popping up where the merge happened (r: the size of the gem that was made) and flying to the score (fx.js)
function showPop(x, y, points, r = 0, times = 1, gold = false) {   // (times: doubled on the beat or in Fever, which is gold)
    FX.points(x, y, points, r, times, gold);
}
// The score answers when they get there: it swells for a moment, the more the more there are
FX.scored((points, big) => {
    if (!scoreEl.animate || Gems.calm()) return;
    const to = `scale(${(1.07 + 0.17 * big).toFixed(3)})`;
    scoreEl.animate([{ transform: 'scale(1)' }, { transform: to, offset: 0.3 }, { transform: 'scale(0.985)', offset: 0.75 }, { transform: 'scale(1)' }], { duration: 230 + 170 * big, easing: 'ease-out' });
});

const next2Img = document.getElementById('next2-img');
function updateUI() {
    nextImg.src = rainbow.next ? RAINBOW.strip || RAINBOW.url : (BLOCKS && blockUrl[nextTier]) || SPRITES[nextTier];
    nextImg.classList.toggle('rainbow', rainbow.next);
    nextImg.classList.toggle('turns', rainbow.next && !!RAINBOW.strip);
    if (MINE) next2Img.src = SPRITES[afterTier];
    if (nextMateImg) nextMateImg.src = SPRITES[nextMate];

    // The fruit you're about to drop hangs at the top (a floating set: at the bottom), following the pointer
    const scale = board.clientWidth / GAME_WIDTH;
    const inHand = bomb === 2;   // (a lava bomb, LAVA BOMB)
    const r = inHand ? ERUPT.size * BOMB_GLOW : BLOCKS ? TIERS[currentTier] * BLOCKS.side / 2 : TIERS[currentTier] * SPRITE_FIT;
    dropGuide.style.backgroundImage = `url('${inHand ? bombUrl : rainbow.now ? RAINBOW.strip || RAINBOW.url : (BLOCKS && blockUrl[currentTier]) || SPRITES[currentTier]}')`;
    dropGuide.classList.toggle('rainbow', rainbow.now && !inHand);
    dropGuide.classList.toggle('turns', rainbow.now && !inHand && !!RAINBOW.strip);
    dropGuide.style.width = `${r * 2 * scale}px`;
    dropGuide.style.top = `${((inHand ? ERUPT.size + 10 : spawnY(currentTier)) - r) * scale}px`;
    if (ERUPT) { dropGuide.classList.toggle('bomb', inHand); dropGuide.style.setProperty('--blast', ERUPT.blast / r); }
    if (TWINS && TWINS.same) currentMate = currentTier;   // (twins: the other one is always the same gem)
    const [x, x2] = TWINS ? twinSpots(dropX, currentTier, currentMate) : [dropX];
    dropGuide.style.left = `${x * scale}px`;
    aimLine.style.left = `${x * scale}px`;
    if (SWIRL) aimLine.style.top = `${(spawnY(currentTier) + r) * scale}px`;   // (the guide line: else see THE HAND)
    if (TWINS) {   // the other gem of the pair, mirrored
        const r2 = TIERS[currentMate] * SPRITE_FIT;
        dropGuide2.style.backgroundImage = `url('${SPRITES[currentMate]}')`;
        dropGuide2.style.width = `${r2 * 2 * scale}px`;
        dropGuide2.style.top = `${(spawnY(currentMate) - r2) * scale}px`;
        dropGuide2.style.left = aimLine2.style.left = `${x2 * scale}px`;
    }
}

function spawnY(tier) {
    if (SWIRL) return SWIRL.y - SWIRL.ring - TIERS[tier] - 6;   // (a round jar: just over its mouth)
    return flipY(TIERS[tier] + 10);
}

// --- ROYAL PAIRS --- (a set with twins in GAME.skins, the Royal Treasury)
// Every drop is a set of two jewels of different levels (a ring and a crown, say): one falls where the finger is,
// the other as far from the other wall, mirrored about the middle of the jar. The tray shows both jewels of the
// next pair. Held near the middle, where the two would overlap, they hang side by side and fall together. So
// every drop has to find a good place for two unlike gems at once. (TWINS.same: the two are the same gem, and
// dropped in the middle they merge with each other as they land.) Which two come is as random as any drop.
function twinSpots(x, tier, mate = tier) {   // where the two fall: [the finger's gem, the other]
    const mid = GAME_WIDTH / 2, side = x <= mid ? -1 : 1;
    const off = Math.max(Math.abs(x - mid), (TIERS[tier] + TIERS[mate]) / 2 + 0.5);   // (never closer than touching)
    const inJar = (at, r) => Math.max(r, Math.min(GAME_WIDTH - r, at));               // (a big one stays off the wall)
    return [inJar(mid + side * off, TIERS[tier]), inJar(mid - side * off, TIERS[mate])];
}
function dropTwins() {
    if (TWINS.same) currentMate = currentTier;
    const [x, x2] = twinSpots(dropX, currentTier, currentMate);
    const a = spawnHeld(x), b = spawnItem(x2, spawnY(currentMate), currentMate, false);
    Hand.letGo(a); Hand.letGo(b, 1);
    if (a.rainbow || currentMate !== currentTier || Math.abs(x - x2) > 2 * TIERS[currentTier] + 1.5) return;
    // twins side by side in the middle: set edge to edge (a gem's outline is seldom as wide as its size) and
    // pressed gently together, so the two are touching when they land and merge there
    const [l, r] = a.position.x < b.position.x ? [a, b] : [b, a];
    const gap = r.bounds.min.x - l.bounds.max.x;
    Body.translate(l, { x: gap / 2, y: 0 });
    Body.translate(r, { x: -gap / 2, y: 0 });
    Body.setVelocity(l, { x: 0.7, y: 0 });
    Body.setVelocity(r, { x: -0.7, y: 0 });
}
// the other gem's own picture and guide line, beside the finger's, and its picture in the tray beside the next gem's
const dropGuide2 = TWINS ? board.insertBefore(Object.assign(dropGuide.cloneNode(), { id: 'drop-guide2' }), dropGuide) : null;
const aimLine2 = TWINS ? board.insertBefore(Object.assign(aimLine.cloneNode(), { id: 'aim-line2' }), aimLine) : null;
const nextMateImg = TWINS && !TWINS.same ? nextImg.parentNode.insertBefore(Object.assign(document.createElement('img'), { id: 'next-mate', alt: '' }), nextImg.nextSibling) : null;
if (TWINS) { board.classList.add('twins'); if (TWINS.same) document.querySelectorAll('.tray-label').forEach(l => { l.textContent = 'NEXT ×2'; }); }

function clampX(x, tier) {
    const r = bomb === 2 ? ERUPT.size : TIERS[tier] * (BLOCKS ? BLOCKS.side / 2 : 1);   // (a lava bomb in the hand; a block right up to the wall)
    if (SWIRL) {   // (a round jar: through its mouth at the top)
        const half = Math.max(0, SWIRL.ring * Math.sin(SWIRL.mouth * Math.PI / 180) - r);
        return Math.max(SWIRL.x - half, Math.min(SWIRL.x + half, x));
    }
    return Math.max(r, Math.min(GAME_WIDTH - r, x));
}

// --- WORLD ---

// Extra solver iterations so heavy piles don't sink into each other
const engine = Engine.create({ positionIterations: 20, velocityIterations: 12 });
engine.gravity.y = DOWN;   // (floating sets: up)
if (SWIRL) engine.gravity.scale = 0;   // (a swirl set: nothing falls, THE SWIRL moves the gems)

// --- WEIGHT ---
// Every gem is heavier than the one before it, and it shows. Its mass grows with its size and density (each
// level is 1.3 to 4.4 times the one before). A dropped gem falls with a pull that grows with its level (the
// smallest drifts down a little lighter than plain gravity, bigger ones drop harder), it bounces less the
// heavier it is, and it lands with a thud, a buzz and a puff of dust that are deeper and stronger for heavier
// gems and harder landings, and a shake of the jar for the heavy ones (sound.js, haptics.js, fx.js). A gem
// already in the jar that falls into a gap lands the same way. In a floating set all of it works upward: the
// pull follows gravity, so the higher the level, the harder a gem shoots up.
const fallPull = tier => 0.8 + 0.1 * tier;                       // x gravity while a dropped gem is falling
// how much it bounces (restitution); a rubber set: a lot (RUBBER)
const bounceOf = tier => RUBBER ? Math.max(RUBBER.least, RUBBER.bounce - RUBBER.less * tier) : Math.max(0.04, 0.24 - 0.018 * tier);
const FULL_DROP_SPEED = 14;   // how fast a gem dropped from the top hits the floor of an empty jar, px per step
const impactOf = speed => Math.min(1.2, speed / FULL_DROP_SPEED);   // 1: a drop from the top to the floor
const KNOCK_SPEED = 3.5;      // a gem already in the jar knocking into something slower than this makes no sound
Events.on(engine, 'beforeUpdate', () => {
    const g = engine.gravity.y * engine.gravity.scale;
    for (const b of Composite.allBodies(engine.world)) {
        if (b.isDropping && b.tier !== undefined) b.force.y += b.mass * g * (fallPull(b.tier) * (0.85 + 0.15 * weightOf(b.tier)) - 1);   // (a heavy pet drops harder)
    }
});

// --- WATER --- (a set with water in GAME.skins, the Ocean Jewels)
// The jar is full of water up to WATER.y, and under water a gem weighs what its level says. The lowest levels are
// lighter than water: they come up and float at the surface, the lower the level the higher it rides. Every
// level after them sinks, the higher the level the faster, and the heavier it lies on the pile at the bottom.
// The water slows everything in it. A gem that drops in makes a splash and counts as landed from then on (it
// may merge), wherever it floats or sinks to. The rest of the game is the same: the jar is full when a gem
// rests above the line, which is over the water.
const underWater = tier => {   // its weight under water, x its weight in the air
    const F = WATER.floaters, last = TIERS.length - 1;
    return tier < F ? WATER.light + (WATER.lightTop - WATER.light) * (F > 1 ? tier / (F - 1) : 0)
        : WATER.heavy + (WATER.heavyTop - WATER.heavy) * (last > F ? (tier - F) / (last - F) : 0);
};
if (WATER) Events.on(engine, 'beforeUpdate', () => {
    const g = engine.gravity.y * engine.gravity.scale;
    for (const b of Composite.allBodies(engine.world)) {
        if (b.tier === undefined) continue;
        // how much of it is under water, 0 to 1
        const s = Math.max(0, Math.min(1, (b.bounds.max.y - WATER.y) / (b.bounds.max.y - b.bounds.min.y)));
        if (b.wet === undefined) b.wet = s >= 0.5;                      // (a gem that starts in the water: no splash)
        else if (!b.wet && s >= 0.5) { b.wet = true; splash(b); }
        else if (b.wet && s <= 0.1) b.wet = false;
        b.force.y += b.mass * g * s * (underWater(b.rainbow ? TIERS.length - 1 : b.tier) - 1);   // (gravity pulls with 1 already; a Rainbow gem sinks to the big ones)
        b.frictionAir = 0.01 + s * (WATER.drag + WATER.dragFast * b.speed);
        // a gem going down fast leaves a few bubbles behind
        if (s === 1 && b.velocity.y > 1.6 && Math.random() < 0.05 + 0.012 * b.velocity.y) {
            FX.bubble(b.position.x + (Math.random() - 0.5) * b.currentRadius * 1.2, b.bounds.min.y + 4, 1.5 + Math.random() * 2.5);
        }
    }
});
// a gem goes into the water: it has landed, with a splash that is bigger for a heavier gem and a harder fall
function splash(gem) {
    const speed = Math.abs(gem.velocity.y);
    gem.isDropping = false;
    if (speed < 1.5) return;   // (a floating gem dipping back under makes none)
    const impact = impactOf(speed);
    gem.lastThud = performance.now();
    Sound.play('splash', gem.tier, impact);
    Haptics.play('land', gem.tier, impact * 0.6);
    FX.splash(gem.position.x, TIERS[gem.tier], gem.tier, impact);
}

// --- SHATTER WAVE --- (a set with wave in GAME.skins, the Crystal Cave)
// Every merge goes off with a blast: each gem within its reach is thrown straight away from where it happened,
// harder the nearer it is, and a light gem more than a heavy one. The bigger the gem that was made, the further
// the blast goes and the harder it throws: a small merge scatters its neighbours, a big one clears half the jar
// into the air. It shakes stuck gems loose and throws alike gems together (or apart). The gem that was made
// stays where it is.
function shatter(x, y, tier, made) {
    const reach = TIERS[tier] * WAVE.reach + WAVE.extra, hard = WAVE.push + WAVE.more * (tier - 1), foot = TIERS[tier] * 0.9;
    for (const o of Composite.allBodies(engine.world)) {
        if (o.tier === undefined || o === made || o.isMerging || o.isDropping) continue;   // (one still falling is left alone: it lands where it was aimed)
        const dx = o.position.x - x, dy = o.position.y - y, d = Math.hypot(dx, dy) || 1;
        if (d >= reach) continue;
        const v = Math.min(WAVE.most, hard * (1 - d / reach) * Math.pow((tier + 1) / (o.tier + 1), 0.5));
        // thrown away from the foot of the gem that was made (so its neighbours on the floor go up, not along it)
        const fy = dy - DOWN * foot, fd = Math.hypot(dx, fy) || 1;
        Body.setVelocity(o, { x: o.velocity.x + dx / fd * v, y: o.velocity.y + fy / fd * v - DOWN * WAVE.lift * v });
    }
    FX.wave(x, y, reach, tier);
    Sound.play('shatter', tier);
}
// The blasts of a chain add up, and used to throw gems far out of the jar, to come back seconds later. Now no gem flies
// faster than WAVE.fastest, nor higher than until it is almost over the rim: it turns there, in sight, and comes down.
function keepInJar() {
    const g = engine.gravity.scale * STEP * STEP;   // gravity, px a step each step
    for (const b of Composite.allBodies(engine.world)) {
        if (b.tier === undefined || b.isDropping || b.isStatic) continue;
        const k = Math.min(1, WAVE.fastest / (b.speed || 1)), room = flipY(b.position.y) + TIERS[b.tier] * 0.5;   // (how far it may still rise)
        const vx = b.velocity.x * k, up = Math.min(-b.velocity.y * DOWN * k, Math.sqrt(2 * g * Math.max(0, room)));
        if (vx !== b.velocity.x || up !== -b.velocity.y * DOWN) Body.setVelocity(b, { x: vx, y: -up * DOWN });
    }
}
if (WAVE) Events.on(engine, 'beforeUpdate', keepInJar);

// --- LAVA BOMB --- (a set with erupt in GAME.skins, the Volcano Gems)
// Every merge heats the volcano: the gem it makes adds its level to the heat, shown by the bar at the side of the
// jar. When the bar is full the player gets a lava bomb: it comes into the hand in place of the gem (which waits
// its turn), is aimed and dropped like one, and where it lands it goes off: every gem of the lowest levels
// (ERUPT.burns of them: the kinds that are dropped) whose middle is within ERUPT.blast of it burns away, for
// 10 points a level; the bigger gems, and the ones just outside, are only shoved back. Then the heat starts
// again from nothing. The bomb comes only from the
// merges: nothing here depends on time or on how the player is doing. It is saved with the game, and Undo takes
// a bomb back like any drop.
let heat = 0;
let bomb = 0;   // 0: none. 1: earned while a gem was being held, it comes when the finger lets go. 2: in the hand. 3: falling
const BOMB_ART = 'lava-bomb';   // its picture, drawn here (bombArt), as Matter's texture of this name and as the guide's
const heatFill = ERUPT ? (() => {
    const bar = document.createElement('div');
    bar.id = 'heat';
    bar.append(document.createElement('i'));
    board.append(bar);
    return bar.firstChild;
})() : null;
function heatUI() {
    if (!heatFill) return;
    const k = Math.min(1, heat / ERUPT.full);
    heatFill.style.height = `${k * 100}%`;
    heatFill.parentNode.classList.toggle('hot', k >= 0.8 && k < 1);
    heatFill.parentNode.classList.toggle('full', k >= 1);
}
// a ball of dark rock with glowing cracks, a hot heart and a glow round it; the rock fills 1 / BOMB_GLOW of the picture
const BOMB_GLOW = 1.5;
let bombUrl = '';
function bombArt() {
    const S = 192, c = document.createElement('canvas'), R = S / 2 / BOMB_GLOW;
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    let glow = x.createRadialGradient(0, 0, R * 0.7, 0, 0, S / 2);
    glow.addColorStop(0, 'rgba(255, 150, 40, 0.75)'); glow.addColorStop(0.45, 'rgba(255, 90, 20, 0.3)'); glow.addColorStop(1, 'rgba(255, 60, 0, 0)');
    x.fillStyle = glow; x.beginPath(); x.arc(0, 0, S / 2, 0, Math.PI * 2); x.fill();
    const rock = x.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
    rock.addColorStop(0, '#6b2a16'); rock.addColorStop(0.55, '#33120b'); rock.addColorStop(1, '#170705');
    x.fillStyle = rock; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
    // the cracks: the same every time (a seeded walk out from near the middle)
    const rnd = seededRandom(7);
    x.save(); x.beginPath(); x.arc(0, 0, R - 1, 0, Math.PI * 2); x.clip();
    x.lineCap = x.lineJoin = 'round';
    for (const [w, col, blur] of [[9, 'rgba(255, 96, 20, 0.55)', 10], [4.5, '#ffb02e', 4], [1.8, '#fff3a6', 0]]) {
        const walk = seededRandom(11);
        x.strokeStyle = col; x.lineWidth = w; x.shadowColor = '#ff7a1a'; x.shadowBlur = blur;
        for (let k = 0; k < 7; k++) {
            let a = k * 0.9 + walk() * 0.5, px = Math.cos(a) * R * 0.12, py = Math.sin(a) * R * 0.12;
            x.beginPath(); x.moveTo(px, py);
            for (let s = 0; s < 5; s++) { a += (walk() - 0.5) * 1.1; px += Math.cos(a) * R * 0.24; py += Math.sin(a) * R * 0.24; x.lineTo(px, py); }
            x.stroke();
        }
    }
    x.restore();
    const heart = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.5);
    heart.addColorStop(0, 'rgba(255, 244, 170, 0.95)'); heart.addColorStop(0.5, 'rgba(255, 150, 40, 0.5)'); heart.addColorStop(1, 'rgba(255, 90, 20, 0)');
    x.fillStyle = heart; x.beginPath(); x.arc(0, 0, R * 0.5, 0, Math.PI * 2); x.fill();
    const shine = x.createRadialGradient(-R * 0.4, -R * 0.45, 0, -R * 0.4, -R * 0.45, R * 0.4);
    shine.addColorStop(0, 'rgba(255, 220, 190, 0.5)'); shine.addColorStop(1, 'rgba(255, 220, 190, 0)');
    x.fillStyle = shine; x.beginPath(); x.arc(-R * 0.4, -R * 0.45, R * 0.4, 0, Math.PI * 2); x.fill();
    void rnd;
    return c;
}
function addHeat(level) {
    if (!ERUPT || isGameOver || bomb) return;   // (with a bomb earned the bar stays full until it has gone off)
    heat = Math.min(ERUPT.full, heat + level);
    heatUI();
    if (heat >= ERUPT.full) bombReady();
}
function bombReady() {   // full: the bomb comes into the hand, or waits for the finger to let go of the gem it holds
    bomb = held ? 1 : 2;
    Sound.play('bombReady');
    Haptics.play('praise', 2);
    FX.rumble();
    let told = 0;
    try { told = +localStorage.getItem(`${GAME.id}.told.bomb`) || 0; localStorage.setItem(`${GAME.id}.told.bomb`, told + 1); } catch (e) {}
    if (told < 4) showToast('Lava bomb! Drop it on what you want gone');
    updateUI();
}
function bombToHand() {   // the finger let go: a bomb that waited comes into the hand
    if (bomb !== 1) return;
    bomb = 2;
    dropX = clampX(dropX, currentTier);
    updateUI();
}
function dropBomb() {
    Sound.play('drop', 6);
    Haptics.play('drop', 6);
    if (UNDO_HERE) lastDrop = snapshot();
    const k = ERUPT.size * 2 * BOMB_GLOW / 192;
    const b = Bodies.circle(dropX, spawnY(0) - TIERS[0] + ERUPT.size, ERUPT.size, {
        restitution: 0, friction: 0.6, density: 0.006, slop: 0.01, render: { sprite: { texture: BOMB_ART, xScale: k, yScale: k } }, bomb: true });
    b.isDropping = true;
    Composite.add(engine.world, b);
    bomb = 3;
    dropX = clampX(dropX, currentTier);
    updateUI();
}
// it goes off where it first touches the floor, a gem that has landed, a crate or a part of the jar
function explode(b) {
    if (b.gone) return;
    b.gone = true;
    const { x, y } = b.position;
    Composite.remove(engine.world, b);
    let burned = 0, points = 0;
    for (const o of Composite.allBodies(engine.world)) {
        if (o.tier === undefined || o.isMerging) continue;
        const dx = o.position.x - x, dy = o.position.y - y, d = Math.hypot(dx, dy) || 1;
        if (d <= ERUPT.blast && o.tier < ERUPT.burns) {
            FX.burn(o.position.x, o.position.y, TIERS[o.tier]);
            Composite.remove(engine.world, o);
            burned++;
            points += 10 * (o.tier + 1);
        } else if (d < ERUPT.blast * 1.8) {   // too tough, or just outside: shoved back, the light ones more
            const push = 5 * Math.min(1, 1.8 - d / ERUPT.blast) / (1 + o.tier * 0.35);
            Body.setVelocity(o, { x: o.velocity.x + dx / d * push, y: o.velocity.y + dy / d * push - 1 });
        }
    }
    if (points) {
        score += points;
        if (score > bestScore) { isNewBest = true; bestScore = score; try { localStorage.setItem(BEST_KEY, bestScore); } catch (e) {} }
        showPop(x, y, points);
    }
    heat = 0;
    bomb = 0;
    heatUI();
    FX.blast(x, y, ERUPT.blast);
    Sound.play('boom');
    Haptics.play('eruption');
    emitGame('erupt', burned);
    saveGame();
}
if (ERUPT) {
    // a bomb wedged somewhere without landing goes off there all the same
    Events.on(engine, 'beforeUpdate', () => {
        for (const b of Composite.allBodies(engine.world)) {
            if (b.bomb && !b.gone && (b.dropAge > 60 && b.speed < 0.3 || b.dropAge > 300)) explode(b);
        }
    });
}

// --- FIRE AND STONE --- (a set with clash in GAME.skins, the Volcano Gems)
// A small stone is fire to a big one. When a gem that is let go lands on a gem more than CLASH.apart levels from its
// own (a level 1 on a level 6, a level 3 on a level 8), both burn up. Only the gem it first comes down on, and only
// as it lands: gems lying in the jar do each other nothing, so it is always the player's doing (CLASH.any: any two
// such gems that touch, as it was first tried: then no big gem lasts and a jar never fills).
// What is left is a cinder, where the bigger one was: a dead black rock, as big as a gem CLASH.cinder levels under
// it. A cinder merges with nothing and burns nothing; it just takes up room. It breaks only when a big gem (of
// level CLASH.breaks or more) is made right beside it, or comes to lie beside it as it settles (for about a
// second after it was made), for CLASH.broken points; the Zap booster breaks one too.
// So fire is a way to be rid of a big gem that is in the way, at a price: the gem, and a rock in its place. And it
// is a danger: the bigger the gems on top of the pile, the fewer safe places there are for the small ones in
// hand. The gems that the one in hand would burn are ringed in red. Nothing here is left to chance.
const CINDER_ART = 'cinder';   // its picture, drawn here (cinderArt), as Matter's texture of this name
function cinderArt() {   // a ball of black rock, cracked, with a last dull glow in the cracks
    const S = 192, c = document.createElement('canvas'), R = S / 2 - 3, x = c.getContext('2d');
    c.width = c.height = S;
    x.translate(S / 2, S / 2);
    const rock = x.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    rock.addColorStop(0, '#4a4350'); rock.addColorStop(0.55, '#26212b'); rock.addColorStop(1, '#0f0c13');
    x.fillStyle = rock; x.beginPath();
    const bump = seededRandom(23);   // (not quite round)
    for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, rr = R * (0.93 + 0.07 * (k === 24 ? 0 : bump())); k ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(R * 0.93, 0); }
    x.closePath(); x.fill();
    x.save(); x.clip(); x.lineCap = x.lineJoin = 'round';
    for (const [w, col, blur] of [[7, 'rgba(160, 44, 14, 0.5)', 8], [3, 'rgba(255, 120, 40, 0.75)', 3], [1.2, 'rgba(255, 214, 140, 0.8)', 0]]) {
        const walk = seededRandom(31);
        x.strokeStyle = col; x.lineWidth = w; x.shadowColor = '#c2410c'; x.shadowBlur = blur;
        for (let k = 0; k < 5; k++) {
            let a = k * 1.26 + walk() * 0.6, px = Math.cos(a) * R * 0.15, py = Math.sin(a) * R * 0.15;
            x.beginPath(); x.moveTo(px, py);
            for (let s = 0; s < 4; s++) { a += (walk() - 0.5) * 1.3; px += Math.cos(a) * R * 0.25; py += Math.sin(a) * R * 0.25; x.lineTo(px, py); }
            x.stroke();
        }
    }
    x.restore();
    const shine = x.createRadialGradient(-R * 0.4, -R * 0.45, 0, -R * 0.4, -R * 0.45, R * 0.45);
    shine.addColorStop(0, 'rgba(210, 200, 225, 0.28)'); shine.addColorStop(1, 'rgba(210, 200, 225, 0)');
    x.fillStyle = shine; x.beginPath(); x.arc(-R * 0.4, -R * 0.45, R * 0.45, 0, Math.PI * 2); x.fill();
    return c;
}
const cinders = () => Composite.allBodies(engine.world).filter(b => b.cinder);
function makeCinder(x, y, r, angle = 0) {
    const k = r * 2 / 186, c = Bodies.circle(x, y, r, { restitution: 0.05, friction: 0.7, density: 0.004, slop: 0.01, angle,
        render: { sprite: { texture: CINDER_ART, xScale: k, yScale: k } }, cinder: true });
    Composite.add(engine.world, c);
    return c;
}
function breakCinder(c, scored) {
    if (c.gone) return;
    c.gone = true;
    Composite.remove(engine.world, c);
    FX.crumble(c.position.x, c.position.y, c.circleRadius);
    Sound.play('cinder', c.circleRadius);
    if (!scored || !CLASH || !CLASH.broken) return;
    score += CLASH.broken;
    if (score > bestScore) { isNewBest = true; bestScore = score; try { localStorage.setItem(BEST_KEY, bestScore); } catch (e) {} }
    showPop(c.position.x, c.position.y, CLASH.broken);
    emitGame('cinder', 'broken');
}
function clash(a, b) {
    a.isMerging = b.isMerging = true;   // (out of every other rule from here on)
    const points = CLASH.points * (a.tier + b.tier + 2), big = a.tier > b.tier ? a : b, small = big === a ? b : a;
    if (points) {
        score += points;
        if (score > bestScore) { isNewBest = true; bestScore = score; try { localStorage.setItem(BEST_KEY, bestScore); } catch (e) {} }
        showPop(big.position.x, big.position.y, points);
    }
    FX.clash(big.position.x, big.position.y, TIERS[big.tier], small.position.x, small.position.y, TIERS[small.tier]);
    Sound.play('clash', big.tier);
    Haptics.play('merge', big.tier, 1);
    Composite.remove(engine.world, [a, b]);
    if (CLASH.cinder) makeCinder(big.position.x, big.position.y, TIERS[Math.max(0, big.tier - CLASH.cinder)], big.angle);
    emitGame('clash', big.tier, small.tier);
}
if (CLASH) {
    // a big gem that has just been made breaks the cinders right beside it, while it grows and settles (about a second)
    Events.on(engine, 'beforeUpdate', () => {
        for (const b of Composite.allBodies(engine.world)) {
            if (!(b.fresh > 0) || b.isMerging) continue;
            b.fresh--;
            for (const c of cinders()) if (Math.hypot(c.position.x - b.position.x, c.position.y - b.position.y) < b.currentRadius + c.circleRadius + CLASH.beside) breakCinder(c, true);
        }
    });
    FX.dangerGlow(() => isGameOver ? [] : Composite.allBodies(engine.world)
        .filter(b => b.tier !== undefined && !b.isMerging && !b.isDropping && Math.abs(b.tier - currentTier) > CLASH.apart)
        .map(b => [b.position.x, b.position.y, b.currentRadius]));
}

// --- THE VOLCANO --- (a set with lava in GAME.skins, the Volcano Gems)
// The jar stands in the mouth of a volcano, and the volcano wants feeding. It asks for one stone at a time (the
// badge at the left of the jar shows which, and how many drops are left). With every gem that is let go its lava
// rises a step, lifting the whole pile toward the line; a dashed line across the jar marks how far it can come.
//  - The asked stone is made (by a merge) in time: the volcano is calm. The lava sinks away, every cinder in the
//    jar crumbles, there are LAVA.bonus points for each level of the stone, and it asks for the next one.
//  - The lava reaches the mark first (and the stone is still not made a moment later): it erupts. The gems are
//    tossed into the air, LAVA.cinders cinders are thrown in among them (dead black rocks that merge with nothing
//    and only take up room, until the volcano is next calmed, or the Zap booster breaks one), the lava sinks, and
//    it asks for the next stone.
// What it asks for and how long it waits are fixed (LAVA.asks, LAVA.drops: a bigger stone gets more drops), the same
// in every game: nothing here is left to chance, and nothing follows how the player is doing. Saved with the game;
// Undo takes back a drop with all it did to the volcano.
const askLevel = () => { const a = LAVA.asks, n = a.length; return a[lavaAsk < n ? lavaAsk : n - LAVA.again + (lavaAsk - n) % LAVA.again]; };   // the level it asks for now
const askDrops = () => LAVA.drops[askLevel()] || 10;                                                     // ...and the drops it gives for it
const lavaGoal = () => LAVA.top * Math.min(1, lavaDrops / askDrops());                                   // how high the lava should stand now
function lavaFloor() {   // the floor is where the lava is (a little under its surface)
    Body.setPosition(ground, { x: GAME_WIDTH / 2, y: GAME_HEIGHT + 25 - Math.max(0, lavaY - (LAVA || HEAT).sunk) });
}
const askBadge = LAVA ? (() => {
    const el = document.createElement('div');
    el.id = 'lava-ask';
    el.innerHTML = '<b>MAKE</b><img alt=""><i></i>';
    board.append(el);
    return el;
})() : null;
function lavaUI(fresh) {
    if (!askBadge) return;
    const left = Math.max(0, askDrops() - lavaDrops);
    askBadge.querySelector('img').src = SPRITES[askLevel() - 1];
    askBadge.querySelector('i').textContent = left;
    askBadge.classList.toggle('last', left <= 2);
    if (fresh) { askBadge.classList.remove('new'); void askBadge.offsetWidth; askBadge.classList.add('new'); }
}
function lavaNext() {   // it asks for the next stone, and the lava goes down
    lavaAsk++;
    lavaDrops = 0;
    eruptIn = -1;
    lavaUI(true);
}
function lavaDropped() {   // a gem was let go: the lava comes up a step
    lavaDrops++;
    if (lavaDrops >= askDrops() && eruptIn < 0) { eruptIn = LAVA.wait; Sound.play('bombReady'); FX.rumble(); }
    lavaUI(false);
}
function lavaCalm(x, y) {   // the asked stone was made
    const points = LAVA.bonus * askLevel();
    score += points;
    if (score > bestScore) { isNewBest = true; bestScore = score; try { localStorage.setItem(BEST_KEY, bestScore); } catch (e) {} }
    showPop(x, y - 30, points);
    for (const c of cinders()) breakCinder(c, false);
    FX.calm(GAME_HEIGHT - lavaY);
    Sound.play('calm');
    Haptics.play('praise', 1);
    emitGame('volcano', 'calm', askLevel());
    lavaNext();
}
function erupt() {
    const y = GAME_HEIGHT - lavaY;
    for (const b of Composite.allBodies(engine.world)) {
        if (b.tier === undefined && !b.cinder) continue;
        const k = 1 / (1 + 0.12 * (b.tier === undefined ? 3 : b.tier));
        Body.setVelocity(b, { x: b.velocity.x + 2.2 * (b.position.x - GAME_WIDTH / 2) / (GAME_WIDTH / 2) * k, y: b.velocity.y - LAVA.toss * k });
        if (b.tier !== undefined) b.hopLeft = 0;
    }
    for (let i = 0; i < LAVA.cinders; i++) {   // the cinders come up out of the lava, spread across the jar (not the same places every time)
        const x = GAME_WIDTH * (i + 0.5 + 0.3 * Math.sin(lavaAsk * 2.4 + i)) / LAVA.cinders;
        const c = makeCinder(Math.max(LAVA.cinder, Math.min(GAME_WIDTH - LAVA.cinder, x)), y - LAVA.cinder - 2, LAVA.cinder);
        Body.setVelocity(c, { x: (GAME_WIDTH / 2 - x) / 90, y: -13 - i });
    }
    FX.erupt(y);
    Sound.play('boom');
    Haptics.play('eruption');
    emitGame('volcano', 'erupt', askLevel());
    lavaNext();
    saveGame();
}
if (LAVA) {
    board.classList.add('lava');
    FX.lava(() => ({ y: GAME_HEIGHT - lavaY, mark: GAME_HEIGHT - LAVA.top, hot: Math.min(1, lavaDrops / askDrops()), soon: eruptIn >= 0 }));
    Events.on(engine, 'beforeUpdate', () => {
        const d = lavaGoal() - lavaY;
        if (Math.abs(d) > 0.01) { lavaY += d > 0 ? Math.min(d, LAVA.up) : Math.max(d, -LAVA.down); lavaFloor(); }
        if (isGameOver) return;
        if (eruptIn > 0 && --eruptIn === 0) erupt();
    });
    lavaUI(false);
}

// --- THE HEAT --- (a set with heat in GAME.skins, the Volcano Gems)
// The jar stands on lava, and it is hot in there: full heat at the lava's surface, less and less going up, none
// from HEAT.range px above it. Every stone stands so much heat, the bigger the more (HEAT.stands: a pumice 30% of
// the full heat, a fire opal 90%, and from magma glass on, all of it: those can lie in the lava itself). So each
// kind has a height above the lava from which it is safe: a pumice 140 px, a garnet 80, a blue fire 50 (which is
// where it lies when it lies on the lava: the small ones melt there, a blue fire and all above it do not).
// A stone that lies lower than that is in more heat than it stands, and with every gem that is let go it gets
// hotter (it glows redder), the faster the more too hot its place is; out of the heat again, it cools. When it is
// red hot it melts: it runs down into the lava, and the lava rises by as much as there was of it, lifting the
// pile and the heat with it. Melted stones are gone for good, and the lava never sinks, so a jar where much has
// melted is soon full. To keep a stone: merge it before it melts (the stone that is made is bigger, stands more,
// and starts cool), or let it lie higher, on stones that stand the heat.
// While a gem is in the hand, a line across the jar shows from where up it is safe. Heat is counted in drops, not
// in time: nothing gets hotter while the player thinks. Nothing here is left to chance. Saved with the game; Undo
// takes back a drop with the heat it brought and what it melted.
const tempAt = y => Math.max(0, 1 - Math.max(0, GAME_HEIGHT - lavaY - y) / HEAT.range);   // the heat at height y: 1 at the lava, 0 far above it
const safeFrom = tier => GAME_HEIGHT - lavaY - HEAT.range * (1 - HEAT.stands[tier]);          // a stone of this level is safe with its middle above this y
function melt(b) {
    if (b.isMerging) return;
    b.isMerging = true;   // (out of every other rule from here on)
    Composite.remove(engine.world, b);
    lavaWant += Math.PI * TIERS[b.tier] * TIERS[b.tier] / GAME_WIDTH * HEAT.volume;
    FX.melt(b.position.x, b.position.y, TIERS[b.tier], GAME_HEIGHT - lavaY);
    Sound.play('melt', b.tier);
    Haptics.play('land', b.tier, 0.7);
    emitGame('melt', b.tier);
}
const melting = [];   // the stones about to melt: [the stone, steps until it does] (one after the other, the lowest first)
function heatTick() {   // a gem was let go: every stone that has landed gets hotter or cooler by where it lies
    const hot = [];
    for (const b of Composite.allBodies(engine.world)) {
        if (b.tier === undefined || b.isDropping || b.isMerging || b.rainbow) continue;
        const over = tempAt(b.position.y) - HEAT.stands[b.tier];
        b.heat = over > 0 ? (b.heat || 0) + Math.max(HEAT.least, HEAT.gain * over) : Math.max(0, (b.heat || 0) - HEAT.cool);
        if (b.heat >= 1 && !melting.some(m => m[0] === b)) hot.push(b);
    }
    hot.sort((a, b) => b.position.y - a.position.y).forEach((b, i) => melting.push([b, 14 + i * 9]));
}
if (HEAT) {
    board.classList.add('lava');   // (the lava comes up to its level as the game starts: the floor is not there yet at this point)
    FX.lava(() => ({ y: GAME_HEIGHT - lavaY, hot: 0.35, haze: HEAT.range,
        safe: isGameOver || rainbow.now || HEAT.stands[currentTier] >= 1 ? null : safeFrom(currentTier), held }));
    FX.heatGlow(() => Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging && !b.isDropping && !b.rainbow && (b.heat > 0 || tempAt(b.position.y) > HEAT.stands[b.tier]))
        .map(b => [b.position.x, b.position.y, b.currentRadius, Math.min(1, b.heat || 0), tempAt(b.position.y) > HEAT.stands[b.tier]]));
    Events.on(engine, 'beforeUpdate', () => {
        const d = lavaWant - lavaY;
        if (Math.abs(d) > 0.01) { lavaY += d > 0 ? Math.min(d, HEAT.up) : Math.max(d, -2.5); lavaFloor(); }
        if (isGameOver) { melting.length = 0; return; }
        for (let i = melting.length - 1; i >= 0; i--) if (--melting[i][1] <= 0) { const b = melting[i][0]; melting.splice(i, 1); if (b.heat >= 1) melt(b); }
    });
}

// --- GLITCH --- (a set with glitch in GAME.skins, the Pixel Treasure)
// Like an old video game that has gone wrong: at every merge a gem in the jar (GLITCH.gems of them) breaks up
// into pixels and comes together again somewhere else. Which gem, and where, is plain chance: any gem that has
// landed but the one just made, and any free place in the jar under the line; it is the same chance at every
// merge, whatever the score and however the game is going. A gem that comes back in the air falls from there. It
// may land by its like and merge, which sets off the next jump.
const glitches = [];   // the jumps still to come: the step each is due
let glitchStep = 0;
function glitchPlace(r) {   // a free place for a gem of size r: [x, y], or null
    const others = Composite.allBodies(engine.world).filter(o => o.tier !== undefined || o.crate || o.jarPart);
    for (let k = 0; k < GLITCH.tries; k++) {
        const x = r + Math.random() * (GAME_WIDTH - 2 * r), y = DANGER_Y + r + 6 + Math.random() * (GAME_HEIGHT - DANGER_Y - 2 * r - 8);
        if (others.every(o => o.tier !== undefined ? Math.hypot(o.position.x - x, o.position.y - y) > (o.currentRadius || TIERS[o.tier]) + r + 3
            : o.bounds.min.x > x + r || o.bounds.max.x < x - r || o.bounds.min.y > y + r || o.bounds.max.y < y - r)) return [x, y];
    }
    return null;
}
function glitchJump() {
    const gems = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging && !b.isDropping && !b.isGrowing);
    if (!gems.length) return;
    const b = gems[Math.floor(Math.random() * gems.length)], spot = glitchPlace(TIERS[b.tier]);
    if (!spot) return;
    FX.pixels(b.position.x, b.position.y, TIERS[b.tier], false);
    Composite.remove(engine.world, b);
    const again = spawnItem(spot[0], spot[1], b.tier, true);   // (it grows into its new place, as a gem that was just made does)
    Body.setAngle(again, b.angle);
    if (b.seeded) again.seeded = true;
    again.old = true;
    FX.pixels(spot[0], spot[1], TIERS[b.tier], true);
    Sound.play('glitch', b.tier);
    Haptics.play('pickup');
    emitGame('glitch', b.tier);
}
if (GLITCH) Events.on(engine, 'beforeUpdate', () => {
    glitchStep++;
    if (isGameOver) { glitches.length = 0; return; }
    while (glitches.length && glitches[0] <= glitchStep) { glitches.shift(); glitchJump(); }
});

// --- COME HERE --- (a set with call in GAME.skins, the Gem Pets)
// The gems of the level in hand that have landed hop to the finger: while a gem is held over the jar, and again
// when it is dropped (so a quick tap calls them too). A hop is a real jump: the pet pushes off, and from then on
// nothing moves it but gravity: it rises, turns over at the top of its arc, falls, and lands on whatever is under
// it. Then it hops again, until it is at the finger. Nothing holds it up and nothing carries it across.
// Every pet has its own weight and its own jump (CALL.pets): its push is what lifts it `jump` px straight up.
// One hop takes it as far across as that at the most, so a bunny or a frog crosses the jar in two hops, a
// duckling or a hamster in several low ones, and a whale barely leaves the ground. It lands on its feet (it
// keeps little of its speed across) and stays a moment before the next hop. What lies on a pet's back
// shares its push: it is thrown off, and the pet gets less high for it (its push lifts the two together: half as
// high with its own weight on its back); what is heavier than its strength (strengthOf: its weight and its jump
// make it), or fixed, holds it down.
// A pet goes as far toward the finger as one hop takes it, and no further than it can clear what lies in its way
// and come down on what lies there: when the long hop is beyond it, it makes a shorter one, so it climbs a pile
// a step at a time; when even the shortest is, it waits and looks again. It is solid all the way and goes
// through nothing: a hop that runs into something ends where the pet falls, and one that got no nearer the
// finger waits a while before it tries again. The nearest sets off first, the others a moment apart. Pets that
// arrive merge with each other and with the gem that is dropped.
// The call goes on while the finger is down, while the dropped gem falls and while a pet is on its way (in the
// air, or on the ground between two hops), and a moment longer; all that time a pet that is there sits still (it
// only moves up and down), even on the round back of a big one, so the next to arrive and the dropped gem meet it.
let held = false;      // a gem is being held over the jar (setHeld)
let heldSteps = 0;     // ...for this many physics steps
let call = null;       // what the pets answer: { x, tier, left, busy, drop } (left: the steps it lasts once nothing
                       // is on its way any more; busy: the steps it may go on after the finger; drop: the gem dropped)
let callStep = 0;      // physics steps counted
let hopAt = 0;         // ...and the step from which the next pet may set off
function callPets(x, tier, drop) {   // a drop calls them (dropFruit)
    if (!CALL) return;
    if (heldSteps < CALL.wait) FX.calling(x, spawnY(tier), TIERS[tier]);   // (a held gem has its rings already)
    call = { x, tier, left: CALL.after, busy: CALL.longest, drop };
}
// The hop a pet can make toward x from where it stands: { vx, vy, off }: the speed it leaves the ground with (px a
// step: across, and up) and the gems on its back, which it throws off. null: what lies on it is too heavy for it
// (or cannot move at all), or even a short hop that way is higher than it can jump (with a load on its back it
// then jumps where it is, to shake that off).
// Its push would lift it CALL.pets jump px straight up (g: gravity, px a step each step); with a load on its back
// it lifts the two that much less (`most` px), and one hop takes it as far across as that at the most. The hop is the longest of a few (all
// the way to x, or a full stride; then shorter ones) that it can make: high enough for its length (CALL.arc), to
// pass over all that lies between and to come down on what lies there, and no higher or faster than its push
// allows.
function planHop(b, x, g) {
    const r = b.currentRadius, x0 = b.position.x, y0 = b.position.y, dir = x < x0 ? -1 : 1;
    const way = [], off = [];
    for (const o of Composite.allBodies(engine.world)) {
        if (o === b || o.leap || o.isDropping || !(o.tier !== undefined || o.crate || o.jarPart)) continue;   // (gems in the air are not in the way)
        // right over it: a gem it has to throw off; a crate or a part of the jar, which stays
        if (o.tier !== undefined && o.position.y < y0 - 2 && Math.abs(o.position.x - x0) < (o.currentRadius + r) * 0.55) off.push(o);
        else if (o.tier === undefined && o.bounds.max.y < y0 && o.bounds.max.x > x0 - r * 0.7 && o.bounds.min.x < x0 + r * 0.7) return null;
        else way.push(o);
    }
    const load = off.reduce((sum, o) => sum + o.mass, 0);
    if (load > strengthOf(b)) return null;
    const most = petOf(b.tier).jump * b.mass / (b.mass + load);   // how high its push takes it, with that on its back
    // the top of everything between two places across the jar (px from the top of the board; the floor, when nothing is there)
    const topOf = (from, to) => { let top = GAME_HEIGHT; for (const o of way) if (o.bounds.max.x > from && o.bounds.min.x < to) top = Math.min(top, o.bounds.min.y); return top; };
    const all = Math.abs(x - x0);
    for (const part of [1, 0.7, 0.45, 0.25]) {
        const d = Math.min(all, most * CALL.stride) * part, xl = x0 + dir * d;
        const rest = y0 - (topOf(xl - r * 0.6, xl + r * 0.6) - r);   // how much higher than now its middle comes to rest there,
        const ahead = x0 + dir * r * 0.3, past = xl + dir * r;
        const clear = y0 - (topOf(Math.min(ahead, past), Math.max(ahead, past)) - r - CALL.over);   // ...how high it has to rise to pass over all that lies between,
        const flat = (most - Math.sqrt(Math.max(0, most * most - d * d / 4))) / 2;                     // ...and how high a hop that far is at the least, with its push
        const h = Math.max(Math.min(CALL.least, most), d * CALL.arc, clear, rest + CALL.over, flat);
        if (h > most) continue;
        const vy = Math.sqrt(2 * g * h), vx = d / (vy / g + Math.sqrt(2 * (h - rest) / g));
        if (vx * vx + vy * vy > 2 * g * most * 1.02) continue;
        return { vx: dir * vx, vy, off };
    }
    // no hop that way: with a load on its back it still jumps on the spot, as high as it can, to shake it off
    return off.length ? { vx: dir * 0.5, vy: Math.sqrt(2 * g * most), off } : null;
}
if (CALL) Events.on(engine, 'beforeUpdate', () => {
    const g = engine.gravity.y * engine.gravity.scale * (1000 / 60) ** 2;   // gravity, px a step each step
    const gems = Composite.allBodies(engine.world).filter(b => b.tier !== undefined);
    callStep++;
    for (const pr of engine.pairs.list) if (pr.isActive) pr.bodyA.parent.touched = pr.bodyB.parent.touched = callStep;   // what stands on something
    // the pets in the air: nothing moves them but gravity. One that is on something again, and no longer on its way up, has landed
    for (const b of gems) {
        const j = b.leap;
        if (!j) continue;
        j.t++;
        if (!(j.t > 5 && b.touched === callStep && b.velocity.y > -0.5) && j.t < 300) continue;
        b.leap = null;
        b.frictionAir = j.air;
        Body.setVelocity(b, { x: b.velocity.x * CALL.land, y: b.velocity.y });   // (on its feet)
        Body.setAngularVelocity(b, b.angularVelocity * CALL.land);
        // it got no nearer the finger: the more often in a row, the longer it waits before it tries again
        const left = Math.abs(j.to - b.position.x), nearer = left < Math.abs(j.to - j.from) - b.currentRadius * 0.3;
        b.stuck = nearer ? 0 : (b.stuck || 0) + 1;
        b.restUntil = callStep + (b.stuck ? Math.min(240, 60 * b.stuck) : CALL.rest);
        b.coming = nearer && left >= b.currentRadius * 0.6 ? j.to : undefined;   // (not there yet: the call waits for its next hop)
    }
    // the call: where the held gem is, from a moment after it was picked up; or where a gem was dropped (callPets)
    const holding = held && !isGameOver && !rainbow.now && ++heldSteps >= CALL.wait;   // (a Rainbow gem has no like to call)
    if (!held) heldSteps = 0;
    if (holding) {
        call = { x: dropX, tier: currentTier, left: CALL.after, busy: CALL.longest };
        if ((heldSteps - CALL.wait) % 40 === 0) FX.calling(dropX, spawnY(currentTier), TIERS[currentTier]);
    }
    if (isGameOver) call = null;
    let busy = holding;
    if (call && !holding) {
        busy = call.busy > 0 && ((call.drop && call.drop.isDropping) || gems.some(o => (o.leap ? o.leap.to : o.coming) === call.x));
        if (busy) call.busy--;
        else if (--call.left < 0) call = null;
    }
    // a pet that is there sits still as long as the call lasts; so does the pet that two of them made there, which
    // shuffles to the very place, so that it meets the next one made there and the two merge again
    for (const b of gems) {
        const made = !!call && !!b.sitFor && b.sitFor.tier === call.tier && Math.abs(b.sitFor.x - call.x) < 12;
        const mine = !!call && !b.isMerging && (b.tier === call.tier || made), reach = b.currentRadius * (made ? 1.5 : 0.6);
        if (b.sitAt !== undefined && !(mine && Math.abs(call.x - b.sitAt) < reach)) b.sitAt = undefined;
        if (b.sitAt === undefined && mine && !b.leap && !b.isDropping && (made || !b.isGrowing) && Math.abs(call.x - b.position.x) < reach) b.sitAt = b.position.x;
        if (b.sitAt === undefined) continue;
        if (made) b.sitAt += Math.max(-2, Math.min(2, call.x - b.sitAt));
        Body.setPosition(b, { x: b.sitAt, y: b.position.y });
        Body.setVelocity(b, { x: 0, y: b.velocity.y });
        Body.setAngularVelocity(b, 0);
    }
    if (!call || callStep < hopAt) return;
    // the nearest pet that can hop sets off
    let b = null, away = Infinity;
    for (const o of gems) {
        if (o.tier !== call.tier || o.isDropping || o.isMerging || o.isGrowing || o.leap || callStep < (o.restUntil || 0)) continue;
        const d = Math.abs(call.x - o.position.x);
        if (d < o.currentRadius * 0.6 || d >= away) continue;                 // (it is here already)
        if (o.touched !== callStep || o.speed > 3) continue;                  // in the air, or tumbling
        b = o; away = d;
    }
    if (!b) return;
    const hop = planHop(b, call.x, g);
    if (!hop) { b.restUntil = callStep + 25; b.coming = undefined; return; }  // (no hop for it now: it looks again in a moment)
    hopAt = callStep + CALL.apart;
    b.leap = { t: 0, from: b.position.x, to: call.x, air: b.frictionAir };
    b.coming = undefined;
    b.frictionAir = 0;                                                        // (a clean arc: nothing but gravity)
    Body.setAngularVelocity(b, 0);
    Body.setVelocity(b, { x: hop.vx, y: -hop.vy });
    // what lies on it goes up with it, and off to the side it leans to
    for (const o of hop.off) Body.setVelocity(o, { x: o.velocity.x + (o.position.x < b.position.x ? -2.2 : 2.2), y: Math.min(o.velocity.y, -hop.vy * CALL.toss) });
    Sound.play('hop', b.tier);
    FX.hop(b.position.x, b.position.y + b.currentRadius, b.currentRadius);
});

// --- PULL --- (a set with pull: true in GAME.skins, the Cosmic Gems)
// Gems of the same level pull each other in, like planets, so alike gems near each other drift together, meet
// and merge. The higher the level, the stronger the pull. It falls off with the distance between them (as
// gravity does, 1 / distance squared) and reaches PULL_RANGE; gems of different levels don't pull each other.
// Each pair pulls both ways with the same force, so the jar as a whole doesn't move. Faint threads show the
// pairs that pull (fx.js).
const PULL = !!(SKIN && SKIN.pull);
const PULL_RANGE = 3.5;                       // how far the pull reaches, in touching distances (the two radii added)
const pullOf = tier => 0.5 + 0.08 * tier;     // x a gem's weight when the two touch, growing with the level
const PULL_MAX = 0.9;                         // never more than this x its weight, so a gem never flies up to another
let pullLinks = [];                           // the pairs pulling right now: [gem, gem, strength 0-1]
if (PULL) Events.on(engine, 'beforeUpdate', () => {
    pullLinks = [];
    if (isGameOver) return;
    const w = engine.gravity.scale;           // a gem's weight is its mass x this
    const gems = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);
    for (let i = 0; i < gems.length; i++) {
        const a = gems[i];
        for (let j = i + 1; j < gems.length; j++) {
            const b = gems[j];
            if (a.tier !== b.tier) continue;
            const dx = b.position.x - a.position.x, dy = b.position.y - a.position.y;
            const d = Math.hypot(dx, dy) || 1, touch = a.currentRadius + b.currentRadius;
            if (d > touch * PULL_RANGE) continue;
            const k = Math.min(PULL_MAX, pullOf(a.tier) * (touch / d) ** 2);
            const f = k * w * Math.min(a.mass, b.mass);
            a.force.x += f * dx / d; a.force.y += f * dy / d;
            b.force.x -= f * dx / d; b.force.y -= f * dy / d;
            pullLinks.push([a, b, k / PULL_MAX]);
        }
    }
});
// how fast two bodies meet, along the line between them
function meetSpeed(pair) {
    const n = pair.collision.normal, a = pair.bodyA.velocity, b = pair.bodyB.velocity;
    return Math.abs((a.x - b.x) * n.x + (a.y - b.y) * n.y);
}
// --- RUBBER --- (a set with rubber in GAME.skins, the Odd Shapes)
// Every gem is made of rubber: it keeps most of its speed when it hits something (bounceOf), so a dropped gem
// bounces a few times before it lies still, the small ones longest, and a pile is never quite at rest while gems
// are landing on it. Each bounce has its boing and the gem swells for a moment (the picture only: its outline
// stays as it is). The rest of the game is the same: a gem counts as landed from its first touch, and it merges
// with its like whenever the two touch, in the air or not.
if (RUBBER) Events.on(engine, 'beforeUpdate', () => {
    for (const b of Composite.allBodies(engine.world)) {
        if (!b.boing || b.isGrowing) continue;
        b.boing--;
        const k = spriteScale(b.currentRadius) * (1 + 0.14 * Math.sin(Math.PI * b.boing / 9));
        b.render.sprite.xScale = b.render.sprite.yScale = k;
    }
});
// a gem landing: the sound, buzz and dust follow its level (its weight) and how hard it hit
function thud(gem, speed, scale = 1) {
    const impact = impactOf(speed) * scale;
    gem.lastThud = performance.now();
    if (RUBBER) { gem.boing = 9; Sound.play('boing', gem.tier, impact); }
    else Sound.play('land', gem.tier, impact);
    Haptics.play('land', gem.tier, impact);
    FX.thud(gem.position.x, FLOAT ? gem.bounds.min.y : gem.bounds.max.y, TIERS[gem.tier], gem.tier, impact);
}
// a gem already in the jar knocking hard into something (a big gem falling into a gap); the heavier of two
// gems makes the sound, and each gem at most every 0.35 s, so a settling pile stays quiet
function knock(a, b, speed) {
    if (speed < KNOCK_SPEED || a.isGrowing || b.isGrowing) return;
    const gem = [a, b].filter(x => x.tier !== undefined && !x.isMerging).sort((x, y) => y.tier - x.tier)[0];
    if (!gem || performance.now() - (gem.lastThud || 0) < 350) return;
    thud(gem, speed, 0.8);
}
const render = Render.create({
    element: board,
    engine: engine,
    options: { width: GAME_WIDTH, height: GAME_HEIGHT, wireframes: false, background: '#00000000' }  // the board's grid shows through
});
if (ERUPT) { const art = bombArt(); render.textures[BOMB_ART] = art; bombUrl = art.toDataURL(); }   // (the lava bomb's picture)
if (CLASH || LAVA) render.textures[CINDER_ART] = cinderArt();                                         // (a cinder's)

// --- THE CLOCK ---
// The game runs at the same speed on every phone, whatever its screen: the physics moves in steps of 1/60 s of
// game time (every rule that counts steps counts these), and SPEED steps of game time pass for every one of real
// time. A screen that redraws 60, 90, 120 or 144 times a second gets as many steps as the time since its last
// frame calls for (none, one or two), and each frame is drawn in between the last two steps, so the movement is
// smooth on all of them. (Matter's own Runner made one step per frame: a 120 Hz phone played twice as fast as a
// 60 Hz one.) Runner.run(runner, engine) and Runner.stop(runner) start and stop this clock, as they did Matter's.
const STEP = 1000 / 60;                 // one physics step: ms of game time
const SPEED = GAME.speed || 1.3;        // game time for each ms of real time
const MAX_STEPS = 5;                    // most steps in one frame: a slow phone slows the game down, it doesn't choke
const runner = Runner.create();
let clockOn = true, clockAt = null, owed = 0;   // owed: game time that has passed and is not stepped yet
// Something is in front of the game: a panel, the home menu or the loading screen (#boot, gems/index.html); the panel after a
// game is no cover: that game is over. The game stands still behind it, whoever starts the clock: started there, it waits, and
// runs as soon as nothing is in front.
const covered = () => !!document.querySelector('.overlay.show:not(#gameover):not(.out), #boot:not(.off)') || !!(window.Meta && Meta.menuOpen);
let clockWaits = false;
Runner.run = () => { clockWaits = covered(); clockOn = !clockWaits; return runner; };
Runner.stop = () => { clockOn = clockWaits = false; };
Runner.run(runner, engine);
// Slow motion for a moment (a great merge, the last gem over the line): the game runs `factor` times as fast for `ms`
// of real time. Only how fast it plays changes, never what happens. Not in Gem Rush, whose clock is real time, nor in a
// set that keeps the beat of the music, nor for a player who asked their phone for less motion.
let slowFactor = 1, slowLeft = 0;
const calmMotion = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
function slowMo(factor, ms) {
    if (RUSH || BEAT || (calmMotion && calmMotion.matches)) return;
    slowFactor = slowLeft > 0 ? Math.min(slowFactor, factor) : factor;
    slowLeft = Math.max(slowLeft, ms);
}
// --- THE PICTURE ---
// The jar is drawn by Gems (fx.js), on Matter's canvas and with the pictures its bodies name (render.sprite), so the
// rules that swell or change a picture work as they did. What it needs to know of the game is here. `soft` is how much
// the gems of a set give when they land: rock and metal hardly, a pet or a rubber thing a lot.
const SOFT = { rocks: 0.8, crystal: 0.7, ocean: 1, royal: 0.8, cosmic: 1, volcano: 0.85, pixel: 0.75, odd: 1.5, cyber: 0.75, neon: 1.05, pets: 1.3, atoms: 1.1, fruit: 1.1, animal: 1.2, sweets: 1.2 };
const pictureWidth = tier => BLOCKS ? TIERS[tier] * BLOCKS.side : TIERS[tier] * 2 * SPRITE_FIT;   // how wide a gem's picture is in the jar
Gems.init({
    canvas: render.canvas, textures: render.textures, sprites: SPRITES,
    bodies: () => Composite.allBodies(engine.world),
    width: pictureWidth, scale: tier => pictureWidth(tier) / SPRITE_SIZE,
    down: DOWN, afloat: !!SWIRL, soft: SOFT[SKIN ? SKIN.id : MODE], blocky: !!SKIN && SKIN.id === 'pixel', lit: !!SKIN && SKIN.id === 'neon'
});
// --- THE HAND --- (fx.js Hand: how the gem in the hand moves, and where its guide line ends)
Hand.init({
    board, down: DOWN, aims: !SWIRL, guides: [dropGuide, dropGuide2], lines: [aimLine, aimLine2], tray: () => [nextImg, nextMateImg],
    spots() {   // [x, y, size, level] of the gem in the hand (of both, in a pairs set)
        const [x, x2] = TWINS ? twinSpots(dropX, currentTier, currentMate) : [dropX], one = [x, spawnY(currentTier), TIERS[currentTier], currentTier];
        return TWINS ? [one, [x2, spawnY(currentMate), TIERS[currentMate], currentMate]] : [one];
    },
    picture: i => i ? SPRITES[currentMate] : rainbow.now ? RAINBOW.url : (BLOCKS && blockUrl[currentTier]) || SPRITES[currentTier],
    bodies: () => Composite.allBodies(engine.world),
    floor: tier => WATER && !rainbow.now && underWater(tier) < 0 ? WATER.y : GAME_HEIGHT,   // (a gem that floats goes no deeper than the water's surface)
    joins(i, b) {   // would the two become one? (the same rule as when they touch)
        const tier = i ? currentMate : currentTier, plain = i || !rainbow.now;
        if (b.tier === undefined || bomb === 2) return false;
        return plain ? tier < TIERS.length - 1 && (b.rainbow || b.tier === tier) : canLift(b);
    }
});
// between: how far the picture is from the step before the last (0) to the last (1); dt: seconds since the last frame
function drawFrame(between, dt = 1 / 60) {
    Gems.draw(between, dt);
}
(function frame(now) {
    requestAnimationFrame(frame);
    if (now === undefined) return;
    const dt = clockAt === null ? 0 : now - clockAt;
    clockAt = now;
    Sharp.watch(dt);
    if (clockWaits && !covered()) Runner.run(runner, engine);
    let slow = 1;
    if (clockOn) {
        if (slowLeft > 0) { slow = slowFactor + (1 - slowFactor) * Math.max(0, 1 - slowLeft / 150); slowLeft -= dt; }   // (back to full speed over the last 150 ms)
        owed += (dt > 250 ? STEP : dt) * SPEED * slow;   // (back from another app, or a long hitch: no racing to catch up)
        let n = 0;
        while (owed >= STEP && n++ < MAX_STEPS) {
            for (const b of Composite.allBodies(engine.world)) { if (!b.isStatic) { b.wasX = b.position.x; b.wasY = b.position.y; b.wasA = b.angle; } }
            Engine.update(engine, STEP);
            owed -= STEP;
        }
        if (owed >= STEP) owed = 0;
    }
    FX.time(slow);
    Hand.step(Math.min(dt, 50) / 1000);
    drawFrame(clockOn ? owed / STEP : 1, Math.min(dt, 50) / 1000 * slow);
})();

// --- FEVER --- (GAME.fever: Gem Jar; not in the Gem Mine, whose stages are measured without it)
// Every merge of a combo fills a gauge. Ten of them fill it (twenty in a twins set, where two gems fall with every drop
// and a combo lasts and lasts), and Fever starts: for ten seconds of play every merge is worth double. A combo that ends
// does not end it. Merges while it runs do not count for the next one: when it is over the gauge begins again from
// nothing, as it does when a combo ends. (Counted straight on, at 20, 30, ..., the Royal Twins were in Fever nearly from
// the first drop to the last, and it was nothing special there any more.) It is counted in steps, so it stands still
// while the game does. The classes `fever` and `fever-last` (its last two seconds) are on <body> for the looks;
// feverFill() is the gauge, 0 to 1, and feverLeft() goes from 1 to 0 for a countdown.
const FEVER = GAME.fever && !MINE ? {
    every: TWINS ? 20 : 10,                  // merges in a combo
    steps: Math.round(10 * 60 * SPEED),      // how long it lasts: ten seconds
    last: Math.round(2 * 60 * SPEED),        // ...the last of them, as a warning
    times: 2,                                // what the points are multiplied by
} : null;
let fever = 0;       // the steps that are left of it (0: it is off)
let feverFrom = 0;   // the merge of the combo after which the gauge began
const feverLeft = () => FEVER ? fever / FEVER.steps : 0;
const feverFill = () => !FEVER ? 0 : fever > 0 ? 1 : Math.max(0, Math.min(1, (combo - (combo < feverFrom ? 0 : feverFrom)) / FEVER.every));
function feverGrows() {   // one merge more in the combo
    if (combo <= feverFrom) feverFrom = 0;   // (a new combo has begun)
    if (!(fever > 0) && combo - feverFrom >= FEVER.every) startFever();
    if (fever > 0) feverFrom = combo;
}
function feverLook() {
    document.body.classList.toggle('fever', fever > 0);
    document.body.classList.toggle('fever-last', fever > 0 && fever <= FEVER.last);
}
function startFever() {
    fever = FEVER.steps;
    feverLook();
    Sound.play('feverStart');
    Haptics.play('maxMerge');
    emitGame('fever', true);
}
function stopFever(quiet) {
    if (!(fever > 0)) return;
    fever = 0;
    feverLook();
    if (!quiet) Sound.play('feverEnd');
    emitGame('fever', false);
}
function setFever(left) {   // as it was: a saved game, or a drop taken back
    const was = fever;
    fever = FEVER ? Math.max(0, Math.min(FEVER.steps, left | 0)) : 0;
    if (!FEVER) return;
    feverLook();
    if ((was > 0) !== (fever > 0)) emitGame('fever', fever > 0);
}
if (FEVER) {
    Events.on(engine, 'beforeUpdate', () => {
        if (!(fever > 0) || isGameOver) return;
        if (fever === 1) stopFever(); else if (--fever === FEVER.last) feverLook();
    });
    onGame('restart', () => stopFever(true));
}

const wallOptions = { isStatic: true, render: { fillStyle: '#34495e' } };
const ground = Bodies.rectangle(GAME_WIDTH / 2, flipY(GAME_HEIGHT + 25), GAME_WIDTH, 50, wallOptions);   // (floating: the ceiling)
const leftWall = Bodies.rectangle(-25, GAME_HEIGHT / 2, 50, GAME_HEIGHT * 2, wallOptions);
const rightWall = Bodies.rectangle(GAME_WIDTH + 25, GAME_HEIGHT / 2, 50, GAME_HEIGHT * 2, wallOptions);
Composite.add(engine.world, [ground, leftWall, rightWall]);
// a Gem Mine stage adds its beams, pegs, crates and starting gems
if (MINE) Mine.setupWorld();

let dangerTimer = 0;

Events.on(engine, 'beforeUpdate', () => {
    if (isGameOver) return;
    let isAnyBodyAboveLine = false;

    Composite.allBodies(engine.world).forEach(body => {
        if (body.isGrowing) {
            const growthStep = body.targetRadius / 30;
            let newRadius = body.currentRadius + growthStep;
            if (newRadius >= body.targetRadius) {
                const scale = body.targetRadius / body.currentRadius;
                Body.scale(body, scale, scale);
                body.currentRadius = body.targetRadius;
                body.isGrowing = false;
                syncSprite(body);
            } else {
                const scale = newRadius / body.currentRadius;
                Body.scale(body, scale, scale);
                body.currentRadius = newRadius;
                syncSprite(body);
            }
            if (BLOCKS) Body.setInertia(body, Infinity);   // (scaling works its turning out again: a block never turns)
        }

        // Fallback for a drop wedged against a wall: once it has fallen for a second and stopped, it counts as landed
        if (body.isDropping) {
            body.dropAge = (body.dropAge || 0) + 1;
            if (body.dropAge > 60 && body.speed < 0.3) body.isDropping = false;
        }

        // Touching or crossing the line is fine; you lose only when a landed item (or a crate) is
        // entirely above it (its lowest point is above the line; floating: entirely below it)
        if (!SWIRL && (body.tier !== undefined || body.crate || body.cinder) && !body.isGrowing && !body.isDropping && body.sitAt === undefined) {   // (nor a pet that sits waiting, COME HERE)
            if (FLOAT ? body.bounds.min.y > GAME_HEIGHT - DANGER_Y : body.bounds.max.y < DANGER_Y) {
                if (Math.abs(body.velocity.y) < 2 && Math.abs(body.velocity.x) < 2 || body.hopLeft > 0) {   // (hopping to the beat is not falling)
                    isAnyBodyAboveLine = true;
                }
            }
        }
    });

    if (SWIRL) return;   // (a round jar has no line: it is full by its seats, and THE SWIRL counts them and runs the countdown itself)
    if (isAnyBodyAboveLine) {
        dangerTimer++;
        if (dangerTimer > 180) gameOver('full');
    } else {
        dangerTimer = 0;
    }
});
// the Gem Mine counts physics steps: a stage ends a moment after its goal is met, or once the last drop has settled
// Nothing gets out of the jar, nor deep into its walls. They hold, but whatever is caught between one of them and a much
// heavier gem can be pushed right through it in a single step: it is set back before anybody sees it.
const DEEP = 5;   // px that something may be pressed into a wall or the floor
const NUDGE = 4;  // px a step that a gem still drifts on once it has been pressed out from between two others (without a
                  // limit a small one between two big ones shot up out of the jar)
function holdInside() {
    for (const b of Composite.allBodies(engine.world)) {
        if (b.isStatic) continue;
        const push = Math.hypot(b.positionImpulse.x, b.positionImpulse.y);
        if (push > NUDGE) { b.positionImpulse.x *= NUDGE / push; b.positionImpulse.y *= NUDGE / push; }
        let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
        for (const v of b.vertices) { if (v.x < left) left = v.x; if (v.x > right) right = v.x; if (v.y < low) low = v.y; if (v.y > high) high = v.y; }
        const dx = left < -DEEP ? -DEEP - left : right > GAME_WIDTH + DEEP ? GAME_WIDTH + DEEP - right : 0;
        const dy = FLOAT ? (low < -DEEP ? -DEEP - low : 0) : high > GAME_HEIGHT + DEEP ? GAME_HEIGHT + DEEP - high : 0;
        if (!dx && !dy) continue;
        const { x, y } = b.velocity;
        Body.setPosition(b, { x: b.position.x + dx, y: b.position.y + dy });
        Body.setVelocity(b, { x: x * dx < 0 ? 0 : x, y: y * dy < 0 ? 0 : y });   // (and it goes no further that way)
    }
}
if (!SWIRL) Events.on(engine, 'afterUpdate', holdInside);   // (a round jar has no walls: everything keeps to its orbit)
Events.on(engine, 'afterUpdate', () => { if (MINE) Mine.tick(); });

// --- THE FINALE ---
// Between the end of a game and its panel. The jar is full: slow motion and a light on the gem that did it, so that the
// player sees why it is over. Then the gems go off one after another, from the smallest to the greatest, faster and
// faster, the greatest last and with a kick, and as it goes the panel comes. It gives no points, so scores stay
// comparable. A tap goes straight to the panel. For a player who asked their phone for less motion the gems just fade.
// The gems are kept as they lay: Keep Going, or more time, puts them back (goOn).
const FINALE = {   // ms: the light on the gem (or the word), the small gems, a breath before the greatest
    full: { look: 420, pops: 540, breath: 140 },
    time: { look: 420, pops: 400, breath: 110 },   // Gem Rush: TIME'S UP!
    win: { look: 180, pops: 420, breath: 110 },    // a Gem Mine stage: its goal is met
    drops: { look: 420 }                           // ...or its drops are used up: the gems stay where they are
};
const FINALE_AFTER = 90;    // ...and the burst of the greatest is seen before the panel slides over it
const FINALE_GRACE = 350;   // a tap this soon after the end was still meant for the game
const FINALE_BURSTS = 16;   // so many gems go with a full burst (the greatest ones): a cheap phone has enough to do
const FINALE_CALM = { look: 260, fade: 260 };
let ending = null;    // the finale that is running: { skip() }
let overJar = [];     // everything loose in the jar as it lay when the game ended: [{ b, x, y, angle, w, h }] (w, h: the size of its picture)
const overLight = document.getElementById('over-light');

function finale(reason, then) {
    const plan = FINALE[reason] || FINALE.full, calm = !!(calmMotion && calmMotion.matches);
    overJar = Composite.allBodies(engine.world).filter(b => !b.isStatic).map(b => ({ b, x: b.position.x, y: b.position.y, angle: b.angle,
        w: b.render.sprite ? b.render.sprite.xScale : 1, h: b.render.sprite ? b.render.sprite.yScale : 1 }));
    // small before great, and among alike from left to right
    const line = plan.pops ? overJar.filter(g => g.b.tier !== undefined && !g.b.isMerging).sort((p, q) => p.b.tier - q.b.tier || p.x - q.x) : [];
    const n = line.length, pops = Math.min(plan.pops, 130 * (n - 1)), last = plan.look + (n > 1 ? pops + plan.breath : 0);
    line.forEach((g, i) => { g.at = i === n - 1 ? last : plan.look + pops * (1 - Math.pow(1 - i / (n - 1), 2.4)); });
    const why = reason === 'full' ? whyFull() : null, t0 = performance.now(), me = { skip: null };
    let next = 0;
    ending = me;
    board.classList.add('over');   // (the gem in hand goes: it will not be dropped any more)
    if (why) { light(why, true); if (!calm) slowMo(0.25, plan.look); }
    if (reason === 'time') FX.banner('word_timesup');

    const done = () => { ending = null; light(null); then(); };
    // gem i of the line goes: out of the jar, with its burst (of a very full jar the smallest ones just go)
    const pop = i => {
        const { b } = line[i], great = i === n - 1, r = TIERS[b.tier];
        Composite.remove(engine.world, b);
        if (great) { FX.merge(b.position.x, b.position.y, r * 1.2, 1); FX.punch(1); } else if (n - i <= FINALE_BURSTS || i % 3 === 0) FX.merge(b.position.x, b.position.y, r, 0);
    };
    const popUpTo = to => {
        if (next >= to) return;
        while (next < to) pop(next++);
        Sound.play('finale', to - 1, n);
        Haptics.play('finale', to - 1, n);
    };
    me.skip = () => { if (performance.now() - t0 < FINALE_GRACE) return; if (!calm) popUpTo(n); done(); };
    (function step() {
        if (ending !== me) return;                  // (a new game has begun, or this one goes on)
        if (!isGameOver) { ending = null; light(null); board.classList.remove('over'); return; }
        const t = performance.now() - t0;
        if (calm) {
            const k = n ? Math.max(0, Math.min(1, (t - FINALE_CALM.look) / FINALE_CALM.fade)) : 0;
            line.forEach(g => { g.b.render.opacity = 1 - k; });
            if (t >= FINALE_CALM.look + (n ? FINALE_CALM.fade : 0)) { line.forEach(g => Composite.remove(engine.world, g.b)); done(); return; }
        } else {
            if (why && t < plan.look) light(why); else light(null);   // (it follows the gem: in a round jar it goes on circling)
            let to = next;
            while (to < n && t >= line[to].at) to++;
            popUpTo(to);
            // the ones that go next swell up first, the greatest most of all
            for (let i = next; i < n; i++) {
                const g = line[i], great = i === n - 1, before = great ? plan.breath + 40 : 90, k = 1 - (g.at - t) / before;
                if (k <= 0) { if (!great) { i = Math.max(i, n - 2); } continue; }
                const s = 1 + (great ? 0.3 : 0.18) * k * k;
                g.b.render.sprite.xScale = g.w * s; g.b.render.sprite.yScale = g.h * s;
            }
            if (t >= last + (n ? FINALE_AFTER : 0)) { done(); return; }
        }
        requestAnimationFrame(step);
    })();
}
// The gem that filled the jar: of those that lie wholly above the line the one that is furthest out (floating: below it);
// a round jar has no line, there it is the one that came last
function whyFull() {
    const all = Composite.allBodies(engine.world).filter(b => (b.tier !== undefined || b.crate || b.cinder) && !b.isDropping && !b.isMerging);
    if (SWIRL) return all.sort((p, q) => q.id - p.id)[0];
    return all.sort((p, q) => FLOAT ? q.bounds.min.y - p.bounds.min.y : p.bounds.max.y - q.bounds.max.y)[0];
}
// the light on a gem (fresh: it comes now, with a ring that closes in on it); null: out
function light(b, fresh) {
    if (!b) { if (overLight.classList.contains('show')) overLight.classList.remove('show'); return; }
    if (fresh) light.scale = board.clientWidth / GAME_WIDTH;
    const k = light.scale, st = overLight.style;
    st.setProperty('--x', `${(b.position.x * k).toFixed(1)}px`);
    st.setProperty('--y', `${(b.position.y * k).toFixed(1)}px`);
    if (!fresh) return;
    st.setProperty('--r', `${(Math.max(b.bounds.max.x - b.bounds.min.x, b.bounds.max.y - b.bounds.min.y) / 2 * k + 7).toFixed(1)}px`);
    void overLight.offsetWidth;   // (the ring starts from outside each time)
    overLight.classList.add('show');
}
document.addEventListener('pointerdown', () => { if (ending) ending.skip(); }, { capture: true });

// It goes on after all (Keep Going, more time, more drops): everything is back as it lay when the game ended
function goOn() {
    closeOver();
    const inJar = new Set(Composite.allBodies(engine.world)), gone = overJar.some(g => !inJar.has(g.b));   // (none: the panel came without a finale, nothing has moved)
    for (const { b, x, y, angle, w, h } of overJar) {
        if (gone) {
            if (!inJar.has(b)) Composite.add(engine.world, b);
            Body.setPosition(b, { x, y });
            Body.setAngle(b, angle);
            Body.setVelocity(b, { x: 0, y: 0 });
            Body.setAngularVelocity(b, 0);
        }
        if (b.render.sprite) { b.render.sprite.xScale = w; b.render.sprite.yScale = h; }
        b.render.opacity = 1;
    }
    overJar = [];
    if (SWIRL) swirlPutBack = true;
    isGameOver = false;
    dangerTimer = 0;
}

// --- THE PANEL AFTER A GAME ---
// In this order: the best gem of this game, a warm word that is true, the score counting up, how it stands to the best
// score, the one goal that is nearest to done (meta.js), and Play Again, which is there and works from the first moment.
// All of it is in its place when the panel comes, so nothing moves under a finger; after that things only count and fill.
const over = document.getElementById('gameover');
const OVER_COUNT = { from: 140, ms: 700 };   // when the score counts up, after the panel has come
const OVER_GUARD = 240;   // ms in which its buttons do nothing yet: the tap that skipped the finale is not one for them
let overAt = 0;           // when the panel came (0: it is not there)
let overWaits = [];       // what is to happen in it once it has come: [fn, ms after that]
let overTimers = [];
let overTop = -1, overCombo = 0;   // the best gem this game has made, and its best combo
onGame('merge', (tier, points, now) => { overTop = Math.max(overTop, tier); overCombo = Math.max(overCombo, now); });
const overReady = () => overAt > 0 && performance.now() - overAt >= OVER_GUARD;
// do `fn` that long after the panel has come (it may be asked for before it is there); a new game calls all of it off
function overLater(fn, ms) { if (overAt) overTimers.push(setTimeout(fn, ms)); else overWaits.push([fn, ms]); }
function closeOver() {
    ending = null;
    light(null);
    overLight.removeAttribute('style');
    board.classList.remove('over');
    overTimers.forEach(clearTimeout);
    overTimers = []; overWaits = [];
    overAt = 0;
    over.classList.remove('show', 'gem', 'mine', 'record');
    over.querySelectorAll('.go-confetti').forEach(c => c.remove());
}
// everything that is known when the game ends
function fillOver(reason) {
    const calm = !!(calmMotion && calmMotion.matches), $ = id => document.getElementById(id);
    const top = SWIRL ? swirlTop : Math.max(overTop, ...Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.rainbow).map(b => b.tier));
    const share = startBest > 0 ? score / startBest : 0;
    // what went well, in one word or two: only what is true
    $('go-cheer').textContent = isNewBest ? (startBest > 0 ? 'New best!' : 'Great start!') : share >= 0.92 ? 'So close!'
        : overCombo >= 10 ? `${overCombo}x combo!` : top >= TIERS.length - 3 ? 'What a gem!' : ['Nice game', 'Good game', 'Well played'][gameNo % 3];
    $('go-title').textContent = reason === 'time' ? "Time's up!" : FULL_TITLE;
    over.classList.toggle('record', isNewBest && !MINE);
    over.classList.toggle('mine', !!MINE);
    over.classList.toggle('gem', !MINE && top >= 0);
    $('go-gem').style.display = !MINE && top >= 0 ? '' : 'none';
    if (top >= 0) {
        $('go-gem').querySelector('img').src = SPRITES[top];
        const name = tierName(top);
        $('go-gem').querySelector('b').textContent = SWIRL ? '' : name.length > 14 ? name : `Best gem: ${name}`;   // (a long name fills the line alone; atoms say it below)
    }
    // the best score: beaten, near, or simply what it is
    const near = !isNewBest && share >= 0.85, best = $('go-best');
    best.classList.toggle('near', near);
    best.classList.remove('lands');
    $('go-best-val').textContent = near ? `${(startBest - score).toLocaleString()} from your best` : isNewBest && startBest > 0 ? `Before: ${startBest.toLocaleString()}` : bestScore.toLocaleString();
    // the score counts up, then the best score answers
    const el = $('go-score');
    el.textContent = calm ? score.toLocaleString() : 0;
    overLater(() => {
        const no = gameNo, t0 = performance.now();
        let tick = 0;
        (function step() {
            if (no !== gameNo || !overAt) return;
            const t = performance.now(), k = calm || !score ? 1 : Math.min(1, (t - t0) / OVER_COUNT.ms);
            el.textContent = Math.round(score * countShare(k)).toLocaleString();
            if (k < 1) { if (t >= tick) { tick = t + 60; Sound.play('countUp', k); } requestAnimationFrame(step); return; }
            if (MINE) return;
            if (isNewBest || near) best.classList.add('lands');
            if (isNewBest && startBest > 0) { Sound.play('newBest'); Haptics.play('maxMerge'); if (!calm) confetti(); }
        })();
    }, OVER_COUNT.from);
}
const countShare = k => 1 - Math.pow(1 - k, 3);                        // how much of the score stands there at `k` (0 to 1) of the time,
const countTime = share => OVER_COUNT.from + OVER_COUNT.ms * (1 - Math.cbrt(1 - Math.min(1, share)));   // ...and when a part of it is reached (Gem Rush: a star)
function confetti() {   // a handful of paper from the score, for a new best (the jar's own effects are behind the panel)
    for (let i = 0; i < 22; i++) {
        const c = document.createElement('i'), a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 110;
        c.className = 'go-confetti';
        c.style.cssText = `--x:${(Math.cos(a) * r).toFixed(0)}px;--y:${(Math.sin(a) * r * 0.8 - 50).toFixed(0)}px;background:${['#ff5f8f', '#ffc83d', '#5ccf6b', '#4fb3ff', '#b57bff'][i % 5]};animation-delay:${(Math.random() * 0.12).toFixed(2)}s`;
        over.querySelector('.panel').append(c);
    }
}
function showOver(reason) {
    overAt = performance.now();
    over.classList.add('show');
    overWaits.forEach(([fn, ms]) => overLater(fn, ms));
    overWaits = [];
    emitGame('panel', reason, score);
}

// The end of a game: the jar is full ('full'), in Gem Rush the clock ran out ('time', from meta.js), or in a
// Gem Mine stage the goal was met ('win') or the drops ran out ('drops', from mine.js)
const FULL_TITLE = document.getElementById('go-title').textContent;
function gameOver(reason) {
    if (isGameOver) return;
    if (MINE && Mine.goalsMet()) reason = 'win';   // (the jar was full in the short moment after the last goal: a stage whose goals are met is won)
    isGameOver = true;
    stopFever(true);
    clearSave();   // the next visit starts a fresh game
    zapArmed = starArmed = false;
    lastDrop = null;
    fillOver(reason);
    // in the app: the player may watch an ad to keep going (clearing the top of the jar), MAX_REVIVES times a game
    const canRevive = reason === 'full' && revives < MAX_REVIVES && Ads.canRevive();
    document.getElementById('revive').style.display = canRevive ? 'block' : 'none';
    document.getElementById('revive-text').textContent = (revives === MAX_REVIVES - 1 ? 'Last chance: w' : 'W')
        + (SWIRL ? `atch a short ad to make room for ${SWIRL.free} more` : `atch a short ad to clear the ${FLOAT ? 'bottom' : 'top'} of the jar`);
    if (SWIRL) swirlSummary();
    if (reason === 'full' || reason === 'time') {
        Sound.play('gameOver');
        Haptics.play('gameOver');
    }
    if (MINE) Mine.end(reason);   // stars, goals and the stage's buttons (and its own sounds)
    emitGame('gameOver', reason, score);   // at once: the HUD hides, XP and quests are counted
    finale(reason, () => showOver(reason));
}

// --- INPUT ---
// Touch (or press) anywhere on the board or below it: the fruit pops a little bigger and follows your
// finger, with a guide line showing where it will fall. Letting go drops it. A hovering mouse just moves it.

function pointerToGameX(e) {
    const rect = board.getBoundingClientRect();
    return (e.clientX - rect.left) * (GAME_WIDTH / rect.width);
}

const playArea = document.getElementById('app');
let holding = null;   // pointer id of the finger holding the fruit

function setHeld(on) {
    held = on;   // (COME HERE: the Gem Pets answer)
    Hand.held(on);
    dropGuide.classList.toggle('held', on);
    aimLine.classList.toggle('show', on);
    if (TWINS) { dropGuide2.classList.toggle('held', on); aimLine2.classList.toggle('show', on); }
}

// sound can only start after the first tap
document.addEventListener('pointerdown', () => Sound.unlock(), { capture: true });

playArea.addEventListener('pointerdown', (e) => {
    if (holding !== null || isGameOver || Ads.isShowing() || e.target.closest('.topbar, .booster, .no-drop')) return;
    if (zapArmed) { zapAt(e); return; }     // Zap booster: this tap picks the gem to strike
    if (starArmed) { starAt(e); return; }   // Star booster: this tap picks the gem to lift
    if (MINE && !Mine.canDrop()) return;    // a stage's drops are used up
    holding = e.pointerId;
    try { playArea.setPointerCapture(e.pointerId); } catch (err) {}   // keep following outside the board
    dropX = clampX(pointerToGameX(e), currentTier);
    setHeld(true);
    Haptics.play('pickup');
    emitGame('pickup');
    updateUI();
});

playArea.addEventListener('pointermove', (e) => {
    if (holding !== null ? e.pointerId !== holding : e.pointerType !== 'mouse') return;
    dropX = clampX(pointerToGameX(e), currentTier);
    updateUI();
});

playArea.addEventListener('pointerup', (e) => {
    if (e.pointerId !== holding) return;
    holding = null;
    setHeld(false);
    if (isGameOver || Ads.isShowing()) return;
    if (covered()) { bombToHand(); return; }   // (another finger has opened a panel: the gem stays in the hand)
    dropX = clampX(pointerToGameX(e), currentTier);
    dropFruit();
});

playArea.addEventListener('pointercancel', (e) => {
    if (e.pointerId === holding) { holding = null; setHeld(false); bombToHand(); }
});

function dropFruit() {
    if (MINE && !Mine.canDrop()) return;
    if (bomb === 2) { dropBomb(); return; }   // (the lava bomb is not a gem: the gem in hand comes after it)
    emitGame('drop', currentTier, dropX);
    Sound.play('drop', currentTier);   // (higher and lighter for a small gem, lower for a heavy one)
    Haptics.play('drop', currentTier);
    if (UNDO_HERE) lastDrop = snapshot();   // the Undo booster can take this drop back
    if (++dropsWithoutMerge > COMBO_BREAK && !SWIRL) breakCombo();   // (a swirl: the combo ends with a drop that misses its like, THE SWIRL)

    if (TWINS) dropTwins();
    else {
        const gem = spawnHeld(dropX);
        Hand.letGo(gem);
        if (!gem.rainbow) callPets(dropX, currentTier, gem);
        if (BEAT && onTheBeat()) {   // let go on the beat: the jar is in tune, and its merge will count double
            gem.onBeat = true;
            setTune(true);
            FX.onBeat(dropX, spawnY(currentTier) + TIERS[currentTier] + 26, 'ON BEAT!');
            Sound.play('beatHit');
            Haptics.play('pickup');
        } else if (BEAT) {           // off the beat: out of tune
            if (inTune) { FX.onBeat(dropX, spawnY(currentTier) + TIERS[currentTier] + 26, 'OFF BEAT', true); Sound.play('offBeat'); }
            setTune(false);
        }
    }
    if (SET_HINT) setHint();
    if (LAVA) lavaDropped();
    if (HEAT) heatTick();

    currentTier = nextTier;
    if (MINE) { nextTier = afterTier; afterTier = randomDropTier(); }
    else nextTier = randomDropTier();
    if (RAINBOW) comeRainbow();
    if (TWINS) { currentMate = nextMate; nextMate = mateFor(nextTier); }
    dropX = clampX(dropX, currentTier);
    updateUI();
    Hand.hop();   // (the next one comes up from the tray)
    if (MINE) Mine.afterDrop();
    bombToHand();

    if (!MINE) Ads.onDrop();   // (never an ad in the middle of a stage)
}

// the first 3 games with a set that has a rule of its own say what's going on, at the first drop
// ([where it is counted, what it says])
const SET_HINT = FLOAT ? ['floatTold', 'Zero gravity: these gems float up!']
    : WATER ? ['waterTold', 'Under water: small gems float, big ones sink!']
    : ERUPT ? ['told.erupt', 'Merges heat the volcano: fill it for a lava bomb!']
    : LAVA ? ['told.lava', 'Make the stone the volcano asks for before the lava reaches the line!']
    : HEAT ? ['told.heat', 'Small stones melt near lava: keep them over the white line!']
    : CLASH ? ['told.clash', CLASH.any ? `A small stone and a big one burn each other: ${CLASH.apart + 1} levels apart or more!`
        : `Drop a stone on one ${CLASH.apart + 1}+ levels bigger: both burn to a cinder!`]
    : GLITCH ? ['told.glitch', 'Glitch: at every merge a gem jumps somewhere else!']
    : WAVE ? ['told.wave', 'Every merge goes off with a blast!']
    : RUBBER ? ['told.rubber', 'Rubber: everything bounces!']
    : BLOCKS ? ['told.blocks', 'Blocks: they fall straight and never roll!']
    : WIRES ? ['told.wires', 'Gems that touch are wires: a spark joins two of a kind!']
    : SWIRL ? ['told.seats', `The jar holds ${SWIRL.seats}. Merge to make room!`]
    : BEAT ? ['told.beat', 'Drop on the beat: like gems hop together. Off beat: apart!']
    : TWINS ? ['told.twins', TWINS.same ? 'Twins: every gem falls as a mirrored pair!' : 'Two different jewels fall at once, mirrored!']
    : CALL ? ['told.call', 'The same pets hop to your finger!'] : null;
let setHinted = false;
const hintKey = SET_HINT && `${GAME.id}.${SET_HINT[0]}`;
// is there still something to say in this game? (the card with the missions comes after it: missions.js)
function hintToCome() {
    if (!SET_HINT || setHinted) return false;
    try { return !(+localStorage.getItem(hintKey) >= 3); } catch (e) { return true; }
}
function setHint() {
    if (setHinted) return;
    setHinted = true;
    let told = 0;
    try { told = +localStorage.getItem(hintKey) || 0; localStorage.setItem(hintKey, told + 1); } catch (e) {}
    if (told < 3) showToast(SET_HINT[1]);
    else if (SWIRL && Book.found > 0 && Book.next()) showToast(`Your best: ${kindName(Book.found)}. Can you beat it?`);
}

// --- MERGING ---

// A dropped item lands when it touches the floor, an item that has already landed, or (in the Gem Mine)
// a crate or a part of the jar. Only landed items may merge, so spamming drops can't merge items in mid-air at the top.
function isLanded(body) {
    return body === ground || body.crate || body.jarPart || body.cinder || (body.tier !== undefined && !body.isDropping);
}
function landed(body, speed, pair) {
    body.isDropping = false;
    const impact = impactOf(speed), n = pair ? pair.collision.normal : { x: 0, y: 1 };
    Gems.hit(body, 0.3 + 0.7 * impact, n.x, n.y);   // it gives, and what it came down on feels it
    if (!SWIRL) Gems.ripple(body.position.x, body.position.y, TIERS[body.tier], impact, body);
    thud(body, speed);
    emitGame('land', body, Math.min(1, impact));
}
// two things in the jar knock together: each gem shivers, the more the heavier the other is
function shiver(a, b, speed, n) {
    if (speed < 1.1) return;
    for (const [x, y] of [[a, b], [b, a]]) if (x.tier !== undefined && !x.isDropping) Gems.hit(x, impactOf(speed) * (y.isStatic ? 1 : Math.min(1, 1.5 * y.mass / (x.mass + y.mass))) * 0.8, n.x, n.y);
}

function handleCollisions(event) {
    if (isGameOver) return;
    const pairs = event.pairs;
    let lifts = null;   // (a Rainbow gem and what it touches)

    for (let i = 0; i < pairs.length; i++) {
        const bodyA = pairs[i].bodyA;
        const bodyB = pairs[i].bodyB;

        if (bodyA.bomb || bodyB.bomb) {   // a lava bomb goes off on what it lands on (LAVA BOMB)
            if (isLanded(bodyA.bomb ? bodyB : bodyA)) explode(bodyA.bomb ? bodyA : bodyB);
            continue;
        }
        const speed = meetSpeed(pairs[i]);
        let fell = false;   // (one of the two has just come down on the other: FIRE AND STONE)
        if (bodyA.isDropping && isLanded(bodyB)) { landed(bodyA, speed, pairs[i]); fell = true; }
        if (bodyB.isDropping && isLanded(bodyA)) { landed(bodyB, speed, pairs[i]); fell = true; }
        if (bodyA.isDropping || bodyB.isDropping) continue;
        if (event.name === 'collisionStart') { knock(bodyA, bodyB, speed); shiver(bodyA, bodyB, speed, pairs[i].collision.normal); }

        if (bodyA.tier === undefined || bodyB.tier === undefined) continue;
        if (bodyA.isMerging || bodyB.isMerging) continue;
        if (bodyA.rainbow || bodyB.rainbow) { (lifts = lifts || []).push(bodyA.rainbow ? [bodyA, bodyB] : [bodyB, bodyA]); continue; }
        if (CLASH && (fell || CLASH.any) && Math.abs(bodyA.tier - bodyB.tier) > CLASH.apart) { clash(bodyA, bodyB); continue; }   // (FIRE AND STONE)
        if (bodyA.tier !== bodyB.tier || bodyA.tier >= TIERS.length - 1) continue;
        mergeGems(bodyA, bodyB);
    }
    if (lifts) joinRainbows(lifts);
}
// Two gems of one level become one of the next, with its points, its place in the combo and everything that
// follows from a merge. It appears between the two, or at `at` ({ x, y }: a spark's merge, WIRES).
function mergeGems(bodyA, bodyB, at) {
    bodyA.isMerging = true;
    bodyB.isMerging = true;

    const mergedTier = (bodyA.rainbow ? bodyB : bodyA).tier + 1;   // (a Rainbow gem is of the other's level)
    // (a swirl: the combo counts the player's own drops, an item onto its like or right beside it: THE SWIRL)
    const counts = !SWIRL || swirlDirect || !!(bodyA.meeting || bodyB.meeting);
    if (counts) combo++;
    if (FEVER && counts) feverGrows();   // (before the points: the merge that starts Fever is worth double as well)
    if (SWIRL && swirlDirect) dangerTimer = 0;   // (...and with too many in the jar, such a drop starts the countdown again; one that lands beside its like does when it lands)
    dropsWithoutMerge = 0;
    const shown = counts ? combo : 0;   // the combo this merge shows and sounds
    const beat = !!BEAT && (bodyA.onBeat || bodyB.onBeat);   // (one of them was dropped on the beat)
    const points = addScore(mergedTier, beat ? BEAT.times : 1), hot = fever > 0;
    // made from a gem a Gem Mine stage started with: counts for the stage, not for gem sets or quests
    const seeded = !!(bodyA.seeded || bodyB.seeded);
    dailyOnMerge(mergedTier);
    if (!seeded) countForNextSet(mergedTier);
    emitGame('merge', mergedTier, points, combo, seeded);
    if (ERUPT) addHeat(mergedTier + 1);
    if (SWIRL) swirlGrew(swirlMerges + 1, mergedTier);

    const midX = at ? at.x : (bodyA.position.x + bodyB.position.x) / 2;
    const midY = at ? at.y : (bodyA.position.y + bodyB.position.y) / 2;
    if (MINE) Mine.onMerge(midX, midY, mergedTier, bodyA, bodyB);   // goals, and the crates it touches
    if (beat) Sound.play('beatHit', 1);   // (its points say x2)
    Sound.play('pop', mergedTier, shown, !!bodyA.rainbow);
    if (shown >= 2) Sound.play('combo', shown - 2);
    Haptics.play(SKIN && mergedTier >= 7 ? 'great' : 'merge', mergedTier, shown);
    // the praise word, its voice and its buzz come together; the narrator says one line at a time,
    // so in a fast chain a word may wait for the one before it to finish (see Sound)
    const level = counts ? praiseFor(combo) : undefined;
    if (mergedTier === TIERS.length - 1) Sound.play('maxMerge', () => { FX.praise(4, true); Haptics.play('maxMerge'); });
    else if (level !== undefined) Sound.play('praise', level, () => { FX.praise(level); Haptics.play('praise', level); });

    Composite.remove(engine.world, [bodyA, bodyB]);
    const merged = spawnItem(midX, midY, mergedTier, true);
    merged.made = true;
    FX.owe(points);
    Gems.merge(bodyA, bodyB, merged, (x, y) => {   // (the two rush into each other first; then the sparks and the points)
        FX.merge(x, y, TIERS[mergedTier], shown, { tier: mergedTier, made: merged });
        showPop(x, y, points, TIERS[mergedTier], (beat ? BEAT.times : 1) * (hot ? FEVER.times : 1), hot);
        if (mergedTier >= 6) Sound.play('bigMerge', mergedTier);
        if (mergedTier >= 7) slowMo(mergedTier >= 9 ? 0.24 : 0.34, mergedTier >= 9 ? 480 : 280);   // (a great one: the jar holds its breath)
    });
    if (seeded) merged.seeded = true;
    if (call && bodyA.tier === call.tier && Math.abs(midX - call.x) < TIERS[mergedTier]) merged.sitFor = { x: call.x, tier: call.tier };   // (COME HERE: made where the pets are called to)
    if (WAVE) shatter(midX, midY, mergedTier, merged);
    if (GLITCH) for (let k = 0; k < GLITCH.gems; k++) glitches.push(glitchStep + GLITCH.wait + k * 5);
    if (CLASH && mergedTier + 1 >= CLASH.breaks) merged.fresh = CLASH.fresh;
    if (LAVA && mergedTier + 1 === askLevel()) lavaCalm(midX, midY);   // (THE VOLCANO: the stone it asked for)   // (FIRE AND STONE: a big gem breaks the cinders beside it as it grows and settles)
    return merged;
}
// --- THE RAINBOW GEM --- (GAME.rainbow; how often one comes: RAINBOW, above)
// It joins the first gem it touches once it has landed, whatever that gem's level, and the two become one of the next
// level, where that gem was. So the player chooses which gem to lift: the biggest, best of all. Touching several at
// once it takes the biggest that can still grow. The biggest level of all cannot, and two Rainbow gems do nothing to
// each other: beside those it stays what it is, until it touches another gem. In a pairs set the one at the finger may
// be a Rainbow gem, and its mate is a plain one; in a swirl it joins the first item it meets on its way in, or else the
// nearest one. Its `tier` is only its size.
function comeRainbow() {   // the next gem moves up into the hand, and another comes into the tray
    rainbow.now = rainbow.next;
    rainbow.next = !dropRow.length && rollRainbow();
    if (rainbow.next) { nextTier = RAINBOW.size; Sound.play('rainbow'); emitGame('rainbow', 'next'); }
    if (rainbow.now) { emitGame('rainbow', 'hand'); rainbowHint(); }
}
let rainbowTold = false;
function rainbowHint() {   // the first three games with one say what it does
    if (rainbowTold) return;
    rainbowTold = true;
    const key = `${GAME.id}.told.rainbow`;
    let told = 0;
    try { told = +localStorage.getItem(key) || 0; localStorage.setItem(key, told + 1); } catch (e) {}
    if (told < 3) showToast('Rainbow gem: it joins any gem. Lift a big one!');
}
function spawnHeld(x) {   // the gem in hand, let go at x
    return rainbow.now ? spawnRainbow(x, spawnY(currentTier)) : spawnItem(x, spawnY(currentTier), currentTier, false);
}
function spawnRainbow(x, y) {
    const tier = RAINBOW.size, r = TIERS[tier], scale = spriteScale(r);
    const body = Bodies.circle(x, y, r, {
        restitution: bounceOf(tier), friction: 0.5, frictionAir: SWIRL ? 0 : 0.01, density: 0.001 * (tier + 1) * weightOf(tier), slop: 0.01,
        collisionFilter: SWIRL ? { group: -1, category: 1, mask: 0 } : { group: 0, category: 1, mask: 0xFFFFFFFF },
        render: { sprite: { texture: 'rainbow0', xScale: scale, yScale: scale } }, tier
    });
    Object.assign(body, { rainbow: true, isDropping: true, isGrowing: false, currentRadius: r, targetRadius: r });
    Composite.add(engine.world, body);
    return body;
}
const canLift = g => !g.rainbow && !g.isMerging && g.tier < TIERS.length - 1;
function joinRainbows(met) {   // met: [a Rainbow gem, what it touches], as they touched in one step
    for (const gem of new Set(met.map(m => m[0]))) {
        const best = met.filter(m => m[0] === gem && canLift(m[1])).map(m => m[1]).sort((a, b) => b.tier - a.tier)[0];
        if (best && !gem.isMerging) joinRainbow(gem, best);
    }
}
function joinRainbow(gem, other) {
    const { x, y } = other.position, made = mergeGems(gem, other, { x, y });
    Sound.play('rainbowMerge', made.tier);
    Haptics.play('maxMerge');
    emitGame('rainbow', 'merge', made.tier, x, y);
    return made;
}
// Its picture: a round cut gem with all the colours, one of RAINBOW.frames that go round (turn: 0 to 1)
function rainbowArt(turn) {
    const S = SPRITE_SIZE, c = document.createElement('canvas'), g = c.getContext('2d'), TAU = Math.PI * 2;
    c.width = c.height = S;
    g.translate(S / 2, S / 2);
    const at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
    const facet = (points, fill) => {
        g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
        g.fillStyle = g.strokeStyle = fill; g.lineWidth = 1; g.fill(); g.stroke();   // (the stroke closes the hairline between two facets)
    };
    const hue = a => ((a / TAU + turn) * 360 + 720) % 360, N = 16, R = 119;
    g.beginPath(); g.arc(0, 0, R + 4, 0, TAU); g.fillStyle = '#3b1d63'; g.fill();
    g.save(); g.beginPath(); g.arc(0, 0, R - 3, 0, TAU); g.clip();
    for (let i = 0; i < N; i++) {   // the outer facets, light from the top left
        const a = i * TAU / N, b = a + TAU / N, m = (a + b) / 2, light = Math.cos(m + TAU * 3 / 8);
        facet([at(R + 4, a), at(R + 4, b), at(R * 0.7, m)], `hsl(${hue(m)} 96% ${54 + 9 * light}%)`);
        facet([at(R * 0.7, m), at(R + 4, b), at(R * 0.7, m + TAU / N)], `hsl(${hue(b)} 98% ${62 + 10 * light}%)`);
    }
    for (let i = 0; i < N / 2; i++) {   // the inner ones, up to the flat top
        const a = i * TAU / (N / 2) + TAU / N / 2, b = a + TAU / (N / 2), m = (a + b) / 2, light = Math.cos(m + TAU * 3 / 8);
        facet([at(R * 0.72, a), at(R * 0.72, b), at(R * 0.43, m)], `hsl(${hue(m)} 100% ${70 + 8 * light}%)`);
        facet([at(R * 0.72, b), at(R * 0.43, m), at(R * 0.43, m + TAU / (N / 2))], `hsl(${hue(b)} 100% ${78 + 7 * light}%)`);
    }
    const top = [...Array(N / 2)].map((_, i) => at(R * 0.44, i * TAU / (N / 2) + TAU / N / 2 + TAU / N));
    const table = g.createLinearGradient(-R * 0.4, -R * 0.4, R * 0.4, R * 0.4);
    [0, 0.35, 0.7, 1].forEach((k, i) => table.addColorStop(k, i ? `hsl(${(turn * 360 + i * 105) % 360} 100% ${90 - i * 3}%)` : '#fff'));
    facet(top, table);
    const shade = g.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.5, 0, 0, R);   // rounder: darker towards the edge at the bottom right
    shade.addColorStop(0, 'rgba(60, 10, 110, 0)'); shade.addColorStop(1, 'rgba(60, 10, 110, 0.38)');
    g.fillStyle = shade; g.fillRect(-S / 2, -S / 2, S, S);
    g.restore();
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255, 255, 255, 0.9)'; g.lineWidth = 9;   // the shine
    g.beginPath(); g.arc(0, 0, R * 0.86, TAU * 0.56, TAU * 0.68); g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.86, TAU * 0.71, TAU * 0.725); g.stroke();
    g.fillStyle = '#fff';
    for (const [x, y, r] of [[R * 0.42, -R * 0.44, 21], [-R * 0.5, R * 0.4, 12]]) {   // two sparkles
        g.beginPath();
        for (let i = 0; i < 8; i++) { const [px, py] = at(i % 2 ? r * 0.24 : r, i * TAU / 8); g.lineTo(x + px, y + py); }
        g.closePath(); g.fill();
    }
    return c;
}
if (RAINBOW) {
    for (let i = 0; i < RAINBOW.frames; i++) render.textures[`rainbow${i}`] = rainbowArt(i / RAINBOW.frames);
    RAINBOW.url = render.textures.rainbow0.toDataURL();
    setTimeout(() => { RAINBOW.strip = Gems.strip('rainbow', RAINBOW.frames); if (rainbow.now || rainbow.next) updateUI(); }, 1200);   // (all of them in a row, for the tray and the hand: not while the game is still opening)
    let step = 0;   // its colours go round once in a little over a second
    Events.on(engine, 'beforeUpdate', () => {
        if (++step % 7) return;
        for (const b of Composite.allBodies(engine.world)) if (b.rainbow) b.render.sprite.texture = `rainbow${step / 7 % RAINBOW.frames}`;
    });
    onGame('restart', () => { rainbow.now = rainbow.next = rainbowTold = false; });
}

// --- THE SWIRL --- (a set with swirl in GAME.skins, the Spiral Atoms)
// The jar is round and open at the top, with no gravity and no pile in it: it is an orrery. The biggest item
// holds the middle of the jar. Every other item circles a bigger one, which itself circles a bigger one, and so
// on: orbits within orbits, like moons round planets round a sun. Each item keeps exactly to its place on its
// orbit and nothing pushes anything, so its path through the jar is a loop upon a loop: a rosette, a rounded
// triangle, an oval... (the law says which), and the faint trail it leaves draws that figure.
//
// THE SEATS. The jar holds SWIRL.seats items, and that is the whole of how a game is lost. Every item in the
// jar takes one seat, whatever its size; a merge gives one back. It is on show three ways: the wall of the jar
// lights one segment for each item, from the bottom up both sides to the mouth (FX.seats); a counter beside the
// mouth says it in numbers (9/12); and the orbits swell with every seat taken, to reach the wall when all are.
// With more items than seats the jar is over full: a countdown runs in the middle of it (3, 2, 1), and the jar
// is full when it ends. A merge that brings the number back down in time stops it, and every drop of the
// player's own that meets its like meanwhile (on it, or right beside it) starts it again, so a full jar can be
// played out of. Two items that are coming together take one seat between them. The seats are counted at the end
// of each step, after all that the step did, and the countdown goes by that count alone. Keep Going takes the
// smallest items out until SWIRL.free seats are free.
//
// Nothing is drawn into anything. Items merge when two alike touch, and that is all:
//  - An item that is let go falls straight in through the mouth of the jar until it touches an item, or has
//    passed them all. On its like, the two merge. Otherwise it stays in the jar and circles the nearest bigger
//    item that has room for it, on that item's next free orbit; if its like is right by it on that orbit
//    (SWIRL.near), the two come together and merge.
//  - Alike items of the kinds that are dropped keep step on their orbit and never meet by themselves: they are
//    the player's to bring together.
//  - Alike items of a kind that is not dropped share an orbit and close up on it until they meet (so the higher
//    levels, which cannot be dropped, can be made); two of the biggest kind meet in the middle.
// Round one item the bigger kinds circle close in and the smaller ones further out, as many on an orbit as fit
// round it, each with room for all that circles it. When there is no more room round an item, the next one
// circles the item that one circles, and so on down to the one in the middle: a full jar is rings round the
// middle. No item is ever left out: if the seats hold more than there is room for, the orbits are drawn closer.
//
// The combo counts the player's own drops here: a drop that meets its like (as it falls in, or right beside it
// on its orbit) adds one, a drop that misses a like that was there ends it, and the merges that follow by
// themselves leave it as it is. A level made for the first time ever is shown with its name and a line about
// it, and the strip along the top of the board shows every level: made in this game, made before, or not yet
// known.
//
// Every merge changes the law of the orbits (LAWS: which way each orbit goes, how many times a moon goes round
// while its planet goes round once, the shape of the orbits), and after the last they come again the other way
// round. The first SWIRL.chaos merges of a game the orbits are wild: the items stray from their places and go
// round slowly, a little less wild with each merge. A game also starts small: only level 1 is dropped until an
// item of level SWIRL.ones has been made, then levels 1 and 2 until one of level SWIRL.twos, and from then on
// the usual kinds. The laws follow the merges and nothing else: no chance in them (the wild straying is a fixed
// figure too), and nothing follows how the player is doing.
let swirlStep = 0, figure = -1, figureWas = -1, figureSince = 0;   // the law the orbits follow (the merges it stands for), the one before, since when
let swirlMix = 1;          // how far the orbits have gone from the law before to this one (0 to 1)
let swirlSeen = '';        // the items in the jar (and the kinds that are dropped) the orbits were last worked out for
let swirlOrder = [];       // the items in the jar, each after the one it circles
let swirlRings = [];       // the orbits: the items on each
let swirlLoose = 1;        // how much of a law's shape the orbits take (1: all of it, 0: plain circles, there is no room for more)
let swirlStray = 0;        // how far a wild item strays from its place, px (the orbits are laid out with room for it)
let swirlSqueeze = 1;      // under 1: there are more items than there is room for, and every orbit is drawn in this much
let swirlCount = 0;        // how many items are in the jar: the seats taken
let swirlWas = -1;         // ...and how many there were a step ago (-1: not counted yet, or the jar was put back as it was: no sound for that)
let swirlDirect = false;   // the merge being made is of an item onto its like as it fell in
let swirlNote = '';        // something to tell the player when the game goes on (a saved game that was changed)
let swirlPutBack = false;  // the items in the jar have just been put back (a saved game, a drop taken back): none of them is new to its orbit
// The laws, in the order the merges bring them:
//   way(j): which way orbit j round the middle goes (j: 0 the innermost; 1 or -1),
//   quick(j): ...and how fast (x the usual; left out: 1),
//   times(d, j): an item d orbits out from the middle (2: a moon, 3: a moon's moon), on orbit j of the item it
//     circles, goes round this many times while that item goes round once (under 0: the other way). It says the
//     figure a moon draws: 2 a loop, 3 two loops, -1 an oval, -2 a rounded triangle, -3 a rounded square...
//   shape(a, t): how far out an orbit round the middle is at angle a at time t (x its nearest: 1 to 1.3; left
//     out: a circle). The orbits take the shape only as far as there is room for it in the jar (swirlLoose); a
//     moon's own orbit is always a circle, and its path follows its planet's.
const LAWS = [
    { way: j => 1,              times: (d, j) => 2 },                                                                    // all one way: each moon draws a loop
    { way: j => j % 2 ? -1 : 1, times: (d, j) => -2 },                                                                   // orbit against orbit: rounded triangles
    { way: j => 1,              times: (d, j) => -1, shape: (a, t) => 1.15 - 0.15 * Math.cos(a - t * 0.004) },           // orbits off their middle that slowly turn: ovals
    { way: j => 1,              times: (d, j) => 3 },                                                                    // quick moons: two loops
    { way: j => j % 2 ? -1 : 1, times: (d, j) => -2, shape: (a, t) => 1.13 + 0.13 * Math.cos(3 * (a - t * 0.003)) },     // a trefoil
    { way: j => 1,              times: (d, j) => 2,  shape: (a, t) => 1.12 + 0.12 * Math.sin(t * 0.02) },                // orbits that breathe
    { way: j => j % 2 ? 1 : -1, times: (d, j) => -3 },                                                                   // the other way round: rounded squares
    { way: j => 1,              times: (d, j) => 3,  shape: (a, t) => 1.11 + 0.11 * Math.cos(4 * (a + t * 0.003)) },     // four corners
    { way: j => j % 2 ? -1 : 1, times: (d, j) => -1, shape: (a, t) => 1.15 - 0.15 * Math.cos(2 * (a + t * 0.005)) },     // long ovals
    { way: j => 1,              times: (d, j) => 4,  shape: (a, t) => 1.1 + 0.1 * Math.cos(5 * (a - t * 0.002)) },       // five petals: three loops
    { way: j => j % 2 ? -1 : 1, quick: j => [1, 0.6, 1.5][j % 3], times: (d, j) => [2, -3, 3, -2][(d + j) % 4] },        // fast and slow: every orbit its own figure
    { way: j => 1,              times: (d, j) => -4, shape: (a, t) => 1.08 + 0.08 * Math.sin(2 * a + t * 0.03) }         // a ripple round the orbits: rounded pentagons
];
// bulge: how far a law's shape takes an orbit out at the most, above its nearest (0: its orbits are circles)
LAWS.forEach(L => {
    L.bulge = 0;
    if (L.shape) { for (let a = 0; a < 64; a++) for (let t = 0; t < 64; t++) L.bulge = Math.max(L.bulge, L.shape(a * Math.PI / 32, t * 53) - 1); L.bulge += 0.01; }
});
// what the orbits of a game that has had m merges are like: [how much order there is in them (under 1: still
// wild), the law, and which way round it is taken (1, or -1 the second time through the laws)]
function patternOf(m) {
    if (m < SWIRL.chaos) return [SWIRL.order + (1 - SWIRL.order) * m / SWIRL.chaos, 0, 1];
    const n = m - SWIRL.chaos;
    return [1, n % LAWS.length, Math.floor(n / LAWS.length) % 2 ? -1 : 1];
}
const norm = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);   // an angle, from 0 to a full turn
// where a wild item strays to from its place (x how far): a slow, tangled figure of its own
const strayOf = (b, t) => { const p = b.id * 2.399; return [(Math.sin(t * 0.021 + p) + Math.sin(t * 0.0134 + p * 1.7)) / 2, (Math.cos(t * 0.0173 + p * 0.6) + Math.sin(t * 0.0117 + p * 2.3)) / 2]; };
// How far from its middle item b reaches with all that circles it. Those are laid out on orbits round it, in the
// order of kids.get(b) (the bigger kinds first, so they are close in): as many on an orbit as fit round it,
// `gap` px between one (with all that circles it) and the next. Into `plan`, when given: for each of them
// [which orbit, how far from b's middle it is, how far it reaches itself, the angle it takes up on the orbit].
function swirlSys(b, kids, gap, plan) {
    const list = kids.get(b) || [];
    let reach = TIERS[b.tier];
    if (!list.length) return reach;
    const S = list.map(c => swirlSys(c, kids, gap, plan));
    for (let i = 0, ring = 0; i < list.length; ring++) {
        let T = S[i], n = 1;
        for (; i + n < list.length; n++) {
            const T2 = Math.max(T, S[i + n]), far = reach + gap + T2;
            let wide = 0;
            for (let k = i; k <= i + n; k++) wide += 2 * Math.asin(Math.min(1, (S[k] + gap / 2) / far));
            if (wide > 2 * Math.PI) break;
            T = T2;
        }
        const far = reach + gap + T;
        if (plan) for (let k = i; k < i + n; k++) plan.set(list[k], [ring, far, S[k], 2 * Math.asin(Math.min(1, (S[k] + gap / 2) / far))]);
        reach = far + T; i += n;
    }
    return reach;
}
// ...and how far from the middle of the jar all of it reaches: one biggest item holds the middle; several (of a
// kind that is dropped) circle it on one orbit, side by side
function swirlReach(suns, kids, gap, plan) {
    if (suns.length === 1) { const s = swirlSys(suns[0], kids, gap, plan); if (plan) plan.set(suns[0], [0, 0, s, 0]); return s; }
    const S = suns.map(b => swirlSys(b, kids, gap, plan)), T = Math.max(...S);
    const wide = far => S.reduce((sum, s) => sum + 2 * Math.asin(Math.min(1, (s + gap / 2) / far)), 0);
    let far = T + gap / 2;
    while (wide(far) > 2 * Math.PI + 1e-9) far += 2;
    if (plan) suns.forEach((b, k) => plan.set(b, [0, far, S[k], 2 * Math.asin(Math.min(1, (S[k] + gap / 2) / far))]));
    return far + T;
}
// Who circles whom, among the items in the jar (not the ones still falling in), and on which orbit. Each gets
// b.orbit: { round: the item it circles (null: the middle of the jar), deep: how many orbits out from the middle
// it is, ring: which orbit of that item (0: the innermost), near: how far from that item's middle the orbit is at
// its nearest, at: the angle it is at on it, sys / wide: how far it reaches with all that circles it, and the
// angle that takes up on the orbit, out: how far from the middle of the jar its orbits can take its middle, lone:
// it is the one biggest item, which holds the middle, come: the item it is coming to (two of the biggest kind),
// meet: its like on the orbit that it is coming together with, ex / ey: how far it still is from its place,
// wa / wb: how fast it goes round by the law and by the one before, nx / ny: where it will be after this step }.
// The bigger items are placed first. Each goes to the first of these that has room for it: (a kind that is not
// dropped) the item its like circles; the item it circles already; the other bigger items, the nearest first (a
// big one counts as nearer by its size). Room: with it there, everything still fits inside the wall of the jar.
// Then the room between the orbits is set by the seats: the fuller the jar, the further out the orbits reach.
function swirlPlan(items) {
    const given = swirlDrops(), [order, law] = patternOf(figure), bulge = Math.max(LAWS[law].bulge, LAWS[patternOf(figureWas)[1]].bulge);
    const putBack = swirlPutBack;
    swirlPutBack = false;
    const sorted = items.slice().sort((p, q) => q.tier - p.tier || p.id - q.id), top = sorted[0].tier;
    let suns = sorted.filter(b => b.tier === top), comers = [];
    if (top >= given && suns.length > 1) {   // two of the biggest kind, which is not dropped: one holds the middle, the other comes to it
        const mid = suns.find(b => b.orbit && b.orbit.lone) || suns[0];
        comers = suns.filter(b => b !== mid); suns = [mid];
    }
    const off = (p, q) => Math.hypot(p.position.x - q.position.x, p.position.y - q.position.y) - TIERS[q.tier];   // how far p is from q's edge
    let kids, home, gap, stray, limit, fits;
    for (stray of order < 1 ? [SWIRL.wander * (1 - order), 0] : [0]) {   // (wild orbits are laid out with room to stray; if that does not fit, without)
        const first = new Map();
        limit = SWIRL.ring - SWIRL.edge - 2 * stray; gap = SWIRL.gap + 2 * stray;
        kids = new Map(suns.map(b => [b, []])); home = new Map(); fits = true;
        for (const b of sorted) {
            if (b.tier === top) continue;
            const was = b.orbit ? b.orbit.round : null, lead = b.tier >= given ? first.get(b.tier) : null;
            const want = [];
            if (lead) want.push(home.get(lead));
            if (was && was.tier > b.tier && kids.has(was) && !want.includes(was)) want.push(was);
            const rest = [...kids.keys()].filter(c => c.tier > b.tier && !want.includes(c)).sort((p, q) => off(b, p) - off(b, q));
            let to = null;
            for (const c of want.concat(rest)) {
                kids.get(c).push(b);
                if (swirlReach(suns, kids, gap) <= limit) { to = c; break; }
                kids.get(c).pop();
            }
            if (!to) {   // no room for it anywhere: round the middle all the same (the orbits are drawn closer, below)
                fits = false;
                to = suns.reduce((p, q) => off(b, q) < off(b, p) ? q : p);
                kids.get(to).push(b);
            }
            home.set(b, to); kids.set(b, []);
            if (b.tier >= given && !first.has(b.tier)) first.set(b.tier, b);
        }
        if (fits) break;
    }
    // the room between the orbits: the widest that keeps all of it within `most` px of the middle
    const widest = (lo, hi, most) => { for (let k = 0; k < 12; k++) { const g = (lo + hi) / 2; if (swirlReach(suns, kids, g) <= most) lo = g; else hi = g; } return lo; };
    if (!fits) gap = swirlReach(suns, kids, 0) > limit ? 0 : widest(0, gap, limit);   // more than there is room for: less room between them, down to none
    else {   // room to spare: the orbits swell with the seats taken, and reach the wall (shape and all) when every seat is
        const aim = limit * (SWIRL.swell + (1 - SWIRL.swell) * Math.min(1, items.length / SWIRL.seats)) / (1 + bulge);
        if (swirlReach(suns, kids, gap) < aim) gap = widest(gap, SWIRL.far, aim);
    }
    const plan = new Map(), reach = swirlReach(suns, kids, gap, plan), rings = new Map(), fresh = new Set();
    swirlStray = stray;
    swirlLoose = bulge ? Math.max(0, Math.min(1, (limit / reach - 1) / bulge)) : 0;
    swirlSqueeze = 1;
    swirlOrder = [];
    const blank = b => ({ round: null, deep: 0, ring: 0, near: 0, at: 0, sys: TIERS[b.tier], wide: 0, lone: false, come: null, meet: null, out: 0,
        ex: 0, ey: 0, wa: 0, wb: 0, nx: b.position.x, ny: b.position.y });
    const put = (b, round, deep) => {
        const o = b.orbit, [ring, near, sys, wide] = plan.get(b), lone = !round && suns.length === 1;
        const same = !!o && !o.come && !o.lone && !lone && o.round === round;   // it circles what it circled: it keeps its angle
        const cx = round ? round.position.x : SWIRL.x, cy = round ? round.position.y : SWIRL.y;
        b.orbit = Object.assign(blank(b), { round, deep, ring, near, sys, wide, lone, out: (round ? round.orbit.out : 0) + near,   // (out: how far from the middle its orbits can take it)
            at: same ? o.at : Math.atan2(b.position.y - cy, b.position.x - cx), meet: same ? o.meet : null });
        if (!same) fresh.add(b);
        if (!lone) { const key = (round ? round.id : 0) + '/' + ring; if (!rings.has(key)) rings.set(key, []); rings.get(key).push(b); }
        swirlOrder.push(b);
        if (b.orbit.out > 0) swirlSqueeze = Math.min(swirlSqueeze, (limit - TIERS[b.tier]) / b.orbit.out);
        for (const c of kids.get(b)) put(c, b, deep + 1);
    };
    suns.forEach(b => put(b, null, suns.length === 1 ? 0 : 1));
    if (swirlSqueeze < 1) swirlOrder.forEach(b => { b.orbit.near *= swirlSqueeze; });   // (still more than fits: every orbit drawn in, so that nothing is outside the wall)
    if (suns.length > 1) {   // (the one that held the middle until now has no side of its own yet: opposite the others)
        const mid = suns.find(b => Math.hypot(b.position.x - SWIRL.x, b.position.y - SWIRL.y) < 2), other = suns.find(b => b !== mid);
        if (mid) mid.orbit.at = other.orbit.at + Math.PI;
    }
    comers.forEach(b => { b.orbit = Object.assign(blank(b), { come: suns[0] }); swirlOrder.push(b); });
    swirlRings = [...rings.values()];
    for (const ring of swirlRings) {
        // a new one right by its like on the orbit: the two come together
        for (const b of ring) {
            if (!fresh.has(b) || putBack && b.fell !== swirlStep || b.tier >= given || b.tier >= TIERS.length - 1) continue;   // (put back: only a drop that has just come to rest is new)
            let like = null, far = Infinity;
            for (const c of ring) {
                if (c === b || c.tier !== b.tier) continue;
                const d = Math.abs(Math.atan2(Math.sin(c.orbit.at - b.orbit.at), Math.cos(c.orbit.at - b.orbit.at))) * b.orbit.near;   // (along the orbit)
                if (d < far) { far = d; like = c; }
            }
            if (!like || far >= 2 * TIERS[b.tier] + SWIRL.near) continue;
            b.orbit.meet = like; if (!like.orbit.meet) like.orbit.meet = b;
            // (what is between the two on the orbit changes places with the new one, so that they can close up)
            const turn = a => Math.atan2(Math.sin(a - b.orbit.at), Math.cos(a - b.orbit.at)), to = turn(like.orbit.at);
            const between = ring.filter(c => c !== b && c !== like && turn(c.orbit.at) * to > 0 && Math.abs(turn(c.orbit.at)) < Math.abs(to))
                .sort((p, q) => Math.abs(turn(p.orbit.at)) - Math.abs(turn(q.orbit.at)));
            if (between.length) { const slots = [b, ...between].map(c => c.orbit.at); [...between, b].forEach((c, k) => { c.orbit.at = slots[k]; }); }
        }
        // alike items of a kind that is not dropped: side by side on the orbit, so that they can close up (they change places with what is between them)
        const twins = new Set(ring.filter(b => b.tier >= given && ring.some(c => c !== b && c.tier === b.tier)).map(b => b.tier));
        if (twins.size && ring.length > 2) {
            const by = ring.slice().sort((p, q) => norm(p.orbit.at) - norm(q.orbit.at)), n = by.length;
            const apart = [...twins].some(t => by.filter((b, i) => b.tier === t && by[(i + 1) % n].tier !== t).length > 1);
            if (apart) {
                const slots = by.map(b => b.orbit.at), next = [];
                for (const b of by) {
                    if (next.includes(b)) continue;
                    next.push(b);
                    if (twins.has(b.tier)) by.forEach(c => { if (c.tier === b.tier && !next.includes(c)) next.push(c); });
                }
                next.forEach((b, k) => { b.orbit.at = slots[k]; });
            }
        }
    }
    // everything stays where it is at this moment, and goes to its (new) place from there
    for (const b of swirlOrder) {
        const o = b.orbit, c = o.come || o.round;
        const [px, py] = swirlPlace(b, c ? c.position.x : SWIRL.x, c ? c.position.y : SWIRL.y);
        o.ex = b.position.x - px; o.ey = b.position.y - py;
    }
}
// how far out item b's orbit is where it is now (x its nearest): the law's shape, as far as there is room for it
function swirlOut(b) {
    if (b.orbit.deep !== 1) return 1;   // (the orbits round the middle take the shape; a moon's stays a circle, so that it keeps clear of all that is round it)
    const shape = m => { const [, law, turned] = patternOf(m), s = LAWS[law].shape; return s ? s(b.orbit.at * turned, swirlStep) : 1; };
    const now = shape(figure), was = swirlMix < 1 ? shape(figureWas) : now;
    return 1 + swirlLoose * (was + (now - was) * swirlMix - 1);
}
// the place of item b (px), given where the item it circles (or is coming to) is
function swirlPlace(b, cx, cy) {
    const o = b.orbit;
    if (o.come) return [cx, cy];
    let x = SWIRL.x, y = SWIRL.y;
    if (!o.lone) { const far = o.near * swirlOut(b); x = cx + far * Math.cos(o.at); y = cy + far * Math.sin(o.at); }
    if (swirlStray) { const [sx, sy] = strayOf(b, swirlStep); x += swirlStray * sx; y += swirlStray * sy; }
    // (whatever the orbits ask, no place is outside the wall: a moon of a wild planet could stray there)
    const dx = x - SWIRL.x, dy = y - SWIRL.y, far = Math.hypot(dx, dy), most = SWIRL.ring - SWIRL.edge - TIERS[b.tier];
    return far > most && far > 0 ? [SWIRL.x + dx * Math.max(0, most) / far, SWIRL.y + dy * Math.max(0, most) / far] : [x, y];
}
// how fast (a step) an item goes round its orbit by law L: an orbit round the middle by its size (a small one is
// quicker), a moon as many times its planet's turn as the law says; never faster than SWIRL.most and SWIRL.spin
function swirlTurn(L, turned, o, planet) {
    const w = o.deep === 1 ? turned * L.way(o.ring) * (L.quick ? L.quick(o.ring) : 1) * SWIRL.turn / (o.near + SWIRL.soft) : L.times(o.deep, o.ring) * planet;
    const most = Math.min(SWIRL.spin, SWIRL.most / Math.max(1, o.near));
    return Math.max(-most, Math.min(most, w));
}
// a merge (or a saved game coming back): the game has had m merges and its biggest item so far is of level top + 1
function swirlGrew(m, top) {
    const before = swirlDrops();
    swirlMerges = m;
    swirlTop = Math.max(swirlTop, top);
    if (swirlDrops() !== before && !isGameOver) showToast(swirlDrops() === 2 ? 'Bigger ones now: 1s and 2s!' : 'Now any small one can come!');
}

// What is kept of the orbits with a saved game, and with a drop that can be taken back. For each item of `list`:
// [which item it circles (its place in the list; -1: none, it goes round the middle), the angle it is at, which
// item it is coming together with (-1: none), for how many steps it has been (-1: it is not: it has a seat of
// its own), whether it is the one that holds the middle (1 or 0)]; null for an item that has no orbit yet
function swirlKeep(list) {
    return list.map(b => {
        const o = b.orbit;
        return !o || o.come ? null : [list.indexOf(o.round), +o.at.toFixed(3), list.indexOf(o.meet), b.meeting ? swirlStep - b.fell : -1, o.lone ? 1 : 0];
    });
}
// ...and that put back onto the items made from the list again (`kept`; nothing, for a game saved before this was
// kept), so that the orbits come out as they were: each item circles what it circled, at its angle, two that
// were coming together still are, and no two start to because of it
function swirlBack(list, kept) {
    const at = k => Number.isInteger(k) && list[k] || null;
    if (Array.isArray(kept)) list.forEach((b, k) => {
        if (!b || !Array.isArray(kept[k])) return;
        const [round, angle, meet, since, lone] = kept[k], like = at(meet);
        b.orbit = { round: at(round), at: Number.isFinite(+angle) ? +angle : 0, meet: like && like !== b && like.tier === b.tier ? like : null, come: null, lone: !!lone };
        if (b.orbit.meet && Number.isFinite(since) && since >= 0) { b.meeting = true; b.fell = swirlStep - since; }
    });
    swirlPutBack = true;
    swirlWas = -1;   // (the seats are taken as they were: no sound for that)
}
// A game saved before the orbits were kept (the first versions of the jar had no seats) may hold more items than
// the seats: its smallest go, the newest first among alike, until two seats are free, and the player is told so
// when the game goes on.
function swirlTrim() {
    const all = Composite.allBodies(engine.world).filter(b => b.tier !== undefined);
    if (all.length <= SWIRL.seats) return;
    const out = all.sort((p, q) => p.tier - q.tier || q.id - p.id).slice(0, all.length - (SWIRL.seats - 2));
    out.forEach(b => Composite.remove(engine.world, b));
    swirlNote = `The jar holds ${SWIRL.seats} now: the ${out.length} smallest are out`;
}

// What the player sees of it (index.html): the counter of the seats beside the mouth, and the countdown in the middle
// of the jar. (The ladder of its levels and the first time each one is made: book.js, as in every set.)
const KIND = MODES[SKIN ? SKIN.id : MODE];   // (its names and a line about each, when the set has them: MODES)
const swirlHud = SWIRL ? (() => {
    const make = (id, html = '') => { const el = document.createElement('div'); el.id = id; el.innerHTML = html; return board.appendChild(el); };
    const hud = { chip: make('seat-chip'), clock: make('seat-clock'), shown: '', clockWas: 0 };
    // --u: one px of the game's 450 as it is on this screen, so that what is written on the board is as big as the board
    const fit = () => board.style.setProperty('--u', `${board.clientWidth / GAME_WIDTH}px`);
    fit(); window.addEventListener('resize', fit);
    return hud;
})() : null;
const kindName = tier => (KIND.names && KIND.names[tier]) || `Level ${tier + 1}`;
// the countdown while there are more items than seats (3, 2, 1; 0: there are not)
const swirlClock = () => swirlCount > SWIRL.seats && !isGameOver ? Math.max(1, Math.min(3, Math.ceil((SWIRL.grace + 1 - dangerTimer) / (SWIRL.grace / 3)))) : 0;
function swirlShow() {
    const free = SWIRL.seats - swirlCount, clock = swirlClock();
    const now = [swirlCount, clock].join();
    if (now === swirlHud.shown) return;
    swirlHud.shown = now;
    swirlHud.chip.textContent = `${swirlCount}/${SWIRL.seats}`;
    swirlHud.chip.className = free < 0 ? 'over' : free === 0 ? 'last' : free <= 2 ? 'warn' : '';
    board.classList.toggle('full', free < 0);   // (the wall of the jar glows red: index.html)
    if (clock !== swirlHud.clockWas) {
        swirlHud.clockWas = clock;
        swirlHud.clock.classList.remove('show');
        if (clock) {
            swirlHud.clock.textContent = clock;
            void swirlHud.clock.offsetWidth;   // (the number pops again)
            swirlHud.clock.classList.add('show');
            Sound.play('count', clock);
            Haptics.play('land', 6, 1);
        }
    }
}
// the game is over: what it came to, and what comes next (a line on the game over card)
function swirlSummary() {
    let el = document.getElementById('go-atoms');
    if (!el) { el = document.createElement('div'); el.id = 'go-atoms'; document.getElementById('go-best').after(el); }
    const made = swirlMerges > 0 ? swirlTop : -1, best = Book.found, all = !Book.next(), news = Book.news.length > 0;   // (the biggest this game made; -1: it made nothing)
    // (what it says under the name: something new was found; or the best was matched, one merge short of something new; or how far the best is)
    const line = made < 0 ? 'Drop one onto its like: the two merge'
        : news ? `New! ${best + 1} of ${TIERS.length} found` + (all ? ': all of them!' : '')
        : all ? `All ${TIERS.length} found. Beat your best score!`
        : made >= best ? 'Your best again. One more merge for a new one!'
        : `${best + 1} of ${TIERS.length} found · your best: <b>${kindName(best)}</b>`;
    el.innerHTML = `<img src="${SPRITES[Math.max(0, made)]}" alt=""><span>${made < 0 ? 'No merge this time' : `You made <b>${kindName(made)}</b>`}<i>${line}</i></span>`;
    el.classList.toggle('new', made >= 0 && news);
}
// is item b still coming together with its like? (the like is in the jar, on the same orbit, and it has not taken too long)
function swirlMeets(b, inJar) {
    const o = b.orbit, m = o && o.meet;
    return !!m && !m.isMerging && inJar.includes(m) && !!m.orbit && m.orbit.round === o.round && m.orbit.ring === o.ring && swirlStep - b.fell <= SWIRL.meet;
}
// a drop that did not meet its like, though one was in the jar: the combo is over
function swirlMissed() {
    if (combo >= 2) FX.onBeat(dropX, spawnY(0) + 60, 'MISS', true);
    breakCombo();
}

if (SWIRL) Events.on(engine, 'beforeUpdate', () => {
    swirlStep++;
    if (swirlNote) { showToast(swirlNote); swirlNote = ''; }
    const inWorld = () => Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);
    // an item that was let go falls straight in until it touches an item in the jar (its like: they merge), or
    // has passed them all, or comes to the far wall
    if (!isGameOver) {
        const there = inWorld().filter(b => !b.isDropping);
        for (const b of inWorld()) {
            if (!b.isDropping) continue;
            let like = null, hit = null, more = false;
            for (const c of there) {
                if (c.isMerging) continue;
                if (Math.hypot(c.position.x - b.position.x, c.position.y - b.position.y) < b.currentRadius + c.currentRadius) {
                    if (b.rainbow || c.rainbow ? canLift(b.rainbow ? c : b) : c.tier === b.tier && b.tier < TIERS.length - 1) like = like || c; else hit = hit || c;
                }
                if (c.position.y + c.currentRadius > b.position.y - b.currentRadius) more = true;   // (it has not passed this one yet)
            }
            const far = Math.hypot(b.position.x - SWIRL.x, b.position.y - SWIRL.y) + b.currentRadius, inside = far < SWIRL.ring - 2;
            if (b.rainbow && !like && ((inside && !more) || (!inside && b.position.y > SWIRL.y))) {   // (it met nothing it can lift: the nearest item takes it)
                like = there.filter(canLift).sort((p, q) => Math.hypot(p.position.x - b.position.x, p.position.y - b.position.y) - Math.hypot(q.position.x - b.position.x, q.position.y - b.position.y))[0] || null;
            }
            if (like) {
                landed(b, SWIRL.drop); swirlDirect = true;
                try { if (b.rainbow || like.rainbow) joinRainbow(b.rainbow ? b : like, b.rainbow ? like : b); else mergeGems(b, like); } finally { swirlDirect = false; }
            }
            else if ((hit && !b.rainbow) || (inside && !more) || (!inside && b.position.y > SWIRL.y)) {   // (a Rainbow gem goes past an item it cannot lift)
                landed(b, hit ? SWIRL.drop : 3);
                b.fell = swirlStep; b.hadLike = there.some(c => c.tier === b.tier && !c.isMerging);   // (was its like in the jar at all?)
                there.push(b);
            }
            else Body.setVelocity(b, { x: 0, y: SWIRL.drop });
        }
    }
    const inJar = inWorld().filter(b => !b.isDropping);
    // the law: from the old one to the new one after a merge, with no jolt at either end (6u^5 - 15u^4 + 10u^3)
    if (swirlMerges !== figure) { figureWas = figure < 0 ? swirlMerges : figure; figure = swirlMerges; figureSince = swirlStep; }
    const u = Math.min(1, (swirlStep - figureSince) / SWIRL.blend);
    swirlMix = figureWas === figure ? 1 : u * u * u * (u * (6 * u - 15) + 10);
    const [order, law, turned] = patternOf(figure), [, lawWas, turnedWas] = patternOf(figureWas), given = swirlDrops();
    // who circles whom: worked out again whenever the items in the jar change
    const seen = inJar.map(b => b.id).sort((p, q) => p - q).join() + '/' + given;
    if (seen !== swirlSeen) {
        swirlSeen = seen;
        if (inJar.length) swirlPlan(inJar);
        else { swirlOrder = []; swirlRings = []; swirlPutBack = false; }
    }
    // a drop that has just come to rest: right by its like (they are coming together: it counts for the combo
    // when they meet), or not, though its like was in the jar (the combo is over); with no like there, nothing
    // (...and with too many in the jar, a drop that meets its like starts the countdown again: here, or as it merged above)
    for (const b of inJar) {
        if (b.fell === swirlStep) { if (b.orbit && b.orbit.meet) { b.meeting = true; dangerTimer = 0; } else if (b.hadLike) swirlMissed(); }
        if (b.meeting && !swirlMeets(b, inJar)) b.meeting = false;   // (they are not coming together any more: it has a seat of its own)
    }
    // along each orbit: the items spread out evenly, and those that are to meet close up
    for (const ring of swirlRings) {
        const n = ring.length;
        if (n < 2) continue;
        ring.sort((p, q) => norm(p.orbit.at) - norm(q.orbit.at));
        const free = ring.map((b, i) => { const c = ring[(i + 1) % n]; return (i === n - 1 ? 2 * Math.PI - norm(b.orbit.at) + norm(c.orbit.at) : norm(c.orbit.at) - norm(b.orbit.at)) - (b.orbit.wide + c.orbit.wide) / 2; });
        const closes = ring.map((b, i) => { const c = ring[(i + 1) % n]; return c.tier === b.tier && b.tier < TIERS.length - 1 && (b.tier >= given || b.orbit.meet === c || c.orbit.meet === b); });
        if (closes.every(x => x)) closes[free.indexOf(Math.max(...free))] = false;   // (alike all the way round: not across their widest gap)
        const turn = ring.map((b, i) => {
            let from = i, to = i, k = 0;   // the run of items closing up that it is in: the gaps behind and ahead of the whole run
            while (closes[(from + n - 1) % n] && k++ < n) from = (from + n - 1) % n;
            for (k = 0; closes[to] && k++ < n;) to = (to + 1) % n;
            return SWIRL.spread * (free[to] - free[(from + n - 1) % n]) / 2 + (closes[i] ? SWIRL.close : 0) - (closes[(i + n - 1) % n] ? SWIRL.close : 0);
        });
        ring.forEach((b, i) => { b.orbit.at += turn[i]; });
    }
    // every item to its place: the one it circles first
    for (const b of swirlOrder) {
        const o = b.orbit, c = o.come || o.round, p = o.round ? o.round.orbit : null;
        if (o.come || o.lone) o.wa = o.wb = 0;
        else {
            o.wa = swirlTurn(LAWS[law], turned, o, p ? p.wa : 0);
            o.wb = swirlMix < 1 ? swirlTurn(LAWS[lawWas], turnedWas, o, p ? p.wb : 0) : o.wa;
            o.at += (o.wb + (o.wa - o.wb) * swirlMix) * order;   // (it goes round; while the orbits are wild, slower)
        }
        const [px, py] = swirlPlace(b, c ? c.orbit.nx : SWIRL.x, c ? c.orbit.ny : SWIRL.y);
        const d = Math.hypot(o.ex, o.ey);   // not at its place yet: a part of the way each step, never in a rush
        if (d > 0) { const go = Math.min(d, Math.max(0.5, Math.min(SWIRL.hold * d, SWIRL.reach))); o.ex *= 1 - go / d; o.ey *= 1 - go / d; }
        o.nx = px + o.ex; o.ny = py + o.ey;
        const vx = o.nx - b.position.x, vy = o.ny - b.position.y, v = Math.hypot(vx, vy);
        Body.setVelocity(b, { x: vx, y: vy });
        // it leans the way it goes; the one in the middle turns on the spot, and breathes (its picture swells and
        // shrinks a little; its outline stays as it is)
        const mid = o.lone && order === 1;
        if (mid) Body.setAngularVelocity(b, turned * 0.01);
        else { const lean = v > 0.2 ? 0.26 * vx / v : 0; Body.setAngularVelocity(b, Math.atan2(Math.sin(lean - b.angle), Math.cos(lean - b.angle)) * 0.12); }
        if (SWIRL.breath && !b.isGrowing && (mid || b.breathes)) {
            b.breathes = mid;
            b.render.sprite.xScale = b.render.sprite.yScale = spriteScale(b.currentRadius) * (mid ? 1 + SWIRL.breath * Math.sin(swirlStep * 0.045) : 1);
        }
    }
    // alike items that touch merge
    if (!isGameOver) for (let i = 0; i < inJar.length; i++) {
        const a = inJar[i];
        if (a.isMerging || a.rainbow || a.tier >= TIERS.length - 1) continue;
        for (let j = i + 1; j < inJar.length; j++) {
            const b = inJar[j];
            if (b.tier !== a.tier || b.isMerging || b.rainbow) continue;
            if (Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) < (a.currentRadius + b.currentRadius) * SWIRL.touch) { mergeGems(a, b); break; }
        }
    }
    // the seats, after all that: one for each item in the jar (two that are coming together take one between
    // them). A seat taken ticks, higher the fuller the jar is; the last ones say so
    swirlCount = inWorld().filter(b => !b.isDropping && !b.meeting).length;
    if (swirlCount !== swirlWas) {
        const free = SWIRL.seats - swirlCount;
        if (swirlWas >= 0 && !isGameOver) {
            if (swirlCount > swirlWas) {
                Sound.play('seat', Math.min(1, swirlCount / SWIRL.seats));
                if (free === 1) FX.onBeat(SWIRL.x, 108, 'ROOM FOR 1 MORE', true);
                else if (free === 0) { FX.onBeat(SWIRL.x, 108, 'NO ROOM LEFT!', true); Sound.play('lastSeat'); }
            } else if (swirlWas > SWIRL.seats && free >= 0) { FX.onBeat(SWIRL.x, SWIRL.y - 70, 'SAVED!'); Sound.play('saved'); }
        }
        swirlWas = swirlCount;
    }
    // the countdown: it runs for as long as the jar holds more than its seats, and the jar is full when it ends
    if (!isGameOver) {
        if (swirlCount <= SWIRL.seats) dangerTimer = 0;
        else if (++dangerTimer > SWIRL.grace) gameOver('full');
    }
    swirlShow();
});
if (SWIRL) {
    FX.seats(() => [swirlCount, SWIRL.seats, SWIRL.x, SWIRL.y, SWIRL.ring, SWIRL.mouth]);
    if (SWIRL.trail) FX.trails(() => Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging && !b.isDropping && b.orbit)
        .map(b => [b.id, b.position.x, b.position.y, b.tier]), SWIRL.trail);
}

// --- THE BEAT --- (a set with beat in GAME.skins, the Neon Nights)
// The jar pulses to a beat: the music's own when a song plays (Sound.beat knows each song's), a steady one of
// its own when none does, marked by a soft drum. A ring closes in on the gem in hand and meets it on the beat.
// The gems dance to it: on every beat each gem that has a like in the jar hops, the small ones high, the big ones
// barely. Whether they hop toward their like or away from it is up to the player: a gem let go within BEAT.within
// ms of a beat is on the beat, and from then on they hop together (and merge by themselves when they meet); a gem
// let go off the beat puts the jar out of tune, and they hop apart, until a gem is let go on the beat again. The
// jar shows which it is (its glow turns from pink and blue to a sour orange). A gem let go on the beat also glows
// until it merges, and that merge counts BEAT.times. The beat never depends on how the player is doing.
function onTheBeat() {
    const b = Sound.beat();
    return Math.min(b.phase, 1 - b.phase) * b.period <= BEAT.within;
}
function setTune(on) {
    inTune = on;
    board.classList.toggle('sour', !on);
}
// a beat: every gem that has landed hops toward its nearest like (out of tune: away from it)
function beatHop() {
    const gems = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isDropping && !b.isMerging && !b.isGrowing);
    for (const b of gems) {
        let like = null, d = inTune ? BEAT.reach : BEAT.apart;
        for (const o of gems) {
            if (o === b || o.tier !== b.tier) continue;
            const far = Math.hypot(o.position.x - b.position.x, o.position.y - b.position.y);
            if (far < d) { d = far; like = o; }
        }
        if (!like) continue;
        const k = 1 / (1 + BEAT.less * b.tier), way = inTune ? 1 : -1;
        Body.setVelocity(b, { x: b.velocity.x + way * BEAT.hop * k * (like.position.x - b.position.x) / (d || 1),
            y: b.velocity.y + way * BEAT.hop * k * 0.4 * (like.position.y - b.position.y) / (d || 1) - DOWN * BEAT.up * k });
        b.hopLeft = 28;   // (in the air for a moment: the line still counts it, see the jar-full check)
    }
}
if (BEAT) {
    board.classList.add('beat');
    FX.beatGlow(() => Composite.allBodies(engine.world).filter(b => b.onBeat && !b.isMerging).map(b => [b.position.x, b.position.y, b.currentRadius]));
    let was = 0;
    (function pulse() {
        requestAnimationFrame(pulse);
        const b = Sound.beat(), since = b.phase * b.period, left = (1 - b.phase) * b.period;
        board.style.setProperty('--pulse', Math.exp(-since / 150).toFixed(3));   // 1 on the beat, fading
        dropGuide.style.setProperty('--ring', (1 - b.phase).toFixed(3));         // the ring: wide after a beat, closed on the next
        dropGuide.classList.toggle('now', Math.min(since, left) <= BEAT.within);
        if (b.phase < was && !b.music && clockOn && !isGameOver) Sound.play('kick');
        was = b.phase;
    })();
    // the hops are part of the game, so they follow the game's own steps (and stop with it)
    let stepWas = 0;
    Events.on(engine, 'beforeUpdate', () => {
        for (const b of Composite.allBodies(engine.world)) if (b.hopLeft > 0) b.hopLeft--;
        const phase = Sound.beat().phase, beat = phase < stepWas;
        stepWas = phase;
        if (beat && !isGameOver) beatHop();
    });
}

// --- WIRES --- (a set with wires in GAME.skins, the Cyber Circuit)
// Gems that touch are wired together. A gem that has just landed is live for a moment: if a gem of its level
// that it doesn't touch is linked to it by a short chain of touching gems (WIRES.links of them at most between
// the two), a spark runs along the chain from the upper one to the lower one, and when it gets there the two
// merge at the lower one's place, as if they had touched. The merge counts as always, and the gem it makes
// merges on with whatever like it touches. Only gems that have landed are wires. Nothing here is left to
// chance: the nearest pair goes first.
const sparks = [];    // the sparks on their way: { a, b, t, time }: from gem a to gem b, steps gone, steps it takes
let wireStep = 0;
if (WIRES) Events.on(engine, 'beforeUpdate', () => {
    if (isGameOver) { sparks.length = 0; return; }
    const live = new Set(Composite.allBodies(engine.world));
    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i], there = live.has(s.a) && live.has(s.b) && !s.a.isMerging && !s.b.isMerging;
        if (there && ++s.t < s.time) continue;
        sparks.splice(i, 1);
        s.a.sparking = s.b.sparking = false;
        if (there) mergeGems(s.a, s.b, { x: s.b.position.x, y: s.b.position.y });   // (else one of them merged some other way meanwhile)
    }
    wireStep++;
    // a gem is live from the moment it has landed, or has grown to its size
    const wired = b => b.tier !== undefined && !b.isDropping && !b.isMerging && !b.isGrowing;
    for (const b of live) if (b.liveUntil === undefined && wired(b)) b.liveUntil = b.old || (b.made && !WIRES.chain) ? 0 : wireStep + WIRES.live;
    if (wireStep % WIRES.every) return;
    // who touches whom, among the gems that have landed
    const next = new Map();
    const link = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
    for (const pr of engine.pairs.list) {
        const a = pr.bodyA.parent, b = pr.bodyB.parent;
        if (pr.isActive && wired(a) && wired(b)) { link(a, b); link(b, a); }
    }
    // for each gem: the nearest gem of its level along the wires that it doesn't touch, with the chain between them
    const found = [];
    for (const a of next.keys()) {
        if (a.sparking || a.tier >= TIERS.length - 1 || wireStep > a.liveUntil) continue;
        const from = new Map([[a, null]]);
        let ring = [a], hit = null;
        for (let far = 1; far <= WIRES.links + 1 && !hit; far++) {
            const out = [];
            for (const u of ring) {
                for (const v of next.get(u)) {
                    if (from.has(v)) continue;
                    from.set(v, u);
                    out.push(v);
                    if (!hit && far >= 2 && v.tier === a.tier && !v.sparking) hit = v;
                }
            }
            ring = out;
        }
        if (!hit) continue;
        const chain = [];
        for (let u = hit; u; u = from.get(u)) chain.push(u);   // (from the one found back to a)
        found.push(chain);
    }
    found.sort((p, q) => p.length - q.length);
    for (const chain of found) {
        if (chain[0].sparking || chain[chain.length - 1].sparking) continue;        // (already in a spark of this round)
        if (chain[0].position.y < chain[chain.length - 1].position.y) chain.reverse();   // it runs from the upper one down to the lower
        const a = chain[chain.length - 1], b = chain[0], time = (chain.length - 1) * WIRES.hop;
        a.sparking = b.sparking = true;
        sparks.push({ a, b, t: 0, time });
        FX.spark(chain.slice().reverse().map(g => [g.position.x, g.position.y]), time * STEP / SPEED / 1000);
        Sound.play('zap');
        Haptics.play('pickup');
    }
});

// collisionActive too: two drops that met in mid-air may merge once they're resting on the pile
Events.on(engine, 'collisionStart', handleCollisions);
Events.on(engine, 'collisionActive', handleCollisions);

function spawnItem(x, y, tier, animateGrowth) {
    const targetRadius = TIERS[tier];
    const startRadius = animateGrowth ? Math.max(targetRadius * 0.3, 10) : targetRadius;
    const scale = spriteScale(startRadius);

    // Hitbox = the sprite's own outline (shapes.js), so items touch where the art touches.
    // Matter centres the body on the outline's centroid; offset the sprite to match.
    const outline = SHAPES[SPRITES[tier]].map(([px, py]) => ({ x: px, y: py }));
    const centre = Vertices.centre(outline);
    const body = BLOCKS ? Bodies.rectangle(x, y, startRadius * BLOCKS.side, startRadius * BLOCKS.side, {   // a square that never turns (BLOCKS)
        restitution: 0, friction: 0.9, frictionStatic: 1, density: 0.001 * (tier + 1), slop: 0.01, inertia: Infinity,
        chamfer: { radius: startRadius * BLOCKS.side * 0.05 }, render: { sprite: { texture: SPRITES[tier], xScale: scale, yScale: scale } }, tier
    }) : Bodies.fromVertices(x, y, [outline.map(p => ({ x: p.x * scale, y: p.y * scale }))], {
        restitution: bounceOf(tier),   // heavier gems bounce less (see WEIGHT)
        friction: 0.5,
        frictionAir: SWIRL ? 0 : 0.01,   // (a swirl: THE SWIRL sets every speed itself)
        density: 0.001 * (tier + 1) * weightOf(tier),
        slop: 0.01,
        collisionFilter: SWIRL ? { group: -1, category: 1, mask: 0 } : { group: 0, category: 1, mask: 0xFFFFFFFF },   // (in a swirl nothing pushes anything: THE SWIRL moves the items and sees what touches)
        render: { sprite: { texture: SPRITES[tier], xScale: scale, yScale: scale } },
        tier: tier
    });
    // Set after creation: Matter rewrites sprite offsets from the hitbox bounds while creating the body
    body.render.sprite.xOffset = BLOCKS ? 0.5 : centre.x / SPRITE_SIZE;
    body.render.sprite.yOffset = BLOCKS ? 0.5 : centre.y / SPRITE_SIZE;

    if (animateGrowth) Body.setVelocity(body, { x: 0, y: 2 * DOWN }); // slight push the way gems fall (dev plan §4)
    body.isDropping = !animateGrowth; // merge results are already in the pile
    body.isGrowing = animateGrowth;
    body.currentRadius = startRadius;
    body.targetRadius = targetRadius;

    if (BLOCKS) syncSprite(body);
    if (animateGrowth) Gems.pop(body);   // (it jumps out of a flash; its physics grows as it always did)
    Composite.add(engine.world, body);
    return body;
}

function syncSprite(body) {
    if (BLOCKS) {   // the block's own picture, as wide as the block (the gem's alone until that is drawn)
        const art = `block${body.tier}`, ready = !!render.textures[art];
        body.render.sprite.texture = ready ? art : SPRITES[body.tier];
        body.render.sprite.xScale = body.render.sprite.yScale = body.currentRadius * BLOCKS.side / SPRITE_SIZE * (ready ? 1 : 0.8);
        return;
    }
    const scale = spriteScale(body.currentRadius);
    body.render.sprite.xScale = scale;
    body.render.sprite.yScale = scale;
}

// A gem that was still growing when the jar was noted (for Undo, or the saved game) goes on from the size it had: at its
// full size at once it would stand in the wall and in its neighbours, and throw the pile about
function growFrom(body, r) {
    if (!(r > 0 && r < body.targetRadius)) return;
    const k = r / body.currentRadius;
    Body.scale(body, k, k);
    if (BLOCKS) Body.setInertia(body, Infinity);
    body.currentRadius = r;
    body.isGrowing = true;
    syncSprite(body);
}

// --- BLOCKS --- (a set with blocks in GAME.skins, the Pixel Treasure)
// Like an old video game: every gem sits in a square block. A block falls straight down, never turns and never
// rolls, and blocks stack. A block stays where it lands as long as its middle has something under it, or it
// rests on blocks at both sides; one whose middle hangs over an edge slips off that edge (if there is room
// beside it) and falls straight on, so a pile has no blocks hanging in the air. Two alike that touch, side by
// side or one on the other, merge as always. Each level's block has the colour of its gem (drawn here once the
// gem's picture has loaded: a tile in big pixels with a light and a dark edge, the gem on it).
const blockUrl = [];   // per level: the block's picture for the hand and the tray
if (BLOCKS) Events.on(engine, 'beforeUpdate', () => {
    const blocks = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);
    for (const b of blocks) {
        const x = b.position.x, foot = b.bounds.max.y;
        if (b.isDropping || foot >= GAME_HEIGHT - 2) continue;        // still falling, or on the floor
        let left = false, right = false;                               // what it stands on: left of its middle, right of it
        for (const o of blocks) {
            if (o === b || Math.abs(o.bounds.min.y - foot) > 4) continue;
            const from = Math.max(o.bounds.min.x, b.bounds.min.x), to = Math.min(o.bounds.max.x, b.bounds.max.x);
            if (to - from < 1) continue;
            if (from <= x + 1 && to >= x - 1) left = right = true;     // (under its middle)
            else if (to < x) left = true;
            else right = true;
        }
        if (left === right) continue;                                  // held up well, or in the air
        // it tips to the side with nothing under it, if nothing stands in its way there
        const way = left ? 1 : -1, edge = way > 0 ? b.bounds.max.x : b.bounds.min.x;
        if (way > 0 ? edge + 3 > GAME_WIDTH : edge - 3 < 0) continue;
        if (blocks.some(o => o !== b && o.bounds.max.y > b.bounds.min.y + 2 && o.bounds.min.y < foot - 2
            && (way > 0 ? o.bounds.min.x < edge + 3 && o.bounds.max.x > edge : o.bounds.max.x > edge - 3 && o.bounds.min.x < edge))) continue;
        Body.setVelocity(b, { x: way * 1.6, y: b.velocity.y });
    }
});
if (BLOCKS) SPRITES.forEach((src, tier) => {
    const img = new Image();
    img.onload = () => {
        const S = SPRITE_SIZE, P = S / 16, c = document.createElement('canvas'), x = c.getContext('2d');
        c.width = c.height = S;
        // the gem's own colour: the mean of its picture
        x.drawImage(img, 0, 0, 16, 16);
        const px = x.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
        x.clearRect(0, 0, S, S);
        const shade = k => `rgb(${[r, g, b].map(v => Math.round(Math.min(255, v / (n || 1) * k + 18 * (1 - Math.min(1, k))))).join(',')})`;
        const cell = (cx, cy, w, h, col) => { x.fillStyle = col; x.fillRect(cx * P, cy * P, w * P, h * P); };
        cell(1, 0, 14, 16, '#120a2c'); cell(0, 1, 16, 14, '#120a2c');            // the outline, its corners cut
        cell(1, 1, 14, 14, shade(0.42));                                          // the face
        cell(1, 1, 14, 1, shade(0.8)); cell(1, 1, 1, 14, shade(0.8));             // light from the top left
        cell(1, 14, 14, 1, shade(0.2)); cell(14, 1, 1, 14, shade(0.2));           // shade at the bottom right
        x.imageSmoothingEnabled = false;
        x.drawImage(img, S * 0.14, S * 0.14, S * 0.72, S * 0.72);
        render.textures[`block${tier}`] = c;
        blockUrl[tier] = c.toDataURL();
        for (const o of Composite.allBodies(engine.world)) if (o.tier === tier) syncSprite(o);
        updateUI();
    };
    img.src = src;
});

// --- RESTART & ADS ---

// A new game starts in the same page: nothing goes blank, the sound stays unlocked and the music plays on. newGame
// puts back everything that belongs to one game to how it is when the page has just loaded: the jar, the score, the
// gem in hand, and all that the gem sets keep count of. What belongs to the player stays (best scores, boosters, what
// was found, settings). Every other part puts back its own when it hears 'restart'. tools/tests/restart_test.js
// compares the two ways to start a game in every set, variable by variable: one that is forgotten here makes it fail.
let gameNo = 0;                            // which game of this page it is: what an earlier one put off (a spoken line, a timer) can tell that it comes too late
const FIRST_ID = Matter.Common._nextId;    // the number the first gem of a game gets (THE SWIRL: where a wild item strays follows its number)
// the floor as it was made (the lava moves it up and down, and it comes back off by a hair: enough for a pile to fall another way)
const FLOOR = { x: ground.position.x, y: ground.position.y, corners: ground.vertices.map(v => ({ x: v.x, y: v.y })) };
function floorAsNew() {
    ground.vertices.forEach((v, i) => Object.assign(v, FLOOR.corners[i]));
    Matter.Bounds.update(ground.bounds, ground.vertices);
    for (const at of [ground.position, ground.positionPrev]) { at.x = FLOOR.x; at.y = FLOOR.y; }
    Body.setVelocity(ground, { x: 0, y: 0 });
    delete ground.touched; delete leftWall.touched; delete rightWall.touched;   // (COME HERE)
}
function newGame() {
    gameNo++;
    clearSave();
    closeOver();                                   // the finale and the panel of the game before
    overJar = []; overTop = -1; overCombo = 0;
    // the jar: only what is fixed to it stays, and nothing touches anything
    Composite.allBodies(engine.world).filter(b => b.tier !== undefined || b.bomb || b.cinder || b.crate).forEach(b => { b.gone = true; Composite.remove(engine.world, b); });
    Engine.clear(engine);
    Composite.setModified(engine.world, true, false, false);
    engine.timing.timestamp = 0;
    if (!MINE) Matter.Common._nextId = FIRST_ID;   // (a stage puts its own things in the jar first: mine.js)
    floorAsNew();
    board.querySelectorAll('.pop').forEach(p => p.remove());
    hideToast();
    toastEl.textContent = '';
    // the clock and the countdown
    clockAt = null; owed = 0; slowFactor = 1; slowLeft = 0;
    dangerTimer = 0;
    isGameOver = false;
    // the score and the combo
    score = shownScore = 0;
    startBest = bestScore;
    isNewBest = false;
    combo = dropsWithoutMerge = feverFrom = 0;
    clearTimeout(tickScore.unbump);
    tickScore.crowned = false;
    scoreEl.classList.remove('bump');
    scoreEl.textContent = inWords(score);
    bestEl.textContent = inWords(bestScore);
    document.getElementById('best-box').classList.remove('new-best');
    // the hand
    if (holding !== null) { try { playArea.releasePointerCapture(holding); } catch (e) {} holding = null; }
    setHeld(false);
    dropX = GAME_WIDTH / 2;
    setHinted = false;
    // what the sets keep count of: the pets, the lava, the bomb, the glitches, the wires, the beat, the pull, the swirl
    heldSteps = callStep = hopAt = 0; call = null;
    lavaAsk = lavaDrops = lavaY = 0; eruptIn = -1; lavaWant = HEAT ? HEAT.base : 0; melting.length = 0;
    lavaUI(false);
    heat = bomb = 0;
    heatUI();
    glitches.length = 0; glitchStep = 0;
    sparks.length = 0; wireStep = 0;
    setTune(true);
    pullLinks = [];
    swirlMerges = swirlTop = 0;
    swirlStep = figureSince = 0; figure = figureWas = -1; swirlMix = 1;
    swirlSeen = ''; swirlOrder = []; swirlRings = []; swirlLoose = 1; swirlStray = 0; swirlSqueeze = 1;
    swirlCount = 0; swirlWas = -1; swirlDirect = swirlPutBack = false; swirlNote = '';
    if (SWIRL) {
        swirlHud.shown = ''; swirlHud.clockWas = 0;
        swirlHud.clock.classList.remove('show');
        swirlHud.clock.textContent = '';
        board.classList.remove('full');
        swirlShow();
    }
    // the gems to come, drawn in the same order as when the page loads (the Daily Challenge, a stage: the same ones again)
    if (DAILY) dropRandom.setState(DAY_SEED); else if (MINE) dropRandom.setState(Mine.seed);
    dropRow = [];
    currentTier = randomDropTier();
    nextTier = randomDropTier();
    afterTier = MINE ? randomDropTier() : 0;
    currentMate = TWINS ? mateFor(currentTier) : 0;
    nextMate = TWINS ? mateFor(nextTier) : 0;
    // what is saved with the game, the day's goal, the boosters that were armed
    saving = !RUSH && !MINE;
    revives = 0; savedNews = null;
    made.fill(0); maxCombo = 0;
    if (DAILY) updateGoal();
    lastDrop = null;
    zapArmed = starArmed = false;
    zapUI(); starUI(); undoUI();
    emitGame('restart');
    updateUI();
    Runner.run(runner, engine);
}
// ...and the player asks for one: a little dust where the gems were, and a sound
function playAgain() {
    // a new day: the page loads again, so that the day's challenge, its goal and its gems are today's
    if (localDate(0) !== TODAY) { clearSave(); goTo(location.href); return; }
    const old = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging).sort((a, b) => b.tier - a.tier).slice(0, 14)
        .map(b => [b.position.x, b.position.y, TIERS[b.tier]]);
    newGame();
    old.forEach(([x, y, r]) => FX.merge(x, y, r * 0.7, 0));
    Sound.play('start');
}

document.getElementById('btn-restart').addEventListener('click', () => {
    if (!overReady()) return;
    if (MINE) { Mine.again(); return; }   // the next stage, or the same one again
    Ads.showInterstitial(playAgain);
});

// To another mode, set or stage, which is a page of its own: it goes and comes behind the page's own colours, so there
// is no white in between (index.html: #veil; the script at the top of the page puts it up again as the next one loads)
function goTo(url) {
    let theme = '';
    try { theme = document.documentElement.dataset.theme || 'default'; sessionStorage.setItem(`${GAME.id}.veil`, theme); } catch (e) {}
    document.documentElement.classList.add('veiled');
    setTimeout(() => { if (url === location.href) location.reload(); else location.href = url; }, 130);
}

// Keep going (Android app): the player chose to watch a rewarded ad, so the top of the jar is cleared
// with a burst and the same game goes on, score and all. Twice a game at most (MAX_REVIVES).
document.getElementById('btn-revive').addEventListener('click', () => {
    Ads.showRewarded(watched => { if (watched) revive(); });
});

function revive() {
    goOn();
    revives++;
    lastDrop = null;   // (nothing to undo: the drop that filled the jar is gone)
    const clearAbove = DANGER_Y + 130;   // everything reaching into the top part of the jar (floating: the bottom part)
    const inThere = b => FLOAT ? b.bounds.max.y > GAME_HEIGHT - clearAbove : b.bounds.min.y < clearAbove;
    // (a round jar: its smallest items, the newest first among alike, until SWIRL.free seats are free again, however many it held)
    const jar = SWIRL ? Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging).sort((p, q) => p.tier - q.tier || q.id - p.id) : [];
    const out = SWIRL ? jar.slice(0, Math.max(0, jar.length - (SWIRL.seats - SWIRL.free)))
        : Composite.allBodies(engine.world).filter(b => (b.tier !== undefined || b.crate || b.cinder) && inThere(b));
    out.forEach(b => {
        if (b.crate) { Mine.breakCrate(b); return; }   // (a Gem Mine crate up there counts as broken)
        if (b.cinder) { breakCinder(b, false); return; }
        FX.merge(b.position.x, b.position.y, TIERS[b.tier], 0);
        Composite.remove(engine.world, b);
    });
    if (LAVA) { lavaDrops = 0; eruptIn = -1; lavaUI(false); }   // (THE VOLCANO: the lava goes down, the same stone is asked again)
    if (SWIRL) swirlWas = -1;   // (THE SWIRL: no sound for the seats that are free again)
    saving = !RUSH && !MINE;
    Sound.play('praise', 2);
    Haptics.play('praise', 2);
    saveGame();
    emitGame('revive');
}

// --- SAVE ---
// The game in progress is saved in the browser (one save per mode, and per Reverse setting) about
// every second and when the page is hidden or closed, so it comes back exactly where you left it.
// It goes on when another gem set is picked, except into or out of a swirl set (the Spiral Atoms), which keeps
// a game of its own: its gems are smaller and lie in no pile, so a long game of it would not fit a jar, and the
// other sets' game stays as it was for when the player goes back.
const SAVE_KEY = (DAILY ? `${GAME.id}.save.daily` : `${GAME.id}.save.${MODE}${REVERSE ? '.reverse' : ''}`) + (SWIRL ? '.swirl' : '');
let saving = !RUSH && !MINE;     // a Gem Rush or a Gem Mine stage is not saved: leaving it ends it
let revives = 0;       // how many times the "keep going" ad was used this game
let savedNews = null;  // (what the saved game had made for the first time ever: book.js takes it from here)
const MAX_REVIVES = 2;

function saveGame() {
    if (!saving || isGameOver) return;
    const jar = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);
    const kind = b => b.rainbow ? -1 : b.tier;   // (a Rainbow gem that has met no gem yet: -1)
    const items = jar.map(b => HEAT ? [kind(b), +b.position.x.toFixed(1), +b.position.y.toFixed(1), +b.angle.toFixed(3), +(b.heat || 0).toFixed(2)]   // (THE HEAT: and how hot it is)
        : [kind(b), +b.position.x.toFixed(1), +b.position.y.toFixed(1), +b.angle.toFixed(3)]);
    const data = { v: 1, score, current: currentTier, next: nextTier, combo, dropsWithoutMerge, revived: revives, items, float: FLOAT,
        best: [BEST_KEY, startBest] };                                  // (what there was to beat when it began, and in which set)
    if (DAILY) Object.assign(data, { date: TODAY, rng: dropRandom.getState(), made, maxCombo });
    const small = jar.map((b, k) => [k, +b.currentRadius.toFixed(1)]).filter(([k]) => jar[k].isGrowing);
    if (small.length) data.small = small;                               // (gems that have only just been made: how big they are so far)
    if (fever > 0) data.fever = fever;                                  // (the steps left of it)
    if (feverFrom > 0) data.feverFrom = feverFrom;                      // (and where its gauge began)
    if (rainbow.now || rainbow.next) data.rainbow = [+rainbow.now, +rainbow.next];
    if (ERUPT) data.heat = heat;   // (full: a lava bomb is in the hand, or on its way down)
    if (TWINS) { data.mate = currentMate; data.nextMate = nextMate; }   // (the other gem of the pair in hand, and of the next)
    if (SWIRL) { data.swirl = [swirlMerges, swirlTop, 0, dangerTimer]; data.orbits = swirlKeep(jar); }   // (how far the swirl has come: its pattern, what is dropped, the countdown; and who circles whom)
    if (window.Book && Book.news.length) data.news = Book.news;         // (the gems it has made for the first time ever: book.js)
    if (BEAT) data.sour = !inTune;                                      // (out of tune: alike gems hop apart)
    if (LAVA) data.lava = [lavaAsk, lavaDrops];                         // (which stone the volcano asks for, and the drops since)
    if (HEAT) data.lavaHigh = +lavaWant.toFixed(1);                     // (how high the lava has come)
    if (CLASH || LAVA) data.cinders = cinders().map(c => [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.circleRadius.toFixed(1), +c.angle.toFixed(3)]);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
}

function clearSave() {
    saving = false;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
}

function loadGame() {
    if (RUSH || MINE) return;
    let data = null;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) {}
    if (!data || data.v !== 1 || !Array.isArray(data.items)) return;
    if (DAILY && data.date !== TODAY) return;   // yesterday's daily game: today's starts fresh
    const okTier = t => Number.isInteger(t) && t >= 0 && t < TIERS.length;
    // saved with a set that falls the other way (the set was changed): the pile is turned upside down
    const turn = !!data.float !== FLOAT;
    if (HEAT && data.lavaHigh > 0) { lavaWant = lavaY = Math.min(GAME_HEIGHT - DANGER_Y, +data.lavaHigh); lavaFloor(); }   // (the lava where it stood, before the pile is put on it)
    const back = [];   // (the items again, each at its place in the saved list)
    data.items.forEach((it, k) => {
        if (!Array.isArray(it)) return;
        const [tier, x, y, angle, hot] = it, joins = tier === -1 && !!RAINBOW;
        if (!okTier(tier) && !joins || ![x, y, angle || 0].every(Number.isFinite)) return;   // (one that cannot be right is left out)
        const at = turn ? GAME_HEIGHT - y : y, body = back[k] = joins ? spawnRainbow(x, at) : spawnItem(x, at, tier, false);
        if (!BLOCKS) Body.setAngle(body, (turn ? -1 : 1) * (angle || 0));
        body.isDropping = false;   // it was already in the pile
        body.old = true;           // (WIRES: so it sends no spark)
        if (HEAT && hot > 0) body.heat = Math.min(0.99, +hot);
    });
    if (Array.isArray(data.small)) data.small.forEach(it => { if (Array.isArray(it) && back[it[0]]) growFrom(back[it[0]], it[1]); });
    score = shownScore = Math.max(0, data.score | 0);
    scoreEl.textContent = inWords(score);
    isNewBest = score > 0 && score >= bestScore;
    if (Array.isArray(data.best) && data.best[0] === BEST_KEY && data.best[1] >= 0) {   // (a best score that this game has beaten already is not beaten once more)
        startBest = Math.min(bestScore, data.best[1] | 0);
        tickScore.crowned = score > startBest;
    }
    savedNews = data.news;
    if (okTier(data.current)) currentTier = data.current;
    if (okTier(data.next)) nextTier = data.next;
    if (RAINBOW && Array.isArray(data.rainbow)) {
        [rainbow.now, rainbow.next] = [!!data.rainbow[0], !!data.rainbow[1]];
        if (rainbow.now) currentTier = RAINBOW.size;
        if (rainbow.next) nextTier = RAINBOW.size;
    }
    feverFrom = Math.max(0, data.feverFrom | 0);
    if (FEVER && data.fever > 0) {   // (it runs from the first moment: pictures and songs may take long to come, and it would be lost to anybody who left before that)
        fever = Math.min(FEVER.steps, data.fever | 0);
        feverLook();
        window.addEventListener('load', () => { if (fever > 0) emitGame('fever', true); });   // (once everything that shows it is there)
    }
    if (BEAT) setTune(!data.sour);
    if (LAVA && Array.isArray(data.lava)) {   // (the lava stands where it stood, with the pile on it)
        lavaAsk = Math.max(0, data.lava[0] | 0); lavaDrops = Math.max(0, data.lava[1] | 0);
        lavaY = lavaGoal(); lavaFloor();
        if (lavaDrops >= askDrops()) eruptIn = LAVA.wait;
        lavaUI(false);
    }
    if ((LAVA || CLASH && CLASH.cinder) && Array.isArray(data.cinders)) {
        for (const c of data.cinders) if (Array.isArray(c) && [c[0], c[1], c[2], c[3] || 0].every(Number.isFinite) && c[2] > 4 && c[2] < 200) makeCinder(c[0], turn ? GAME_HEIGHT - c[1] : c[1], c[2], c[3] || 0);
    }
    if (SWIRL) {   // (a game saved before the swirl kept count: it has long been through its first patterns)
        const top = Math.max(0, ...back.filter(b => b && !b.rainbow).map(b => b.tier));
        if (Array.isArray(data.swirl)) { swirlMerges = Math.max(0, data.swirl[0] | 0); swirlTop = Math.max(top, Math.min(TIERS.length - 1, data.swirl[1] | 0)); dangerTimer = Math.max(0, Math.min(SWIRL.grace, data.swirl[3] | 0)); }
        else if (data.items.length) { swirlMerges = SWIRL.chaos + 2; swirlTop = Math.max(top, SWIRL.twos - 1); }
        if (!Array.isArray(data.orbits)) swirlTrim();   // (a game saved before the jar had seats)
        swirlBack(back, data.orbits);
    }
    if (TWINS) {   // (a game saved in another set, or before the pairs: new mates for the gems it has)
        currentMate = okTier(data.mate) && data.mate < DROPS && (TWINS.same || data.mate !== currentTier) ? data.mate : mateFor(currentTier);
        nextMate = okTier(data.nextMate) && data.nextMate < DROPS && (TWINS.same || data.nextMate !== nextTier) ? data.nextMate : mateFor(nextTier);
    }
    combo = data.combo | 0;
    dropsWithoutMerge = data.dropsWithoutMerge | 0;
    revives = data.revived === true ? 1 : Math.max(0, data.revived | 0);   // (older saves: true or false)
    if (ERUPT) { heat = Math.max(0, Math.min(ERUPT.full, +data.heat || 0)); bomb = heat >= ERUPT.full ? 2 : 0; heatUI(); }
    if (DAILY) {
        if (Number.isInteger(data.rng)) dropRandom.setState(data.rng);
        if (Array.isArray(data.made)) data.made.forEach((n, t) => { if (t < made.length) made[t] = n | 0; });
        maxCombo = data.maxCombo | 0;
    }
}

setInterval(() => { if (!document.hidden) saveGame(); }, 1000);   // (out of sight nothing happens in the jar, and another tab may have the game by now)
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
window.addEventListener('pagehide', saveGame);

// The game can be open in two tabs, and Back can bring up a page as it was when it was left. What such a page knows is
// old. Without this it wrote its old score, level and boosters over everything that had been played since. So a page that
// was out of sight while another one saved something saves nothing any more, and begins anew when it is seen again.
let outdated = false;
function asleep() {
    outdated = true;
    try { Storage.prototype.setItem = () => {}; } catch (e) {}   // (nor does any other part of it)
}
window.addEventListener('storage', e => { if (document.hidden && (e.key === null || e.key.startsWith(`${GAME.id}.`))) asleep(); });
document.addEventListener('visibilitychange', () => { if (outdated && !document.hidden) location.reload(); });
window.addEventListener('pageshow', e => { if (e.persisted) { asleep(); location.reload(); } });

// Physics is paused while an ad is on screen
// (and goes on after it, or as soon as nothing is in front of the game any more: a level-up card that came up during the
// ad does not start the clock when it is closed)
Ads.init({
    onPause: () => Runner.stop(runner),
    onResume: () => Runner.run(runner, engine)
});

// Mode links keep the size setting; the size button flips it and keeps the mode
const sizeQuery = REVERSE ? '&size=reverse' : '';
document.querySelectorAll('.mode-btn[data-mode]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === MODE.split('-')[0]);
    btn.href = `?mode=${btn.dataset.mode}${sizeQuery}`;
});
// Car art style picker, only shown while playing Cars
const carStyles = document.getElementById('car-styles');   // not on a single-game page (gems/)
if (carStyles) {
    carStyles.style.display = MODE.startsWith('cars') ? 'flex' : 'none';
    carStyles.querySelectorAll('a').forEach(btn => {
        btn.classList.add('grey');
        btn.classList.toggle('active', btn.dataset.style === MODE);
        if (btn.dataset.style === MODE) btn.classList.remove('grey');
        btn.href = `?mode=${btn.dataset.style}${sizeQuery}`;
    });
}
const sizeBtn = document.getElementById('btn-size');
sizeBtn.classList.toggle('active', REVERSE);
if (DAILY || MINE) sizeBtn.style.display = 'none';
sizeBtn.href = location.pathname + (GAME.mode ? (REVERSE ? '' : '?size=reverse') : `?mode=${MODE}${REVERSE ? '' : '&size=reverse'}`);

// Settings panel (gear)
const settings = document.getElementById('settings');
function showSettings() {
    const home = !!(window.Meta && Meta.menuOpen);   // (over the menu, from its own gear: that is home already, and with no game going on there is nothing to start again)
    if (GAME.menu) document.getElementById('btn-home').style.display = home ? 'none' : '';
    document.getElementById('btn-new-game').style.display = home && !score ? 'none' : '';
    settings.classList.add('show');
}
document.getElementById('btn-settings').addEventListener('click', () => { if (ending) return; showSettings(); Runner.stop(runner); });   // (not in the finale: the panel after the game would come over it)
document.getElementById('btn-close-settings').addEventListener('click', () => { settings.classList.remove('show'); Runner.run(runner, engine); });
settings.addEventListener('click', (e) => { if (e.target === settings) document.getElementById('btn-close-settings').click(); });
document.getElementById('btn-new-game').addEventListener('click', () => { settings.classList.remove('show'); playAgain(); });
// Sound / music switches (green = on, grey = off)
function audioButtons() {
    const p = Sound.prefs();
    document.getElementById('btn-sfx').className = `pill ${p.sfx ? 'green' : 'grey'}`;
    document.getElementById('btn-sfx').textContent = `Sound ${p.sfx ? 'On' : 'Off'}`;
    const song = Sound.songTitle();
    document.getElementById('btn-music').className = `pill ${song ? 'green' : 'grey'}`;
    document.getElementById('btn-music').textContent = song ? '♪ Music On' : 'Music Off';
    document.getElementById('song-name').textContent = song ? `♪ "${song}" Kevin MacLeod (incompetech.com), CC BY 4.0` : 'Tap Music to pick a song';
    document.getElementById('btn-voice').className = `pill ${p.voice ? 'green' : 'grey'}`;
    document.getElementById('btn-voice').textContent = `Voice ${p.voice ? 'On' : 'Off'}`;
}
document.getElementById('btn-sfx').addEventListener('click', () => { Sound.setSfx(!Sound.prefs().sfx); Sound.play('tap'); audioButtons(); });
document.getElementById('btn-music').addEventListener('click', () => { Sound.unlock(); Sound.nextMusic(); Sound.play('tap'); audioButtons(); });
document.getElementById('btn-voice').addEventListener('click', () => { Sound.setVoice(!Sound.prefs().voice); audioButtons(); });
document.querySelectorAll('#settings a, #settings button').forEach(b => b.addEventListener('pointerdown', () => { Sound.play('tap'); Haptics.play('tap'); }));
// Vibration switch (hidden where the browser can't vibrate at all)
const vibeBtn = document.getElementById('btn-vibe');
function vibeButton() {
    vibeBtn.className = `pill ${Haptics.isOn() ? 'green' : 'grey'}`;
    vibeBtn.textContent = `Vibration ${Haptics.isOn() ? 'On' : 'Off'}`;
}
if (!Haptics.supported) vibeBtn.style.display = 'none';
vibeBtn.addEventListener('click', () => { Haptics.setOn(!Haptics.isOn()); Haptics.play('merge', 4, 3); vibeButton(); });
audioButtons();
vibeButton();
FX.init(board);
FX.flip(FLOAT);
if (WATER) FX.water(WATER.y);   // (the surface, splashes and bubbles)
// the threads between gems that pull each other (PULL), from edge to edge, where no other gem is in the way
if (PULL) FX.threads(() => {
    const gems = Composite.allBodies(engine.world).filter(b => b.tier !== undefined);
    const clear = (a, b) => gems.every(c => {
        if (c === a || c === b) return true;
        const dx = b.position.x - a.position.x, dy = b.position.y - a.position.y, L = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((c.position.x - a.position.x) * dx + (c.position.y - a.position.y) * dy) / L));
        return Math.hypot(a.position.x + t * dx - c.position.x, a.position.y + t * dy - c.position.y) > c.currentRadius * 0.8;
    });
    return pullLinks.filter(([a, b]) => clear(a, b)).map(([a, b, s]) => [a.position.x, a.position.y, a.currentRadius, b.position.x, b.position.y, b.currentRadius, s]);
});

// --- DAILY CHALLENGE ---
// One special game a day (GAME.daily; the Daily button opens it): the same drops and the same goal for
// everyone that day, picked from the date. Reaching the goal the first time that day gives Zaps
// (3 on every 7th day in a row) and keeps the streak going. Its game and best score are kept apart
// from the main game, and it can be replayed as often as you like.
const DAILY_KEY = `${GAME.id}.daily`;
// What is done once a day (this, and the Daily Gift and the Lucky Wheel, bonus.js) is read back each time it matters. Where the
// browser takes nothing (its storage is full, or switched off) it is remembered here for as long as the page is open: without
// that it was never done, and its reward came again and again.
const Kept = (() => {
    const here = {};
    return {
        read(key) { if (key in here) return here[key]; try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } },
        write(key, value) { delete here[key]; try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { here[key] = value; } }
    };
})();
const made = new Array(TIERS.length).fill(0);   // items made in today's daily game, per level
let maxCombo = 0;
// what a gem is called: the name its set gives it (MODES), or else the name of its picture (08_gold_nugget.webp)
const nameIn = (set, t) => (set.names && set.names[t]) || set.sprites[t].split('/').pop().replace(/^\d+_|\.\w+$/g, '').replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Cat|Dragon)s (?=Eye)/, "$1's ").replace(/\bLed\b/, 'LED');
const tierName = t => nameIn(KIND, t);
const aOrAn = name => (/^[AEIOU]/.test(name) ? 'an ' : 'a ') + name;
const short = n => n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);

const GOAL = (() => {
    const pick = seededRandom(DAY_SEED * 7919 + 13);
    const top = TIERS.length - 1;
    const goals = [
        ...[6, 7, 8, 9].map(t => ({ kind: 'make', tier: Math.min(t, top - 2), count: 1 })),
        ...[5, 6].map(t => ({ kind: 'make', tier: t, count: 2 })),
        ...[2500, 4000, 6000].map(n => ({ kind: 'score', target: n })),
        ...[5, 6, 8].map(n => ({ kind: 'combo', target: n }))
    ];
    return goals[Math.floor(pick() * goals.length)];
})();
function goalText(g) {
    if (g.kind === 'make') return g.count === 1 ? `Make ${aOrAn(tierName(g.tier))}` : `Make ${g.count} ${tierName(g.tier)}s`;
    if (g.kind === 'score') return `Score ${g.target.toLocaleString()}`;
    return `Get a ${g.target}x combo`;
}
function goalProgress(g) {   // [have, need]
    if (g.kind === 'make') return [made[g.tier], g.count];
    if (g.kind === 'score') return [score, g.target];
    return [maxCombo, g.target];
}
const dailyState = () => Kept.read(DAILY_KEY) || {};
const doneToday = () => dailyState().lastDone === TODAY;

function dailyOnMerge(tier) {
    if (!DAILY) return;
    made[tier]++;
    maxCombo = Math.max(maxCombo, combo);
    dailyCheck();
}

function dailyCheck() {
    if (!DAILY) return;
    updateGoal();
    if (doneToday()) return;
    const [have, need] = goalProgress(GOAL);
    if (have < need) return;
    const st = dailyState();
    st.streak = st.lastDone === YESTERDAY ? (st.streak || 0) + 1 : 1;
    st.lastDone = TODAY;
    st.total = (st.total || 0) + 1;
    Kept.write(DAILY_KEY, st);
    const reward = st.streak % 7 === 0 ? 3 : 1;
    addZaps(reward);
    updateGoal();
    Sound.play('maxMerge', () => { FX.praise(4, true); Haptics.play('maxMerge'); });
    showToast(`Daily Challenge done! +${reward} Zap${reward > 1 ? 's' : ''}`);
    emitGame('daily', st.streak);
}

function updateGoal() {
    const box = document.getElementById('goal');
    if (doneToday()) {
        const streak = dailyState().streak || 1;
        box.classList.add('done');
        document.getElementById('goal-text').textContent = 'Done!';
        document.getElementById('goal-progress').textContent = streak > 1 ? `${streak} days in a row` : 'Come back tomorrow';
    } else {
        const [have, need] = goalProgress(GOAL);
        document.getElementById('goal-text').textContent = goalText(GOAL);
        document.getElementById('goal-progress').textContent = GOAL.kind === 'score' ? `${short(Math.min(have, need))}/${short(need)}` : `${Math.min(have, need)}/${need}`;
    }
}

function initDaily() {
    if (!GAME.daily) return;
    if (DAILY) {
        document.getElementById('best-box').style.display = 'none';
        document.getElementById('goal').style.display = '';
        const exit = document.getElementById('btn-exit-daily');
        exit.style.display = '';
        exit.addEventListener('click', () => { saveGame(); goHome(); });
        updateGoal();
    } else {
        const btn = document.getElementById('btn-daily');
        if (!GAME.menu) btn.style.display = '';   // with the home menu, the Daily Challenge is opened from there
        btn.classList.toggle('done', doneToday());
        btn.addEventListener('click', () => { saveGame(); location.href = location.pathname + '?daily'; });
    }
}

// --- ZAP BOOSTER ---
// Lightning that strikes one gem you choose and clears it away (GAME.boosters). You start with 2, earn
// more from the Daily Challenge, and in the Android app can watch an ad for one when you run out.
const ZAP_KEY = `${GAME.id}.zaps`;
const zapBtn = document.getElementById('btn-zap');
let zaps = 2;
try { const v = localStorage.getItem(ZAP_KEY); if (v !== null) zaps = Math.max(0, parseInt(v, 10) || 0); } catch (e) {}
let zapArmed = false;

function storeZaps() { try { localStorage.setItem(ZAP_KEY, zaps); } catch (e) {} }
function addZaps(n) { zaps = Math.min(99, zaps + n); storeZaps(); zapUI(); }
function zapUI() {
    zapBtn.classList.toggle('armed', zapArmed);
    zapBtn.classList.toggle('empty', zaps === 0);
    document.getElementById('zap-count').textContent = zaps > 0 ? zaps : (Ads.rewardedReady() ? 'AD' : '0');
}
function setZapArmed(on) {
    if (on && !pickable(ZAPS_MORE).length) { showToast('Drop a gem first'); return; }
    zapArmed = on;
    if (on && starArmed) setStarArmed(false);
    zapUI();
    if (on) showToast(MINE ? 'Tap a gem or a crate to zap it' : 'Tap a gem to zap it');
}

zapBtn.addEventListener('click', () => {
    if (isGameOver || Ads.isShowing()) return;
    Sound.play('tap');
    if (zapArmed) { setZapArmed(false); return; }
    if (zaps > 0) { setZapArmed(true); return; }
    if (Ads.rewardedReady()) Ads.showRewarded(watched => { if (watched) { addZaps(1); setZapArmed(true); } });
    else showToast(GAME.daily ? 'Finish the Daily Challenge for more Zaps' : 'No Zaps left');
});

// what a booster can pick (withCrates: a Gem Mine crate and a cinder too). With nothing there it is not armed: every tap
// would ask for a gem that is not in the jar, and none could be dropped.
const pickable = withCrates => Composite.allBodies(engine.world).filter(b => (b.tier !== undefined || (withCrates && (b.crate || b.cinder))) && !b.isMerging);
const ZAPS_MORE = !!MINE || !!CLASH || !!LAVA;
// the gem under the finger (or the nearest one within a finger's width) for a booster
function gemAt(e, withCrates) {
    const rect = board.getBoundingClientRect();
    const p = { x: (e.clientX - rect.left) * (GAME_WIDTH / rect.width), y: (e.clientY - rect.top) * (GAME_HEIGHT / rect.height) };
    const items = pickable(withCrates);
    let target = Matter.Query.point(items, p)[0];
    if (!target) {
        let nearest = 24;
        for (const b of items) {
            const gap = Math.hypot(b.position.x - p.x, b.position.y - p.y) - (b.crate ? 30 : b.cinder ? b.circleRadius : TIERS[b.tier]);
            if (gap < nearest) { nearest = gap; target = b; }
        }
    }
    return target || null;
}

// a tap on the board while the Zap is armed (in the Gem Mine, a crate can be zapped: it breaks)
function zapAt(e) {
    const target = gemAt(e, ZAPS_MORE);
    if (!target && !pickable(ZAPS_MORE).length) { setZapArmed(false); showToast('Drop a gem first'); return; }
    if (!target) { showToast(MINE ? 'Tap a gem or a crate to zap it' : CLASH || LAVA ? 'Tap a gem or a cinder to zap it' : 'Tap a gem to zap it'); return; }
    if (target.crate) {
        FX.zap(target.position.x, target.position.y, 30);
        Mine.breakCrate(target);
    } else if (target.cinder) {   // (FIRE AND STONE: lightning breaks a cinder)
        FX.zap(target.position.x, target.position.y, target.circleRadius);
        breakCinder(target, false);
    } else {
        FX.zap(target.position.x, target.position.y, TIERS[target.tier]);
        Composite.remove(engine.world, target);
    }
    Sound.play('pop', Math.max(6, target.tier | 0));
    Sound.play('combo', 6);
    Haptics.play('merge', 9, 0);
    zaps--;
    storeZaps();
    setZapArmed(false);
    saveGame();
    emitGame('booster', 'zap');
}

function initZap() {
    if (!GAME.boosters) return;
    zapBtn.style.display = '';
    zapUI();
    setInterval(() => { zapUI(); starUI(); undoUI(); }, 2000);   // the "AD" badge follows whether a rewarded ad is ready
}

// --- STAR BOOSTER ---
// Lifts one gem you choose to the next level (not the best gem, which has nowhere to go). It opens at a
// level (meta.js calls setStarOpen); Stars come from levels and quests, or an ad in the Android app.
// A lifted gem doesn't count toward gem sets or the Daily Challenge: only merges do.
const STAR_KEY = `${GAME.id}.stars`;
const starBtn = document.getElementById('btn-star');
let stars = 0;
try { const v = localStorage.getItem(STAR_KEY); if (v !== null) stars = Math.max(0, parseInt(v, 10) || 0); } catch (e) {}
let starArmed = false;

function storeStars() { try { localStorage.setItem(STAR_KEY, stars); } catch (e) {} }
function addStars(n) { stars = Math.min(99, stars + n); storeStars(); starUI(); }
function starUI() {
    starBtn.classList.toggle('armed', starArmed);
    starBtn.classList.toggle('empty', stars === 0);
    document.getElementById('star-count').textContent = stars > 0 ? stars : (Ads.rewardedReady() ? 'AD' : '0');
}
function setStarArmed(on) {
    if (on && !pickable().length) { showToast('Drop a gem first'); return; }
    starArmed = on;
    if (on && zapArmed) setZapArmed(false);
    starUI();
    if (on) showToast('Tap a gem to make it better');
}
function setStarOpen(on) { starBtn.style.display = on && GAME.boosters ? '' : 'none'; starUI(); trayLayout(); }

starBtn.addEventListener('click', () => {
    if (isGameOver || Ads.isShowing()) return;
    Sound.play('tap');
    if (starArmed) { setStarArmed(false); return; }
    if (stars > 0) { setStarArmed(true); return; }
    if (Ads.rewardedReady()) Ads.showRewarded(watched => { if (watched) { addStars(1); setStarArmed(true); } });
    else showToast('Level up and finish quests for Stars');
});

function starAt(e) {
    const target = gemAt(e);
    if (!target && !pickable().length) { setStarArmed(false); showToast('Drop a gem first'); return; }
    if (!target) { showToast('Tap a gem to make it better'); return; }
    if (target.rainbow) { showToast('Put a gem on it: it joins any'); return; }
    if (target.tier >= TIERS.length - 1) { showToast('That one is already the best'); return; }
    const { x, y } = target.position, tier = target.tier + 1;
    Composite.remove(engine.world, target);
    const lifted = spawnItem(x, y, tier, true);
    lifted.isDropping = false;
    FX.merge(x, y, TIERS[tier], 0);
    Sound.play('star', 2);
    Sound.play('pop', tier);
    Haptics.play('praise', 2);
    stars--;
    storeStars();
    setStarArmed(false);
    saveGame();
    emitGame('booster', 'star');
}

// --- UNDO BOOSTER ---
// Takes back the last drop: the jar, the score and the gem in hand go back to the moment before it. (What the
// drop already earned in XP, quests and gem sets stays.) It opens at a level (meta.js calls setUndoOpen); you
// start with one, more come from the Lucky Wheel and the Daily Gift, or an ad in the Android app. Not in Gem
// Rush (the clock is the game) or in a Gem Mine stage (which has its own "+5 drops").
const UNDO_KEY = `${GAME.id}.undos`;
const undoBtn = document.getElementById('btn-undo');
const UNDO_HERE = !!GAME.boosters && !RUSH && !MINE;
let undos = 1;
try { const v = localStorage.getItem(UNDO_KEY); if (v !== null) undos = Math.max(0, parseInt(v, 10) || 0); } catch (e) {}
let lastDrop = null;   // the game just before the last drop (snapshot), or null when there is nothing to undo

function storeUndos() { try { localStorage.setItem(UNDO_KEY, undos); } catch (e) {} }
function addUndos(n) { undos = Math.min(99, undos + n); storeUndos(); undoUI(); }
function undoUI() {
    undoBtn.classList.toggle('empty', undos === 0 || !lastDrop);
    document.getElementById('undo-count').textContent = undos > 0 ? undos : (Ads.rewardedReady() ? 'AD' : '0');
}
function setUndoOpen(on) {
    undoBtn.style.display = on && UNDO_HERE ? '' : 'none';
    undoUI();
    trayLayout();
}
// with both the Star and the Undo there, the Undo sits beside the Star and NEXT moves over to make room
function trayLayout() {
    const shown = el => el.style.display !== 'none';
    document.querySelector('.tray').classList.toggle('three', shown(undoBtn) && shown(starBtn));
}

function snapshot() {
    const jar = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);
    return {
        items: jar.map(b => ({
            tier: b.tier, rainbow: !!b.rainbow, x: b.position.x, y: b.position.y, angle: b.angle,
            vx: b.velocity.x, vy: b.velocity.y, spin: b.angularVelocity, dropping: !!b.isDropping, size: b.isGrowing ? b.currentRadius : 0, heat: b.heat || 0 })),
        score, bestScore, isNewBest, combo, dropsWithoutMerge, current: currentTier, next: nextTier, mate: currentMate, nextMate, heat, bomb,
        fever, feverFrom, rainbow: { ...rainbow },
        swirl: [swirlMerges, swirlTop], orbits: SWIRL ? swirlKeep(jar) : null, timer: dangerTimer, tune: inTune, lava: [lavaAsk, lavaDrops, lavaY, eruptIn], lavaHigh: [lavaWant, lavaY],
        cinders: CLASH || LAVA ? cinders().map(c => ({ x: c.position.x, y: c.position.y, r: c.circleRadius, angle: c.angle, vx: c.velocity.x, vy: c.velocity.y })) : [],
        daily: DAILY ? { rng: dropRandom.getState(), made: made.slice(), maxCombo } : null
    };
}

function undoLastDrop() {
    const s = lastDrop;
    if (!s || isGameOver) return;
    lastDrop = null;
    Composite.allBodies(engine.world).filter(b => b.tier !== undefined || b.bomb || b.cinder).forEach(b => { b.gone = true; Composite.remove(engine.world, b); });
    for (const c of s.cinders) Body.setVelocity(makeCinder(c.x, c.y, c.r, c.angle), { x: c.vx, y: c.vy });   // (FIRE AND STONE: the cinders as they were)
    const back = s.items.map(it => {
        const body = it.rainbow ? spawnRainbow(it.x, it.y) : spawnItem(it.x, it.y, it.tier, false);
        if (!BLOCKS) { Body.setAngle(body, it.angle); Body.setAngularVelocity(body, it.spin); }
        Body.setVelocity(body, { x: it.vx, y: it.vy });
        body.isDropping = it.dropping;
        growFrom(body, it.size);
        body.old = !it.dropping;   // (WIRES: a gem put back in the pile sends no spark)
        if (it.heat) body.heat = it.heat;
        return body;
    });
    if (SWIRL) swirlBack(back, s.orbits);   // (THE SWIRL: who circles whom, and who was coming together)
    score = shownScore = s.score;
    scoreEl.textContent = inWords(score);
    bestScore = s.bestScore;
    isNewBest = s.isNewBest;
    try { localStorage.setItem(BEST_KEY, bestScore); } catch (e) {}
    bestEl.textContent = inWords(Math.max(startBest, score));
    if (score <= startBest) { tickScore.crowned = false; document.getElementById('best-box').classList.remove('new-best'); }
    combo = s.combo;
    dropsWithoutMerge = s.dropsWithoutMerge;
    currentTier = s.current;
    nextTier = s.next;
    currentMate = s.mate;
    nextMate = s.nextMate;
    Object.assign(rainbow, s.rainbow);
    feverFrom = s.feverFrom;
    setFever(s.fever);
    [swirlMerges, swirlTop] = s.swirl;   // (THE SWIRL: the pattern and the kinds that are dropped go back too)
    if (BEAT) setTune(s.tune);           // (THE BEAT: and whether the jar was in tune)
    if (LAVA) { [lavaAsk, lavaDrops, lavaY, eruptIn] = s.lava; lavaFloor(); lavaUI(false); }   // (THE VOLCANO: its lava, and what it asked for)
    if (HEAT) { [lavaWant, lavaY] = s.lavaHigh; melting.length = 0; lavaFloor(); }             // (THE HEAT: the lava as high as it was; what melted is back)
    if (s.daily) {   // the Daily Challenge: the same drops come again, and what this drop made is taken back
        dropRandom.setState(s.daily.rng);
        s.daily.made.forEach((n, t) => { made[t] = n; });
        maxCombo = s.daily.maxCombo;
        updateGoal();
    }
    if (ERUPT) { heat = s.heat || 0; bomb = s.bomb || 0; heatUI(); }   // (a lava bomb the drop earned or set off is taken back too)
    call = null;                                                  // (and the pets are not called to it any more)
    dangerTimer = SWIRL ? s.timer | 0 : 0;                        // (THE SWIRL: its countdown as it was then; elsewhere the line's starts again)
    dropX = clampX(dropX, currentTier);
    updateUI();
    undoUI();
    Sound.play('star', 0);
    Haptics.play('praise', 1);
    showToast('Drop taken back');
    saveGame();
    emitGame('booster', 'undo');
}

undoBtn.addEventListener('click', () => {
    if (isGameOver || Ads.isShowing()) return;
    Sound.play('tap');
    if (!lastDrop) { showToast('Drop a gem first: Undo takes it back'); return; }
    if (undos > 0) { undos--; storeUndos(); undoLastDrop(); return; }
    if (Ads.rewardedReady()) Ads.showRewarded(watched => { if (watched) undoLastDrop(); });
    else showToast('Spin the Lucky Wheel for more Undos');
});

// --- GEM SETS ---
// The next locked set (if its art is in the game) opens when enough of the gems it asks for have been made:
// GAME.unlocks[k] lists [level, how many] for the k-th set after the first. Every game counts, daily ones too.
// The Gems screen (Settings > Gems) and the game-over panel show what to make as pictures of the gems, with counts.
const nextSetIndex = () => (!UNLOCK.all && UNLOCK.opened + 1 < SKINS.length && GAME.unlocks && GAME.unlocks[UNLOCK.opened]) ? UNLOCK.opened + 1 : -1;
const needsFor = i => (GAME.unlocks && GAME.unlocks[i - 1]) || [];

function countForNextSet(tier) {
    const next = nextSetIndex();
    if (next < 0) return;
    const needs = needsFor(next);
    if (!needs.some(([t]) => t === tier)) return;
    UNLOCK.made[tier] = (UNLOCK.made[tier] | 0) + 1;
    const done = needs.every(([t, n]) => (UNLOCK.made[t] | 0) >= n);
    if (done) { UNLOCK.opened++; UNLOCK.made = []; }
    try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(UNLOCK)); } catch (e) {}
    if (done) {
        Sound.play('maxMerge', () => { FX.praise(4, true); Haptics.play('maxMerge'); });
        showToast(`New gems unlocked: ${SKINS[next].name}!`);
    }
}

// the gems to make, as pictures (in the look in use) with how many so far; or, for a set that opens in the
// Gem Mine, the pickaxe and the stars so far
function needChips(i, counting) {
    const row = document.createElement('div');
    row.className = 'need' + (counting || SKINS[i].mineStars || SKINS[i].level ? '' : ' later');
    if (SKINS[i].mineStars) {
        const chip = document.createElement('span');
        for (const src of ['assets/mine/icon_pickaxe.webp', 'assets/ui/icon_star.webp']) { const im = document.createElement('img'); im.src = src; im.alt = ''; chip.append(im); }
        chip.append(`${Math.min(Mine.totalStars(), SKINS[i].mineStars)}/${SKINS[i].mineStars}`);
        row.append(chip);
        return row;
    }
    if (SKINS[i].level) {   // (a set that opens with a level: the level so far and the one it asks for)
        const chip = document.createElement('span');
        chip.append(`Level ${Math.min(Math.max(1, playerLevel()), SKINS[i].level)}/${SKINS[i].level}`);
        row.append(chip);
        return row;
    }
    for (const [t, n] of needsFor(i)) {
        const chip = document.createElement('span');
        const im = document.createElement('img');
        im.src = SPRITES[t];
        im.alt = '';
        chip.append(im, `${counting ? Math.min(UNLOCK.made[t] | 0, n) : 0}/${n}`);
        row.append(chip);
    }
    return row;
}

const collection = document.getElementById('collection');
function renderSets() {
    const list = document.getElementById('sets');
    list.innerHTML = '';
    const next = nextSetIndex();
    SKINS.forEach((sk, i) => {
        const open = skinOpen(i), inUse = sk === SKIN;
        const card = document.createElement('div');
        card.className = 'set-card' + (open ? '' : ' locked') + (inUse ? ' in-use' : '');
        const head = document.createElement('div');
        head.className = 'set-head';
        const name = document.createElement('b');
        name.textContent = sk.name;
        const state = document.createElement('span');
        state.textContent = inUse ? 'In use' : '';
        head.append(name, state);
        const gems = document.createElement('div');
        gems.className = 'set-gems';
        MODES[sk.id].sprites.forEach(src => { const im = document.createElement('img'); im.src = src; im.alt = ''; gems.append(im); });
        card.append(head, gems);
        const notes = [sk.float && '⬆ Zero gravity: drop them from the bottom and they float up', sk.pull && 'alike gems pull each other in',
            sk.water && '🌊 Under water (not in the Gem Mine): the small gems float, the big ones sink',
            sk.wave && '💎 Blast (not in the Gem Mine): every merge goes off and throws the gems around it into the air, a bigger gem further',
            sk.rubber && '🏀 Rubber (not in the Gem Mine): everything bounces a few times before it lies still',
            sk.blocks && '🧱 Blocks (not in the Gem Mine): square blocks that fall straight down and never roll',
            sk.glitch && '👾 Glitch (not in the Gem Mine): at every merge a gem vanishes and comes back somewhere else, at random',
            sk.swirl && '🌀 The swirl (not in the Gem Mine): a round jar that holds 12, each one circling a bigger one; merge to make room; every merge changes the orbits; small ones first',
            sk.wires && '⚡ Wired (not in the Gem Mine): a gem that lands sends a spark through the gems it touches to its like, and the two merge',
            sk.beat && '🎵 The beat (not in the Gem Mine): on every beat alike gems hop together if you let go on the beat (and its merge counts double), apart if you let go off it',
            sk.twins && (sk.twins.same ? '♛ Royal twins (not in the Gem Mine): every gem falls as a pair, mirrored left and right'
                : '♛ Royal pairs (not in the Gem Mine): two different jewels fall at once, mirrored left and right'),
            sk.erupt && '🌋 Merges heat the volcano (not in the Gem Mine): when it is full you get a lava bomb that burns the small gems around where it lands',
            sk.heat && '🌋 Heat (not in the Gem Mine): the nearer the lava, the hotter; a bigger stone stands more heat; one left in too much melts, and the lava rises',
            sk.lava && '🌋 Feed the volcano (not in the Gem Mine): its lava rises with every drop; make the stone it asks for and the lava sinks and the cinders crumble; too late, and it erupts',
            sk.clash && '🌋 Fire and stone (not in the Gem Mine): a stone let go onto one 5 or more levels bigger burns up with it and leaves a cinder; only a big gem made beside a cinder breaks it',
            sk.call && '🐾 The same pets hop to your finger: hold it down to call them, or just drop'].filter(Boolean);
        if (notes.length) {
            const note = document.createElement('div');
            note.className = 'set-note';
            note.textContent = notes.join(', ');
            card.append(note);
        }
        if (!open) card.append(needChips(i, i === next));
        if (open && !inUse) {
            const use = document.createElement('button');
            use.className = 'pill small green';
            use.textContent = 'Use';
            use.addEventListener('click', () => {
                try { localStorage.setItem(`${GAME.id}.skin`, sk.id); } catch (e) {}
                saveGame();
                goTo(location.href);
            });
            card.append(use);
        }
        list.append(card);
    });
    if (window.Book && Book.on) Book.shelves(list);   // (how many of each set's gems were found, and the way to their page)
}
function initSkins() {
    if (SKINS.length < 2) return;
    const btn = document.getElementById('btn-gems');
    btn.style.display = '';
    btn.addEventListener('click', () => { settings.classList.remove('show'); renderSets(); collection.dataset.from = 'settings'; collection.classList.add('show'); });
    // back to where it was opened from: the settings, or the home menu (meta.js)
    document.getElementById('btn-close-collection').addEventListener('click', () => {
        collection.classList.remove('show');
        if (collection.dataset.from !== 'menu') settings.classList.add('show');
    });
}

// back to the main game (meta.js replaces this with the home menu)
function goHome() { goTo(location.pathname); }

// short message over the board (a longer one stays longer: time to read it)
const toastEl = document.getElementById('toast');
let toastUntil = 0;   // when the one that is up will be gone (performance.now())
function showToast(text) {
    const secs = Math.min(4.2, Math.max(2.4, 0.9 + text.length * 0.05));
    toastUntil = performance.now() + secs * 1000;
    toastEl.textContent = text;
    toastEl.style.setProperty('--toast-time', `${secs.toFixed(1)}s`);
    toastEl.classList.remove('show');
    // a text of two lines leaves its box as wide as the jar: made as narrow as its longer line (this also restarts the animation)
    toastEl.style.width = '';
    const lines = document.createRange();
    lines.selectNodeContents(toastEl);
    const spare = toastEl.offsetWidth - lines.getBoundingClientRect().width;
    if (spare > 40) toastEl.style.width = `${Math.ceil(toastEl.offsetWidth - spare + 2 * parseFloat(getComputedStyle(toastEl).paddingLeft)) + 2}px`;
    void toastEl.offsetWidth;
    toastEl.classList.add('show');
}
function hideToast() { toastUntil = 0; toastEl.classList.remove('show'); toastEl.style.removeProperty('--toast-time'); toastEl.style.width = ''; }   // (what it says is no longer true)

// the unlock link was used: show the Collection with every set open (or say they're closed again)
if (UNLOCK_LINK && SKINS.length > 1) window.addEventListener('load', () => setTimeout(() => {
    const tile = document.getElementById('tile-gems');
    if (UNLOCK_LINK === 'all') {
        if (window.Meta && Meta.menuOpen && tile) tile.click();
        else { renderSets(); collection.dataset.from = 'settings'; collection.classList.add('show'); }
    }
    const say = UNLOCK_LINK === 'all' ? 'Every gem set is open' : 'Gem sets: back to the ones you earned';
    if (window.Meta && Meta.menuOpen && Meta.showToastMenu) Meta.showToastMenu(say); else showToast(say);
}, 300));

bestEl.textContent = inWords(bestScore);
try { loadGame(); } catch (e) { console.warn('The saved game could not be read', e); newGame(); }   // (whatever is wrong with it: the game starts)
initDaily();
initZap();
initSkins();
window.addEventListener('resize', updateUI);
updateUI();
tickScore();
window.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => document.documentElement.classList.remove('veiled')));   // (RESTART: goTo)
