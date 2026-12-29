# The game, version 3

What the game is and which rules hold it together. How the code is built is in [architecture.md](architecture.md). Numbers live in the code, next to why they are what they are.

## Two games in one, kept apart

| | Campaign | Quick battle |
|---|---|---|
| Ships | Its own hangar. A ship is a plan until it is built | Its own hangar. Every ship flies at once |
| Materials, classes, unlocking | Yes | None of it |
| What a fight brings | Materials, places in the fleet, new classes | Nothing. It is for fun and for trying things |
| Ships on offer | Ready-made plans to finish | The same plans, the classic ships, and every campaign enemy |

Nothing that happens in one changes the other. A drawing moves between them only as a copy the player asks for. The code follows this: see the table of screens in architecture.md; a test keeps the two from importing each other.

## Classes and points

Every weapon and defence field is worth 3 points, every engine and energy field 1. A class limits those points and the size of single blocks. All ships of a class cost the same fleet points (scout 1, frigate 3, cruiser 10), whatever stands on their fields. A better weapon of the same size never changes a fleet.

## Sizes

A part fills its whole field, and a field has any size. The type sets the smallest one (a pulsar needs 2 by 2) and what size is good for. A wide engine turns, a tall one pushes. A long weapon reaches further and shoots faster, a wide one hits harder. One big box is better than several small ones on the same squares, which is what makes awkward shapes interesting. In the sizes of Event Horizon every part has the original's numbers.

A part never changes the shape of a field by itself. One that doesn't fit says what it needs.

## Turning weapons

Weapons point forward for free. Half or all the way to a side takes power from an **aiming unit**: every square of a turned weapon uses some, and larger units have more per square. Power to spare lets weapons swing further. With too little power all turned weapons fire forward until there is enough, and the shipyard says how much is missing. A notch on paper means all the way to that side; everything else is set on screen, after the scan or in the shipyard.

## Materials

Because fleet points ignore which weapon is fitted, materials hold strong weapons back. The more a weapon wins at equal points, the more it costs. A part is unlocked once every material it needs was found, so symbols open up when they can really be used.

What a weapon needs besides metal goes by its **symbol, never by its size**. So whoever can use a symbol can already save up for its largest version:

| Material | Weapons |
|---|---|
| Only metal | Cannons |
| Crystal | Lasers |
| Isotopes | Rockets, missiles, torpedoes, shotguns |
| Plasma | Area weapons |

- **A ship has to be built before it can fly,** every copy of it too. Drawn and ready-made ships cost the same.
- **Nothing is ever lost.** Losing a fight costs nothing but the time, and the enemies destroyed in it still bring scrap: half the metal a win would bring, for the share of the enemy fleet that was destroyed (`SCRAP` in `core/campaign/progress.ts`). Only metal, so rare materials still have to be won. Changing a built ship costs or returns the difference. Scrapping gives everything back. So nobody can get stuck.
- **Copies are possible but not the point.** "Build another" is there, but quiet. Every different design in a fleet adds 10 percent to what a win brings, up to 30.

## Empty fields and unused hull

- An **empty field** is room for a part. It weighs, does, costs and counts nothing. Ready-made plans come with some, and with points left, because the player is meant to finish them. The player adds more in the shipyard. Drawings never make any: a drawn box that the player calls empty is plain hull.
- **Unused hull** is hull with no box on it. It earns modifiers.

## Modifiers

**A ship has one modifier.** There are four ways to earn it, each with up to three levels, and the player picks from everything the ship has earned. All are always on offer, so scanning the same drawing twice can’t bring a better one.

| Earned by | Modifier | Does |
|---|---|---|
| Complicated fields: the biggest blocks don’t fit | Quick loaders | Faster shots |
| Complicated fields | Living hull | Armour grows back during the fight |
| Guns and engines apart: 1, 2 or 3 free squares between any two, at least four of them | Thrifty guns | Cheaper shots |
| Tanks at the ends of 2, 3 or 4 separate arms | Deep tanks | More energy |
| Unused hull | Strong engines | More speed and turning |
| Unused hull | Simple frame | Takes less metal to build |

**An arm** (`core/ship/arms.ts`) is a group of tanks at least 4 (scout), 6 (frigate) or 9 (cruiser) squares from the middle of the reactors, measured along the hull, so bent arms count in full. Two arms are at least 45° apart, seen from that middle. At least 30 percent of the straight line between neighbouring arms is open space, or a large plate with tanks in its corners would do; arms at least 135° apart are exempt, because the ship itself lies between them. That lets a long bar with tanks at both ends count as two arms, but never more. Each arm holds at least half of an even share of the tanks. The rule rewards wings, forks, stars and hooks instead of rectangles. One arm is only a tail, and fights showed that a tail is no weakness.

