import {
  Landmark,
  LandmarkDefinition,
  NamedLandmarkDefinition,
  tileKey,
} from './Landmark';

/** What is wrong with some landmarks, every problem found and not only the first: `problems` has one line for each. */
export class LandmarkError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(
      `The landmarks can't be used:\n${problems
        .map((problem: string): string => `- ${problem}`)
        .join('\n')}`
    );

    this.name = 'LandmarkError';
    this.problems = problems;
  }
}

/**
 * What a landmark's id must be: lower-case words and digits, joined by single hyphens. Nothing else, as its name is
 *  worded from a key the id is one part of (`Landmarks.<id>.name`), and `.` and `:` both mean something in one.
 */
export const LANDMARK_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** What a landmark's kind must be: as its id, lower-case words and digits joined by single hyphens. */
export const LANDMARK_KIND = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const KEYS = ['id', 'kind', 'tiles'];

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value !== '' && value.trim() === value;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `value` as words for a problem: never throws, as `String` does for an object with no way to be a string. */
const said = (value: unknown): string => {
  try {
    return typeof value === 'string'
      ? `'${value}'`
      : typeof value === 'function'
      ? 'a function'
      : String(value);
  } catch {
    return `a value that can't be read (${typeof value})`;
  }
};

const isSize = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

const isPlace = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** The size of a world, in tiles. */
export type LandmarkSize = { width: number; height: number };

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

// A name every object answers to (`constructor`, `toString`), which a lookup by id or kind would find something for.
const isInherited = (name: string): boolean => name in Object.prototype;

/**
 * What is wrong with `definitions`, in plain language, with no game needed: none for landmarks that can be used.
 *  For a plugin's own tests, and what `defineLandmarks` refuses them for.
 *
 * It doesn't ask what is on a tile: a river's tiles need have no river on them. It never throws, whatever it is
 *  given: what can't be read is a problem like any other.
 */
export const checkDefinitions = (
  definitions: unknown,
  options?: LandmarkCheckOptions | null
): string[] => {
  try {
    return check(definitions, options ?? {});
  } catch (error) {
    return [`the landmarks can't be read (${said(error)})`];
  }
};

