"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LandmarkDiscovered = void 0;
const Rule_1 = require("@civ-clone/core-rule/Rule");
/**
 * A player has seen a landmark for the first time: processed once for each player and landmark, as the first of its
 *  tiles that they see is added to their world. For a notice ("You have found the Yellow River"), or for a storyline
 *  to act on.
 *
 * `landmark` has all of its tiles, seen or not, so nothing here may be sent to the player as it is:
 *  `playerLandmarksOf` gives what they may know. `game` is the game it happened in: use it, and not a game the rule
 *  was made with, as a game made to load into shares its rules with the game it was made from.
 */
class LandmarkDiscovered extends Rule_1.default {
}
exports.LandmarkDiscovered = LandmarkDiscovered;
exports.default = LandmarkDiscovered;
//# sourceMappingURL=LandmarkDiscovered.js.map