import { Landmark, LandmarkDefinition, LandmarkTile } from './Landmark';
import { LandmarkSize } from './checks';
import AdditionalData from '@civ-clone/core-data-object/AdditionalData';
import Game from '@civ-clone/core-game/Game';
import Player from '@civ-clone/core-player/Player';
import Tile from '@civ-clone/core-world/Tile';
/**
 * What a player's client is sent of a landmark: its id, to word its name by, its kind, and those of its tiles the
 *  player has seen, in the order they were defined. Never a tile they haven't.
 */
export type PlayerLandmarkData = {
  id: string;
  kind: string;
  tiles: LandmarkTile[];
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
/** The id of the rule made as the first landmark is defined in a game, so that anything can switch it off or replace it. */
export declare const LANDMARK_RULE_IDS: Readonly<{
  readonly visibilityChanged: 'core-landmark:player/visibility-changed/landmarks';
}>;
/** The landmarks defined in `game`, in the order they were defined: all of each, whoever has seen it. */
export declare const landmarks: (game: Game) => Landmark[];
/** The landmark defined in `game` as `id`, or `null`. */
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
 * Defines landmarks in `game`: on a new game and on a load alike, as nothing of a landmark is saved. They are
 *  checked first (`checkDefinitions`, against the landmarks the game already has), and a `LandmarkError` with every
 *  problem is thrown if any is found, with none of them defined.
 *
 * With `size`, every tile must be inside a world of that size, and a size that isn't a `width` and a `height` is
 *  itself refused. Without, the tiles are held to the size of the world the game is played on if a player in it has
 *  a world of their own by then, and to nothing if none has: a tile outside the world is then taken, and is never
 *  seen by anyone. So an owner that defines as it loads, before there is a world, gives the size of its map to have
 *  it checked.
 *
 * A landmark the game already has, exactly as it is (the same id, kind and tiles, in any order), is passed over
 *  without being checked again, so this can always run again with what it took before. A different one under an id
 *  already taken is refused.
 *
 * The first call in a game that defines one also gives each player's data its `landmarks` key and registers the
 *  rule that processes `LandmarkDiscovered`.
 */
export declare const defineLandmarks: (
  game: Game,
  definitions: LandmarkDefinition[],
  size?: LandmarkSize | null
) => void;
export default defineLandmarks;
