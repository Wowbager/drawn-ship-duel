# Visual design guide

How the game should look, and how to add a weapon, component, ship or objective that fits in.

**Status, 24 December 2026.** This describes the agreed direction. It has been drawn as mockups and is not in the game yet, except where it says so.

| Part | Decision | In the game |
|---|---|---|
| Paper menus, battles in space | Keep | Yes |
| Hulls from a component heatmap, no visible weapons | Agreed | No |
| Calmer weapons, grouped by material | Agreed | No |
| Pulsars: one strong outline, every range visible | Agreed | No |
| Objectives drawn as floor plans | Proposed | No, and there are no objectives yet |
| New weapon symbols on paper | Proposed | No, and the scanner would need retraining |

## 1. The five rules

1. **Modest first.** Ships are worn metal in muted colours. Brightness is saved for the moment something fires or hits.
2. **One look per layer.** Objectives are flat and drawn. Ships are solid and painted. Weapons glow. Never mix two of these.
3. **Material decides the colour, a small accent shows the owner.** Fire is orange for both sides.
4. **The ship reacts.** Every shot and hit throws light on the plates near it. This is what makes effects and ships belong together.
5. **Looks never lie about the rules.** A visible edge is the real range. A stronger tint means more damage.

If a new idea breaks a rule, change the idea first. If the rule is wrong, change it here so that everything follows.

## 2. Ships

![Drawing, heatmap, zones and finished hull](design/images/hull-heatmap.png)

A ship is **one object made of one metal**, not a board of icons. Its insides decide the surface, but only in a few large zones.

### How a hull is made

1. **Outline.** Round the drawn hull slightly and cut off the notches of side guns.
2. **Heatmap.** Each component spreads into its surroundings, by family. Average left and right. Weapons add nothing.
3. **Plates.** Split the hull into irregular, mirrored plates. Bigger ships get bigger plates.
4. **Zones.** Each plate takes the strongest family. A zone smaller than 5 squares, or 5.5% of the hull if that is more, joins a neighbour.
5. **Surface.** Each zone gets the graphics of its family.
6. **Focal points.** One bridge, and at most one large machine each for power, shields and boosters. A machine away from the middle is mirrored, so it appears as a pair.

| Family | Components | Surface |
|---|---|---|
| Plain | Empty hull, and wherever weapons are | Quiet plates, thin lines |
| Power | Reactor, antimatter | Flat deck, vent slits, one large cooling vent |
| Storage | Tank, armoured tank | Long half-sunk tanks held by straps |
| Armour | Armour, reactive armour | Thick overlapping plates with rivets |
| Shield | Energy shield, shield generator | Smooth pale six-sided tiles, small dome |
| Engines | All engines | Dark cooling ribs, scorched towards the back |
| Boosters | Reloader, amplifier, range extender | Small raised machine boxes |

### Always and never

- **Always:** a dark lower edge around a raised deck, light from the front left, engine nozzles at the back.
- **Never:** barrels, launch tubes, pulsar rings or any other sign of a weapon.
- **Never:** bright paint, stripes, coloured outlines, or one icon per component.

### Metals

| Metal | Colour | Used by |
|---|---|---|
| Blue steel | `#627A9C` | Blue side |
| Rust | `#9C604C` | Red side, Ruler Guard |
| Violet grey | `#7C708E` | Compass Order |

A new faction gets a new metal, not a new drawing style. Keep it about as muted and as bright as these three, and check it beside all of them at battle size.

### Adding a component family

First try to fit the component into an existing family. Add a family only when it does something none of them do. Its surface needs:

- a pattern that differs from the others **in shape**, not just in colour
- low contrast, so that it reads as metal from a distance
- at most one focal machine

Then add it to `FAMILY` in [hull.ts](design/reference/hull.ts), and check that small ships still have only two to four zones.

## 3. Weapons

![Weapons on the new hulls](design/images/effects.png)

### Materials

| Material | Colour | Weapons | Leaves behind |
|---|---|---|---|
| **Fire** | `#FF7A2A`, hot centre `#FFD9A8` | Cannon, shotgun, rockets, explosions | Sparks `#FFC890`, soot, dull smoke |
| **Electricity** | `#A9CDF0`, centre near white | Laser, lightning, plasma web | Arcs crawling over plates |
| **Acid** | `#9BE35A` | Acid rocket and its cloud | Corroded spots |
| **Plasma** | `#A45CFF`, hot centre `#EEDCFF` | Energy torpedoes | A ring that fades. No soot, nothing burns |
| **Field** | The owner's colour | Pulsar | Nothing |

