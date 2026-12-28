"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renameLandmark = exports.extendLandmark = exports.nameLandmarks = exports.defineLandmarks = exports.savedLandmarks = exports.LANDMARK_SHADOWED_EVENT = exports.registerLandmarks = exports.getAdditionalData = exports.playerLandmarksOf = exports.landmarksAt = exports.landmarkById = exports.landmarks = exports.LANDMARK_RULE_IDS = void 0;
const Landmark_1 = require("./Landmark");
const SavedLandmark_1 = require("./SavedLandmark");
const Extension_1 = require("@civ-clone/core-game/Extension");
const checks_1 = require("./checks");
const AdditionalData_1 = require("@civ-clone/core-data-object/AdditionalData");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const LandmarkDiscovered_1 = require("./Rules/LandmarkDiscovered");
const Player_1 = require("@civ-clone/core-player/Player");
const VisibilityChanged_1 = require("@civ-clone/core-player-world/Rules/Player/VisibilityChanged");
const books = new WeakMap();
// The games landmarks are defined in, oldest first, to find the game a player is in. Each is held weakly, and no
//  rule or key holds one, so a game nothing else uses any more is let go.
let defined = [];
// The rule registries the rule has been put in, once each: one that has since had it taken out is left without.
const ruled = new WeakSet();
const definedGames = () => defined
    .map((held) => held.deref())
    .filter((game) => game !== undefined);
// The game `player` is in, of those landmarks are defined in, or `null` when they are in none: the last to have had
//  one defined that has them. A rule is made once and may be processed for more than one game, as a game made to
//  load into (core-save-game's `gameForLoad`) shares the rules of the game it was made from, so a rule that kept the
//  game it was made with would be reading the wrong one.
const landmarkGameOf = (player) => {
    var _a;
    return (_a = definedGames()
        .reverse()
        .find((game) => game.players.includes(player))) !== null && _a !== void 0 ? _a : null;
};
/** The id of the rule made as the first landmark is defined in a game, so that anything can switch it off or replace it. */
exports.LANDMARK_RULE_IDS = Object.freeze({
    visibilityChanged: 'core-landmark:player/visibility-changed/landmarks',
});
// The size of the world `game` is played on, once a player has a world of their own to read it from. Until then it
//  isn't known: a game has its players' worlds and not the world itself.
const sizeOf = (game) => {
    const [playerWorld] = game.playerWorlds.entries();
    return playerWorld === undefined
        ? null
        : { width: playerWorld.width(), height: playerWorld.height() };
};
/**
 * The landmarks of `game`: those defined by code in the order they were defined, then those named in play in the
 *  order they were named. All of each, whoever has seen it.
 */
const landmarks = (game) => all(bookOf(game));
exports.landmarks = landmarks;
/** The landmark `game` has as `id`, of either kind, or `null`. */
const landmarkById = (game, id) => { var _a; return (_a = byId(bookOf(game), id)) !== null && _a !== void 0 ? _a : null; };
exports.landmarkById = landmarkById;
/**
 * The landmarks a tile is in, in the order they were defined: none, for most tiles. The tile itself, or where it is
 *  (`{ x, y }`). Whoever has seen it: for the engine, and not for a player's client.
 */
