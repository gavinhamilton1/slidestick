# Boot Camp: an assault course, and the rocker to play it with

Kids love running games like Subway Surfers, so this is one that you play with a tapbit. A recruit runs down a military assault course with three lanes, and you have to get them round, over and under whatever is in the way. It is a first version to find out whether the controls work, and Boot Camp is a working title.

It runs at `/play/camp/`, and it has a poster on the games page. The picture on the poster comes from the game, so if the recruit or the camp changes, run `node scripts/camp-picture.mjs` and then `node scripts/posters.mjs boot-camp`.

## How you play

| | Rocker | Fingers or mouse | Keyboard |
|---|---|---|---|
| Change lane | Tilt it left or right, or slide it to the lane | Swipe left or right | Left and right, or A and D |
| Jump | Tilt it forward | Swipe up | Up, W or Space |
| Duck | Tilt it back, and hold it there to stay low | Swipe down, and keep your finger down | Hold down, or S |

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
| **Bounce mat**, with an army truck behind it | Let it throw you over the truck, or go round |

The course is made up as you go, and every row has a way through. The tests check that by running 60 courses for 3,000 metres each without a knock.

## How it looks

It is late afternoon at a muddy training camp in a pine forest. The recruit is 1.8 metres tall with a camouflage uniform, a helmet, a pack and boots, and is one jointed body, so their knees and elbows bend smoothly. They slide on one hip to duck, and sit down in the mud when they are out. Nobody has a weapon, and the only gun fires foam.

Beside the course there are tents, huts, watchtowers, targets, crates and a wire fence. They come in four stretches of 54 metres that repeat in turn.

All of the surfaces, such as the mud, timber, canvas and chipped paint, are worked out when the game opens, in the same way as Street Shift, so there are no pictures to download. It draws fewer pixels if the device can't keep up, and I haven't tried this version on a tablet yet.

## The rocker

The source is [Rocker.scad](../models/camp/Rocker.scad), and the file to print is [Rocker.stl](../models/camp/Rocker.stl). **I haven't printed it yet**, so whether it tilts nicely is the first thing to find out.

It is a joystick with a ball on top, 71 mm across and 76 mm tall, and it is one piece with nothing to put together. Print it in conductive PLA upside down, standing on the ball, which is the way that it loads, with a brim and no supports. Then lay fine sandpaper on something flat and rub the pads on it, once level and once tilted each way, and wipe off the dust. It can scratch your screen, so please read the [safety notes](https://tapbits.fun/safety/) and fit a screen protector first.

The screen can't see a piece tilt, only which pads are touching it, so the tilt has to change the pads:

- **Level**, it stands on four, which make a square of 22 mm.
- **Tilted**, it tips 17 degrees over one side of the square. The two pads on that side stay down, and a single pad lands 12 mm beyond them, which makes a triangle that points the way it was tilted.

So there are always at least two pads down, and it needs four touches at the most. It can be up to about 20 degrees crooked, and any one pad can be missed when it is level. The weight is low down, so it should stand itself up again when you let go.

Tilting left or right goes one lane over, and the rocker can stay where it is, so you have to let it come back before you tilt it again. Sliding goes to whichever lane it is standing in. If you use both, the lane that you slide to is the one that counts, so tilting it by accident as you slide doesn't take you two lanes over.

The three lanes are 34 mm apart, so the screen needs to be about 104 mm wide, and it works on a tablet or an unfolded phone.

## What to test first

1. Whether it tips when you push the ball, and slides when you hold it lower down by the base. `tall` makes the ball higher, which helps it to tip.
2. Whether 17 degrees is enough to feel. `tilt` changes it.
3. Whether it tips over one side cleanly, or wobbles onto a corner when you push it between two directions.
4. Whether all four pads show when it is level. The Touch Lab at [tapbits.fun/play/#lab](https://tapbits.fun/play/#lab) shows every touch.
5. Whether children would rather tilt or slide to change lane, and whether forward for a jump and back for a duck feels the right way round to them.

## The code

| File in `src/camp/` | What is in it |
|---|---|
| `config.ts` | Every number for this game, including where the pads are on the rocker |
| `reader.ts` | Turns touches into a lane, a jump and a duck |
| `course.ts` | Makes the course up |
| `world.ts` | The recruit, and what happens when they run into things |
| `surfaces.ts` | The mud, timber, cloth, paint, sky and signs |
| `recruit.ts` | The recruit's body and kit |
| `models.ts`, `shape.ts` | The obstacles and the camp, and what they are built with |
| `scene.ts` | The light, the camera and how the recruit moves, in Three.js like Street Shift |
| `sound.ts`, `main.ts` | The drums and other sounds, and the page |