Green is only for acid. Do not use it for shots, healing or friendly marks in the battle area.

### The four moments

Every weapon is designed as four moments. If one is missing, it will look pasted on.

| Moment | What happens |
|---|---|
| **Fire** | A short flash on the hull where the shot leaves. This is the only sign of where the weapon is |
| **Travel** | A small bright front and a softer tail. Shape tells weapons apart |
| **Hit** | Light on nearby plates, sparks or arcs, white for an instant |
| **After** | A trace that fades: soot, smoke, corrosion |

### Weapons so far

Sizes are in world units. One paper square is 0.3.

| Weapon | Travel | Hit |
|---|---|---|
| Cannon | Hot slug, 0.15 wide, tail 1.5 long | Sparks, small soot mark |
| Shotgun | The same slug, tail 0.8 long | As cannon, but only some pellets spark |
| Laser | Straight steady line, bright core 0.04 wide | Metal glows orange, sparks |
| Lightning | Jagged bolt, core 0.075 wide, two side branches | Arcs over the plates, wide pale light |
| Rocket | Dark body, band in the owner's colour, dull widening smoke | Small fireball, sparks, soot |
| Energy torpedo | Bright core in two tumbling hoops, a thin ring in the owner's colour, two threads winding round its way. Never orange, or it looks like a flare | A shockwave: a thin bright front with short arcs on it that runs out and stops at the real edge of the blast, a weaker one behind it. With reduced motion a still ring that fades |
| Acid rocket | As rocket, with a green tip | Cloud, mostly under the ship. Overlapping clouds merge |
| Plasma web | Ball of arcs, then an uneven net between glowing knots | Faint until touched, then arcs jump to the hull |

### Pulsars and other ranges

![Pulsar ranges](design/images/pulsar-ranges.png)

- All bubbles of **one ship** share one strong outer edge.
- **Every single range stays visible** inside it, as a thin ring about a third as strong.
- Each overlapping layer adds the same small step of tint, because each pulsar deals its own damage.
- Bubbles of different ships never merge.
- The hull glows where each pulsar sits.
- Above about six rings on a ship, make the inner ones fainter.

Use the same pattern for any new field with a range, such as repair, jamming or slowing.

### Showing the owner

| Thing | Blue side | Red side |
|---|---|---|
| Bubbles, web rims | `#7FB2E8` | `#E8745C` |
| Rocket band | `#6F9BD6` | `#CF6A4C` |
| Acid cloud rim | `#5AA0FF` | `#FF5A4C` |

The accent stays small: a band or a rim, never the whole shot. Red must stay clearly redder than fire.

### Energy shields

These follow the outline of the hull, as they do in the game now. They are never round, so they can't be mistaken for a pulsar.

## 4. Adding a weapon

1. **Pick the material** by what it does to the target. Burns or bursts: fire. Shocks or slows: electricity. Eats away over time: acid. Surrounds a ship: field.
2. **Pick a shape nobody else has** in that material. Test it in grey: if you can't name the weapon without colour, the shape is too close to another.
3. **Design the four moments.** Write one line for each.
4. **Set its loudness.** Fast weapons are small and dim, because there are many of them. Slow, strong ones may be larger. Anything that stays for seconds must be calmer than the ships.
5. **Show the truth.** Edges match the real range, and tint matches damage.
6. **Draw it in the preview** (section 7), beside the others, before touching the game.
7. **Give it a paper symbol** (section 6) and decide its place in a symbol family.

A new material is the last resort. It needs a colour that isn't orange, blue-white, green, or either side's colour, and at least two weapons that will use it.

### Worked examples

These weapons don't exist. They show how the rules decide.

