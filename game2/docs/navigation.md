# Navigation

Every screen has the same areas. What goes where is not up to the screen.

| Area | What it holds |
|---|---|
| Top left | One step back, by the name of where it leads, then the title |
| Top right | Report a bug, Help and Settings, on every screen |
| Middle | The content and every button that belongs to it. The main button is at the bottom right of its window |
| Bottom | Places, always the same ones in the same order, the current one lit. Nothing else |

The menu's About and privacy box has the credits, licences, contact and privacy notice. The notice also opens from the words beside where a photo or a report is about to be sent, on the scanner page too.

## Three kinds of screen

- **A place** has the bar at the bottom. Campaign: Map, Hangar, Storage. Quick battle: Battle, Hangar. Getting ready belongs to the map, the shipyard to the hangar.
- **A task** has a start and an end: drawing, first flight, a ship from a link, Help, a fight. No places, and one way out to where it was opened. A fight fills the whole screen, so its way out is Pause, in the middle at the top. Report a bug is in the Pause box and in the one with the result.
- **The menu** only asks what to play, and has its own Help, Settings and Report a bug buttons. In the campaign only the map leads to it.

The scanner page on a phone is a task with nothing around it, so it has no way out and no settings, only Report a bug and Help.

## Rules

1. The bar at the bottom only holds places. A button that changes something or leads to the next step belongs in a window.
2. A button stands in the window it affects.
3. A screen has one main button, always last in its window. In a box that asks something, the main answer stands first.
4. The top left goes one step back and says where.
5. The current place is lit. Places never move, vanish or change their name.
6. One thing has one name, and one button per screen. The ship itself may be pressed too.
7. What looks the same works the same. What can't be pressed doesn't look like a button or a tab.
8. Phones and computers may differ in size, never in which area a button belongs to.
9. A new feature first says whether it is a place, a task or part of a screen. If it is none of these, change this page on purpose instead of squeezing in a button.

All lessons look alike: how far it is and Skip at the top, the words, then Back and Next at the bottom right (`lessonHead` and `feet`).

## In the code

- `src/app/navigation.ts` says for every screen what it is, what it is called and where one step back leads. A new screen doesn't compile without its line there.
- `src/app/frame.ts` draws both bars. `placesBar` takes places only, so there is no way to put another button there.
- `src/app/game-frame.ts` puts the frame around a screen: `placeFrame` or `taskFrame`.
- `src/app/help.ts` has the few lines Help says about each screen.
- `tests/app/navigation.test.ts` checks the rules that can be checked.
