# Two Mad Kings

A 3D castle lane war for two players, straight from the browser. Blue and Red each defend a castle, grow wheat, and send troops down up to 8 long lanes to bring the other castle down.

No accounts, no server, no installation. One player's computer runs the match and the other joins with a 6-character code. Every model, texture, animation, sound and song is made by the game's own code.

## Play now

https://amersalar.github.io/two-mad-kings/

## How to play

1. You start with enough wheat for one **Farmer**. Place it on a field behind your castle. Farmers bring in wheat by themselves.
2. Buy **defenders** for the 12 tiles in front of your castle. Rangers shoot forward along their lane, Shield Bearers hold attackers back. Rangers can also stand on the castle wall, where nobody can kill them.
3. Buy **attackers** for the 4 tiles next to the stream. They march at once, fight what they meet, and hit the enemy castle.
4. The first castle at 0 HP loses.

New here? Choose **Practice** in the menu. The first match guides you.

| Control                |                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------- |
| Pick a card            | Click it, or press `1`-`9`, `0`, `-`, `=`. `F` is the Farmer                    |
| Place it               | Click a lit tile, or drag the card there. Hold `Shift` to keep the card in hand |
| Cancel                 | Right-click or `Esc`                                                            |
| Shovel                 | `X`: removes one of your defenders, no refund                                   |
| Look around            | `A` and `D`, arrow keys, screen edges, dragging, trackpad, or the small map     |
| Zoom                   | Mouse wheel                                                                     |
| Last alert, own castle | `Space`, `Home`                                                                 |

All keys can be changed in Settings.

## Play with a friend

1. Both open the same address.
2. One chooses **Host a match**, then **Open a room**, and sends the code to the other.
3. The other chooses **Join a match** and enters the code.
4. The host chooses the rules and a deck for both players. Then both press **Ready**. The host is Blue, the guest is Red.

If the connection drops, or the guest reloads the page, the match pauses and the guest has 60 seconds to come back. This happens by itself. The host must keep the page open.

**Trust:** the host's browser controls the match. The game checks everything the guest sends, but nobody checks the host. Somebody who changes the code on their own computer could cheat as host, so play with people you trust.

**Privacy:** the free PeerJS service only introduces the two browsers to each other. The match itself goes directly between them, so the two players can see each other's IP address.

## Change the rules

The host sets the match rules in the room, and the guest sees them before pressing Ready. Practice has the same choices.

- **Deck:** one of 14, and both players play it, so nobody has better cards. **Decks** in the menu shows them all. In practice the bot plays the same deck as you
- **Lanes:** 4, 6 or 8
- **Wheat columns:** 1, 2 or 3
- **2x Wheat**, on or off, with any game mode: farmers harvest twice as much
- **Game mode**, one at a time, or none:
  - **1 HP castles:** the first hit on a castle wins
  - **Faster offence:** attackers walk and strike 1.5 times as fast
  - **No cooldown:** cards need no time to recharge. The Fire-Pot Grenadier, Powder Trapper, Ballista Crew, Volley Captain, Catapult Crew and Repeating Crossbowman are banned
  - **Offence only:** no defenders. Attackers may start on all 16 tiles in front of your castle, and must guard it too. The Powder Saboteur is banned
  - **Offence only, no cooldown:** the same, and troops need no time to recharge. Both players also get the Fire-Pot Grenadier, whatever the deck: a backup for a lane that is nearly lost. It costs its normal price, goes on the 12 tiles nearest to your castle, and recharges for 120 seconds

The deck stays as it is: banned cards are dimmed when choosing it, and missing from the card bar during the match.

The standard rules are 8 lanes, 2 wheat columns, no 2x Wheat and no game mode. The cards are balanced for those.

## When joining does not work

- **"No room has that code"**: check the code, and that the host's page is still open.
- **Different versions**: both reload the page (`Ctrl`+`Shift`+`R`).
- **A blocked network**: some offices, schools and mobile networks do not allow direct connections. You then need a TURN relay (below).

### Add a TURN server

A TURN server passes the data on when two computers cannot reach each other directly. Rent one, or run [coturn](https://github.com/coturn/coturn). Then add it to `iceServers` in `js/config/network.js`:

```js
{ urls: "turn:turn.example.com:3478", username: "user", credential: "secret" },
```

Everybody who opens the page can read this name and password, so use an account with a limit. `broker` in the same file lets you use your own PeerJS server.

## Put it on GitHub Pages

1. Create a repository on GitHub and upload this whole folder (or `git push` it).
2. Open **Settings → Pages**. Under **Build and deployment** choose **Deploy from a branch**, then your main branch and the folder `/ (root)`. Save.
3. After a minute the game is at `https://<your-name>.github.io/<repository>/`.

There is nothing to build. The game uses relative paths only, so it works from any subfolder.

## Run it on your own computer

Browsers do not load modules from `file://`, so start any small web server in this folder:

```
python3 -m http.server 8000
```

and open `http://localhost:8000`. An internet connection is needed for the two libraries (Three.js and PeerJS, from jsDelivr).

Tests and balance tools need Node 22 or newer, and no packages:

```
node --test                          rules, cards, network, content
node tools/balance/simulate.js       1,200 matches between bots
node tools/balance/check.js          the short balance check that GitHub also runs
```

`?bench=1` after the address shows the performance test: 400 troops, 150 shots and constant explosions.

## More

- [BALANCE.md](BALANCE.md): how the cards were balanced, and what still needs human players
- [AGENTS.md](AGENTS.md): how the code is built, and how to add a card
- [CHANGELOG.md](CHANGELOG.md)
- [REPORT.md](REPORT.md): what was built, tested and measured, and what was not

Works in current desktop versions of Chrome, Edge, Firefox and Safari with WebGL 2. It is made for a mouse and keyboard.
