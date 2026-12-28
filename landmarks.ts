import {
  Landmark,
  LandmarkDefinition,
  LandmarkTile,
  NamedLandmarkDefinition,
  tileKey,
} from './Landmark';
import {
  SavedLandmark,
  SavedLandmarkRegistry,
  growSavedLandmark,
  nameSavedLandmark,
} from './SavedLandmark';
import World from '@civ-clone/core-world/World';
import { defineExtension } from '@civ-clone/core-game/Extension';
import { LandmarkError, LandmarkSize, checkDefinitions } from './checks';
import AdditionalData from '@civ-clone/core-data-object/AdditionalData';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import LandmarkDiscovered from './Rules/LandmarkDiscovered';
import Player from '@civ-clone/core-player/Player';
import PlayerWorld from '@civ-clone/core-player-world/PlayerWorld';
import Tile from '@civ-clone/core-world/Tile';
import VisibilityChanged from '@civ-clone/core-player-world/Rules/Player/VisibilityChanged';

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
export type LandmarkFinders = { id: string; players: Player[] };

// What one game holds besides what is saved: what its plugins defined as they loaded, and what is kept up from
//  that and from the landmarks named in play (`savedLandmarks`).
type Found = { ids: Set<string>; seeded: boolean };

type Book = {
  // Those defined by their owner's code, in the order they were defined.
  defined: Map<string, Landmark>;
  // Those named in play, in the order they were named: all but one whose id is also defined by code, which stands
  //  down for that one.
  named: Map<string, Landmark>;
  // The landmarks each tile is in, by `tileKey`: those defined by code, then those named in play.
  at: Map<string, Landmark[]>;
  // The ids of the landmarks each player has found, for the rule that says when one is. `seeded` once it has been
  //  worked out from their worlds, which it is the first time it is wanted; what is added before then (a landmark
  //  that came to a tile they had already seen) is kept. Never saved.
  found: WeakMap<Player, Found>;
  // While landmarks are being named: who is found to have seen each already, for `nameLandmarks` to hand back.
  finders: Map<string, Player[]> | null;
  // What has been warned of, once each.
  warned: Set<string>;
};

const books = new WeakMap<Game, Book>();

// The games landmarks are defined in, oldest first, to find the game a player is in. Each is held weakly, and no
//  rule or key holds one, so a game nothing else uses any more is let go.
let defined: WeakRef<Game>[] = [];

// The rule registries the rule has been put in, once each: one that has since had it taken out is left without.
const ruled = new WeakSet<object>();

const definedGames = (): Game[] =>
  defined
    .map((held: WeakRef<Game>): Game | undefined => held.deref())
    .filter((game: Game | undefined): game is Game => game !== undefined);

// The game `player` is in, of those landmarks are defined in, or `null` when they are in none: the last to have had
//  one defined that has them. A rule is made once and may be processed for more than one game, as a game made to
//  load into (core-save-game's `gameForLoad`) shares the rules of the game it was made from, so a rule that kept the
//  game it was made with would be reading the wrong one.
const landmarkGameOf = (player: Player): Game | null =>
  definedGames()
    .reverse()
    .find((game: Game): boolean => game.players.includes(player)) ?? null;

/** The id of the rule made as the first landmark is defined in a game, so that anything can switch it off or replace it. */
export const LANDMARK_RULE_IDS = Object.freeze({
  visibilityChanged: 'core-landmark:player/visibility-changed/landmarks',
} as const);

// The size of the world `game` is played on, once a player has a world of their own to read it from. Until then it
//  isn't known: a game has its players' worlds and not the world itself.
const sizeOf = (game: Game): LandmarkSize | null => {
  const [playerWorld] = game.playerWorlds.entries();

  return playerWorld === undefined
    ? null
    : { width: playerWorld.width(), height: playerWorld.height() };
};

/**
 * The landmarks of `game`: those defined by code in the order they were defined, then those named in play in the
 *  order they were named. All of each, whoever has seen it.
 */
export const landmarks = (game: Game): Landmark[] => all(bookOf(game));

