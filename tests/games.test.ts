import {
  defineLandmarks,
  getAdditionalData,
  landmarkById,
  LANDMARK_RULE_IDS,
  landmarks,
  landmarksAt,
  playerLandmarksOf,
} from '../landmarks';
import setUp, {
  MAP,
  QINLING,
  YELLOW_RIVER,
  handles,
  listen,
  reload,
} from './lib/setUp';
import Game from '@civ-clone/core-game/Game';
import Player from '@civ-clone/core-player/Player';
import { gameForLoad } from '@civ-clone/core-save-game/gameForLoad';
import { hydrate } from '@civ-clone/core-save-game/hydrate';
import { save } from '@civ-clone/core-save-game/save';
import { runInNewContext } from 'vm';
import { setFlagsFromString } from 'v8';
import { expect } from 'chai';

// The collector, asked for by name, or `null` where this Node won't hand it over.
const collector = (): (() => void) | null => {
  try {
    setFlagsFromString('--expose-gc');

    const collect = runInNewContext('gc');

    return typeof collect === 'function' ? collect : null;
  } catch {
    return null;
  }
};

const map = (game: Game): void => defineLandmarks(game, MAP);

describe('two games in one process', (): void => {
  it('should share no landmarks, data or discoveries', async (): Promise<void> => {
    const first = await setUp(map),
      firstTold = listen(first.game);

    first.see(first.wei, [1, 2]);

    // A second game, made after the first has been played: it knows none of it.
    const second = await setUp(),
      secondTold = listen(second.game);

    expect(landmarks(second.game)).eql([]);
    expect(landmarkById(second.game, YELLOW_RIVER.id)).null;
    expect(landmarksAt(second.game, { x: 1, y: 2 })).eql([]);
    expect(playerLandmarksOf(second.wei)).eql([]);
    expect(playerLandmarksOf(second.wei, { game: second.game })).eql([]);
    expect(second.sent(second.wei)).undefined;

    // The same id, for something else somewhere else: each game goes by its own.
    defineLandmarks(second.game, [
      {
        id: YELLOW_RIVER.id,
        kind: 'canal',
        tiles: [{ x: 7, y: 5 }],
      },
    ]);

    second.see(second.wei, [1, 2]);

    expect(second.sent(second.wei)).eql([]);
    expect(secondTold).eql([]);

    second.see(second.wei, [7, 5]);
    first.see(first.wei, [7, 5]);

    expect(second.sent(second.wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'canal', tiles: [{ x: 7, y: 5 }] },
    ]);
    expect(secondTold.map(({ game }) => game)).eql([second.game]);
    expect(playerLandmarksOf(second.wei)).eql(second.sent(second.wei));

    // And the first is as it was.
    expect(landmarks(first.game).map(({ id }) => id)).eql(
      MAP.map(({ id }) => id)
    );
    expect(first.sent(first.wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 1, y: 2 }] },
    ]);
    expect(firstTold.map(({ id, game }) => [id, game])).eql([
      [YELLOW_RIVER.id, first.game],
    ]);
  });
});

