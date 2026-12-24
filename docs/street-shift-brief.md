# Street Shift: a driving game, and the wheel to play it with

I like driving games, and my favourite was Driver, so this is a game about driving round a city and doing jobs rather than racing. It is a first version to test the steering and the handling, so there is one small city, a free drive and a single job. Street Shift is a working title.

It runs at `/play/drive/`, and it has a poster on the games page. I haven't spent much time with it on a real tablet yet. The picture on the poster comes from the game, so if the car or the city changes, run `node scripts/drive-picture.mjs` and then `node scripts/posters.mjs street-shift`.

## How you drive

| | Drivebit or fingers | Keyboard |
|---|---|---|
| Steer | Turn the wheel | Left and right, or A and D |
| Forward, neutral and reverse | The slider, with forward furthest from you | Up or W, N, and down or S |
| Handbrake | Pull the slider towards you | Space |

With a mouse you can drag the wheel and the sliders as well.

**There are no pedals and no gears to change.** Put it in forward and the car sets off by itself, up to about 35 mph, and it eases off in corners so that you only have to think about steering. Neutral lets it roll to a stop. The game always starts in neutral, so the car waits until you are ready.

The handbrake slows the car in a straight line, slides the back round in a corner, and holds it still.

Reverse tops out at about 14 mph. If you choose it while you are going forwards, the car slows to a stop first and then backs up. The camera keeps facing forwards. When the nose is stuck against something the game tells you to use it.

## Damage

Hard knocks add up, and the meter under the speed shows how much. The metal bends where it was hit, the paint gets scratched and the headlamps smash. A damaged car is slower, with steam from the bonnet and then black smoke. About three flat-out crashes break it down entirely. In a free drive you can fix it and carry on from there, but a delivery has to be done again. Gentle bumps do nothing, and there is nothing to mend it with while you are driving yet.

Buildings, trees, lamp posts and parked cars are all solid. The parked cars don't move when you hit them.

## The Drivebit

The Drivebit is the printed wheel and sliders. The source is [Drive.scad](../models/drive/Drive.scad), which shares its clamps, sliders and pillars with the Deckbit and needs `models/deck/Deck.scad` next to it. **I haven't printed it yet**, so treat it as a work in progress.

| File | Plastic | What it is |
|---|---|---|
| `Drive-normal-frame.stl` | Normal PLA | The frame, with notches for the gears and a block that stops the wheel |
| `Drive-normal-clamps.stl` | Normal PLA | Two arms, two thumbscrews and the spring for the handbrake |
| `Drive-conductive-wheel.stl` | Conductive PLA | The steering wheel |
| `Drive-conductive-sliders.stl` | Conductive PLA, 100% infill | The two sliders. The gear slider is the one with the springy arms |
| `Drive-conductive-pillars.stl` | Conductive PLA, 100% infill | Three pillars, and the short one is for the wheel |
| `Drive-conductive-pillars-loose.stl` | Conductive PLA, 100% infill | The same but slightly thinner, in case those stick |

Everything prints without supports, the way up that it loads. The gear slider stands on its base, because its arms need the bed under them. To put it together, slide the spring under the three bars from the handbrake's end with its solid part towards the handbrake, drop in the sliders and the wheel, and then drop a pillar into each.

It is 150 x 109 mm and clamps onto a tablet held upright, from 160 to 218 mm wide. The left hand steers and the right hand works the sliders.

- **It needs 3 touches at the most**, one for each control. A standard iPad is reported to follow 11, so there is plenty of room for a stray finger.
- **The wheel's contact is at the top**, so where it is says how far the wheel is turned, from the moment you hold it. That only works for less than a full turn, so the wheel stops 135 degrees each way.
- **The gear slider clicks into three places**, 16 mm apart: forward, neutral and reverse. The screen can't see it once you let go, so the game remembers the last one, and a slider let go between two counts as the nearest.
- **The handbrake springs back.** The screen can't see it once you let go either, so letting go always takes the handbrake off, and the spring keeps the slider in step with that.

## What to test first

1. Whether the gear slider clicks firmly without being stiff. `arm_t` is how stiff the arms are, and `bump` is how far they have to bend.
2. Whether the handbrake comes all the way back. `fold_t` makes the spring stronger.
3. Whether the wheel keeps its contact all the way round.
4. Whether 135 degrees each way feels right, or whether it should turn less.

## The code

| File in `src/drive/` | What is in it |
|---|---|
| `config.ts` | Every number for this game, including where the controls are on the piece |
| `reader.ts` | Turns touches and keys into steering, a gear and the handbrake. It uses the wheel and slider tracking from Beat Deck |
| `world.ts` | The car: speed, grip, slides, collisions and damage, with nothing about the screen |
| `city.ts` | The map, which comes from the letters in `plan` in `config.ts` |
| `mission.ts` | The job. There is only one kind so far, which is to drive somewhere and stop |
| `scene.ts` | The light, the camera, smoke and tyre marks, in Three.js |
| `carModel.ts` | The shape of the car, how it bends, and the parked cars |
| `cityModel.ts` | The buildings, the roads and everything beside them |
| `textures.ts` | The brick, stone, glass, tarmac, leaves and sky. They are all worked out when the game opens, so there are no pictures to download |
| `layout.ts`, `controls.ts`, `sound.ts`, `main.ts` | Where things go, the wheel and sliders on the screen, the sound, and the page |

**The engine is Three.js**, with the car's handling written here. Bigger engines such as Babylon.js would make everybody download a lot more, and the good physics engines are WebAssembly, which the site's security rules don't allow. An arcade car is also easier to tune, and to test without a screen, when it is a page of our own rules. If the game later needs things like ramps or cars that crash into each other, a physics engine can go in behind `world.ts`, and that would need `'wasm-unsafe-eval'` adding to `script-src` in `public/_headers`.
