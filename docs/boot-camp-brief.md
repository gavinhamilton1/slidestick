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

It is a joystick with a ball on top, 42 mm across and 59 mm tall, and it is one piece with nothing to put together. The bottom is a shallow dome. When you tilt the rocker the dome rolls, so the spot where it meets the glass moves the way that you tilted it, and the screen sees one finger sliding.

- **Tilted**, the touch moves about 17 mm. It stops at 16 degrees, where a short slope on the rim lies flat on the glass.
- **Level**, it stands itself up again when you let go, because the weight is low down. The ball is also lower than the middle of the dome's curve, so pressing on it helps to stand it up.
- **It only needs one touch**, and it doesn't matter which way round you hold it.

Print it in conductive PLA upside down, standing on the ball, which is the way that it loads, with a brim and no supports. Use thin layers for the dome if you can, 0.1 mm or so, because the layers leave rings on a shallow curve. Then put fine sandpaper on something with a bit of give, such as a mouse mat, roll the dome round on it until you can't feel the rings, and wipe off the dust. It can scratch your screen, so please read the [safety notes](https://tapbits.fun/safety/) and fit a screen protector first.

**Print the test first.** [RockerTest.stl](../models/camp/RockerTest.stl) is the same dome on a short stick, with a bit over half the plastic, and it is enough to find out whether your screen can see it.

Tilting left or right goes one lane over, and the rocker can stay where it is, so you have to let it come back before you tilt it that way again. Sliding goes to whichever lane it is standing in. A slide looks the same as a tilt until it has gone further than a tilt can, and both go to the same lane, so it makes no difference which one it was. The game keeps track of where the rocker stands, so that it knows when it has come back to level.

The three lanes are 34 mm apart, so the screen needs to be about 104 mm wide, and it works on a tablet or an unfolded phone.

## What to test first

1. Whether the screen keeps hold of the touch. Open the Touch Lab at [tapbits.fun/play/#lab](https://tapbits.fun/play/#lab) and roll the test round. You should see one dot that follows it and never goes out, level or tilted all the way. If it goes out, a bigger `curve` puts more of the dome near the glass.
2. Whether it rolls when you push the ball, or slides instead.
3. Whether it feels smooth once it has been sanded, and stops where you expect it to. `tilt` changes how far it goes.
4. Whether it stands itself up quickly enough when you let go.
5. Whether children would rather tilt or slide to change lane, and whether forward for a jump and back for a duck feels the right way round to them.

## The code

| File in `src/camp/` | What is in it |
|---|---|
| `config.ts` | Every number for this game, including how far the rocker rolls |
| `reader.ts` | Turns touches into a lane, a jump and a duck |
| `course.ts` | Makes the course up |
| `world.ts` | The recruit, and what happens when they run into things |
| `surfaces.ts` | The mud, timber, cloth, paint, sky and signs |
| `recruit.ts` | The recruit's body and kit |
| `models.ts`, `shape.ts` | The obstacles and the camp, and what they are built with |
| `scene.ts` | The light, the camera and how the recruit moves, in Three.js like Street Shift |
| `sound.ts`, `main.ts` | The drums and other sounds, and the page |
