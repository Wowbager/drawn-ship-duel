# Compared with Event Horizon

Part and weapon numbers match Event Horizon's published data. `tests/core/original.test.ts` checks every one, so an accidental change fails. All code and pictures are our own.

## Different on purpose

| What | Original | Ours | Why |
|---|---|---|---|
| Energy shield repair | None without a generator | 0.03 a second per square | Asked for: "at snail speed" |
| Edges of the battlefield | Wrap around | Ships bounce | It is a sheet of paper |
| Flight | Speed and turning from its own formula, with fixed limits | Real mass, inertia and engine positions; faster | Drawn ships come in any shape |
| Side weapons | Turrets set per ship | A notch makes a weapon fire sideways, up to 20 degrees either way | Can be drawn |
| Side weapons and energy | Fire as long as there is any | Stop at a quarter of the tanks and wait until they are 60 percent full; with nothing in front, only when empty | Every shot stops the refill, so ships got stuck without energy |
| Aiming rockets | Leads by the ship's own speed too | Leads by the target's speed only | A rocket's engine soon takes over, so rockets fired while gliding sideways went past |
| Shotgun pellets | All the same speed | Vary by up to 15 percent either way | Looks less like a wall |

## Ours where the original has nothing

- Reactors, tanks, armour and shields of any size. The original has 1x1, 2x2 and 3x3; others follow the same line, so a 4x4 reactor makes 3.5 per square.
- Turning engines larger than 2x1, and the 4x4 titan engine: the same strength per square.
- A weapon in a box of an unusual size works as its nearest relative. The editor only offers original sizes.
- A minute without progress on either side is a draw, so no fight lasts forever.