const check = (
  definitions: unknown,
  { known = [], width, height, named = false }: LandmarkCheckOptions
): string[] => {
  if (!Array.isArray(definitions)) {
    return ['the landmarks are not a list'];
  }

  const problems: string[] = [],
    knownById = new Map(
      Array.from(known).map((landmark: Landmark): [string, Landmark] => [
        landmark.id,
        landmark,
      ])
    ),
    sized = isSize(width) && isSize(height),
    // The first of each id in this list, when it could be read: one given twice in a list must be the same twice.
    firsts = new Map<string, Landmark | null>();

  if (!sized && (width !== undefined || height !== undefined)) {
    problems.push(
      `the world's size needs both \`width\` and \`height\`, whole numbers above nought, and has ${said(
        width
      )} and ${said(height)}`
    );
  }

  definitions.forEach((definition: unknown, index: number): void => {
    try {
      checkOne(definition, index);
    } catch (error) {
      problems.push(`landmark ${index + 1} can't be read (${said(error)})`);
    }
  });

  return problems;

  function checkOne(definition: unknown, index: number): void {
    if (!isObject(definition)) {
      problems.push(`landmark ${index + 1} is not an object`);

      return;
    }

    const { id, kind, tiles } = definition,
      what =
        typeof id === 'string' && id !== ''
          ? `the landmark '${id}'`
          : `landmark ${index + 1}`,
      before = problems.length;

    Object.keys(definition)
      .filter(
        (key: string): boolean =>
          !KEYS.includes(key) && !(named && key === 'name')
      )
      .forEach((key: string): void => {
        problems.push(
          key === 'name'
            ? `${what} has \`name\`, which only a landmark named in play has (\`nameLandmarks\`): one defined by its owner's code has \`id\`, \`kind\` and \`tiles\`, and is named in translations, by its id`
            : `${what} has \`${key}\`, which no landmark has: a landmark has \`id\`, \`kind\` and \`tiles\`${
                named ? ', and may have `name`' : ''
              }`
        );
      });

    if (named && definition.name !== undefined && !isName(definition.name)) {
      problems.push(
        `${what} has a \`name\` that is not text of at least one character with no space before or after it (${said(
          definition.name
        )})`
      );
    }

    if (typeof id !== 'string' || !LANDMARK_ID.test(id)) {
      problems.push(
        `${what} needs an \`id\` of lower-case words and digits joined by single hyphens, and has ${said(
          id
        )}`
      );
    }

    if (typeof id === 'string' && LANDMARK_ID.test(id) && isInherited(id)) {
      problems.push(
        `${what} has an \`id\` that every object has something under (\`${id}\`), so its name could not be looked up by it: put your own name first (\`my-plugin-${id}\`)`
      );
    }

    if (
      typeof kind === 'string' &&
      LANDMARK_KIND.test(kind) &&
      isInherited(kind)
    ) {
      problems.push(
        `${what} has a \`kind\` that every object has something under (\`${kind}\`), so nothing could be looked up by it`
      );
    }

    if (typeof kind !== 'string' || !LANDMARK_KIND.test(kind)) {
      problems.push(
        `${what} needs a \`kind\` of lower-case words and digits joined by single hyphens, and has ${said(
          kind
        )}`
      );
    }

    if (!Array.isArray(tiles) || tiles.length === 0) {
      problems.push(
        `${what} needs \`tiles\`, a list of at least one \`{ x, y }\``
      );
    } else {
      tiles.forEach((tile: unknown, at: number): void => {
        if (!isObject(tile) || !isPlace(tile.x) || !isPlace(tile.y)) {
          problems.push(
            `${what} has a tile (number ${
              at + 1
            }) that is not an \`{ x, y }\` of whole numbers, nought or above`
          );

          return;
        }

        if (
          sized &&
          (tile.x >= (width as number) || tile.y >= (height as number))
        ) {
          problems.push(
            `${what} has a tile at ${tileKey(
              tile.x,
              tile.y
            )}, which is outside the world (${width} by ${height})`
          );
        }
      });
    }

    if (typeof id !== 'string') {
      return;
    }

    const readable = problems.length === before,
      first = firsts.get(id),
      existing = knownById.get(id);

    if (first !== undefined) {
      if (
        !readable ||
        first === null ||
        !first.is(definition as NamedLandmarkDefinition)
      ) {
        problems.push(
          `${what} is in the list more than once, and not the same each time`
        );
      }

      return;
    }

    firsts.set(
      id,
      readable
        ? new Landmark(definition as NamedLandmarkDefinition, named)
        : null
    );

    if (existing !== undefined && existing.saved !== named) {
      problems.push(
        named
          ? `${what} is already defined by its owner's code, so it can't be named in play as well: a landmark is one or the other, and two can't share an id`
          : `${what} is already a landmark named in play, and is not one defined by code as well: a landmark is one or the other`
      );

      return;
    }

    if (
      existing !== undefined &&
      readable &&
      !existing.is(definition as NamedLandmarkDefinition)
    ) {
      problems.push(
        named
          ? `${what} is already named in play, as something else (a ${
              existing.kind
            } of ${existing.tiles.length} tile${
              existing.tiles.length === 1 ? '' : 's'
            }${
              existing.name === null ? '' : `, named '${existing.name}'`
            }): to add tiles to it use \`extendLandmark\`, and to change its name \`renameLandmark\`, and for another landmark choose another id`
          : `${what} is already defined, as something else (a ${
              existing.kind
            } of ${existing.tiles.length} tile${
              existing.tiles.length === 1 ? '' : 's'
            }): two landmarks can't share an id, so put your own name first (\`my-plugin-${id}\`)`
      );
    }
  }
};

/** Throws a `LandmarkError` with everything `checkDefinitions` finds wrong, if anything is. */
export const assertDefinitions = (
  definitions: unknown,
  options?: LandmarkCheckOptions | null
): void => {
  const problems = checkDefinitions(definitions, options);

  if (problems.length > 0) {
    throw new LandmarkError(problems);
  }
};

export default checkDefinitions;
