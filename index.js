"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.playerLandmarksOf = exports.landmarksAt = exports.landmarks = exports.landmarkById = exports.getAdditionalData = exports.defineLandmarks = exports.LANDMARK_RULE_IDS = exports.checkDefinitions = exports.assertDefinitions = exports.LandmarkError = exports.LANDMARK_KIND = exports.LANDMARK_ID = exports.Landmark = void 0;
var Landmark_1 = require("./Landmark");
Object.defineProperty(exports, "Landmark", { enumerable: true, get: function () { return Landmark_1.Landmark; } });
__exportStar(require("./Rules"), exports);
var checks_1 = require("./checks");
Object.defineProperty(exports, "LANDMARK_ID", { enumerable: true, get: function () { return checks_1.LANDMARK_ID; } });
Object.defineProperty(exports, "LANDMARK_KIND", { enumerable: true, get: function () { return checks_1.LANDMARK_KIND; } });
Object.defineProperty(exports, "LandmarkError", { enumerable: true, get: function () { return checks_1.LandmarkError; } });
Object.defineProperty(exports, "assertDefinitions", { enumerable: true, get: function () { return checks_1.assertDefinitions; } });
Object.defineProperty(exports, "checkDefinitions", { enumerable: true, get: function () { return checks_1.checkDefinitions; } });
var landmarks_1 = require("./landmarks");
Object.defineProperty(exports, "LANDMARK_RULE_IDS", { enumerable: true, get: function () { return landmarks_1.LANDMARK_RULE_IDS; } });
Object.defineProperty(exports, "defineLandmarks", { enumerable: true, get: function () { return landmarks_1.defineLandmarks; } });
Object.defineProperty(exports, "getAdditionalData", { enumerable: true, get: function () { return landmarks_1.getAdditionalData; } });
Object.defineProperty(exports, "landmarkById", { enumerable: true, get: function () { return landmarks_1.landmarkById; } });
Object.defineProperty(exports, "landmarks", { enumerable: true, get: function () { return landmarks_1.landmarks; } });
Object.defineProperty(exports, "landmarksAt", { enumerable: true, get: function () { return landmarks_1.landmarksAt; } });
Object.defineProperty(exports, "playerLandmarksOf", { enumerable: true, get: function () { return landmarks_1.playerLandmarksOf; } });
//# sourceMappingURL=index.js.map