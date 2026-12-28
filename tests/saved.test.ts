import {
  LANDMARK_RULE_IDS,
  LANDMARK_SHADOWED_EVENT,
  defineLandmarks,
  extendLandmark,
  landmarkById,
  landmarks,
  landmarksAt,
  nameLandmarks,
  playerLandmarksOf,
  registerLandmarks,
  renameLandmark,
  savedLandmarks,
} from '../landmarks';
import setUp, {
  MAP,
  NORTH_CHINA_PLAIN,
  QINLING,
  YELLOW_RIVER,
  handles,
  listen,
  newGame,
  reload,
  warnings,
} from './lib/setUp';
import { SavedLandmark, SavedLandmarkRegistry } from '../SavedLandmark';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import { LandmarkError } from '../checks';
import { NamedLandmarkDefinition } from '../Landmark';
import Player from '@civ-clone/core-player/Player';
import Tile from '@civ-clone/core-world/Tile';
import VisibilityChanged from '@civ-clone/core-player-world/Rules/Player/VisibilityChanged';
import { gameForLoad } from '@civ-clone/core-save-game/gameForLoad';
import { hydrate } from '@civ-clone/core-save-game/hydrate';
import { save } from '@civ-clone/core-save-game/save';
import { expect } from 'chai';

/** A river found and named in play, on a map made by chance. */
const WINDING: NamedLandmarkDefinition = {
    id: 'namer-river-1',
    kind: 'river',
    tiles: [
      { x: 6, y: 0 },
      { x: 6, y: 1 },
      { x: 7, y: 1 },
    ],
    name: 'Winding River',
  },
  /** And a lake nobody has thought of a name for, which crosses the Yellow River at (5, 2). */
  NAMELESS: NamedLandmarkDefinition = {
    id: 'namer-lake-1',
    kind: 'lake',
    tiles: [
      { x: 5, y: 2 },
      { x: 5, y: 3 },
    ],
  },
  ids = (game: Game): string[] => landmarks(game).map(({ id }) => id),
  file = (game: Game): any => save(game, { name: 'test', createdAt: 0 }),
  records = (saved: any): any[] =>
    Object.values(saved.entities as { [id: string]: any }).filter(
      (entity) => entity.type === 'SavedLandmark'
    );