| | Railgun | Mine | Tractor beam |
|---|---|---|---|
| Material | Fire: it bursts through metal | Fire: it explodes | Electricity: it slows |
| Shape | One very long, thin streak that lingers for a moment | Small dark metal body, one slow blinking light in the owner's colour | Wide faint ribbon with slow ripples towards the owner |
| Fire | Strong flash, wide light on its own hull | Slides out with a small spark | Soft glow that stays on |
| Hit | Sparks on both sides of the target | The normal explosion | Thin arcs along the nearest edge |
| After | Glowing hole that cools | Soot | Nothing |
| Loudness | High, because it is rare | Very low until it explodes | Low, because it stays on |

### Checklist

- [ ] It belongs to one material and uses its colours
- [ ] It can be told apart in grey and at battle size
- [ ] All four moments are there
- [ ] It lights the hull when it fires and when it hits
- [ ] Nothing on the ship shows the weapon before it fires
- [ ] The visible edge is the real range
- [ ] You can tell who owns it
- [ ] Ten of them at once don't hide the ships
- [ ] It still reads with reduced motion: no flicker, no shaking

## 5. Objectives

![Unload area, capture point and flag base](design/images/objectives.png)

Objectives look like plans drawn on the floor of space. They connect the battle to the paper menus.

- **Straight edges only.** Corner brackets, light hatching, slightly shaky pen lines. Round shapes belong to weapons.
- **No glow**, and always under the ships.
- **Colour is the owner.** `#DFE9F2` means neutral.
- **Progress fills the area** in the colour of the side that is gaining. No extra bar.
- **Things you carry stay visible** on the ship: a flag on top, crates in tow. They are solid objects, like ships.

New kinds reuse the brackets and change the symbol and hatching. For example, a repair zone could have a plus sign, and a no-go area crossed hatching.

## 6. Paper and screen

### Symbols

![Proposed symbols](design/images/symbols.svg)

Symbols are drawn by hand and read by the scanner, so they must be quick to draw and hard to confuse.

- **Closed shapes** store, make or protect something.
- **Arches open to the back** are engines.
- **Weapons show what comes out of them.** This replaces the letters C, L, S and M.
- At most four pen strokes, and readable in one square.
- Box size picks the version. Don't invent a symbol for a bigger version of the same thing.
- Test each new symbol in the scanner against all others before using it. The ring for area weapons is the riskiest, because shield generators and antimatter also use small circles.
- The scanner should keep reading the old letters.

### Bars in battle

These are in the game now: shield `#7CC8FF`, armour `#69D47C`, energy `#ECC95C`. They belong to the frame of the screen, so their green does not clash with the acid rule.

### Styles

| Where | Style |
|---|---|
| Menus, map, ship cards | Squared paper, blue pen, handwriting |
| Battle | Space, worn metal, light |
| Battle bars and tips | Thin technical frames |

Paper shows up in battle in three places only: the launch, where the drawing is plated over; damage holes, where the drawing shows through; and objectives.

## 7. Working with the preview

Run the dev server:

```bash
npm run dev
```

Then open `/docs/design/reference/` on the address it prints. The first picture is an empty slot: change `yours` in [effects.ts](design/reference/effects.ts) and draw your weapon there, next to the existing ones.

This is mockup code for a plain canvas. The game uses PixiJS, so take the look, sizes and colours from it, not the code.

### Where it belongs in the game

| What | File |
|---|---|
| Hull surfaces | `src/game/plating.ts` |
| Shots, clouds, bubbles, hits | `src/game/render.ts` |
| Glow and star textures | `src/game/space.ts` |
| Paper symbols | `src/game/pen.ts`, and `scanner/symbols.py` for reading them |
| Ranges and damage | `src/sim/tuning.ts`. Read them from here, never copy them |

### Limits to respect

- **Drawing order**, from the bottom: objectives, clouds and bubbles, ships, light and soot on ships, shots, sparks.
- **Light per ship:** cap it, or many small hits will make a ship flicker.
- **Soot** builds up slowly and stays fainter than real damage holes.
- **Sparks:** the game allows 420 at once. New effects share that limit.
- **Clouds:** the preview works out acid and bubbles pixel by pixel. That is too slow for a fight, so the game needs a cheaper way, such as a shader or ready-made textures.

## 8. Still open

- How flicker, drift and opening bubbles feel in motion
- Speed in large fights
- Whether damage holes should show weapon symbols, now that weapons are hidden outside
- Whether players should see an enemy's weapons before a fight
- Storage and armour surfaces look alike at battle size