const landmarksAt = (game, tile) => {
    var _a;
    const x = typeof tile.x === 'function' ? tile.x() : tile.x, y = typeof tile.y === 'function' ? tile.y() : tile.y;
    return [...((_a = bookOf(game).at.get((0, Landmark_1.tileKey)(x, y))) !== null && _a !== void 0 ? _a : [])];
};
exports.landmarksAt = landmarksAt;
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
const playerLandmarksOf = (player, options) => {
    var _a, _b;
    const given = (_a = options === null || options === void 0 ? void 0 : options.seen) !== null && _a !== void 0 ? _a : null, playing = (_b = options === null || options === void 0 ? void 0 : options.game) !== null && _b !== void 0 ? _b : landmarkGameOf(player);
    if (playing === null) {
        return [];
    }
    const book = bookOf(playing);
    if (book.at.size === 0) {
        return [];
    }
    // One walk through what they have seen, keeping where each tile that is in a landmark is. A tile is matched by
    //  where it says it is, so a landmark's tile outside the world is never taken for one inside it.
    const seen = new Set(), worlds = given === null
        ? playing.playerWorlds.getBy('player', player)
        : Array.isArray(given)
            ? given
            : [given];
    worlds.forEach((world) => world.forEach((tile) => {
        const key = (0, Landmark_1.tileKey)(tile.x(), tile.y());
        if (book.at.has(key)) {
            seen.add(key);
        }
    }));
    if (seen.size === 0) {
        return [];
    }
    return all(book).flatMap((landmark) => {
        const tiles = landmark.tiles
            .filter(({ x, y }) => seen.has((0, Landmark_1.tileKey)(x, y)))
            .map(({ x, y }) => ({ x, y }));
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
exports.playerLandmarksOf = playerLandmarksOf;
const additionalDataFor = (current) => [
    new AdditionalData_1.default(Player_1.default, 'landmarks', (player) => (0, exports.playerLandmarksOf)(player, { game: current(player) })),
];
/**
 * Each player's landmarks as `landmarks`, a key of that player's own data: `playerLandmarksOf`, so only what that
 *  player has seen. A game registers one of its own as its first landmark is defined (`game.additionalData`), so a
 *  host has no need of this: it is for one that keeps its data keys somewhere else.
 *
 * This one reads `game` for the players in it, and for any other player the game they are in. It
 *  holds `game` weakly, so keeping it keeps no game.
 */
const getAdditionalData = (game) => {
    const held = new WeakRef(game);
    return additionalDataFor((player) => {
        const mine = held.deref();
        return mine !== undefined && mine.players.includes(player)
            ? mine
            : landmarkGameOf(player);
    });
};
exports.getAdditionalData = getAdditionalData;
// The ids of the landmarks `player` had found in `game` before `added` was put into a world of theirs: those with a
//  tile in a world the game has for them, not counting `added` where only one of those worlds has it (the one it
//  has just been put into). Worked out once, the first time it is wanted, and kept up from then on.
const foundBy = (book, playerWorlds, player, added) => {
    var _a;
    const known = (_a = book.found.get(player)) !== null && _a !== void 0 ? _a : { ids: new Set(), seeded: false };
    book.found.set(player, known);
    if (known.seeded) {
        return known.ids;
    }
    const addedKey = (0, Landmark_1.tileKey)(added.x(), added.y());
    let holding = 0;
    playerWorlds.forEach((playerWorld) => playerWorld.forEach((tile) => {
        var _a;
        const key = (0, Landmark_1.tileKey)(tile.x(), tile.y());
        if (key === addedKey && ++holding < 2) {
            return;
        }
        ((_a = book.at.get(key)) !== null && _a !== void 0 ? _a : []).forEach((landmark) => {
            known.ids.add(landmark.id);
        });
    }));
    known.seeded = true;
    return known.ids;
};
/**
 * Makes `game` able to load a save that has landmarks named in play: it registers their record's class
 *  (`game.classes`), which a save names. Once: a second call does nothing. `defineLandmarks` and `nameLandmarks` do
 *  it themselves, so this is for a plugin that names landmarks in play and has none to name as it loads. Call it as
 *  the plugin loads, before a save is read.
 */
const registerLandmarks = (game) => {
    if (game.classes.get('SavedLandmark') !== SavedLandmark_1.SavedLandmark) {
        game.classes.register(SavedLandmark_1.SavedLandmark);
    }
};
exports.registerLandmarks = registerLandmarks;
// What a game with landmarks needs besides them, once: the players' `landmarks` data, and the rule that notices a
//  landmark being seen for the first time. Neither holds the game, as both registries are shared with any game made
//  to load into from this one: each finds the game a player is in as it is asked.
const register = (game) => {
    (0, exports.registerLandmarks)(game);
    if (!definedGames().includes(game)) {
        defined = [...definedGames(), game].map((held) => new WeakRef(held));
    }
    if (!game.additionalData
        .getByType(Player_1.default)
        .some((additionalData) => additionalData.key() === 'landmarks')) {
        game.additionalData.register(...additionalDataFor(landmarkGameOf));
    }
    const ruleId = exports.LANDMARK_RULE_IDS.visibilityChanged;
    // Once for a registry, ever: taken out since, it stays out.
    if (ruled.has(game.rules)) {
        return;
    }
    ruled.add(game.rules);
    if (game.rules.getById(ruleId) === null) {
        game.rules.register(new VisibilityChanged_1.default(ruleId, new Effect_1.default((tile, player) => {
            const playing = landmarkGameOf(player);
            if (playing === null) {
                return;
            }
            const here = (0, exports.landmarksAt)(playing, tile);
            if (here.length === 0) {
                return;
            }
            const playerWorlds = playing.playerWorlds.getBy('player', player);
            // Only for a world the game has for them: a tile put into any other world of theirs (one a host made to
            //  show them more, say) is nothing they have seen in this game.
            if (!playerWorlds.some((playerWorld) => playerWorld.includes(tile))) {
                return;
            }
            // What they have found is worked out from their worlds and kept for as long as the game is, and never
            //  saved: a loaded game works it out again.
            const found = foundBy(bookOf(playing), playerWorlds, player, tile);
            here
                .filter((landmark) => !found.has(landmark.id))
                .forEach((landmark) => {
                found.add(landmark.id);
                playing.rules.process(LandmarkDiscovered_1.default, player, landmark, playing);
            });
        })));
    }
};
// What was handed in, read once and copied: what is checked is then what is kept, whatever the original does when it
//  is read again, and changing it afterwards changes nothing. What can't be read is left as it is, for the check to
//  say so, and what isn't a list is `null`.
const copied = (definitions) => {
    try {
        if (!Array.isArray(definitions)) {
            return null;
        }
        return definitions.map((definition) => {
            try {
                if (typeof definition !== 'object' ||
                    definition === null ||
                    Array.isArray(definition)) {
                    return definition;
                }
                const copy = { ...definition };
                if (Array.isArray(copy.tiles)) {
                    copy.tiles = copy.tiles.map((tile) => typeof tile === 'object' && tile !== null && !Array.isArray(tile)
                        ? { ...tile }
                        : tile);
                }
                return copy;
            }
            catch (_a) {
                return definition;
            }
        });
    }
    catch (_a) {
        return null;
    }
};
// Whether `definition` is a landmark `book` already has, exactly, and of the kind asked after: never throws,
//  whatever it is.
const held = (book, definition, named) => {
    try {
        const { id, kind, tiles, name } = definition, existing = typeof id === 'string' ? byId(book, id) : undefined;
        return (existing !== undefined &&
            existing.saved === named &&
            typeof kind === 'string' &&
            (name === undefined || typeof name === 'string') &&
            Array.isArray(tiles) &&
            tiles.length > 0 &&
            tiles.every((tile) => typeof tile === 'object' &&
                tile !== null &&
                Number.isInteger(tile.x) &&
                Number.isInteger(tile.y)) &&
            Object.keys(definition).every((key) => ['id', 'kind', 'tiles', ...(named ? ['name'] : [])].includes(key)) &&
            existing.is({ id, kind, tiles, ...(name === undefined ? {} : { name }) }));
    }
    catch (_a) {
        return false;
    }
};
// Only its width and height are taken from a size, and one that was given has to have both: a missing one is
//  passed on as `null`, which is refused, where `undefined` would be taken for no size at all. Without one, the
//  size of the world the game is played on, where a player has a world to read it from.
const sizeFor = (game, size) => {
    var _a, _b, _c;
    return size === undefined || size === null
        ? (_a = sizeOf(game)) !== null && _a !== void 0 ? _a : {}
        : {
            width: (_b = size.width) !== null && _b !== void 0 ? _b : null,
            height: (_c = size.height) !== null && _c !== void 0 ? _c : null,
        };
};
// By game, and never shared: a second game in the same process starts with none.
const bookOf = (game) => {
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
const warnOnce = (book, key, message) => {
    if (book.warned.has(key)) {
        return;
    }
    book.warned.add(key);
    console.warn(`core-landmark: ${message}`);
};
const all = (book) => [
    ...book.defined.values(),
    ...book.named.values(),
];
const byId = (book, id) => { var _a; return (_a = book.defined.get(id)) !== null && _a !== void 0 ? _a : book.named.get(id); };
// Puts `landmark` among those each of its tiles is in: after the others of its kind, those defined by code first.
const index = (book, landmark) => landmark.tiles.forEach(({ x, y }) => {
    var _a;
    const key = (0, Landmark_1.tileKey)(x, y), there = (_a = book.at.get(key)) !== null && _a !== void 0 ? _a : [];
    book.at.set(key, landmark.saved
        ? [...there, landmark]
        : [
            ...there.filter(({ saved }) => !saved),
            landmark,
            ...there.filter(({ saved }) => saved),
        ]);
});
const unindex = (book, landmark) => landmark.tiles.forEach(({ x, y }) => {
    var _a;
    const key = (0, Landmark_1.tileKey)(x, y), left = ((_a = book.at.get(key)) !== null && _a !== void 0 ? _a : []).filter((other) => other !== landmark);
    if (left.length === 0) {
        book.at.delete(key);
    }
    else {
        book.at.set(key, left);
    }
});
/**
 * The event `game.engine` is given, with the landmark's id, as a landmark named in play stands down for one
 *  defined by code under the same id: `landmark:saved-landmark-shadowed`.
 */
exports.LANDMARK_SHADOWED_EVENT = 'landmark:saved-landmark-shadowed';
// A landmark named in play shares its id with one defined by code: the one defined by code is the game's, and this
//  says so, once for each id.
const shadowed = (game, book, id) => {
    if (book.warned.has(`shadowed:${id}`)) {
        return;
    }
    warnOnce(book, `shadowed:${id}`, `a landmark named in play, which the save holds, and one defined by its owner's code are both known as '${id}'. The one defined by code is used. The one named in play is left out of the game and of what any player is sent, and stays in the save unused: it is a landmark again in a game where nothing defines that id.`);
    game.engine.emit(exports.LANDMARK_SHADOWED_EVENT, id);
};
// The world `playerWorld` is of, once it has a tile to say: kept, as it doesn't change.
const worlds = new WeakMap();
const worldOf = (playerWorld) => {
    var _a;
    let world = (_a = worlds.get(playerWorld)) !== null && _a !== void 0 ? _a : null;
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
const seenIn = (playerWorlds, x, y) => playerWorlds.some((playerWorld) => {
    const world = worldOf(playerWorld);
    return (world !== null &&
        // Inside the world first: one that wraps gives a tile for any place at all.
        x >= 0 &&
        y >= 0 &&
        x < world.width() &&
        y < world.height() &&
        playerWorld.includes(world.get(x, y)));
});
// Notes that the landmark `id` has come to `tiles`, in `game`: every player who has already seen one of them has
//  found it, there and then, and is told nothing. So a landmark is only ever a discovery for a player who sees it
//  after it is there, whichever of this package's rule and the one that put it there runs first for a tile.
//  Returns those it was news to: who hadn't found it already, by the tiles it had before (`had`).
const arrivedAt = (game, book, id, tiles, had = []) => {
    const seen = (playerWorlds) => ({ x, y }) => seenIn(playerWorlds, x, y);
    return game.players.entries().filter((player) => {
        const known = book.found.get(player);
        if (known === null || known === void 0 ? void 0 : known.ids.has(id)) {
            return false;
        }
        const playerWorlds = game.playerWorlds.getBy('player', player);
        if (!tiles.some(seen(playerWorlds))) {
            return false;
        }
        const found = known !== null && known !== void 0 ? known : { ids: new Set(), seeded: false };
        book.found.set(player, found);
        found.ids.add(id);
        // Where what they have found has yet to be worked out, they may have found it by a tile it already had.
        return found.seeded || !had.some(seen(playerWorlds));
    });
};
// Brings what `game` has of the landmark `savedLandmark` records up to date with it: as it is taken, from a save or
//  from `nameLandmarks`, and as it grows or is renamed. `added` are the tiles it has just come to: all of them,
//  without.
const followed = (game, savedLandmark, added) => {
    var _a, _b;
    const book = bookOf(game), id = savedLandmark.landmark(), before = book.named.get(id);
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
    const landmark = new Landmark_1.Landmark(savedLandmark.definition(), true);
    // In the place it had, where it had one.
    book.named.set(id, landmark);
    index(book, landmark);
    const players = arrivedAt(game, book, id, added !== null && added !== void 0 ? added : landmark.tiles, added === null ? [] : (_a = before === null || before === void 0 ? void 0 : before.tiles) !== null && _a !== void 0 ? _a : []);
    (_b = book.finders) === null || _b === void 0 ? void 0 : _b.set(id, players);
};
/**
 * The landmarks named in play in a game, which are saved with it: `game.extension(savedLandmarks)`, the extension
 *  `core-landmark:saved-landmarks`. Each record is all of a landmark, so it is the engine's and never a client's.
 *  Change it through `nameLandmarks`, `extendLandmark` and `renameLandmark`.
 */
exports.savedLandmarks = (0, Extension_1.defineExtension)('core-landmark:saved-landmarks', {
    // It holds its game weakly, and is the game's own: neither keeps the other.
    create: (game) => {
        const held = new WeakRef(game);
        return new SavedLandmark_1.SavedLandmarkRegistry({
            // As a save is loaded, and as one is named: a record is a landmark, or the load that brought it fails.
            admit: (savedLandmark, registry) => {
                const definition = savedLandmark.definition(), problems = (0, checks_1.checkDefinitions)([definition], { named: true });
                if (problems.length > 0) {
                    throw new checks_1.LandmarkError(problems);
                }
                const existing = registry.getByLandmark(definition.id), mine = held.deref();
                if (existing === null) {
                    return true;
                }
                // The save loaded again, or what a plugin named as it loaded: the one that is there stays.
                if (mine !== undefined &&
                    !new Landmark_1.Landmark(existing.definition(), true).is(definition)) {
                    warnOnce(bookOf(mine), `twice:${definition.id}`, `the landmark '${definition.id}' is named in play already, differently, so another record of it is left out: the one the game has stays as it is.`);
                }
                return false;
            },
            changed: (savedLandmark, added) => {
                const mine = held.deref();
                if (mine !== undefined) {
                    followed(mine, savedLandmark, added);
                }
            },
            removed: (savedLandmark) => {
                const mine = held.deref(), book = mine === undefined ? undefined : bookOf(mine), landmark = book === null || book === void 0 ? void 0 : book.named.get(savedLandmark.landmark());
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
const checked = (game, definitions, size, named) => {
    const book = bookOf(game), copies = copied(definitions), fresh = copies === null
        ? null
        : copies.filter((definition) => !held(book, definition, named)), problems = (0, checks_1.checkDefinitions)(fresh, {
        // One defined by code is held only to the others defined by code: one named in play under its id stands
        //  down for it.
        known: named ? all(book) : book.defined.values(),
        named,
        ...sizeFor(game, size),
    }), ids = new Set();
    if (problems.length > 0) {
        throw new checks_1.LandmarkError(problems);
    }
    return fresh.filter(({ id }) => !ids.has(id) && ids.add(id) !== null);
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
const defineLandmarks = (game, definitions, size) => {
    const fresh = checked(game, definitions, size, false), book = bookOf(game);
    // A game that has defined none is left as it was: no key, and no rule.
    if (fresh.length === 0 && book.defined.size === 0 && book.named.size === 0) {
        return;
    }
    register(game);
    fresh.forEach((definition) => {
        const landmark = new Landmark_1.Landmark(definition), standsDown = book.named.get(landmark.id);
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
exports.defineLandmarks = defineLandmarks;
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
const nameLandmarks = (game, definitions, size) => {
    const fresh = checked(game, definitions, size, true);
    if (fresh.length === 0) {
        return [];
    }
    (0, exports.registerLandmarks)(game);
    const book = bookOf(game), finders = new Map(), outer = book.finders;
    book.finders = finders;
    try {
        game
            .extension(exports.savedLandmarks)
            .register(...fresh.map((definition) => new SavedLandmark_1.SavedLandmark(definition)));
    }
    finally {
        book.finders = outer;
    }
    return fresh.map(({ id }) => {
        var _a;
        return ({
            id,
            players: (_a = finders.get(id)) !== null && _a !== void 0 ? _a : [],
        });
    });
};
exports.nameLandmarks = nameLandmarks;
// The record of the landmark `id` named in play in `game`, to change it: throws for any other.
const savedLandmarkOf = (game, id) => {
    const book = bookOf(game), savedLandmark = book.named.has(id)
        ? game.extension(exports.savedLandmarks).getByLandmark(id)
        : null;
    if (savedLandmark === null) {
        throw new checks_1.LandmarkError([
            book.defined.has(id)
                ? `the landmark '${id}' is defined by its owner's code, and only a landmark named in play can be changed: its owner changes it by defining it differently`
                : `no landmark of this game is known as ${typeof id === 'string' ? `'${id}'` : 'that'}`,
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
const extendLandmark = (game, id, tiles, size) => {
    var _a;
    const savedLandmark = savedLandmarkOf(game, id), [copy] = copied([{ id, kind: savedLandmark.kind(), tiles }]), problems = (0, checks_1.checkDefinitions)([copy], {
        named: true,
        ...sizeFor(game, size),
    });
    if (problems.length > 0) {
        throw new checks_1.LandmarkError(problems);
    }
    const added = (0, SavedLandmark_1.growSavedLandmark)(savedLandmark, copy.tiles);
    if (added.length === 0) {
        return [];
    }
    const book = bookOf(game), finders = new Map(), outer = book.finders;
    book.finders = finders;
    try {
        game.extension(exports.savedLandmarks).touch(savedLandmark, added);
    }
    finally {
        book.finders = outer;
    }
    return (_a = finders.get(id)) !== null && _a !== void 0 ? _a : [];
};
exports.extendLandmark = extendLandmark;
/**
 * Gives a landmark named in play another name, or with `null` none: a translation key, or the text itself. Throws a
 *  `LandmarkError`, with nothing changed, for a name that isn't text of at least one character with no space before
 *  or after it, or if `id` is not a landmark named in play.
 */
const renameLandmark = (game, id, name) => {
    const savedLandmark = savedLandmarkOf(game, id), problems = name === null
        ? []
        : typeof name !== 'string'
            ? [
                `the landmark '${id}' can't be given a \`name\` that is not text of at least one character with no space before or after it, or \`null\` for none`,
            ]
            : (0, checks_1.checkDefinitions)([{ id, kind: savedLandmark.kind(), tiles: [{ x: 0, y: 0 }], name }], { named: true });
    if (problems.length > 0) {
        throw new checks_1.LandmarkError(problems);
    }
    (0, SavedLandmark_1.nameSavedLandmark)(savedLandmark, name);
    // No tiles gained, so nobody finds it by this.
    game.extension(exports.savedLandmarks).touch(savedLandmark, []);
};
exports.renameLandmark = renameLandmark;
exports.default = exports.defineLandmarks;
//# sourceMappingURL=landmarks.js.map