In computer fights, frigates and cruisers with arms win 5 to 10 of 100 fights less than the same blocks laid out compactly, and 15 percent a level brings most of them close to even. Scouts hold so little energy that the bonus hardly helps them.

Scouts only use the smallest blocks, so they can’t earn anything with complicated fields. Modifiers should make an awkward ship about as good as a compact one, not better. Each one changes the look of the ship: see [look.md](look.md). Ships saved with two modifiers keep the one they earn more levels for.

## The campaign

Three sectors, one for each class, eight missions each. The last mission of the Rim and the Belt is a ship of the next class, to be beaten with the class the player has. Winning it unlocks that class. A mission that was won can be flown again against a new patrol for 40 percent of the materials. Enemies get better weapons and better pilots further in.

Six enemies have a modifier at level 3, each on the shape that earns it, so that players see what an odd shape can bring: Paper Plane (strong engines), Easel (simple frame), Stapler (quick loaders), Pantograph (thrifty guns), Fountain Pen (deep tanks) and Inkblot (living hull). Every one waits in a mission. A simple frame only makes a ship cheaper, so for an Easel it is just the look.

Pace: first wins alone don't pay for everything. The whole map should take 60 to 90 fights, with roughly five fights between new ships. `npm run balance:campaign` measures it with computer pilots; people will need more or fewer.

## The demo

`npm run build:demo` ends the campaign with the Rim: eight missions, about 20 fights, and frigates as the last reward. Quick battle has every ship, so what comes later can be seen. `demoOf` in `core/campaign/missions.ts` is the only place that decides this.

## The way through the game

Where buttons and ways back stand is in [navigation.md](navigation.md).

The start menu only asks what to play. In the campaign the map is home: pick a fight, get ready, fight, and come back to the map. The hangar has the ships, the shipyard changes one of them. Someone who goes to the hangar while getting ready finds a way back to that fight, also from the shipyard. A fight that was won gives way to the next one further on; fights that were passed by wait on the map. Every screen shows only what its step needs, so materials stand in Storage and where something is built.

The rust-coloured button is always the next step. In the hangar a ship is built, then it leads to the fight; the shipyard does the same. Pressing the ship itself opens it in the shipyard, and "Change this ship" does so too. After a double click, nothing may be lost or left behind by accident.

What is chosen for a fight stays chosen. A mission with limits keeps its own choice, so a fight for one ship doesn't send the others home, and a ship that was just built joins if there is room.

Drawn by hand, the two sides of a hull never match. Where the boxes are mirrored, in the whole ship or only in a part such as the engines, the hull is made even too, unless its lines differ so much that it must be meant. The player can go back to their own lines at once. Boxes are never changed without asking: the check only points at places where left and right differ.

Held sideways, a phone gives the game the whole screen as soon as it is turned, or from the first press on where the browser wants one. An iPhone only does so when the game is opened from its home screen; Settings says how.

A phone that scans the code on a computer opens the scanner page, not the game: how to draw, and scanning. The ship goes to the computer. Linking devices may come later.

On a touch screen the stick appears under the thumb and says where to go, not how fast: the ship turns that way and pushes by itself once its nose is almost there (`screens/battle/stick.ts`). A pull of 8 pixels is enough. Its centre stays where the thumb came down until it is lifted, and the knob is always under the thumb. Pause and the boxes it opens work while the stick is held. Its knob lights up while the engines push. Letting go glides.

On a phone held upright the fight stays in the upper two thirds, above the thumbs.

In the shipyard a drag across free hull draws a field. Pressing a field shows what every part would do at that size, and its edges can be pulled. Parts are also dragged onto fields, from field to field to swap them, and off the ship to take them out. Both sides change together unless the player asks for one side.

After a scan the player corrects the boxes right on the page: they are pulled at every side, dragged, drawn, deleted, split, joined and turned, and every step can be undone. The box in the player's hand is right, and others make room for it. `scan-corrections.md` lists what players see, what they try first, and what happens. Where a place could be one box or two, the scanner asks instead of guessing. The question shows only the two outlines on the photo, not the symbols that were read in them: those are often wrong too, and then neither answer looks right. When both outlines are wrong, the player draws the box with a finger across the page. The same button is there for every wrong or missing box. Where the server is set to keep scans, what players correct is kept with the photo, so that the scanner can be made better; the game says so before the photo.

## Help for new players

Help comes one thing at a time, where it is needed, and every bit of it can be skipped. Many players don't read it, so what matters is also shown and asked for, not only written.