/** The landmark `game` has as `id`, of either kind, or `null`. */
export const landmarkById = (game: Game, id: string): Landmark | null =>
  byId(bookOf(game), id) ?? null;

/**
 * The landmarks a tile is in, in the order they were defined: none, for most tiles. The tile itself, or where it is
 *  (`{ x, y }`). Whoever has seen it: for the engine, and not for a player's client.
 */
export const landmarksAt = (
  game: Game,
  tile: Tile | LandmarkTile
): Landmark[] => {
  const x = typeof tile.x === 'function' ? tile.x() : tile.x,
    y = typeof tile.y === 'function' ? tile.y() : tile.y;

  return [...(bookOf(game).at.get(tileKey(x, y)) ?? [])];
};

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
export const playerLandmarksOf = (
  player: Player,
  options?: PlayerLandmarkOptions | null
): PlayerLandmarkData[] => {
  const given = options?.seen ?? null,
    playing = options?.game ?? landmarkGameOf(player);

  if (playing === null) {
    return [];
  }

  const book = bookOf(playing);

  if (book.at.size === 0) {
    return [];
  }

  // One walk through what they have seen, keeping where each tile that is in a landmark is. A tile is matched by
  //  where it says it is, so a landmark's tile outside the world is never taken for one inside it.
  const seen = new Set<string>(),
    worlds: SeenTiles[] =
      given === null
        ? playing.playerWorlds.getBy('player', player)
        : Array.isArray(given)
        ? given
        : [given];

  worlds.forEach((world: SeenTiles): void =>
    world.forEach((tile): void => {
      const key = tileKey(tile.x(), tile.y());

      if (book.at.has(key)) {
        seen.add(key);
      }
    })
  );

  if (seen.size === 0) {
    return [];
  }

  return all(book).flatMap((landmark: Landmark): PlayerLandmarkData[] => {
    const tiles = landmark.tiles
      .filter(({ x, y }): boolean => seen.has(tileKey(x, y)))
      .map(({ x, y }): LandmarkTile => ({ x, y }));

    return tiles.length === 0
      ? []
      : [
          {
            id: landmark.id,
            kind: landmark.kind,
            tiles,
            ...(landmark.name === null ? {} : { name: landmark.name }),
          },
        ];
  });
};

const additionalDataFor = (
  current: (player: Player) => Game | null
): AdditionalData[] => [
  new AdditionalData(
    Player,
    'landmarks',
    (player: Player): PlayerLandmarkData[] =>
      playerLandmarksOf(player, { game: current(player) })
  ),
];

/**
 * Each player's landmarks as `landmarks`, a key of that player's own data: `playerLandmarksOf`, so only what that
 *  player has seen. A game registers one of its own as its first landmark is defined (`game.additionalData`), so a
 *  host has no need of this: it is for one that keeps its data keys somewhere else.
 *
 * This one reads `game` for the players in it, and for any other player the game they are in. It
 *  holds `game` weakly, so keeping it keeps no game.
 */
export const getAdditionalData = (game: Game): AdditionalData[] => {
  const held = new WeakRef(game);

  return additionalDataFor((player: Player): Game | null => {
    const mine = held.deref();

    return mine !== undefined && mine.players.includes(player)
      ? mine
      : landmarkGameOf(player);
  });
};

// The ids of the landmarks `player` had found in `game` before `added` was put into a world of theirs: those with a
//  tile in a world the game has for them, not counting `added` where only one of those worlds has it (the one it
//  has just been put into). Worked out once, the first time it is wanted, and kept up from then on.
const foundBy = (
  book: Book,
  playerWorlds: PlayerWorld[],
  player: Player,
  added: Tile
): Set<string> => {
  const known = book.found.get(player) ?? { ids: new Set(), seeded: false };

  book.found.set(player, known);

  if (known.seeded) {
    return known.ids;
  }

  const addedKey = tileKey(added.x(), added.y());
  let holding = 0;

  playerWorlds.forEach((playerWorld: PlayerWorld): void =>
    playerWorld.forEach((tile): void => {
      const key = tileKey(tile.x(), tile.y());

      if (key === addedKey && ++holding < 2) {
        return;
      }

      (book.at.get(key) ?? []).forEach((landmark: Landmark): void => {
        known.ids.add(landmark.id);
      });
    })
  );

  known.seeded = true;

  return known.ids;
};

