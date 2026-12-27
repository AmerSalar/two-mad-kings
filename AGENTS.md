# Two Mad Kings: guide for AI agents

Read this before you change anything. The game is a static site (GitHub Pages): no backend, no build step.

## 1. Rules that are LOCKED

These come from the owner. **Ask the owner before you change, remove or "improve" any of them.** If one causes a problem, solve it with numbers, or report it.

**Name and technology**
- The game is called exactly "Two Mad Kings", stored once in `js/config/title.js`.
- Static files for GitHub Pages, relative paths, no backend, no build step.
- Three.js for 3D. Three.js and PeerJS are the only libraries, pinned to exact versions, from jsDelivr or cdnjs. System fonts.
- Peer to peer: one player's computer hosts the match and is the server.
- At least 60 fps.
- All assets (models, textures, animations, icons, sounds, music) come from our own code.
- The game stays balanced, and new cards can be added without breaking the balance.

**Map**
- 8 horizontal lanes of 32 tiles. Each player owns 16 per lane: 12 defence tiles next to the castle, then 4 offence tiles next to the divider.
- That is the standard map. The host may choose 4, 6 or 8 lanes and 1, 2 or 3 farm columns for a match (section 1a).
- 1 castle wall tile per lane. Farm tiles are behind the castle. A divider marks the middle.
- The map is wider than the screen, so players scroll sideways.
- The grid is invisible. It appears only while placing a card, on the tiles where that card may go.

**Economy**
- Exactly 1 economy card, the Farmer. Only on farm tiles behind the own castle, one per tile. It never moves.
- Wheat comes in by itself: nothing to click, nothing falls from the sky.
- Each player starts with exactly the cost of 1 Farmer.

**Defence**
- Defenders do not move. One per tile, on the 12 defence tiles.
- Rangers shoot forward along the lane only. No targeting settings, no turrets that shoot all round.
- Blockers hold back melee troops and take the damage. Troops destroy what is in their way.
- Any ranger can stand on a wall tile, and cannot be killed there. Players place and remove them.
- The shovel removes one of your own defenders, wall rangers included.

**Offence**
- All attackers are melee. They are placed on the 4 offence tiles, and start walking at once.
- They attack defenders in their way. Opposing troops fight when they meet.
- At the castle they hit the wall. They cannot reach wall rangers.
- A troop that reaches the castle does not end the match.

**Winning, decks, look, network**
- The goal is to bring the enemy castle to 0 HP.
- There is no deck building. The game has ready-made decks of exactly 1 Farmer, 6 defence and 6 offence cards. The host chooses one, and both players play that same deck, so the match is fair (changed by the owner, December 2026).
- Realistic, low-resolution polygon style, with the camera of a classic medieval strategy game. Blue against Red.
- The card interface works like a classic garden-defence game: easy to select, quick to place.
- The host's computer is the server.

**1a. Match rules** (asked for by the owner, December 2026)
- Before a match the host chooses the lanes (4, 6, 8), the farm columns (1, 2, 3), 2x Wheat on or off, and at most one game mode: 1 HP castles, Faster offence, No cooldown, Offence only, or Offence only with no cooldown. The guest sees them, and any change means both press Ready again. Practice has the same choices, and the bot plays the player's deck.
- 2x Wheat is not a game mode but a switch of its own, which goes with every mode.
- No cooldown bans the cards that kill at once and the strongest defenders.
- Offence only: only the Farmer and attackers. They may be placed on all 16 tiles in front of the own castle, because they must defend it too.
- Offence only with no cooldown also gives both players the Fire-Pot Grenadier, with a recharge of its own, as a backup for a lost lane. The deck itself stays 1 + 6 + 6.
- The rest of this section describes the standard rules. A mode may change only the numbers in its own entry. The balance tools measure the standard rules only.

Two defaults that also need the owner's word: there is no time limit and no sudden death, and every card costs more than the Farmer.

## 2. Map of the code

| Folder | What | May import |
| --- | --- | --- |
| `js/config/` | title, map, match rules, economy, castle, network, quality | only other `config` files |
| `js/engine/` | the rules. Pure: no DOM, no Three.js, no network, no clock, no `Math.random` | `config` |
| `js/engine/abilities/` | small reusable abilities | nothing from the game |
| `js/data/` | cards, registry, decks | `config`, `engine` |
| `js/ai/` | the bot | `config`, `engine` |
| `js/net/` | host, guest, protocol, checks on peer data | `config`, `engine`, `data`, `ai` |
| `js/render/` | 3D picture, models, animation, effects | `config`, `data`, `engine/rules.js`, `net/protocol.js` |
| `js/audio/` | sounds and music | nothing |
| `js/ui/` | card bar, menus, storage | everything except `render` internals |
| `js/main.js`, `js/bench.js` | start-up and screen flow, performance test | everything |
| `tests/`, `tools/balance/` | checks. Node only, no packages | `engine`, `data`, `ai`, `net` |

