/** A tile, by where it is in the world: column `x` and row `y`, each counted from nought. */
export type LandmarkTile = {
  x: number;
  y: number;
};
/**
 * A landmark as its owner describes it, in plain data.
 *
 * `id` is what it is known by, and what its name is worded from: lower-case words and digits joined by single
 *  hyphens, so an owner puts its own name first (`three-kingdoms-yellow-river`).
 *
 * `kind` says what sort of thing it is (`river`, `mountain-range`, `plain`, `plateau`, `basin`, `sea`, `lake`,
 *  `desert`, `forest`, or anything else): lower-case words and digits joined by single hyphens. It is a word and
 *  nothing more. It names no terrain and no terrain feature, as a river is one of those in some rule sets and the
 *  other in others, and nothing here asks what is on the tiles.
 *
 * `tiles` are the tiles it covers, at least one. A tile may be in several landmarks.
 */
export type LandmarkDefinition = {
  id: string;
  kind: string;
  tiles: LandmarkTile[];
};
/**
 * A landmark named in play, as whatever names it describes it: a `LandmarkDefinition`, and the name it was given if
 *  it was given one. Kept in the save, where a landmark defined by its owner's code is not.
 *
 * `name` is the choice that was made, and is either a translation key or the text itself, as whatever chose it
 *  likes: a host tries it as a key and shows it as it is when nothing answers to it. Text of at least one character,
 *  with no space before or after it.
 */
export type NamedLandmarkDefinition = LandmarkDefinition & {
  name?: string;
};
/** @internal What a tile is known by in this package's own lookups. */
export declare const tileKey: (x: number, y: number) => string;
/**
 * A named part of the map, as a game holds it: what a `LandmarkDefinition` says, which can't be changed. It has all
 *  of its tiles, whoever has seen them, so it is for the engine and never for a player's client: see
 *  `playerLandmarksOf`.
 */
export declare class Landmark {
  #private;
  readonly id: string;
  readonly kind: string;
  /** Each tile once, in the order they were given. */
  readonly tiles: readonly Readonly<LandmarkTile>[];
  /**
   * What it was named in play, or `null`: a translation key, or the text itself. Always `null` for one defined by
   *  its owner's code, whose name is a translation keyed by its id.
   */
  readonly name: string | null;
  /** Whether it was named in play, and so is kept in the save: `false` for one defined by its owner's code. */
  readonly saved: boolean;
  /**
   * @internal For `defineLandmarks`, which checks what it is given first: nothing is checked here. A game's landmarks
   *  are those it hands out (`landmarks`, `landmarkById`, `landmarksAt`), and one made any other way is in no game.
   */
  constructor(
    { id, kind, tiles, name }: NamedLandmarkDefinition,
    saved?: boolean
  );
  /** Whether the tile at (`x`, `y`) is one of its tiles. */
  has(x: number, y: number): boolean;
  /**
   * Whether `definition` describes this very landmark: the same id, kind and name, and the same tiles in any order.
   */
  is(definition: NamedLandmarkDefinition): boolean;
  /** As plain data, with tiles of its own. */
  definition(): NamedLandmarkDefinition;
}
export default Landmark;
