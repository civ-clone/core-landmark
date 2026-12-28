import {
  Landmark,
  LandmarkDefinition,
  LandmarkTile,
  NamedLandmarkDefinition,
} from './Landmark';
import { SavedLandmarkRegistry } from './SavedLandmark';
import { LandmarkSize } from './checks';
import AdditionalData from '@civ-clone/core-data-object/AdditionalData';
import Game from '@civ-clone/core-game/Game';
import Player from '@civ-clone/core-player/Player';
import Tile from '@civ-clone/core-world/Tile';
/**
 * What a player's client is sent of a landmark: its id, to word its name by, its kind, and those of its tiles the
 *  player has seen, in the order they were defined. Never a tile they haven't. One named in play that was given a
 *  name has it as `name`: a translation key or the text itself, so try it as a key and show it as it is otherwise.
 */
export type PlayerLandmarkData = {
  id: string;
  kind: string;
  tiles: LandmarkTile[];
  name?: string;
};
/**
 * The tiles a player has seen, as anything that can be walked through and says where each is: a `PlayerWorld` is
 *  one, and so is a host's own gathering of several.
 */
export type SeenTiles = {
  forEach(iterator: (tile: { x(): number; y(): number }) => void): void;
};
/** Options for `playerLandmarksOf`. */
export type PlayerLandmarkOptions = {
  /** The game to read. Without (or `null`), it is the game the player is in, of those with landmarks. */
  game?: Game | null;
  /**
   * What the player has seen, in place of the worlds the game has for them (`game.playerWorlds`): for a host that
   *  shows a player more than their own world, such as an observer who is shown several players' worlds as one.
   *  One, or several, of which a tile in any is seen.
   */
  seen?: SeenTiles | SeenTiles[] | null;
};
/**
 * The players for whom a landmark was found by being named, or by growing: each had already seen one of the tiles
 *  it came to, and so is told nothing by `LandmarkDiscovered`. For whatever named it to tell them itself.
 */
export type LandmarkFinders = {
  id: string;
  players: Player[];
};
/** The id of the rule made as the first landmark is defined in a game, so that anything can switch it off or replace it. */
export declare const LANDMARK_RULE_IDS: Readonly<{
  readonly visibilityChanged: 'core-landmark:player/visibility-changed/landmarks';
}>;
/**
 * The landmarks of `game`: those defined by code in the order they were defined, then those named in play in the
 *  order they were named. All of each, whoever has seen it.
 */
export declare const landmarks: (game: Game) => Landmark[];
/** The landmark `game` has as `id`, of either kind, or `null`. */
export declare const landmarkById: (game: Game, id: string) => Landmark | null;
/**
 * The landmarks a tile is in, in the order they were defined: none, for most tiles. The tile itself, or where it is
 *  (`{ x, y }`). Whoever has seen it: for the engine, and not for a player's client.
 */
export declare const landmarksAt: (
  game: Game,
  tile: Tile | LandmarkTile
) => Landmark[];
/**
 * What `player` may know of the landmarks of the game they are in, as plain data for their client: each landmark
 *  with at least one tile they have seen, in the order they were defined, with its id, its kind and only those of
 *  its tiles they have seen. A landmark they have seen nothing of isn't there at all, so neither its id nor that it
 *  exists is given away, and how far a landmark runs beyond what they have seen isn't either.
 *
 * Seen is in a world of theirs (core-player-world), which a tile is from the moment they first see it, and stays:
 *  the worlds the game has for them, or what `options.seen` gives in their place.
 *
 * `options.game` is the game to read. Without, it is the game the player is in, of those with landmarks, and a
 *  player in none has no landmarks.
 */
export declare const playerLandmarksOf: (
  player: Player,
  options?: PlayerLandmarkOptions | null
) => PlayerLandmarkData[];
/**
 * Each player's landmarks as `landmarks`, a key of that player's own data: `playerLandmarksOf`, so only what that
 *  player has seen. A game registers one of its own as its first landmark is defined (`game.additionalData`), so a
 *  host has no need of this: it is for one that keeps its data keys somewhere else.
 *
 * This one reads `game` for the players in it, and for any other player the game they are in. It
 *  holds `game` weakly, so keeping it keeps no game.
 */
export declare const getAdditionalData: (game: Game) => AdditionalData[];
/**
 * Makes `game` able to load a save that has landmarks named in play: it registers their record's class
 *  (`game.classes`), which a save names. Once: a second call does nothing. `defineLandmarks` and `nameLandmarks` do
 *  it themselves, so this is for a plugin that names landmarks in play and has none to name as it loads. Call it as
 *  the plugin loads, before a save is read.
 */