/**
 * Makes `game` able to load a save that has landmarks named in play: it registers their record's class
 *  (`game.classes`), which a save names. Once: a second call does nothing. `defineLandmarks` and `nameLandmarks` do
 *  it themselves, so this is for a plugin that names landmarks in play and has none to name as it loads. Call it as
 *  the plugin loads, before a save is read.
 */
export const registerLandmarks = (game: Game): void => {
  if (game.classes.get('SavedLandmark') !== SavedLandmark) {
    game.classes.register(SavedLandmark);
  }
};

// What a game with landmarks needs besides them, once: the players' `landmarks` data, and the rule that notices a
//  landmark being seen for the first time. Neither holds the game, as both registries are shared with any game made
//  to load into from this one: each finds the game a player is in as it is asked.
const register = (game: Game): void => {
  registerLandmarks(game);

  if (!definedGames().includes(game)) {
    defined = [...definedGames(), game].map(
      (held: Game): WeakRef<Game> => new WeakRef(held)
    );
  }

  if (
    !game.additionalData
      .getByType(Player)
      .some((additionalData): boolean => additionalData.key() === 'landmarks')
  ) {
    game.additionalData.register(...additionalDataFor(landmarkGameOf));
  }

  const ruleId = LANDMARK_RULE_IDS.visibilityChanged;

  // Once for a registry, ever: taken out since, it stays out.
  if (ruled.has(game.rules)) {
    return;
  }

  ruled.add(game.rules);

  if (game.rules.getById(ruleId) === null) {
    game.rules.register(
      new VisibilityChanged(
        ruleId,
        new Effect((tile: Tile, player: Player): void => {
          const playing = landmarkGameOf(player);

          if (playing === null) {
            return;
          }

          const here = landmarksAt(playing, tile);

          if (here.length === 0) {
            return;
          }

          const playerWorlds = playing.playerWorlds.getBy('player', player);

          // Only for a world the game has for them: a tile put into any other world of theirs (one a host made to
          //  show them more, say) is nothing they have seen in this game.
          if (
            !playerWorlds.some((playerWorld: PlayerWorld): boolean =>
              playerWorld.includes(tile)
            )
          ) {
            return;
          }

          // What they have found is worked out from their worlds and kept for as long as the game is, and never
          //  saved: a loaded game works it out again.
          const found = foundBy(bookOf(playing), playerWorlds, player, tile);

          here
            .filter((landmark: Landmark): boolean => !found.has(landmark.id))
            .forEach((landmark: Landmark): void => {
              found.add(landmark.id);

              playing.rules.process(
                LandmarkDiscovered,
                player,
                landmark,
                playing
              );
            });
        })
      )
    );
  }
};

// What was handed in, read once and copied: what is checked is then what is kept, whatever the original does when it
//  is read again, and changing it afterwards changes nothing. What can't be read is left as it is, for the check to
//  say so, and what isn't a list is `null`.
const copied = (definitions: unknown): unknown[] | null => {
  try {
    if (!Array.isArray(definitions)) {
      return null;
    }

    return definitions.map((definition: unknown): unknown => {
      try {
        if (
          typeof definition !== 'object' ||
          definition === null ||
          Array.isArray(definition)
        ) {
          return definition;
        }

        const copy: Record<string, unknown> = { ...definition };

        if (Array.isArray(copy.tiles)) {
          copy.tiles = copy.tiles.map((tile: unknown): unknown =>
            typeof tile === 'object' && tile !== null && !Array.isArray(tile)
              ? { ...tile }
              : tile
          );
        }

        return copy;
      } catch {
        return definition;
      }
    });
  } catch {
    return null;
  }
};

