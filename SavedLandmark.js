"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SavedLandmarkRegistry = exports.nameSavedLandmark = exports.growSavedLandmark = exports.SavedLandmark = void 0;
const DataObject_1 = require("@civ-clone/core-data-object/DataObject");
const EntityRegistry_1 = require("@civ-clone/core-registry/EntityRegistry");
/**
 * A landmark named in play, as a save holds it: all of one, where a landmark defined by its owner's code is no part
 *  of a save. It only records, and can only be read: `nameLandmarks` makes one, and `extendLandmark` and
 *  `renameLandmark` change it.
 *
 * It has no keys but its own id, so nothing of it is in anything sent to a client: it holds all of its tiles,
 *  whoever has seen them. A player's client is sent what `playerLandmarksOf` gives.
 */
class SavedLandmark extends DataObject_1.DataObject {
    /** @internal For `nameLandmarks`, which checks what it is given first: nothing is checked here. */
    constructor({ id, kind, tiles, name }) {
        super();
        this._landmark = id;
        this._kind = kind;
        this._name = name !== null && name !== void 0 ? name : null;
        this._tiles = [];
        (0, exports.growSavedLandmark)(this, tiles);
    }
    /** As plain data, with tiles of its own. */
    definition() {
        return {
            id: this.landmark(),
            kind: this.kind(),
            tiles: this.tiles(),
            ...(this.name() === null ? {} : { name: this.name() }),
        };
    }
    kind() {
        return this._kind;
    }
    /** The landmark's id. */
    landmark() {
        return this._landmark;
    }
    /** What it was named, or `null`: a translation key, or the text itself. */
    name() {
        var _a;
        return (_a = this._name) !== null && _a !== void 0 ? _a : null;
    }
    /** Its tiles, as a list of the caller's own. */
    tiles() {
        const tiles = [], flat = Array.isArray(this._tiles) ? this._tiles : [];
        for (let index = 0; index < flat.length; index += 2) {
            tiles.push({ x: flat[index], y: flat[index + 1] });
        }
        return tiles;
    }
}
exports.SavedLandmark = SavedLandmark;
/**
 * @internal For `extendLandmark`, which checks the tiles first and tells the game: adds those of `tiles` the record
 *  doesn't have, and returns them.
 */
const growSavedLandmark = (savedLandmark, tiles) => {
    const has = new Set(savedLandmark.tiles().map(({ x, y }) => `${x},${y}`)), added = [];
    tiles.forEach(({ x, y }) => {
        if (!has.has(`${x},${y}`)) {
            has.add(`${x},${y}`);
            savedLandmark._tiles.push(x, y);
            added.push({ x, y });
        }
    });
    return added;
};
exports.growSavedLandmark = growSavedLandmark;
/** @internal For `renameLandmark`, which checks the name first and tells the game. */
const nameSavedLandmark = (savedLandmark, name) => {
    savedLandmark._name = name;
};
exports.nameSavedLandmark = nameSavedLandmark;
/** The landmarks named in play in one game, saved with it. */
class SavedLandmarkRegistry extends EntityRegistry_1.EntityRegistry {
    constructor(watch = null) {
        super(SavedLandmark);
        this._byLandmark = new Map();
        this._watch = watch;
    }
    /** The record of the landmark `id`, or `null`. */
    getByLandmark(id) {
        var _a;
        return (_a = this._byLandmark.get(id)) !== null && _a !== void 0 ? _a : null;
    }
    /**
     * As any registry's, and how a loaded save's landmarks come back. Each is looked at first. One that is no
     *  landmark at all throws a `LandmarkError`, which fails the load that brought it. One whose id the registry
     *  already has a record of is passed over: without a word if the two are the same, and with a warning if not.
     */
    register(...savedLandmarks) {
        savedLandmarks.forEach((savedLandmark) => {
            var _a;
            if (this.includes(savedLandmark)) {
                return;
            }
            if (this.accepts(savedLandmark) &&
                this._watch !== null &&
                !this._watch.admit(savedLandmark, this)) {
                return;
            }
            super.register(savedLandmark);
            this._byLandmark.set(savedLandmark.landmark(), savedLandmark);
            (_a = this._watch) === null || _a === void 0 ? void 0 : _a.changed(savedLandmark, null);
        });
    }
    /**
     * @internal For `extendLandmark` and `renameLandmark`: tells the game that a record it holds has changed, with the
     *  tiles it gained if it gained any.
     */
    touch(savedLandmark, added = null) {
        var _a;
        if (this.includes(savedLandmark)) {
            (_a = this._watch) === null || _a === void 0 ? void 0 : _a.changed(savedLandmark, added);
        }
    }
    unregister(...savedLandmarks) {
        savedLandmarks.forEach((savedLandmark) => {
            var _a;
            if (!this.includes(savedLandmark)) {
                return;
            }
            super.unregister(savedLandmark);
            this._byLandmark.delete(savedLandmark.landmark());
            (_a = this._watch) === null || _a === void 0 ? void 0 : _a.removed(savedLandmark);
        });
    }
}
exports.SavedLandmarkRegistry = SavedLandmarkRegistry;
exports.default = SavedLandmark;
//# sourceMappingURL=SavedLandmark.js.map