How a match runs: `MatchServer` (`net/server.js`) lives in a Web Worker and owns the only `Match` (`engine/match.js`), at 20 ticks per second. It sends each player messages and position snapshots. `ClientView` (`net/view.js`) turns those into what one player may see. Host, guest and practice all use the same `ClientView`, and the renderer and the interface read nothing else.

**Match rules.** `js/config/matchRules.js` holds the choices, `cleanRules` (for storage and peer data) and `tuning` (the numbers of 2x Wheat and the chosen mode) and `isBanned`. The rules travel as `{ lanes, farmCols, doubleWheat, mode, deck }` from `HostSession` to the `Match`, the `Bot`, and every `ClientView` (`view.rules`, `view.tune`). `MAP.lanes` and `MAP.farmCols` are only the standard, and the largest number of lanes: in a match read `match.lanes`, `view.rules` or `layout.lanes`. The renderer builds one battlefield per size and keeps the standard one and the last other one. A new mode is one entry in `MODES`, if it changes a number that `tuning` already knows. `bans` picks cards by category, tag, ability or recharge, never by name, so a new card can be banned by its own numbers: check this when you add one. `extras` gives a card to both players with its own recharge: read `rechargeOf` and `withExtras`, not `card.recharge` and the deck. `deck` is the id of a deck, and `deckOf(rules)` in `js/data/decks.js` finds it.

The engine is exactly symmetric for both sides, and gives the same result for the same seed. Positions are rounded to 1/4096 tile and deaths are handled at the end of a step. Keep it that way: `tests/rules.test.js` checks it.

## 3. Add a new card

A card is **one file and one line**. The library, bots, tests and simulator pick it up from there. Example: a defender called "Pikeman".

**Step 1.** Create `js/data/cards/pikeman.js`. The file name is the id.

```js
export default {
  id: "pikeman",
  name: "Pikeman",
  category: "defence",            // "defence" or "offence"
  tags: ["blocker", "melee"],     // see below
  cost: 95,                       // always more than the Farmer
  recharge: 12,                   // seconds
  hp: 1000,
  attack: { damage: 35, every: 1.5, range: 1, shot: "melee" },
  abilities: [],                  // for example [{ type: "slow", factor: 0.4, duration: 3 }]
  model: { body: "medium", head: "kettle", weapon: "spear", cloth: "gambeson" },
  sound: { place: "chain", attack: "stab", pitch: 0.9 },
  text: "Holds the line, and stabs the first enemy in front of him.",
};
```

**Step 2.** Add one line at the **end** of `js/data/registry.js`:

```js
export { default as pikeman } from "./cards/pikeman.js";
```

**Step 3.** Run `node --test`. Then `node tools/balance/power.js --card pikeman` for the cost.

**Step 4.** Run the gate: `node tools/balance/check.js --card pikeman` (a first impression: add `--quick`). Tune **the new card** until it passes.

**Step 5.** Look at it: open the Card Library, put it in a deck in `js/data/decks.js` (every card must be in one: a test checks this), and use it in Practice. Check portrait, idle, attack and death, as Blue and as Red.

**Step 6.** Add a line to `CHANGELOG.md` and raise `GAME_VERSION` in `js/config/title.js`. The owner decides about a new baseline (section 4).

Fields:
- `tags`: defenders: `ranger` (may stand on the wall), `blocker`, `tall` (cannot be vaulted or climbed), `melee`, `support`, `ground`, `trap`, `instant`. Attackers: `foot` (can use ladders), `mounted`, `wagon`, `engine`, `giant`. Rangers also carry their ammunition as a tag, which abilities use.
- `attack`: `damage`, `every` (seconds), `range` (tiles), `shot` (`straight`, `lob`, `melee`), `ammo` (`arrow`, `bolt`, `greatbolt`, `javelin`, `stone`, `boulder`), `count` (shots at once), `lanes` (for example `[-1, 0, 1]`), `castle` and `castleEvery` (other damage against the castle).
- `speed`: tiles per second, attackers only.
- `text`: numbers in it must be the card's real numbers. A test checks this.

## 4. Balance: the three checks

**Power budget** (`node tools/balance/power.js`): says what a card should cost according to its numbers. Archer, Shield Bearer and Militia fix the scale. Its constants were fitted to the first 33 cards after the simulator had found those fair, so it is a first estimate for a new card, and the simulator has the last word. A card may be 10% off at most. Too expensive or too cheap? Change the cost, HP, damage or recharge of the new card.

**Lane tests** (`node tools/balance/lanes.js`): single lanes at equal wheat, useful counters, and two guard rails: two unattended Archers do not hold forever, and one cheap troop needs minutes for a castle.

**Simulator** (`node tools/balance/simulate.js`): whole matches between bots. `--patch file.json` tries numbers without editing cards, `--mode <id>` plays a game mode, `--double-wheat` turns on 2x Wheat.

**Balance gate** (`node tools/balance/check.js --card <id>`): compares with `tools/balance/baseline.json`. It fails when the new card is outside 45-55%, or moves an existing card's win rate by more than 3 points. Without `--card` it is a short check of the whole game, which GitHub also runs on every change.

