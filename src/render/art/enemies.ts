// The two 1-1 hazards. Every frame faces left (their walking direction at spawn); the atlas mirrors
// them for the right. Sprites are drawn 18 px wide around 16 px hitboxes and stand on the hitbox
// floor (spec § 4 Hitbox and Sprite Sizes).

import type { Keys, Mask } from './mask.ts'

export const GOOMBA_KEYS: Keys = {
  o: 'outline',
  a: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  w: 'white',
  f: 'steel',
  F: 'steelLight',
  r: 'copper',
}

/** Gear-Goomba: a walking brass cog with a grumpy face. 18×18. */
export const GOOMBA_WALK: readonly Mask[] = [
  [
    '......oo..oo......',
    '...oo.oaooao.oo...',
    '..ohaooahhaaooaso.',
    '...ohaaaaaaaaaso..',
    '.ooahaaaaaaaaaasoo',
    'ohaaaoooaaaoooaaso',
    'oaaaawwoaaowwaaaso',
    '.oaaawooaaoowaaso.',
    'ohaaaaaaaaaaaaaaso',
    '.ooaaaorrrrroaasoo',
    '..oaaaaoooooaaaso.',
    '.ohaaaaaaaaaaaaso.',
    '..oo.osaaaaso.oo..',
    '......oooooo......',
    '.....offo.offo....',
    '....offFo..ofFo...',
    '....offFo..ofFFo..',
    '....ooooo..ooooo..',
  ],
  [
    '..................',
    '......oo..oo......',
    '...oo.oaooao.oo...',
    '..ohaooahhaaooaso.',
    '...ohaaaaaaaaaso..',
    '.ooahaaaaaaaaaasoo',
    'ohaaaoooaaaoooaaso',
    'oaaaawwoaaowwaaaso',
    '.oaaawooaaoowaaso.',
    'ohaaaaaaaaaaaaaaso',
    '.ooaaaorrrrroaasoo',
    '..oaaaaoooooaaaso.',
    '.ohaaaaaaaaaaaaso.',
    '..oo.osaaaaso.oo..',
    '.....ooooooo......',
    '....offFoofFo.....',
    '...offFo..offFo...',
    '...oooo....oooo...',
  ],
]

/** Flattened under a stomp: 18 wide, pressed onto the floor. */
export const GOOMBA_SQUASH: Mask = [
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..o.oo.oo.oo.oo...',
  '.ohoahoahoahoaho..',
  'ooaaaaaaaaaaaaasoo',
  'oaaaoxoaaaaoxoaaso',
  'osssssssssssssssso',
  '.offFo.......offo.',
  '.ooooo.......oooo.',
].map((row) => row.replace(/x/g, 'o'))

export const TURTLE_KEYS: Keys = {
  o: 'outline',
  g: 'leaf',
  G: 'leafDark',
  w: 'white',
  e: 'outline',
  a: 'brass',
  r: 'copper',
  k: 'copperDark',
  h: 'brassLight',
  f: 'steel',
  F: 'steelLight',
}

/** Steam-Turtle: a copper-shelled turtle with a steam stack. 18×27, faces left. */
export const TURTLE_WALK: readonly Mask[] = [
  [
    '...........ooo....',
    '..........owwwo...',
    '...oooo...owwwo...',
    '..ogggGo...owo....',
    '.oggggGGo..ofFo...',
    'owwgggggo..ofFo...',
    'oweggggGo.oofFoo..',
    'oweggggGo.oaaaao..',
    'oggggggGooarrrrao.',
    '.oGgggGoaarrhhrrao',
    '..ooggGoarrhrrrrko',
    '...oggGoarrrrarrko',
    '...oggggarrrrrrrko',
    '..oggggoarrarrrrko',
    '..ogwwgoarrrrrrrko',
    '..ogwwgoarrrarrkko',
    '..ogwwgoarrrrrrkko',
    '..oggggoakkkkkkkao',
    '...oggGoaaaaaaaaoo',
    '...ogggGoooooooo..',
    '...oggGGo..ogggo..',
    '...oggGo...oggGo..',
    '..ogggGo...oggGo..',
    '..offfo...offfo...',
    '.offFFo..offFFo...',
    '.offFFo..offFFo...',
    '.oooooo..oooooo...',
  ],
  [
    '..................',
    '.........ooo......',
    '........owwwo.....',
    '...oooo..owwwo....',
    '..ogggGo..ooo.....',
    '.oggggGGo..ofFo...',
    'owwgggggo..ofFo...',
    'oweggggGo.oofFoo..',
    'oweggggGo.oaaaao..',
    'oggggggGooarrrrao.',
    '.oGgggGoaarrhhrrao',
    '..ooggGoarrhrrrrko',
    '...oggGoarrrrarrko',
    '...oggggarrrrrrrko',
    '..oggggoarrarrrrko',
    '..ogwwgoarrrrrrrko',
    '..ogwwgoarrrarrkko',
    '..oggggoakkkkkkkao',
    '...oggGoaaaaaaaaoo',
    '...ogggGoooooooo..',
    '....oggGo.ogggo...',
    '....oggGo.oggGo...',
    '...oggGo...oggGo..',
    '...offo....offfo..',
    '..offFo...offFFo..',
    '..offFo...offFFo..',
    '..ooooo...oooooo..',
  ],
]