// Whether `definition` is a landmark `book` already has, exactly, and of the kind asked after: never throws,
//  whatever it is.
const held = (book: Book, definition: unknown, named: boolean): boolean => {
  try {
    const { id, kind, tiles, name } = definition as NamedLandmarkDefinition,
      existing = typeof id === 'string' ? byId(book, id) : undefined;

    return (
      existing !== undefined &&
      existing.saved === named &&
      typeof kind === 'string' &&
      (name === undefined || typeof name === 'string') &&
      Array.isArray(tiles) &&
      tiles.length > 0 &&
      tiles.every(
        (tile: unknown): boolean =>
          typeof tile === 'object' &&
          tile !== null &&
          Number.isInteger((tile as LandmarkTile).x) &&
          Number.isInteger((tile as LandmarkTile).y)
      ) &&
      Object.keys(definition as object).every((key: string): boolean =>
        ['id', 'kind', 'tiles', ...(named ? ['name'] : [])].includes(key)
      ) &&
      existing.is({ id, kind, tiles, ...(name === undefined ? {} : { name }) })
    );
  } catch {
    return false;
  }
};

// Only its width and height are taken from a size, and one that was given has to have both: a missing one is
//  passed on as `null`, which is refused, where `undefined` would be taken for no size at all. Without one, the
//  size of the world the game is played on, where a player has a world to read it from.
const sizeFor = (
  game: Game,
  size: LandmarkSize | null | undefined
): Partial<LandmarkSize> =>
  size === undefined || size === null
    ? sizeOf(game) ?? {}
    : ({
        width: (size as Partial<LandmarkSize>).width ?? null,
        height: (size as Partial<LandmarkSize>).height ?? null,
      } as unknown as LandmarkSize);

// By game, and never shared: a second game in the same process starts with none.
const bookOf = (game: Game): Book => {
  let book = books.get(game);

  if (book === undefined) {
    book = {
      defined: new Map(),
      named: new Map(),
      at: new Map(),
      found: new WeakMap(),
      finders: null,
      warned: new Set(),
    };

    books.set(game, book);
  }

  return book;
};

// Each thing once a game.
const warnOnce = (book: Book, key: string, message: string): void => {
  if (book.warned.has(key)) {
    return;
  }

  book.warned.add(key);
  console.warn(`core-landmark: ${message}`);
};

const all = (book: Book): Landmark[] => [
  ...book.defined.values(),
  ...book.named.values(),
];

const byId = (book: Book, id: string): Landmark | undefined =>
  book.defined.get(id) ?? book.named.get(id);

// Puts `landmark` among those each of its tiles is in: after the others of its kind, those defined by code first.
const index = (book: Book, landmark: Landmark): void =>
  landmark.tiles.forEach(({ x, y }): void => {
    const key = tileKey(x, y),
      there = book.at.get(key) ?? [];

    book.at.set(
      key,
      landmark.saved
        ? [...there, landmark]
        : [
            ...there.filter(({ saved }: Landmark): boolean => !saved),
            landmark,
            ...there.filter(({ saved }: Landmark): boolean => saved),
          ]
    );
  });

const unindex = (book: Book, landmark: Landmark): void =>
  landmark.tiles.forEach(({ x, y }): void => {
    const key = tileKey(x, y),
      left = (book.at.get(key) ?? []).filter(
        (other: Landmark): boolean => other !== landmark
      );

    if (left.length === 0) {
      book.at.delete(key);
    } else {
      book.at.set(key, left);
    }
  });

/**
 * The event `game.engine` is given, with the landmark's id, as a landmark named in play stands down for one
 *  defined by code under the same id: `landmark:saved-landmark-shadowed`.
 */
export const LANDMARK_SHADOWED_EVENT = 'landmark:saved-landmark-shadowed';

