"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defineLandmarks = exports.getAdditionalData = exports.playerLandmarksOf = exports.landmarksAt = exports.landmarkById = exports.landmarks = exports.LANDMARK_RULE_IDS = void 0;
const Landmark_1 = require("./Landmark");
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
// By game, and never shared: a second game in the same process starts with none.
const bookOf = (game) => {
    let book = books.get(game);
    if (book === undefined) {
        book = { landmarks: new Map(), at: new Map(), found: new WeakMap() };
        books.set(game, book);
    }
    return book;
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
/** The landmarks defined in `game`, in the order they were defined: all of each, whoever has seen it. */
const landmarks = (game) => [
    ...bookOf(game).landmarks.values(),
];
exports.landmarks = landmarks;
/** The landmark defined in `game` as `id`, or `null`. */
const landmarkById = (game, id) => { var _a; return (_a = bookOf(game).landmarks.get(id)) !== null && _a !== void 0 ? _a : null; };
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
    if (book.landmarks.size === 0) {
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
    return [...book.landmarks.values()].flatMap((landmark) => {
        const tiles = landmark.tiles
            .filter(({ x, y }) => seen.has((0, Landmark_1.tileKey)(x, y)))
            .map(({ x, y }) => ({ x, y }));
        return tiles.length === 0
            ? []
            : [{ id: landmark.id, kind: landmark.kind, tiles }];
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
//  has just been put into). Worked out once and then kept up by the rule, until more landmarks are defined.
const foundBy = (book, playerWorlds, player, added) => {
    const known = book.found.get(player);
    if (known !== undefined) {
        return known;
    }
    const found = new Set(), addedKey = (0, Landmark_1.tileKey)(added.x(), added.y());
    let holding = 0;
    playerWorlds.forEach((playerWorld) => playerWorld.forEach((tile) => {
        var _a;
        const key = (0, Landmark_1.tileKey)(tile.x(), tile.y());
        if (key === addedKey && ++holding < 2) {
            return;
        }
        ((_a = book.at.get(key)) !== null && _a !== void 0 ? _a : []).forEach((landmark) => {
            found.add(landmark.id);
        });
    }));
    book.found.set(player, found);
    return found;
};
// What a game with landmarks needs besides them, once: the players' `landmarks` data, and the rule that notices a
//  landmark being seen for the first time. Neither holds the game, as both registries are shared with any game made
//  to load into from this one: each finds the game a player is in as it is asked.
const register = (game) => {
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
// Whether `definition` is a landmark `book` already has, exactly: never throws, whatever it is.
const held = (book, definition) => {
    try {
        const { id, kind, tiles } = definition, existing = typeof id === 'string' ? book.landmarks.get(id) : undefined;
        return (existing !== undefined &&
            typeof kind === 'string' &&
            Array.isArray(tiles) &&
            tiles.length > 0 &&
            tiles.every((tile) => typeof tile === 'object' &&
                tile !== null &&
                Number.isInteger(tile.x) &&
                Number.isInteger(tile.y)) &&
            Object.keys(definition).every((key) => ['id', 'kind', 'tiles'].includes(key)) &&
            existing.is({ id, kind, tiles }));
    }
    catch (_a) {
        return false;
    }
};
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
const defineLandmarks = (game, definitions, size) => {
    var _a, _b, _c;
    const book = bookOf(game), copies = copied(definitions), 
    // Those the game has as they are are passed over.
    fresh = copies === null
        ? null
        : copies.filter((definition) => !held(book, definition)), 
    // Only its width and height are taken from a size, and one that was given has to have both: a missing one is
    //  passed on as `null`, which is refused, where `undefined` would be taken for no size at all.
    given = size === undefined || size === null
        ? null
        : {
            width: (_a = size.width) !== null && _a !== void 0 ? _a : null,
            height: (_b = size.height) !== null && _b !== void 0 ? _b : null,
        }, problems = (0, checks_1.checkDefinitions)(fresh, {
        known: book.landmarks.values(),
        ...((_c = given !== null && given !== void 0 ? given : sizeOf(game)) !== null && _c !== void 0 ? _c : {}),
    });
    if (problems.length > 0) {
        throw new checks_1.LandmarkError(problems);
    }
    const made = new Map();
    fresh.forEach((definition) => {
        if (!made.has(definition.id)) {
            made.set(definition.id, new Landmark_1.Landmark(definition));
        }
    });
    // A game that has defined none is left as it was: no key, and no rule.
    if (made.size === 0 && book.landmarks.size === 0) {
        return;
    }
    register(game);
    made.forEach((landmark, id) => {
        book.landmarks.set(id, landmark);
        landmark.tiles.forEach(({ x, y }) => {
            var _a;
            const key = (0, Landmark_1.tileKey)(x, y);
            book.at.set(key, [...((_a = book.at.get(key)) !== null && _a !== void 0 ? _a : []), landmark]);
        });
    });
    // What each player has found is worked out again, with these: one of them that a player has already seen part of
    //  is found already, and is not announced.
    if (made.size > 0) {
        book.found = new WeakMap();
    }
};
exports.defineLandmarks = defineLandmarks;
exports.default = exports.defineLandmarks;
//# sourceMappingURL=landmarks.js.map