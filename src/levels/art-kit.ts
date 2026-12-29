/**
 * Art kits: a world's shared look, opted into per level.
 *
 * A level turns a kit on by declaring `artKit` in its `LEVEL_META` — nothing else changes. A level that
 * declares none draws exactly as it did before kits existed. The kit owns the palette, the terrain
 * edges and the painted horizon; the level owns where its decoration stands, because decoration is
 * composition and composition is a level's job, never an automatic scatter.
 *
 * Decoration is art only. Nothing here reaches the simulation: a fence is not solid and a poppy does
 * not hurt.
 */
import { findLevel } from './catalogue.ts'
import { findTestRoom } from './test-rooms.ts'

/**
 * Every kit the renderer can draw, one per world.
 */
export type ArtKitName = 'windmill-meadows' | 'brasswater-harbour' | 'prism-hollow' | 'tempest-works' | 'crown-of-hours' | 'thirteenth-hour'

/** A rectangle of whole tiles, corners inclusive. */
export interface TileRegion {
  readonly fromCol: number
  readonly toCol: number
  readonly fromRow: number
  readonly toRow: number
}

/**
 * One piece of decoration. `col` is its left edge in tiles (fractions allowed) and `floorRow` is the
 * row of the solid tile it stands on, so a piece is always planted on ground a reader can find in the
 * level's rows.
 */