/**
 * The stomped shell: a copper dome on a brass rim with its steam stack. 18×18, filling its box so
 * the 16×16 hitbox is never larger than what the player sees.
 */
function shell(stackDx: number, glintX: number): Mask {
  const top = (row: string): string => {
    const chars = '..................'.split('')
    const start = Math.floor((18 - row.length) / 2) + stackDx
    for (let i = 0; i < row.length; i++) if (row[i] !== '.') chars[start + i] = row[i]
    return chars.join('')
  }
  const body = [
    '....oaaaaaaaao....',
    '...oarrrrrrrrao...',
    '..oarrrrrrrrrrao..',
    '..oarrarrrrrarao..',
    '.oarrrrrrarrrrrao.',
    '.oarrrarrrrrrarao.',
    'oarrrrrrrrrrrrrrao',
    'oarrrarrrrrrrarrao',
    'oarrrrrrrarrrrrrao',
    'oakkkkkkkkkkkkkkao',
    'oaaaaaaaaaaaaaaaao',
    '.owwwwwwwwwwwwwwo.',
    '.owwwwwwwwwwwwwwo.',
    '..owwwwwwwwwwwwo..',
    '...oooooooooooo...',
  ].map((row, y) => {
    // The brass glint: two pixels on the dome's upper rows, swept round by the spin.
    if (y !== 1 && y !== 2) return row
    const chars = row.split('')
    for (const x of [glintX, glintX + 1]) if (chars[x] === 'r') chars[x] = 'h'
    return chars.join('')
  })
  return [top('oo'), top('ofFo'), top('ooofFooo'), ...body]
}

export const SHELL_REST: Mask = shell(0, 9)

/** A kicked shell spinning: the stack and the glint sweep round. 4 frames. */
export const SHELL_SPIN: readonly Mask[] = [shell(0, 9), shell(2, 11), shell(0, 5), shell(-2, 7)]

// ---- World 1's new enemies and Nimbus (spec § 4 Enemies, Nimbus) --------------------------------
// Each is drawn 18×18 around its 16×16 hitbox (89 % per axis, spec § 4 Hitbox and Sprite Sizes) and
// faces left; the atlas mirrors it for the right. Feet stand on the hitbox floor (bottom row).

export const SPIKE_BEETLE_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  c: 'copperLight',
  k: 'copperDark',
  s: 'steel',
  S: 'steelLight',
  w: 'white',
}

/** Spike-Beetle: a copper beetle with a steel-spiked back. 18×18, faces left, walks on legs. */
export const SPIKE_BEETLE_WALK: readonly Mask[] = [
  [
    '......o...o...o...',
    '.....oso.osoo.....',
    '....osssosssso....',
    '...osssssssssso...',
    '..obbbbbbbbbbbbo..',
    '.obccccccccccccbo.',
    'obccccccccccccccbo',
    'occcccccccccccccco',
    'occwccccccccwcccco',
    'occcccccccccccccco',
    'obcccckkkkkkccccbo',
    '.obccccccccccccbo.',
    '..obbbbbbbbbbbbo..',
    '...o.o......o.o...',
    '...o.o......o.o...',
    '..o..o......o..o..',
    '..o..o......o..o..',
    '.ooo.oo....oo.ooo.',
  ],
  [
    '......o...o...o...',
    '.....oso.osoo.....',
    '....osssosssso....',
    '...osssssssssso...',
    '..obbbbbbbbbbbbo..',
    '.obccccccccccccbo.',
    'obccccccccccccccbo',
    'occcccccccccccccco',
    'occwccccccccwcccco',
    'occcccccccccccccco',
    'obcccckkkkkkccccbo',
    '.obccccccccccccbo.',
    '..obbbbbbbbbbbbo..',
    '..o.o........o.o..',
    '..o.o........o.o..',
    '.o..o........o..o.',
    '.o..o........o..o.',
    'ooo.oo......oo.ooo',
  ],
]

