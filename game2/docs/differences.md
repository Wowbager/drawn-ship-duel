# Compared with Event Horizon

Part and weapon numbers match Event Horizon's published data. `tests/core/original.test.ts` checks every one, so an accidental change fails. All code and pictures are our own.

## Different on purpose

| What | Original | Ours | Why |
|---|---|---|---|
| Energy shield repair | None without a generator | 0.03 a second per square | Asked for: "at snail speed" |
| Edges of the battlefield | Wrap around | Ships bounce | Drawn ships should not vanish on one side and come back on the other |
| Flight | Speed and turning from its own formula, with fixed limits | Real mass, inertia and engine positions; faster | Drawn ships come in any shape |
| Running into an enemy | Same damage for both: 0.1 × speed × mass of the lighter one, nothing below 1 | The same. Scraping along counts once, until the ships were apart for half a second | Hulls of any shape slide along each other |
| Weapons that turn | Turrets set per ship | Any weapon turns half or all the way to a side, if the ship has aiming units with enough power. Up to 20 degrees either way, more with power to spare | Asked for, and can be drawn |
| Range extender | 2x3 with a step | 2 by 2, or any larger box | A box with a step was hard to draw, read and place. Its bonus is the original's |
| Torpedoes | Also EMP, plasma, cluster and antimatter | Without those | Asked for without EMP and antimatter; the others would double webs and rockets |
| Antimatter reactor | A reactor in the shape of a plus | Left out. Old ships that have one get ordinary reactors on the same squares | Asked for |
| Smallest shotgun | 2x3 | 1x3 | Asked for, so that frigates can carry one |
| Shots that meet | Not compared | One rule. Rockets and missiles are physical, all other shots (cannons, shotguns, webs on their way, torpedoes) are energy. Two enemy shots collide unless both are energy. Everything else that hurts enemies, explosions included, also hurts physical shots and passes through energy ones | Asked for, so that players can understand it |
| Side weapons and energy | Fire as long as there is any | Stop at a quarter of the tanks and wait until they are 60 percent full; with nothing in front, only when empty | Every shot stops the refill, so ships got stuck without energy |
| Aiming rockets | Leads by the ship's own speed too | Leads by the target's speed only | A rocket's engine soon takes over, so rockets fired while gliding sideways went past |
| Living ships | Armour grows back 1 percent a second | 1, 2 or 3 percent, by the level of Living hull | At 1 percent it made no difference to who wins, because fights are short |
| Plasma webs and rockets | Not compared | An open web sets off every enemy rocket that touches it at once; acid eats away at them | Asked for |
| Shotgun pellets | All the same speed | Vary by up to 15 percent either way | Looks less like a wall |

## Ours where the original has nothing

- Reactors, tanks, armour and shields of any size. The original has 1x1, 2x2 and 3x3; others follow the same line, so a 4x4 reactor makes 3.5 per square.
- Turning engines larger than 2x1, and the 4x4 titan engine: the same strength per square.
- Parts of any size from a smallest one on. In its original sizes every part has the original's numbers. Between and beyond them they follow from the shape. For a weapon, length means reach and accuracy and width means amount: longer shots reach further and, for cannons, rockets and torpedoes, fly faster; a box wider for its length sprays more (cannons, shotguns, rockets); a wider cannon fires more often, a wider laser has a thicker beam, a wider rocket explodes bigger but flies slower, a wider torpedo explodes bigger, and a wider web or acid rocket makes a bigger cloud. A pulsar is always square and only grows. a wide engine turns, a tall one pushes. Points follow the squares.
- Aiming units.
- A minute without progress on either side is a draw, so no fight lasts forever.