describe('saving and loading', (): void => {
  it('should put nothing of a landmark in the save', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map);

    see(wei, [1, 2], [3, 2], [0, 5]);

    const withLandmarks = save(game, { name: 'test', createdAt: 0 }),
      text = JSON.stringify(withLandmarks);

    expect(text).not.contain('yellow-river');
    expect(text).not.contain('qinling');
    expect(text).not.contain('Landmark');
    expect(text).not.contain('"landmarks"');

    // The same save as a game that never had any, but for the ids that are the game's own.
    const plain = await setUp();

    plain.see(plain.wei, [1, 2], [3, 2], [0, 5]);

    const types = (file: any): string[] =>
      Object.values(file.entities as { [id: string]: any })
        .map((entity): string => entity.type)
        .sort();

    expect(types(withLandmarks)).eql(
      types(save(plain.game, { name: 'test', createdAt: 0 }))
    );
    expect(Object.keys(withLandmarks).sort()).eql(
      Object.keys(save(plain.game, { name: 'test', createdAt: 0 })).sort()
    );
  });

  it('should have none after a load until they are defined again, and then what was seen before', async (): Promise<void> => {
    const { game, wei, shu, see } = await setUp(map);

    see(wei, [1, 2], [3, 2]);
    see(shu, [0, 5]);

    const before = playerLandmarksOf(wei, { game }),
      loaded = reload(game);

    expect(before).length(2);

    // Nothing was saved, and the plugin has not defined its landmarks in this game.
    expect(landmarks(loaded.game)).eql([]);
    expect(playerLandmarksOf(loaded.wei, { game: loaded.game })).eql([]);
    expect(loaded.sent(loaded.wei)).undefined;

    map(loaded.game);

    expect(loaded.sent(loaded.wei)).eql(before);
    expect(loaded.sent(loaded.shu)).eql([
      { id: QINLING.id, kind: 'mountain-range', tiles: [{ x: 0, y: 5 }] },
    ]);

    // Defined as the plugin loads, before the save is read, it comes to the same.
    const again = reload(game, map);

    expect(again.sent(again.wei)).eql(before);
    expect(playerLandmarksOf(again.wei)).eql(before);

    again.see(again.wei, [2, 2]);

    expect(again.sent(again.wei)[0].tiles).eql([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ]);
    // The game that was saved goes on as it was.
    expect(playerLandmarksOf(wei, { game })).eql(before);
  });

  it('should keep each game its own where one is made to load into from another', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map),
      told = listen(game),
      { visibilityChanged } = LANDMARK_RULE_IDS;

    see(wei, [1, 2]);

    const file = save(game, { name: 'test', createdAt: 0 }),
      into = gameForLoad(game);

    // It shares the first game's rules and data keys, and none of its landmarks.
    expect(into.rules).equal(game.rules);
    expect(into.additionalData).equal(game.additionalData);
    expect(landmarks(into)).eql([]);

    hydrate(JSON.parse(JSON.stringify(file)), into);

    const loaded = handles(into);

    // The key is there, being shared, and has nothing in it until this game has landmarks.
    expect(loaded.sent(loaded.wei)).eql([]);

    // Another map than the game it was made from has, under the same id.
    defineLandmarks(into, [
      {
        id: YELLOW_RIVER.id,
        kind: 'river',
        tiles: [
          { x: 1, y: 2 },
          { x: 6, y: 0 },
        ],
      },
      QINLING,
    ]);

    expect(
      into.rules
        .entries()
        .filter((rule: any): boolean => rule.id() === visibilityChanged)
    ).length(1);
    expect(
      into.additionalData
        .getByType(Player)
        .filter((additionalData) => additionalData.key() === 'landmarks')
    ).length(1);

    // With no game named, each is read from their own.
    expect(playerLandmarksOf(loaded.wei)).eql(
      playerLandmarksOf(loaded.wei, { game: into })
    );
    expect(playerLandmarksOf(wei)).eql(playerLandmarksOf(wei, { game }));
    expect(loaded.sent(loaded.wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 1, y: 2 }] },
    ]);

    // Each sees on in its own game, and is told of its own.
    loaded.see(loaded.wei, [6, 0], [0, 5]);
    see(wei, [6, 0], [3, 1]);

    expect(loaded.sent(loaded.wei)).eql([
      {
        id: YELLOW_RIVER.id,
        kind: 'river',
        tiles: [
          { x: 1, y: 2 },
          { x: 6, y: 0 },
        ],
      },
      { id: QINLING.id, kind: 'mountain-range', tiles: [{ x: 0, y: 5 }] },
    ]);
    expect(
      playerLandmarksOf(wei, { game }).map(({ id, tiles }) => [
        id,
        tiles.length,
      ])
    ).eql([
      [YELLOW_RIVER.id, 1],
      ['three-kingdoms-north-china-plain', 1],
    ]);
    // The rules are shared, so one listener hears both games: each time with the game it happened in.
    expect(told.map(({ id, player, game }) => [id, player, game])).eql([
      [YELLOW_RIVER.id, wei, game],
      [QINLING.id, loaded.wei, into],
      ['three-kingdoms-north-china-plain', wei, game],
    ]);
  });

  it('should give a host’s own key each player’s game, and keep no game by it', async function (): Promise<void> {
    const { game, wei, see } = await setUp(map),
      [key] = getAdditionalData(game);

    see(wei, [1, 2]);

    const into = gameForLoad(game);

    hydrate(
      JSON.parse(JSON.stringify(save(game, { name: 'test', createdAt: 0 }))),
      into
    );

    const loaded = handles(into);

    // A player of the game made to load into, asked of a key made for the first: nothing, then their own game's.
    expect(key.data(loaded.wei)).eql([]);

    defineLandmarks(into, [
      QINLING,
      {
        id: YELLOW_RIVER.id,
        kind: 'canal',
        tiles: [{ x: 1, y: 2 }],
      },
    ]);

    expect(key.data(loaded.wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'canal', tiles: [{ x: 1, y: 2 }] },
    ]);
    expect(key.data(wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 1, y: 2 }] },
    ]);

    const collect = collector();

    if (collect === null) {
      this.skip();
    }

    let held: WeakRef<Game> | null = null,
      kept: unknown = null;

    await (async (): Promise<void> => {
      const { game } = await setUp(map);

      held = new WeakRef(game);
      kept = getAdditionalData(game);
    })();

    await new Promise((resolve) => setTimeout(resolve, 0));
    collect!();

    expect(kept).not.null;
    expect((held as WeakRef<Game> | null)?.deref()).undefined;
  });

  it('should let a game go once nothing else uses it', async function (): Promise<void> {
    const collect = collector();

    if (collect === null) {
      this.skip();
    }

    let held: WeakRef<Game> | null = null;

    await (async (): Promise<void> => {
      const { game, wei, see } = await setUp(map);

      see(wei, [1, 2]);
      held = new WeakRef(game);
    })();

    // A turn of the event loop, so nothing of the set-up is still on its way.
    await new Promise((resolve) => setTimeout(resolve, 0));
    collect!();

    expect((held as WeakRef<Game> | null)?.deref()).undefined;
  });
});