export const GUST_WING_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  s: 'steel',
  S: 'steelLight',
  w: 'white',
}

/** Gust-Wing: a brass-winged flyer, wings up then down. 18×18, faces left. */
export const GUST_WING_FLY: readonly Mask[] = [
  [
    'oo..............oo',
    'osso..........osso',
    'osSso........osSso',
    '.osSso......osSso.',
    '.osSSso....osSSso.',
    '..osSSso..osSSso..',
    '..osSbbbbbbbbSso..',
    '...obwwbbbbwwbo...',
    '...obbbbbbbbbbo...',
    '...obbbbbbbbbbo...',
    '..oobbbbbbbbbboo..',
    '..obbbbbbbbbbbbo..',
    '..obbbbbbbbbbbbo..',
    '...obbbbbbbbbbo...',
    '...obbbbbbbbbbo...',
    '....oobbbbbboo....',
    '....oooooooooo....',
    '.....oo....oo.....',
  ],
  [
    '..................',
    'oo..............oo',
    'osso..........osso',
    'osSso........osSso',
    '.osSso......osSso.',
    '.osSSso....osSSso.',
    '..osSSso..osSSso..',
    '...osSbbbbbbSsso..',
    '...obwwbbbbwwbo...',
    '...obbbbbbbbbbo...',
    '..oobbbbbbbbbboo..',
    '..obbbbbbbbbbbbo..',
    '..obbbbbbbbbbbbo..',
    '...obbbbbbbbbbo...',
    '..oobbbbbbbbbboo..',
    '...obbbbbbbbbbo...',
    '....oooooooooo....',
    '.....oo....oo.....',
  ],
]

export const CHASER_BOT_KEYS: Keys = {
  o: 'outline',
  s: 'steelMid',
  S: 'steelPale',
  w: 'white',
  c: 'copperLight',
  k: 'copperLight',
}

/** Chaser-Bot: a boxy steel hunter with copper treads and two white optics. 18×18, faces left. */
export const CHASER_BOT_WALK: readonly Mask[] = [
  [
    '...oooooooooooo...',
    '..osssssssssssso..',
    '.osSSSSSSSSSSSSso.',
    '.oswwsssssswwsso..',
    '.oswwsssssswwsso..',
    'osssssssssssssssso',
    '.ossskkkkkkkssssso',
    '.osssssssssssssso.',
    '..osssssssssssso..',
    '..oscccssssccsso..',
    '..oscccssssccsso..',
    '...oooooooooooo...',
    '..okk........kko..',
    '..okk........kko..',
    '..okk........kko..',
    '..okk........kko..',
    '..okk........kko..',
    '.okkk........kkko.',
  ],
  [
    '...oooooooooooo...',
    '..osssssssssssso..',
    '.osSSSSSSSSSSSSso.',
    '.oswwsssssswwsso..',
    '.oswwsssssswwsso..',
    'osssssssssssssssso',
    '.ossskkkkkkkssssso',
    '.osssssssssssssso.',
    '..osssssssssssso..',
    '..oscccssssccsso..',
    '..oscccssssccsso..',
    '...oooooooooooo...',
    '...okk......kko...',
    '...okk......kko...',
    '...okk......kko...',
    '...okk......kko...',
    '...okk......kko...',
    '..okkk......kkko..',
  ],
]

export const NIMBUS_KEYS: Keys = {
  o: 'outline',
  w: 'cloudShade',
  W: 'white',
  S: 'steelLight',
  e: 'echo',
}

