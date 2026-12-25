# Report on version 1.1.0

## What is there

A complete game for two players in the browser: 33 cards, online matches with a room code, practice against bots, a deck builder, a card library, and all models, sounds and music made by code. No build step and no server of our own.

## What was tested

| What | How | Result |
| --- | --- | --- |
| Rules, cards, network, sounds | `node --test`, 68 tests | all pass |
| Balance | `tools/balance/check.js`, and see BALANCE.md | passes |
| Adding a 17th defender by following AGENTS.md | in a copy, with the full balance gate | works: 48.0% wins, no other card moved more than 1.9 points |
| Menus, practice match | Chrome 153 on Linux, by script | no errors in the console |
| Online match: join, wrong code, play, reconnect, victory, rematch, guest reloads the page | two browsers on one computer, by script | works, the guest is back after about 2.5 seconds |
| Every troop | looked at standing, walking, fighting, damaged and dying, as Blue and as Red | see the changelog |

## Speed

The stress case (`?bench=1`) has 400 troops, 150 shots and constant explosions at 1920x1080, Medium. A normal match has far fewer troops.

| Graphics | Stress case |
| --- | --- |
| NVIDIA RTX 3050 Laptop | 60 fps at full resolution, 5 ms of 16.7 per frame, 77 draw calls |
| Intel UHD (11th generation) | 57-60 fps, but only by going down all the steps: half resolution, simple models, no shadows |
| Intel UHD, 60 troops | 58-60 fps at 70-80% resolution, with shadows |

Without the automatic steps the Intel chip reaches 26-28 fps in the stress case. They can be switched off in Settings. The measurements come from a browser without a window, which costs a slow chip extra time.

## Not tested

- Two computers on different networks, and TURN relays
- Firefox, Safari and Edge
- Sound, by ear
- A whole match played by hand, and the balance between human players

## Known limits

- The host must keep the page open: when the host reloads, the match is over.
- When a guest closes the page for good, the host waits up to 60 seconds before the match ends, because the game cannot tell it from a reload.
- A host who changes the code on their own computer can cheat.
