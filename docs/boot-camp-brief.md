# Boot Camp: an assault course, and the rocker to play it with

Kids love running games like Subway Surfers, so this is one that you play with a tapbit. A recruit runs down a military assault course with three lanes, and you have to get them round, over and under whatever is in the way. It is a first version to find out whether the controls work, and Boot Camp is a working title.

It runs at `/play/camp/`. The games page doesn't link to it yet.

## How you play

| | Rocker | Fingers or mouse | Keyboard |
|---|---|---|---|
| Change lane | Slide it left or right | Swipe left or right | Left and right, or A and D |
| Jump | Roll it forward | Swipe up | Up, W or Space |
| Duck | Roll it back, and hold it there to stay low | Swipe down, and keep your finger down | Hold down, or S |

You have three chances. Every 25 tags gives you one back, up to three. It gets faster as you go, and you leave with a rank for how far you got, from Recruit to General at 3,000 metres. Taking the rocker off the screen makes the recruit wait.

## The obstacles

| Obstacle | How to get past it |
|---|---|
| Sandbags, and a log right across the course | Jump |
| A water trench, with a rubber duck in it | Jump, and not too early |
| A net to crawl under | Duck, and stay down |
| A wall | Another lane |
| **Runaway drum**, which rolls towards you | Jump or another lane |
| **Swinging kit bag**, which goes from side to side | Watch it, and be on the other side |
| **Foam tank**, with its gun across every lane | Duck |
| **Bounce mat**, with a lorry behind it | Let it throw you over the lorry, or go round |

The course is made up as you go, and every row has a way through. The tests check that by running 60 courses for 3,000 metres each without a knock.

## The rocker

The source is [Rocker.scad](../models/camp/Rocker.scad), and the file to print is [Rocker.stl](../models/camp/Rocker.stl). **I haven't printed it yet**, so whether it rolls nicely is the first thing to find out.

It is one piece, 68 x 52 x 38 mm, with nothing to put together. Print it in conductive PLA on its side, the way that it loads, with no supports. Then lay fine sandpaper on something flat and rub the pads on it, once level and once rolled each way, and wipe off the dust. It can scratch your screen, so please read the [safety notes](https://tapbits.fun/safety/) and fit a screen protector first.

The screen can't see a piece tilt, only which pads are touching it, so the tilt has to change the pads:

- **Level**, it stands on four, which make a rectangle of 27 x 15 mm.
- **Rolled**, it tips over a ridge in the middle of two of them. Those two stay down, and a single pad lands 17.5 mm beyond them, which makes a triangle that points the way it was rolled.

So there are always at least two pads down, and it needs four touches at the most. It can be up to about 20 degrees crooked, and any one pad can be missed when it is level.

The three lanes are 34 mm apart, so the screen needs to be about 106 mm wide, and it works on a tablet or an unfolded phone.

## What to test first

1. Whether it rolls when you push the handle, or slides instead. `tall` makes the handle higher, which helps it to roll.
2. Whether 15 degrees is enough to feel. `roll` changes it.
3. Whether all four pads show when it is level. The Touch Lab at [tapbits.fun/play/#lab](https://tapbits.fun/play/#lab) shows every touch.
4. Whether forward for a jump and back for a duck feels the right way round to children.

## The code

| File in `src/camp/` | What is in it |
|---|---|
| `config.ts` | Every number for this game, including where the pads are on the rocker |
| `reader.ts` | Turns touches into a lane, a jump and a duck |
| `course.ts` | Makes the course up |
| `world.ts` | The recruit, and what happens when they run into things |
| `models.ts`, `scene.ts` | The drawing, in Three.js like Street Shift |
| `sound.ts`, `main.ts` | The drums and other sounds, and the page |