/** Nimbus: a small white cloud with steel goggle-bands and cyan eyes. 18×18, floats. */
export const NIMBUS_FLY: readonly Mask[] = [
  [
    '.....oooooooo.....',
    '...oowwwwwwwwoo...',
    '..owwwwwwwwwwwwo..',
    '.owwSSwwwwwwSSwwo.',
    '.owwSewwwwwwSewwo.',
    '.owwwwwwwwwwwwwwo.',
    'owwwwwwwwwwwwwwwwo',
    'owwwwwwwwwwwwwwwwo',
    '.owwwwwwwwwwwwwwo.',
    '.oowwwwwwwwwwwwoo.',
    '..oowwwwwwwwwwoo..',
    '...oowwwwwwwwoo...',
    '..ooowwwwwwwwooo..',
    '.owwwwwwwwwwwwwwo.',
    '.owwWWWWWWWWWWwwo.',
    '.owwwwwwwwwwwwwwo.',
    '..owwwwwwwwwwwwo..',
    '..oowwwoooowwwoo..',
  ],
  [
    '.....oooooooo.....',
    '...oowwwwwwwwoo...',
    '..owwwwwwwwwwwwo..',
    '.owwwwSSwwSSwwwwo.',
    '.owwwwSewwSewwwwo.',
    '.owwwwwwwwwwwwwwo.',
    'owwwwwwwwwwwwwwwwo',
    'owwwwwwwwwwwwwwwwo',
    '.owwwwwwwwwwwwwwo.',
    '.oowwwwwwwwwwwwoo.',
    '..oowwwwwwwwwwoo..',
    '...oowwwwwwwwoo...',
    '..ooowwwwwwwwooo..',
    '.owwwwwwwwwwwwwwo.',
    '.owwWWWWWWWWWWwwo.',
    '.owwwwwwwwwwwwwwo.',
    '..owwwwwwwwwwwwo..',
    '..oowwwoooowwwoo..',
  ],
]

// ---- World 3's Glow-Bat -------------------------------------------------------------------------
// Ink violet with a cyan and rose glow, so it reads on Prism Hollow's dark backgrounds as well as on
// the daylit ones. 18×18 around its 16×16 hitbox, faces left; the atlas mirrors it for the right.
export const GLOW_BAT_KEYS: Keys = {
  o: 'outline',
  V: 'violet',
  v: 'violetDark',
  L: 'violetLight',
  c: 'glowCyan',
  r: 'glowRose',
  w: 'white',
}

/** Hovering at its place: wings gently flapping, soft cyan eyes and belly glow. 2 frames. */
export const GLOW_BAT_HOVER: readonly Mask[] = [
  [
    'oo..............oo',
    'oVvo..........ovVo',
    'oVvvo........ovvVo',
    '.oVvvo......ovvVo.',
    '.oVvvo......ovvVo.',
    '..oVvvo....ovvVo..',
    '.....oVvvvvVo.....',
    '.....oVcVcVVo.....',
    '.....oVvccvVo.....',
    '.....oVvvvvVo.....',
    '......oVvvvVo.....',
    '......oVvvVo......',
    '.......oVvVo......',
    '.......oVvvo......',
    '........oVvo......',
    '........oVvo......',
    '........oVvo......',
    '........oVo.......',
  ],
  [
    '..................',
    'oo..............oo',
    'oVvo..........ovVo',
    'oVvvo........ovvVo',
    '.oVvvo......ovvVo.',
    '..oVvvo....ovvVo..',
    '.....oVvvvvVo.....',
    '.....oVcVcVVo.....',
    '.....oVvccvVo.....',
    '.....oVvvvvVo.....',
    '......oVvvvVo.....',
    '......oVvvVo......',
    '.......oVvVo......',
    '.......oVvvo......',
    '........oVvo......',
    '........oVvo......',
    '........oVvo......',
    '........oVo.......',
  ],
]