// A landmark named in play shares its id with one defined by code: the one defined by code is the game's, and this
//  says so, once for each id.
const shadowed = (game: Game, book: Book, id: string): void => {
  if (book.warned.has(`shadowed:${id}`)) {
    return;
  }

  warnOnce(
    book,
    `shadowed:${id}`,
    `a landmark named in play, which the save holds, and one defined by its owner's code are both known as '${id}'. The one defined by code is used. The one named in play is left out of the game and of what any player is sent, and stays in the save unused: it is a landmark again in a game where nothing defines that id.`
  );
  game.engine.emit(LANDMARK_SHADOWED_EVENT, id);
};

// The world `playerWorld` is of, once it has a tile to say: kept, as it doesn't change.
const worlds = new WeakMap<PlayerWorld, World>();

const worldOf = (playerWorld: PlayerWorld): World | null => {
  let world = worlds.get(playerWorld) ?? null;

  if (world === null) {
    const [first] = playerWorld.entries();

    if (first === undefined) {
      return null;
    }

    world = first.tile().map();
    worlds.set(playerWorld, world);
  }

  return world;
};

// Whether the tile at (`x`, `y`) is in one of `playerWorlds`: looked up by where it is, and never by walking them.
const seenIn = (playerWorlds: PlayerWorld[], x: number, y: number): boolean =>
  playerWorlds.some((playerWorld: PlayerWorld): boolean => {
    const world = worldOf(playerWorld);

    return (
      world !== null &&
      // Inside the world first: one that wraps gives a tile for any place at all.
      x >= 0 &&
      y >= 0 &&
      x < world.width() &&
      y < world.height() &&
      playerWorld.includes(world.get(x, y))
    );
  });

// Notes that the landmark `id` has come to `tiles`, in `game`: every player who has already seen one of them has
//  found it, there and then, and is told nothing. So a landmark is only ever a discovery for a player who sees it
//  after it is there, whichever of this package's rule and the one that put it there runs first for a tile.
//  Returns those it was news to: who hadn't found it already, by the tiles it had before (`had`).
const arrivedAt = (
  game: Game,
  book: Book,
  id: string,
  tiles: readonly LandmarkTile[],
  had: readonly LandmarkTile[] = []
): Player[] => {
  const seen =
    (playerWorlds: PlayerWorld[]) =>
    ({ x, y }: LandmarkTile): boolean =>
      seenIn(playerWorlds, x, y);

  return game.players.entries().filter((player: Player): boolean => {
    const known = book.found.get(player);

    if (known?.ids.has(id)) {
      return false;
    }

    const playerWorlds = game.playerWorlds.getBy('player', player);

    if (!tiles.some(seen(playerWorlds))) {
      return false;
    }

    const found = known ?? { ids: new Set<string>(), seeded: false };

    book.found.set(player, found);
    found.ids.add(id);

    // Where what they have found has yet to be worked out, they may have found it by a tile it already had.
    return found.seeded || !had.some(seen(playerWorlds));
  });
};

// Brings what `game` has of the landmark `savedLandmark` records up to date with it: as it is taken, from a save or
//  from `nameLandmarks`, and as it grows or is renamed. `added` are the tiles it has just come to: all of them,
//  without.
const followed = (
  game: Game,
  savedLandmark: SavedLandmark,
  added: LandmarkTile[] | null
): void => {
  const book = bookOf(game),
    id = savedLandmark.landmark(),
    before = book.named.get(id);

  if (before !== undefined) {
    unindex(book, before);
  }

  // What any game with landmarks has: one that has them from its save alone, too.
  register(game);

  if (book.defined.has(id)) {
    book.named.delete(id);
    shadowed(game, book, id);
    // Who had found the one named in play has found the one defined by code: as it is when the code defines it
    //  after the save is in.
    arrivedAt(game, book, id, savedLandmark.tiles());

    return;
  }

  const landmark = new Landmark(savedLandmark.definition(), true);

  // In the place it had, where it had one.
  book.named.set(id, landmark);
  index(book, landmark);

  const players = arrivedAt(
    game,
    book,
    id,
    added ?? landmark.tiles,
    added === null ? [] : before?.tiles ?? []
  );

  book.finders?.set(id, players);
};