When it fails:
1. Too strong: raise the cost or recharge first, then lower HP or damage. Too weak: the other way round.
2. It moves another card: the new one probably does the same job better, or shuts that card out. Give it a different role.
3. **Never rebalance old cards to make room for a new one. Never edit the limits, the seeds or the baseline to make a check pass.**

`check.js --save` measures a new baseline (about 10 minutes). Do this only after the owner has accepted a new card or a planned rebalance, and say so in the changelog.

## 5. Add an ability, a model part, an icon or a sound

**Ability.** One file in `js/engine/abilities/` and one line in its `index.js`, which lists all hooks. An ability is an object with a `type`, a `value(p, card)` (its worth in wheat for the power budget), and hooks such as `tick`, `spawn`, `blocked`, `damaged`, `launch`. `p` is the entry in the card file, so every number stays in the card. Keep state in `unit.vars`. Never name a card inside an ability: use tags. If the bot should use it well, teach `js/ai/bot.js` about the ability `type`, not about the card.

**Model part.** People are built in `js/render/models.js` from `body`, `head`, `weapon`, `shield`, `cloth` and `extra`. A new hat is one function in `HEADS`, a new weapon one in `WEAPONS`. Weapons have their grip at the origin, point along +Y, and their edge looks along +Z. Everything a person wears or carries could have existed around 1350-1450: no horned or winged helmets. A ring of a tube can follow another bone (the `joint` in `loft`), so sleeves, legs and coats bend instead of breaking. Use the existing material colours, `TEAM(...)` for team-coloured cloth, and `if (!b.low)` for details that may vanish far away. Body types with other bones (horse, wagon) are in `BODIES`, with their rig in `anim.js`. Real proportions, muted colours, no outlines.

**Movement.** `js/render/anim.js` poses the bones for each clip and bakes them into a texture. The style of an attack follows from `weapon`. A pose says where the hands, the weapon and the feet are, in metres; arms and legs then bend by themselves. `two` puts the left hand on the same shaft. A blow or shot lands at t = 0. `STRIDE` must stay the distance the feet really cover, or troops slide.

**Icon.** Card portraits are photographs of the 3D model, made at start-up: there is nothing to draw. Interface icons are small SVGs in `js/ui/icons.js`.

**Sound.** One line in `SOUNDS` in `js/audio/audio.js`: a function from time to a sample, made of `ring`, `metal`, `noise` and `env`. Set its loudness in `LOUD`. A test checks that it is clean and that every sound a card names exists.

## 6. Performance and network limits

- 60 fps at 1920x1080, Medium, on a laptop with integrated graphics. Stress case: `?bench=1`.
- Under 150 draw calls and about 500,000 visible triangles. A person has 1,000-1,500 triangles, never more (counting only what shows at the same time, and without a machine or a field of caltrops), and about 400-750 in the simple model, which is used for shadows, crowds and slow computers.
- One draw call per card type: never a mesh per unit. No new objects in code that runs every frame. Particles, shots and sounds come from pools.
- One light with shadows. Before the game falls under 60 fps it goes down the steps in `js/config/quality.js`.
- Commands: `{ v, seq, type, card, lane, tile }`. The server checks state, deck, wheat, recharge, tile, owner and rate. The guest's browser only asks, it never decides.
- A guest who reloads the page comes back with a ticket kept in `sessionStorage` (room code, token).
- **Never** send a player the opponent's wheat or recharge times. A test checks this.
- Snapshots: about 10 per second, unreliable channel, at most 90 units per packet. Events that matter go over the reliable channel.
- Changed the messages? Raise `NETWORK.protocol`. Changed cards? `DATA_VERSION` changes by itself, and players with different versions get a clear message.
- New cards go at the **end** of the registry, new decks at the end of `READY_DECKS`: the gate measures the first four against each other. Then run `node tools/balance/decks.js`: with the same deck on both sides, matches must still end. A deck must keep at least 3 defenders and a ranger with No cooldown.

## 7. Never

- Use outside assets: no downloaded models, textures, fonts, icons, sounds or music. No other libraries.
- Write the name of a card in `js/engine/`, `js/ai/` or `js/net/`. Card behaviour belongs in the card file or in an ability.
- Trust data from the other player: check type, size and range. Show peer text with `textContent` only, never as HTML.
- Edit a test limit, seed or baseline to make a check pass.
- Use names, characters, art or sounds of other games.
- Change a LOCKED rule without asking the owner.

## 8. Checklist before you finish

- [ ] `node --test` passes
- [ ] `node tools/balance/check.js` passes. For a new card also `check.js --card <id>`, the full run
- [ ] Played a practice match in a browser with the console open: no errors
- [ ] Changed the network? Two browser windows: host, join, play, reload the guest, rematch
- [ ] Changed the picture? `?bench=1`: 60 fps, under 150 draw calls. Looked at it as Blue and as Red
- [ ] It still works from a subfolder, with relative paths only
- [ ] Changelog updated, and results reported honestly, including what you did not test