/** Announcing the dive: wings raised high and the glow pulsing rose then cyan. 2 frames. */
export const GLOW_BAT_ANNOUNCE: readonly Mask[] = [
  [
    'oo..............oo',
    'oVVo..........oVVo',
    'oLVo..........oVLo',
    'oLvVo........oVvLo',
    '.oLvVo......oVvLo.',
    '..oLvvo....ovvLo..',
    '.....oVrrrrVo.....',
    '.....oVcwwcVo.....',
    '.....oVrccrVo.....',
    '.....oVrrrrVo.....',
    '......oVrrVo......',
    '......oVrrVo......',
    '.......oVrVo......',
    '.......oVrVo......',
    '........oVo.......',
    '........oVo.......',
    '........oVo.......',
    '........oVo.......',
  ],
  [
    'oo..............oo',
    'oLLo..........oLLo',
    'oLrVo........oVrLo',
    'oLrvVo......oVvrLo',
    '.oLrvVo....oVvrLo.',
    '..oLrvvo..ovvrLo..',
    '.....oVccccVo.....',
    '.....oVrwwrVo.....',
    '.....oVcrrcVo.....',
    '.....oVccccVo.....',
    '......oVccVo......',
    '......oVccVo......',
    '.......oVcVo......',
    '.......oVcVo......',
    '........oVo.......',
    '........oVo.......',
    '........oVo.......',
    '........oVo.......',
  ],
]

/** Diving at the locked spot: wings swept up, body pointed down with a cyan trail. 2 frames. */
export const GLOW_BAT_DIVE: readonly Mask[] = [
  [
    'oo..............oo',
    '.oo............oo.',
    'oVVo..........oVVo',
    'oVvVo........oVvVo',
    '.oVvVo......oVvVo.',
    '..oVvvoooooovvVo..',
    '...oVvVrrrrVvVo...',
    '...oVvVcwwcVvVo...',
    '....oVvvrrvvvVo...',
    '.....oVvrrvVo.....',
    '......oVvvVo......',
    '......oVvVo.......',
    '.....oVvVo........',
    '.....oVvVo........',
    '....oVcVo.........',
    '....ocVo..........',
    '.....oVo..........',
    '......o...........',
  ],
  [
    '..................',
    'oo..............oo',
    '.oo............oo.',
    'oVVo..........oVVo',
    'oVvVo........oVvVo',
    '.oVvVoooooooVvVo..',
    '..oVvVrrrrVvVo....',
    '..oVvVcwwcVvVo....',
    '...oVvvrrvvvVo....',
    '....oVvrrvVo......',
    '.....oVvvVo.......',
    '.....oVvVo........',
    '....oVvVo.........',
    '....oVcVo.........',
    '...ocVo...........',
    '....oVo...........',
    '.....o............',
    '......o...........',
  ],
]

/** The safe pause at the dive spot: wings drooped and the glow dimmed to violet. Held pose. */
export const GLOW_BAT_RECOVER: Mask = [
  'oo..............oo',
  'oVvo..........ovVo',
  'oVvvo........ovvVo',
  '.oVvvo......ovvVo.',
  '..oVvvo....ovvVo..',
  '...oVvvo..ovvVo...',
  '.....oVvvvvVo.....',
  '.....oVvvvvVo.....',
  '.....oVvccvVo.....',
  '.....oVvvvvVo.....',
  '......oVvvVo......',
  '......oVvVo.......',
  '.......oVvVo......',
  '.......oVvvo......',
  '........oVvo......',
  '........oVvo......',
  '........oVvo......',
  '........oVo.......',
]

export const GLOW_BAT_AURA_KEYS: Keys = {
  c: 'glowCyan',
  r: 'glowRose',
}

/**
 * The Glow-Bat's announce glow: a pulsing speckled halo drawn behind the bat while it announces and
 * dives, so the telegraph reads at a glance. Loose pixels (fx), 30×30, two frames.
 */
export const GLOW_BAT_AURA: readonly Mask[] = [
  [
    '..............................',
    '..............................',
    '..............................',
    '...........c.r.r.c.c..........',
    '........c.cccrrrrcc.c.........',
    '.......r.cc........ccr........',
    '......r.r............rr.......',
    '.....r.r..............rr......',
    '....c.r................rr.....',
    '.....c..................cc....',
    '....cc..................c.c...',
    '...cc....................c....',
    '....c....................cc...',
    '...rr....................r....',
    '....r....................rr...',
    '...rr....................r....',
    '....r....................rr...',
    '...cc....................c....',
    '....c....................cc...',
    '...c.c..................cc....',
    '....cc..................c.....',
    '.....rr................r.c....',
    '......rr..............r.r.....',
    '.......rr............r.r......',
    '........rcc........cc.r.......',
    '.........c.ccrrrrccc.c........',
    '..........c.c.r.r.c...........',
    '..............................',
    '..............................',
    '..............................',
  ],
  [
    '..............................',
    '.............c.c.c............',
    '..........r.r.c.c.r.r.........',
    '.......r.r.rrccccrrr.r........',
    '......c.rr..........r.c.......',
    '.....c.cc............ccc......',
    '....c.c................cc.....',
    '...r.c..................cc....',
    '....rc..................c.r...',
    '...rr....................r.r..',
    '..r.......................r...',
    '...r......................rr..',
    '..rr......................r.c.',
    '.c.c......................cc..',
    '..cc......................c.c.',
    '.c.c......................cc..',
    '..cc......................c.c.',
    '.c.r......................rr..',
    '..rr......................r...',
    '...r.......................r..',
    '..r.r....................rr...',
    '...r.c..................cr....',
    '....cc..................c.r...',
    '.....cc................c.c....',
    '......ccc............cc.c.....',
    '.......c.r..........rr.c......',
    '........r.rrrccccrr.r.r.......',
    '.........r.r.c.c.r.r..........',
    '............c.c.c.............',
    '..............................',
  ],
]

