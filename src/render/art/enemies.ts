// The two 1-1 hazards. Every frame faces left (their walking direction at spawn); the atlas mirrors
// them for the right. Sprites are drawn 18 px wide around 16 px hitboxes and stand on the hitbox
// floor (spec § 4 Hitbox and Sprite Sizes).

import { outlined, type Keys, type Mask } from './mask.ts'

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

/**
 * Prism Hollow's Spike-Beetle wears a tall crown of bright steel thorns, with a rose warning glow at
 * its base: the one thing a player must read before jumping on it is that its top is not a place to
 * land. Drawn over the beetle's own back in the cave kit only; the enemy itself is unchanged.
 */
export const SPIKE_BEETLE_CROWN_KEYS: Keys = {
  o: 'outline',
  w: 'white',
  S: 'steelPale',
  s: 'steelLight',
  R: 'roseLight',
}

export const SPIKE_BEETLE_CROWN: Mask = [
  '.........w........',
  '.........w........',
  '.....w..sws..w....',
  '.....w..sws..w....',
  '....swsSRsRSsws...',
  '..w.swsSRsRSsws.w.',
  '..wSRsRSRsRSSsRSw.',
  '.swsRsRSRsRSSsRSws',
  '.swsRsRSSsRSSsRSSs',
  'SRsRSsRSSsRSSsRSSR',
  'SRsRSsRSSsRSSsRSSR',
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

// ---- Brasswater Harbour's enemies ------------------------------------------------------------
// Each faces left; the atlas mirrors it for the right. The Crate-Crab is a wide wooden barrel-lid
// crab (23×18 around its 20×16 hitbox) with eye stalks, short legs and one big brass claw — its
// extended claw is the separate 22×12 `CRATE_CRAB_CLAW` sprite — so it never reads as the round brass
// Gear-Goomba. The Hook-Gull is a white-headed seabird with a swept steel wing (18×18 around its
// 16×16 hitbox), apart from the Gust-Wing's brass V.

export const CRATE_CRAB_KEYS: Keys = {
  o: 'outline',
  c: 'copper',
  C: 'copperLight',
  k: 'copperDark',
  b: 'brass',
  B: 'brassLight',
  d: 'brassDark',
  s: 'steel',
  S: 'steelLight',
  w: 'white',
  a: 'amber',
}

/** Crate-Crab patrolling: a wooden barrel lid on short legs, eyes on stalks, one brass claw held forward. 23×18. */
export const CRATE_CRAB_WALK: readonly Mask[] = [
  [
    '....SSSS....SSSS.......',
    '....SwwS....SwwS.......',
    '....SwwS....SwwS.......',
    '....SSSS....SSSS.......',
    '.....SsS.....SsS.......',
    '.....SsS.....SsS.......',
    '.....CCCCCCCCCCCCC.....',
    '...CcccccccccccccccC...',
    '.bBccckcccckcccckcccC..',
    'bBBbcckcccckcccckccccC.',
    'bBcbbckcccckcccckccccC.',
    'bBBbbckcccckcccckccccC.',
    'bBbbbBBBBBBBBBBBBBBBb..',
    'bBBbddddddddddddddddb..',
    'cCbbcckcccckcccckccCcCc',
    'cCcCcCcccccccccccCcCcCc',
    'cCcCc...cCc..cCc..cCcCc',
    'cCcCc...cCc..cCc..cCcCc',
  ],
  [
    '....SSSS....SSSS.......',
    '....SwwS....SwwS.......',
    '....SwwS....SwwS.......',
    '....SSSS....SSSS.......',
    '.....SsS.....SsS.......',
    '.....SsS.....SsS.......',
    '.....CCCCCCCCCCCCC.....',
    '...CcccccccccccccccC...',
    '.bBccckcccckcccckcccC..',
    'bBBbcckcccckcccckccccC.',
    'bBcbbckcccckcccckccccC.',
    'bBBbbckcccckcccckccccC.',
    'bBbbbBBBBBBBBBBBBBBBb..',
    'bBBbddddddddddddddddb..',
    '.cCccckcccckcccckcccCc.',
    '.cCccCcccccccccccCccCc.',
    '.cCcc...cCc..cCc..ccCc.',
    '.cCcc...cCc..cCc..ccCc.',
  ],
]

/** Crate-Crab winding up: its brass claw raised high and open, eyes glowing amber; the second frame trembles. */
export const CRATE_CRAB_WINDUP: readonly Mask[] = [
  [
    'bBB.BBSS....SSSS.......',
    'bBBbBBaS....SaaS.......',
    'bBB.BBaS....SaaS.......',
    'bBB.BBSS....SSSS.......',
    '.bBBbBBS.....SsS.......',
    '.bbBbbbS.....SsS.......',
    '..bBBbCCCCCCCCCCCC.....',
    '..bBbbcccccccccccccC...',
    '..CbBbkcccckcccckcccC..',
    '.CcccckcccckcccckccccC.',
    '.CcccckcccckcccckccccC.',
    '.CcccckcccckcccckccccC.',
    '..bBBBBBBBBBBBBBBBBBb..',
    '..bdddddddddddddddddb..',
    'cCcCcckcccckcccckccCcCc',
    'cCcCcCcccccccccccCcCcCc',
    'cCcCc...cCc..cCc..cCcCc',
    'cCcCc...cCc..cCc..cCcCc',
  ],
  [
    '.bBB.BB.....SSSS.......',
    '.bBBbBB.....SaaS.......',
    '.bBB.BB.....SaaS.......',
    '.bBB.BB.....SSSS.......',
    '..bBBbBB.....SsS.......',
    '..bbBbbb.....SsS.......',
    '...bBBb..CCCCCCCCC.....',
    '...bBbb..ccccccccccC...',
    '....bBb..cckcccckcccC..',
    '.CcccckcccckcccckccccC.',
    '.CcccckcccckcccckccccC.',
    '.CcccckcccckcccckccccC.',
    '..bBBBBBBBBBBBBBBBBBb..',
    '..bdddddddddddddddddb..',
    'cCcCcckcccckcccckccCcCc',
    'cCcCcCcccccccccccCcCcCc',
    'cCcCc...cCc..cCc..cCcCc',
    'cCcCc...cCc..cCc..cCcCc',
  ],
]

/** Crate-Crab snapping: the braced body, claw shot forward — the live claw is the separate `crate-crab-claw` sprite. */
export const CRATE_CRAB_SNAP: Mask = [
  '....SSSS....SSSS.......',
  '....SaaS....SaaS.......',
  '....SaaS....SaaS.......',
  '....SSSS....SSSS.......',
  '.....SsS.....SsS.......',
  '.....SsS.....SsS.......',
  '.....CCCCCCCCCCCCC.....',
  '...CcccccccccccccccC...',
  '..CccckcccckcccckcccC..',
  '.CcccckcccckcccckccccC.',
  'bbcccckcccckcccckccccC.',
  'bBbbcckcccckcccckccccC.',
  'bbbBBBBBBBBBBBBBBBBBb..',
  '..bdddddddddddddddddb..',
  'cCcCcckcccckcccckccCcCc',
  'cCcCcCcccccccccccCcCcCc',
  'cCcCc...cCc..cCc..cCcCc',
  'cCcCc...cCc..cCc..cCcCc',
]

/** The Crate-Crab's claw at full reach: an open brass pincer on an arm, drawn over the live claw box. 22×14. */
export const CRATE_CRAB_CLAW: Mask = [
  '......................',
  '..bbbbbbbbb...........',
  'bbbBBBBBBBB...........',
  'BBBbbbbbbbb...........',
  '..b....BBBBbbbbbbbbbbb',
  '..b....bbbbBBBBBBBBBBB',
  '.......bbbbbbddddddbbb',
  '.......bbbbbbddddddbbb',
  '.......bbbbBBBBBBBBBBB',
  '..b....BBBBbbbbbbbbbbb',
  '..bbbbbbbbb...........',
  'BBBBBBBBBBB...........',
  'bbbbbbbbbbb...........',
  '......................',
]

export const HOOK_GULL_KEYS: Keys = {
  o: 'outline',
  w: 'white',
  W: 'cream',
  s: 'steel',
  S: 'steelLight',
  a: 'amber',
  c: 'copper',
  r: 'refuse',
}

/** Hook-Gull in flight: a white-headed seabird with a swept steel wing, wings high then low. 18×18, faces left. */
export const HOOK_GULL_FLY: readonly Mask[] = [
  [
    '.........SSS......',
    '........SSSSS.....',
    '.......SSSSSSS....',
    '......SSSSSSSSS...',
    '.....SSSSSSSSSS...',
    '...wwwwSSSSSSSSS..',
    '..wwwwwwSSSSSSSSS.',
    'aawwwwwwSSSSSSSSSS',
    'aawwwwwwSSSSSSSSS.',
    '.awwwwwSSSSSSSSS..',
    '..wwwwWWSSSSSSS...',
    '...wwwWWSSSSSS....',
    '....wwWWSSSS......',
    '.....wWWSSS.......',
    '......wWWs........',
    '......c.c.........',
    '.....cc.cc........',
    '....cc...cc.......',
  ],
  [
    '..................',
    '..................',
    '...wwww...........',
    '..wwwwww..........',
    'aawwwwww....SS....',
    'aawwwwww...SSSS...',
    '.awwwwww..SSSSSS..',
    '..wwwwWW..SSSSSSSS',
    '...wwwWWSSSSSSSSSS',
    '....wwWWSSSSSSSSSS',
    '.....wWWSSSSSSSSS.',
    '......wWWSSSSSS...',
    '.......wWSSSSS....',
    '........wWSSS.....',
    '.......c.ws.......',
    '......cc..c.......',
    '.....cc...cc......',
    '....cc.....cc.....',
  ],
]

/** Hook-Gull locked on: wings raised high and eyes glowing amber, the visible tell before the dive. */
export const HOOK_GULL_LOCK: readonly Mask[] = [
  [
    '....SSS...........',
    '...SSSSS..........',
    '..SSSSSSS.........',
    '.SSSSSSSS.........',
    '.SSSSSSSSS........',
    '..wwwwSSSSSSS.....',
    '.wwwwwwSSSSSSS....',
    '.waawwwSSSSSSSSSS.',
    '.waawwwSSSSSSSSSSS',
    'aawwwwwSSSSSSSSSSS',
    '.awwwwWWSSSSSSS...',
    '..wwwWWSSSSSS.....',
    '...wwWWSSSS.......',
    '....wWWSSS........',
    '.....wWWs.........',
    '.....c.c..........',
    '....cc.cc.........',
    '...cc...cc........',
  ],
  [
    '.....SSS..........',
    '....SSSSS.........',
    '...SSSSSSS........',
    '..SSSSSSSS........',
    '..SSSSSSSSS.......',
    '..wwwwSSSSSSS.....',
    '.wwwwwwSSSSSSS....',
    '.waawwwSSSSSSSSSS.',
    '.waawwwSSSSSSSSSSS',
    'aawwwwwSSSSSSSSSSS',
    '.awwwwWWSSSSSSS...',
    '..wwwWWSSSSSS.....',
    '...wwWWSSSS.......',
    '....wWWSSS........',
    '.....wWWs.........',
    '.....c.c..........',
    '....cc.cc.........',
    '...cc...cc........',
  ],
]

/**
 * Hook-Gull on guard, where touching it hurts: turned to the viewer, both wings spread wide and beating, red eyes
 * under a frown and the beak open in a cry. No other pose of it is broad on both sides.
 */
export const HOOK_GULL_GUARD: readonly Mask[] = [
  [
    'S................S',
    'SS......ww......SS',
    'SSS....wwww....SSS',
    'SSSS.owwwwwwo.SSSS',
    'SSSSSwoowwoowSSSSS',
    'sSSSSwrrwwrrwSSSSs',
    'sSSSSwrraarrwSSSSs',
    '.sSSSwwaooawwSSSs.',
    '.sSSSSwaooawSSSSs.',
    '..sSSSWwwwwWSSSs..',
    '...sSSWwwwwWSSs...',
    '....sSWwwwwWSs....',
    '.....sWWwwWWs.....',
    '......WWwwWW......',
    '.......WWWW.......',
    '......cc..cc......',
    '.....ccc..ccc.....',
    '.....c.c..c.c.....',
  ],
  [
    '........ww........',
    '.......wwww.......',
    '.....owwwwwwo.....',
    '..SS.woowwoow.SS..',
    '.SSSSwrrwwrrwSSSS.',
    'SSSSSwrraarrwSSSSS',
    'SSSSSwwaooawwSSSSS',
    'SSSSSSwaooawSSSSSS',
    'sSSSSSWwwwwWSSSSSs',
    'sSSsSSWwwwwWSSsSSs',
    'sSs.sSWwwwwWSs.sSs',
    'ss...sWWwwWWs...ss',
    's.....WWwwWW.....s',
    '.......WWWW.......',
    '.......wwww.......',
    '......cc..cc......',
    '.....ccc..ccc.....',
    '.....c.c..c.c.....',
  ],
]

/** Hook-Gull mid-dive: wings folded to a dart, beak and talons thrust forward. Held for the dive. */
export const HOOK_GULL_DIVE: Mask = [
  '..........SSS.....',
  '.........SSSSS....',
  '........SSSSSSS...',
  '.......SSSSSSSS...',
  '......SSSSSSSSS...',
  '.....SSSSSSSSSS...',
  '....SSSSSSSSSSS...',
  '...SSSSSSSSSSSSSSS',
  '..wwwSSSSSSSSSSSSS',
  '.wwwwwwSSSSSSSSSSS',
  'aawwwwwSSSSSSSS...',
  '.aawwwWWSSSSSS....',
  '..cwwWWSSSSS......',
  '.cc.wWWSSSS.......',
  'cc...wWWs.........',
  '......ww..........',
  '.....c..c.........',
  '....cc..cc........',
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

export const ROYAL_BEETLE_KEYS: Keys = {
  o: 'outline',
  b: 'brassDark',
  c: 'brass',
  h: 'brassLight',
  k: 'copperDark',
  w: 'white',
  s: 'steelDeep',
  S: 'steelLight',
}

/**
 * Royal Beetle walking: a brass beetle with a bright back, an ordinary walker while a lamp burns.
 * 18x18, faces left.
 */
export const ROYAL_BEETLE_WALK: readonly Mask[] = [
  [
    '....oooooooooo....',
    '...ohhhhhhhhhho...',
    '..ohhcccccccccco..',
    '.ohccbbbbbbbbbcco.',
    '.ocbbbbbbbbbbbbco.',
    'ocbwbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbkkkkkkkkkkbbco',
    '.ocbbbbbbbbbbbbco.',
    '..occcccccccccco..',
    '...oooooooooooo...',
    '....o.o....o.o....',
    '...o..o....o..o...',
    '...o..o....o..o...',
    '..o...o....o...o..',
    '..o...o....o...o..',
    '.ooo.ooo..ooo.ooo.',
  ],
  [
    '....oooooooooo....',
    '...ohhhhhhhhhho...',
    '..ohhcccccccccco..',
    '.ohccbbbbbbbbbcco.',
    '.ocbbbbbbbbbbbbco.',
    'ocbwbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbkkkkkkkkkkbbco',
    '.ocbbbbbbbbbbbbco.',
    '..occcccccccccco..',
    '...oooooooooooo...',
    '.....o.o..o.o.....',
    '....o..o..o..o....',
    '...o...o..o...o...',
    '...o...o..o...o...',
    '..o....o..o....o..',
    '.ooo..ooo.ooo..ooo',
  ],
]


/**
 * Royal Beetle shaking: the last lamp has gone out and the spikes are about to push out. The body
 * jitters and dark shake ticks stand on both sides, so the warning reads at a glance. 18x18.
 */
export const ROYAL_BEETLE_SHAKE: readonly Mask[] = [
  [
    '....oooooooooo....',
    '...ohhhhhhhhhho...',
    '..ohhcccccccccco..',
    '.ohccbbbbbbbbbcco.',
    '.ocbbbbbbbbbbbbco.',
    'ocbwbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbkkkkkkkkkkbbco',
    '.ocbbbbbbbbbbbbco.',
    '..occcccccccccco..',
    '...oooooooooooo...',
    '.o..o.o....o.o..o.',
    '..o.o..o..o..o.o..',
    '.o..o..o..o..o..o.',
    '..o...o....o...o..',
    '..o...o....o...o..',
    '.ooo.ooo..ooo.ooo.',
  ],
  [
    '....oooooooooo....',
    '...ohhhhhhhhhho...',
    '..ohhcccccccccco..',
    '.ohccbbbbbbbbbcco.',
    '.ocbbbbbbbbbbbbco.',
    'ocbwbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbbbbbbbbbbbbbco',
    'ocbbkkkkkkkkkkbbco',
    '.ocbbbbbbbbbbbbco.',
    '..occcccccccccco..',
    '...oooooooooooo...',
    '..o.o.o....o.o.o..',
    '.o..o..o..o..o..o.',
    '..o.o..o..o..o.o..',
    '..o...o....o...o..',
    '..o...o....o...o..',
    '.ooo.ooo..ooo.ooo.',
  ],
]


/**
 * Royal Beetle with its spikes up: 20 px of dark spikes all around the body, 18x40. It hurts from
 * every side at once and is solid to Pip, so nobody walks through it.
 */
export const ROYAL_BEETLE_SPIKED: Mask = [
  '..o....o....o...o.',
  '..o....o....o...o.',
  '..o....o....o...o.',
  '..o....o....o...o.',
  '..o....o....o...o.',
  '.oso..oSo..oso.oSo',
  '.oso..oso..oSo.oso',
  '.oSo..oso..oso.oso',
  '.oso..oSo..oso.oSo',
  '.oso..oso..oSo.oso',
  '.oSo..oso..oso.oso',
  '.oso..oSo..oso.oSo',
  '.oso..oso..oSo.oso',
  '.oSo..oso..oso.oso',
  'oSssoosSsoossSosSo',
  'ossSssSssSssSssSso',
  'osSssSssSssSssSsso',
  'oSssSssSssSssSssSo',
  'ossSssSssSssSssSso',
  'osSssSssSssSssSsso',
  'oSssSssSssSssSssSo',
  'ossSssSssSssSssSso',
  'osSssSssSssSssSsso',
  'ooooSssSssSssSoooo',
  '....oooooooooo....',
  '...ohhhhhhhhhho...',
  '..ohhcccccccccco..',
  'oohccbbbbbbbbbccoo',
  'oocbbbbbbbbbbbbcoo',
  'ocbwbbbbbbbbbbbbco',
  'ocbbbbbbbbbbbbbbco',
  'ocbbbbbbbbbbbbbbco',
  'ocbbkkkkkkkkkkbbco',
  'oocbbbbbbbbbbbbcoo',
  'o.occcccccccccco.o',
  '...oooooooooooo...',
  '....o.o....o.o....',
  '...o..o....o..o...',
  '..o...o....o...o..',
  '.ooo.ooo..ooo.ooo.',
]


// ---- World 5's Royal Chaser (level 5-2 § 5) -----------------------------------------------------
// A plain look for the crowned helmet: 18 x 40 around a 16 x 36 box, feet on the box's floor. The
// helmet says who he is after, big enough to read from the edge of the view: after Pip a black visor with
// two large red eyes, after a ghost the ghost's own light: the whole visor and the clock in his chest shine
// light blue and there are no eyes. A turn has three frames (left, front, right) the renderer spreads over the 18 frames he
// stands and turns.
export const ROYAL_CHASER_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  c: 'brassDark',
  h: 'brassLight',
  w: 'white',
  s: 'steelDeep',
  S: 'steelMid',
  e: 'refuse',
  g: 'echo',
  G: 'echoRim',
  d: 'echoDeep',
}

/** One plain Royal Chaser frame. `view` is the way the mask is drawn (the atlas mirrors the right). */
function chaserPlain(o: {
  readonly eyes: 'pip' | 'ghost'
  readonly step: 0 | 1
  readonly view: 'left' | 'front' | 'right'
  readonly arm: 'down' | 'reach' | 'up'
  readonly lean: 0 | 1 | 2
}): Mask {
  const W = 18
  const H = 40
  const g: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => '.'))
  const put = (x: number, y: number, ch: string): void => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = ch
  }
  const rect = (x: number, y: number, w: number, h: number, ch: string): void => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, ch)
  }
  const foot = H - 1
  const lean = (y: number): number => (y > 26 ? 0 : y > 14 ? Math.min(o.lean, 1) : o.lean)
  // Three rollers on the floor's edge: the turn of the hub reads the step.
  for (const cx of [3, 9, 15]) {
    for (let y = foot - 4; y <= foot; y++) {
      for (let x = Math.floor(cx - 3.2); x <= Math.ceil(cx + 3.2); x++) {
        const d = Math.hypot(x - cx, y - (foot - 2))
        if (d > 3.2) continue
        put(x, y, d < 1.2 ? 'w' : 's')
      }
    }
    put(cx + (o.step === 0 ? -1 : 1), foot - 2, 'h')
  }
  // The base: two brass steps, a stud over each roller.
  rect(1, foot - 8, 16, 4, 'b')
  rect(1, foot - 8, 16, 1, 'h')
  rect(1, foot - 5, 16, 1, 'c')
  for (const x of [2, 8, 14]) rect(x, foot - 7, 2, 2, 'w')
  rect(2, foot - 10, 14, 2, 'b')
  rect(2, foot - 10, 8, 1, 'h')
  rect(10, foot - 9, 6, 1, 'c')
  // The body: a fluted column that widens to the base.
  for (let y = 15; y <= foot - 11; y++) {
    const dx = lean(y)
    const half = 4 + Math.floor((y - 15) / 6)
    for (let x = 9 - half - dx; x <= 9 + half - dx; x++) {
      const u = x - (9 - dx)
      put(x, y, Math.abs(u) >= half ? (u < 0 ? 'c' : 'b') : u < 0 ? 'h' : u === 2 && y % 3 === 0 ? 'c' : 'b')
    }
  }
  // The clock in his chest, at five minutes to twelve.
  const cx = 9 + lean(21)
  for (let y = 18; y <= 24; y++) {
    for (let x = cx - 3; x <= cx + 3; x++) {
      const d = Math.hypot(x - cx, y - 21)
      if (d < 2.2) put(x, y, o.eyes === 'ghost' ? 'g' : 'w')
      else if (d < 3.2) put(x, y, o.eyes === 'ghost' ? 'd' : y < 21 ? 'h' : 'c')
    }
  }
  put(cx, 20, 's')
  put(cx, 21, 's')
  put(cx + 1, 21, 's')
  // The collar.
  const cd = lean(14)
  for (let x = 4; x <= 14; x++) put(x + cd, 14, x % 2 === 0 ? 'h' : 'b')
  // The visor, six rows high: black with two red eyes, or full of the ghost's light.
  const visor = (x: number, w: number, eyes: readonly number[]): void => {
    rect(x, 5, w, 6, o.eyes === 'ghost' ? 'd' : 'o')
    if (o.eyes === 'ghost') {
      rect(x + 1, 6, w - 2, 4, 'g')
      rect(x + 1, 6, w - 2, 1, 'G')
    } else for (const ex of eyes) rect(ex, 6, 3, 4, 'e')
  }
  // The helmet: a barrel with a wide visor; front is the middle of a turn.
  const hd = lean(8) + (o.arm === 'up' ? -1 : 0)
  if (o.view === 'front') {
    for (let y = 3; y <= 13; y++) {
      const half = y === 3 ? 3 : y === 4 ? 4 : 5
      for (let x = 9 - half; x <= 9 + half; x++) {
        const u = x - 9
        put(x + hd, y, y <= 4 ? 'h' : Math.abs(u) >= half ? (u < 0 ? 'c' : 'b') : u < 0 ? 'h' : 'b')
      }
    }
    visor(4 + hd, 10, [5 + hd, 10 + hd])
    for (const x of [5, 9, 13]) rect(x + hd - 1, 0, 2, 3, 'h')
    rect(4 + hd, 3, 10, 1, 'b')
    if (o.arm === 'down') {
      rect(1 + hd, 16, 3, 6, 'h')
      rect(1 + hd, 22, 3, 2, 'b')
      rect(14 + hd, 16, 3, 6, 'h')
      rect(14 + hd, 22, 3, 2, 'b')
    } else if (o.arm === 'up') {
      rect(1 + hd, 8, 3, 8, 'h')
      rect(14 + hd, 8, 3, 8, 'h')
      rect(1 + hd, 5, 3, 3, 'b')
      rect(14 + hd, 5, 3, 3, 'b')
    } else {
      rect(13 + hd, 16, 4, 3, 'h')
      rect(16 + hd, 15, 2, 5, 'b')
    }
  } else {
    const faceRight = o.view === 'right'
    for (let y = 3; y <= 13; y++) {
      const half = y === 3 ? 3 : y === 4 ? 4 : 5
      for (let x = 9 - half; x <= 9 + half; x++) {
        put(x + hd, y, y <= 4 ? 'h' : x < 9 - half + 2 ? 'c' : x > 9 + half - 2 ? 'b' : y % 2 === 0 ? 'h' : 'b')
      }
    }
    visor((faceRight ? 6 : 3) + hd, 9, faceRight ? [7 + hd, 11 + hd] : [4 + hd, 8 + hd])
    for (const x of [5, 9, 13]) rect(x + hd - 1, 0, 2, 3, 'h')
    rect(4 + hd, 3, 10, 1, 'b')
    const ax = faceRight ? 13 : 2
    if (o.arm === 'down') {
      rect(ax + hd, 16, 3, 6, 'h')
      rect(ax + hd, 22, 3, 2, 'b')
    } else if (o.arm === 'reach') {
      rect(ax + hd, 16, 4, 3, 'h')
      rect((faceRight ? 17 : 1) + hd, 15, 1, 5, 'b')
    } else {
      rect(ax + hd, 8, 3, 8, 'h')
      rect(ax + hd, 5, 3, 3, 'b')
    }
  }
  return outlined(g.map((row) => row.join('')))
}

