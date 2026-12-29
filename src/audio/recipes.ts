/**
 * Every sound effect as a synth recipe — the spec's § 9 Sound table in code. Nothing here is a
 * sample: each recipe is a handful of oscillator or noise voices, rendered by `synth.ts`.
 *
 * The mood follows the art direction, "painted sky, crisp clockwork": brassy tones, wooden and
 * metal clicks, glass for the Echo.
 */
import type { Voice } from './synth.ts'

/** Equal-tempered pitch of a MIDI note, A4 = 69 = 440 Hz. */
export function hz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/** The 17 sound events level 1-1 can raise. */
export const GAME_EVENTS = [
  'jump',
  'land',
  'echo-place',
  'echo-expire',
  'echo-refuse',
  'stomp',
  'block',
  'mushroom-appear',
  'mushroom-collect',
  'shell-kick',
  'power-down',
  'death',
  'checkpoint',
  'goal',
  'ui-open',
  'ui-close',
  'ui-tick',
] as const

/**
 * The world-1 entities' own sounds (spec § 9 Sound, "Arrive with their action"). The Echo switch
 * reuses the existing `switch` recipe; every other event owns a recipe of the same name.
 */
export const WORLD1_EVENTS = [
  'spike-beetle',
  'gust-wing',
  'chaser-bot',
  'nimbus',
  'piston',
  'piston-warn',
  'windmill',
  'echo-door',
  'echo-switch',
] as const

/** The Clockwork Baron's own sounds (spec § 9): the hit, the telegraph and the collapse. */
export const BARON_EVENTS = ['baron-hit', 'baron-telegraph', 'baron-defeat'] as const

/**
 * The Clockwork Baron's FISTS. Round 1: the hit, the two wrong landings, the fist, the lamp, the entrance.
 * Round 2: the clap, the fists stuck on the Echo and coming loose. Round 3: his steps, the trip and the
 * wall. The change between rounds. The fall: the fists drop, his works go off, he
 * winds down, the hat falls.
 */
export const FISTS_EVENTS = [
  'fists-hit',
  'fists-clang',
  'fists-clonk',
  'fists-fist-up',
  'fists-slam',
  'fists-lamp-on',
  'fists-entrance',
  'fists-defeat',
  'fists-clap',
  'fists-stuck',
  'fists-loose',
  'fists-step',
  'fists-trip',
  'fists-wall',
  'fists-change',
  'fists-drop',
  'fists-hat-fall',
  'fists-win',
] as const

/**
 * The Ferrier, World 2's ferry: his whistle in the entrance. The crate on its chain and its landing, the hatch
 * rattling and the barrel rolling. The boiler bursting under a stomp, and more softly under the last one, which
 * leaves the win its fanfare. Casting off in round 3. The ending: the sandbank, the cap, the white flag.
 */
export const FERRY_EVENTS = [
  'ferry-toot',
  'ferry-crate-warn',
  'ferry-crate-crash',
  'ferry-barrel-warn',
  'ferry-barrel-roll',
  'ferry-burst',
  'ferry-beaten',
  'ferry-cast-off',
  'ferry-aground',
  'ferry-cap',
  'ferry-flag',
] as const

/**
 * The Stormwright, World 4's ox. Round 3's stare and haul, the sign that the wind turns under Pip; the lever's
 * usual swing, which comes every 2.5 s and stays quiet; a box struck, and a lid that was shut. Round 2's blades
 * and belts. The ending: the lever snaps, the fans run down, the lamps go out, the morning, a yawn, a snore. The
 * fans' turn, his hands before round 3, and a snort for the entrance, which nothing plays yet.
 */
export const OX_EVENTS = [
  'ox-stare',
  'ox-haul',
  'ox-creak',
  'ox-clunk',
  'ox-hit',
  'ox-clang',
  'ox-blade-warn',
  'ox-blade-out',
  'ox-blade-in',
  'ox-belts',
  'ox-snap',
  'ox-rundown',
  'ox-lamps-out',
  'ox-morning',
  'ox-yawn',
  'ox-snore',
  'ox-fans-down',
  'ox-fans-up',
  'ox-spit',
  'ox-grip',
  'ox-wake',
] as const

/** World 3's own sounds: the trip back to the ghost, and a glow well losing its coin. */
export const WORLD3_EVENTS = ['warp', 'well-wake'] as const

/** A glow seed's own two sounds: its taking, and the gate that wears its picture opening for it. */
export const SEED_EVENTS = ['seed-taken', 'seed-gate'] as const

/**
 * World 3's clocks, in a room whose kit asks for them (`PrismKit`): a switch door's clock and its last half
 * second, the door shutting, a Glow-Bat flying into rock, and a sweeping slab turning at its stop. A door that
 * opens plays the `echo-door` every door has.
 */
export const CLOCK_EVENTS = ['clock-tick', 'clock-last', 'door-shut', 'bat-crash', 'slab-turn'] as const

/**
 * 3-3's creatures and gates, in a room whose kit asks for them (`PrismKit`): a Mirror-Slime's warning, leap and
 * landing, a plate going down and coming up, and the gate it holds opening and shutting. The plate's low note and
 * the opening gate's chord above it are one sound when they come together.
 */
export const REFLECTION_EVENTS = ['slime-warn', 'slime-leap', 'slime-land', 'plate-down', 'plate-up', 'gate-open', 'gate-shut'] as const

/** 3-4: its bats set off, set out for home and are back; the wall has gone over the ghost; the last door opens, and the sun comes up. */
export const CATHEDRAL_EVENTS = ['bats-leave', 'bats-wake', 'bats-home', 'slab-pass', 'sun-door', 'sun-rise'] as const

/** Brasswater Harbour: the Crate-Crab's snap, the Hook-Gull's dive, a bell buoy, and a landing in the shallows. */
export const HARBOUR_EVENTS = ['crate-crab-snap', 'hook-gull-dive', 'buoy', 'splash'] as const

/** A guarded way's own sound: the moment its chevrons light up. */
export const WAY_EVENTS = ['way-clear'] as const

/** World 5's own sounds: the Royal Beetle's spikes pushing out with a click, his back bumping a switch too high for him, and a pendulum bob passing through an airborne Pip with nothing taking hold. */
export const WORLD5_EVENTS = ['royal-beetle-spikes', 'switch-bump', 'bob-pass'] as const

/**
 * The Clockmaker's room 4 (the bellows duct): the higher beat tick at 0, 60 and 120; the deep boom
 * when a blow lands at 42, 102 and 162; and the wind heard alone through the calm.
 */
export const CLOCKMAKER_EVENTS = ['clockmaker-tick', 'clockmaker-blow', 'clockmaker-wind'] as const

/** The ghost lamp: taking the ghost (short, upward) and its coming home (soft, two notes down). */
export const LAMP_EVENTS = ['lamp-take', 'lamp-home'] as const

/**
 * World 4's machines, in the Tempest Works: a saw's warning before its blade comes out, a belt starting to
 * carry, a fan starting to blow, an updraft starting to lift, a Spark-Eel's warning before its shock, and the
 * thunder of 4-4's storm.
 */
export const WORLD4_EVENTS = ['saw-warn', 'belt-run', 'fan-blow', 'updraft-rise', 'eel-warn', 'thunder'] as const

/** 2-4's ships' whistle: as she gets ready to leave, and as she casts off. */
export const SHIP_EVENTS = ['ship-whistle'] as const

/** A Relic Coin taken: the short two-note pick-up chime. */
export const RELIC_EVENTS = ['coin'] as const

/** The secret switch touched: a short golden chime of its own, heard with or without the message. */
export const SECRET_EVENTS = ['secret-found'] as const

export type SoundEvent =
  | (typeof GAME_EVENTS)[number]
  | (typeof WORLD1_EVENTS)[number]
  | (typeof BARON_EVENTS)[number]
  | (typeof FISTS_EVENTS)[number]
  | (typeof FERRY_EVENTS)[number]
  | (typeof OX_EVENTS)[number]
  | (typeof WORLD3_EVENTS)[number]
  | (typeof SEED_EVENTS)[number]
  | (typeof CLOCK_EVENTS)[number]
  | (typeof REFLECTION_EVENTS)[number]
  | (typeof CATHEDRAL_EVENTS)[number]
  | (typeof HARBOUR_EVENTS)[number]
  | (typeof WAY_EVENTS)[number]
  | (typeof WORLD5_EVENTS)[number]
  | (typeof CLOCKMAKER_EVENTS)[number]
  | (typeof LAMP_EVENTS)[number]
  | (typeof WORLD4_EVENTS)[number]
  | (typeof SHIP_EVENTS)[number]
  | (typeof RELIC_EVENTS)[number]
  | (typeof SECRET_EVENTS)[number]

/** Recipes for actions not in 1-1 yet. They are rendered and unit-tested now, and fire once built. */
export const LATER_RECIPES = ['spin', 'switch'] as const

/** Every event except the Echo switch, which plays the shared `switch` recipe rather than its own. */
type OwnRecipe = Exclude<SoundEvent, 'echo-switch'>

export type RecipeId = OwnRecipe | (typeof LATER_RECIPES)[number]

/** Which recipe each event plays. One recipe per event — a test holds it injective. */
export const EVENT_RECIPE: Readonly<Record<SoundEvent, RecipeId>> = {
  jump: 'jump',
  land: 'land',
  'echo-place': 'echo-place',
  'echo-expire': 'echo-expire',
  'echo-refuse': 'echo-refuse',
  stomp: 'stomp',
  block: 'block',
  'mushroom-appear': 'mushroom-appear',
  'mushroom-collect': 'mushroom-collect',
  'shell-kick': 'shell-kick',
  'power-down': 'power-down',
  death: 'death',
  checkpoint: 'checkpoint',
  goal: 'goal',
  'ui-open': 'ui-open',
  'ui-close': 'ui-close',
  'ui-tick': 'ui-tick',
  'spike-beetle': 'spike-beetle',
  'gust-wing': 'gust-wing',
  'chaser-bot': 'chaser-bot',
  nimbus: 'nimbus',
  piston: 'piston',
  'piston-warn': 'piston-warn',
  windmill: 'windmill',
  'echo-door': 'echo-door',
  'echo-switch': 'switch',
  'baron-hit': 'baron-hit',
  'baron-telegraph': 'baron-telegraph',
  'baron-defeat': 'baron-defeat',
  'fists-hit': 'fists-hit',
  'fists-clang': 'fists-clang',
  'fists-clonk': 'fists-clonk',
  'fists-fist-up': 'fists-fist-up',
  'fists-slam': 'fists-slam',
  'fists-lamp-on': 'fists-lamp-on',
  'fists-entrance': 'fists-entrance',
  'fists-defeat': 'fists-defeat',
  'fists-clap': 'fists-clap',
  'fists-stuck': 'fists-stuck',
  'fists-loose': 'fists-loose',
  'fists-step': 'fists-step',
  'fists-trip': 'fists-trip',
  'fists-wall': 'fists-wall',
  'fists-change': 'fists-change',
  'fists-drop': 'fists-drop',
  'fists-hat-fall': 'fists-hat-fall',
  'fists-win': 'fists-win',
  'ferry-toot': 'ferry-toot',
  'ferry-crate-warn': 'ferry-crate-warn',
  'ferry-crate-crash': 'ferry-crate-crash',
  'ferry-barrel-warn': 'ferry-barrel-warn',
  'ferry-barrel-roll': 'ferry-barrel-roll',
  'ferry-burst': 'ferry-burst',
  'ferry-beaten': 'ferry-beaten',
  'ferry-cast-off': 'ferry-cast-off',
  'ferry-aground': 'ferry-aground',
  'ferry-cap': 'ferry-cap',
  'ferry-flag': 'ferry-flag',
  'ox-stare': 'ox-stare',
  'ox-haul': 'ox-haul',
  'ox-creak': 'ox-creak',
  'ox-clunk': 'ox-clunk',
  'ox-hit': 'ox-hit',
  'ox-clang': 'ox-clang',
  'ox-blade-warn': 'ox-blade-warn',
  'ox-blade-out': 'ox-blade-out',
  'ox-blade-in': 'ox-blade-in',
  'ox-belts': 'ox-belts',
  'ox-snap': 'ox-snap',
  'ox-rundown': 'ox-rundown',
  'ox-lamps-out': 'ox-lamps-out',
  'ox-morning': 'ox-morning',
  'ox-yawn': 'ox-yawn',
  'ox-snore': 'ox-snore',
  'ox-fans-down': 'ox-fans-down',
  'ox-fans-up': 'ox-fans-up',
  'ox-spit': 'ox-spit',
  'ox-grip': 'ox-grip',
  'ox-wake': 'ox-wake',
  warp: 'warp',
  'well-wake': 'well-wake',
  'seed-taken': 'seed-taken',
  'seed-gate': 'seed-gate',
  'clock-tick': 'clock-tick',
  'clock-last': 'clock-last',
  'door-shut': 'door-shut',
  'bat-crash': 'bat-crash',
  'slab-turn': 'slab-turn',
  'slime-warn': 'slime-warn',
  'slime-leap': 'slime-leap',
  'slime-land': 'slime-land',
  'plate-down': 'plate-down',
  'plate-up': 'plate-up',
  'gate-open': 'gate-open',
  'gate-shut': 'gate-shut',
  'bats-leave': 'bats-leave',
  'bats-wake': 'bats-wake',
  'bats-home': 'bats-home',
  'slab-pass': 'slab-pass',
  'sun-door': 'sun-door',
  'sun-rise': 'sun-rise',
  'crate-crab-snap': 'crate-crab-snap',
  'hook-gull-dive': 'hook-gull-dive',
  buoy: 'buoy',
  splash: 'splash',
  'way-clear': 'way-clear',
  'royal-beetle-spikes': 'royal-beetle-spikes',
  'switch-bump': 'switch-bump',
  'bob-pass': 'bob-pass',
  'clockmaker-tick': 'clockmaker-tick',
  'clockmaker-blow': 'clockmaker-blow',
  'clockmaker-wind': 'clockmaker-wind',
  'lamp-take': 'lamp-take',
  'lamp-home': 'lamp-home',
  'saw-warn': 'saw-warn',
  'belt-run': 'belt-run',
  'fan-blow': 'fan-blow',
  'updraft-rise': 'updraft-rise',
  'eel-warn': 'eel-warn',
  thunder: 'thunder',
  'ship-whistle': 'ship-whistle',
  coin: 'coin',
  'secret-found': 'secret-found',
}