export const MIRROR_SLIME_KEYS: Keys = {
  o: 'outline',
  V: 'violet',
  v: 'violetDark',
  L: 'violetLight',
  R: 'rose',
  r: 'roseDark',
  p: 'roseLight',
  w: 'white',
}

/**
 * The Mirror-Slime at rest: a round mirror-glass blob, violet above and rose below, with a white
 * reflection on its upper left. Two frames of a slow wobble. 18×18.
 */
export const MIRROR_SLIME_REST: readonly Mask[] = [
  [
    '.......oooo.......',
    '.....ooLLLLoo.....',
    '...ooLLLwwVVoo....',
    '..oLLLwwVVVVVvo...',
    '.oLLwwVVVVVVvvvo..',
    '.oLVwVVVVVVVvvvvo.',
    'oLLVVVVVVVVVvvvvo.',
    'oLVVVVVVVVVVVvvvo.',
    'oLVVVVVVVVVVVvvvvo',
    'oLVVVVVVVVVVVvvvvo',
    'oLVVVVVVVVVVVvvvvo',
    'oRRRRRRRRRRRRRrrro',
    'oRRRRRRRRRRRRRrrro',
    'oRpRRRRRRRRRRrrrro',
    'oRRRRRRRRRRRRrrrro',
    '.oRRRRRRRRRRRrrro.',
    '..ooRRRRRRRRRrro..',
    '...oooooooooooo...',
  ],
  [
    '..................',
    '......oooooo......',
    '....ooLLLLLLoo....',
    '...oLLLwwVVVVvo...',
    '..oLLwwVVVVVVvvo..',
    '.oLVwVVVVVVVVvvvo.',
    '.oLVVVVVVVVVVVvvvo',
    'oLLVVVVVVVVVVVvvvo',
    'oLVVVVVVVVVVVVvvvo',
    'oLVVVVVVVVVVVVvvvo',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRRrro',
    'oRpRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRrrro',
    '.oRRRRRRRRRRRRrro.',
    '..ooRRRRRRRRRRoo..',
    '....oooooooooo....',
  ],
]

/**
 * Announcing the leap: the blob coils flat and pulses bright, a white sheen sweeping across the
 * rose glass. Two frames, 18×18, sitting a little lower than the rest pose.
 */
export const MIRROR_SLIME_ANNOUNCE: readonly Mask[] = [
  [
    '..................',
    '..................',
    '.....oooooooo.....',
    '...ooLLLLLLLLoo...',
    '..oLLwwppwwVVVvo..',
    '.oLLwwppppppVVvvo.',
    '.oLLwppppppppVVvo.',
    'oLLpppppppppppVvo.',
    'oLLppppppppppppvvo',
    'oLLpppppppppppppvo',
    'oRRRRRRRRRRRRRRvvo',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRrrro',
    'oRRRRRRRRRRRRRrrro',
    '.oRRRRRRRRRRRRrro.',
    '..ooRRRRRRRRRRoo..',
    '....oooooooooo....',
  ],
  [
    '......oooooo......',
    '.....oooooooo.....',
    '...ooLLLLLLLLoo...',
    '..oLLVVVVVVVVVvo..',
    '.oLLwwVVVVVVVVVvvo',
    'oLLVwwppppVVVVVvvo',
    'oLLVVwwpppppVVVvvo',
    'oLLVVVVwwpppppVVvo',
    'oLLVVVVVVwwppppVvo',
    'oLLVVVVVVVVwwpppvo',
    'oRRVVVVVVVVVVwwpvo',
    'oRRRRRRRRRRRRRRvvo',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRrrro',
    'oRRRRRRRRRRRRRrrro',
    '.oRRRRRRRRRRRRrro.',
    '..ooRRRRRRRRRRoo..',
    '....oooooooooo....',
  ],
]

