import {
  defineLandmarks,
  getAdditionalData,
  playerLandmarksOf,
} from '../landmarks';
import setUp, {
  MAP,
  NORTH_CHINA_PLAIN,
  QINLING,
  YELLOW_RIVER,
  newGame,
  newWorld,
  seat,
  handles,
} from './lib/setUp';
import Game from '@civ-clone/core-game/Game';
import Player from '@civ-clone/core-player/Player';
import { expect } from 'chai';

const map = (game: Game): void => defineLandmarks(game, MAP);

describe('what a player knows of the landmarks', (): void => {
  it('should be nothing while they have seen none of any landmark’s tiles', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map);

    expect(playerLandmarksOf(wei, { game })).eql([]);

    // Tiles beside every landmark, and in none.
    see(wei, [0, 0], [0, 2], [6, 2], [2, 1], [2, 5], [5, 3]);

    expect(playerLandmarksOf(wei, { game })).eql([]);
    expect(JSON.stringify(playerLandmarksOf(wei, { game }))).not.contain(
      'river'
    );
  });

  it('should be only the tiles they have seen of a landmark they have seen part of', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map);

    see(wei, [2, 2], [1, 2], [0, 2]);

    expect(playerLandmarksOf(wei, { game })).eql([
      {
        id: YELLOW_RIVER.id,
        kind: 'river',
        // In the order the river was defined, and not the order they were seen in.
        tiles: [
          { x: 1, y: 2 },
          { x: 2, y: 2 },
        ],
      },
    ]);

    // Neither the plain nor the mountains, nor a word of them.
    const sent = JSON.stringify(playerLandmarksOf(wei, { game }));

    expect(sent).not.contain('plain');
    expect(sent).not.contain('qinling');
    expect(sent).not.contain('mountain');
  });

  it('should gain a tile as it is seen, and a landmark as its first tile is', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map),
      tilesOf = (id: string) =>
        playerLandmarksOf(wei, { game }).find((landmark) => landmark.id === id)
          ?.tiles;

    see(wei, [1, 2]);

    expect(tilesOf(YELLOW_RIVER.id)).eql([{ x: 1, y: 2 }]);
    expect(tilesOf(NORTH_CHINA_PLAIN.id)).undefined;

    // Where the river meets the plain: a tile of each.
    see(wei, [3, 2]);

    expect(tilesOf(YELLOW_RIVER.id)).eql([
      { x: 1, y: 2 },
      { x: 3, y: 2 },
    ]);
    expect(tilesOf(NORTH_CHINA_PLAIN.id)).eql([{ x: 3, y: 2 }]);
    expect(tilesOf(QINLING.id)).undefined;

    see(wei, [0, 5], [1, 5], [3, 1]);

    expect(playerLandmarksOf(wei, { game })).eql([
      {
        id: YELLOW_RIVER.id,
        kind: 'river',
        tiles: [
          { x: 1, y: 2 },
          { x: 3, y: 2 },
        ],
      },
      {
        id: NORTH_CHINA_PLAIN.id,
        kind: 'plain',
        tiles: [
          { x: 3, y: 1 },
          { x: 3, y: 2 },
        ],
      },
      { id: QINLING.id, kind: 'mountain-range', tiles: QINLING.tiles },
    ]);
  });

  it('should be all of a landmark once all of it is seen, and never more', async (): Promise<void> => {
    const { game, wei, see, world } = await setUp(map);

    see(
      wei,
      ...world.entries().map((tile): [number, number] => [tile.x(), tile.y()])
    );

    expect(playerLandmarksOf(wei, { game })).eql(MAP);
  });

  it('should be their own, whatever another player has seen', async (): Promise<void> => {
    const { game, wei, shu, see } = await setUp(map);

    see(shu, [0, 5], [3, 2]);
    see(wei, [5, 2]);

    expect(playerLandmarksOf(wei, { game })).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 5, y: 2 }] },
    ]);
    expect(playerLandmarksOf(shu, { game }).map(({ id }) => id)).eql(
      MAP.map(({ id }) => id)
    );
    expect(playerLandmarksOf(shu, { game })[0].tiles).eql([{ x: 3, y: 2 }]);
  });

  it('should find the game a player is in when given none, and be nothing for a player in none', async (): Promise<void> => {
    const { wei, see } = await setUp(map);

    see(wei, [1, 5]);

    expect(playerLandmarksOf(wei)).eql([
      { id: QINLING.id, kind: 'mountain-range', tiles: [{ x: 1, y: 5 }] },
    ]);
    expect(playerLandmarksOf(new Player())).eql([]);
    // No options, and options with nothing in them, are the same thing.
    [
      null,
      undefined,
      {},
      { game: null },
      { game: undefined, seen: null },
    ].forEach((options): void => {
      expect(playerLandmarksOf(wei, options)).eql(playerLandmarksOf(wei));
    });
  });

  it('should be plain data of the caller’s own', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map);

    see(wei, [1, 5]);

    const first = playerLandmarksOf(wei, { game });

    first[0].tiles[0].x = 7;
    first[0].tiles.push({ x: 0, y: 5 });
    first.pop();

    expect(playerLandmarksOf(wei, { game })).eql([
      { id: QINLING.id, kind: 'mountain-range', tiles: [{ x: 1, y: 5 }] },
    ]);
    expect(JSON.parse(JSON.stringify(playerLandmarksOf(wei, { game })))).eql(
      playerLandmarksOf(wei, { game })
    );
  });

  it('should not take a place outside the world for a tile inside it that has been seen', async (): Promise<void> => {
    // Defined before anyone has a world, so nothing says these are outside one of 8 by 6. A player's world finds a
    //  tile by `y * width + x`, by which (8, 0) is (0, 1) and (0, 6) is past the end.
    const game = newGame((game: Game): void =>
        defineLandmarks(game, [
          { id: 'off-the-edge', kind: 'sea', tiles: [{ x: 8, y: 0 }] },
          { id: 'below-the-edge', kind: 'sea', tiles: [{ x: 0, y: 6 }] },
          {
            id: 'half-off',
            kind: 'sea',
            tiles: [
              { x: 15, y: 1 },
              { x: 7, y: 2 },
            ],
          },
        ])
      ),
      world = await newWorld(game),
      wei = seat(game, world),
      { see } = handles(game);

    see(wei, [0, 1], [0, 0], [7, 2]);

    expect(playerLandmarksOf(wei, { game })).eql([
      { id: 'half-off', kind: 'sea', tiles: [{ x: 7, y: 2 }] },
    ]);
  });
});

