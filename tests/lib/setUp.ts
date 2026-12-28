import { Landmark, LandmarkDefinition } from '../../Landmark';
import Civilization from '@civ-clone/core-civilization/Civilization';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import { Land } from '@civ-clone/core-terrain/Types';
import LandmarkDiscovered from '../../Rules/LandmarkDiscovered';
import Player from '@civ-clone/core-player/Player';
import PlayerWorld from '@civ-clone/core-player-world/PlayerWorld';
import Terrain from '@civ-clone/core-terrain/Terrain';
import World from '@civ-clone/core-world/World';
import { hydrate } from '@civ-clone/core-save-game/hydrate';
import { registerClasses } from '@civ-clone/core-save-game/registerClasses';
import { save } from '@civ-clone/core-save-game/save';

export class Meadow extends Land {}

export class Wei extends Civilization {}
export class Shu extends Civilization {}

class Meadows extends Generator {
  async generate(): Promise<Terrain[]> {
    return Array.from(
      { length: this.height() * this.width() },
      (): Terrain => new Meadow()
    );
  }
}

/** The size of the world every test is played on. */
export const WIDTH = 8;
export const HEIGHT = 6;

/** What a plugin does to a game as it loads, on a new game and on a load alike. */
export type Install = (game: Game) => void;

/** A game as it is before anything is in it, with what `install` adds. A save can be made of it and loaded into it. */
export const newGame = (install: Install = (): void => {}): Game => {
  const game = new Game();

  install(game);

  game.engine.registerPlugins({ '@civ-clone/core-landmark': 'test' });
  registerClasses(game);
  game.classes.register(...([Meadow, Wei, Shu] as any[]));

  return game;
};

/** A world of meadows for `game`. */
export const newWorld = (game: Game): Promise<World> =>
  new World(new Meadows(HEIGHT, WIDTH), game.rules, game.landMasses).build();

/** A player of `CivilizationType` in `game`, with a world of their own in which nothing has been seen. */
export const seat = (
  game: Game,
  world: World,
  CivilizationType: typeof Civilization = Wei
): Player => {
  const player = new Player(game.rules);

  player.setCivilization(new CivilizationType(game.attributes, game.cityNames));

  game.players.register(player);
  game.playerWorlds.register(new PlayerWorld(player, world, game.rules));

  return player;
};

/** Which landmarks were discovered in a game, in order: each with its player and the game the rule was given. */
export type Told = { id: string; player: Player; game: Game }[];

/** Notes every landmark discovered in `game` from now on. */
export const listen = (game: Game): Told => {
  const told: Told = [];

  game.rules.register(
    new LandmarkDiscovered(
      new Effect((player: Player, landmark: Landmark, playing: Game): void => {
        told.push({ id: landmark.id, player, game: playing });
      })
    )
  );

  return told;
};

/** What a game in play gives its tests to change it with. */
export const handles = (game: Game) => {
  const [wei, shu] = game.players.entries();

  return {
    game,
    wei,
    shu,
    /** `player` sees the tiles at each `[x, y]`, in one go, as a unit that moves does. */
    see: (player: Player, ...places: [number, number][]): void => {
      // Their first, where a test has given them another.
      const [playerWorld] = game.playerWorlds.getBy('player', player);

      playerWorld.register(
        ...places.map(([x, y]) => (playerWorld as any)._world.get(x, y))
      );
    },
    /** What a client is sent as the player's `landmarks`: `undefined` when their data has no such key. */
    sent: (player: Player): any =>
      player.toPlainObject(undefined, game.additionalData).objects[player.id()]
        .landmarks,
  };
};

/** A game of two players (Wei and Shu) on a world of meadows, 8 by 6, with `install` applied, as `newGame`. */
export const setUp = async (install: Install = (): void => {}) => {
  const game = newGame(install),
    world = await newWorld(game);

  seat(game, world, Wei);
  seat(game, world, Shu);

  return { ...handles(game), world };
};

/**
 * `game` saved, and the save loaded into a new game that `install` was applied to, as a host loads one into an engine
 *  whose plugins have just loaded. Returns the loaded game's handles, and the file.
 */
export const reload = (game: Game, install: Install = (): void => {}) => {
  const file = save(game, { name: 'test', createdAt: 0 }),
    loaded = newGame(install);

  hydrate(JSON.parse(JSON.stringify(file)), loaded);

  return { ...handles(loaded), file };
};

/** The Yellow River, along the third row from (1, 2) to (5, 2). */
export const YELLOW_RIVER: LandmarkDefinition = {
  id: 'three-kingdoms-yellow-river',
  kind: 'river',
  tiles: [
    { x: 1, y: 2 },
    { x: 2, y: 2 },
    { x: 3, y: 2 },
    { x: 4, y: 2 },
    { x: 5, y: 2 },
  ],
};

/** The North China Plain, which the river crosses at (3, 2) and (4, 2). */
export const NORTH_CHINA_PLAIN: LandmarkDefinition = {
  id: 'three-kingdoms-north-china-plain',
  kind: 'plain',
  tiles: [
    { x: 3, y: 1 },
    { x: 4, y: 1 },
    { x: 3, y: 2 },
    { x: 4, y: 2 },
    { x: 3, y: 3 },
    { x: 4, y: 3 },
  ],
};

/** The Qinling, far from both. */
export const QINLING: LandmarkDefinition = {
  id: 'three-kingdoms-qinling',
  kind: 'mountain-range',
  tiles: [
    { x: 0, y: 5 },
    { x: 1, y: 5 },
  ],
};

export const MAP: LandmarkDefinition[] = [
  YELLOW_RIVER,
  NORTH_CHINA_PLAIN,
  QINLING,
];

/** What `console.warn` was given while `during` ran. */
export const warnings = (during: () => void): string[] => {
  const original = console.warn,
    warned: string[] = [];

  console.warn = (...args: unknown[]): void => {
    warned.push(args.map(String).join(' '));
  };

  try {
    during();
  } finally {
    console.warn = original;
  }

  return warned;
};

export default setUp;
