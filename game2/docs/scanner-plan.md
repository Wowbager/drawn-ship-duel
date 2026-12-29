# A better scanner: plan

Written 28 December 2026. Numbers marked *(estimate)* were not measured. **Built on 29 December:** step 0, and step 3 with a separate network for every box, but as a second look after the old reader. The results are in `server/README.md`. The page network, real training sheets from more people and calibrated questions are still open.

## The short version

The scanner finds the squares and boxes well. It fails at **reading symbols in boxes one square wide** and at **choosing between boxes that overlap**. A larger network alone doesn't fix that: one was tried and was no better on real drawings. What should change, in order of expected gain:

1. **What the network sees:** the page at 64 pixels a square instead of 32, with colour, not only a black and white pen mask.
2. **What it learns from:** made-up *photos* that pass through the same steps as real ones, plus real drawings from more hands.
3. **The network:** one small convolutional network that looks at the whole page and knows where the printed squares are, instead of judging every box alone.
4. **The choice of boxes:** one calculation with honest probabilities, instead of hand-set weights.

## Where it goes wrong today

Measured on the 15 kept scans that a player finished: 208 boxes, 13 different drawings, only a few hands.

| Stage | Result | Verdict |
|---|---|---|
| Finding the squares | all 19 kept photos straightened | good, but slow |
| Right box among the candidates | 208 of 208 | solved, keep it |
| Right box chosen | 195 of 208 | **13 lost** |
| Right symbol, when given the right box | 193 of 208 | **15 wrong, 13 of them real mistakes** |
| Right symbol in the first three guesses | 205 of 208 | the information is mostly there |

- **All 13 real symbol mistakes are in boxes one square wide**: 13 of 126, against none of 82 in larger ones.
- **The other two aren't mistakes.** The drawings show engines; the player changed them to reactors afterwards. Kept answers need a look before anything learns from them.
- **A person can read nearly all 13 from the straightened photo.**

### Tried, so we don't have to again

| Idea | Result |
|---|---|
| Thinner pen lines in the mask | No help: 15 to 26 wrong instead of 15. Training pages already have lines as thick as real ones |
| A convolutional network on the same two 40 × 40 views | Made-up boxes: 98.5% instead of 90.0%. **Real boxes: 14 wrong instead of 15** |
| Both together | 12 wrong. Too small a difference to mean anything |

That network came from the GPU test on `edu-ai2`, fully trained in 10 rounds. The gap between made-up and real is the main finding: **better scores on made-up drawings prove nothing.**

### Time

Between 1.7 and 10 seconds of processor time a photo. While other work ran on the computer, one took 24 seconds; the limit is 25. In the slowest photo, following the squares took 8.4 of 9.7 seconds, 5.2 of them in one plain Python loop (`_trust` in `grid.py`). The page is also read four times, once for each way up.

## The new path

```
photo
 1  find and follow the squares         kept, faster; corner marks on our own sheet
 2  straighten to 64 px a square        new: 5 layers instead of one mask
 3  page network, one pass              new: features for the whole page
 4  candidate boxes                     kept as it is
 5  read every candidate                new: symbol, direction, "no box"
 6  choose the best set of boxes        same solver, honest probabilities
 7  ask the player where in doubt       new limit, set by measuring
```

### 1. Squares

- Rewrite `_trust` with arrays, and stop early when the first grid is clear.
- Put four corner marks (ArUco, already in our OpenCV) on the printed sheet. They give place, angle and way up at once. Paper without them works as today.
- No network here. Only if more than 2% of real photos fail at this stage is a small one worth it.

### 2. Preparation

Photos have 52 to 160 pixels a square, 82 in the middle. Reducing them to 32 throws detail away exactly where symbols are smallest. The new page has 64, and these layers:

| Layer | Why |
|---|---|
| Three colours, with uneven light divided out | Keeps faint strokes and gaps that a mask closes |
| Pen mask, as now | A strong hint, but no longer the only truth |
| Distance to the nearest printed line | Tells a border from a stroke, and print from pen |

The mask stays at full strength for the hull, notches and close-ups, which work.

### 3 and 5. The network

**A shared convolutional network over the page, then a small reader for each candidate.**

- **Body:** a small residual network with a U-shaped return path, 1 to 3 million weights *(estimate)*, cut to the drawing. Its output has 8 cells a square, lined up with the print.
- **For each candidate:** features from inside the box in its *own proportions*, a ring of half a square around it, and its size. Today a 1 × 2 box is squeezed into a square picture.
- **Answers:** symbol or "no box", direction of fire, and for every edge of a square whether a border runs there. The edges teach the difference between a border, a hull line and a symbol's stroke, which is what the 13 wrong choices are about.
- **Way up:** one extra answer for the whole page, instead of reading it four times. If it is unsure, the two likeliest are read.