describe('landmarks named in play', (): void => {
  it('should be landmarks like any other, after those defined by code', async (): Promise<void> => {
    const { game, world } = await setUp();

    nameLandmarks(game, [WINDING]);
    defineLandmarks(game, MAP);
    nameLandmarks(game, [NAMELESS]);

    expect(ids(game)).eql([
      ...MAP.map(({ id }) => id),
      WINDING.id,
      NAMELESS.id,
    ]);

    const river = landmarkById(game, WINDING.id)!;

    expect(river.saved).true;
    expect(river.name).equal('Winding River');
    expect(river.kind).equal('river');
    expect(river.tiles).eql(WINDING.tiles);
    expect(river.definition()).eql(WINDING);
    expect(landmarkById(game, NAMELESS.id)!.name).null;
    expect(landmarkById(game, NAMELESS.id)!.definition()).eql(NAMELESS);
    expect(landmarkById(game, YELLOW_RIVER.id)!.saved).false;
    expect(landmarkById(game, YELLOW_RIVER.id)!.name).null;

    expect(landmarksAt(game, world.get(7, 1))).eql([river]);
    expect(landmarksAt(game, { x: 5, y: 2 }).map(({ id }) => id)).eql([
      YELLOW_RIVER.id,
      NAMELESS.id,
    ]);
  });

  it('should be sent to a player as any landmark is, with the name of one that has one', async (): Promise<void> => {
    const { game, wei, shu, see, sent } = await setUp((game: Game): void => {
      defineLandmarks(game, MAP);
      nameLandmarks(game, [WINDING, NAMELESS]);
    });

    expect(sent(wei)).eql([]);

    see(wei, [6, 1], [5, 2]);

    expect(sent(wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 5, y: 2 }] },
      {
        id: WINDING.id,
        kind: 'river',
        tiles: [{ x: 6, y: 1 }],
        name: 'Winding River',
      },
      { id: NAMELESS.id, kind: 'lake', tiles: [{ x: 5, y: 2 }] },
    ]);
    expect('name' in sent(wei)[0]).false;
    expect('name' in sent(wei)[2]).false;
    expect(sent(shu)).eql([]);
    expect(JSON.stringify(sent(shu))).not.contain('Winding');
  });

  it('should give a game with no other landmarks its `landmarks` data and its discoveries', async (): Promise<void> => {
    const { game, wei, see, sent } = await setUp(),
      told = listen(game);

    expect(sent(wei)).undefined;

    nameLandmarks(game, []);

    expect(sent(wei)).undefined;
    expect(game.rules.getById(LANDMARK_RULE_IDS.visibilityChanged)).null;

    nameLandmarks(game, [WINDING]);
    see(wei, [6, 0], [6, 1]);

    expect(sent(wei)).length(1);
    expect(told.map(({ id }) => id)).eql([WINDING.id]);
  });

  it('should be checked as any landmark is, and its name too, with none named when one is wrong', async (): Promise<void> => {
    const { game } = await setUp();

    [
      '',
      ' Winding River',
      'Winding River ',
      7,
      null,
      ['Winding River'],
    ].forEach((name): void => {
      expect(
        (): void =>
          nameLandmarks(game, [NAMELESS, { ...WINDING, name: name as any }]),
        String(name)
      )
        .throw(
          LandmarkError,
          "the landmark 'namer-river-1' has a `name` that is not text of at least one character with no space before or after it"
        )
        .with.property('problems')
        .length(1);
    });

    expect((): void =>
      nameLandmarks(game, [
        { ...WINDING, id: 'Winding River', tiles: [{ x: 8, y: 0 }] },
        { ...NAMELESS, colour: 'blue' } as any,
      ])
    )
      .throw(LandmarkError)
      .with.property('problems')
      .eql([
        "the landmark 'Winding River' needs an `id` of lower-case words and digits joined by single hyphens, and has 'Winding River'",
        "the landmark 'Winding River' has a tile at 8,0, which is outside the world (8 by 6)",
        "the landmark 'namer-lake-1' has `colour`, which no landmark has: a landmark has `id`, `kind` and `tiles`, and may have `name`",
      ]);
    expect((): void =>
      nameLandmarks(game, [WINDING], { width: 6, height: 6 })
    ).throw(LandmarkError, 'which is outside the world (6 by 6)');
    expect((): void => nameLandmarks(game, [WINDING], {} as any)).throw(
      LandmarkError,
      "the world's size needs both `width` and `height`"
    );
    expect((): void => nameLandmarks(game, WINDING as any)).throw(
      LandmarkError,
      'the landmarks are not a list'
    );

    expect(landmarks(game)).eql([]);
    expect(game.extension(savedLandmarks).entries()).eql([]);

    // A key is a name too, and so is anything else that is text.
    nameLandmarks(game, [
      { ...WINDING, name: 'Namer.rivers.winding' },
      { ...NAMELESS, name: '黄河' },
    ]);

    expect(landmarks(game).map(({ name }) => name)).eql([
      'Namer.rivers.winding',
      '黄河',
    ]);
  });

  it('should leave a name to translations for a landmark defined by code', async (): Promise<void> => {
    const { game } = await setUp();

    expect((): void =>
      defineLandmarks(game, [{ ...YELLOW_RIVER, name: 'Yellow River' } as any])
    ).throw(
      LandmarkError,
      "the landmark 'three-kingdoms-yellow-river' has `name`, which only a landmark named in play has (`nameLandmarks`)"
    );
  });

  it('should pass over one named again as it is, and refuse it as anything else', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING, NAMELESS])
      ),
      registry = game.extension(savedLandmarks),
      [first] = registry.entries();

    nameLandmarks(game, [
      { ...WINDING, tiles: [...WINDING.tiles].reverse() },
      NAMELESS,
      NAMELESS,
    ]);

    expect(registry.entries()).length(2);
    expect(registry.entries()[0]).equal(first);

    [
      { ...WINDING, name: 'Crooked River' },
      { ...WINDING, name: undefined },
      { ...WINDING, kind: 'canal' },
      { ...WINDING, tiles: WINDING.tiles.slice(1) },
    ].forEach((other): void => {
      expect((): void => nameLandmarks(game, [QINLING, other])).throw(
        LandmarkError,
        "is already named in play, as something else (a river of 3 tiles, named 'Winding River'): to add tiles to it use `extendLandmark`, and to change its name `renameLandmark`"
      );
    });

    expect(ids(game)).eql([WINDING.id, NAMELESS.id]);
    expect(landmarkById(game, WINDING.id)!.name).equal('Winding River');
  });

  it('should be one kind or the other: one defined by code can’t be named as well', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void => {
      defineLandmarks(game, [YELLOW_RIVER]);
      nameLandmarks(game, [WINDING]);
    });

    // The very same landmark, even.
    expect((): unknown => nameLandmarks(game, [QINLING, YELLOW_RIVER])).throw(
      LandmarkError,
      "the landmark 'three-kingdoms-yellow-river' is already defined by its owner's code, so it can't be named in play as well"
    );

    expect(ids(game)).eql([YELLOW_RIVER.id, WINDING.id]);
    expect(game.extension(savedLandmarks).entries()).length(1);
  });

  it('should stand down for one defined by code under its id, with a warning, and come back without it', async (): Promise<void> => {
    const { game, wei, see, sent } = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING, NAMELESS])
      ),
      heard: string[] = [],
      mine = { id: WINDING.id, kind: 'canal', tiles: [{ x: 6, y: 0 }] };

    game.engine.on(LANDMARK_SHADOWED_EVENT, (id: string): unknown =>
      heard.push(id)
    );
    see(wei, [6, 0], [6, 1]);

    const warned = warnings((): void => defineLandmarks(game, [mine, QINLING]));

    expect(warned).length(1);
    expect(warned[0]).contain(
      "core-landmark: a landmark named in play, which the save holds, and one defined by its owner's code are both known as 'namer-river-1'. The one defined by code is used."
    );
    expect(heard).eql([WINDING.id]);

    // The one defined by code is the game's, where it is defined to be.
    expect(ids(game)).eql([WINDING.id, QINLING.id, NAMELESS.id]);
    expect(landmarkById(game, WINDING.id)!.saved).false;
    expect(landmarkById(game, WINDING.id)!.kind).equal('canal');
    expect(landmarksAt(game, { x: 6, y: 1 })).eql([]);
    expect(sent(wei)).eql([
      { id: WINDING.id, kind: 'canal', tiles: [{ x: 6, y: 0 }] },
    ]);

    // It can't be changed while it stands down, and is said once.
    expect((): unknown =>
      extendLandmark(game, WINDING.id, [{ x: 7, y: 2 }])
    ).throw(LandmarkError, "is defined by its owner's code");
    expect((): void => renameLandmark(game, WINDING.id, 'Crooked')).throw(
      LandmarkError,
      "is defined by its owner's code"
    );
    expect(warnings((): void => defineLandmarks(game, [mine]))).eql([]);

    // Its record is still the save's.
    expect(records(file(game)).map(({ state }) => state._landmark)).eql([
      WINDING.id,
      NAMELESS.id,
    ]);

    // And where nothing defines that id, it is a landmark again.
    const loaded = reload(game, registerLandmarks);

    expect(ids(loaded.game)).eql([WINDING.id, NAMELESS.id]);
    expect(landmarkById(loaded.game, WINDING.id)!.definition()).eql(WINDING);
  });

  it('should keep its own copy of what it was given', async (): Promise<void> => {
    const { game } = await setUp(),
      mine = { ...WINDING, tiles: WINDING.tiles.map((tile) => ({ ...tile })) };

    nameLandmarks(game, [mine]);

    mine.name = 'Crooked River';
    mine.tiles[0].x = 0;
    mine.tiles.push({ x: 0, y: 0 });

    expect(landmarkById(game, WINDING.id)!.definition()).eql(WINDING);

    // Nor is the record changed through what it hands out.
    const [record] = game.extension(savedLandmarks).entries();

    record.tiles().pop();
    record.definition().tiles.pop();

    expect(record.tiles()).eql(WINDING.tiles);
  });

  it('should tell nobody of a landmark who had seen it before it was named', async (): Promise<void> => {
    const { game, wei, shu, see, sent } = await setUp((game: Game): void =>
        defineLandmarks(game, [QINLING])
      ),
      told = listen(game);

    see(wei, [6, 0], [0, 5]);
    nameLandmarks(game, [WINDING]);
    see(wei, [6, 1]);
    see(shu, [7, 1]);

    expect(told.map(({ id, player }) => [id, player])).eql([
      [QINLING.id, wei],
      [WINDING.id, shu],
    ]);
    // What they are sent has it at once, all the same.
    expect(sent(wei)[1].tiles).eql([
      { x: 6, y: 0 },
      { x: 6, y: 1 },
    ]);
  });

  it('should say who had already seen what it names or grows, for a namer to tell', async (): Promise<void> => {
    const { game, wei, shu, see } = await setUp((game: Game): void =>
        defineLandmarks(game, [QINLING])
      ),
      told = listen(game);

    see(wei, [6, 0], [5, 2]);
    see(shu, [6, 1], [6, 0]);

    expect(nameLandmarks(game, [WINDING, NAMELESS])).eql([
      { id: WINDING.id, players: [wei, shu] },
      { id: NAMELESS.id, players: [wei] },
    ]);
    // Named again as they are, there is nobody to tell and nothing named.
    expect(nameLandmarks(game, [WINDING, NAMELESS])).eql([]);
    expect(nameLandmarks(game, [])).eql([]);

    // It grows to a tile only Shu has seen besides: news to nobody, as both had found it.
    see(shu, [7, 2]);

    expect(extendLandmark(game, WINDING.id, [{ x: 7, y: 2 }])).eql([]);

    // The lake grows to where Shu is, who had seen none of it.
    see(shu, [5, 4]);

    expect(
      extendLandmark(game, NAMELESS.id, [
        { x: 5, y: 3 },
        { x: 5, y: 4 },
      ])
    ).eql([shu]);
    expect(extendLandmark(game, NAMELESS.id, [{ x: 5, y: 4 }])).eql([]);

    // One nobody has seen any of.
    expect(
      nameLandmarks(game, [
        { id: 'namer-sea-1', kind: 'sea', tiles: [{ x: 0, y: 0 }] },
      ])
    ).eql([{ id: 'namer-sea-1', players: [] }]);

    // And none of it was a discovery, nor is more of the same.
    see(wei, [5, 3], [7, 1]);
    see(shu, [5, 2]);

    expect(told).eql([]);

    see(wei, [0, 0]);

    expect(told.map(({ id }) => id)).eql(['namer-sea-1']);
  });

  it('should say who found it by growing after a load, when what they had found is yet to be worked out', async (): Promise<void> => {
    const { game, wei, shu, see } = await setUp((game: Game): void =>
      nameLandmarks(game, [WINDING])
    );

    see(wei, [6, 0], [7, 2]);
    see(shu, [7, 2]);

    const loaded = reload(game, registerLandmarks);

    // Wei had found it before the save, by (6, 0): only Shu finds it by its coming to (7, 2).
    expect(extendLandmark(loaded.game, WINDING.id, [{ x: 7, y: 2 }])).eql([
      loaded.shu,
    ]);
  });

  it('should tell nobody of a landmark named as its tile is seen, whichever rule runs first', async (): Promise<void> => {
    // A namer: the first sight of (6, 0) by anyone names the river that runs through it.
    const namer = (game: Game): void =>
        game.rules.register(
          new VisibilityChanged(
            new Effect((tile: Tile): void => {
              if (
                tile.x() === 6 &&
                tile.y() === 0 &&
                landmarkById(game, WINDING.id) === null
              ) {
                nameLandmarks(game, [WINDING]);
              }
            })
          )
        ),
      // Its rule registered before this package's own, and after.
      before = await setUp((game: Game): void => {
        namer(game);
        defineLandmarks(game, MAP);
      }),
      after = await setUp((game: Game): void => {
        defineLandmarks(game, MAP);
        namer(game);
      });

    [before, after].forEach(({ game, wei, shu, see, sent }): void => {
      const told = listen(game);

      // The tile that sets the naming off, with one of the Yellow River, which is a discovery as ever.
      see(wei, [6, 0], [1, 2]);

      expect(told.map(({ id, player }) => [id, player])).eql([
        [YELLOW_RIVER.id, wei],
      ]);
      expect(sent(wei)[1]).eql({
        id: WINDING.id,
        kind: 'river',
        tiles: [{ x: 6, y: 0 }],
        name: 'Winding River',
      });

      see(wei, [6, 1]);
      // And it is one for whoever comes to it once it is named.
      see(shu, [6, 1]);

      expect(told.map(({ id, player }) => [id, player])).eql([
        [YELLOW_RIVER.id, wei],
        [WINDING.id, shu],
      ]);
    });
  });

  it('should have nothing of a record in what is sent to anyone', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING])
      ),
      [record] = game.extension(savedLandmarks).entries();

    expect(record).instanceof(SavedLandmark);
    // Its own id, as every entity has, and no more.
    expect(record.keys()).eql(['id']);
    expect(Object.keys(record.toPlainObject().objects[record.id()])).eql([
      '_',
      '__',
      'id',
    ]);
    expect(JSON.stringify(record.toPlainObject())).not.contain('Winding');
    expect(JSON.stringify(record.toPlainObject())).not.contain('river');
  });
});