/** Royal Chaser standing, eyes on Pip. */
export const ROYAL_CHASER_STAND: Mask = chaserPlain({ eyes: 'pip', step: 0, view: 'left', arm: 'down', lean: 0 })
/** Royal Chaser rolling after Pip: two frames, the body leaning into the roll. */
export const ROYAL_CHASER_ROLL: readonly Mask[] = [
  chaserPlain({ eyes: 'pip', step: 0, view: 'left', arm: 'down', lean: 0 }),
  chaserPlain({ eyes: 'pip', step: 1, view: 'left', arm: 'down', lean: 1 }),
]
/** Royal Chaser turning: left, front, right — three frames across the 18 frames he stands and turns. */
export const ROYAL_CHASER_TURN: readonly Mask[] = [
  chaserPlain({ eyes: 'pip', step: 0, view: 'left', arm: 'down', lean: 0 }),
  chaserPlain({ eyes: 'pip', step: 0, view: 'front', arm: 'down', lean: 0 }),
  chaserPlain({ eyes: 'pip', step: 0, view: 'right', arm: 'down', lean: 0 }),
]
/** Royal Chaser standing at his prey's column, reaching for him. */
export const ROYAL_CHASER_REACH: Mask = chaserPlain({ eyes: 'pip', step: 0, view: 'left', arm: 'reach', lean: 0 })
/** Royal Chaser looking up at prey over his head, both hands raised. */
export const ROYAL_CHASER_LOOKUP: Mask = chaserPlain({ eyes: 'pip', step: 0, view: 'front', arm: 'up', lean: 0 })
/** Royal Chaser standing, his visor full of the ghost's light. */
export const ROYAL_CHASER_GHOST_STAND: Mask = chaserPlain({ eyes: 'ghost', step: 0, view: 'left', arm: 'down', lean: 0 })
/** Royal Chaser rolling after the ghost: two frames, the visor on the ghost. */
export const ROYAL_CHASER_GHOST_ROLL: readonly Mask[] = [
  chaserPlain({ eyes: 'ghost', step: 0, view: 'left', arm: 'down', lean: 0 }),
  chaserPlain({ eyes: 'ghost', step: 1, view: 'left', arm: 'down', lean: 1 }),
]
/** Royal Chaser turning on the ghost: left, front, right. */
export const ROYAL_CHASER_GHOST_TURN: readonly Mask[] = [
  chaserPlain({ eyes: 'ghost', step: 0, view: 'left', arm: 'down', lean: 0 }),
  chaserPlain({ eyes: 'ghost', step: 0, view: 'front', arm: 'down', lean: 0 }),
  chaserPlain({ eyes: 'ghost', step: 0, view: 'right', arm: 'down', lean: 0 }),
]
/** Royal Chaser reaching for the ghost. */
export const ROYAL_CHASER_GHOST_REACH: Mask = chaserPlain({ eyes: 'ghost', step: 0, view: 'left', arm: 'reach', lean: 0 })
/** Royal Chaser looking up at the ghost, both hands raised. */
export const ROYAL_CHASER_GHOST_LOOKUP: Mask = chaserPlain({ eyes: 'ghost', step: 0, view: 'front', arm: 'up', lean: 0 })