| Alternative | Why not |
|---|---|
| Larger network on today's views | Tried: no gain on real drawings |
| Separate network for every box, 64 px and colour | Simpler, and **the stepping stone**: if it does as well as the page network, it stays |
| Ready-made detector such as YOLO | Finds loose boxes; ours must sit exactly on the squares, and finding them is solved |
| Large vision model over the internet | Photos would leave the server, against what players are promised; costs money for each scan |

**Where it runs.** Training: the Quadro P5000 on `edu-ai2`. The small test network took about 190 seconds a round, so ten rounds take about half an hour. Playing: the processor of whatever server has the game, through `cv2.dnn`, which is already installed. No new package on the server, no GPU needed. Exporting needs `onnx` on the training computer only. Check early that both give the same answers.

### 6. Choosing boxes

The solver in `boxes.py` finds the best set exactly and stays. What it adds up changes: the logarithm of the network's probabilities, plus evidence from the edges, the mirrored twin, and what sizes exist. That replaces hand-set numbers such as `ALIKE`, `STOCKY` and `good - 0.4`. What the player owns may tip a close call, never more.

### 7. Asking

Calibrate on real drawings that weren't trained on, then set `SURE` so that at most 1 box in 100 is wrong without a question. When a player corrects a symbol, read the doubtful ones on that page again with this in mind: people draw a symbol the same way every time.

## Drawings to learn from

This is the largest part of the work and probably most of the gain.

**Real ones.** A printed sheet with corner marks and a number that says what belongs where, so nobody has to label it. Mostly 1 × 1, 1 × 2 and 2 × 1 boxes, some touching, some with a hull line past them.

- Goal: 10 people, two sheets of about 60 boxes, three photos each in different light. That is 1200 drawn boxes, against 208 now.
- Split by **person**, never by photo: 6 to learn from, 2 to tune, 2 locked away for the final check. The 13 drawings we have stay a test.
- Only from people who agreed. Players' photos on other servers are still never kept.

**Made-up ones.** Today they are pen masks drawn directly, so they never pass through the camera, the light or our own pen finder. Instead:

1. Draw paper, print and pen in colour, with pressure, gaps, overshoot and boxes a little off the lines.
2. Photograph it: angle, bend, shadow, blur, noise, JPEG.
3. Send it through the real steps 1 and 2.
4. Use strokes cut from real training sheets, bent and placed in other boxes.

`tests/made.py` stays separate, so the tests don't check the network with its own lessons.

## Order of work

Each step has a gate. If it isn't passed, stop and look before going on.

| | Step | Gate |
|---|---|---|
| 0 | **Measure properly.** Correct the kept answers, count by drawing and not by photo, report each stage by itself | Same numbers twice in a row |
| 1 | **Speed.** `_trust`, early stop | Same readings; slowest kept photo under 5 s |
| 2 | **Sheet and real drawings** | 1000 boxes from 8 people or more |
| 3 | **New page and made-up photos**, tried with a separate network for every box | Mistakes in narrow boxes halved on people it never saw |
| 4 | **Page network** with edges and way up | Clearly fewer wrong choices than step 3, or step 3 stays |
| 5 | **Probabilities and questions** | At most 1 in 100 wrong without asking, and no more questions than now |
| 6 | **Switch over.** Old and new side by side on all kept scans, old one kept for a while | Better on real drawings, no worse in any group of `--full` |

In step 3, change **one thing at a time**, so we know what helped: 64 pixels, then colour, then distance to print, then made-up photos, then real drawings.

## Goals

| | Now | Goal |
|---|---|---|
| Symbol wrong, right box given | 13 of 206 (6%) | under 2% |
| Wrong box chosen | 13 of 208 (6%) | under 2% |
| Wrong without asking | 7 of 208 (3%) | under 1% |
| Slowest photo, processor time | 10 s | under 3 s |

With 208 boxes, 6% could really be anything from 3% to 10%. That is why step 2 comes before the network: without it we couldn't tell whether anything got better.

## Risks

- **Too few hands.** Ten people is little. More people help more than more sheets from the same ones.
- **Slower on a weak processor.** Four times the pixels. Cutting to the drawing and reading once instead of four times should pay for it *(estimate)*; measure in step 3, before the page network.
- **Another change is under way.** The scanner is being taught ships whose squares are two printed squares wide (`scale`). Finish that first. Steps 3 and 4 must know which size counts as one square.