describe('growing and renaming a landmark named in play', (): void => {
  it('should add the tiles it doesn’t have, for those who have seen them', async (): Promise<void> => {
    const { game, wei, see, sent } = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING])
      ),
      told = listen(game);

    see(wei, [7, 2]);

    expect(sent(wei)).eql([]);

    extendLandmark(game, WINDING.id, [
      { x: 7, y: 1 },
      { x: 7, y: 2 },
      { x: 7, y: 2 },
      { x: 7, y: 3 },
    ]);

    expect(landmarkById(game, WINDING.id)!.tiles).eql([
      ...WINDING.tiles,
      { x: 7, y: 2 },
      { x: 7, y: 3 },
    ]);
    expect(landmarksAt(game, { x: 7, y: 3 }).map(({ id }) => id)).eql([
      WINDING.id,
    ]);
    expect(sent(wei)).eql([
      {
        id: WINDING.id,
        kind: 'river',
        tiles: [{ x: 7, y: 2 }],
        name: 'Winding River',
      },
    ]);

    // It reached a tile they had seen, which is no discovery.
    see(wei, [7, 3]);

    expect(told).eql([]);
  });

  it('should refuse tiles that aren’t, and change nothing', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void => {
      defineLandmarks(game, [QINLING]);
      nameLandmarks(game, [WINDING]);
    });

    [
      [],
      [
        { x: 7, y: 2 },
        { x: 8, y: 2 },
      ],
      [
        { x: 7, y: 2 },
        { x: 1.5, y: 2 },
      ],
      'all',
    ].forEach((tiles): void => {
      expect((): void => extendLandmark(game, WINDING.id, tiles as any)).throw(
        LandmarkError
      );
    });
    expect((): void =>
      extendLandmark(game, WINDING.id, [{ x: 7, y: 2 }], {
        width: 7,
        height: 6,
      })
    ).throw(LandmarkError, 'which is outside the world (7 by 6)');

    expect(landmarkById(game, WINDING.id)!.tiles).eql(WINDING.tiles);

    // Only one named in play can grow.
    expect((): void =>
      extendLandmark(game, QINLING.id, [{ x: 2, y: 5 }])
    ).throw(
      LandmarkError,
      "the landmark 'three-kingdoms-qinling' is defined by its owner's code"
    );
    expect((): void =>
      extendLandmark(game, 'namer-river-9', [{ x: 2, y: 5 }])
    ).throw(
      LandmarkError,
      "no landmark of this game is known as 'namer-river-9'"
    );
    expect(landmarkById(game, QINLING.id)!.tiles).eql(QINLING.tiles);
  });

  it('should take another name, or none', async (): Promise<void> => {
    const { game, wei, see, sent } = await setUp((game: Game): void => {
      defineLandmarks(game, [QINLING]);
      nameLandmarks(game, [WINDING, NAMELESS]);
    });

    see(wei, [6, 0], [5, 3]);

    renameLandmark(game, WINDING.id, 'Crooked River');
    renameLandmark(game, NAMELESS.id, 'Still Lake');

    expect(sent(wei).map(({ name }: any) => name)).eql([
      'Crooked River',
      'Still Lake',
    ]);

    renameLandmark(game, WINDING.id, null);

    expect(landmarkById(game, WINDING.id)!.name).null;
    expect('name' in sent(wei)[0]).false;

    ['', ' Still', 7, undefined].forEach((name): void => {
      expect((): void => renameLandmark(game, NAMELESS.id, name as any)).throw(
        LandmarkError,
        '`name` that is not text'
      );
    });
    expect((): void => renameLandmark(game, QINLING.id, 'Qinling')).throw(
      LandmarkError,
      "is defined by its owner's code"
    );
    expect((): void => renameLandmark(game, 'nowhere', 'Nowhere')).throw(
      LandmarkError,
      "no landmark of this game is known as 'nowhere'"
    );
    expect(landmarkById(game, NAMELESS.id)!.name).equal('Still Lake');
  });
});