/**
 * The landmarks named in play in a game, which are saved with it: `game.extension(savedLandmarks)`, the extension
 *  `core-landmark:saved-landmarks`. Each record is all of a landmark, so it is the engine's and never a client's.
 *  Change it through `nameLandmarks`, `extendLandmark` and `renameLandmark`.
 */
export const savedLandmarks = defineExtension('core-landmark:saved-landmarks', {
  // It holds its game weakly, and is the game's own: neither keeps the other.
  create: (game: Game): SavedLandmarkRegistry => {
    const held = new WeakRef(game);

    return new SavedLandmarkRegistry({
      // As a save is loaded, and as one is named: a record is a landmark, or the load that brought it fails.
      admit: (savedLandmark, registry): boolean => {
        const definition = savedLandmark.definition(),
          problems = checkDefinitions([definition], { named: true });

        if (problems.length > 0) {
          throw new LandmarkError(problems);
        }

        const existing = registry.getByLandmark(definition.id),
          mine = held.deref();

        if (existing === null) {
          return true;
        }

        // The save loaded again, or what a plugin named as it loaded: the one that is there stays.
        if (
          mine !== undefined &&
          !new Landmark(existing.definition(), true).is(definition)
        ) {
          warnOnce(
            bookOf(mine),
            `twice:${definition.id}`,
            `the landmark '${definition.id}' is named in play already, differently, so another record of it is left out: the one the game has stays as it is.`
          );
        }

        return false;
      },
      changed: (savedLandmark, added): void => {
        const mine = held.deref();

        if (mine !== undefined) {
          followed(mine, savedLandmark, added);
        }
      },
      removed: (savedLandmark): void => {
        const mine = held.deref(),
          book = mine === undefined ? undefined : bookOf(mine),
          landmark = book?.named.get(savedLandmark.landmark());

        if (book !== undefined && landmark !== undefined) {
          unindex(book, landmark);
          book.named.delete(landmark.id);
        }
      },
    });
  },
  disposition: 'state',
});

// What of `definitions` is to be added to `game`, as copies, each id once: those the game has as they are are
//  passed over. Throws a `LandmarkError` with everything wrong with the rest, if anything is.
const checked = (
  game: Game,
  definitions: unknown,
  size: LandmarkSize | null | undefined,
  named: boolean
): NamedLandmarkDefinition[] => {
  const book = bookOf(game),
    copies = copied(definitions),
    fresh =
      copies === null
        ? null
        : copies.filter(
            (definition: unknown): boolean => !held(book, definition, named)
          ),
    problems = checkDefinitions(fresh, {
      // One defined by code is held only to the others defined by code: one named in play under its id stands
      //  down for it.
      known: named ? all(book) : book.defined.values(),
      named,
      ...sizeFor(game, size),
    }),
    ids = new Set<string>();

  if (problems.length > 0) {
    throw new LandmarkError(problems);
  }

  return (fresh as NamedLandmarkDefinition[]).filter(
    ({ id }: NamedLandmarkDefinition): boolean =>
      !ids.has(id) && ids.add(id) !== null
  );
};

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
export const defineLandmarks = (
  game: Game,
  definitions: LandmarkDefinition[],
  size?: LandmarkSize | null
): void => {
  const fresh = checked(game, definitions, size, false),
    book = bookOf(game);

  // A game that has defined none is left as it was: no key, and no rule.
  if (fresh.length === 0 && book.defined.size === 0 && book.named.size === 0) {
    return;
  }

  register(game);

  fresh.forEach((definition: NamedLandmarkDefinition): void => {
    const landmark = new Landmark(definition),
      standsDown = book.named.get(landmark.id);

    if (standsDown !== undefined) {
      unindex(book, standsDown);
      book.named.delete(landmark.id);
      shadowed(game, book, landmark.id);
    }

    book.defined.set(landmark.id, landmark);
    index(book, landmark);

    // One that a player has already seen part of is found already, and is not announced.
    arrivedAt(game, book, landmark.id, landmark.tiles);
  });
};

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
export const nameLandmarks = (
  game: Game,
  definitions: NamedLandmarkDefinition[],
  size?: LandmarkSize | null
): LandmarkFinders[] => {
  const fresh = checked(game, definitions, size, true);

  if (fresh.length === 0) {
    return [];
  }

  registerLandmarks(game);

  const book = bookOf(game),
    finders = new Map<string, Player[]>(),
    outer = book.finders;

  book.finders = finders;

  try {
    game
      .extension(savedLandmarks)
      .register(
        ...fresh.map(
          (definition: NamedLandmarkDefinition): SavedLandmark =>
            new SavedLandmark(definition)
        )
      );
  } finally {
    book.finders = outer;
  }

  return fresh.map(
    ({ id }: NamedLandmarkDefinition): LandmarkFinders => ({
      id,
      players: finders.get(id) ?? [],
    })
  );
};

