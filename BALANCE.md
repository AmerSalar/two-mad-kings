# How Two Mad Kings is balanced

Short version: computer players played thousands of matches against each other, and every card wins about as often as it loses. No group of human players has tested the balance yet.

## Version 1.2.0: stronger defence

The tables below are from version 1.1.0. In 1.2.0 defenders have 50% more HP and about 50% more damage, because an attack with many troops on one lane could not be stopped. A defence of 900 wheat against 16 combinations of standard attacks and defences:

| Attack | Held in 1.1.0 | Held in 1.2.0 |
| --- | --- | --- |
| 900 wheat | 11 of 16 | 16 of 16 |
| 1,350 wheat | 0 of 16 | 9 of 16 |
| 1,800 wheat | 0 of 16 | 3 of 16 |
| 2,700 wheat | 0 of 16 | 0 of 16 |

The price: half of the bot matches take over 21 minutes, and 28% of a mixed run (700 matches) are unfinished after 30 minutes. **Two goals below are not met now.** Dawn Raiders is the weakest ready-made deck (42.5% ± 6.3), Siege Works the strongest (56.3% ± 6.3; 480 matches, seed 6).

## The goals and the results

| Goal | Result | Matches |
| --- | --- | --- |
| Every card wins 45-55% | 47.7% (Warband Captain) to 53.2% (Battering Ram) | 8,000 (seed 77) |
| Every ready-made deck wins 45-55% | King's Levy 45.9%, Dawn Raiders 49.5%, Iron Wall 53.9%, Siege Works 50.7%, each ± 2.8 | 2,400 (seed 77) |
| Blue and Red are equal | Blue wins 49.8% ± 2.5 with equal decks | 1,500 (seed 1, before the change to Siege Works) |
| A match takes 8-15 minutes | Half of them end within 8.6 minutes | 8,000 (seed 77) |
| Under 5% are unfinished after 30 minutes | 1.8% | 8,000 (seed 77) |
| Every card has at least 2 useful counters | At least 5 | lane tests |

"Wins" means: how often a deck with this card wins. The other cards in the deck, the opponent's deck and the way both bots play are drawn at random. The ± is the 95% margin of chance.

The same seed gives the same matches, so anybody can repeat this:

```
node tools/balance/simulate.js            all of the above, with fewer matches
node tools/balance/check.js               the short check that GitHub also runs
node tools/balance/power.js               what each card should cost
node tools/balance/lanes.js               single lanes and counters
```

## What a card should cost

`power.js` adds up what a card can do (HP, damage, reach, speed, abilities) and turns it into a price. Archer, Shield Bearer and Militia fix the scale. Every card is within 10% of its price.

**Be careful with that number.** At first the formula and the simulator disagreed: the formula called 20 cards too cheap or too expensive, while the bots won 46-52% with every one of them. We trusted the matches and fitted the formula to the prices, not the prices to the formula. So for the first 33 cards the formula proves nothing: it only notices accidental changes. Its use is to give a first price for a *new* card, and the simulator then has the last word.

What the fit says about the game:

- Slow troops are worth much less than their HP suggests, because they are shot at for longer.
- Damage pays off less for attackers than for defenders: attackers spend most of their time walking.
- Beyond 2,200 HP, extra HP counts less than half.

## What changed after the first version

- **Siege Works** won 39.6% ± 6.3 (480 matches). It now has the Powder Trapper instead of the Ballista Crew.
- **Iron Wall** won 59.2% ± 6.3 in the same matches, and wins 53.9% now. Its own cards did not change.
- No card changed its price or strength.

## What is not solved

- **The bots like to attack.** Rushing bots win about 56-62%, purely defending bots 40-42%. That says something about the bots, and maybe about the game.
- **Bots are not people.** They do not bluff, do not save up for one big attack, and react the same way every time.

Things to look at when people play:

1. Can a good player hold against a rush in the first two minutes?
2. Are wall rangers too safe when somebody mans all 8 lanes?
3. Do matches between two careful players end?
4. Fire-Pot Grenadier and Powder Trapper: fair, or annoying?
5. Does anybody choose the Warband Captain (the weakest card) or avoid the Battering Ram (the strongest)?

## New cards

See AGENTS.md, sections 3 and 4. The balance gate compares a new card with `tools/balance/baseline.json`, which was measured with the 33 cards of version 1.1.0.