// The Thirteenth Hour's Dream-Eater: a round, low, dark-plum walker with two closed crescent eyes and a
// wide mouth. Its eyes open as two pale lamps and a pale ring closes over 30 frames when it smells an
// Echo; these are its two walk frames and its squash (the closing ring is drawn by the kit). 18x17,
// faces left, feet on the bottom row.
export const DREAM_EATER_KEYS: Keys = {
  o: 'outline',
  p: 'plum',
  d: 'plumDark',
  l: 'plumLight',
  e: 'plumEye',
}

export const DREAM_EATER_WALK: readonly Mask[] = [
  [
    '..................',
    '..................',
    '..................',
    '.....oooooooo.....',
    '...oolllpppppoo...',
    '..olllllpppppppo..',
    '..olllllpppppppo..',
    '.oplllllppppddddo.',
    '.opleeelppeeedddo.',
    '.oppppppppppddddo.',
    '.oppppppppppddddo.',
    '..oddooooooooddo..',
    '..odddoooooodddo..',
    '...ooddddddddoo...',
    '.....oooooooo.....',
    '....oo......oo....',
    '....oo......oo....',
  ],
  [
    '..................',
    '..................',
    '..................',
    '.....oooooooo.....',
    '...oolllpppppoo...',
    '..olllllpppppppo..',
    '..olllllpppppppo..',
    '.oplllllppppddddo.',
    '.opleeelppeeedddo.',
    '.oppppppppppddddo.',
    '.oppppppppppddddo.',
    '..oddooooooooddo..',
    '..odddoooooodddo..',
    '...ooddddddddoo...',
    '.....oooooooo.....',
    '...oo........oo...',
    '...o..........o...',
  ],
]

/** Flattened under a stomp: 18 wide, pressed onto the floor. */
export const DREAM_EATER_SQUASH: Mask = [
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
  '..................',
  '....oooooooooo....',
  '..oollppppppddoo..',
  '.olleepppppeedddo.',
  '..ooppooooooddoo..',
  '....oooooooooo....',
]

/** Awake: the eyes open as two pale lamps and the mouth widens, facing the Echo it is about to eat. */
export const DREAM_EATER_AWAKE: Mask = [
  '..................',
  '..................',
  '..................',
  '.....oooooooo.....',
  '...oolllpppppoo...',
  '..olllllpppppppo..',
  '..olddllppddpppo..',
  '.opdeedlpdeeddddo.',
  '.opdeedlpdeeddddo.',
  '.oppppppppppddddo.',
  '.oppppppppppddddo.',
  '..odoooooooooodo..',
  '..oddooooooooddo..',
  '...oodoooooodoo...',
  '.....oooooooo.....',
  '....oo......oo....',
  '....oo......oo....',
]
