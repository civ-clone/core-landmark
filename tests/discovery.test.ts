import { defineLandmarks, landmarkById, LANDMARK_RULE_IDS } from '../landmarks';
import setUp, {
  MAP,
  NORTH_CHINA_PLAIN,
  QINLING,
  YELLOW_RIVER,
  handles,
  listen,
  newGame,
  newWorld,
  reload,
  seat,
} from './lib/setUp';
import { gameForLoad } from '@civ-clone/core-save-game/gameForLoad';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Landmark from '../Landmark';
import LandmarkDiscovered from '../Rules/LandmarkDiscovered';
import Player from '@civ-clone/core-player/Player';
import PlayerWorld from '@civ-clone/core-player-world/PlayerWorld';
import { expect } from 'chai';

const map = (game: Game): void => defineLandmarks(game, MAP);

describe('LandmarkDiscovered', (): void => {
  it('should be processed as a player first sees a tile of a landmark, with the landmark and the game', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map),
      given: [Player, Landmark, Game][] = [];

    game.rules.register(
      new LandmarkDiscovered(
        new Effect(
          (player: Player, landmark: Landmark, playing: Game): void => {
            given.push([player, landmark, playing]);
          }
        )
      )
    );

    see(wei, [0, 0]);

    expect(given).eql([]);

    see(wei, [2, 2]);

    expect(given).length(1);
    expect(given[0][0]).equal(wei);
    expect(given[0][1]).equal(landmarkById(game, YELLOW_RIVER.id));
    expect(given[0][2]).equal(game);
  });

  it('should be processed once for a landmark, however much more of it is seen', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map),
      told = listen(game);

    see(wei, [2, 2]);
    see(wei, [1, 2]);
    see(wei, [5, 2], [0, 0]);

    expect(told.map(({ id }) => id)).eql([YELLOW_RIVER.id]);
  });

  it('should be processed once when several of a landmark’s tiles are seen at once', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map),
      told = listen(game);

    see(wei, [0, 5], [1, 5], [1, 2], [2, 2]);

    expect(told.map(({ id }) => id)).eql([QINLING.id, YELLOW_RIVER.id]);
  });

  it('should be processed for each landmark a tile is in, and only those not yet seen', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map),
      told = listen(game);

    see(wei, [3, 2]);

    expect(told.map(({ id }) => id)).eql([
      YELLOW_RIVER.id,
      NORTH_CHINA_PLAIN.id,
    ]);

    // The other tile of both: nothing new.
    see(wei, [4, 2]);

    expect(told).length(2);

    // The river known already, the plain met where they cross.
    const { game: other, shu, see: seeOther } = await setUp(map),
      toldOther = listen(other);

    seeOther(shu, [1, 2]);
    seeOther(shu, [3, 2]);

    expect(toldOther.map(({ id }) => id)).eql([
      YELLOW_RIVER.id,
      NORTH_CHINA_PLAIN.id,
    ]);
  });

  it('should be each player’s own discovery', async (): Promise<void> => {
    const { game, wei, shu, see } = await setUp(map),
      told = listen(game);

    see(wei, [1, 5]);
    see(shu, [0, 5]);
    see(wei, [0, 5]);
    see(shu, [1, 5]);

    expect(told.map(({ id, player }) => [id, player])).eql([
      [QINLING.id, wei],
      [QINLING.id, shu],
    ]);
  });

  it('should be processed for a landmark of one tile', async (): Promise<void> => {
    const { game, wei, see } = await setUp((game: Game): void =>
        defineLandmarks(game, [
          {
            id: 'mount-tai',
            kind: 'mountain',
            tiles: [{ x: 6, y: 1 }],
          },
        ])
      ),
      told = listen(game);

    see(wei, [6, 1]);
    see(wei, [6, 1], [6, 2]);

    expect(told.map(({ id }) => id)).eql(['mount-tai']);
  });

  it('should not be processed for what was seen before the landmark was defined', async (): Promise<void> => {
    const { game, wei, see } = await setUp(),
      told = listen(game);

    see(wei, [1, 2]);
    defineLandmarks(game, [YELLOW_RIVER]);
    see(wei, [2, 2]);

    expect(told).eql([]);
  });

  it('should not be processed in a game with no landmarks, which has no rule for it', async (): Promise<void> => {
    const { game, wei, see } = await setUp(),
      told = listen(game),
      { visibilityChanged } = LANDMARK_RULE_IDS;

    see(wei, [1, 2]);

    expect(told).eql([]);
    expect(game.rules.getById(visibilityChanged)).null;

    // Defining none changes nothing.
    defineLandmarks(game, []);

    expect(game.rules.getById(visibilityChanged)).null;
    expect(
      game.additionalData
        .getByType(Player)
        .some((additionalData) => additionalData.key() === 'landmarks')
    ).false;

    defineLandmarks(game, [YELLOW_RIVER]);
    defineLandmarks(game, [QINLING]);

    expect(game.rules.getById(visibilityChanged)).not.null;
    expect(
      game.rules
        .entries()
        .filter((rule: any): boolean => rule.id() === visibilityChanged)
    ).length(1);
  });

  it('should not be processed for a world the game doesn’t have for the player', async (): Promise<void> => {
    const { game, wei, world, sent } = await setUp(map),
      told = listen(game),
      // One of a host's own, made with the game's rules and never put in the game.
      other = new PlayerWorld(wei, world, game.rules);

    other.register(world.get(1, 2), world.get(2, 2), world.get(0, 5));

    expect(told).eql([]);
    expect(sent(wei)).eql([]);
  });

  it('should not take a place outside the world for one of a landmark’s tiles that has been seen', async (): Promise<void> => {
    // (8, 2) is outside a world 8 wide, which wraps it round to (0, 2).
    const game = newGame((game: Game): void =>
        defineLandmarks(game, [
          {
            id: 'off-the-edge',
            kind: 'sea',
            tiles: [
              { x: 8, y: 2 },
              { x: 7, y: 2 },
            ],
          },
        ])
      ),
      world = await newWorld(game),
      wei = seat(game, world),
      told = listen(game),
      { see } = handles(game);

    see(wei, [0, 2]);

    expect(told).eql([]);

    see(wei, [7, 2]);

    expect(told.map(({ id }) => id)).eql(['off-the-edge']);
  });

  it('should not be processed again as tiles already seen are put into another world of the player’s', async (): Promise<void> => {
    const LAKE = { id: 'lake-tai', kind: 'lake', tiles: [{ x: 1, y: 1 }] },
      { game, wei, world, see } = await setUp((game: Game): void =>
        defineLandmarks(game, [...MAP, LAKE])
      ),
      told = listen(game),
      found = (): string[] => told.map(({ id }) => id);

    see(wei, [1, 1], [2, 2]);

    expect(found()).eql(['lake-tai', YELLOW_RIVER.id]);

    // One of a host's own, never put in the game.
    new PlayerWorld(wei, world, game.rules).register(
      world.get(1, 1),
      world.get(2, 2),
      world.get(1, 2)
    );

    expect(found()).eql(['lake-tai', YELLOW_RIVER.id]);

    // And a second that the game does have for them.
    const second = new PlayerWorld(wei, world, game.rules);

    game.playerWorlds.register(second);
    second.register(world.get(1, 1), world.get(2, 2), world.get(3, 2));

    // Only the plain is new, at (3, 2).
    expect(found()).eql(['lake-tai', YELLOW_RIVER.id, NORTH_CHINA_PLAIN.id]);

    second.register(world.get(0, 5));
    see(wei, [0, 5], [1, 5]);

    expect(found()).eql([
      'lake-tai',
      YELLOW_RIVER.id,
      NORTH_CHINA_PLAIN.id,
      QINLING.id,
    ]);
  });

  it('should not be processed again after a load for a tile another of the player’s worlds already had', async (): Promise<void> => {
    const LAKE = { id: 'lake-tai', kind: 'lake', tiles: [{ x: 1, y: 1 }] },
      define = (game: Game): void => defineLandmarks(game, [...MAP, LAKE]),
      { game, wei, see } = await setUp(define);

    see(wei, [1, 1]);

    let told: ReturnType<typeof listen> = [];

    const loaded = reload(game, (game: Game): void => {
        told = listen(game);
        define(game);
      }),
      first = loaded.game.playerWorlds.getByPlayer(loaded.wei),
      world = (first as any)._world,
      second = new PlayerWorld(loaded.wei, world, loaded.game.rules);

    loaded.game.playerWorlds.register(second);
    // The first thing seen since the load, so what they had found is worked out here: the lake among it.
    second.register(world.get(1, 1));

    expect(told).eql([]);

    second.register(world.get(2, 2));

    expect(told.map(({ id }) => id)).eql([YELLOW_RIVER.id]);
  });

  it('should not be processed for a landmark defined after part of it was seen, whatever was found before', async (): Promise<void> => {
    const { game, wei, see } = await setUp((game: Game): void =>
        defineLandmarks(game, [QINLING])
      ),
      told = listen(game);

    // What they have found is worked out here, before the river is a landmark.
    see(wei, [0, 5], [1, 2]);
    defineLandmarks(game, [YELLOW_RIVER, NORTH_CHINA_PLAIN]);
    see(wei, [2, 2], [3, 2]);

    expect(told.map(({ id }) => id)).eql([QINLING.id, NORTH_CHINA_PLAIN.id]);
  });

  it('should stay switched off, by disabling its rule or by taking it out', async (): Promise<void> => {
    const { visibilityChanged } = LANDMARK_RULE_IDS,
      disabled = await setUp(map),
      disabledTold = listen(disabled.game);

    disabled.game.rules.disableById(visibilityChanged);
    defineLandmarks(disabled.game, [
      {
        id: 'bohai',
        kind: 'sea',
        tiles: [{ x: 7, y: 0 }],
      },
    ]);
    disabled.see(disabled.wei, [1, 2], [7, 0]);

    expect(disabledTold).eql([]);

    const removed = await setUp(map),
      removedTold = listen(removed.game);

    removed.game.rules.unregister(
      removed.game.rules.getById(visibilityChanged)!
    );
    // Neither more landmarks nor a game made to load into from it brings it back.
    defineLandmarks(removed.game, [
      {
        id: 'bohai',
        kind: 'sea',
        tiles: [{ x: 7, y: 0 }],
      },
    ]);

    const into = gameForLoad(removed.game);

    defineLandmarks(into, MAP);
    removed.see(removed.wei, [1, 2], [7, 0]);

    expect(removed.game.rules.getById(visibilityChanged)).null;
    expect(removedTold).eql([]);
    // The data is there all the same.
    expect(removed.sent(removed.wei)).length(2);
  });

  it('should not be processed by a load, nor again afterwards for what was seen before the save', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map);

    see(wei, [1, 2], [3, 2]);

    let told: ReturnType<typeof listen> = [];

    const loaded = reload(game, (game: Game): void => {
      told = listen(game);
      map(game);
    });

    expect(told).eql([]);

    loaded.see(loaded.wei, [2, 2], [4, 2]);

    expect(told).eql([]);

    loaded.see(loaded.wei, [1, 5]);
    loaded.see(loaded.shu, [2, 2]);

    expect(told.map(({ id, player }) => [id, player])).eql([
      [QINLING.id, loaded.wei],
      [YELLOW_RIVER.id, loaded.shu],
    ]);
  });
});