/** A brass note: two detuned saws through a low-pass that opens with the envelope. */
function brass(at: number, midi: number, dur: number, gain: number, extra: Partial<Voice> = {}): Voice {
  return {
    wave: 'saw',
    at,
    dur,
    freq: hz(midi),
    gain,
    detune: 7,
    attack: 0.012,
    decay: 0.08,
    sustain: 0.7,
    release: 0.08,
    lowpass: 900,
    lowpassEnv: 2600,
    ...extra,
  }
}

/** A square note with a short pluck envelope. */
function chip(at: number, midi: number, dur: number, gain: number, extra: Partial<Voice> = {}): Voice {
  return {
    wave: 'square',
    at,
    dur,
    freq: hz(midi),
    gain,
    attack: 0.003,
    decay: 0.05,
    sustain: 0.5,
    release: 0.05,
    lowpass: 4000,
    ...extra,
  }
}

export const RECIPES: Readonly<Record<RecipeId, readonly Voice[]>> = {
  // An upward sweep: the spec's jump since the first draft.
  jump: [
    {
      wave: 'square',
      at: 0,
      dur: 0.09,
      freq: 280,
      freqEnd: 620,
      gain: 0.35,
      duty: 0.25,
      decay: 0.05,
      sustain: 0.6,
      release: 0.05,
      lowpass: 3500,
    },
  ],
  // A soft thump with a puff of dust: heard on every landing, so it stays quiet and low.
  land: [
    { wave: 'sine', at: 0, dur: 0.07, freq: 140, freqEnd: 55, gain: 0.5, decay: 0.07, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.04, freq: 0, gain: 0.25, decay: 0.04, sustain: 0, lowpass: 700, seed: 11 },
  ],
  // Glass: three bell partials (G6, D7, G7) ringing out, with a slight upward lift.
  'echo-place': [
    { wave: 'sine', at: 0, dur: 0.38, freq: hz(91), freqEnd: hz(91) * 1.02, gain: 0.3, decay: 0.38, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.25, freq: hz(98), gain: 0.15, decay: 0.25, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.15, freq: hz(103), gain: 0.08, decay: 0.15, sustain: 0 },
  ],
  // The place sound played backwards: a swell from D7 down to G6, then cut.
  'echo-expire': [
    { wave: 'sine', at: 0, dur: 0.25, freq: hz(98), freqEnd: hz(91), gain: 0.25, attack: 0.24, release: 0.03 },
    { wave: 'sine', at: 0, dur: 0.25, freq: hz(86), freqEnd: hz(79), gain: 0.12, attack: 0.24, release: 0.03 },
  ],
  // A fizzle: pitched noise sweeping down over a low buzz.
  'echo-refuse': [
    {
      wave: 'noise',
      at: 0,
      dur: 0.2,
      freq: 2400,
      freqEnd: 300,
      gain: 0.35,
      attack: 0.003,
      decay: 0.2,
      sustain: 0,
      lowpass: 5000,
      seed: 23,
    },
    { wave: 'square', at: 0, dur: 0.15, freq: 110, gain: 0.08, attack: 0.003, decay: 0.15, sustain: 0, lowpass: 900 },
  ],
  // A thud, a puff and a short gear clank: the Gear-Goomba is clockwork.
  stomp: [
    { wave: 'sine', at: 0, dur: 0.13, freq: 170, freqEnd: 48, gain: 0.55, attack: 0.001, decay: 0.13, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.05, freq: 0, gain: 0.3, decay: 0.05, sustain: 0, lowpass: 1400, seed: 5 },
    { wave: 'square', at: 0.005, dur: 0.05, freq: 740, freqEnd: 700, gain: 0.1, decay: 0.05, sustain: 0 },
  ],
  // A wood-and-brass bonk under the head.
  block: [
    { wave: 'triangle', at: 0, dur: 0.14, freq: hz(72), freqEnd: hz(71), gain: 0.45, attack: 0.001, decay: 0.14, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.06, freq: hz(84), gain: 0.2, attack: 0.001, decay: 0.06, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.015, freq: 0, gain: 0.15, decay: 0.015, sustain: 0, lowpass: 3000, seed: 7 },
  ],
  // A bubbly sprout as the Mushroom rises.
  'mushroom-appear': [
    {
      wave: 'triangle',
      at: 0,
      dur: 0.42,
      freq: 220,
      freqEnd: 880,
      gain: 0.3,
      attack: 0.02,
      decay: 0.05,
      sustain: 0.8,
      release: 0.06,
      vibratoRate: 12,
      vibratoDepth: 0.6,
    },
  ],
  // The power-up arpeggio, F major up to F6.
  'mushroom-collect': [
    chip(0, 77, 0.06, 0.25),
    chip(0.06, 81, 0.06, 0.25),
    chip(0.12, 84, 0.06, 0.25),
    chip(0.18, 89, 0.2, 0.25, { release: 0.12 }),
  ],
  // A wooden tok as the shell slides off.
  'shell-kick': [
    { wave: 'square', at: 0, dur: 0.07, freq: 330, freqEnd: 210, gain: 0.35, decay: 0.07, sustain: 0, lowpass: 2500 },
    { wave: 'noise', at: 0, dur: 0.012, freq: 0, gain: 0.2, decay: 0.012, sustain: 0, lowpass: 4000, seed: 13 },
  ],
  // The hurt sound: a downward buzz with a shake in it.
  'power-down': [
    {
      wave: 'saw',
      at: 0,
      dur: 0.38,
      freq: 440,
      freqEnd: 110,
      gain: 0.3,
      attack: 0.005,
      decay: 0.1,
      sustain: 0.7,
      release: 0.05,
      vibratoRate: 16,
      vibratoDepth: 1,
      lowpass: 1800,
    },
  ],
  // A chromatic fall, the last note sliding down a third with vibrato.
  death: [
    chip(0, 72, 0.1, 0.28, { lowpass: 2200 }),
    chip(0.12, 71, 0.1, 0.28, { lowpass: 2200 }),
    chip(0.24, 70, 0.1, 0.28, { lowpass: 2200 }),
    chip(0.36, 69, 0.32, 0.28, {
      freqEnd: hz(65),
      lowpass: 2200,
      sustain: 0.7,
      release: 0.06,
      vibratoRate: 7,
      vibratoDepth: 0.5,
    }),
  ],
  // Brass up a fourth with a bell on top: progress kept.
  checkpoint: [
    brass(0, 72, 0.09, 0.25, { release: 0.04 }),
    brass(0.1, 77, 0.3, 0.25, { release: 0.15 }),
    { wave: 'sine', at: 0.1, dur: 0.4, freq: hz(89), gain: 0.12, decay: 0.4, sustain: 0 },
  ],
  // The fanfare: F A C up into a held F major chord, a kick under it and two music-box sparkles.
  goal: [
    brass(0, 65, 0.1, 0.22),
    brass(0.11, 69, 0.1, 0.22),
    brass(0.22, 72, 0.1, 0.22),
    brass(0.33, 77, 1.0, 0.16, { release: 0.4, vibratoRate: 5.5, vibratoDepth: 0.15, vibratoDelay: 0.2 }),
    brass(0.33, 81, 1.0, 0.13, { release: 0.4, vibratoRate: 5.5, vibratoDepth: 0.15, vibratoDelay: 0.2 }),
    brass(0.33, 84, 1.0, 0.11, { release: 0.4, vibratoRate: 5.5, vibratoDepth: 0.15, vibratoDelay: 0.2 }),
    { wave: 'sine', at: 0.33, dur: 0.15, freq: 110, freqEnd: 45, gain: 0.4, attack: 0.001, decay: 0.15, sustain: 0 },
    { wave: 'sine', at: 0.4, dur: 0.3, freq: hz(96), gain: 0.08, decay: 0.3, sustain: 0 },
    { wave: 'sine', at: 0.5, dur: 0.3, freq: hz(101), gain: 0.08, decay: 0.3, sustain: 0 },
  ],
  // The trip back: a rush of air that rises for the ten frames Pip is under way, and the Echo's glass bell,
  // a fifth fuller, on the frame he is seen to arrive.
  warp: [
    { wave: 'noise', at: 0, dur: 0.18, freq: 700, freqEnd: 5200, gain: 0.28, attack: 0.1, decay: 0.05, sustain: 0.8, release: 0.04, lowpass: 7000, seed: 31 },
    { wave: 'triangle', at: 0, dur: 0.17, freq: hz(62), freqEnd: hz(86), gain: 0.2, attack: 0.02, sustain: 0.9, release: 0.02 },
    { wave: 'sine', at: 0.167, dur: 0.5, freq: hz(86), gain: 0.28, attack: 0.002, decay: 0.5, sustain: 0 },
    { wave: 'sine', at: 0.167, dur: 0.36, freq: hz(93), gain: 0.2, attack: 0.002, decay: 0.36, sustain: 0 },
    { wave: 'sine', at: 0.167, dur: 0.12, freq: 150, freqEnd: 60, gain: 0.35, attack: 0.001, decay: 0.12, sustain: 0 },
  ],
  // The treasure is Pip's: three bright notes up, over a rumble that says the well has noticed.
  'well-wake': [
    chip(0, 79, 0.07, 0.2),
    chip(0.07, 84, 0.07, 0.2),
    chip(0.14, 91, 0.26, 0.2, { release: 0.14 }),
    { wave: 'sine', at: 0.1, dur: 0.54, freq: 46, freqEnd: 74, gain: 0.42, attack: 0.15, sustain: 0.8, release: 0.12, vibratoRate: 9, vibratoDepth: 1 },
    { wave: 'noise', at: 0.12, dur: 0.5, freq: 0, gain: 0.16, attack: 0.2, sustain: 0.7, release: 0.12, lowpass: 320, seed: 37 },
  ],
  // A glow seed taken: a sprout's three soft notes rising a fifth, a leafy shimmer over them — glassy
  // and green, never the gold chip of a Relic Coin and never the well's low rumble.
  'seed-taken': [
    { wave: 'triangle', at: 0, dur: 0.12, freq: hz(74), gain: 0.34, attack: 0.004, decay: 0.1, sustain: 0.25, release: 0.05 },
    { wave: 'triangle', at: 0.07, dur: 0.14, freq: hz(81), gain: 0.32, attack: 0.004, decay: 0.12, sustain: 0.25, release: 0.06 },
    { wave: 'triangle', at: 0.15, dur: 0.3, freq: hz(88), gain: 0.34, attack: 0.004, decay: 0.28, sustain: 0, release: 0.12 },
    { wave: 'sine', at: 0.15, dur: 0.28, freq: hz(100), gain: 0.12, attack: 0.003, decay: 0.28, sustain: 0 },
    { wave: 'noise', at: 0.02, dur: 0.3, freq: 4200, freqEnd: 6400, gain: 0.14, attack: 0.05, decay: 0.2, sustain: 0.1, release: 0.08, lowpass: 7000, seed: 61 },
  ],
  // The seed's gate opens: the crystal lock clicks and a bright two-note glass bell climbs with it.
  'seed-gate': [
    { wave: 'square', at: 0, dur: 0.03, freq: 1500, freqEnd: 1100, gain: 0.24, duty: 0.3, decay: 0.03, sustain: 0, lowpass: 5000 },
    { wave: 'sine', at: 0.04, dur: 0.5, freq: hz(84), gain: 0.3, attack: 0.003, decay: 0.5, sustain: 0 },
    { wave: 'sine', at: 0.04, dur: 0.4, freq: hz(91), gain: 0.2, attack: 0.003, decay: 0.4, sustain: 0 },
    { wave: 'triangle', at: 0.04, dur: 0.34, freq: hz(72), freqEnd: hz(84), gain: 0.24, attack: 0.02, sustain: 0.5, release: 0.1 },
    { wave: 'sine', at: 0.12, dur: 0.18, freq: hz(96), gain: 0.12, attack: 0.002, decay: 0.18, sustain: 0 },
  ],
  // A door's clock: a wooden tock with a small brass ring in it, twice a second.
  'clock-tick': [
    { wave: 'triangle', at: 0, dur: 0.06, freq: 1050, freqEnd: 820, gain: 0.42, attack: 0.001, decay: 0.06, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.012, freq: 0, gain: 0.2, attack: 0.001, decay: 0.012, sustain: 0, lowpass: 3200, seed: 71 },
    { wave: 'sine', at: 0.004, dur: 0.05, freq: 2100, gain: 0.08, attack: 0.001, decay: 0.05, sustain: 0 },
  ],
  // The last of its time: the same clock struck on the bell, high and short.
  'clock-last': [
    { wave: 'square', at: 0, dur: 0.09, freq: hz(93), gain: 0.2, duty: 0.3, attack: 0.001, decay: 0.09, sustain: 0, lowpass: 6000 },
    { wave: 'sine', at: 0, dur: 0.11, freq: hz(100), gain: 0.18, attack: 0.001, decay: 0.11, sustain: 0 },
  ],
  // The shutter's leaves meet: a brass clap, the seal's click, and the weight behind them.
  'door-shut': [
    { wave: 'noise', at: 0, dur: 0.05, freq: 2600, freqEnd: 900, gain: 0.32, attack: 0.001, decay: 0.05, sustain: 0, lowpass: 5200, seed: 73 },
    { wave: 'square', at: 0, dur: 0.16, freq: 330, freqEnd: 165, gain: 0.24, duty: 0.4, attack: 0.001, decay: 0.16, sustain: 0, lowpass: 1800 },
    { wave: 'sine', at: 0.01, dur: 0.26, freq: 120, freqEnd: 62, gain: 0.46, attack: 0.002, decay: 0.26, sustain: 0 },
  ],
  // A Glow-Bat flies into crystal: the wall rings, the bat squeaks.
  'bat-crash': [
    { wave: 'noise', at: 0, dur: 0.08, freq: 3800, freqEnd: 1200, gain: 0.34, attack: 0.001, decay: 0.08, sustain: 0, lowpass: 7000, seed: 79 },
    { wave: 'sine', at: 0, dur: 0.42, freq: hz(76), gain: 0.24, attack: 0.001, decay: 0.42, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.3, freq: hz(76) * 2.7, gain: 0.12, attack: 0.001, decay: 0.3, sustain: 0 },
    { wave: 'saw', at: 0.07, dur: 0.2, freq: 1500, freqEnd: 620, gain: 0.14, attack: 0.01, decay: 0.2, sustain: 0, vibratoRate: 26, vibratoDepth: 1.4, lowpass: 4200 },
  ],
  // Tons of crystal come to rest against the stop and set off again: a low knock and a grind.
  'slab-turn': [
    { wave: 'sine', at: 0, dur: 0.34, freq: 78, freqEnd: 40, gain: 0.5, attack: 0.003, decay: 0.34, sustain: 0 },
    { wave: 'noise', at: 0.03, dur: 0.36, freq: 0, gain: 0.2, attack: 0.05, decay: 0.3, sustain: 0, lowpass: 520, seed: 89 },
    { wave: 'square', at: 0, dur: 0.03, freq: 260, freqEnd: 180, gain: 0.14, attack: 0.001, decay: 0.03, sustain: 0, lowpass: 1500 },
  ],
  // A slime about to leap: a wet wobble that climbs, for as long as it crouches.
  'slime-warn': [
    { wave: 'triangle', at: 0, dur: 0.46, freq: 190, freqEnd: 520, gain: 0.4, attack: 0.03, decay: 0.1, sustain: 0.8, release: 0.08, vibratoRate: 15, vibratoDepth: 2.4 },
    { wave: 'sine', at: 0.1, dur: 0.34, freq: 95, freqEnd: 240, gain: 0.26, attack: 0.05, sustain: 0.7, release: 0.08 },
  ],
  // Off it goes: a rubbery twang and the air after it.
  'slime-leap': [
    { wave: 'triangle', at: 0, dur: 0.22, freq: 300, freqEnd: 940, gain: 0.42, attack: 0.002, decay: 0.2, sustain: 0.1, release: 0.05 },
    { wave: 'noise', at: 0.02, dur: 0.28, freq: 900, freqEnd: 3200, gain: 0.16, attack: 0.05, decay: 0.2, sustain: 0.1, release: 0.05, lowpass: 5200, seed: 211 },
  ],
  // Down again: a soft heavy slap that gives way.
  'slime-land': [
    { wave: 'sine', at: 0, dur: 0.2, freq: 210, freqEnd: 62, gain: 0.55, attack: 0.002, decay: 0.2, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.1, freq: 0, gain: 0.3, attack: 0.002, decay: 0.1, sustain: 0, lowpass: 1300, seed: 223 },
    { wave: 'triangle', at: 0.06, dur: 0.14, freq: 150, freqEnd: 330, gain: 0.18, attack: 0.02, decay: 0.12, sustain: 0 },
  ],
  // A plate goes down: a steel catch, and a low G that stays a moment.
  'plate-down': [
    { wave: 'square', at: 0, dur: 0.03, freq: 520, freqEnd: 300, gain: 0.22, duty: 0.3, attack: 0.001, decay: 0.03, sustain: 0, lowpass: 3000 },
    { wave: 'sine', at: 0.01, dur: 0.5, freq: hz(55), gain: 0.42, attack: 0.004, decay: 0.5, sustain: 0 },
    { wave: 'triangle', at: 0.01, dur: 0.3, freq: hz(67), gain: 0.14, attack: 0.004, decay: 0.3, sustain: 0 },
  ],
  // It comes up: the catch again, lighter, and its spring.
  'plate-up': [
    { wave: 'square', at: 0, dur: 0.025, freq: 760, freqEnd: 980, gain: 0.2, duty: 0.3, attack: 0.001, decay: 0.025, sustain: 0, lowpass: 4200 },
    { wave: 'triangle', at: 0.015, dur: 0.12, freq: 240, freqEnd: 420, gain: 0.28, attack: 0.003, decay: 0.12, sustain: 0 },
  ],
  // The gate it holds slides open: B and D over the plate's G, a chord with the light in it.
  'gate-open': [
    { wave: 'noise', at: 0, dur: 0.12, freq: 1400, freqEnd: 3600, gain: 0.16, attack: 0.02, decay: 0.1, sustain: 0, lowpass: 6000, seed: 227 },
    { wave: 'sine', at: 0.03, dur: 0.6, freq: hz(83), gain: 0.26, attack: 0.004, decay: 0.6, sustain: 0 },
    { wave: 'sine', at: 0.09, dur: 0.56, freq: hz(86), gain: 0.24, attack: 0.004, decay: 0.56, sustain: 0 },
    { wave: 'sine', at: 0.15, dur: 0.5, freq: hz(91), gain: 0.18, attack: 0.004, decay: 0.5, sustain: 0 },
  ],
  // It falls shut: two steel leaves and the frame round them, duller than the brass ones.
  'gate-shut': [
    { wave: 'square', at: 0, dur: 0.1, freq: 210, freqEnd: 120, gain: 0.3, duty: 0.45, attack: 0.001, decay: 0.1, sustain: 0, lowpass: 1100 },
    { wave: 'sine', at: 0, dur: 0.3, freq: 92, freqEnd: 50, gain: 0.48, attack: 0.002, decay: 0.3, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.06, freq: 0, gain: 0.24, attack: 0.001, decay: 0.06, sustain: 0, lowpass: 2200, seed: 229 },
  ],
  // "Now!": a little music box running up three steps, soft enough to hear once a try and not mind.
  'way-clear': [
    { wave: 'triangle', at: 0, dur: 0.12, freq: hz(76), gain: 0.34, attack: 0.003, decay: 0.12, sustain: 0 },
    { wave: 'triangle', at: 0.09, dur: 0.12, freq: hz(80), gain: 0.34, attack: 0.003, decay: 0.12, sustain: 0 },
    { wave: 'triangle', at: 0.18, dur: 0.34, freq: hz(83), gain: 0.36, attack: 0.003, decay: 0.34, sustain: 0 },
    { wave: 'sine', at: 0.18, dur: 0.3, freq: hz(95), gain: 0.09, attack: 0.003, decay: 0.3, sustain: 0 },
  ],
  // UI: a rising pair to open, the same pair falling to close, and a tick for each step.
  'ui-open': [
    { wave: 'triangle', at: 0, dur: 0.04, freq: 660, gain: 0.22, release: 0.03 },
    { wave: 'triangle', at: 0.05, dur: 0.05, freq: 990, gain: 0.22, release: 0.04 },
  ],
  'ui-close': [
    { wave: 'triangle', at: 0, dur: 0.04, freq: 990, gain: 0.22, release: 0.03 },
    { wave: 'triangle', at: 0.05, dur: 0.05, freq: 660, gain: 0.22, release: 0.04 },
  ],
  'ui-tick': [{ wave: 'square', at: 0, dur: 0.05, freq: 1320, gain: 0.12, decay: 0.05, sustain: 0, lowpass: 4000 }],

  // --- world 1's new entities (spec § 9 Sound, "Arrive with their action")
  // A beetle's dry chitin clicks: three sharp square ticks and a scrape.
  'spike-beetle': [
    { wave: 'square', at: 0, dur: 0.02, freq: 1500, gain: 0.3, duty: 0.3, decay: 0.02, sustain: 0, lowpass: 6000 },
    { wave: 'square', at: 0.035, dur: 0.02, freq: 1700, gain: 0.3, duty: 0.3, decay: 0.02, sustain: 0, lowpass: 6000 },
    { wave: 'square', at: 0.07, dur: 0.02, freq: 1450, gain: 0.28, duty: 0.3, decay: 0.02, sustain: 0, lowpass: 6000 },
    { wave: 'noise', at: 0.1, dur: 0.03, freq: 3000, gain: 0.16, decay: 0.03, sustain: 0, lowpass: 6000, seed: 31 },
  ],
  // A gust of wind through brass feathers: low-passed noise swelling and fading.
  'gust-wing': [
    {
      wave: 'noise',
      at: 0,
      dur: 0.34,
      freq: 0,
      gain: 0.35,
      attack: 0.06,
      decay: 0.1,
      sustain: 0.6,
      release: 0.12,
      lowpass: 1200,
      lowpassEnv: 1800,
      seed: 41,
    },
  ],
  // A servo hunting: a low square buzz stepping up to a higher beep.
  'chaser-bot': [
    { wave: 'square', at: 0, dur: 0.06, freq: 320, freqEnd: 420, gain: 0.3, duty: 0.4, decay: 0.06, sustain: 0, lowpass: 3000 },
    { wave: 'square', at: 0.07, dur: 0.1, freq: 640, freqEnd: 760, gain: 0.22, duty: 0.3, decay: 0.1, sustain: 0, lowpass: 4000 },
  ],
  // A soft cloud chime: two high sines ringing out.
  nimbus: [
    { wave: 'sine', at: 0, dur: 0.55, freq: hz(86), freqEnd: hz(87), gain: 0.28, attack: 0.02, decay: 0.4, sustain: 0, release: 0.1 },
    { wave: 'sine', at: 0.02, dur: 0.3, freq: hz(93), gain: 0.1, decay: 0.3, sustain: 0, release: 0.05 },
  ],
  // A hydraulic clank: a low thud, a metal tick and a short steam hiss.
  piston: [
    { wave: 'sine', at: 0, dur: 0.09, freq: 130, freqEnd: 48, gain: 0.5, attack: 0.001, decay: 0.09, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.03, freq: 2000, gain: 0.22, decay: 0.03, sustain: 0, lowpass: 2600, seed: 53 },
    { wave: 'square', at: 0.01, dur: 0.04, freq: 200, gain: 0.12, decay: 0.04, sustain: 0 },
  ],
  // The warning hiss: steam forced through a narrowing vent, rising under a bright band. Short on
  // purpose — it fires 18 frames (0.30 s) before the rise, and must be over before the clank.
  'piston-warn': [
    {
      wave: 'noise',
      at: 0,
      dur: 0.2,
      freq: 900,
      freqEnd: 3200,
      gain: 0.32,
      attack: 0.03,
      decay: 0.04,
      sustain: 0.7,
      release: 0.06,
      highpass: 700,
      lowpass: 5200,
      seed: 67,
    },
  ],
  // A wooden creak: a low triangle rising a little under a slow wobble.
  windmill: [
    {
      wave: 'triangle',
      at: 0,
      dur: 0.4,
      freq: 180,
      freqEnd: 230,
      gain: 0.28,
      attack: 0.03,
      decay: 0.1,
      sustain: 0.6,
      release: 0.08,
      vibratoRate: 9,
      vibratoDepth: 0.7,
      lowpass: 1600,
    },
  ],
  // A portal opening: a saw sweeping up under a bell on the way out.
  'echo-door': [
    {
      wave: 'saw',
      at: 0,
      dur: 0.5,
      freq: 110,
      freqEnd: 660,
      gain: 0.22,
      attack: 0.02,
      decay: 0.05,
      sustain: 0.8,
      release: 0.12,
      lowpass: 2500,
    },
    { wave: 'sine', at: 0.3, dur: 0.3, freq: hz(81), gain: 0.12, decay: 0.3, sustain: 0, release: 0.05 },
  ],

  // --- recipes for actions that arrive after 1-1
  spin: [
    {
      wave: 'triangle',
      at: 0,
      dur: 0.22,
      freq: 600,
      freqEnd: 750,
      gain: 0.3,
      attack: 0.01,
      decay: 0.05,
      sustain: 0.8,
      release: 0.05,
      vibratoRate: 22,
      vibratoDepth: 3,
    },
  ],
  coin: [
    chip(0, 83, 0.06, 0.22, { release: 0.01, lowpass: 5000 }),
    chip(0.07, 88, 0.3, 0.22, { decay: 0.3, sustain: 0, lowpass: 5000 }),
  ],
  // The secret switch: a short golden chime — three brass notes up a major arpeggio with a glass
  // shimmer over them, so a switch that opens the hidden world sounds like a small reward of its own,
  // apart from the Relic Coin's two chips and the checkpoint's single brass call.
  'secret-found': [
    brass(0, 84, 0.1, 0.26, { release: 0.06 }),
    brass(0.07, 88, 0.1, 0.26, { release: 0.06 }),
    brass(0.14, 91, 0.32, 0.28, { release: 0.18 }),
    { wave: 'sine', at: 0.14, dur: 0.36, freq: hz(96), gain: 0.12, decay: 0.36, sustain: 0 },
    { wave: 'triangle', at: 0.2, dur: 0.22, freq: hz(100), gain: 0.08, decay: 0.22, sustain: 0 },
  ],
  switch: [
    { wave: 'square', at: 0, dur: 0.015, freq: 1800, gain: 0.2, decay: 0.015, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.01, freq: 0, gain: 0.15, decay: 0.01, sustain: 0, lowpass: 6000, seed: 17 },
    { wave: 'square', at: 0.05, dur: 0.02, freq: 900, gain: 0.2, decay: 0.02, sustain: 0 },
  ],

  // --- the Clockwork Baron: a hit clang, a telegraph, and the collapse when the fight is won
  'baron-hit': [
    { wave: 'noise', at: 0, dur: 0.16, freq: 0, gain: 0.3, attack: 0.001, decay: 0.16, sustain: 0, lowpass: 2400, seed: 53 },
    { wave: 'saw', at: 0, dur: 0.28, freq: hz(45), freqEnd: hz(33), gain: 0.22, attack: 0.005, decay: 0.14, sustain: 0.5, release: 0.1, lowpass: 700 },
    { wave: 'square', at: 0.02, dur: 0.12, freq: hz(88), freqEnd: hz(80), gain: 0.1, decay: 0.12, sustain: 0 },
  ],
  'baron-telegraph': [
    { wave: 'saw', at: 0, dur: 0.5, freq: 220, freqEnd: 660, gain: 0.18, attack: 0.02, decay: 0.05, sustain: 0.8, release: 0.1, lowpass: 2600, vibratoRate: 6, vibratoDepth: 4 },
    { wave: 'sine', at: 0.25, dur: 0.3, freq: 990, gain: 0.06, decay: 0.3, sustain: 0 },
  ],
  'baron-defeat': [
    { wave: 'noise', at: 0, dur: 0.45, freq: 0, gain: 0.28, attack: 0.001, decay: 0.45, sustain: 0, lowpass: 1200, seed: 71 },
    { wave: 'saw', at: 0, dur: 0.55, freq: hz(50), freqEnd: hz(26), gain: 0.24, attack: 0.01, decay: 0.25, sustain: 0.5, release: 0.15, lowpass: 900 },
    { wave: 'triangle', at: 0.2, dur: 0.45, freq: hz(62), freqEnd: hz(38), gain: 0.14, decay: 0.2, sustain: 0.4, release: 0.12 },
  ],

  // --- FISTS, round 1 of the new Clockwork Baron
  // The hit: a bright two-note ding on the lamp — glass and brass, clearly a reward.
  'fists-hit': [
    { wave: 'sine', at: 0, dur: 0.34, freq: hz(88), gain: 0.32, attack: 0.001, decay: 0.32, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.22, freq: hz(95), gain: 0.2, attack: 0.001, decay: 0.22, sustain: 0 },
    { wave: 'triangle', at: 0, dur: 0.12, freq: hz(100), gain: 0.14, attack: 0.001, decay: 0.12, sustain: 0 },
  ],
  // The CLANG on the dark lamp: a struck steel ring — a noisy strike and two beating metal partials.
  'fists-clang': [
    { wave: 'noise', at: 0, dur: 0.07, freq: 3200, gain: 0.34, attack: 0.001, decay: 0.07, sustain: 0, highpass: 1200, lowpass: 7000, seed: 151 },
    { wave: 'saw', at: 0, dur: 0.44, freq: 1180, freqEnd: 1120, gain: 0.22, attack: 0.001, decay: 0.3, sustain: 0.2, release: 0.08, lowpass: 5200, vibratoRate: 31, vibratoDepth: 0.4 },
    { wave: 'square', at: 0.004, dur: 0.3, freq: 2360, freqEnd: 2240, gain: 0.12, attack: 0.001, decay: 0.22, sustain: 0.1, release: 0.06, lowpass: 6000 },
  ],
  // The CLONK on the coat, head or hat: a dull low thud with a little cloth.
  'fists-clonk': [
    { wave: 'sine', at: 0, dur: 0.15, freq: 96, freqEnd: 42, gain: 0.52, attack: 0.001, decay: 0.15, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.05, freq: 0, gain: 0.2, attack: 0.002, decay: 0.05, sustain: 0, lowpass: 420, seed: 157 },
  ],
  // The fist winding up: a rising brass creak and the air of the chain.
  'fists-fist-up': [
    { wave: 'saw', at: 0, dur: 0.36, freq: 130, freqEnd: 430, gain: 0.2, attack: 0.03, decay: 0.06, sustain: 0.7, release: 0.06, lowpass: 1500, vibratoRate: 13, vibratoDepth: 0.8 },
    { wave: 'noise', at: 0, dur: 0.34, freq: 600, freqEnd: 2600, gain: 0.14, attack: 0.12, decay: 0.06, sustain: 0.6, release: 0.05, lowpass: 4200, seed: 163 },
  ],
  // The slam: a heavy landing — a low drop, a crack of dust and a brass knock.
  'fists-slam': [
    { wave: 'sine', at: 0, dur: 0.22, freq: 118, freqEnd: 34, gain: 0.56, attack: 0.001, decay: 0.22, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.09, freq: 0, gain: 0.28, attack: 0.001, decay: 0.09, sustain: 0, lowpass: 1100, seed: 167 },
    { wave: 'triangle', at: 0.005, dur: 0.16, freq: 72, freqEnd: 48, gain: 0.24, attack: 0.001, decay: 0.16, sustain: 0 },
  ],
  // The lamp comes back on: a small glass tick and a clear fifth up.
  'fists-lamp-on': [
    { wave: 'sine', at: 0, dur: 0.24, freq: hz(96), gain: 0.26, attack: 0.002, decay: 0.24, sustain: 0 },
    { wave: 'sine', at: 0.02, dur: 0.18, freq: hz(103), gain: 0.16, attack: 0.002, decay: 0.18, sustain: 0 },
    { wave: 'square', at: 0, dur: 0.03, freq: 2200, gain: 0.1, decay: 0.03, sustain: 0, lowpass: 5000 },
  ],
  // The entrance: a falling whistle into a stamp, then a short brass chord for his name.
  'fists-entrance': [
    { wave: 'square', at: 0, dur: 0.2, freq: 980, freqEnd: 180, gain: 0.2, duty: 0.3, attack: 0.01, decay: 0.04, sustain: 0.8, release: 0.02, lowpass: 3200 },
    { wave: 'sine', at: 0.2, dur: 0.16, freq: 112, freqEnd: 38, gain: 0.52, attack: 0.001, decay: 0.16, sustain: 0 },
    { wave: 'noise', at: 0.2, dur: 0.1, freq: 0, gain: 0.26, attack: 0.001, decay: 0.1, sustain: 0, lowpass: 900, seed: 173 },
    { wave: 'saw', at: 0.3, dur: 0.34, freq: hz(57), gain: 0.2, attack: 0.01, decay: 0.06, sustain: 0.75, release: 0.08, lowpass: 1100, lowpassEnv: 2400, detune: 7 },
    { wave: 'saw', at: 0.3, dur: 0.34, freq: hz(64), gain: 0.16, attack: 0.01, decay: 0.06, sustain: 0.75, release: 0.08, lowpass: 1100, lowpassEnv: 2400, detune: 7 },
  ],
  // The wind-down: the spring runs out — slowing ticks and a pitch sinking to a stop.
  'fists-defeat': [
    { wave: 'saw', at: 0, dur: 0.62, freq: 300, freqEnd: 46, gain: 0.22, attack: 0.02, decay: 0.1, sustain: 0.7, release: 0.08, lowpass: 1400, vibratoRate: 7, vibratoDepth: 1.2 },
    { wave: 'square', at: 0.04, dur: 0.03, freq: 900, gain: 0.16, decay: 0.03, sustain: 0, lowpass: 3000 },
    { wave: 'square', at: 0.22, dur: 0.03, freq: 780, gain: 0.16, decay: 0.03, sustain: 0, lowpass: 3000 },
    { wave: 'square', at: 0.44, dur: 0.03, freq: 620, gain: 0.14, decay: 0.03, sustain: 0, lowpass: 3000 },
  ],

  // The clap: brass knuckles on brass knuckles, a hard crack with a ring behind it.
  'fists-clap': [
    { wave: 'noise', at: 0, dur: 0.06, freq: 0, gain: 0.4, attack: 0.001, decay: 0.06, sustain: 0, highpass: 500, lowpass: 5200, seed: 179 },
    { wave: 'sine', at: 0, dur: 0.18, freq: 210, freqEnd: 74, gain: 0.46, attack: 0.001, decay: 0.18, sustain: 0 },
    { wave: 'triangle', at: 0.004, dur: 0.26, freq: 660, freqEnd: 640, gain: 0.16, attack: 0.001, decay: 0.26, sustain: 0 },
  ],
  // Stuck: he tugs at them twice and they squeak, glass against brass.
  'fists-stuck': [
    { wave: 'square', at: 0, dur: 0.14, freq: 520, freqEnd: 760, gain: 0.18, duty: 0.2, attack: 0.01, decay: 0.04, sustain: 0.6, release: 0.03, lowpass: 3400, vibratoRate: 40, vibratoDepth: 1 },
    { wave: 'square', at: 0.18, dur: 0.16, freq: 560, freqEnd: 880, gain: 0.18, duty: 0.2, attack: 0.01, decay: 0.04, sustain: 0.6, release: 0.04, lowpass: 3400, vibratoRate: 40, vibratoDepth: 1 },
    { wave: 'sine', at: 0.18, dur: 0.2, freq: hz(91), gain: 0.12, attack: 0.004, decay: 0.2, sustain: 0 },
  ],
  // Coming loose: a cork out of a bottle and the chains rattling back.
  'fists-loose': [
    { wave: 'sine', at: 0, dur: 0.08, freq: 260, freqEnd: 980, gain: 0.46, attack: 0.002, decay: 0.08, sustain: 0 },
    { wave: 'square', at: 0.1, dur: 0.03, freq: 1500, gain: 0.12, decay: 0.03, sustain: 0, lowpass: 5200 },
    { wave: 'square', at: 0.15, dur: 0.03, freq: 1280, gain: 0.12, decay: 0.03, sustain: 0, lowpass: 5200 },
    { wave: 'square', at: 0.2, dur: 0.03, freq: 1080, gain: 0.1, decay: 0.03, sustain: 0, lowpass: 5200 },
  ],
  // One of his feet: a heavy shoe on the floor boards. The run is this one, closer and closer.
  'fists-step': [
    { wave: 'sine', at: 0, dur: 0.09, freq: 150, freqEnd: 62, gain: 0.5, attack: 0.001, decay: 0.09, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.03, freq: 0, gain: 0.24, attack: 0.001, decay: 0.03, sustain: 0, lowpass: 2200, seed: 181 },
  ],
  // The trip: a whistle down and the whole of him on the floor.
  'fists-trip': [
    { wave: 'triangle', at: 0, dur: 0.2, freq: 1300, freqEnd: 330, gain: 0.3, attack: 0.004, decay: 0.05, sustain: 0.8, release: 0.03 },
    { wave: 'sine', at: 0.2, dur: 0.24, freq: 104, freqEnd: 36, gain: 0.56, attack: 0.001, decay: 0.24, sustain: 0 },
    { wave: 'noise', at: 0.2, dur: 0.12, freq: 0, gain: 0.26, attack: 0.001, decay: 0.12, sustain: 0, lowpass: 1400, seed: 191 },
  ],
  // The wall: stone gives a dull boom, and his works go on rattling in him.
  'fists-wall': [
    { wave: 'noise', at: 0, dur: 0.26, freq: 0, gain: 0.4, attack: 0.001, decay: 0.26, sustain: 0, lowpass: 620, seed: 193 },
    { wave: 'sine', at: 0, dur: 0.3, freq: 82, freqEnd: 30, gain: 0.5, attack: 0.001, decay: 0.3, sustain: 0 },
    { wave: 'square', at: 0.24, dur: 0.02, freq: 700, gain: 0.12, decay: 0.02, sustain: 0, lowpass: 2600 },
    { wave: 'square', at: 0.32, dur: 0.02, freq: 610, gain: 0.12, decay: 0.02, sustain: 0, lowpass: 2600 },
    { wave: 'square', at: 0.4, dur: 0.02, freq: 700, gain: 0.1, decay: 0.02, sustain: 0, lowpass: 2600 },
    { wave: 'square', at: 0.5, dur: 0.02, freq: 560, gain: 0.08, decay: 0.02, sustain: 0, lowpass: 2600 },
  ],
  // The change of round: the key is wound, click by click and higher, and the steam goes off.
  'fists-change': [
    { wave: 'square', at: 0, dur: 0.03, freq: 420, gain: 0.2, decay: 0.03, sustain: 0, lowpass: 3600 },
    { wave: 'square', at: 0.08, dur: 0.03, freq: 520, gain: 0.2, decay: 0.03, sustain: 0, lowpass: 3600 },
    { wave: 'square', at: 0.16, dur: 0.03, freq: 640, gain: 0.2, decay: 0.03, sustain: 0, lowpass: 3600 },
    { wave: 'square', at: 0.24, dur: 0.03, freq: 790, gain: 0.2, decay: 0.03, sustain: 0, lowpass: 3600 },
    { wave: 'noise', at: 0.28, dur: 0.3, freq: 0, gain: 0.26, attack: 0.03, decay: 0.12, sustain: 0.6, release: 0.2, highpass: 2600, lowpass: 9000, seed: 197 },
  ],
  // The fall: two fists on the floor, one just after the other, hollow now.
  'fists-drop': [
    { wave: 'sine', at: 0, dur: 0.16, freq: 132, freqEnd: 58, gain: 0.5, attack: 0.001, decay: 0.16, sustain: 0 },
    { wave: 'triangle', at: 0, dur: 0.24, freq: 392, freqEnd: 384, gain: 0.2, attack: 0.001, decay: 0.24, sustain: 0 },
    { wave: 'sine', at: 0.13, dur: 0.16, freq: 118, freqEnd: 50, gain: 0.44, attack: 0.001, decay: 0.16, sustain: 0 },
    { wave: 'triangle', at: 0.13, dur: 0.26, freq: 349, freqEnd: 342, gain: 0.18, attack: 0.001, decay: 0.26, sustain: 0 },
  ],
  // His works go off, and the fight is won: a boing off the hat, then a run up the chord into a held F major,
  // brass and music box, with a drum under both ends.
  'fists-win': [
    { wave: 'triangle', at: 0, dur: 0.22, freq: 190, freqEnd: 620, gain: 0.3, attack: 0.002, decay: 0.2, sustain: 0.2, vibratoRate: 24, vibratoDepth: 1.6 },
    { wave: 'sine', at: 0, dur: 0.16, freq: 120, freqEnd: 44, gain: 0.4, attack: 0.001, decay: 0.16, sustain: 0 },
    brass(0.14, 72, 0.08, 0.2),
    brass(0.24, 72, 0.08, 0.2),
    brass(0.34, 77, 0.12, 0.22),
    brass(0.48, 81, 0.12, 0.22),
    brass(0.62, 79, 0.08, 0.2),
    brass(0.72, 81, 0.6, 0.13, { release: 0.35, vibratoRate: 5.5, vibratoDepth: 0.15, vibratoDelay: 0.2 }),
    brass(0.72, 84, 0.6, 0.13, { release: 0.35, vibratoRate: 5.5, vibratoDepth: 0.15, vibratoDelay: 0.2 }),
    brass(0.72, 89, 0.6, 0.11, { release: 0.35, vibratoRate: 5.5, vibratoDepth: 0.15, vibratoDelay: 0.2 }),
    { wave: 'sine', at: 0.72, dur: 0.16, freq: 110, freqEnd: 45, gain: 0.4, attack: 0.001, decay: 0.16, sustain: 0 },
    { wave: 'sine', at: 0.8, dur: 0.26, freq: hz(96), gain: 0.08, decay: 0.26, sustain: 0 },
    { wave: 'sine', at: 0.9, dur: 0.26, freq: hz(101), gain: 0.08, decay: 0.26, sustain: 0 },
    { wave: 'sine', at: 1, dur: 0.3, freq: hz(105), gain: 0.07, decay: 0.3, sustain: 0 },
  ],
  // The hat over his face: felt, air, and one last small tick of the clock.
  'fists-hat-fall': [
    { wave: 'noise', at: 0, dur: 0.16, freq: 0, gain: 0.34, attack: 0.02, decay: 0.14, sustain: 0, lowpass: 900, seed: 199 },
    { wave: 'sine', at: 0.02, dur: 0.12, freq: 190, freqEnd: 120, gain: 0.3, attack: 0.004, decay: 0.12, sustain: 0 },
    { wave: 'square', at: 0.34, dur: 0.02, freq: 980, gain: 0.14, decay: 0.02, sustain: 0, lowpass: 4000 },
  ],

  // --- 3-4, the cathedral
  // The bats set off: two wings of leather and a rush of air that falls with them.
  'bats-leave': [
    { wave: 'noise', at: 0, dur: 0.05, freq: 0, gain: 0.32, attack: 0.004, decay: 0.045, sustain: 0, lowpass: 1500, seed: 211 },
    { wave: 'noise', at: 0.08, dur: 0.3, freq: 2600, freqEnd: 700, gain: 0.3, attack: 0.05, decay: 0.1, sustain: 0.5, release: 0.12, highpass: 300, lowpass: 3000, seed: 223 },
    { wave: 'triangle', at: 0.06, dur: 0.24, freq: 1250, freqEnd: 420, gain: 0.16, attack: 0.02, decay: 0.2, sustain: 0 },
  ],
  // They set out for home: two thin calls that rise, the second higher.
  'bats-wake': [
    { wave: 'triangle', at: 0, dur: 0.08, freq: 1500, freqEnd: 2100, gain: 0.26, attack: 0.004, decay: 0.08, sustain: 0 },
    { wave: 'triangle', at: 0.13, dur: 0.1, freq: 1900, freqEnd: 2900, gain: 0.3, attack: 0.004, decay: 0.1, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.22, freq: 0, gain: 0.1, attack: 0.02, decay: 0.2, sustain: 0, highpass: 1200, lowpass: 4200, seed: 227 },
  ],
  // They are back in their place: claws on stone, and the wings fold.
  'bats-home': [
    { wave: 'square', at: 0, dur: 0.02, freq: 820, gain: 0.16, decay: 0.02, sustain: 0, lowpass: 2600 },
    { wave: 'square', at: 0.045, dur: 0.02, freq: 690, gain: 0.16, decay: 0.02, sustain: 0, lowpass: 2600 },
    { wave: 'noise', at: 0.05, dur: 0.12, freq: 0, gain: 0.34, attack: 0.01, decay: 0.11, sustain: 0, lowpass: 900, seed: 229 },
  ],
  // The wall has gone over the ghost: a glassy fifth that opens upwards.
  'slab-pass': [
    { wave: 'sine', at: 0, dur: 0.16, freq: hz(76), gain: 0.24, attack: 0.004, decay: 0.16, sustain: 0 },
    { wave: 'sine', at: 0.08, dur: 0.34, freq: hz(83), gain: 0.26, attack: 0.004, decay: 0.34, sustain: 0 },
  ],
  // The last door opens: a low organ fifth swells up under the grind of the shutters.
  'sun-door': [
    { wave: 'saw', at: 0, dur: 0.62, freq: hz(41), gain: 0.2, attack: 0.06, decay: 0.08, sustain: 0.85, release: 0.14, lowpass: 900, lowpassEnv: 1600, detune: 6 },
    { wave: 'saw', at: 0.05, dur: 0.57, freq: hz(48), gain: 0.16, attack: 0.08, decay: 0.08, sustain: 0.85, release: 0.14, lowpass: 1100, lowpassEnv: 1800, detune: 6 },
    { wave: 'noise', at: 0, dur: 0.26, freq: 0, gain: 0.2, attack: 0.01, decay: 0.25, sustain: 0, lowpass: 700, seed: 233 },
  ],
  // The sun comes up: the same fifth as a full, bright chord, with glass ringing over it.
  'sun-rise': [
    { wave: 'saw', at: 0, dur: 0.6, freq: hz(53), gain: 0.13, attack: 0.02, decay: 0.1, sustain: 0.8, release: 0.18, lowpass: 1800, lowpassEnv: 3200, detune: 6 },
    { wave: 'saw', at: 0, dur: 0.6, freq: hz(60), gain: 0.13, attack: 0.02, decay: 0.1, sustain: 0.8, release: 0.18, lowpass: 2000, lowpassEnv: 3200, detune: 6 },
    { wave: 'saw', at: 0.03, dur: 0.57, freq: hz(69), gain: 0.12, attack: 0.02, decay: 0.1, sustain: 0.8, release: 0.18, lowpass: 2400, lowpassEnv: 3600, detune: 6 },
    { wave: 'sine', at: 0.08, dur: 0.4, freq: hz(89), gain: 0.12, attack: 0.002, decay: 0.4, sustain: 0 },
    { wave: 'sine', at: 0.17, dur: 0.4, freq: hz(93), gain: 0.11, attack: 0.002, decay: 0.4, sustain: 0 },
    { wave: 'sine', at: 0.26, dur: 0.4, freq: hz(96), gain: 0.1, attack: 0.002, decay: 0.4, sustain: 0 },
  ],
  // --- the Ferrier, a steam ferry with a captain's face
  // TOOT: a three-note steam whistle on G, the harbour track's key, with the breath of the steam in it.
  'ferry-toot': [
    { wave: 'square', at: 0, dur: 0.46, freq: hz(54), freqEnd: hz(55), gain: 0.156, duty: 0.4, attack: 0.04, decay: 0.05, sustain: 0.9, release: 0.1, lowpass: 1500, vibratoRate: 6, vibratoDepth: 0.12 },
    { wave: 'square', at: 0, dur: 0.46, freq: hz(61), freqEnd: hz(62), gain: 0.125, duty: 0.4, attack: 0.04, decay: 0.05, sustain: 0.9, release: 0.1, lowpass: 1900, vibratoRate: 6, vibratoDepth: 0.12 },
    { wave: 'triangle', at: 0.01, dur: 0.45, freq: hz(70), freqEnd: hz(71), gain: 0.14, attack: 0.04, sustain: 0.9, release: 0.1 },
    { wave: 'noise', at: 0, dur: 0.48, freq: 0, gain: 0.07, attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.12, highpass: 1800, lowpass: 7000, seed: 211 },
  ],
  // The crate comes down on its chain: links ticking faster and higher, over a creak that climbs. All of it is
  // heard before the crate lets go.
  'ferry-crate-warn': [
    { wave: 'saw', at: 0, dur: 0.66, freq: 150, freqEnd: 390, gain: 0.15, attack: 0.04, decay: 0.05, sustain: 0.8, release: 0.05, lowpass: 1500, vibratoRate: 11, vibratoDepth: 0.7 },
    ...[0, 0.16, 0.3, 0.42, 0.52, 0.6, 0.67].map(
      (at, i): Voice => ({ wave: 'square', at, dur: 0.035, freq: 880 * 1.09 ** i, freqEnd: 760 * 1.09 ** i, gain: 0.26, duty: 0.3, attack: 0.001, decay: 0.035, sustain: 0, lowpass: 4600 }),
    ),
  ],
  // It lands: the deck booms and the boards split.
  'ferry-crate-crash': [
    { wave: 'sine', at: 0, dur: 0.3, freq: 150, freqEnd: 40, gain: 0.5, attack: 0.001, decay: 0.3, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.14, freq: 0, gain: 0.34, attack: 0.001, decay: 0.14, sustain: 0, lowpass: 2600, seed: 223 },
    { wave: 'triangle', at: 0.05, dur: 0.06, freq: 520, freqEnd: 380, gain: 0.24, attack: 0.001, decay: 0.06, sustain: 0 },
    { wave: 'triangle', at: 0.13, dur: 0.05, freq: 660, freqEnd: 470, gain: 0.18, attack: 0.001, decay: 0.05, sustain: 0 },
    { wave: 'triangle', at: 0.22, dur: 0.05, freq: 430, freqEnd: 320, gain: 0.13, attack: 0.001, decay: 0.05, sustain: 0 },
  ],
  // Something wants out of the hatch: three double knocks on hollow wood, each pair higher than the last.
  'ferry-barrel-warn': [0, 0.11, 0.25, 0.36, 0.5, 0.6].flatMap((at, i): readonly Voice[] => [
    { wave: 'triangle', at, dur: 0.08, freq: 250 * 1.2 ** Math.floor(i / 2), freqEnd: 190 * 1.2 ** Math.floor(i / 2), gain: 0.46, attack: 0.001, decay: 0.08, sustain: 0 },
    { wave: 'square', at, dur: 0.025, freq: 1300 + 160 * i, gain: 0.13, duty: 0.3, attack: 0.001, decay: 0.025, sustain: 0, lowpass: 5000 },
  ]),
  // The barrel rolls along the deck: a wooden rumble that turns over, and ends in the other hatch.
  'ferry-barrel-roll': [
    { wave: 'noise', at: 0, dur: 0.66, freq: 0, gain: 0.5, attack: 0.02, decay: 0.05, sustain: 0.85, release: 0.05, lowpass: 480, tremoloRate: 12, tremoloDepth: 0.8, seed: 227 },
    { wave: 'triangle', at: 0, dur: 0.66, freq: 128, freqEnd: 98, gain: 0.32, attack: 0.02, sustain: 0.85, release: 0.05, tremoloRate: 12, tremoloDepth: 0.7 },
    { wave: 'triangle', at: 0.68, dur: 0.08, freq: 210, freqEnd: 110, gain: 0.34, attack: 0.001, decay: 0.08, sustain: 0 },
  ],
  // The boiler bursts: a pop, the steam rushing out, and the captain's "HO-OH!" up and down again.
  'ferry-burst': [
    { wave: 'sine', at: 0, dur: 0.14, freq: 420, freqEnd: 70, gain: 0.48, attack: 0.001, decay: 0.14, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.6, freq: 0, gain: 0.3, attack: 0.004, decay: 0.45, sustain: 0.15, release: 0.15, highpass: 1500, lowpass: 8000, seed: 229 },
    { wave: 'saw', at: 0.06, dur: 0.14, freq: 190, freqEnd: 330, gain: 0.3, attack: 0.015, sustain: 0.9, release: 0.03, lowpass: 1000, detune: 14 },
    { wave: 'saw', at: 0.23, dur: 0.36, freq: 350, freqEnd: 150, gain: 0.3, attack: 0.015, decay: 0.1, sustain: 0.75, release: 0.08, lowpass: 1000, detune: 14, vibratoRate: 13, vibratoDepth: 0.8 },
  ],
  // The last burst: the pressure is gone. Low and short, because the fanfare starts on the same frame.
  'ferry-beaten': [
    { wave: 'sine', at: 0, dur: 0.16, freq: 180, freqEnd: 50, gain: 0.24, attack: 0.001, decay: 0.16, sustain: 0 },
    { wave: 'saw', at: 0.04, dur: 0.34, freq: 170, freqEnd: 72, gain: 0.104, attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.08, lowpass: 420, vibratoRate: 9, vibratoDepth: 0.8 },
  ],
  // Casting off: the mooring line snaps loose, and the engine takes the strain in three heavy puffs.
  'ferry-cast-off': [
    { wave: 'triangle', at: 0, dur: 0.24, freq: 590, freqEnd: 165, gain: 0.38, attack: 0.001, decay: 0.24, sustain: 0, vibratoRate: 34, vibratoDepth: 1.5 },
    ...[0.18, 0.4, 0.58].flatMap((at, i): readonly Voice[] => [
      { wave: 'noise', at, dur: 0.14, freq: 0, gain: 0.32, attack: 0.012, decay: 0.13, sustain: 0, highpass: 300, lowpass: 1900, seed: 233 + i },
      { wave: 'sine', at, dur: 0.13, freq: 116, freqEnd: 64, gain: 0.4, attack: 0.003, decay: 0.13, sustain: 0 },
    ]),
  ],
  // The three of the ending lie under the fanfare's last chord. The keel grinds onto the sand and she sits.
  'ferry-aground': [
    { wave: 'noise', at: 0, dur: 0.5, freq: 0, gain: 0.18, attack: 0.03, decay: 0.45, sustain: 0, lowpass: 420, seed: 239 },
    { wave: 'sine', at: 0.03, dur: 0.34, freq: 88, freqEnd: 42, gain: 0.204, attack: 0.004, decay: 0.34, sustain: 0 },
  ],
  // The cap drops over his eyes: a soft plop.
  'ferry-cap': [
    { wave: 'triangle', at: 0, dur: 0.12, freq: 360, freqEnd: 150, gain: 0.195, attack: 0.004, decay: 0.12, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.06, freq: 0, gain: 0.09, attack: 0.004, decay: 0.06, sustain: 0, lowpass: 900, seed: 241 },
  ],
  // The white flag goes up: the pulley squeaks twice and the cloth flaps out.
  'ferry-flag': [
    { wave: 'sine', at: 0, dur: 0.07, freq: 1150, freqEnd: 1480, gain: 0.112, attack: 0.01, decay: 0.03, sustain: 0.7 },
    { wave: 'sine', at: 0.12, dur: 0.07, freq: 1300, freqEnd: 1680, gain: 0.112, attack: 0.01, decay: 0.03, sustain: 0.7 },
    { wave: 'noise', at: 0.24, dur: 0.05, freq: 0, gain: 0.16, attack: 0.006, decay: 0.05, sustain: 0, highpass: 400, lowpass: 2600, seed: 251 },
    { wave: 'noise', at: 0.33, dur: 0.06, freq: 0, gain: 0.128, attack: 0.006, decay: 0.06, sustain: 0, highpass: 400, lowpass: 2200, seed: 257 },
  ],

  // --- the Stormwright, an old ox at a big lever
  // The stare: a low growl and a breath drawn in, both swelling, cut off by the haul.
  'ox-stare': [
    { wave: 'saw', at: 0, dur: 0.33, freq: 74, freqEnd: 112, gain: 0.5, attack: 0.2, sustain: 1, release: 0.03, lowpass: 480, lowpassEnv: 500, detune: 22, tremoloRate: 27, tremoloDepth: 0.55 },
    { wave: 'triangle', at: 0, dur: 0.33, freq: 222, freqEnd: 336, gain: 0.2, attack: 0.24, sustain: 1, release: 0.03, tremoloRate: 27, tremoloDepth: 0.4 },
    { wave: 'noise', at: 0, dur: 0.33, freq: 0, gain: 0.2, attack: 0.3, sustain: 1, release: 0.03, highpass: 500, lowpass: 1700, seed: 401 },
  ],
  // The haul: the heavy lever slams over, iron groans, and the steam shoots out high above the music.
  'ox-haul': [
    { wave: 'sine', at: 0, dur: 0.3, freq: 170, freqEnd: 44, gain: 0.36, attack: 0.001, decay: 0.3, sustain: 0 },
    { wave: 'saw', at: 0, dur: 0.2, freq: 330, freqEnd: 120, gain: 0.3, attack: 0.004, decay: 0.2, sustain: 0.2, release: 0.04, lowpass: 1500, detune: 30 },
    { wave: 'square', at: 0.1, dur: 0.07, freq: 640, freqEnd: 430, gain: 0.22, duty: 0.3, attack: 0.001, decay: 0.07, sustain: 0, lowpass: 3200 },
    { wave: 'noise', at: 0.05, dur: 0.5, freq: 0, gain: 0.85, attack: 0.02, decay: 0.45, sustain: 0.2, release: 0.18, highpass: 2400, lowpass: 9500, seed: 409 },
  ],
  // The usual swing leaves: two soft, low groans of old iron.
  'ox-creak': [
    { wave: 'saw', at: 0, dur: 0.2, freq: 188, freqEnd: 226, gain: 0.15, attack: 0.06, sustain: 1, release: 0.07, lowpass: 620, vibratoRate: 17, vibratoDepth: 0.5 },
    { wave: 'saw', at: 0.3, dur: 0.2, freq: 214, freqEnd: 176, gain: 0.13, attack: 0.06, sustain: 1, release: 0.08, lowpass: 620, vibratoRate: 15, vibratoDepth: 0.5 },
  ],
  // And arrives: a soft clunk in its slot.
  'ox-clunk': [
    { wave: 'triangle', at: 0, dur: 0.11, freq: 205, freqEnd: 118, gain: 0.15, attack: 0.003, decay: 0.11, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.05, freq: 0, gain: 0.1, attack: 0.003, decay: 0.05, sustain: 0, lowpass: 1100, seed: 419 },
  ],
  // A hit: the box caves in, sparks fly, and he is surprised: "moo-OOF".
  'ox-hit': [
    { wave: 'triangle', at: 0, dur: 0.1, freq: 420, freqEnd: 130, gain: 0.4, attack: 0.001, decay: 0.1, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.24, freq: hz(91), gain: 0.2, attack: 0.001, decay: 0.24, sustain: 0 },
    ...[0.01, 0.07, 0.11, 0.18].map((at, i): Voice => ({ wave: 'noise', at, dur: 0.035, freq: 0, gain: 0.34 - 0.05 * i, attack: 0.001, decay: 0.035, sustain: 0, highpass: 3000, lowpass: 11000, seed: 421 + i })),
    { wave: 'saw', at: 0.09, dur: 0.15, freq: 128, freqEnd: 205, gain: 0.34, attack: 0.03, sustain: 1, release: 0.03, lowpass: 420, lowpassEnv: 500, detune: 12 },
    { wave: 'saw', at: 0.25, dur: 0.2, freq: 215, freqEnd: 104, gain: 0.42, attack: 0.012, decay: 0.18, sustain: 0.35, release: 0.09, lowpass: 500, lowpassEnv: 800, detune: 12 },
    { wave: 'noise', at: 0.25, dur: 0.16, freq: 0, gain: 0.14, attack: 0.012, decay: 0.16, sustain: 0, highpass: 300, lowpass: 1500, seed: 431 },
  ],
  // A clang: the lid is shut. One dull, dead knock on a full chest, nothing bright in it and no voice.
  'ox-clang': [
    { wave: 'sine', at: 0, dur: 0.17, freq: 150, freqEnd: 92, gain: 0.34, attack: 0.001, decay: 0.17, sustain: 0 },
    { wave: 'triangle', at: 0, dur: 0.13, freq: 318, freqEnd: 296, gain: 0.26, attack: 0.001, decay: 0.13, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.04, freq: 0, gain: 0.24, attack: 0.001, decay: 0.04, sustain: 0, lowpass: 800, seed: 433 },
  ],
  // The blades are coming: a whir winding up under ticks that hurry. Over before they are out.
  'ox-blade-warn': [
    { wave: 'noise', at: 0, dur: 0.68, freq: 1500, freqEnd: 7000, gain: 0.2, attack: 0.3, sustain: 1, release: 0.05, highpass: 900, lowpass: 5000, tremoloRate: 19, tremoloDepth: 0.6, seed: 439 },
    ...[0, 0.2, 0.36, 0.48, 0.57, 0.64].map((at, i): Voice => ({ wave: 'triangle', at, dur: 0.04, freq: 620 + 70 * i, freqEnd: 500 + 70 * i, gain: 0.3, attack: 0.001, decay: 0.04, sustain: 0 })),
  ],
  // Out: a bright scrape of steel.
  'ox-blade-out': [
    { wave: 'saw', at: 0, dur: 0.2, freq: 1250, freqEnd: 2100, gain: 0.2, attack: 0.002, decay: 0.2, sustain: 0.1, release: 0.05, lowpass: 5200, detune: 40 },
    { wave: 'noise', at: 0, dur: 0.16, freq: 0, gain: 0.4, attack: 0.002, decay: 0.16, sustain: 0, highpass: 3000, lowpass: 10000, seed: 443 },
  ],
  // In again: the same scrape going down, softer, and home.
  'ox-blade-in': [
    { wave: 'saw', at: 0, dur: 0.18, freq: 1500, freqEnd: 520, gain: 0.13, attack: 0.01, decay: 0.18, sustain: 0.2, release: 0.04, lowpass: 3000, detune: 40 },
    { wave: 'triangle', at: 0.17, dur: 0.07, freq: 240, freqEnd: 150, gain: 0.24, attack: 0.002, decay: 0.07, sustain: 0 },
  ],
  // The belts take the strain the other way: the gear drops in, and the motor hauls itself up to speed.
  'ox-belts': [
    { wave: 'square', at: 0, dur: 0.05, freq: 380, freqEnd: 210, gain: 0.26, duty: 0.35, attack: 0.001, decay: 0.05, sustain: 0, lowpass: 2200 },
    { wave: 'saw', at: 0.05, dur: 0.56, freq: 88, freqEnd: 236, gain: 0.3, attack: 0.05, decay: 0.4, sustain: 0.6, release: 0.12, lowpass: 900, detune: 16, tremoloRate: 15, tremoloDepth: 0.6 },
  ],
  // The ending. The lever breaks: a crack, a spring let go, and its upper half comes down on the floor.
  'ox-snap': [
    { wave: 'noise', at: 0, dur: 0.06, freq: 0, gain: 0.5, attack: 0.001, decay: 0.06, sustain: 0, highpass: 600, lowpass: 7000, seed: 449 },
    { wave: 'triangle', at: 0, dur: 0.3, freq: 980, freqEnd: 260, gain: 0.3, attack: 0.001, decay: 0.3, sustain: 0, vibratoRate: 23, vibratoDepth: 1.6 },
    { wave: 'triangle', at: 0.6, dur: 0.1, freq: 230, freqEnd: 105, gain: 0.4, attack: 0.001, decay: 0.1, sustain: 0 },
    { wave: 'square', at: 0.6, dur: 0.05, freq: 760, freqEnd: 600, gain: 0.13, duty: 0.3, attack: 0.001, decay: 0.05, sustain: 0, lowpass: 3000 },
    { wave: 'triangle', at: 0.74, dur: 0.05, freq: 300, freqEnd: 220, gain: 0.16, attack: 0.001, decay: 0.05, sustain: 0 },
  ],
  // The fans run down for good, and nothing comes after it.
  'ox-rundown': [
    { wave: 'saw', at: 0, dur: 0.95, freq: 196, freqEnd: 41, gain: 0.2, attack: 0.03, decay: 0.92, sustain: 0.1, release: 0.1, lowpass: 700, tremoloRate: 9, tremoloDepth: 0.4 },
    { wave: 'noise', at: 0, dur: 0.95, freq: 5000, freqEnd: 500, gain: 0.26, attack: 0.03, decay: 0.92, sustain: 0.05, release: 0.1, lowpass: 1300, seed: 457 },
  ],
  // Six lamps go out, one by one, each a small tink a step lower than the last.
  'ox-lamps-out': [84, 82, 79, 77, 74, 72].map((midi, i): Voice => ({ wave: 'sine', at: i * 0.12, dur: 0.11, freq: hz(midi), freqEnd: hz(midi - 1), gain: 0.2 - 0.015 * i, attack: 0.002, decay: 0.11, sustain: 0 })),
  // The morning he has never seen: the night's C turned to major, four warm notes, and two birds far off.
  'ox-morning': [
    ...([[0, 55, 0.4], [0.36, 60, 0.4], [0.72, 64, 0.5], [1.12, 67, 0.75]] as const).flatMap(([at, midi, dur]): readonly Voice[] => [
      { wave: 'saw', at, dur, freq: hz(midi), gain: 0.15, attack: 0.07, decay: 0.2, sustain: 0.7, release: 0.35, lowpass: 420, lowpassEnv: 700, detune: 9 },
      { wave: 'sine', at, dur, freq: hz(midi + 12), gain: 0.11, attack: 0.05, decay: 0.3, sustain: 0.6, release: 0.35 },
    ]),
    ...[48, 55, 64].map((midi): Voice => ({ wave: 'triangle', at: 1.12, dur: 0.75, freq: hz(midi), gain: 0.09, attack: 0.1, sustain: 1, release: 0.4 })),
    ...[1.22, 1.33, 1.62, 1.71, 1.8].map((at, i): Voice => ({ wave: 'sine', at, dur: 0.06, freq: i < 2 ? 2900 : 3500, freqEnd: i < 2 ? 3500 : 3000, gain: 0.028, attack: 0.015, decay: 0.04, sustain: 0.3, release: 0.03 })),
  ],
  // A yawn as big as he is: up with the breath drawn in, over the top, and a long way down.
  'ox-yawn': [
    { wave: 'saw', at: 0, dur: 0.4, freq: 118, freqEnd: 218, gain: 0.26, attack: 0.2, sustain: 1, release: 0.05, lowpass: 380, lowpassEnv: 600, detune: 10 },
    { wave: 'saw', at: 0.4, dur: 0.62, freq: 222, freqEnd: 82, gain: 0.36, attack: 0.04, decay: 0.58, sustain: 0.25, release: 0.16, lowpass: 380, lowpassEnv: 900, detune: 10, vibratoRate: 5, vibratoDepth: 0.35 },
    { wave: 'noise', at: 0, dur: 0.95, freq: 0, gain: 0.09, attack: 0.35, decay: 0.6, sustain: 0.1, release: 0.15, highpass: 400, lowpass: 1600, seed: 461 },
  ],
  // And a snore: a rattle in, a soft puff out.
  'ox-snore': [
    { wave: 'saw', at: 0, dur: 0.44, freq: 92, freqEnd: 124, gain: 0.32, attack: 0.18, sustain: 1, release: 0.05, lowpass: 640, tremoloRate: 24, tremoloDepth: 0.85 },
    { wave: 'noise', at: 0, dur: 0.44, freq: 0, gain: 0.14, attack: 0.2, sustain: 1, release: 0.05, highpass: 300, lowpass: 1400, tremoloRate: 24, tremoloDepth: 0.8, seed: 463 },
    { wave: 'noise', at: 0.6, dur: 0.42, freq: 0, gain: 0.16, attack: 0.05, decay: 0.36, sustain: 0.1, release: 0.08, highpass: 350, lowpass: 1000, seed: 467 },
    { wave: 'sine', at: 0.6, dur: 0.4, freq: 330, freqEnd: 235, gain: 0.07, attack: 0.05, decay: 0.34, sustain: 0.1, release: 0.08 },
  ],
  // The fans' turn, soft because it comes with every swing: the wind dies down ...
  'ox-fans-down': [
    { wave: 'noise', at: 0, dur: 0.42, freq: 6000, freqEnd: 900, gain: 0.26, attack: 0.05, decay: 0.36, sustain: 0.08, release: 0.06, highpass: 200, lowpass: 1300, seed: 479 },
  ],
  // ... and swells up again from the other side.
  'ox-fans-up': [
    { wave: 'noise', at: 0, dur: 0.46, freq: 900, freqEnd: 7000, gain: 0.24, attack: 0.4, sustain: 1, release: 0.26, highpass: 250, lowpass: 1600, seed: 487 },
  ],
  // Before round 3 he spits into his hands, twice, and rubs them.
  'ox-spit': [
    ...[0, 0.13].flatMap((at, i): readonly Voice[] => [
      { wave: 'noise', at, dur: 0.05, freq: 0, gain: 0.44, attack: 0.002, decay: 0.05, sustain: 0, highpass: 1300, lowpass: 6000, seed: 491 + i },
      { wave: 'triangle', at, dur: 0.05, freq: 330, freqEnd: 170, gain: 0.26, attack: 0.002, decay: 0.05, sustain: 0 },
    ]),
    { wave: 'noise', at: 0.24, dur: 0.16, freq: 0, gain: 0.16, attack: 0.02, sustain: 1, release: 0.03, highpass: 700, lowpass: 2600, tremoloRate: 13, tremoloDepth: 0.95, seed: 499 },
  ],
  // He takes hold: two big hands on iron, and a determined huff.
  'ox-grip': [
    { wave: 'triangle', at: 0, dur: 0.09, freq: 260, freqEnd: 140, gain: 0.42, attack: 0.001, decay: 0.09, sustain: 0 },
    { wave: 'triangle', at: 0.09, dur: 0.09, freq: 230, freqEnd: 120, gain: 0.42, attack: 0.001, decay: 0.09, sustain: 0 },
    { wave: 'saw', at: 0.2, dur: 0.14, freq: 142, freqEnd: 96, gain: 0.26, attack: 0.015, decay: 0.12, sustain: 0.3, release: 0.05, lowpass: 700 },
    { wave: 'noise', at: 0.2, dur: 0.2, freq: 0, gain: 0.26, attack: 0.015, decay: 0.2, sustain: 0, highpass: 400, lowpass: 2200, seed: 503 },
  ],
  // For the entrance: he snorts himself awake, "hrr-HMF?".
  'ox-wake': [
    { wave: 'saw', at: 0, dur: 0.24, freq: 84, freqEnd: 132, gain: 0.36, attack: 0.08, sustain: 1, release: 0.03, lowpass: 700, tremoloRate: 31, tremoloDepth: 0.85 },
    { wave: 'noise', at: 0, dur: 0.24, freq: 0, gain: 0.2, attack: 0.08, sustain: 1, release: 0.03, highpass: 400, lowpass: 2000, tremoloRate: 31, tremoloDepth: 0.8, seed: 509 },
    { wave: 'saw', at: 0.32, dur: 0.2, freq: 138, freqEnd: 196, gain: 0.36, attack: 0.02, decay: 0.15, sustain: 0.5, release: 0.07, lowpass: 460, lowpassEnv: 700, detune: 12 },
  ],

  // --- Brasswater Harbour's enemies
  // The Crate-Crab's snap: a timber clack as the crate lurches, then the steel pincer closing in two
  // quick falling clicks.
  'crate-crab-snap': [
    { wave: 'noise', at: 0, dur: 0.05, freq: 1800, freqEnd: 500, gain: 0.38, decay: 0.05, sustain: 0, lowpass: 4200, seed: 83 },
    { wave: 'square', at: 0.02, dur: 0.03, freq: 1150, freqEnd: 640, gain: 0.26, duty: 0.25, decay: 0.03, sustain: 0, lowpass: 5000 },
    { wave: 'square', at: 0.055, dur: 0.06, freq: 520, freqEnd: 360, gain: 0.2, duty: 0.3, decay: 0.06, sustain: 0, lowpass: 3500 },
  ],
  // The Hook-Gull's dive: a gull's falling cry over the rush of the stoop.
  'hook-gull-dive': [
    { wave: 'saw', at: 0, dur: 0.28, freq: 1450, freqEnd: 520, gain: 0.22, attack: 0.01, decay: 0.08, sustain: 0.5, release: 0.08, vibratoRate: 28, vibratoDepth: 1.2, lowpass: 2600 },
    { wave: 'noise', at: 0, dur: 0.3, freq: 900, freqEnd: 300, gain: 0.24, attack: 0.03, decay: 0.1, sustain: 0.4, release: 0.1, lowpass: 2400, seed: 97 },
  ],
  // A bell buoy on its lowest note, the G of the harbour track's key: a struck bell, its hum and two partials that
  // die away before it. The row's higher notes are this one played faster (`AudioEngine.play`).
  buoy: [
    { wave: 'sine', at: 0, dur: 0.72, freq: hz(79), gain: 0.34, attack: 0.002, decay: 0.7, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.6, freq: hz(67), gain: 0.12, attack: 0.004, decay: 0.6, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.3, freq: hz(79) * 2.4, gain: 0.13, attack: 0.001, decay: 0.3, sustain: 0 },
    { wave: 'sine', at: 0, dur: 0.12, freq: hz(79) * 4.5, gain: 0.08, attack: 0.001, decay: 0.12, sustain: 0 },
  ],
  // The Royal Beetle's spikes pushing out: a hard metal click of steel teeth locking, one sharp tick
  // and a short falling ring under it.
  'royal-beetle-spikes': [
    { wave: 'square', at: 0, dur: 0.03, freq: 1900, freqEnd: 900, gain: 0.3, duty: 0.2, decay: 0.03, sustain: 0, lowpass: 5200 },
    { wave: 'noise', at: 0, dur: 0.05, freq: 3200, freqEnd: 1400, gain: 0.34, decay: 0.05, sustain: 0, lowpass: 5000, seed: 151 },
    { wave: 'sine', at: 0.02, dur: 0.1, freq: 520, freqEnd: 300, gain: 0.22, attack: 0.002, decay: 0.1, sustain: 0 },
  ],
  // Not quite: a dull tap on the gear and the gate's leaf dropping back, quiet because it comes every few seconds.
  'switch-bump': [
    { wave: 'square', at: 0, dur: 0.02, freq: 700, freqEnd: 480, gain: 0.12, duty: 0.3, attack: 0.001, decay: 0.02, sustain: 0, lowpass: 2600 },
    { wave: 'triangle', at: 0.07, dur: 0.07, freq: 210, freqEnd: 150, gain: 0.2, attack: 0.002, decay: 0.07, sustain: 0 },
  ],
  // A bob passing through an airborne Pip and nothing taking hold: a soft, short breath of air, quieter
  // than any blow — no thud, no clang, no hurt in it.
  'bob-pass': [
    { wave: 'sine', at: 0, dur: 0.2, freq: 940, freqEnd: 500, gain: 0.15, attack: 0.03, decay: 0.16, sustain: 0, release: 0.02 },
    { wave: 'noise', at: 0.01, dur: 0.17, freq: 520, freqEnd: 2400, gain: 0.09, attack: 0.04, decay: 0.12, sustain: 0, release: 0.02, lowpass: 2400, seed: 271 },
  ],
  // Taking the ghost from the lamp: a short bright step up, glass and a small fifth.
  'lamp-take': [
    { wave: 'sine', at: 0, dur: 0.16, freq: hz(84), gain: 0.3, attack: 0.004, decay: 0.16, sustain: 0 },
    { wave: 'sine', at: 0.06, dur: 0.18, freq: hz(91), gain: 0.26, attack: 0.004, decay: 0.18, sustain: 0 },
    { wave: 'square', at: 0, dur: 0.04, freq: 2200, gain: 0.14, decay: 0.04, sustain: 0, lowpass: 5000 },
  ],
  // Coming home: two soft notes down to rest, a glass tick as it settles into the lamp.
  'lamp-home': [
    { wave: 'sine', at: 0, dur: 0.24, freq: hz(88), gain: 0.28, attack: 0.01, decay: 0.24, sustain: 0 },
    { wave: 'sine', at: 0.12, dur: 0.34, freq: hz(79), gain: 0.26, attack: 0.01, decay: 0.34, sustain: 0 },
    { wave: 'square', at: 0.28, dur: 0.03, freq: 1800, gain: 0.1, decay: 0.03, sustain: 0, lowpass: 4500 },
  ],
  // A landing in the shallows: a slap, the water falling back, and a round plop under it.
  splash: [
    { wave: 'noise', at: 0, dur: 0.07, freq: 0, gain: 0.34, attack: 0.002, decay: 0.07, sustain: 0, lowpass: 3600, seed: 131 },
    { wave: 'noise', at: 0.04, dur: 0.34, freq: 0, gain: 0.2, attack: 0.03, decay: 0.3, sustain: 0, lowpass: 1500, seed: 137 },
    { wave: 'sine', at: 0.02, dur: 0.14, freq: 260, freqEnd: 520, gain: 0.2, attack: 0.01, decay: 0.13, sustain: 0 },
  ],

  // --- World 4's machines, in the Tempest Works
  // The saw winding up before its blade comes out: a rising rasp under a shivering whine and the metal tick
  // of the slot. It lasts the 45-frame warning (0.75 s), so it is heard for exactly as long as the blade warns
  // and is over as the blade comes out.
  'saw-warn': [
    { wave: 'saw', at: 0, dur: 0.66, freq: 170, freqEnd: 560, gain: 0.24, attack: 0.04, decay: 0.06, sustain: 0.9, release: 0.05, lowpass: 2200, lowpassEnv: 2400, detune: 16, tremoloRate: 26, tremoloDepth: 0.5 },
    { wave: 'triangle', at: 0, dur: 0.62, freq: 340, freqEnd: 1120, gain: 0.12, attack: 0.08, sustain: 0.9, release: 0.05, tremoloRate: 31, tremoloDepth: 0.4 },
    { wave: 'noise', at: 0, dur: 0.64, freq: 500, freqEnd: 2600, gain: 0.16, attack: 0.1, sustain: 0.9, release: 0.05, highpass: 900, lowpass: 4500, seed: 601 },
    { wave: 'square', at: 0, dur: 0.03, freq: 620, freqEnd: 380, gain: 0.16, duty: 0.3, decay: 0.03, sustain: 0, lowpass: 3000 },
  ],
  // A belt taking the load: a low motor hum with the slats ticking under it. Short enough to repeat with each ride.
  'belt-run': [
    { wave: 'triangle', at: 0, dur: 0.54, freq: 96, gain: 0.3, attack: 0.02, decay: 0.06, sustain: 0.85, release: 0.05, lowpass: 700, tremoloRate: 14, tremoloDepth: 0.35 },
    { wave: 'saw', at: 0, dur: 0.54, freq: 144, gain: 0.1, attack: 0.03, sustain: 0.85, release: 0.05, lowpass: 900, tremoloRate: 14, tremoloDepth: 0.4 },
    { wave: 'noise', at: 0, dur: 0.54, freq: 0, gain: 0.14, attack: 0.02, sustain: 0.8, release: 0.05, lowpass: 520, seed: 607 },
    ...[0.02, 0.11, 0.2, 0.29, 0.38, 0.47].map((at): Voice => ({ wave: 'square', at, dur: 0.025, freq: 520, freqEnd: 420, gain: 0.18, duty: 0.3, attack: 0.001, decay: 0.025, sustain: 0, lowpass: 2600 })),
  ],
  // A fan starting to blow: the air pushed out in a whoosh over a low blade's thrum.
  'fan-blow': [
    { wave: 'noise', at: 0, dur: 0.58, freq: 400, freqEnd: 2400, gain: 0.34, attack: 0.12, decay: 0.1, sustain: 0.8, release: 0.12, highpass: 200, lowpass: 2600, seed: 613 },
    { wave: 'triangle', at: 0, dur: 0.54, freq: 110, gain: 0.16, attack: 0.05, sustain: 0.8, release: 0.1, lowpass: 900, tremoloRate: 22, tremoloDepth: 0.6 },
    { wave: 'saw', at: 0.02, dur: 0.5, freq: 180, freqEnd: 300, gain: 0.1, attack: 0.06, sustain: 0.8, release: 0.1, lowpass: 1400, tremoloRate: 18, tremoloDepth: 0.5 },
  ],
  // An updraft lifting: the air drawn up in a rising breath, with a soft glassy lift on top of it.
  'updraft-rise': [
    { wave: 'noise', at: 0, dur: 0.58, freq: 300, freqEnd: 3200, gain: 0.3, attack: 0.15, sustain: 0.85, release: 0.1, highpass: 250, lowpass: 5000, seed: 617 },
    { wave: 'sine', at: 0.04, dur: 0.56, freq: 220, freqEnd: 660, gain: 0.18, attack: 0.12, sustain: 0.8, release: 0.08 },
    { wave: 'triangle', at: 0.08, dur: 0.5, freq: 330, freqEnd: 990, gain: 0.12, attack: 0.1, sustain: 0.8, release: 0.08 },
  ],
  // A Spark-Eel winding up before its shock: an electric crackle rising under a shivering buzz, for the
  // 45-frame announcement (0.75 s) — over as the water turns white.
  'eel-warn': [
    { wave: 'saw', at: 0, dur: 0.66, freq: 120, freqEnd: 420, gain: 0.26, attack: 0.03, decay: 0.05, sustain: 0.9, release: 0.05, lowpass: 2400, vibratoRate: 30, vibratoDepth: 1.2, tremoloRate: 38, tremoloDepth: 0.8 },
    { wave: 'square', at: 0, dur: 0.64, freq: 240, freqEnd: 840, gain: 0.16, duty: 0.25, attack: 0.03, sustain: 0.9, release: 0.05, lowpass: 3200, tremoloRate: 44, tremoloDepth: 0.7 },
    { wave: 'noise', at: 0.02, dur: 0.6, freq: 5000, freqEnd: 7000, gain: 0.18, attack: 0.05, sustain: 0.85, release: 0.06, highpass: 2500, lowpass: 9000, tremoloRate: 33, tremoloDepth: 0.85, seed: 619 },
    ...[0, 0.09, 0.2, 0.33, 0.45, 0.56].map((at, i): Voice => ({ wave: 'square', at, dur: 0.012, freq: 2600 - 120 * i, freqEnd: 1200, gain: 0.2 - 0.02 * i, duty: 0.2, attack: 0.001, decay: 0.012, sustain: 0, lowpass: 8000 })),
  ],
  // 4-4's thunder: the crack across the sky, then the deep rumble rolling away under it.
  thunder: [
    { wave: 'noise', at: 0, dur: 0.16, freq: 0, gain: 0.4, attack: 0.002, decay: 0.12, sustain: 0.15, release: 0.1, highpass: 200, lowpass: 5200, seed: 631 },
    { wave: 'sine', at: 0, dur: 0.58, freq: 70, freqEnd: 28, gain: 0.55, attack: 0.004, decay: 0.3, sustain: 0.5, release: 0.18 },
    { wave: 'noise', at: 0.01, dur: 0.58, freq: 0, gain: 0.4, attack: 0.01, decay: 0.4, sustain: 0.4, release: 0.18, lowpass: 260, seed: 641 },
    { wave: 'triangle', at: 0.03, dur: 0.56, freq: 90, freqEnd: 45, gain: 0.25, attack: 0.02, decay: 0.2, sustain: 0.6, release: 0.18, tremoloRate: 7, tremoloDepth: 0.4 },
  ],
  // 2-4's ships' whistle: a steam horn on A and E with the breath of the boiler in it, held a moment as she
  // gets ready to leave and again as she casts off.
  'ship-whistle': [
    { wave: 'square', at: 0, dur: 0.6, freq: hz(45), freqEnd: hz(46), gain: 0.14, duty: 0.4, attack: 0.05, decay: 0.05, sustain: 0.9, release: 0.1, lowpass: 1300, vibratoRate: 5, vibratoDepth: 0.14 },
    { wave: 'square', at: 0, dur: 0.6, freq: hz(52), freqEnd: hz(53), gain: 0.13, duty: 0.4, attack: 0.05, decay: 0.05, sustain: 0.9, release: 0.1, lowpass: 1700, vibratoRate: 5, vibratoDepth: 0.14 },
    { wave: 'triangle', at: 0.01, dur: 0.59, freq: hz(57), freqEnd: hz(58), gain: 0.14, attack: 0.05, sustain: 0.9, release: 0.1 },
    { wave: 'noise', at: 0, dur: 0.6, freq: 0, gain: 0.08, attack: 0.03, decay: 0.1, sustain: 0.6, release: 0.12, highpass: 1500, lowpass: 6500, seed: 643 },
  ],
  // The Clockmaker's room 4: a higher wooden tick on beats 1 to 3 (0, 60, 120), the deep boom of a
  // blow at 42, 102 and 162, and the quiet wind heard alone through the calm.
  'clockmaker-tick': [
    { wave: 'square', at: 0, dur: 0.045, freq: 1650, freqEnd: 1180, gain: 0.26, duty: 0.3, attack: 0.001, decay: 0.045, sustain: 0, lowpass: 5400 },
    { wave: 'triangle', at: 0.004, dur: 0.06, freq: 2300, gain: 0.12, attack: 0.001, decay: 0.06, sustain: 0 },
  ],
  'clockmaker-blow': [
    { wave: 'sine', at: 0, dur: 0.45, freq: 86, freqEnd: 32, gain: 0.68, attack: 0.002, decay: 0.45, sustain: 0 },
    { wave: 'sine', at: 0.012, dur: 0.34, freq: 54, freqEnd: 27, gain: 0.36, attack: 0.002, decay: 0.34, sustain: 0 },
    { wave: 'noise', at: 0, dur: 0.32, freq: 0, gain: 0.28, attack: 0.002, decay: 0.32, sustain: 0, lowpass: 420, seed: 701 },
    { wave: 'square', at: 0, dur: 0.05, freq: 140, freqEnd: 58, gain: 0.12, attack: 0.001, decay: 0.05, sustain: 0, lowpass: 900 },
  ],
  'clockmaker-wind': [
    { wave: 'noise', at: 0, dur: 0.55, freq: 420, freqEnd: 920, gain: 0.16, attack: 0.12, decay: 0.1, sustain: 0.6, release: 0.18, highpass: 180, lowpass: 1500, seed: 703 },
    { wave: 'sine', at: 0, dur: 0.5, freq: 96, freqEnd: 88, gain: 0.11, attack: 0.15, decay: 0.1, sustain: 0.5, release: 0.15 },
  ],
}

/** Every recipe id: the 17 events of 1-1, the world-1 entity, Baron and harbour recipes, then the later ones. */
export const RECIPE_IDS: readonly RecipeId[] = [
  ...GAME_EVENTS,
  'spike-beetle',
  'gust-wing',
  'chaser-bot',
  'nimbus',
  'piston',
  'piston-warn',
  'windmill',
  'echo-door',
  'baron-hit',
  'baron-telegraph',
  'baron-defeat',
  ...FISTS_EVENTS,
  ...FERRY_EVENTS,
  ...OX_EVENTS,
  ...WORLD3_EVENTS,
  ...SEED_EVENTS,
  ...CLOCK_EVENTS,
  ...REFLECTION_EVENTS,
  ...CATHEDRAL_EVENTS,
  ...HARBOUR_EVENTS,
  ...WAY_EVENTS,
  ...WORLD5_EVENTS,
  ...CLOCKMAKER_EVENTS,
  ...LAMP_EVENTS,
  ...WORLD4_EVENTS,
  ...SHIP_EVENTS,
  ...RELIC_EVENTS,
  ...SECRET_EVENTS,
  ...LATER_RECIPES,
]