describe('what a player knows, read from a world a host gives', (): void => {
  it('should go by that world in place of the player’s own', async (): Promise<void> => {
    const { game, wei, shu, see } = await setUp(map),
      worldOf = (player: Player) => game.playerWorlds.getByPlayer(player);

    see(wei, [1, 2]);
    see(shu, [2, 2], [0, 5]);

    expect(playerLandmarksOf(wei, { game, seen: worldOf(shu) })).eql(
      playerLandmarksOf(shu, { game })
    );
    expect(playerLandmarksOf(wei, { game: null, seen: worldOf(shu) })).eql(
      playerLandmarksOf(shu, { game })
    );

    // Several as one, as an observer of both is shown.
    expect(
      playerLandmarksOf(wei, { game, seen: [worldOf(wei), worldOf(shu)] })
    ).eql([
      {
        id: YELLOW_RIVER.id,
        kind: 'river',
        tiles: [
          { x: 1, y: 2 },
          { x: 2, y: 2 },
        ],
      },
      { id: QINLING.id, kind: 'mountain-range', tiles: [{ x: 0, y: 5 }] },
    ]);
    expect(playerLandmarksOf(wei, { game, seen: [] })).eql([]);

    // Anything that can be walked through and says where each tile is.
    const merged = {
      forEach: (iterator: (tile: { x(): number; y(): number }) => void) =>
        [
          [5, 2],
          [7, 0],
        ].forEach(([x, y]) => iterator({ x: () => x, y: () => y })),
    };

    expect(playerLandmarksOf(wei, { game, seen: merged })).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 5, y: 2 }] },
    ]);
    // And the player's own is as it was.
    expect(playerLandmarksOf(wei, { game })).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 1, y: 2 }] },
    ]);
  });
});

describe('a player’s `landmarks` data', (): void => {
  it('should be what they have seen, among their own data, once landmarks are defined', async (): Promise<void> => {
    const { game, wei, shu, see, sent } = await setUp(map);

    expect(sent(wei)).eql([]);

    see(wei, [2, 2], [3, 3]);

    expect(sent(wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 2, y: 2 }] },
      { id: NORTH_CHINA_PLAIN.id, kind: 'plain', tiles: [{ x: 3, y: 3 }] },
    ]);
    expect(sent(wei)).eql(playerLandmarksOf(wei, { game }));
    expect(sent(shu)).eql([]);

    expect(
      game.additionalData
        .getByType(Player)
        .filter((additionalData) => additionalData.key() === 'landmarks')
    ).length(1);
  });

  it('should not be there in a game that has defined none', async (): Promise<void> => {
    const { game, wei, see, sent } = await setUp();

    see(wei, [2, 2]);

    expect(sent(wei)).undefined;
    expect(
      'landmarks' in
        wei.toPlainObject(undefined, game.additionalData).objects[wei.id()]
    ).false;

    // And is from the first definition on, even for tiles seen before it.
    defineLandmarks(game, [YELLOW_RIVER]);
    defineLandmarks(game, [QINLING]);

    expect(sent(wei)).eql([
      { id: YELLOW_RIVER.id, kind: 'river', tiles: [{ x: 2, y: 2 }] },
    ]);
    expect(
      game.additionalData
        .getByType(Player)
        .filter((additionalData) => additionalData.key() === 'landmarks')
    ).length(1);
  });

  it('should be offered to a host that keeps its keys elsewhere', async (): Promise<void> => {
    const { game, wei, see } = await setUp(map),
      [additionalData] = getAdditionalData(game);

    see(wei, [1, 5]);

    expect(additionalData.key()).equal('landmarks');
    expect(additionalData.type()).equal(Player);
    expect(additionalData.data(wei)).eql(playerLandmarksOf(wei, { game }));
  });
});
