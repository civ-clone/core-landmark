import {
  defineLandmarks,
  landmarkById,
  landmarks,
  landmarksAt,
} from '../landmarks';
import setUp, {
  MAP,
  NORTH_CHINA_PLAIN,
  QINLING,
  YELLOW_RIVER,
  newGame,
  newWorld,
  seat,
} from './lib/setUp';
import Game from '@civ-clone/core-game/Game';
import Landmark from '../Landmark';
import { LandmarkError } from '../checks';
import { expect } from 'chai';

const ids = (found: Landmark[]): string[] => found.map(({ id }) => id);

describe('landmarks', (): void => {
  it('should be none in a game that has defined none', async (): Promise<void> => {
    const { game } = await setUp();

    expect(landmarks(game)).eql([]);
    expect(landmarkById(game, YELLOW_RIVER.id)).null;
    expect(landmarksAt(game, { x: 3, y: 2 })).eql([]);
  });

  it('should be kept in the order they were defined, and found by id', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
      defineLandmarks(game, MAP)
    );

    expect(ids(landmarks(game))).eql(MAP.map(({ id }) => id));

    const river = landmarkById(game, YELLOW_RIVER.id)!;

    expect(river).instanceof(Landmark);
    expect(river.kind).equal('river');
    expect(river.tiles).eql(YELLOW_RIVER.tiles);
    expect(river.definition()).eql(YELLOW_RIVER);
    expect(river.has(1, 2)).true;
    expect(river.has(0, 2)).false;
    expect(landmarkById(game, 'three-kingdoms-yangtze')).null;
    // Nothing of it but what it says: the lookup it answers `has` from is out of reach.
    expect(Object.keys(river)).eql(['id', 'kind', 'tiles']);
    // So it still compares with what it was defined as, key for key.
    expect(river).eql(YELLOW_RIVER);
    expect(river.name).null;
    expect(river.saved).false;
  });

  it('should be found by a tile or by where it is, several to a tile where they overlap', async (): Promise<void> => {
    const { game, world } = await setUp((game: Game): void =>
      defineLandmarks(game, MAP)
    );

    expect(ids(landmarksAt(game, { x: 1, y: 2 }))).eql([YELLOW_RIVER.id]);
    expect(ids(landmarksAt(game, { x: 3, y: 2 }))).eql([
      YELLOW_RIVER.id,
      NORTH_CHINA_PLAIN.id,
    ]);
    expect(ids(landmarksAt(game, world.get(4, 2)))).eql([
      YELLOW_RIVER.id,
      NORTH_CHINA_PLAIN.id,
    ]);
    expect(ids(landmarksAt(game, world.get(3, 3)))).eql([NORTH_CHINA_PLAIN.id]);
    expect(ids(landmarksAt(game, world.get(0, 5)))).eql([QINLING.id]);
    expect(landmarksAt(game, world.get(7, 0))).eql([]);
  });

  it('should take any word for a kind, and an id with or without an owner’s name first', async (): Promise<void> => {
    const { game } = await setUp();

    defineLandmarks(game, [
      { id: 'bohai', kind: 'sea', tiles: [{ x: 7, y: 0 }] },
      {
        id: 'my-plugin-great-wall',
        kind: 'my-plugin-wall',
        tiles: [{ x: 6, y: 0 }],
      },
    ]);

    expect(landmarks(game).map(({ kind }) => kind)).eql([
      'sea',
      'my-plugin-wall',
    ]);
  });

  it('should keep its own copy of what it was given, which can’t be changed', async (): Promise<void> => {
    const { game } = await setUp(),
      mine = {
        id: 'bohai',
        kind: 'sea',
        tiles: [
          { x: 7, y: 0 },
          { x: 7, y: 0 },
          { x: 7, y: 1 },
        ],
      };

    defineLandmarks(game, [mine]);

    mine.kind = 'lake';
    mine.tiles[0].x = 0;
    mine.tiles.push({ x: 0, y: 0 });

    const sea = landmarkById(game, 'bohai')!;

    expect(sea.kind).equal('sea');
    // A tile given twice is in it once.
    expect(sea.tiles).eql([
      { x: 7, y: 0 },
      { x: 7, y: 1 },
    ]);
    expect(landmarksAt(game, { x: 0, y: 0 })).eql([]);
    expect(landmarksAt(game, { x: 7, y: 0 })).eql([sea]);

    expect((): void => {
      (sea as any).kind = 'lake';
    }).throw(TypeError);
    expect((): void => {
      (sea.tiles as any).push({ x: 0, y: 0 });
    }).throw(TypeError);
    expect((): void => {
      (sea.tiles[0] as any).x = 0;
    }).throw(TypeError);

    // And what is handed out is the caller's to change.
    landmarks(game).pop();
    landmarksAt(game, { x: 7, y: 0 }).pop();
    sea.definition().tiles.pop();

    expect(landmarks(game)).length(1);
    expect(landmarksAt(game, { x: 7, y: 0 })).length(1);
    expect(sea.tiles).length(2);
  });

  it('should pass over a landmark defined again as it is, in any order of tiles', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
        defineLandmarks(game, MAP)
      ),
      river = landmarkById(game, YELLOW_RIVER.id);

    defineLandmarks(game, MAP);
    defineLandmarks(game, [
      {
        ...YELLOW_RIVER,
        tiles: [...YELLOW_RIVER.tiles, YELLOW_RIVER.tiles[0]].reverse(),
      },
      { id: 'bohai', kind: 'sea', tiles: [{ x: 7, y: 0 }] },
    ]);

    expect(ids(landmarks(game))).eql([...MAP.map(({ id }) => id), 'bohai']);
    expect(landmarkById(game, YELLOW_RIVER.id)).equal(river);
    expect(landmarksAt(game, { x: 3, y: 2 })).length(2);
  });

  it('should refuse a different landmark under an id that is taken, and define none of what came with it', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
      defineLandmarks(game, [YELLOW_RIVER])
    );

    [
      { ...YELLOW_RIVER, kind: 'canal' },
      { ...YELLOW_RIVER, tiles: YELLOW_RIVER.tiles.slice(1) },
      { ...YELLOW_RIVER, tiles: [...YELLOW_RIVER.tiles, { x: 6, y: 2 }] },
    ].forEach((clash): void => {
      expect((): void => defineLandmarks(game, [QINLING, clash]))
        .throw(LandmarkError)
        .with.property('problems')
        .length(1);
    });

    expect((): void =>
      defineLandmarks(game, [QINLING, { ...YELLOW_RIVER, kind: 'canal' }])
    ).throw(
      "the landmark 'three-kingdoms-yellow-river' is already defined, as something else (a river of 5 tiles)"
    );

    expect(ids(landmarks(game))).eql([YELLOW_RIVER.id]);
    expect(landmarkById(game, YELLOW_RIVER.id)!.kind).equal('river');
    expect(landmarksAt(game, { x: 0, y: 5 })).eql([]);
  });

  it('should refuse a tile outside the world, once the world’s size is known', async (): Promise<void> => {
    const { game } = await setUp();

    [
      { x: 8, y: 0 },
      { x: 0, y: 6 },
    ].forEach((tile): void => {
      expect((): void =>
        defineLandmarks(game, [{ id: 'bohai', kind: 'sea', tiles: [tile] }])
      ).throw(LandmarkError, 'which is outside the world (8 by 6)');
    });

    defineLandmarks(game, [
      {
        id: 'bohai',
        kind: 'sea',
        tiles: [{ x: 7, y: 5 }],
      },
    ]);

    // Before anyone has a world, there is nothing to go by.
    const early = newGame();

    defineLandmarks(early, [
      {
        id: 'bohai',
        kind: 'sea',
        tiles: [{ x: 800, y: 600 }],
      },
    ]);

    expect(landmarks(early)).length(1);
  });

  it('should take again, once the world is known, what it took before it was', async (): Promise<void> => {
    const far = { id: 'far-away', kind: 'sea', tiles: [{ x: 200, y: 0 }] },
      game = newGame((game: Game): void =>
        defineLandmarks(game, [far, QINLING])
      ),
      world = await newWorld(game);

    seat(game, world);

    // The very same call, as a plugin makes on a load: what the game has is passed over, unchecked.
    defineLandmarks(game, [far, QINLING]);
    defineLandmarks(game, [far, QINLING]);
    defineLandmarks(game, [{ ...far, tiles: [...far.tiles] }], {
      width: 8,
      height: 6,
    });

    expect(ids(landmarks(game))).eql(['far-away', QINLING.id]);

    // Anything new is held to the world there now is.
    expect((): void =>
      defineLandmarks(game, [
        far,
        {
          id: 'further',
          kind: 'sea',
          tiles: [{ x: 300, y: 0 }],
        },
      ])
    )
      .throw(LandmarkError, "'further' has a tile at 300,0")
      .with.property('problems')
      .length(1);
  });

  it('should hold the tiles to a size it is given, world or no world', async (): Promise<void> => {
    const early = newGame(),
      edge = { id: 'bohai', kind: 'sea', tiles: [{ x: 8, y: 0 }] };

    expect((): void =>
      defineLandmarks(early, [QINLING, edge], { width: 8, height: 6 })
    ).throw(LandmarkError, 'which is outside the world (8 by 6)');
    expect(landmarks(early)).eql([]);

    defineLandmarks(early, [QINLING, edge], { width: 9, height: 6 });

    expect(ids(landmarks(early))).eql([QINLING.id, 'bohai']);

    // The size given is the one gone by, where the game has a world of another.
    const { game } = await setUp();

    expect((): void =>
      defineLandmarks(game, [QINLING], { width: 1, height: 1 })
    ).throw(LandmarkError, 'which is outside the world (1 by 1)');
    expect((): void =>
      defineLandmarks(game, [QINLING], { width: 8 } as any)
    ).throw(LandmarkError, "the world's size needs both `width` and `height`");

    defineLandmarks(game, [], { width: 8, height: 6 });
    defineLandmarks(game, [QINLING]);

    expect(ids(landmarks(game))).eql([QINLING.id]);
  });

  it('should take a width and a height from a size, and nothing else', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
        defineLandmarks(game, [YELLOW_RIVER])
      ),
      canal = { ...YELLOW_RIVER, kind: 'canal' };

    // A size that brings a `known` of its own doesn't hide what the game has.
    expect((): void =>
      defineLandmarks(game, [canal], { width: 8, height: 6, known: [] } as any)
    ).throw(LandmarkError, 'is already defined, as something else');

    // A size with no numbers in it is refused, and never taken for no size.
    const far = { id: 'far-away', kind: 'sea', tiles: [{ x: 200, y: 0 }] },
      early = newGame();

    [
      {},
      { width: 8 },
      { height: 6 },
      { width: (): number => 8, height: (): number => 6 },
      { width: '8', height: '6' },
      { width: 0, height: 0 },
      [],
      8,
      'big',
    ].forEach((size): void => {
      expect(
        (): void => defineLandmarks(early, [far], size as any),
        String(size)
      ).throw(
        LandmarkError,
        "the world's size needs both `width` and `height`"
      );
      // Even where what is defined is what the game already has.
      expect((): void =>
        defineLandmarks(game, [YELLOW_RIVER], size as any)
      ).throw(
        LandmarkError,
        "the world's size needs both `width` and `height`"
      );
    });

    expect(landmarks(early)).eql([]);

    // And `null` is no size, as leaving it out is.
    defineLandmarks(early, [far], null);

    expect(ids(landmarks(early))).eql(['far-away']);
  });

  it('should keep what it checked, whatever the original says when read again', async (): Promise<void> => {
    const { game } = await setUp();
    let reads = 0;

    defineLandmarks(game, [
      {
        id: 'bohai',
        kind: 'sea',
        get tiles() {
          return reads++ === 0 ? [{ x: 7, y: 0 }] : [{ x: -5, y: 'q' as any }];
        },
      },
    ]);

    expect(reads).equal(1);
    expect(landmarkById(game, 'bohai')!.tiles).eql([{ x: 7, y: 0 }]);

    // And what can't be read at all is refused as everything else is.
    const { proxy, revoke } = Proxy.revocable([], {});

    revoke();

    expect((): void => defineLandmarks(game, proxy as any)).throw(
      LandmarkError
    );
    expect((): void =>
      defineLandmarks(game, [
        {
          get id(): string {
            throw new Error('no');
          },
        } as any,
      ])
    ).throw(LandmarkError, "landmark 1 can't be read");
  });

  it('should want a list', async (): Promise<void> => {
    const { game } = await setUp();

    [undefined, null, YELLOW_RIVER, 'rivers'].forEach((given): void => {
      expect((): void => defineLandmarks(game, given as any)).throw(
        LandmarkError,
        'the landmarks are not a list'
      );
    });
  });

  it('should refuse what isn’t a landmark, saying everything that is wrong', async (): Promise<void> => {
    const { game } = await setUp();

    expect((): void =>
      defineLandmarks(game, [
        { id: 'Yellow River', kind: 'River', tiles: [] },
        null as any,
        QINLING,
      ])
    )
      .throw(LandmarkError)
      .with.property('problems')
      .length(4);

    expect(landmarks(game)).eql([]);
  });
});
