# Two Mad Kings

A 3D castle lane war for two players, straight from the browser. Blue and Red each defend a castle, grow wheat, and send troops down 8 long lanes to bring the other castle down.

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
4. Both choose a deck and press **Ready**. The host is Blue, the guest is Red.

If the connection drops, the match pauses and the guest has 60 seconds to come back. This happens by itself. The host must keep the page open.

**Trust:** the host's browser controls the match. The game checks everything the guest sends, but nobody checks the host. Somebody who changes the code on their own computer could cheat as host, so play with people you trust.

**Privacy:** the free PeerJS service only introduces the two browsers to each other. The match itself goes directly between them, so the two players can see each other's IP address.
