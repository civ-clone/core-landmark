import { LandmarkTile, NamedLandmarkDefinition } from './Landmark';
import { DataObject } from '@civ-clone/core-data-object/DataObject';
import { EntityRegistry } from '@civ-clone/core-registry/EntityRegistry';

/**
 * A landmark named in play, as a save holds it: all of one, where a landmark defined by its owner's code is no part
 *  of a save. It only records, and can only be read: `nameLandmarks` makes one, and `extendLandmark` and
 *  `renameLandmark` change it.
 *
 * It has no keys but its own id, so nothing of it is in anything sent to a client: it holds all of its tiles,
 *  whoever has seen them. A player's client is sent what `playerLandmarksOf` gives.
 */
export class SavedLandmark extends DataObject {
  private _kind: string;
  // What it is known by: `id()` is the record's own, as every entity's is.
  private _landmark: string;
  private _name: string | null;
  // Each tile's `x` and then its `y`, one after another: two numbers a tile, and nothing else, in the save.
  private _tiles: number[];

  /** @internal For `nameLandmarks`, which checks what it is given first: nothing is checked here. */
  constructor({ id, kind, tiles, name }: NamedLandmarkDefinition) {
    super();

    this._landmark = id;
    this._kind = kind;
    this._name = name ?? null;
    this._tiles = [];

    growSavedLandmark(this, tiles);
  }

  /** As plain data, with tiles of its own. */
  definition(): NamedLandmarkDefinition {
    return {
      id: this.landmark(),
      kind: this.kind(),
      tiles: this.tiles(),
      ...(this.name() === null ? {} : { name: this.name() as string }),
    };
  }

  kind(): string {
    return this._kind;
  }

  /** The landmark's id. */
  landmark(): string {
    return this._landmark;
  }

  /** What it was named, or `null`: a translation key, or the text itself. */
  name(): string | null {
    return this._name ?? null;
  }

  /** Its tiles, as a list of the caller's own. */
  tiles(): LandmarkTile[] {
    const tiles: LandmarkTile[] = [],
      flat = Array.isArray(this._tiles) ? this._tiles : [];

    for (let index = 0; index < flat.length; index += 2) {
      tiles.push({ x: flat[index], y: flat[index + 1] });
    }

    return tiles;
  }
}

type Fields = { _name: string | null; _tiles: number[] };

/**
 * @internal For `extendLandmark`, which checks the tiles first and tells the game: adds those of `tiles` the record
 *  doesn't have, and returns them.
 */
export const growSavedLandmark = (
  savedLandmark: SavedLandmark,
  tiles: LandmarkTile[]
): LandmarkTile[] => {
  const has = new Set(
      savedLandmark.tiles().map(({ x, y }: LandmarkTile): string => `${x},${y}`)
    ),
    added: LandmarkTile[] = [];

  tiles.forEach(({ x, y }: LandmarkTile): void => {
    if (!has.has(`${x},${y}`)) {
      has.add(`${x},${y}`);
      (savedLandmark as unknown as Fields)._tiles.push(x, y);
      added.push({ x, y });
    }
  });

  return added;
};

/** @internal For `renameLandmark`, which checks the name first and tells the game. */
export const nameSavedLandmark = (
  savedLandmark: SavedLandmark,
  name: string | null
): void => {
  (savedLandmark as unknown as Fields)._name = name;
};

/** What a `SavedLandmarkRegistry` asks of the game it is in. */
export type SavedLandmarkWatch = {
  /**
   * Whether a record is to be taken, asked before it is: `false` for one to pass over, and it throws for one that
   *  is no landmark at all.
   */
  admit(savedLandmark: SavedLandmark, registry: SavedLandmarkRegistry): boolean;
  /** Told of a record that has been taken, or is said to have changed. */
  changed(savedLandmark: SavedLandmark, added: LandmarkTile[] | null): void;
  /** Told of a record that has been taken out. */
  removed(savedLandmark: SavedLandmark): void;
};

/** The landmarks named in play in one game, saved with it. */
export class SavedLandmarkRegistry extends EntityRegistry<SavedLandmark> {
  private _byLandmark: Map<string, SavedLandmark> = new Map();
  private _watch: SavedLandmarkWatch | null;

  constructor(watch: SavedLandmarkWatch | null = null) {
    super(SavedLandmark);

    this._watch = watch;
  }

  /** The record of the landmark `id`, or `null`. */
  getByLandmark(id: string): SavedLandmark | null {
    return this._byLandmark.get(id) ?? null;
  }

  /**
   * As any registry's, and how a loaded save's landmarks come back. Each is looked at first. One that is no
   *  landmark at all throws a `LandmarkError`, which fails the load that brought it. One whose id the registry
   *  already has a record of is passed over: without a word if the two are the same, and with a warning if not.
   */
  register(...savedLandmarks: SavedLandmark[]): void {
    savedLandmarks.forEach((savedLandmark: SavedLandmark): void => {
      if (this.includes(savedLandmark)) {
        return;
      }

      if (
        this.accepts(savedLandmark) &&
        this._watch !== null &&
        !this._watch.admit(savedLandmark, this)
      ) {
        return;
      }

      super.register(savedLandmark);

      this._byLandmark.set(savedLandmark.landmark(), savedLandmark);
      this._watch?.changed(savedLandmark, null);
    });
  }

  /**
   * @internal For `extendLandmark` and `renameLandmark`: tells the game that a record it holds has changed, with the
   *  tiles it gained if it gained any.
   */
  touch(
    savedLandmark: SavedLandmark,
    added: LandmarkTile[] | null = null
  ): void {
    if (this.includes(savedLandmark)) {
      this._watch?.changed(savedLandmark, added);
    }
  }

  unregister(...savedLandmarks: SavedLandmark[]): void {
    savedLandmarks.forEach((savedLandmark: SavedLandmark): void => {
      if (!this.includes(savedLandmark)) {
        return;
      }

      super.unregister(savedLandmark);

      this._byLandmark.delete(savedLandmark.landmark());
      this._watch?.removed(savedLandmark);
    });
  }
}

export default SavedLandmark;
