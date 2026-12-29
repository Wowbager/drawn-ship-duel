# How the game looks

One rule above all: ships are rough working machines and the screens belong to an old ship computer. Weapons and effects in battle still follow sections 3 to 5 of [the older design guide](../../docs/visual-design.md). Where the two disagree about ships, screens or symbols, this page counts.

## Screens: the Old machine

- One font (VT323), one weight, square corners, bent metal edges. All of it is in `src/app/styles/base.css`; screens only place things.
- Dark windows with a title bar stand in space. Ships fly behind and between them (`src/app/flight.ts`).
- **Orange means: look here.** At most one filled rust-coloured button per screen, and it is the way on.
- **Blue and red say whose ship it is** and are never decoration.
- A worn glass with cracks and scan lines lies over everything. Players can turn it off in Settings ("Cracked screen").
- **The glass remembers the player's own damage** (`src/app/glass/`). Marks are rare and last long. Every time the player's ship has lost half of its full armour in a fight, one mark appears, so a lost ship leaves two and an easy win none. Every fight starts counting from zero. Chance picks the kind, by what did the damage: if shells did 70% of it, the mark is theirs 7 times out of 10. Every new mark fades the older ones and the scratches the glass came with a little; a mark is gone after about 30 newer ones. It lies near the edge on the side its damage came from, and its look says what did it: scratches and singe (shells, rockets), a branching burn (lasers, lightning), etched spots that ran down (acid), melted waves (energy torpedoes), arcs (pulsars), broken glass (crashes). They stay thin and pale, because the fight is behind them. The last ones are kept between visits.
- **Ships never jump on the map** (`src/app/campaign/voyage.ts`). The player's ship flies to the fight that was picked, as fast as its real top speed allows, but the slowest still cross the map in about five seconds. In another sector it flies in from the side it would come from. Nothing waits for it.
- **The ships on the start menu fire their own weapons** while they are pressed (`src/view/hull/volley.ts`). One without weapons dashes forward. They fly to the right of the buttons, which stay on the left on every screen, so no ship is ever covered.
- **Text can't be marked**, except what somebody may want to copy: give that the class `can-copy`.
- Symbols on screen are exact lines. Only a player's own photo looks hand-drawn.
- Which button stands where: see [navigation.md](navigation.md).

## Ships

Every hull is painted by `src/view/hull/` from the drawing alone. Nothing about the look is stored.

**Type sets the metal** (`kindOf` in `looks.ts`), by which kind of field a ship has more of than usual:

| Type | Metal |
|---|---|
| Gunship | Brass brown, a dark stripe along each side |
| Heavy | Green |
| Fast | Pale bare metal |
| All-round | Steel grey |

Enemy factions bring their own metal, rust or dusk, whatever their type.

**Modifiers change the hull a little more with every level.** Each level grows out of the one before; none replaces the ship by something else. Organic hulls are lumpy with bony limbs, never glowing blobs.

**Marks follow the ship, not a fixed pattern.** `guides.ts` works out lines and maps from the drawing, and each modifier shows the shape that earned it:

| Modifier | Earned by | Follows |
| --- | --- | --- |
| Quick loaders | Complicated fields | Black cooling plates, laid out for each hull. The heat of the guns runs off through the gaps between them |
| Living hull | Complicated fields | A backbone along the longest way through the hull; limbs where there is room, never in front of a gun or an engine |
| Thrifty guns | Guns and engines apart | A cable from every gun and engine to the middle |
| Deep tanks | Tanks on arms | A tube from the reactors to the tanks at the end of every arm |
| Strong engines | Unused hull | The corners of the drawing, which get mounted blades that grow with every level; stripes around the engines, bare metal on hull without fields |
| Simple frame | Unused hull | Plates without fields go first, and show the frame |

**Quick loaders are a cooler** (`tiles.ts`). Mixed-up fields leave many gaps, and gaps carry heat away: white at the guns, dull copper at the far end. Plates are smaller where fields are most mixed up, lie in a row down the middle and bend around rings and arms, so none is ever cut to a splinter. Those at the edge have fins from level 2 on.

**Strong engines make a ship pointed** (`points.ts`). All other hulls have rounded corners. This one keeps the corners and thin spikes as drawn and mounts a blade on each. Blades are machine parts, not horns: straight sides, a blunt tip, a collar where they are bolted on, a spine and plates. Level 1 is only a small cap; the blades grow at level 2 and again at level 3. Blunt corners turn along the ship. From level 2 on, a ship without corners gets a nose and two tail fins. A gun in the middle gets a nose on each side, never over it. Blades never grow behind an engine or into a mounted part.

**Lamps, cockpit, engine glow and trails** are blue on your side and red on the other. No paint may come close to either.

**Engines** are small on the hull. They glow, and the ship leaves fading trails. There are no drawn flames. Every ship with an engine leaves at least a faint trail (`seepsOf` in `exhausts.ts`). An engine deep inside the hull, or a sideways one if there are no others, has no nozzle: a little exhaust gets out at the tail, at 40 percent of the light, and nothing at all while the engine rests. Such a ship is a bit harder to spot for players; computer pilots see it as well as any other.

**Weapons** never show through a hull. Only one without hull around it can be seen, and then everybody can tell its type.

**Body and outliers.** **A drawn hull is followed everywhere**, also where it touches components; only its corners get a little rounder. Where the line runs right along a block, within about a fifth of a square (`bare.ts`), the component is bare. If nearly all of the outline is bare, nobody drew a hull (`hasLine` in `outline.ts`), and the game makes up the shape.

- **The body** is drawn as if the outliers weren't there, so every ship has a good outline. Only on ships without a drawn hull do steps become long flowing lines (`shape.ts`), because there the squares and stairs are not what the player drew.
- **Outliers** (`outliers.ts`) are bare components that stick out: anything one field wide (two on very large ships), a block that hangs on by one side only, and a weapon on a front corner. What holds two parts of a ship together is never one, at least half of a ship stays body, and both sides lose the same parts.
- **Each outlier is mounted on the body** as a piece of its own, on a strut (`mounts.ts`). Hull never flows into it. Every weapon symbol, engines, tanks, armour and shields have their own look; the rest are round modules. A new part needs a case in `partsOf`.
- **A bare weapon in the body** only looks out of the hull where it fires.
- **The modifier shows on struts first**, then on the outliers: warning stripes, open trusses, black plates, violet crystal, copper or bone. On a living hull the outliers take the place of its limbs.

A fully living hull has grown over all of it and has no bare sides.

A new faction gets a new metal in `FACTIONS`. A new modifier needs marks for three levels in `marks.ts`, or limbs in `limbs.ts`, that follow something in `guides.ts`, and a look at it at battle size beside all the others, on odd shapes too: arms, holes, wide wings. The preview’s `#modifiers` scene shows one enemy for each.