- **The first flight** shows what to press: the keys light up, or a thumb moves on a phone, and a bar fills while the player does it. A step ends only when it was done. While the energy is to be emptied it doesn't flow back, so short bursts get there as well.
- **Another ship.** Many think one ship is all they can have. As soon as the fleet has room and there is metal for one, the map, the hangar, the fleet and the end of a fight all have the button "Build another ship" (`app/campaign/room.ts`).
- **Drawing, step by step.** Whoever has never drawn a ship gets seven short steps before the camera: the paper, one kind of box at a time, then the hull. A step shows one box with its number and its size along its sides, and nothing else: with whole ships beside it, players counted boxes that weren't meant. The player decides where the boxes go; three very different ships at the start and at the hull show that. "Show me one to copy" switches to one exact ship and back at any step; it is never the default. The numbers are called a good start, and the points used are shown, because points are the only real limit.
- **Which paper** is the first question (`paper-kind.ts`). On normal squared paper 2 by 2 squares are one square of the ship, and then every size in the help is doubled, so that nobody has to convert. Paper printed from the game counts one to one. Printing chooses that by itself, and a switch on Parts and Lists changes it.
- **Parts** shows what the player can draw now, large, with how to draw it and every size it may have, as wide × high. What comes later is folded away with the reason. Quick battles show everything. The photo page shows the same parts small.
- **Lists** give the boxes for a class and a kind of ship, from parts that were found and can be paid for. They never say where the boxes go. Boxes can be ticked off while drawing, and after the scan the game says what is still missing. It only advises.
- **Small squares after a photo.** There is no mark to draw for 2 by 2. A ship with any odd size or place can't be meant like that, and hardly any ship has only even ones by chance. Where the drawing could be either, what the player said about their paper decides. The player is only asked when nothing was said, or when the scanner is sure of the other size, with both grids over their own drawing. "Size of the squares" on the check page changes it at any time.
- **Boxes between the squares.** On small squares people start a box on any line, for example to centre a gun. The scanner finds those too and puts them on whole squares, half a square of the ship away (`server/scanner/shifted.py`). Boxes drawn together move together, and the way is chosen that keeps them touching, both sides alike and the ship inside its line. It isn't asked first, because the ship is right either way; the check page says how many were moved, thin lines show where they were drawn, and a button puts one on the other side. A box of an odd size, such as 2 by 3, is asked about. No box that was read may vanish without a word.
- **Printed paper** has 23 by 23 squares of 8 mm, enough for every ready ship: at 5 mm the scanner lost most small ships when the whole page was in the photo. Below them is a cheat sheet (`sheet-key.ts`): the symbols that can be drawn with their sizes, up to three ships the player can pay for right now or the chosen list, how to earn each modifier the open classes can have, and the classes. It uses the letters and bent corners of the game, pale and without dark areas. No frame may close, because the scanner takes closed boxes for parts. After changing it, make the pictures again with `tools/sheet.ts` and run the scanner's sheet test.
- **A phone** that scans the code sees the same parts and the same list.
- **Checking a scan** shows only the likely answers. Once all is read, it names the one most important thing that is missing: a weapon, an engine, a reactor or a tank. Split, join and turn are behind "The box is wrong".
- **The first visit to a hangar** without a ship begins with a box that recommends drawing one; drawing is the main button there. Where photos can't be read, a ready-made ship is. With the first ship a short look around lights up the list, the ship, its bars, Build and the way to a fight (`ships/tour.ts`). It goes on when the player does what it says, also after a visit to the shipyard. Help brings it back.
- **The first visit to the shipyard** is a lesson of five steps above the ship. It waits for the player to do things and skips what they have done already. Help brings it back.
- **Tips** in the shipyard name one change, say what it brings and what it costs, and have a button that makes it. A tip never asks for more than the player owns. Order: a part that can't be had yet, something the ship can't do without, an empty field, a newly found material.
- **The hangar** has one piece of advice for the chosen ship: which fight brings what is missing, or that there is room for another ship.
- Settings can switch tips off.

## Sound

Dull and mechanical, like an old ship heard through its own hull. Everything is made in the browser from tones and noise (`src/sound/`), so there are no files and nobody else's rights. The player's own ship is louder than the others, and what happens on the left is heard on the left. No music yet.

## Look

See [look.md](look.md).

## Words

Short, plain, friendly. No exclamation marks, no dashes as pauses, no jargon ("hangar", "shipyard", "places in a fleet", "materials", "plan", "build", "take apart", "empty field", "patrol" are the words to use). Say what to do next. "Can't" is written with ’.