export type Decor =
  | { readonly kind: 'poppies'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'buttercups'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'fence'; readonly col: number; readonly floorRow: number; readonly tiles: number }
  | { readonly kind: 'pinwheel'; readonly col: number; readonly floorRow: number; readonly height: number }
  | { readonly kind: 'arcade'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  | { readonly kind: 'cottage'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number; readonly roof: 'red' | 'slate' }
  | { readonly kind: 'room'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number; readonly style: 'plaster' | 'calm' | 'vault' }
  | { readonly kind: 'barrels'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'sacks'; readonly col: number; readonly floorRow: number; readonly count: number }
  | { readonly kind: 'signpost'; readonly col: number; readonly floorRow: number; readonly points: 'left' | 'right' }
  | { readonly kind: 'winch'; readonly col: number; readonly floorRow: number }
  | { readonly kind: 'conservatory'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** The bay an Echo belongs in, painted on an indoor wall: exactly as wide as the place that works, with the Echo's own ring in it. */
  | { readonly kind: 'echobay'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** Roof life: a dormer window, a drying line on two poles, a box of flowers. */
  | { readonly kind: 'dormer'; readonly col: number; readonly floorRow: number; readonly roof: 'red' | 'slate' }
  | { readonly kind: 'dryingline'; readonly col: number; readonly floorRow: number; readonly tiles: number }
  | { readonly kind: 'planter'; readonly col: number; readonly floorRow: number; readonly tiles: number }
  | { readonly kind: 'chimney'; readonly col: number; readonly floorRow: number; readonly height: number }
  /**
   * The great mill's works. `pit` is the shaft under a lift's planks, `floorRow` its bottom; `press` the
   * iron guides a press's stamp runs between; `axle` the upright shaft; `hoist` a sack on its rope.
   */
  | { readonly kind: 'pit' | 'press'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  | { readonly kind: 'axle' | 'hoist'; readonly col: number; readonly floorRow: number; readonly height: number }
  | { readonly kind: 'millstones' | 'porch'; readonly col: number; readonly floorRow: number }
  /** The balcony: its balustrade, and the open cot the goal bell hangs in, `height` px to its ridge. */
  | { readonly kind: 'railing'; readonly col: number; readonly floorRow: number; readonly tiles: number }
  | { readonly kind: 'belfry'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** The clock room at the top of a tower: pale dressed stone under an oak roof, plain where a fight goes on. */
  | { readonly kind: 'clockroom'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /**
   * A closed stretch of the `vault` room: its bays, with a plain wall in every arch. `bay` is their width in
   * tiles, six like the open room's unless a great arch is to frame something.
   */
  | { readonly kind: 'blindvault'; readonly bay?: number; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /**
   * The stump of an arch that once crossed a gap `span` tiles wide: its pier on the last solid tile, `col`,
   * and its first stones over the drop. `height` reaches the top of the view, so it offers no top of its own.
   */
  | { readonly kind: 'brokenarch'; readonly col: number; readonly floorRow: number; readonly span: number; readonly height: number; readonly breaks: 'left' | 'right' }
  /** A relic under a glass on a plinth; `col` is its middle. */
  | { readonly kind: 'relic'; readonly col: number; readonly floorRow: number; readonly relic: 'amphora' | 'hourglass' | 'mill' | 'mask' }
  /** The vault's landmarks: its makers' goggles carved in the wall, `height` px over the floor, and a brass orrery. */
  | { readonly kind: 'crest' | 'orrery'; readonly col: number; readonly floorRow: number; readonly height: number }
  | ArchSpan

/**
 * The chain from an Echo switch to the gate it lifts, as corner points in tiles: the first is the
 * switch, the last the gate. It lights up and runs while the gate at `door` is held open, so the pair
 * is one thing on the screen.
 */
export interface ChainRun {
  readonly door: { readonly col: number; readonly row: number }
  readonly points: readonly (readonly [col: number, row: number])[]
}

/** A house front, hanging `height` px down from under its roof: `row` is the first row below the roof. */
export interface HouseFront {
  readonly col: number
  readonly row: number
  readonly tiles: number
  readonly height: number
  readonly wall: 'cream' | 'rose' | 'mint' | 'sky'
}

/** Washing on a line between two houses, its ends at `row`. */
export interface Laundry {
  readonly col: number
  readonly row: number
  readonly tiles: number
}

/** Solid tiles drawn as a tiled roof, in one of the town's two colours. */
export interface RoofRegion extends TileRegion {
  readonly colour: 'red' | 'slate'
}

/** One-way tiles drawn as a striped awning instead of planks. */
export interface Awning {
  readonly fromCol: number
  readonly toCol: number
  readonly row: number
  readonly colour: 'red' | 'blue'
}

/** A clock face painted on a tower's masonry: its centre in tiles, its reach in px. */
export interface Clock {
  readonly col: number
  readonly row: number
  readonly reach: number
}

/** A round window in a back wall, open to the painted sky: its centre in tiles, its reach in px. */
export interface RoundWindow {
  readonly col: number
  readonly row: number
  readonly reach: number
}

/** A clock on an indoor wall, in the pale colours of decoration. Its long hand steps once a second. */
export interface Dial {
  readonly col: number
  readonly row: number
  readonly reach: number
}

/** A painted board that shows the ruse in two pictures: a Chaser-Bot runs to the Echo, then Pip goes up through the hatch. */
export interface RuseBoard {
  readonly col: number
  readonly floorRow: number
}

/**
 * A way up that a Chaser-Bot guards. It counts as clear only while an Echo holds the bot at least `clear`
 * tiles from `col`, the middle of the hatch (`guarded-way.ts`). Until then the hatch shows that it is the
 * way, in pale marks, and a blue trail leads past it to where the Echo goes. While it is clear the marks
 * are red and climb, and the trail runs back.
 */
export interface GuardedWay {
  readonly col: number
  readonly clear: number
  /** The planks in the ceiling at `row`, and the floor under them that the daylight falls on. */
  readonly hatch: { readonly fromCol: number; readonly toCol: number; readonly row: number; readonly floorRow: number }
  /**
   * Columns of chevrons: their middle, the floor they rise from, how high they go, and the row of the
   * planks they pass behind. One with `onlyClear` is the next step, not there before the way is clear.
   */
  readonly marks: readonly {
    readonly col: number
    readonly floorRow: number
    readonly topRow: number
    readonly plankRow: number
    readonly onlyClear?: boolean
  }[]
  /** The trail along the wall from the hatch to the place for the Echo. */
  readonly trail: { readonly col: number; readonly floorRow: number; readonly tiles: number }
  /** The small picture on the wall: Pip goes up through the planks while the bot stands over the Echo. */
  readonly picture: { readonly col: number; readonly row: number }
}

/** What holds a plank to its wall: a raking strut from the wall at `col`, `reach` px long, under the plank at `row`. */
export interface Strut {
  readonly col: number
  readonly row: number
  readonly reach: number
  readonly towards: 'left' | 'right'
}

/** A turning cog of the mill's gearing, painted on a house's back wall: its hub in tiles, its reach in px. */
export interface Cog {
  readonly col: number
  readonly row: number
  readonly reach: number
  readonly turns: 'left' | 'right'
}

/**
 * Running water, painted scenery over Pip's head and never at his feet: a boarded flume with its rim at
 * `row`, resting on the walls behind it, or a fall. Its glints run the way the water does.
 */
export type Watercourse =
  | { readonly kind: 'flume'; readonly col: number; readonly tiles: number; readonly row: number; readonly runs: 'left' | 'right' }
  | { readonly kind: 'fall'; readonly col: number; readonly tiles: number; readonly fromRow: number; readonly toRow: number }

/**
 * A mill's water wheel and the flume that feeds it from `flumeTo`, when it has one of its own. Painted
 * behind everything, or, `indoors`, in front of the back wall it turns on.
 */
export interface WaterWheel {
  readonly col: number
  readonly row: number
  readonly flumeTo?: number
  readonly indoors?: boolean
}

/**
 * One great arch of the old aqueduct, hanging from the underside of a stone span: `row` is the last
 * solid row above it. Each side ends in a pier down to `leftFloor` / `rightFloor`, or, where none is
 * given, dies into the wall beside it.
 */
export interface ArchSpan {
  readonly kind: 'arch'
  readonly col: number
  readonly tiles: number
  readonly row: number
  readonly leftFloor?: number
  readonly rightFloor?: number
}

export type CrystalTint = 'rose' | 'cyan' | 'violet' | 'amber'

/** One piece of Prism Hollow decoration. `floorRow` is the solid row it stands on, as in `Decor`. */
export type PrismDecor =
  /** A family of glowing mushrooms, `height` px to the tallest cap. */
  | { readonly kind: 'glowcaps'; readonly col: number; readonly floorRow: number; readonly count: number; readonly height: number }
  /**
   * A cluster of crystals fanning up from the ground, `height` px to its tallest point. `muted` draws it as
   * blunt rock crystal in the cavern's own basalt tones and with no light, for one that stands on the running
   * line and must never pass for something to collect or to hurt; absent, it is a bright crystal that shines.
   */
  | { readonly kind: 'crystals'; readonly col: number; readonly floorRow: number; readonly height: number; readonly tint: CrystalTint; readonly muted?: boolean }
  /** A chain hanging `length` px from solid row `row`, bare or with a crystal lamp on its end. */
  | { readonly kind: 'chain'; readonly col: number; readonly row: number; readonly length: number; readonly lamp?: CrystalTint }
  /** The two chains a one-way slab hangs from, up out of the view: `row` is the slab's own row. */
  | { readonly kind: 'sling'; readonly col: number; readonly row: number; readonly tiles: number }

/** World 3's look: fractured basalt in a lightless cavern, lit by what grows there. */
export interface PrismKit {
  readonly name: 'prism-hollow'
  readonly horizon?: Pick<Horizon, 'sink'>
  /**
   * What the board at the level's `i` teaches. Absent is the Echo lesson every kit shares; `warp` is
   * the drop and return: leave the ghost at the rim, drop into the well, and come back up to it; `door` is
   * the ghost left at a shut door, the switch touched far from it, and the way back through the open one.
   */
  readonly board?: 'warp' | 'door'
  /** The sign's line as the caption of its board, as the `door` board always has it. Absent: small, at the bottom. */
  readonly caption?: boolean
  /**
   * Picture boards on the rock that show how a Mirror-Slime is fetched out of the way, each by its top-left corner in
   * tiles. They stand beside the board at the sign, not in its place. Absent: none.
   */
  readonly leapBoards?: readonly { readonly col: number; readonly row: number }[]
  /**
   * Gate columns of this room's glow wells whose slow light is warm amber instead of the base rose.
   * Absent: every lit well keeps the base rose look, as every older room draws it.
   */
  readonly warmWells?: readonly number[]
  /** Show the short `SUPER` sign when the midpoint flag makes Pip Super. Absent: no sign. */
  readonly superSign?: boolean
  /**
   * Switch-started doors drawn as shutters with a clock: lamps in the lintel, a dial round the switch, and a
   * light on the wire that runs out towards the door. Their opening, ticking and shutting is heard. Absent: a
   * plain bar, its plain wire, and no sound.
   */
  readonly clockDoors?: boolean
  /** Moving walls drawn as a slab of cut crystal on a rail, with a thud where it turns. Absent: the plain bar. */
  readonly slabWalls?: boolean
  /** A Glow-Bat that flies into rock is seen and heard to crash. Absent: it just stops. */
  readonly batCrash?: boolean
  /** Relic Coins drawn as cut gems. Absent: plain squares. */
  readonly gemCoins?: boolean
  /** How tall the checkpoint flags stand, in px, at least 30, where a step hangs right over one. Absent: their full three tiles. */
  readonly flagPx?: number
  /** Panes of thick crystal set into one side of a basalt wall. */
  readonly crystalPanes?: readonly CrystalPane[]
  /** Holes in the floor whose end shows from above. */
  readonly shafts?: readonly PrismShaft[]
  /** A great clock over the door in column `door`: dark, and alight only while that door's clock runs, burning down. */
  readonly greatClock?: GreatClock
  /**
   * Mirror-Slimes with a face: they breathe, look at Pip, show the spot they are about to leap to and the way there,
   * and swell before they rise again. Their warning, leap and landing are heard. Absent: the shared picture, silent.
   */
  readonly liveSlimes?: boolean
  /**
   * Chaser-Bots as a guard on tracks whose one eye looks at whoever it follows, Pip or his ghost, and up and down its
   * lane when it follows nobody. A slab under it glows red where it hurts whoever comes up. Absent: the shared picture.
   */
  readonly guards?: boolean
  /**
   * Gates that a weight on a plate or switch holds open, drawn as steel shutters, with plates and wires to match, and
   * their own sounds for both. Absent: the shared ones.
   */
  readonly weightGates?: boolean
  /** The ways of the wires from a plate to a gate that does not stand right under it, as corner points in tiles. */
  readonly plateWires?: readonly ChainRun[]
  /** Stretches of floor under a lamp, where a ghost is worth leaving: a cone of light and a studded edge. */
  readonly ghostSpots?: readonly GhostSpot[]
  /** Light or dark standing in a run of open tiles. */
  readonly airs?: readonly PrismAir[]
  /** True to leave the giant glowcaps off the painted shore: near a high ledge they pass for something to bounce on. */
  readonly bareShore?: boolean
  /** What only the cathedral of 3-4 has: open lifts, the bats' window, the wall's board, the far church, the sun behind the door. */
  readonly cathedral?: CathedralArt
  /** The Prism Keeper's own cave: dark, because he hoards the light, until he is beaten. Absent in every other room. */
  readonly keeperCave?: boolean
  readonly decor?: readonly PrismDecor[]
}

/** The look and the sounds of 3-4's own things. Cells are tiles; fractions are allowed where nothing says otherwise. */
export interface CathedralArt {
  /**
   * The window two Glow-Bats hang in, one over the other: whole cells. Its frame says whether they are at home, how
   * long they are still away, and that they are about to be back.
   */
  readonly batWindow: { readonly col: number; readonly fromRow: number; readonly toRow: number }
  /** Boards that show how a warp passes the moving wall and pulls the slime away, by their top-left corners. */
  readonly passBoards: readonly { readonly col: number; readonly row: number }[]
  /** The cathedral far off, nearer and brighter from part to part: its middle, its foot in tiles, and its height in px. */
  readonly church: readonly { readonly col: number; readonly footRow: number; readonly height: number; readonly light: number }[]
  /** The switch-started door the sun stands behind, by its column; the hole its light falls down; and the nave behind it, whole cells. */
  readonly sunDoor: { readonly col: number; readonly hole: TileRegion; readonly nave: TileRegion; readonly windowCol: number }
}

/** A lamplit stretch of floor, its ends in tiles (fractions allowed), and how many rows high its light stands. */
export interface GhostSpot {
  readonly fromCol: number
  readonly toCol: number
  readonly floorRow: number
  readonly rows: number
}

/**
 * A run of open tiles with its own light: `up` falls warm from above and says that this is a way up; `dim` is
 * a shade in it: no way up is lit there.
 */
export interface PrismAir extends TileRegion {
  readonly light: 'up' | 'dim'
}

/** A pane of crystal in the wall of column `col`, on its `side`: every other side of the wall is plain rock. */
export interface CrystalPane {
  readonly col: number
  readonly side: 'left' | 'right'
  readonly fromRow: number
  readonly toRow: number
}

/**
 * A hole in the floor, its open tiles: `lit` has ground under it and light coming up. `void` has none: it is
 * black, and the floor round it is broken.
 */
export interface PrismShaft extends TileRegion {
  readonly end: 'lit' | 'void'
}

/**
 * The great clock: its hub in tiles, its reach in px, and its door's column. It hangs from the rock above it, a
 * dark shape behind the scene until that door's clock runs.
 */
export interface GreatClock {
  readonly col: number
  readonly row: number
  readonly reach: number
  readonly door: number
}

/** How a level stands in front of the shared horizon. */
export interface Horizon {
  /** How far the landmark hills are slid to the right, in px, so a landmark fits a gap in the terrain. */
  readonly shift?: number
  /**
   * Brings the horizon's great mill forward to the middle distance: it scrolls this fast and stands
   * there once, instead of on every copy of the hills. A level with a mill of its own uses it to have
   * the painted one gone before the real one comes into view.
   */
  readonly millFactor?: number
  /**
   * How far the hills sink on screen per px the camera stands above the level's floor. In a tall level
   * the high places then look out over the land instead of into blank haze. 0 when absent.
   */
  readonly sink?: number
  /** How far the hills stand higher on screen, in px: a place high up looks out over the land. */
  readonly rise?: number
  /** The land falls away under the level: below the hills a deep valley runs down into pale mist. */
  readonly chasm?: boolean
  /**
   * The great mill as a landmark of the level itself: its hub and the ground it stands on, in tiles. It
   * then stands there and nowhere else, so a level can frame it, and the hills carry none.
   */
  readonly mill?: { readonly col: number; readonly hubRow: number; readonly footRow: number }
  /** A mill the level walks up to and into: the hills carry none. */
  readonly approach?: MillApproach
  /** The sails of a building that is the mill itself, turning behind it: their hub in tiles, their reach in px. */
  readonly sails?: { readonly col: number; readonly row: number; readonly reach: number }
}

/**
 * The great mill seen from the fields before it. It stands at `fromCol` as large as the horizon's own
 * times `fromScale`, and while the camera travels the first `over` tiles it moves to `toCol` and grows to
 * `toScale`. From `wallCol` on the building itself stands in front of it, and it is not painted.
 */
export interface MillApproach {
  readonly footRow: number
  readonly fromCol: number
  readonly toCol: number
  readonly fromScale: number
  readonly toScale: number
  readonly over: number
  /** Shows the bell in its cot at the mill's gallery: where the level ends. */
  readonly bell?: boolean
  readonly wallCol: number
}

/**
 * A high gate beside a lift. While it is held its leaf stands over its lintel and the morning falls through
 * it onto the lift's planks; chevrons ride up on the lift's head, and only while it rises.
 */
export interface GateGuide {
  readonly door: { readonly col: number; readonly row: number }
  /** The lift's left column and the row of its planks, and how far into the room the light reaches. */
  readonly lift: { readonly col: number; readonly row: number }
  readonly lightFromCol: number
}

/**
 * A piston that comes down on whoever is under it. It is drawn as a stamp hanging from its frame, whose
 * underside is at `frameRow`, and never as a lift: what is safe to stand on has the yellow head.
 */
export interface Stamp {
  readonly col: number
  readonly row: number
  readonly frameRow: number
}

/** A framed picture of the Echo on a wall, its platform line at `row`: leave one here. */
export interface EchoSpot {
  readonly col: number
  readonly row: number
  /** An arrow beside the ghost: from here it rolls on. Speed lines are left to the ride board, where they mean the run key. */
  readonly rolls?: 'right'
  /** The picture shows the Echo in a gear. For a picture that hangs beside the place, where no real gear completes it. */
  readonly gear?: boolean
  /**
   * Two Echoes at once: a second ghost platform above the first, each ghost with its own C key under
   * its platform. For a room where a second Echo may be alive while the first still stands (1-4's
   * ghost storey). The lower platform is the spot's own line; the upper one stands 40 px over it.
   */
  readonly twoEchoes?: boolean
}

/** World 1's look: grass, terracotta earth, and a great mill on the horizon. */
export interface MeadowKit {
  readonly name: 'windmill-meadows'
  readonly horizon?: Horizon
  /** Solid tiles built of mill stone rather than earth: staircases, landings, walls. */
  readonly stone?: readonly TileRegion[]
  /** Solid tiles of the great mill's red brick. They win over `stone`. */
  readonly brick?: readonly TileRegion[]
  /** Solid tiles drawn as roofs, and as a glasshouse's panes. They win over `stone`. */
  readonly roofs?: readonly RoofRegion[]
  readonly glass?: readonly TileRegion[]
  readonly awnings?: readonly Awning[]
  readonly fronts?: readonly HouseFront[]
  readonly laundry?: readonly Laundry[]
  readonly clocks?: readonly Clock[]
  readonly windows?: readonly RoundWindow[]
  readonly dials?: readonly Dial[]
  readonly ruseBoards?: readonly RuseBoard[]
  readonly guardedWay?: GuardedWay
  /** Chaser-Bots show what they are after: red eyes and a `!` for Pip, blue eyes and a ring for an Echo. */
  readonly botMoods?: boolean
  readonly decor?: readonly Decor[]
  readonly chains?: readonly ChainRun[]
  readonly wheels?: readonly WaterWheel[]
  readonly cogs?: readonly Cog[]
  readonly struts?: readonly Strut[]
  readonly water?: readonly Watercourse[]
  readonly gateGuide?: GateGuide
  readonly stamps?: readonly Stamp[]
  readonly echoSpots?: readonly EchoSpot[]
  /** The goal is a bell instead of a flag: it hangs in the goal's cell, and swings once Pip has reached it. */
  readonly bell?: boolean
}

/** A place in tiles; fractions allowed. */
export type TilePoint = readonly [col: number, row: number]

/** What an airship and her rigging are made of, up in the air: hung from her or from each other, never planted. */
export type Aloft =
  /**
   * The gas bag that carries her. Only its lower half is in the level: `nose` is its left end, `keelRow` its lowest
   * point, `middleCol` the column of that point. It goes on past the map's right side and its top.
   */
  | { readonly kind: 'envelope'; readonly nose: TilePoint; readonly middleCol: number; readonly keelRow: number }
  /** Her bottom under the solid hull, `height` px deep, from `fromCol` on past the map's side, with an engine at `engineCol`. */
  | { readonly kind: 'keel'; readonly fromCol: number; readonly row: number; readonly height: number; readonly engineCol: number }
  /** A yard or a boom: a round pole with brass ends. */
  | { readonly kind: 'spar'; readonly from: TilePoint; readonly to: TilePoint }
  /** A rope from one place to another, hanging `sag` px through. */
  | { readonly kind: 'stay'; readonly from: TilePoint; readonly to: TilePoint; readonly sag?: number }
  /** A gull's nest with its eggs: `at` is the middle of its rim. It hangs on two ropes from the deck over it when `under` names that deck's last row. */
  | { readonly kind: 'nest'; readonly at: TilePoint; readonly under?: number }

/**
 * A sail that fills and slackens in the wind, painted behind everything: its corners in tiles, and how many px
 * its middle bellies out to the right. A `cream` one flies free; the `blue` one is for the back of a net, whose
 * pale ropes stand out on it.
 */
export interface Sail {
  readonly head: readonly [left: TilePoint, right: TilePoint]
  readonly foot: readonly [left: TilePoint, right: TilePoint]
  readonly belly: number
  readonly cloth: 'cream' | 'blue'
}

/**
 * Open sea that a Hook-Gull's dive ends in: the columns, and how many px under the level's top the gull meets the
 * water. It is drawn sinking there with a splash (`src/game/harbour-watch.ts`); its flight is what it always was.
 */
export interface GullSea {
  readonly fromCol: number
  readonly toCol: number
  readonly waterY: number
}

/** One piece of dockside decoration, planted like a `Decor`. */
export type HarbourDecor =
  /** A coil of hemp rope. */
  | { readonly kind: 'rope'; readonly col: number; readonly floorRow: number }
  /** A mooring bollard; with `tiles`, a second one that far to the right and the line between them. */
  | { readonly kind: 'bollard'; readonly col: number; readonly floorRow: number; readonly tiles?: number }
  /** A line of small cargo flags strung between two poles. */
  | { readonly kind: 'flags'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** One pole with a cargo flag flying from it. */
  | { readonly kind: 'flagpole'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** A brass dock lantern on a post. */
  | { readonly kind: 'lamp'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** The sling and cable a one-way pallet hangs from: `row` is the pallet's own row. */
  | { readonly kind: 'hoist'; readonly col: number; readonly row: number; readonly tiles: number }
  /**
   * The timber piles under a dock, standing in open water: `row` is the last solid row above them. The
   * water is `drop` px under the dock, a dock's own height over it when absent; a high quay says more.
   */
  | { readonly kind: 'piles'; readonly col: number; readonly row: number; readonly tiles: number; readonly drop?: number }
  /** The boarded pit under a lift's planks, `floorRow` its bottom and `height` px deep. */
  | { readonly kind: 'liftpit'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** A ship's mast on her deck, `height` px tall: a yard with its furled sail, and shrouds down to the deck. */
  | { readonly kind: 'mast'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** A ship's wheelhouse, standing on her deck. */
  | { readonly kind: 'wheelhouse'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** A post with an arm that a net hangs from: the arm reaches `reach` px to the right, `height` px up, and its rope comes down to `netRow`. */
  | { readonly kind: 'davit'; readonly col: number; readonly floorRow: number; readonly height: number; readonly reach: number; readonly netRow: number }
  /** Two legs astride an open hatch, `col` its column, and the rope from their head down to the net in it. */
  | { readonly kind: 'sheerlegs'; readonly col: number; readonly floorRow: number; readonly height: number }
  /**
   * A dock crane on a lattice mast `height` px tall. Its jib runs up to `jib`, and a cable comes down from it to
   * the top of every net of `falls`: the net's column and top row.
   */
  | {
      readonly kind: 'crane'
      readonly col: number
      readonly floorRow: number
      readonly height: number
      readonly jib: TilePoint
      readonly falls: readonly TilePoint[]
    }

/** A rectangle of solid tiles drawn as one great cargo crate, in one of the dock's three finishes. */
export interface CargoCrate extends TileRegion {
  readonly finish: 'timber' | 'teal' | 'navy'
}

/** A strip of solid ground drawn as low water over sand: `row` is the ground's own row. */
export interface Shallows {
  readonly fromCol: number
  readonly toCol: number
  readonly row: number
}

/**
 * A winch house: solid tiles drawn as a timber shed, with one open hoist shaft through it for each
 * entry of `shafts` (the columns the map leaves empty), where a container is lifted up out of the yard.
 * The bottom of the box is the shed's eave, so from the yard the player sees the roof's edge and the
 * wall and winch behind it, never a wall of crates.
 */
export interface WinchHouse extends TileRegion {
  readonly shafts: readonly { readonly fromCol: number; readonly toCol: number }[]
  /** The columns its lit windows start at; the yard's own when absent; and a painted board on its wall. */
  readonly windows?: readonly number[]
  readonly sign?: { readonly col: number; readonly text: string }
}

/** The hatch in a dock where a lift rests: an opening in the dock's own row, so the lift can be seen in it. */
export interface Hatch {
  readonly fromCol: number
  readonly toCol: number
  readonly row: number
}

/**
 * A piece of moving cargo that pours water: a solid container hoisted out of the harbour, off whose
 * underside a curtain of spray falls while it is lifted, and which splashes when Pip passes through it.
 * Scenery with a sound (`src/game/harbour-watch.ts`): no run ever changes because of one.
 */
export interface CargoSpray {
  /** The piece, as its place in the level's `cargo`. */
  readonly cargo: number
}

/** A dry dock lying empty: solid ground at `floorRow` drawn as wet stone, and its stepped wall behind, up to `rimRow`. */
export interface Basin {
  readonly fromCol: number
  readonly toCol: number
  readonly rimRow: number
  readonly floorRow: number
}

/**
 * A row of bell buoys, left to right: the column each floats at, and how many px under the level's top the
 * water carries them. Each rings when Pip or his Echo passes it, one note higher than the one before.
 * They are scenery with a sound (`src/game/harbour-watch.ts`): no run ever changes because of one.
 */
export interface BuoyLine {
  readonly cols: readonly number[]
  readonly waterY: number
}

/**
 * A signal that says "now": a lamp under a roof that lights up, and rings, while a piece of moving cargo
 * stands at the far end of its path. It goes out as the piece sets off again. Like the buoys it is scenery
 * with a sound: it reads the cargo's clock and changes nothing.
 */
export interface CargoSignal {
  /** The piece it speaks for, as its place in the level's `cargo`. A ship has no clock and no signal. */
  readonly cargo: number
  /** The lamp's middle, in tiles, and the last solid row above it. */
  readonly col: number
  readonly row: number
  /** An arrow beside the lamp that says which way to go. It is there all the time and lights up with the lamp. */
  readonly points?: 'left' | 'right'
  /** Frames after the arrival at which it lights up; 0 when absent. */
  readonly afterF?: number
}

/** How a ship is built: a steam launch, or the great steamer that is the last to leave. */
export type ShipBuild = 'launch' | 'steamer'

/**
 * A ship that casts off as Pip leaps. She is drawn with steam up, and shows it before he does: near her mark her
 * stern lamp flashes, her whistle blows and the steam comes thick. She looks on and changes nothing.
 */
export interface Departure {
  /** The ship, as her place in the level's `cargo`. */
  readonly cargo: number
  readonly build: ShipBuild
  /** What her mooring line is fast to. It is gone as soon as she sails. */
  readonly moor?: TilePoint
}

/** A painted board without a word: the ship leaves as Pip leaps, and a fast Echo brings him over her deck. */
export interface DepartureBoard {
  readonly col: number
  readonly floorRow: number
  /** How far its lower edge stands off the floor, in px: as low as every board when absent, or clear over a flag. */
  readonly post?: number
}

/** A painted board about luring a Hook-Gull; `col` is its left edge in tiles. */
export interface LureBoard {
  readonly col: number
  readonly floorRow: number
}

/** Brasswater Harbour's look: riveted docks over open turquoise water, an airship at its mooring. */
export interface HarbourKit {
  readonly name: 'brasswater-harbour'
  /** `openSea`: the painted harbour stands there once. Past its last quay lies open water. */
  readonly horizon?: Pick<Horizon, 'sink'> & { readonly openSea?: boolean }
  /** The hour. Absent is the harbour's bright day; `afternoon` has a warmer, lower light in the sky. */
  readonly light?: 'afternoon'
  readonly cargo?: readonly CargoCrate[]
  /** Solid tiles drawn as a ship's side, her deck at the top. */
  readonly hulls?: readonly TileRegion[]
  /** Solid tiles drawn as a breakwater of dressed stone, weeded at the waterline. */
  readonly moles?: readonly TileRegion[]
  /** Solid tiles that hang down from above, drawn as an iron beam with a banded buffer: an Echo stops at one. */
  readonly beams?: readonly TileRegion[]
  readonly shallows?: readonly Shallows[]
  /** Solid ground at `row` drawn as a low dock at low tide: wet boards under a shallow film of water in front of Pip. */
  readonly lowDock?: readonly Shallows[]
  readonly basins?: readonly Basin[]
  readonly buoys?: BuoyLine
  /** The chain from an Echo switch to the gate it lifts, and framed pictures of the Echo where one belongs, as in World 1. */
  readonly chains?: readonly ChainRun[]
  readonly echoSpots?: readonly EchoSpot[]
  readonly signals?: readonly CargoSignal[]
  /** The shed over the yard, drawn as a building, and the hatches where its lifts rest. */
  readonly winchHouses?: readonly WinchHouse[]
  readonly hatches?: readonly Hatch[]
  /** Containers hoisted out of the water: the curtain of spray under one, and its splash as Pip passes. */
  readonly sprays?: readonly CargoSpray[]
  /**
   * What the board at the level's `i` teaches. Absent is the Echo lesson every kit shares; `ride` is the
   * run key's: two riders start together, and the one whose Echo was left with the run key held gets far.
   */
  readonly board?: 'ride'
  /**
   * Which lane of a ride board does the job at this board's sign cell (`col`, the sign tile's column): `slow`
   * highlights the C lane (a slow Echo does the job), `fast` the run-key lane (only the flying Echo does).
   * Drawing only: the board still paints both lanes.
   */
  readonly rideMarks?: readonly { readonly col: number; readonly lane: 'slow' | 'fast' }[]
  /** Boards that show what a Hook-Gull goes for: a ghost that flies, and not one that stands. No tile, no text, no rule. */
  readonly lureBoards?: readonly LureBoard[]
  /** The ships that leave as he leaps, and the boards that show how to catch one. */
  readonly departures?: readonly Departure[]
  readonly departureBoards?: readonly DepartureBoard[]
  /** An airship over the level: what hangs in the air, and her sails behind it. */
  readonly aloft?: readonly Aloft[]
  readonly sails?: readonly Sail[]
  readonly gullSea?: GullSea
  readonly decor?: readonly HarbourDecor[]
  /** The golden evening is painted as well, for a boss whose last round is set in it (`BossStatus.dusk`). */
  readonly dusk?: true
}

/** An opening in a hall's back wall that the painted sky shows through, in tiles. `arch` rounds its top. */
export interface HallWindow {
  readonly col: number
  readonly row: number
  readonly tiles: number
  readonly height: number
  readonly arch?: boolean
  /** No glazing bars: an opening one could fly out of. */
  readonly open?: boolean
}

/**
 * The inside of a building: its tiled back wall, drawn in the open cells of the region alone. `posts` are the
 * columns, in tiles, of its pillars, and `courses` the rows of the ornamental bands that run along the wall.
 */
export interface TempestHall extends TileRegion {
  readonly posts?: readonly number[]
  readonly courses?: readonly number[]
  readonly windows?: readonly HallWindow[]
  /** A hole without a floor: the back wall sinks into the dark there, so it never reads as ground. */
  readonly pit?: TileRegion
}

/** One piece of Tempest Works decoration. `floorRow` is the solid row it stands on, as in `Decor`. */
export type TempestDecor =
  /** A pressure gauge on a pipe out of the floor, `height` px to the middle of its dial. */
  | { readonly kind: 'gauge'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** A warning lamp on a post. */
  | { readonly kind: 'lamp'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** A warning lamp on a back wall: its middle. */
  | { readonly kind: 'walllamp'; readonly col: number; readonly row: number }
  /** A pipe along its corner points, with a flange at each. `leaks` are the columns where a level stretch of it drips. */
  | { readonly kind: 'pipe'; readonly points: readonly TilePoint[]; readonly leaks?: readonly number[] }
  /** A lamp under an enamel shade, `drop` px down a rod from the top of row `row`; its light falls on the wall below. */
  | { readonly kind: 'pendant'; readonly col: number; readonly row: number; readonly drop: number }
  /** The sign of the works in mosaic on a back wall, a bolt of lightning in a ring: its middle, its reach in px. */
  | { readonly kind: 'emblem'; readonly col: number; readonly row: number; readonly reach: number }
  /** A lightning collector on a roof, `height` px to its ball: a lattice mast with ringed insulators. */
  | { readonly kind: 'collector'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** A large pressure dial on a back wall: its middle, its reach in px. */
  | { readonly kind: 'dial'; readonly col: number; readonly row: number; readonly reach: number }
  /** A switchboard on a back wall, `tiles` wide and two high, a small lit glass in every field: its upper left corner. */
  | { readonly kind: 'board'; readonly col: number; readonly row: number; readonly tiles: number }

/** A closed, lit window in the face of a solid wall. It has a frame and bars, so it is no way in. */
export type LitPane = Omit<HallWindow, 'arch' | 'open'>

/** The wheel of a fan, set into solid wall: its hub in tiles, its reach in px. It turns with the air the fan moves. */
export interface FanWheel {
  readonly col: number
  readonly row: number
  readonly reach: number
  /** The way its fan blows first, as its tiles say: `E` right, `e` left. Absent is right. */
  readonly starts?: 'right' | 'left'
}

/**
 * The box that says what the fan does next: an arrow for each way and a row of lamps that fills up until it turns.
 * `col` and `row` are its upper left corner, on solid wall.
 */
export interface FanSignal {
  readonly col: number
  readonly row: number
  /** The way its fan blows first, as its tiles say: `E` right, `e` left. Absent is right. */
  readonly starts?: 'right' | 'left'
}

/** Light that falls down a shaft from its open top. */
export type LightShaft = TileRegion

/**
 * World 4's look, Tempest Works: a works at night, drawn inside or out. Inside (`halls`) a level gives its rooms a back
 * wall, and the storm stands in the windows. Outside (`setting: 'roof'`) the same storm is all round: the roofs are
 * wet, and the works' other roofs with their lit windows stand close behind.
 *
 * The world's other forces (water, belts, saws, doors) are still drawn as every plain room draws them.
 */
export interface TempestKit {
  readonly name: 'tempest-works'
  /** Absent is the inside of the works. */
  readonly setting?: 'roof'
  readonly horizon?: Pick<Horizon, 'sink'>
  readonly halls?: readonly TempestHall[]
  readonly panes?: readonly LitPane[]
  readonly wheels?: readonly FanWheel[]
  readonly signals?: readonly FanSignal[]
  readonly light?: LightShaft
  /**
   * The picture at the level's sign. Absent is the ride up in the wind; `stream` is the ghost that drifts to a switch;
   * `belt` is the ghost over a belt that takes it along.
   */
  readonly board?: 'stream' | 'belt'
  /** Boards that show how to ride an Echo over a pit in the wind: the left edge in tiles, and the floor their posts stand on. */
  readonly rides?: readonly { readonly col: number; readonly floorRow: number }[]
  /** Boards that show the side wind pushes Pip too (4-1's fan hall): the left edge in tiles, and the floor their posts stand on. */
  readonly windBoards?: readonly { readonly col: number; readonly floorRow: number }[]
  /** A column of an updraft whose left side and foot are drawn as a line: the Echo has to be left in it, and not a pixel before. */
  readonly windEdge?: number
  /** Framed pictures of the Echo where one belongs, as in World 1. */
  readonly echoSpots?: readonly EchoSpot[]
  /**
   * The storm of the moment: while Pip is between these columns and above the flood's surface in `surfaceRow`
   * (he is riding the flood, not carried back under it), lightning lights the whole works, its bolt landing on the
   * roof in `row`. Scenery only, and under reduced motion there is none.
   */
  readonly storm?: { readonly fromCol: number; readonly toCol: number; readonly row: number; readonly surfaceRow: number }
  readonly decor?: readonly TempestDecor[]
}

/**
 * World 5's look, Crown of Hours: a palace of time over the clouds, always five minutes before sunset. The sun stands
 * still in the middle of half a dial, the sky is light and warm, and the ground is dark blue lacquer with gold.
 */
export interface CrownKit {
  readonly name: 'crown-of-hours'
  /**
   * `sunAlpha` makes the sun and its dial paler while the view is inside the given column (fading back to full over
   * the six tiles after it): 5-4's wheel room, where the dial would stand right behind the wheel.
   */
  readonly horizon?: Pick<Horizon, 'sink'> & { readonly sunAlpha?: { readonly untilCol: number; readonly alpha: number } }
  /** Rooms of the palace: the evening falls in through their windows. */
  readonly halls?: readonly CrownHall[]
  /** Solid tiles drawn as a fence of gilded bars: Pip cannot pass, and he sees what lies behind. */
  readonly fences?: readonly TileRegion[]
  /** Checkpoint flags drawn this many px off their column (drawing only; the trigger stays on the column). */
  readonly flagDx?: readonly { readonly col: number; readonly dx: number }[]
  /** Sign boards drawn this many px off their cell (drawing only; the board's sign cell stays where it is). */
  readonly boardDx?: readonly { readonly col: number; readonly dx: number }[]
  /** Sign boards hung this many px above their cell (drawing only; the board's sign cell stays where it is). */
  readonly boardDy?: readonly { readonly col: number; readonly dy: number }[]
  readonly decor?: readonly CrownDecor[]
  /** Stretches of floor a pendulum's throws have worn bright, a small lamp at each end: stand here to be thrown. */
  readonly strips?: readonly { readonly fromCol: number; readonly toCol: number; readonly floorRow: number }[]
  /** Pictures of World 5's own things in the look's test room, until the rules that move them are there. */
  readonly shown?: readonly CrownPicture[]
}

/** A picture that plays by itself, over the middle of a column and on a floor. It touches nothing. */
export type CrownPicture = { readonly col: number; readonly floorRow: number } & (
  /** A pendulum: `col` is its pivot's column and `floorRow` the row its pivot hangs in, `hang` px under what holds it. */
  | { readonly kind: 'pendulum'; readonly hang: number }
  | { readonly kind: 'lamp'; readonly look: 'lit' | 'dark' | 'taken' | 'coming' }
  /** A Royal Beetle. `turns` folds, shakes, raises its spikes and folds again, over and over. */
  | { readonly kind: 'beetle'; readonly look: 'folded' | 'shaking' | 'spiked' | 'turns' }
  /** The Royal Chaser. `rolls` goes to and fro over `tiles` from his column and turns at both ends; `lookUp` stands in a shaft. */
  | { readonly kind: 'chaser'; readonly look: 'stand' | 'turn' | 'reach' | 'lookUp' | 'ghost' }
  | { readonly kind: 'chaser'; readonly look: 'rolls'; readonly tiles: number }
)

/**
 * The inside of the palace: its stone back wall, drawn in the open cells of the region alone. `posts` are the columns,
 * in tiles, of its pillars. The sky shows through the windows, and their light lies on the wall below them.
 */
export interface CrownHall extends TileRegion {
  readonly posts?: readonly number[]
  readonly windows?: readonly HallWindow[]
  /** Draw a cornice along the hall's open top edge (where the row above is sky): drawing only. */
  readonly cornice?: boolean
}

/** One piece of Crown decoration. It never has a dark edge: that is what marks a solid. */
export type CrownDecor =
  /** A velvet banner from a gold rod, `height` px long: its middle, and the row its rod hangs at. Above heads only: Pip is the red thing where he runs. */
  | { readonly kind: 'banner'; readonly col: number; readonly row: number; readonly height: number }
  /** A round wall clock, `reach` px from its middle, at five minutes to twelve like every other. */
  | { readonly kind: 'clock'; readonly col: number; readonly row: number; readonly reach: number }
  /** An hourglass on a foot, as high as two tiles. Its sand hangs in the air. `floorRow` is the solid row it stands on. */
  | { readonly kind: 'hourglass'; readonly col: number; readonly floorRow: number }
  /** An engraved plaque on a back wall, two tiles wide: its middle. */
  | { readonly kind: 'plaque'; readonly col: number; readonly row: number }
  /** A great crown round the goal: a gilt band on `row` (the plank's row) and five points rising `height` px, `tiles` wide. */
  | { readonly kind: 'crown'; readonly col: number; readonly row: number; readonly tiles: number; readonly height: number }

/**
 * One piece of The Thirteenth Hour's decoration. `col` is its left edge in tiles and `floorRow` the
 * solid row it stands on. Decoration is art only; it never reaches the simulation.
 */
export type ThirteenthDecor =
  /** A sleeping house under snow: a timber wall, a snow-laden roof, a window lit amber (or dark), pine shutters. */
  | { readonly kind: 'house'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number; readonly roof: 'snow' | 'slate'; readonly window: 'amber' | 'dark'; readonly shutter: 'pine' | 'open' }
  /** A hanging lantern on a dark post, its glass lit amber or unlit slate, with a dark edge and a snow cap. */
  | { readonly kind: 'lantern'; readonly col: number; readonly floorRow: number; readonly height: number; readonly lit: boolean }
  /** The bell tower stopped at 13: stone under a snow roof, a dial with its hand at the thirteenth hour, the bell in its arch. */
  | { readonly kind: 'belltower'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }
  /** A snow-laden pine. */
  | { readonly kind: 'snowpine'; readonly col: number; readonly floorRow: number; readonly height: number }
  /** The sleeping fountain: a round stone basin under snow, its water frozen, the spout still. */
  | { readonly kind: 'fountain'; readonly col: number; readonly floorRow: number; readonly tiles: number; readonly height: number }

/** A picture that plays nothing: the look's own things, drawn on the play layer in the look's test room. */
export type ThirteenthPicture =
  /** The Dream-Eater: its two walk frames and its squash, at its box's middle, feet on `floorRow`. */
  | { readonly kind: 'dream-eater'; readonly look: 'walk-a' | 'walk-b' | 'awake' | 'squash'; readonly col: number; readonly floorRow: number }
  /** The Dream-Eater's closing ring round an Echo: its centre at (`col`, `row`) in tiles, reach `r` px. */
  | { readonly kind: 'ring'; readonly col: number; readonly row: number; readonly r: number }
  /** A ghost lamp, lit or unlit, at its box's middle, feet on `floorRow`. */
  | { readonly kind: 'lamp'; readonly look: 'lit' | 'dark'; readonly col: number; readonly floorRow: number }

/**
 * The Thirteenth Hour (the hidden bonus world): the hilltop town asleep under its first snow in the
 * blue hour before sunrise. Snow-white ground, a deep navy starry sky with a thin pale-gold line on
 * the horizon, dark pine-green shutters, warm amber windows, a bell tower stopped at 13.
 */
export interface ThirteenthHourKit {
  readonly name: 'thirteenth-hour'
  /** No horizon sink is used by the look room: the stars stand still. Kept optional like every kit's. */
  readonly horizon?: Pick<Horizon, 'sink'>
  readonly decor?: readonly ThirteenthDecor[]
  readonly shown?: readonly ThirteenthPicture[]
  /** The level's own sky picture: the great clock face, nearer with every part. Absent: no picture. */
  readonly clockFace?: ThirteenthClockFace
  /** The level's own sky picture: the Clockmaker's Yard behind the great clock (B-3). Absent: no picture. */
  readonly yard?: ThirteenthYard
  /** What of the room's sound the kit asks for: the blade's warning and the clock's strike at the goal. */
  readonly sounds?: ThirteenthSounds
}

/** The Clockmaker's Yard in the sky: a picture of its own, placed per part as the great clock face is. */
export interface ThirteenthYard {
  /** The picture's width and height in logical px. */
  readonly w: number
  readonly h: number
  /**
   * The picture's centre per part, in camera order (as the clock face's anchors): `x` a fraction of the
   * view width, `y` px from the top; the centre glides between anchors as the camera runs.
   */
  readonly anchors: readonly ThirteenthClockAnchor[]
}

/** Where the great clock face stands when the camera centre is at `col`: its centre on the screen. */
export interface ThirteenthClockAnchor {
  /** The camera centre column (tiles) this anchor is for; the centre glides between anchors. */
  readonly col: number
  /** The face's centre: a fraction of the view width, and its row from the top in logical px. */
  readonly x: number
  readonly y: number
}

/** The great clock face in the sky: its radius grows from `startR` to `endR` between two columns. */
export interface ThirteenthClockFace {
  /** The camera centre column (in tiles) where the face is smallest: the level's start. */
  readonly fromCol: number
  /** The camera centre column where the face is largest: the level's end. */
  readonly toCol: number
  readonly startR: number
  readonly endR: number
  /**
   * The face's centre per part, in camera order: placed so the hand and the thirteenth mark stand in
   * open sky wherever the player waits or decides, and gliding without a jump as the camera runs.
   */
  readonly anchors: readonly ThirteenthClockAnchor[]
}

/** The sounds a Thirteenth Hour room asks for; both are existing slots, absent on every other room. */
export interface ThirteenthSounds {
  /** A saw blade's warning before it comes out (the `saw-warn` slot). */
  readonly sawWarn?: boolean
  /** A clock strike at the goal, beside the goal fanfare (the `clock-last` slot). */
  readonly goalStrike?: boolean
}

/** A level's choice of kit. The name says which one, and so which parts the level may place. */
export type ArtKit = MeadowKit | HarbourKit | PrismKit | TempestKit | CrownKit | ThirteenthHourKit

/** The kit a level or test room declares, or undefined for the original look. */
export function artKitFor(levelId: string): ArtKit | undefined {
  return findLevel(levelId)?.artKit ?? findTestRoom(levelId)?.artKit
}