export declare const registerLandmarks: (game: Game) => void;
/**
 * The event `game.engine` is given, with the landmark's id, as a landmark named in play stands down for one
 *  defined by code under the same id: `landmark:saved-landmark-shadowed`.
 */
export declare const LANDMARK_SHADOWED_EVENT =
  'landmark:saved-landmark-shadowed';
/**
 * The landmarks named in play in a game, which are saved with it: `game.extension(savedLandmarks)`, the extension
 *  `core-landmark:saved-landmarks`. Each record is all of a landmark, so it is the engine's and never a client's.
 *  Change it through `nameLandmarks`, `extendLandmark` and `renameLandmark`.
 */
export declare const savedLandmarks: import('@civ-clone/core-game/Extension').Extension<SavedLandmarkRegistry>;
/**
 * Defines landmarks in `game`, as their owner's code does: on a new game and on a load alike, as nothing of a
 *  landmark defined this way is saved (`nameLandmarks` is for one that has to be). They are checked first
 *  (`checkDefinitions`, against the landmarks the game's code has already defined), and a `LandmarkError` with
 *  every problem is thrown if any is found, with none of them defined.
 *
 * With `size`, every tile must be inside a world of that size, and a size that isn't a `width` and a `height` is
 *  itself refused. Without, the tiles are held to the size of the world the game is played on if a player in it has
 *  a world of their own by then, and to nothing if none has: a tile outside the world is then taken, and is never
 *  seen by anyone. So an owner that defines as it loads, before there is a world, gives the size of its map to have
 *  it checked.
 *
 * A landmark the game already has, exactly as it is (the same id, kind and tiles, in any order), is passed over
 *  without being checked again, so this can always run again with what it took before. A different one under an id
 *  another landmark defined by code has is refused.
 *
 * An id that a landmark named in play has is not refused: the one defined here is the game's from then on, and the
 *  one named in play stands down, with a warning (see `LANDMARK_SHADOWED_EVENT`). It is the same whichever came
 *  first, so a save always loads.
 *
 * The first call in a game that defines one also gives each player's data its `landmarks` key and registers the
 *  rule that processes `LandmarkDiscovered`.
 */
export declare const defineLandmarks: (
  game: Game,
  definitions: LandmarkDefinition[],
  size?: LandmarkSize | null
) => void;
/**
 * Names landmarks in `game` in play: ones that are kept in the save, and come back when it is loaded without
 *  anything defining them again. For what can't be defined again from code: a river of a map made by chance, named
 *  from a list as it is found. Each is a `LandmarkDefinition` that may have a `name`, the one chosen for it.
 *
 * They are checked as `defineLandmarks` checks its own, against a `size` or the world's in the same way, and a
 *  `LandmarkError` with every problem is thrown if any is found, with none of them named. A landmark the game has
 *  already named, exactly as it is (the same id, kind, name and tiles), is passed over. An id the game has for any
 *  other landmark, named or defined by code, is refused.
 *
 * Nobody is told of them by `LandmarkDiscovered` who has already seen one of their tiles, the tile whose sighting
 *  set the naming off included, in whatever order the rules for it run. So it returns who those are, for whatever
 *  names a landmark to tell them itself: for each landmark it named, in the order given, the players who had
 *  already seen one of its tiles.
 */
export declare const nameLandmarks: (
  game: Game,
  definitions: NamedLandmarkDefinition[],
  size?: LandmarkSize | null
) => LandmarkFinders[];
/**
 * Adds `tiles` to a landmark named in play, as more of it is found: those it already has are passed over. The tiles
 *  are checked as `nameLandmarks` checks them, against a `size` or the world's in the same way, and a
 *  `LandmarkError` is thrown, with nothing added, if any is wrong, or if `id` is not a landmark named in play.
 *
 * As with naming, nobody who has already seen one of its tiles, old or new, is told of it by `LandmarkDiscovered`.
 *  It returns the players who found it by this: who had seen one of the tiles it came to, and none of those it had.
 */
export declare const extendLandmark: (
  game: Game,
  id: string,
  tiles: LandmarkTile[],
  size?: LandmarkSize | null
) => Player[];
/**
 * Gives a landmark named in play another name, or with `null` none: a translation key, or the text itself. Throws a
 *  `LandmarkError`, with nothing changed, for a name that isn't text of at least one character with no space before
 *  or after it, or if `id` is not a landmark named in play.
 */
export declare const renameLandmark: (
  game: Game,
  id: string,
  name: string | null
) => void;
export default defineLandmarks;
