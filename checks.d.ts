import { Landmark } from './Landmark';
/** What is wrong with some landmarks, every problem found and not only the first: `problems` has one line for each. */
export declare class LandmarkError extends Error {
  readonly problems: string[];
  constructor(problems: string[]);
}
/**
 * What a landmark's id must be: lower-case words and digits, joined by single hyphens. Nothing else, as its name is
 *  worded from a key the id is one part of (`Landmarks.<id>.name`), and `.` and `:` both mean something in one.
 */
export declare const LANDMARK_ID: RegExp;
/** What a landmark's kind must be: as its id, lower-case words and digits joined by single hyphens. */
export declare const LANDMARK_KIND: RegExp;
/** The size of a world, in tiles. */
export type LandmarkSize = {
  width: number;
  height: number;
};
/** What `checkDefinitions` goes by besides the definitions themselves. */
export type LandmarkCheckOptions = {
  /** The landmarks already defined: one of these may be given again exactly as it is, and not differently. */
  known?: Iterable<Landmark>;
  /**
   * The size of the world, in tiles: with both, every tile must be inside it, and with neither, none is asked. One
   *  without the other is a problem itself.
   */
  width?: number;
  height?: number;
  /**
   * Whether these are landmarks named in play (`nameLandmarks`), which may each have a `name`, and not ones defined
   *  by their owner's code (`defineLandmarks`), which may not. A landmark is one or the other: an id that `known`
   *  has as the other kind is taken.
   */
  named?: boolean;
};
/**
 * What is wrong with `definitions`, in plain language, with no game needed: none for landmarks that can be used.
 *  For a plugin's own tests, and what `defineLandmarks` refuses them for.
 *
 * It doesn't ask what is on a tile: a river's tiles need have no river on them. It never throws, whatever it is
 *  given: what can't be read is a problem like any other.
 */
export declare const checkDefinitions: (
  definitions: unknown,
  options?: LandmarkCheckOptions | null
) => string[];
/** Throws a `LandmarkError` with everything `checkDefinitions` finds wrong, if anything is. */
export declare const assertDefinitions: (
  definitions: unknown,
  options?: LandmarkCheckOptions | null
) => void;
export default checkDefinitions;
