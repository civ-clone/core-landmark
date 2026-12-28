# core-landmark

Landmarks for [civ-clone](https://github.com/civ-clone): named parts of the map. A river, a mountain range, a plain, a
plateau, a basin, a sea, a lake, a desert, a forest: anything a map-maker would write a name across. A scenario set in
China in the year 200 has the Yellow River, the Qinling and the North China Plain, and the game can say which of them
a tile belongs to.

This package is the part every such plugin shares. It holds no map's own landmarks, knows no rule set, and has no
names in it: a UI package words each landmark by its id, or by the name it was given in play. It doesn't depend on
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

There is no name in one defined by code. The engine holds no text: see [Wording them](#wording-them).

A game holds each as a `Landmark`, which is the same three things and can't be changed, with whether it is `saved`
and the `name` it was given if it is.

## Two kinds, and which to use

A landmark comes into a game one of two ways, and is one kind or the other for good.

| | Defined by code | Named in play |
| - | - | - |
| With | `defineLandmarks` | `nameLandmarks` |
| For | A map that is the same every time: a scenario's, the Earth's | What is only known once the game is under way: a river of a map made by chance, named from a list as it is found |
| In the save | Nothing of it | All of it |
| After a load | Its owner defines it again, as in a new game | It is there, with nothing defining it |
| Its name | A translation, keyed by its id | The `name` it was given, if any: a translation key or the text itself |
| Changing it | Its owner defines it differently in a newer version, and old saves follow | `extendLandmark`, `renameLandmark`. A save keeps it as it was named |
| Both under one id | It is the one used | It stands down, with a warning |

Use `defineLandmarks` whenever the code can say where the landmark is. Nothing of it is in a save, so a newer version
of the plugin can move, rename or drop it, and a save made before simply follows. Use `nameLandmarks` only for what
code can't say again on a load.

Everything else is the same for both: what a tile is in, the fog, what a player is sent, and `LandmarkDiscovered`.
They share their ids, too, so a plugin that names landmarks in play puts its own name first as any other does
(`river-namer-river-12`). Where the two do meet on an id, the one defined by code is the game's: see
[When code defines what a save has named](#when-code-defines-what-a-save-has-named).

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
export const defineMap = (game: Game): void =>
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
A different landmark under an id that another defined by code has is refused.

An id or a kind can't be a name every object answers to (`constructor`), so that a lookup by it finds only what was
put there.

Landmarks are each game's own. A second game in the same process starts with none, and so does a game made to load a
save into (core-save-game's `gameForLoad`), although it shares the first game's rules and data keys.

### Nothing of these is saved

A landmark defined this way is no part of a save. Whatever defines them does so again in a loaded game, as it did in
the new one: a scenario's landmarks are part of the scenario, and are the same every time.

## Naming them in play

```ts
import {
  extendLandmark,
  nameLandmarks,
  registerLandmarks,
  renameLandmark,
} from '@civ-clone/core-landmark';

// As the plugin loads into a game, before a save is read: it has nothing to name yet, and a save may have some.
registerLandmarks(game);

// Later, in play: a river has been found, and a name chosen for it.
nameLandmarks(game, [
  {
    id: 'river-namer-river-12',
    kind: 'river',
    tiles: [
      { x: 14, y: 9 },
      { x: 14, y: 10 },
    ],
    name: 'RiverNamer.names.amber', // or 'Amber River'
  },
]);

// More of it comes into view.
extendLandmark(game, 'river-namer-river-12', [{ x: 15, y: 10 }]);

// And somebody thinks better of the name. `null` takes it away.
renameLandmark(game, 'river-namer-river-12', 'Old Amber River');
```

`nameLandmarks(game, definitions, size?)` takes what `defineLandmarks` takes, each with a `name` if it has one, and
checks it the same way, size included: everything wrong is said at once in a `LandmarkError`, and none is named. One
the game has already named, exactly as it is, name included, is passed over. An id the game has for any other
landmark is refused: for one it has named, the error points at `extendLandmark` and `renameLandmark`.

- **`name`** is the choice that was made, which is why it is saved: either a translation key or the text itself, as
  whatever chose it likes. A host tries it as a key and shows it as it is when nothing answers to it. It is text of
  at least one character with no space before or after it, and is otherwise not looked at. A landmark with no `name`
  is worded by its id, as one defined by code is.
- **`extendLandmark(game, id, tiles, size?)`** adds the tiles the landmark doesn't have. Tiles are never taken away.
- **`renameLandmark(game, id, name | null)`** changes the name or removes it.
- Both are for a landmark named in play alone, and throw a `LandmarkError` for one defined by code or an id the game
  doesn't have. They are the only way to change one: a record (`SavedLandmark`) can be read and not written.
- **`registerLandmarks(game)`** makes a game able to load a save that has such landmarks, by registering their
  record's class with `game.classes`. `defineLandmarks` and `nameLandmarks` do it themselves, so it is for a plugin
  with nothing to define or name as it loads. A save with named landmarks, loaded into a game where none of the three
  has been called, is refused by core-save-game (`Unknown entity type 'SavedLandmark'`).

Naming a landmark tells nobody: `LandmarkDiscovered` is not processed for a player who had already seen one of its
tiles when it was named or grew. That includes the tile whose sighting set the naming off, whether the namer's own
`VisibilityChanged` rule runs before this package's or after it. So both say who those players are, for whatever
names a landmark to tell them itself:

```ts
// For each landmark it named, in the order given: the players who had already seen one of its tiles.
const found: { id: string; players: Player[] }[] = nameLandmarks(game, [river]);

// The players who found it by its growing: who had seen a tile it came to, and none it already had.
const finders: Player[] = extendLandmark(game, river.id, [{ x: 15, y: 10 }]);
```

A player who comes to it afterwards discovers it as they would any other, by `LandmarkDiscovered`.

A `Landmark` you hold of one named in play is as it was when you were given it: growing or renaming it makes a new
one, so ask again (`landmarkById`) for how it is now.

### The save

Named landmarks are kept in a registry of the game's own, the extension `core-landmark:saved-landmarks`
(`game.extension(savedLandmarks)`), which [core-save-game](https://github.com/civ-clone/core-save-game) saves and
loads with the rest. One record:

```json
{
  "id": "SavedLandmark-1",
  "type": "SavedLandmark",
  "keys": ["id"],
  "state": {
    "_landmark": "river-namer-river-12",
    "_kind": "river",
    "_name": "Old Amber River",
    "_tiles": [14, 9, 14, 10, 15, 10]
  }
}
```

`_tiles` is each tile's `x` and then its `y`, one after another.

- A game that has named none saves exactly as it did before: no record, and no mention of the extension. So a save
  of a game with only landmarks defined by code still loads where this package isn't.
- A save made before landmarks could be saved (0.1.0) loads as it always did.
- A save with records needs this package loaded to load at all, and a core-save-game that saves extensions:
  0.1.26 or later, with core-game 0.1.20 or later. An older one writes none of it, without a word.
- A loaded record is looked at as it is put back, and the load fails with a `LandmarkError` if it isn't a landmark
  at all (a save that has been tampered with). One the game already has a record of is passed over, so the same save
  loaded twice into one game is the same as once.
- A record is the engine's: it has all of the landmark's tiles, and none of it is among what any client is sent.

### When code defines what a save has named

A newer version of a plugin may define, in code, a landmark under an id that an older version named in play, and
saves made with the older one still have its record. Such a save loads, whichever comes first, the definition or the
save:

- **The one defined by code is the game's.** `landmarks`, `landmarksAt`, every player's data and `LandmarkDiscovered`
  go by it. A player who had seen any tile of either when the two met has found it, and is not told of it again.
- **The one named in play stands down.** It is left out of the game's landmarks and of what anyone is sent, and it
  can't be grown or renamed meanwhile.
- **It is said, once for each id:** a `console.warn` that starts `core-landmark:`, and the id given to `game.engine`
  as the event `landmark:saved-landmark-shadowed` (`LANDMARK_SHADOWED_EVENT`).
- **Its record stays in the save,** unused, and is in the next save too. In a game where nothing defines that id
  (the plugin is rolled back, say) it is a landmark again, as it was.

Only that order of things is let by. Naming, in play, an id that code has already defined is a mistake in whatever
names it, and `nameLandmarks` refuses it.

### Reading them, in the engine

```ts
import { landmarkById, landmarks, landmarksAt } from '@civ-clone/core-landmark';

landmarks(game); // all of them: those defined by code in that order, then those named in play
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
  name?: string; // of one named in play that was given a name: a translation key, or the text itself
};
```

So a player who has seen two tiles of the Yellow River is sent a river of two tiles, and one who has seen none of the
Qinling is sent nothing of it. A tile appears as soon as it is seen. Seen means in the player's world
(core-player-world's `PlayerWorld`), which a tile is from the moment the player first sees it and stays. A
landmark's name is known to whoever has seen any of it, and where one named in play grows or is renamed, each player
has the change for the tiles they have seen, and nothing of the rest.

It reads the game the player is in, and the worlds that game has for them. Both can be given instead, as
`playerLandmarksOf(player, { game, seen })`:

- `game` is the game to read, where you hold the right one.
- `seen` is what the player has seen, for a host that shows a player something other than their own world
  (web-renderer shows an observer several players' worlds as one): a `PlayerWorld`, several, or anything with a
  `forEach` over tiles that each say where they are (`x()` and `y()`).

Each player's data has this as its `landmarks` key (an `AdditionalData` on `Player`, registered with
`game.additionalData`), from the first landmark defined or named in the game, or loaded into it from a save. A game
that never had one has no such key. One made to load into from a game that had landmarks shares that game's keys, so it has the key from the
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
its own translations as `Landmarks.<id>.name`. A landmark named in play that has a `name` is worded by that instead:
try it as a translation key, and show it as it is if nothing answers to it.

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
kept for as long as the game is in memory, and is worked out from their worlds the first time it is wanted in a
game, new or loaded. A landmark that comes to tiles a player has already seen, by being defined, named or grown, is
found by them there and then. So:

- it is processed once for each player and landmark, however many of the landmark's tiles come into view together,
  and however many worlds the tiles are then put into;
- a tile in several landmarks is a discovery of each the player hadn't found;
- loading a save processes none, and what was seen before the save isn't discovered again afterwards;
- a landmark defined or named after a player has already seen some of it is never discovered by them, though their
  `landmarks` data has it at once. Define landmarks before anyone explores, and see
  [Naming them in play](#naming-them-in-play) for those that can't be.

The `Landmark` it is given has all of its tiles, so send the player its id and no more.

It relies on two things a rule set already does (civ1-player's does): a player is in the game (`game.players`), and
their world is in it (`game.playerWorlds`), before the world is filled. Only a tile in a world the game has
for the player counts. Tiles put into a world that isn't in the game are discoveries nobody is told of, whether it
is put in later or is a host's own and never is.

The rule that does this is `core-landmark:player/visibility-changed/landmarks` (`LANDMARK_RULE_IDS.visibilityChanged`), registered as
the first landmark is defined or named in a game, or loaded into it from a save. To switch it off, `game.rules.disableById(…)` it, or take it out
(`game.rules.unregister(game.rules.getById(…))`): either stays as it is however many more landmarks are defined, in
that game and in any made to load into from it. The players' `landmarks` data doesn't depend on it. It names no game:
it finds the game the player is in each time, as a game made to load into shares the rules
of the game it was made from.

## Changed in 0.1.1

- **A landmark named in play is kept in the save**: `nameLandmarks`, `extendLandmark`, `renameLandmark`,
  `registerLandmarks`. What a player is sent has a `name` for one that was given one.
- **`LandmarkDiscovered` is no longer processed for a landmark defined on a tile the player has already seen**, in
  whatever order the rules for that tile run. In 0.1.0, a landmark defined from inside a `VisibilityChanged` rule
  that ran before this package's was announced to the player who had just seen the tile, and one defined from a rule
  that ran after it was not.
- A `Landmark` has `name` and `saved`. Neither is listed among its own keys, so one still compares with its
  `{ id, kind, tiles }`.

## What isn't done

- **A namer** for random maps. Nothing here finds the rivers and ranges of a map made by chance, or has a list of
  names to give them: `nameLandmarks` only makes it possible, by keeping what such a plugin decides.
- **Names.** There is no text here at all, in any language. A `name` given in play is kept and passed on, and never
  read.
- **Drawing.** Where a label goes, and how a river's differs from a sea's, is a UI package's.
- **Anything a landmark does.** It has no effect on yields, movement or combat. A rule that wants one reads
  `landmarksAt`.
- **Finding them on a map.** Nothing here works out where a river runs from the terrain: the tiles are listed by
  whoever defines the landmark.
- **Removing** a landmark, of either kind, or taking tiles from one. One defined by code can't be changed in a game
  either; one named in play can grow and be renamed.
- **Turning one kind into the other.**
- **More than one map** in a game: see [Fog](#fog).

## What's in it

| Export | What it is |
| - | - |
| `LandmarkDefinition`, `NamedLandmarkDefinition`, `LandmarkTile` | The description, as plain data; the same with the `name` one named in play may have; and a tile's place |
| `Landmark` | A landmark as a game holds it: `id`, `kind`, `tiles`, `name`, `saved`, `has(x, y)`, `is(definition)`, `definition()`. It can't be changed, and has nothing else to it. A game makes its own: making one yourself checks nothing and puts it in no game |
| `defineLandmarks(game, definitions, { width, height }?)`, `LandmarkSize` | Defines landmarks in a game, checked first: with a size, every tile must be inside it |
| `nameLandmarks(game, definitions, { width, height }?)`, `LandmarkFinders` | Names landmarks in play, checked first: these are saved with the game. Returns, for each it named, the players who had already seen it |
| `extendLandmark(game, id, tiles, { width, height }?)`, `renameLandmark(game, id, name \| null)` | Adds tiles to a landmark named in play, returning the players who found it by that, and changes or removes its name |
| `registerLandmarks(game)` | Makes a game able to load a save with named landmarks, where nothing is defined or named as the plugin loads |
| `savedLandmarks`, `SavedLandmark`, `SavedLandmarkRegistry`, `SavedLandmarkWatch` | The extension a game keeps its named landmarks as (`game.extension(savedLandmarks)`), a record of one, and the registry of them |
| `landmarks(game)`, `landmarkById(game, id)`, `landmarksAt(game, tile \| { x, y })` | A game's landmarks of both kinds, all of each: for the engine |
| `playerLandmarksOf(player, { game?, seen? }?)`, `PlayerLandmarkData`, `PlayerLandmarkOptions`, `SeenTiles`, `getAdditionalData(game)` | What a player may know, which is what their client is sent, and the `AdditionalData` that sends it |
| `LandmarkDiscovered` | The rule processed as a player first sees a landmark, with the player, the landmark and the game |
| `LANDMARK_SHADOWED_EVENT` | The event `game.engine` is given, with the id, as a landmark named in play stands down for one defined by code: `landmark:saved-landmark-shadowed` |
| `LANDMARK_RULE_IDS` | The id of the rule that notices, as `visibilityChanged`: `core-landmark:player/visibility-changed/landmarks` |
| `checkDefinitions(definitions, { known?, width?, height?, named? })`, `assertDefinitions(…)`, `LandmarkError`, `LandmarkCheckOptions` | What is wrong with some definitions, with no game needed: for a plugin's own tests. `checkDefinitions` never throws |
| `LANDMARK_ID`, `LANDMARK_KIND` | What an id and a kind must look like: `^[a-z0-9]+(-[a-z0-9]+)*$` |

## Development

```sh
pnpm install --ignore-scripts
npm run build
npm test
```

The compiled `.js`, `.d.ts` and `.js.map` are committed, and CI fails when they are stale.
