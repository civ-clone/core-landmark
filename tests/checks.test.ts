import { LandmarkError, assertDefinitions, checkDefinitions } from '../checks';
import { MAP, QINLING, YELLOW_RIVER } from './lib/setUp';
import Landmark from '../Landmark';
import { expect } from 'chai';

const one = (definition: unknown, options = {}): string[] =>
  checkDefinitions([definition], options);

describe('checkDefinitions', (): void => {
  it('should find nothing wrong with landmarks that can be used, with no game', (): void => {
    expect(checkDefinitions(MAP)).eql([]);
    expect(checkDefinitions([])).eql([]);
    expect(checkDefinitions(MAP, { width: 8, height: 6 })).eql([]);
    expect((): void => assertDefinitions(MAP)).not.throw();
    expect(checkDefinitions(MAP, null)).eql([]);
  });

  it('should want a list', (): void => {
    expect(checkDefinitions(YELLOW_RIVER)).eql([
      'the landmarks are not a list',
    ]);
    expect(checkDefinitions(undefined)).eql(['the landmarks are not a list']);
    expect(checkDefinitions(['river', null])).eql([
      'landmark 1 is not an object',
      'landmark 2 is not an object',
    ]);
  });

  it('should want an id of lower-case words, with no `.` in it', (): void => {
    [
      undefined,
      '',
      7,
      'Yellow River',
      'yellow_river',
      'yellow.river',
      'yellow--river',
      ':yellow-river',
      'yellow-river/',
      'yellow-river-',
      // Neither an owner's `:` nor a `/`: both mean something in a translation key.
      'three-kingdoms:yellow-river',
      'rivers/yellow-river',
    ].forEach((id): void => {
      expect(one({ ...YELLOW_RIVER, id }), String(id)).length(1);
      expect(one({ ...YELLOW_RIVER, id })[0]).contain('needs an `id`');
    });

    ['yellow-river', 'three-kingdoms-yellow-river', 'a-b-c', '4'].forEach(
      (id): void => {
        expect(one({ ...YELLOW_RIVER, id }), id).eql([]);
      }
    );
  });

  it('should want a kind that is a word, and take any', (): void => {
    [
      undefined,
      '',
      7,
      'River',
      'mountain range',
      'my-plugin:wall',
      'rivers/big',
      'mountain.range',
    ].forEach((kind): void => {
      expect(one({ ...YELLOW_RIVER, kind }), String(kind)).length(1);
      expect(one({ ...YELLOW_RIVER, kind })[0]).contain('needs a `kind`');
    });

    ['river', 'mountain-range', 'my-plugin-wall', 'anything-at-all'].forEach(
      (kind): void => {
        expect(one({ ...YELLOW_RIVER, kind }), kind).eql([]);
      }
    );
  });

  it('should want at least one tile, each a place in the world', (): void => {
    [undefined, [], 'all', { x: 1, y: 2 }].forEach((tiles): void => {
      expect(one({ ...YELLOW_RIVER, tiles })).eql([
        "the landmark 'three-kingdoms-yellow-river' needs `tiles`, a list of at least one `{ x, y }`",
      ]);
    });

    [
      null,
      [1, 2],
      { x: 1 },
      { x: -1, y: 2 },
      { x: 1.5, y: 2 },
      { x: '1', y: 2 },
      { x: 1, y: NaN },
      { x: Infinity, y: 2 },
    ].forEach((tile): void => {
      expect(one({ ...YELLOW_RIVER, tiles: [{ x: 0, y: 0 }, tile] })).eql([
        "the landmark 'three-kingdoms-yellow-river' has a tile (number 2) that is not an `{ x, y }` of whole numbers, nought or above",
      ]);
    });
  });

  it('should want every tile inside the world, when told its size', (): void => {
    const far = {
      ...QINLING,
      tiles: [
        { x: 8, y: 5 },
        { x: 7, y: 6 },
        { x: 7, y: 5 },
      ],
    };

    expect(one(far)).eql([]);
    // Half a size is no size, and says so.
    [
      { width: 8 },
      { height: 6 },
      { width: 8, height: 0 },
      { width: 1.5, height: 6 },
      { width: '8', height: 6 },
    ].forEach((size): void => {
      expect(one(far, size)).length(1);
      expect(one(far, size)[0]).contain(
        "the world's size needs both `width` and `height`"
      );
    });
    expect(one(far, { width: 8, height: 6 })).eql([
      "the landmark 'three-kingdoms-qinling' has a tile at 8,5, which is outside the world (8 by 6)",
      "the landmark 'three-kingdoms-qinling' has a tile at 7,6, which is outside the world (8 by 6)",
    ]);
  });

  it('should refuse anything else a landmark is given, a name above all', (): void => {
    expect(one({ ...YELLOW_RIVER, name: 'The Yellow River' })).eql([
      "the landmark 'three-kingdoms-yellow-river' has `name`, which only a landmark named in play has (`nameLandmarks`): one defined by its owner's code has `id`, `kind` and `tiles`, and is named in translations, by its id",
    ]);
  });

  it('should take a name for a landmark named in play, and still nothing else', (): void => {
    const named = { ...YELLOW_RIVER, name: 'Yellow River' };

    expect(one(named, { named: true })).eql([]);
    expect(one(YELLOW_RIVER, { named: true })).eql([]);
    expect(one({ ...named, name: ' ' }, { named: true })).length(1);
    expect(one({ ...named, colour: 'yellow' }, { named: true })).eql([
      "the landmark 'three-kingdoms-yellow-river' has `colour`, which no landmark has: a landmark has `id`, `kind` and `tiles`, and may have `name`",
    ]);

    // One kind or the other: what is known as one can't be given as the other, even as it is.
    expect(
      one(YELLOW_RIVER, { named: true, known: [new Landmark(YELLOW_RIVER)] })
    ).length(1);
    expect(
      one(YELLOW_RIVER, { known: [new Landmark(YELLOW_RIVER, true)] })
    ).length(1);
    expect(one(named, { named: true, known: [new Landmark(named, true)] })).eql(
      []
    );
    expect(
      one(
        { ...named, name: 'Huang He' },
        {
          named: true,
          known: [new Landmark(named, true)],
        }
      )
    ).length(1);
  });

  it('should take one given twice the same, and refuse one given twice differently', (): void => {
    expect(checkDefinitions([YELLOW_RIVER, { ...YELLOW_RIVER }])).eql([]);
    expect(
      checkDefinitions([YELLOW_RIVER, { ...YELLOW_RIVER, kind: 'canal' }])
    ).eql([
      "the landmark 'three-kingdoms-yellow-river' is in the list more than once, and not the same each time",
    ]);
  });

  it('should take one already known as it is, and refuse it as anything else', (): void => {
    const known = [new Landmark(YELLOW_RIVER)];

    expect(checkDefinitions(MAP, { known })).eql([]);
    expect(
      checkDefinitions([{ ...YELLOW_RIVER, tiles: [{ x: 0, y: 0 }] }], {
        known,
      })
    ).eql([
      "the landmark 'three-kingdoms-yellow-river' is already defined, as something else (a river of 5 tiles): two landmarks can't share an id, so put your own name first (`my-plugin-three-kingdoms-yellow-river`)",
    ]);
  });

  it('should say everything that is wrong at once', (): void => {
    const problems = checkDefinitions([
      { id: 'Yellow River', kind: 7, tiles: [{ x: 1 }] },
      { id: 'qinling', kind: 'mountain-range' },
    ]);

    expect(problems).length(4);
    expect((): void =>
      assertDefinitions([{ id: 'Yellow River', kind: 7, tiles: [{ x: 1 }] }])
    )
      .throw(LandmarkError, "The landmarks can't be used:\n- ")
      .with.property('problems')
      .length(3);
  });

  it('should refuse an id or a kind that every object has something under', (): void => {
    expect(one({ ...YELLOW_RIVER, id: 'constructor' })).eql([
      "the landmark 'constructor' has an `id` that every object has something under (`constructor`), so its name could not be looked up by it: put your own name first (`my-plugin-constructor`)",
    ]);
    expect(one({ ...YELLOW_RIVER, kind: 'constructor' })).eql([
      "the landmark 'three-kingdoms-yellow-river' has a `kind` that every object has something under (`constructor`), so nothing could be looked up by it",
    ]);

    Object.getOwnPropertyNames(Object.prototype).forEach((name): void => {
      expect(one({ ...YELLOW_RIVER, id: name }), name).length(1);
      expect(one({ ...YELLOW_RIVER, kind: name }), name).length(1);
    });

    expect(one({ ...YELLOW_RIVER, id: 'my-plugin-constructor' })).eql([]);
    expect(one({ ...YELLOW_RIVER, kind: 'my-plugin-constructor' })).eql([]);
  });

  it('should never throw, whatever it is given', (): void => {
    const odd = Object.create(null);

    odd.id = Object.create(null);

    expect((): string[] =>
      checkDefinitions([odd, { id: Symbol('river'), kind: odd, tiles: [odd] }])
    ).not.throw();

    // Something that throws as it is read is a problem, and the rest are still looked at.
    const hostile = {
        get id(): string {
          throw new Error('no');
        },
        kind: 'river',
        tiles: [{ x: 0, y: 0 }],
      },
      trapped = {
        ...YELLOW_RIVER,
        tiles: [
          {
            x: 0,
            get y(): number {
              throw new Error('no');
            },
          },
        ],
      };

    expect(
      checkDefinitions([hostile, { ...QINLING, kind: 'Range' }, trapped])
    ).eql([
      "landmark 1 can't be read (Error: no)",
      "the landmark 'three-kingdoms-qinling' needs a `kind` of lower-case words and digits joined by single hyphens, and has 'Range'",
      "landmark 3 can't be read (Error: no)",
    ]);
    expect(
      checkDefinitions(
        new Proxy([], {
          get: () => {
            throw new Error('no');
          },
        })
      )
    ).length(1);
    expect((): void => assertDefinitions([hostile])).throw(LandmarkError);
  });
});