/**
 * Leaping along its arc: the blob stretches tall on the way up, then flattens wide mid-spin, its
 * sheen a bright coin across the glass. Two frames, 18×18.
 */
export const MIRROR_SLIME_LEAP: readonly Mask[] = [
  [
    '.......oooo.......',
    '.....ooLLLLoo.....',
    '....oLLLwwVVo.....',
    '...oLLwwVVVVvo....',
    '...oLVwVVVVVVvo...',
    '..oLLVVVVVVVVvvo..',
    '..oLVVVVVVVVVvvo..',
    '..oLVVVVVVVVVvvvo.',
    '..oLVVVVVVVVVvvvo.',
    '..oLVVVVVVVVVvvvo.',
    '..oRRRRRRRRRRrrro.',
    '..oRRRRRRRRRRrrro.',
    '..oRRRRRRRRRRrrro.',
    '..oRRRRRRRRRrrrro.',
    '...oRRRRRRRRrrro..',
    '...oRRRRRRRrrrro..',
    '....ooRRRRRRoo....',
    '.....oooooooo.....',
  ],
  [
    '..................',
    '..................',
    '....oooooooooo....',
    '..ooLLLLLLwwLLoo..',
    '.oLLwwVVVVVVVVVvo.',
    'oLLVVVVVVVVVVVVvvo',
    'oLLVVVVVVVVVVVVvvo',
    'oLLVVVVVVVVVVVVvvo',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRRrro',
    'oRRRRRRRRRRRRRrrro',
    '.oRRRRRRRRRRRRrro.',
    '.oRRRRRRRRRRRRrro.',
    '..ooRRRRRRRRRRoo..',
    '....oooooooooo....',
  ],
]

/** Squashed flat by a stomp: a rose-and-violet puddle on the floor, harmless until it re-forms. 18×18. */
export const MIRROR_SLIME_SQUASH: Mask = [
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '..................',
  '...oooooooooooo...',
  '..oLLLLLLRRRRRoo..',
  '.oLLVVVVVVVRRRRRo.',
  '.oLLVVVVVVVRRRRro.',
  'oLLVVVVVVVVRRRRrro',
  'oRRRRRRRRRRRRRRrro',
  '.oRRRRRRRRRRRRRrro',
  '..oooooooooooooo..',
]

export const MIRROR_SLIME_AURA_KEYS: Keys = {
  p: 'roseLight',
  w: 'white',
  L: 'violetLight',
  R: 'rose',
}

/**
 * The Mirror-Slime's announce-and-leap shine: a loose ring of rose and violet sparkles drawn behind
 * the sprite while it announces and leaps, so the telegraph reads at a glance. 26×26, two frames.
 */
export const MIRROR_SLIME_AURA: readonly Mask[] = [
  [
    '..........................',
    '..........................',
    '...........p..............',
    '.....p............w.......',
    '...........L..............',
    '...w.............p........',
    '.........L................',
    '..............p...........',
    '.p....................L...',
    '....................p.....',
    '........p.................',
    '..........................',
    '..L...................w...',
    '..........................',
    '.............L............',
    '....p.....................',
    '..........................',
    '.w.........p..............',
    '...........R..............',
    '..................p.......',
    '...L......................',
    '.......p.............L....',
    '..........................',
    '.....w...........p........',
    '..........................',
    '..........................',
  ],
  [
    '..........................',
    '...........w..............',
    '.............p............',
    '...L......................',
    '..........p...............',
    '..............L...........',
    '.....p....................',
    '...................p......',
    '...w......................',
    '..............w...........',
    '.....L....................',
    '..p.......................',
    '.....................p....',
    '............R.............',
    '.................L........',
    '.......w..................',
    '..p.......................',
    '...............p..........',
    '.....L....................',
    '..........................',
    '.........p...........w....',
    '...................L......',
    '......L...................',
    '............p.............',
    '..........................',
    '..........................',
  ],
]
