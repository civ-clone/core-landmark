"use strict";
var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _Landmark_keys;
Object.defineProperty(exports, "__esModule", { value: true });
exports.Landmark = exports.tileKey = void 0;
/** @internal What a tile is known by in this package's own lookups. */
const tileKey = (x, y) => `${x},${y}`;
exports.tileKey = tileKey;
/**
 * A named part of the map, as a game holds it: what a `LandmarkDefinition` says, which can't be changed. It has all
 *  of its tiles, whoever has seen them, so it is for the engine and never for a player's client: see
 *  `playerLandmarksOf`.
 */
class Landmark {
    /**
     * @internal For `defineLandmarks`, which checks what it is given first: nothing is checked here. A game's landmarks
     *  are those it hands out (`landmarks`, `landmarkById`, `landmarksAt`), and one made any other way is in no game.
     */
    constructor({ id, kind, tiles, name }, saved = false) {
        _Landmark_keys.set(this, void 0);
        __classPrivateFieldSet(this, _Landmark_keys, new Set(), "f");
        this.id = id;
        this.kind = kind;
        // Not listed among its own, so that a landmark still compares, key for key, with its `{ id, kind, tiles }`.
        Object.defineProperty(this, 'name', { value: name !== null && name !== void 0 ? name : null });
        Object.defineProperty(this, 'saved', { value: saved });
        this.tiles = Object.freeze(tiles.reduce((kept, { x, y }) => {
            const key = (0, exports.tileKey)(x, y);
            if (!__classPrivateFieldGet(this, _Landmark_keys, "f").has(key)) {
                __classPrivateFieldGet(this, _Landmark_keys, "f").add(key);
                kept.push(Object.freeze({ x, y }));
            }
            return kept;
        }, []));
        Object.freeze(this);
    }
    /** Whether the tile at (`x`, `y`) is one of its tiles. */
    has(x, y) {
        return __classPrivateFieldGet(this, _Landmark_keys, "f").has((0, exports.tileKey)(x, y));
    }
    /**
     * Whether `definition` describes this very landmark: the same id, kind and name, and the same tiles in any order.
     */
    is(definition) {
        var _a;
        return (definition.id === this.id &&
            definition.kind === this.kind &&
            ((_a = definition.name) !== null && _a !== void 0 ? _a : null) === this.name &&
            definition.tiles.every(({ x, y }) => this.has(x, y)) &&
            new Set(definition.tiles.map(({ x, y }) => (0, exports.tileKey)(x, y))).size === this.tiles.length);
    }
    /** As plain data, with tiles of its own. */
    definition() {
        return {
            id: this.id,
            kind: this.kind,
            tiles: this.tiles.map(({ x, y }) => ({ x, y })),
            ...(this.name === null ? {} : { name: this.name }),
        };
    }
}
exports.Landmark = Landmark;
_Landmark_keys = new WeakMap();
exports.default = Landmark;
//# sourceMappingURL=Landmark.js.map