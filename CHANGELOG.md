# Changelog of Two Mad Kings

## 1.5.0 (December 2026)

**Match rules** (asked for by the owner)
- 2x Wheat is no longer a game mode but a switch of its own: on or off, with any game mode or none
- With No cooldown it no longer stalls, now that the strongest defenders are banned there: between bots no match of 112 stayed unfinished, and the median falls from 15 to 7 minutes. With Offence only, no cooldown 9% stayed unfinished, against 4.5% without it
- `simulate.js` and `decks.js` can play it: `--double-wheat`
- Both players need this version. No card, limit, seed or baseline changed

## 1.4.0 (December 2026)

**Game modes** (asked for by the owner: with 2x Wheat and No cooldown together, a defence could not be beaten)
- Only one game mode at a time
- No cooldown bans the Fire-Pot Grenadier, Powder Trapper, Ballista Crew, Volley Captain, Catapult Crew and Repeating Crossbowman. Between bots, unfinished matches fall from 32% to 0.5%, and the median from 19 to 12 minutes
- New: Offence only. No defenders, and attackers may start on all 16 tiles in front of the own castle. The Powder Saboteur is banned, because it won 75% of its matches there
- New: Offence only, no cooldown. Both players also get the Fire-Pot Grenadier on top of the deck, as a backup for a lane that is nearly lost. It recharges for 120 seconds: between bots each player throws about one per match, and no more matches stay unfinished than without it (3.7% against 4.3%). With 60 seconds it was 10%
- Banned cards are dimmed when choosing the deck, and missing from the card bar. The bots know the bans, and defend with troops when there are no defenders
- The simulator can play a mode: `simulate.js --mode noCooldown`
- Both players need this version. No card, limit, seed or baseline changed

**Decks** (asked for by the owner, to make every match fair)
- No more deck building. The host chooses one deck, and both players play it. In practice the bot plays your deck
- 10 new decks, 14 in all: Rain of Arrows (the usual one), Stone and Timber, Powder Night, Wild Charge, Slow and Certain, Over the Wall, Captain's Call, Bolts and Barrels, Peasants' Revolt and Royal Guard. Every card is in at least one
- The menu has a page with all decks and their cards. Decks that players built before are no longer used
- New tool: `tools/balance/decks.js` plays every deck against itself. Blue wins 46-51% in every mode. The balance gate still measures the first four decks

**Known problem**
- With the standard rules some decks often stall when equally good bots play them: King's Levy is unfinished after 30 minutes in 83% of matches, Iron Wall and Captain's Call in 33%. Powder Night, Dawn Raiders, Rain of Arrows and Slow and Certain always ended

## 1.3.0 (December 2026)

**Match rules** (asked for by the owner)
- The host chooses 4, 6 or 8 lanes and 1, 2 or 3 wheat columns. The castles, fields, camera and small map follow
- Four game modes that can be combined: 2x Wheat, 1 HP castles, Faster offence, No cooldown
- The guest sees the rules in the room. When the host changes them, both players press Ready again
- Practice has the same choices, and the bots play every size. The last choice is remembered
- Standard rules play exactly as before: no card, limit, seed or baseline changed. Other rules are not balance-tested
- Both players need this version
- Low screens: the Ready button always stays in reach

## 1.2.0 (December 2026)

**Stronger defence** (planned rebalance, asked for by the owner: mass attacks on one lane could not be stopped)
- Defenders have 50% more HP and deal about 50% more damage: together 2.25 times as strong. This includes caltrops, powder kegs and fire pots
- Two exceptions, because nothing could beat them at equal wheat: Archer damage is 28 instead of 29, and the Longbowman has +50% HP but only 21 damage (was 19), and costs 165 instead of 200
- Catapult Crew costs 370 instead of 350
- Sapper tunnels 6 tiles instead of 8 and costs 180 instead of 200: tunnelling under the stronger defence won too often
- Ready-made decks: King's Levy has the Catapult Crew instead of the Slinger, Dawn Raiders the Sapper instead of the Berserker, Siege Works the Ballista Crew instead of the Catapult Crew
- The power budget's constants for defenders' damage were rescaled to the new numbers. No limit, seed or baseline changed

**Known problem**
- Matches between bots are much longer: half take over 21 minutes (goal 8-15), and 28% of a mixed run are unfinished after 30 minutes (goal under 5%). `check.js` fails on these two points. Less castle HP hardly helps
- The baseline is still the one of 1.1.0

## 1.1.0 (December 2026)

**Troops**
- All 33 cards have new models: real proportions, faces, hands and feet, and clothes and armour that could have existed around 1350-1450. The horned and the winged helmet are gone
- New movement: both hands hold the weapon, feet stay where they are put down, archers draw the string, coats follow the legs, and dropped weapons lie on the ground
- New horse, saddle and caparison, and a ballista with real rope springs
- Card portraits show the true colours, and the preview in the library no longer flickers

**Fixes**
- A guest who reloads the page comes back into the match. Both players need this version
- Slow computers: shadows use simple models, big crowds too, and the game gives up detail step by step before it falls under 60 fps
- Ready-made deck Siege Works: Powder Trapper instead of Ballista Crew. Both that deck and Iron Wall now win 45-55%
- No card changed its price or strength. The power budget was fitted to the prices that the simulator had found fair, and there is now a baseline for the balance gate
- The Helmeted Spearman's text said "twice as tough as Militia", which was wrong
- The tests accept new cards, and no longer depend on the speed of the computer
- README: hosting, connection problems and TURN are back. New: BALANCE.md and REPORT.md

## 1.0.0 (December 2026)

First complete version.

- 33 cards: 1 Farmer, 16 defenders, 16 attackers. 4 ready-made decks, and up to 8 decks of your own
- Online matches with a room code, reconnecting and rematches
- Practice against bots on three levels, with a guided first match
- Deck builder, card library, how to play, settings with free choice of keys
- All models, textures, animations, sounds and music made by code
- Bot-tested balance, with a simulator and a balance gate for new cards
