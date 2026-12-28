# core-landmark

Landmarks for [civ-clone](https://github.com/civ-clone): named parts of the map. A river, a mountain range, a plain, a
plateau, a basin, a sea, a lake, a desert, a forest: anything a map-maker would write a name across. A scenario set in
China in the year 200 has the Yellow River, the Qinling and the North China Plain, and the game can say which of them
a tile belongs to.

This package is the part every such plugin shares. It holds no map's own landmarks, knows no rule set, and has no
names in it: a UI package words each landmark by its id. It doesn't depend on
[core-scenario](https://github.com/civ-clone/core-scenario) or
[core-objective](https://github.com/civ-clone/core-objective), nor they on it.

## What a landmark is

Plain data, with three parts:

```ts
type LandmarkDefinition = {
  id: string; // 'three-kingdoms-yellow-river'
  kind: string; // 'river'
  tiles: { x: number; y: number }[]; // the tiles it covers
};
```

- **`id`** is what it is known by, and what its name is worded from. Lower-case words and digits joined by single
  hyphens, and nothing else. Two landmarks in a game can't share an id, so put your plugin's name first, with a
  hyphen (`three-kingdoms-yellow-river`). It has no `.`, `:` or `/` in it, as it is one part of a translation key,
  where a `.` parts the key and a `:` names a namespace (i18next's).
- **`kind`** says what sort of thing it is: `river`, `mountain-range`, `plain`, `plateau`, `basin`, `sea`, `lake`,
  `desert`, `forest`, or a word of your own, written as an id is (`my-plugin-wall`). It is a word and nothing more: a UI might draw a river's name along it and a
  plain's across it. It names no terrain and no terrain feature. A river is a terrain in some rule sets and a feature
  of a tile in others, and nothing here asks what is on the tiles: a "river" of meadows is a landmark like any other.
- **`tiles`** are the tiles it covers, at least one, each by its column and row counted from nought. A tile may be in
  several landmarks: the tiles where the Yellow River crosses the North China Plain are in both.

There is no name. The engine holds no text: see [Wording them](#wording-them).

A game holds each as a `Landmark`, which is the same three things and can't be changed.

## Defining them

```ts
import { LandmarkDefinition, defineLandmarks } from '@civ-clone/core-landmark';
import Game from '@civ-clone/core-game/Game';

const LANDMARKS: LandmarkDefinition[] = [
  {
    id: 'three-kingdoms-yellow-river',
    kind: 'river',
    tiles: [
      { x: 30, y: 14 },
      { x: 31, y: 14 },
      { x: 32, y: 13 },
      // …
    ],
  },
  {
    id: 'three-kingdoms-north-china-plain',
    kind: 'plain',
    tiles: [
      { x: 32, y: 13 },
      { x: 33, y: 13 },
      // …
    ],
  },
  {
    id: 'three-kingdoms-qinling',
    kind: 'mountain-range',
    tiles: [
      { x: 20, y: 18 },
      { x: 21, y: 18 },
    ],
  },
];

// As the plugin loads into a game: a new game and a loaded one alike. The size is the scenario's own map's, so
//  that a tile outside it is refused here.
export const registerLandmarks = (game: Game): void =>
  defineLandmarks(game, LANDMARKS, { width: 60, height: 40 });
```

`defineLandmarks(game, definitions, size?)` takes them as a list. It checks them first, and throws a `LandmarkError` that says everything wrong with them, with none of
them defined.

Whether a tile is inside the world is asked only when the size of the world is known, and a game has no world of its
own to ask. So:

- Given a size, `defineLandmarks(game, LANDMARKS, { width: 60, height: 40 })`, every tile must be inside a world of
  that size. A scenario knows the size of its own map, so this is the form to use as a plugin loads. Only the
  `width` and the `height` of what is given are read, and a size without both, as whole numbers above nought, is
  refused: it is never taken for no size.
- Given none, the size is that of the world of a player in the game (`game.playerWorlds`), if any player has one by
  then: so not as a plugin loads, and only for landmarks defined once players are seated.
- With neither, the tiles are held to nothing. A tile outside the world is taken, and is simply never seen by anyone.

Defining a landmark the game already has, exactly as it is (the same id, kind and tiles, in any order), does nothing,
and the landmark isn't checked again: not against the world's size either, so the same call is always safe to make
again, whatever is known of the world by then. A size that is given is still looked at, and refused if it isn't one.
A different landmark under an id that is taken is refused.

An id or a kind can't be a name every object answers to (`constructor`), so that a lookup by it finds only what was
put there.

Landmarks are each game's own. A second game in the same process starts with none, and so does a game made to load a
save into (core-save-game's `gameForLoad`), although it shares the first game's rules and data keys.

### Nothing is saved

A landmark is no part of a save. Whatever defines them does so again in a loaded game, as it did in the new one: a
scenario's landmarks are part of the scenario, and are the same every time.

This is why there are no generated names for random maps yet. Naming the rivers and ranges of a map that was made by
chance would mean remembering what each was called, which would have to be saved, and I have left that out for now.

### Reading them, in the engine

```ts
import { landmarkById, landmarks, landmarksAt } from '@civ-clone/core-landmark';

landmarks(game); // all of them, in the order they were defined
landmarkById(game, 'three-kingdoms-qinling'); // or null
landmarksAt(game, tile); // those a tile is in: a `Tile`, or `{ x, y }`
```

These give all of each landmark, whoever has seen it. They are for rules and for the engine's own use (a city founded
on the Yellow River, a battle in the Qinling), and what they give must never be sent to a player as it is.

## Fog

A player learns nothing of a landmark from tiles they haven't seen: not its id, not its kind, not that it exists, and
not how far it runs.

`playerLandmarksOf(player, options?)` gives what a player may know, as plain data: each landmark with at least one
tile they have seen, with its id, its kind and only the tiles of it they have seen.

```ts
type PlayerLandmarkData = {
  id: string;
  kind: string;
  tiles: { x: number; y: number }[]; // the seen ones, in the order they were defined
};
```

So a player who has seen two tiles of the Yellow River is sent a river of two tiles, and one who has seen none of the
Qinling is sent nothing of it. A tile appears as soon as it is seen. Seen means in the player's world
(core-player-world's `PlayerWorld`), which a tile is from the moment the player first sees it and stays: a landmark
doesn't change, so there is nothing about it to go out of date under the fog.

It reads the game the player is in, and the worlds that game has for them. Both can be given instead, as
`playerLandmarksOf(player, { game, seen })`:

- `game` is the game to read, where you hold the right one.
- `seen` is what the player has seen, for a host that shows a player something other than their own world
  (web-renderer shows an observer several players' worlds as one): a `PlayerWorld`, several, or anything with a
  `forEach` over tiles that each say where they are (`x()` and `y()`).

Each player's data has this as its `landmarks` key (an `AdditionalData` on `Player`, registered with
`game.additionalData`), from the first landmark defined in the game. A game in which nothing was ever defined has no
such key. One made to load into from a game that had landmarks shares that game's keys, so it has the key from the
start, empty until its own landmarks are defined. A player's data holds what that player has seen and nobody
else's.

The key is on every `Player`, a rival's included, and a rival's holds what the rival has seen. So a host must not
send one player another's `Player` with its additional data: web-renderer sends a stand-in for a player who isn't
the client's own, with none of it.

`getAdditionalData(game)` makes another such `AdditionalData`, for a host that keeps its keys somewhere else. It
reads `game` for the players in it, and for any other player the game they are in, so a player of a game made to
load into from `game` gets their own game's. It holds `game` weakly.

One world for each player is what is expected. A player with several in a game has seen a tile that is in any of
them, and all are taken to be of the same map.

## Wording them

A landmark's name is a translation, keyed by its id. I suggest the plugin that defines a landmark carries its name in
its own translations as `Landmarks.<id>.name`:

```json
{
  "Landmarks": {
    "three-kingdoms-yellow-river": { "name": "Yellow River" },
    "three-kingdoms-north-china-plain": { "name": "North China Plain" },
    "three-kingdoms-qinling": { "name": "Qinling" }
  }
}
```

An id is words and hyphens, so it is always one part of the key, and means nothing else to whatever looks it up. How a name is fitted into a sentence ("the Yellow
River") is the translation's business, and a kind can be worded the same way by whatever draws it.

## Finding one

`LandmarkDiscovered` is a rule, processed the first time a player sees any tile of a landmark, with the player, the
`Landmark` and the game:

```ts
import { LandmarkDiscovered } from '@civ-clone/core-landmark';
import Effect from '@civ-clone/core-rule/Effect';

game.rules.register(
  new LandmarkDiscovered(
    new Effect((player, landmark, game) => {
      // Tell the player's client, by the landmark's id.
    })
  )
);
```

Nothing is saved to say who has found what. core-player-world processes `VisibilityChanged` as a tile is added to a
player's world, and a landmark at that tile is a discovery if the player hadn't found it. What a player has found is
kept for as long as the game is in memory, and is worked out from their worlds whenever it isn't known: the first
time it is wanted in a game, new or loaded, and again after more landmarks are defined. So:

- it is processed once for each player and landmark, however many of the landmark's tiles come into view together,
  and however many worlds the tiles are then put into;
- a tile in several landmarks is a discovery of each the player hadn't found;
- loading a save processes none, and what was seen before the save isn't discovered again afterwards;
- a landmark defined after a player has already seen some of it is never discovered by them, though their
  `landmarks` data has it at once. Define landmarks before anyone explores.

The `Landmark` it is given has all of its tiles, so send the player its id and no more.

It relies on two things a rule set already does (civ1-player's does): a player is in the game (`game.players`), and
their world is in it (`game.playerWorlds`), before the world is filled. Only a tile in a world the game has
for the player counts. Tiles put into a world that isn't in the game are discoveries nobody is told of, whether it
is put in later or is a host's own and never is.

The rule that does this is `core-landmark:player/visibility-changed/landmarks` (`LANDMARK_RULE_IDS.visibilityChanged`), registered as
the first landmark is defined in a game. To switch it off, `game.rules.disableById(…)` it, or take it out
(`game.rules.unregister(game.rules.getById(…))`): either stays as it is however many more landmarks are defined, in
that game and in any made to load into from it. The players' `landmarks` data doesn't depend on it. It names no game:
it finds the game the player is in each time, as a game made to load into shares the rules
of the game it was made from.

## What isn't done

- **Generated names** for random maps: see [Nothing is saved](#nothing-is-saved).
- **Names.** There is no text here at all, in any language.
- **Drawing.** Where a label goes, and how a river's differs from a sea's, is a UI package's.
- **Anything a landmark does.** It has no effect on yields, movement or combat. A rule that wants one reads
  `landmarksAt`.
- **Finding them on a map.** Nothing here works out where a river runs from the terrain: the tiles are listed by
  whoever defines the landmark.
- **Changing or removing** a landmark once it is defined in a game: there is no way to take one out.
- **More than one map** in a game: see [Fog](#fog).

## What's in it

| Export | What it is |
| - | - |
| `LandmarkDefinition`, `LandmarkTile` | The description, as plain data, and a tile's place |
| `Landmark` | A landmark as a game holds it: `id`, `kind`, `tiles`, `has(x, y)`, `is(definition)`, `definition()`. It can't be changed, and has nothing else to it. A game makes its own: making one yourself checks nothing and puts it in no game |
| `defineLandmarks(game, definitions, { width, height }?)`, `LandmarkSize` | Defines landmarks in a game, checked first: with a size, every tile must be inside it |
| `landmarks(game)`, `landmarkById(game, id)`, `landmarksAt(game, tile \| { x, y })` | What is defined, all of it: for the engine |
| `playerLandmarksOf(player, { game?, seen? }?)`, `PlayerLandmarkData`, `PlayerLandmarkOptions`, `SeenTiles`, `getAdditionalData(game)` | What a player may know, which is what their client is sent, and the `AdditionalData` that sends it |
| `LandmarkDiscovered` | The rule processed as a player first sees a landmark, with the player, the landmark and the game |
| `LANDMARK_RULE_IDS` | The id of the rule that notices, as `visibilityChanged`: `core-landmark:player/visibility-changed/landmarks` |
| `checkDefinitions(definitions, { known?, width?, height? })`, `assertDefinitions(…)`, `LandmarkError`, `LandmarkCheckOptions` | What is wrong with some definitions, with no game needed: for a plugin's own tests. `checkDefinitions` never throws |
| `LANDMARK_ID`, `LANDMARK_KIND` | What an id and a kind must look like: `^[a-z0-9]+(-[a-z0-9]+)*$` |

## Development

```sh
pnpm install --ignore-scripts
npm run build
npm test
```

The compiled `.js`, `.d.ts` and `.js.map` are committed, and CI fails when they are stale.