// The record of the landmark `id` named in play in `game`, to change it: throws for any other.
const savedLandmarkOf = (game: Game, id: string): SavedLandmark => {
  const book = bookOf(game),
    savedLandmark = book.named.has(id)
      ? game.extension(savedLandmarks).getByLandmark(id)
      : null;

  if (savedLandmark === null) {
    throw new LandmarkError([
      book.defined.has(id)
        ? `the landmark '${id}' is defined by its owner's code, and only a landmark named in play can be changed: its owner changes it by defining it differently`
        : `no landmark of this game is known as ${
            typeof id === 'string' ? `'${id}'` : 'that'
          }`,
    ]);
  }

  return savedLandmark;
};

/**
 * Adds `tiles` to a landmark named in play, as more of it is found: those it already has are passed over. The tiles
 *  are checked as `nameLandmarks` checks them, against a `size` or the world's in the same way, and a
 *  `LandmarkError` is thrown, with nothing added, if any is wrong, or if `id` is not a landmark named in play.
 *
 * As with naming, nobody who has already seen one of its tiles, old or new, is told of it by `LandmarkDiscovered`.
 *  It returns the players who found it by this: who had seen one of the tiles it came to, and none of those it had.
 */
export const extendLandmark = (
  game: Game,
  id: string,
  tiles: LandmarkTile[],
  size?: LandmarkSize | null
): Player[] => {
  const savedLandmark = savedLandmarkOf(game, id),
    [copy] = copied([{ id, kind: savedLandmark.kind(), tiles }]) as [
      NamedLandmarkDefinition
    ],
    problems = checkDefinitions([copy], {
      named: true,
      ...sizeFor(game, size),
    });

  if (problems.length > 0) {
    throw new LandmarkError(problems);
  }

  const added = growSavedLandmark(savedLandmark, copy.tiles);

  if (added.length === 0) {
    return [];
  }

  const book = bookOf(game),
    finders = new Map<string, Player[]>(),
    outer = book.finders;

  book.finders = finders;

  try {
    game.extension(savedLandmarks).touch(savedLandmark, added);
  } finally {
    book.finders = outer;
  }

  return finders.get(id) ?? [];
};

/**
 * Gives a landmark named in play another name, or with `null` none: a translation key, or the text itself. Throws a
 *  `LandmarkError`, with nothing changed, for a name that isn't text of at least one character with no space before
 *  or after it, or if `id` is not a landmark named in play.
 */
export const renameLandmark = (
  game: Game,
  id: string,
  name: string | null
): void => {
  const savedLandmark = savedLandmarkOf(game, id),
    problems =
      name === null
        ? []
        : typeof name !== 'string'
        ? [
            `the landmark '${id}' can't be given a \`name\` that is not text of at least one character with no space before or after it, or \`null\` for none`,
          ]
        : checkDefinitions(
            [{ id, kind: savedLandmark.kind(), tiles: [{ x: 0, y: 0 }], name }],
            { named: true }
          );

  if (problems.length > 0) {
    throw new LandmarkError(problems);
  }

  nameSavedLandmark(savedLandmark, name);
  // No tiles gained, so nobody finds it by this.
  game.extension(savedLandmarks).touch(savedLandmark, []);
};

export default defineLandmarks;
