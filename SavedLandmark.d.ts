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
export declare class SavedLandmark extends DataObject {
  private _kind;
  private _landmark;
  private _name;
  private _tiles;
  /** @internal For `nameLandmarks`, which checks what it is given first: nothing is checked here. */
  constructor({ id, kind, tiles, name }: NamedLandmarkDefinition);
  /** As plain data, with tiles of its own. */
  definition(): NamedLandmarkDefinition;
  kind(): string;
  /** The landmark's id. */
  landmark(): string;
  /** What it was named, or `null`: a translation key, or the text itself. */
  name(): string | null;
  /** Its tiles, as a list of the caller's own. */
  tiles(): LandmarkTile[];
}
/**
 * @internal For `extendLandmark`, which checks the tiles first and tells the game: adds those of `tiles` the record
 *  doesn't have, and returns them.
 */
export declare const growSavedLandmark: (
  savedLandmark: SavedLandmark,
  tiles: LandmarkTile[]
) => LandmarkTile[];
/** @internal For `renameLandmark`, which checks the name first and tells the game. */
export declare const nameSavedLandmark: (
  savedLandmark: SavedLandmark,
  name: string | null
) => void;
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
export declare class SavedLandmarkRegistry extends EntityRegistry<SavedLandmark> {
  private _byLandmark;
  private _watch;
  constructor(watch?: SavedLandmarkWatch | null);
  /** The record of the landmark `id`, or `null`. */
  getByLandmark(id: string): SavedLandmark | null;
  /**
   * As any registry's, and how a loaded save's landmarks come back. Each is looked at first. One that is no
   *  landmark at all throws a `LandmarkError`, which fails the load that brought it. One whose id the registry
   *  already has a record of is passed over: without a word if the two are the same, and with a warning if not.
   */
  register(...savedLandmarks: SavedLandmark[]): void;
  /**
   * @internal For `extendLandmark` and `renameLandmark`: tells the game that a record it holds has changed, with the
   *  tiles it gained if it gained any.
   */
  touch(savedLandmark: SavedLandmark, added?: LandmarkTile[] | null): void;
  unregister(...savedLandmarks: SavedLandmark[]): void;
}
export default SavedLandmark;