describe('saving a landmark named in play', (): void => {
  it('should put all of it in the save, and nothing of one defined by code', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void => {
        defineLandmarks(game, MAP);
        nameLandmarks(game, [WINDING, NAMELESS]);
      }),
      saved = file(game);

    expect(saved.registries['core-landmark:saved-landmarks']).eql(
      records(saved).map(({ id }) => id)
    );
    expect(
      records(saved).map(({ type, keys, state }) => ({ type, keys, state }))
    ).eql([
      {
        type: 'SavedLandmark',
        keys: ['id'],
        state: {
          _landmark: 'namer-river-1',
          _kind: 'river',
          _name: 'Winding River',
          _tiles: [6, 0, 6, 1, 7, 1],
        },
      },
      {
        type: 'SavedLandmark',
        keys: ['id'],
        state: {
          _landmark: 'namer-lake-1',
          _kind: 'lake',
          _name: null,
          _tiles: [5, 2, 5, 3],
        },
      },
    ]);
    expect(JSON.stringify(saved)).not.contain('yellow-river');
    expect(JSON.stringify(saved)).not.contain('qinling');
  });

  it('should add nothing to the save of a game that has named none', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void => {
        registerLandmarks(game);
        defineLandmarks(game, MAP);
        nameLandmarks(game, []);
      }),
      plain = await setUp(),
      saved = file(game);

    // Asked for, and empty.
    expect(game.extension(savedLandmarks).entries()).eql([]);
    expect(Object.keys(saved.registries)).eql(
      Object.keys(file(plain.game).registries)
    );
    expect(JSON.stringify(saved.registries)).not.contain('core-landmark:');
    expect(records(saved)).eql([]);
    expect(
      Object.values(saved.entities as { [id: string]: any })
        .map((entity): string => entity.type)
        .sort()
    ).eql(
      Object.values(file(plain.game).entities as { [id: string]: any })
        .map((entity): string => entity.type)
        .sort()
    );
    expect(Object.keys(saved).sort()).eql(Object.keys(file(plain.game)).sort());
  });

  it('should come back from the save as it was, with nothing defining it again', async (): Promise<void> => {
    const { game, wei, shu, see, sent } = await setUp((game: Game): void =>
      nameLandmarks(game, [WINDING, NAMELESS])
    );

    see(wei, [6, 0], [5, 2]);
    extendLandmark(game, NAMELESS.id, [{ x: 5, y: 4 }]);
    renameLandmark(game, NAMELESS.id, 'Still Lake');

    const before = landmarks(game).map((landmark) => landmark.definition()),
      sentBefore = sent(wei);

    expect(sentBefore).length(2);

    let told: ReturnType<typeof listen> = [];

    // The plugin that names landmarks has none to name as it loads: it only says a save may have some.
    const loaded = reload(game, (game: Game): void => {
      told = listen(game);
      registerLandmarks(game);
    });

    expect(landmarks(loaded.game).map((landmark) => landmark.definition())).eql(
      before
    );
    expect(landmarks(loaded.game).every(({ saved }) => saved)).true;
    expect(landmarkById(loaded.game, NAMELESS.id)!.name).equal('Still Lake');
    expect(landmarksAt(loaded.game, { x: 5, y: 4 })).length(1);

    // What each player is sent is what it was: the fog is where it was.
    expect(loaded.sent(loaded.wei)).eql(sentBefore);
    expect(playerLandmarksOf(loaded.wei)).eql(sentBefore);
    expect(loaded.sent(loaded.shu)).eql([]);
    expect(told).eql([]);

    // More of what was found before the save is no discovery, and what wasn't found is.
    loaded.see(loaded.wei, [6, 1], [5, 3]);

    expect(told).eql([]);
    expect(loaded.sent(loaded.wei)[0].tiles).eql([
      { x: 6, y: 0 },
      { x: 6, y: 1 },
    ]);

    loaded.see(loaded.shu, [7, 1]);

    expect(told.map(({ id, player }) => [id, player])).eql([
      [WINDING.id, loaded.shu],
    ]);
    expect(loaded.sent(loaded.shu)).eql([
      {
        id: WINDING.id,
        kind: 'river',
        tiles: [{ x: 7, y: 1 }],
        name: 'Winding River',
      },
    ]);
    expect(
      loaded.game.rules
        .entries()
        .filter(
          (rule: any): boolean =>
            rule.id() === LANDMARK_RULE_IDS.visibilityChanged
        )
    ).length(1);

    // And a save of the loaded game is the save it was loaded from, but for what has been seen since.
    expect(records(file(loaded.game)).map(({ state }) => state)).eql(
      records(loaded.file).map(({ state }) => state)
    );

    // The game that was saved goes on as it was.
    expect(sent(wei)).eql(sentBefore);
    expect(sent(shu)).eql([]);
  });

  it('should come back beside those the owner’s code defines again', async (): Promise<void> => {
    const install = (game: Game): void => defineLandmarks(game, MAP),
      { game, wei, see, sent } = await setUp(install);

    nameLandmarks(game, [WINDING, NAMELESS]);
    see(wei, [5, 2], [6, 0], [0, 5]);

    const sentBefore = sent(wei);

    expect(sentBefore.map(({ id }: any) => id)).eql([
      YELLOW_RIVER.id,
      QINLING.id,
      WINDING.id,
      NAMELESS.id,
    ]);

    let told: ReturnType<typeof listen> = [];

    const loaded = reload(game, (game: Game): void => {
      told = listen(game);
      install(game);
    });

    expect(ids(loaded.game)).eql(ids(game));
    expect(loaded.sent(loaded.wei)).eql(sentBefore);

    loaded.see(loaded.wei, [4, 2], [5, 3], [6, 1], [1, 5]);

    // Only the plain is new to them, at (4, 2).
    expect(told.map(({ id }) => id)).eql([NORTH_CHINA_PLAIN.id]);

    // Defined after the load instead, it comes to the same.
    const late = reload(game, registerLandmarks);

    expect(ids(late.game)).eql([WINDING.id, NAMELESS.id]);

    install(late.game);

    expect(ids(late.game)).eql(ids(game));
    expect(late.sent(late.wei)).eql(sentBefore);
  });

  it('should load a save that names what the game’s code now defines, either way round, with the code’s the one used', async (): Promise<void> => {
    const { game, wei, shu, see } = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING, NAMELESS])
      ),
      // A newer version of some plugin, which now defines a landmark under the id the save has named one by.
      mine = { id: WINDING.id, kind: 'canal', tiles: [{ x: 6, y: 0 }] },
      newer = (game: Game): void => defineLandmarks(game, [mine, QINLING]);

    see(wei, [6, 0], [6, 1], [5, 2]);
    // Shu has seen a tile of the one named in play that the one defined by code doesn't have.
    see(shu, [0, 5], [7, 1]);
    game.turn.increment();

    // All of the game is there, and the landmarks are the code's and the rest of the save's.
    const whole = (loaded: ReturnType<typeof reload>): void => {
      expect(loaded.game.turn.value()).equal(game.turn.value());
      expect(loaded.game.players.entries()).length(2);
      expect(loaded.game.playerWorlds.getByPlayer(loaded.wei).entries()).length(
        3
      );
      expect(loaded.game.extension(savedLandmarks).entries()).length(2);
      expect(ids(loaded.game)).eql([WINDING.id, QINLING.id, NAMELESS.id]);
      expect(landmarkById(loaded.game, WINDING.id)!.saved).false;
      expect(loaded.sent(loaded.wei)).eql([
        { id: WINDING.id, kind: 'canal', tiles: [{ x: 6, y: 0 }] },
        { id: NAMELESS.id, kind: 'lake', tiles: [{ x: 5, y: 2 }] },
      ]);
      expect(JSON.stringify(loaded.sent(loaded.wei))).not.contain('Winding');
      expect(loaded.sent(loaded.shu)).eql([
        { id: QINLING.id, kind: 'mountain-range', tiles: [{ x: 0, y: 5 }] },
      ]);

      // And it plays on: nothing found before is found again, and what wasn't is.
      const told = listen(loaded.game);

      loaded.see(loaded.wei, [5, 3], [1, 5]);
      loaded.see(loaded.shu, [6, 0]);

      // Shu had found the river as it was named, so has found it: in either order.
      expect(told.map(({ id, player }) => [id, player])).eql([
        [QINLING.id, loaded.wei],
      ]);
      expect(loaded.sent(loaded.shu).map(({ id }) => id)).eql([
        WINDING.id,
        QINLING.id,
      ]);

      // The record it didn't use is still in the next save.
      expect(
        records(file(loaded.game)).map(({ state }) => state._landmark)
      ).eql([WINDING.id, NAMELESS.id]);
    };

    // Defined as the plugin loads, before the save is read.
    let first: ReturnType<typeof reload>;

    const warnedFirst = warnings((): void => {
      first = reload(game, newer);
    });

    expect(warnedFirst).length(1);
    expect(warnedFirst[0]).contain("are both known as 'namer-river-1'");
    whole(first!);

    // Defined once the save is in.
    const second = reload(game, registerLandmarks);

    expect(ids(second.game)).eql([WINDING.id, NAMELESS.id]);

    const warnedSecond = warnings((): void => newer(second.game));

    expect(warnedSecond).length(1);
    expect(warnedSecond[0]).contain("are both known as 'namer-river-1'");
    whole(second);
  });

  it('should pass over a record of a landmark it already has, and refuse one that is no landmark', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING])
      ),
      registry = game.extension(savedLandmarks),
      [record] = registry.entries();

    expect(registry).instanceof(SavedLandmarkRegistry);

    // The same again, as a save loaded twice into one game would bring: without a word.
    expect(
      warnings((): void => registry.register(new SavedLandmark(WINDING)))
    ).eql([]);

    // Another under its id: the one the game has stays, and it says so, once.
    const other = (): void =>
      registry.register(new SavedLandmark({ ...WINDING, name: 'Crooked' }));

    expect(warnings(other)).length(1);
    expect(warnings(other)).eql([]);
    expect(registry.entries()).eql([record]);
    expect(landmarkById(game, WINDING.id)!.name).equal('Winding River');

    expect((): void =>
      registry.register(new SavedLandmark({ ...NAMELESS, id: 'Still Lake' }))
    ).throw(LandmarkError, 'needs an `id`');
    expect((): void => registry.register({} as any)).throw(TypeError);
    expect(registry.entries()).length(1);
    expect(ids(game)).eql([WINDING.id]);

    // Taken out, it is no landmark of the game's any more.
    registry.unregister(record);

    expect(ids(game)).eql([]);
    expect(landmarksAt(game, { x: 6, y: 0 })).eql([]);
    expect(registry.getByLandmark(WINDING.id)).null;
  });

  it('should load the same save twice into one game as once', async (): Promise<void> => {
    const { game, wei, see, sent } = await setUp((game: Game): void =>
      nameLandmarks(game, [WINDING, NAMELESS])
    );

    see(wei, [6, 0]);

    const saved = file(game),
      into = newGame(registerLandmarks);

    hydrate(JSON.parse(JSON.stringify(saved)), into);

    expect(
      warnings((): void => hydrate(JSON.parse(JSON.stringify(saved)), into))
    ).eql([]);
    expect(ids(into)).eql([WINDING.id, NAMELESS.id]);
    expect(into.extension(savedLandmarks).entries()).length(2);
    expect(landmarks(into).map((landmark) => landmark.definition())).eql([
      WINDING,
      NAMELESS,
    ]);
    expect(sent(wei)).length(1);
  });

  it('should refuse a save whose record is no landmark', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING])
      ),
      tampered = JSON.parse(JSON.stringify(file(game)));

    records(tampered)[0].state._tiles = [6, 0, -1, 1.5];

    expect((): void => hydrate(tampered, newGame(registerLandmarks))).throw(
      LandmarkError,
      'that is not an `{ x, y }` of whole numbers'
    );

    records(tampered)[0].state._tiles = [6, 0, 6];

    expect((): void => hydrate(tampered, newGame(registerLandmarks))).throw(
      LandmarkError,
      'that is not an `{ x, y }` of whole numbers'
    );
  });

  it('should need the record’s class registered to load a save that has one', async (): Promise<void> => {
    const { game } = await setUp((game: Game): void =>
      nameLandmarks(game, [WINDING])
    );

    expect((): unknown => reload(game)).throw(
      "Unknown entity type 'SavedLandmark'"
    );

    // Any landmark defined registers it too.
    expect(
      ids(
        reload(game, (game: Game): void => defineLandmarks(game, [QINLING]))
          .game
      )
    ).eql([QINLING.id, WINDING.id]);
  });

  it('should load a save made before landmarks could be saved', async (): Promise<void> => {
    const install = (game: Game): void => defineLandmarks(game, MAP),
      { game, wei, see, sent } = await setUp(install);

    see(wei, [1, 2], [0, 5]);

    const old = file(game);

    // As 0.1.0 wrote it: nothing of a landmark at all.
    expect(
      Object.keys(old.registries).filter((name) => name.includes(':'))
    ).eql([]);
    expect(records(old)).eql([]);

    const loaded = reload(game, install);

    expect(ids(loaded.game)).eql(MAP.map(({ id }) => id));
    expect(loaded.sent(loaded.wei)).eql(sent(wei));
    expect(loaded.game.extension(savedLandmarks).entries()).eql([]);

    // And can name one from then on.
    nameLandmarks(loaded.game, [WINDING]);

    expect(records(file(loaded.game))).length(1);
  });

  it('should keep each game’s own, in one process and where one is made to load into from another', async (): Promise<void> => {
    const first = await setUp((game: Game): void =>
        nameLandmarks(game, [WINDING])
      ),
      second = await setUp();

    expect(landmarks(second.game)).eql([]);
    expect(second.game.extension(savedLandmarks)).not.equal(
      first.game.extension(savedLandmarks)
    );

    // The same id, for something else.
    nameLandmarks(second.game, [{ ...NAMELESS, id: WINDING.id }]);
    renameLandmark(second.game, WINDING.id, 'Still Lake');

    expect(landmarkById(first.game, WINDING.id)!.definition()).eql(WINDING);
    expect(records(file(second.game)).map(({ state }) => state._name)).eql([
      'Still Lake',
    ]);

    // A game made to load into shares the first's classes, and none of its landmarks.
    first.see(first.wei, [6, 0]);

    const saved = file(first.game),
      into = gameForLoad(first.game);

    expect(into.classes).equal(first.game.classes);
    expect(landmarks(into)).eql([]);

    hydrate(JSON.parse(JSON.stringify(saved)), into);

    const loaded = handles(into);

    expect(into.extension(savedLandmarks)).not.equal(
      first.game.extension(savedLandmarks)
    );
    expect(into.extension(savedLandmarks).entries()[0]).not.equal(
      first.game.extension(savedLandmarks).entries()[0]
    );
    expect(loaded.sent(loaded.wei)).eql(first.sent(first.wei));

    renameLandmark(into, WINDING.id, 'Crooked River');
    extendLandmark(first.game, WINDING.id, [{ x: 7, y: 2 }]);
    loaded.see(loaded.wei, [7, 2]);

    expect(loaded.sent(loaded.wei)).eql([
      {
        id: WINDING.id,
        kind: 'river',
        tiles: [{ x: 6, y: 0 }],
        name: 'Crooked River',
      },
    ]);
    expect(first.sent(first.wei)[0].name).equal('Winding River');
    expect(landmarkById(first.game, WINDING.id)!.tiles).length(4);
    expect(
      into.additionalData
        .getByType(Player)
        .filter((additionalData) => additionalData.key() === 'landmarks')
    ).length(1);
  });
});
