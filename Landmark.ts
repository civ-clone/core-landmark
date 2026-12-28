/** A tile, by where it is in the world: column `x` and row `y`, each counted from nought. */
export type LandmarkTile = { x: number; y: number };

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
export type NamedLandmarkDefinition = LandmarkDefinition & { name?: string };

/** @internal What a tile is known by in this package's own lookups. */
export const tileKey = (x: number, y: number): string => `${x},${y}`;

/**
 * A named part of the map, as a game holds it: what a `LandmarkDefinition` says, which can't be changed. It has all
 *  of its tiles, whoever has seen them, so it is for the engine and never for a player's client: see
 *  `playerLandmarksOf`.
 */
export class Landmark {
  readonly id: string;
  readonly kind: string;
  /** Each tile once, in the order they were given. */
  readonly tiles: readonly Readonly<LandmarkTile>[];
  /**
   * What it was named in play, or `null`: a translation key, or the text itself. Always `null` for one defined by
   *  its owner's code, whose name is a translation keyed by its id.
   */
  readonly name!: string | null;
  /** Whether it was named in play, and so is kept in the save: `false` for one defined by its owner's code. */
  readonly saved!: boolean;
  readonly #keys: Set<string>;

  /**
   * @internal For `defineLandmarks`, which checks what it is given first: nothing is checked here. A game's landmarks
   *  are those it hands out (`landmarks`, `landmarkById`, `landmarksAt`), and one made any other way is in no game.
   */
  constructor(
    { id, kind, tiles, name }: NamedLandmarkDefinition,
    saved: boolean = false
  ) {
    this.#keys = new Set();
    this.id = id;
    this.kind = kind;

    // Not listed among its own, so that a landmark still compares, key for key, with its `{ id, kind, tiles }`.
    Object.defineProperty(this, 'name', { value: name ?? null });
    Object.defineProperty(this, 'saved', { value: saved });
    this.tiles = Object.freeze(
      tiles.reduce((kept: Readonly<LandmarkTile>[], { x, y }: LandmarkTile) => {
        const key = tileKey(x, y);

        if (!this.#keys.has(key)) {
          this.#keys.add(key);
          kept.push(Object.freeze({ x, y }));
        }

        return kept;
      }, [])
    );

    Object.freeze(this);
  }

  /** Whether the tile at (`x`, `y`) is one of its tiles. */
  has(x: number, y: number): boolean {
    return this.#keys.has(tileKey(x, y));
  }

  /**
   * Whether `definition` describes this very landmark: the same id, kind and name, and the same tiles in any order.
   */
  is(definition: NamedLandmarkDefinition): boolean {
    return (
      definition.id === this.id &&
      definition.kind === this.kind &&
      (definition.name ?? null) === this.name &&
      definition.tiles.every(({ x, y }: LandmarkTile): boolean =>
        this.has(x, y)
      ) &&
      new Set(
        definition.tiles.map(({ x, y }: LandmarkTile): string => tileKey(x, y))
      ).size === this.tiles.length
    );
  }

  /** As plain data, with tiles of its own. */
  definition(): NamedLandmarkDefinition {
    return {
      id: this.id,
      kind: this.kind,
      tiles: this.tiles.map(({ x, y }): LandmarkTile => ({ x, y })),
      ...(this.name === null ? {} : { name: this.name }),
    };
  }
}

export default Landmark;
