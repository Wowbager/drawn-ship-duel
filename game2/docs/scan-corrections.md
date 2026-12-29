# Correcting a scan

When a player sees something wrong, the first thing they try should work. Nobody should have to learn an order of steps, such as deleting one box before another can grow.

## Rules

1. **The box in the player's hand is right.** Whatever lies where it goes makes room: covered boxes are gone, others keep the largest part that is left. While the finger is still down, everything comes back when it goes back.
2. **Nothing blocks silently.** A drag, a press or a key either does what it looks like or can be seen not to.
3. **A box with a new size or place is read again** in the background. What the player has said a box is always stands, unless no such part exists at the new size. Without the server the player is asked.
4. **Only sure things are added without asking.** That is the free half when a box is made smaller, and a box beside a chosen one that was pressed. The second reading must be as sure as a clear box in a scan. The hull line often looks like a box, but never with a sure symbol in it: 0 of 89 empty places, against 25 of 28 real boxes (measured 2026-12-29).
5. **Everything can be undone**, with the button on the page or Ctrl+Z.
6. **A finger scrolls, unless it is on the chosen box.** A mouse has a wheel for scrolling, so it can drag any box and draw on free paper at once.

## What players see, and what they try

"Before" is the state until 2026-12-29. Every line was tried in a browser on a real photo with that mistake put into its reading.

| What is wrong | What they try first | Before | Now |
|---|---|---|---|
| One box was read as two | Pull a corner or a side of one over the other | no | yes |
| | Pull the smaller one over the larger one | no | yes |
| | Press + for the width | no | yes |
| | Drag one half onto the other, with the mouse or on a phone | no | yes |
| | Draw a frame around both | no | yes, with a mouse; on a phone after "Draw the box myself" |
| | Press both with Ctrl or Shift | no | yes |
| | Delete one with the key, then enlarge the other | no | yes |
| | "Join with another" | yes | yes |
| One box was read as four | Pull one over all of them | no | yes |
| Two boxes were read as one | Make it smaller, by pulling or with − | the other half stayed empty | the other half appears by itself when it is clear |
| | Make it smaller, then press the free place | yes | yes |
| | "Split in two" | yes | yes |
| The line between two boxes is wrong | Pull the smaller one over the line | no | yes |
| | Pull one back, then the other after it | yes | yes |
| A box is in the wrong place | Drag it | no | yes |
| | Pull its sides, one after another | yes | yes |
| | Press it although it is chosen already, then drag it | no | yes |
| A box has the wrong size | Pull any corner or side | only two corners | yes |
| A box is missing | Press the place | yes | yes |
| | Press it while another box is chosen | no, only let go of that one | yes when it is clear, otherwise with a second press |
| | Draw a frame around it | no | yes, with a mouse |
| | "Draw a missing box" | yes | yes |
| There is a box too many | Delete or Backspace | no | yes |
| | Look for a delete button | no | yes |
| | Choose "Empty" | yes | yes |
| The symbol is wrong | Press the box, choose another symbol | yes | yes |
| They did something wrong themselves | Ctrl+Z, or an Undo button | no | yes |
| | Pull back before letting go | yes | yes, and neighbours come back |
| Something is too small to see | Zoom with two fingers, Ctrl and the wheel, or a button | no | yes; the buttons only on larger screens |

These must change nothing: a shaky press, a press beside the ship or near the hull line to let go of a box, a finger that scrolls.

## What still doesn't work

- Drawing on free paper with one finger, without a button: one finger scrolls there.
- Drawing a frame inside a box that is too large: this drags the box. "Draw the box myself" does it.
- Dragging a box off the page to delete it. It stops at the edge.
- Dragging a symbol from the list onto a box.
- Turning the page or changing the size of the squares still reads everything anew, and corrections are lost. The game asks first.

## In the code

`draw/work.ts` has the rules without a browser: `resize`, `move`, `merge` and `put` change boxes, `toRead` and `freed` say what has to be read again. `draw/page.ts` decides what a press or a drag means, `draw/check.ts` reads again and keeps the steps for Undo. The rules are tested in `tests/draw/work.test.ts`.
