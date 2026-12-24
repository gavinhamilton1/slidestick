# Street Shift: a driving game, and the wheel to play it with

I like driving games, and my favourite was Driver, so this is a game about driving round a city and doing jobs rather than racing. It is a first version to test the steering and the handling, so there is one small city, a free drive and a single job. Street Shift is a working title.

It runs at `/play/drive/`. The games page doesn't link to it yet, because it needs a poster and some time on a real tablet first.

## How you drive

| | Printed wheel or fingers | Keyboard |
|---|---|---|
| Go | Hold the wheel | Up, or W |
| Steer | Turn the wheel | Left and right, or A and D |
| Gears | The slider, with reverse nearest to you and then first | 1 to 4, and R for reverse |
| Handbrake | Pull the slider towards you | Space, or down |

With a mouse you can drag the wheel and the sliders as well.

**There are no pedals.** The screen only sees the printed wheel while your hand is on it, so holding the wheel is what makes the car go, and letting go lets it roll to a stop. The gear decides how hard it pulls and how fast it can get:

| Gear | Top speed | What it is for |
|---|---|---|
| 1 | 21 mph | Pulling away and tight corners |
| 2 | 39 mph | Most of the city |
| 3 | 58 mph | The long roads |
| 4 | 78 mph | Flat out, although there is hardly room for it yet |

A high gear at a low speed hardly pulls at all, and changing down when you are going too fast slows the car. The handbrake slows it in a straight line, slides the back round in a corner, and holds it still.

Reverse tops out at about 14 mph. If you choose it while you are going forwards, the car slows to a stop first and then backs up. The camera turns round to look out of the back until you choose another gear. When the nose is stuck against something the game tells you to use it.

## The printed wheel

The source is [Drive.scad](../models/drive/Drive.scad), which shares its clamps, sliders and pillars with the DJ deck and needs `models/deck/Deck.scad` next to it. **I haven't printed it yet**, so treat it as a work in progress.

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
- **The gear slider clicks into five places**, 12 mm apart: reverse and then the four gears. The screen can't see it once you let go, so the game remembers the last gear, and a slider let go between two counts as the nearest.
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
| `world.ts` | The car: speed, grip, slides and collisions, with nothing about the screen |
| `city.ts` | The map, which comes from the letters in `plan` in `config.ts` |
| `mission.ts` | The job. There is only one kind so far, which is to drive somewhere and stop |
| `scene.ts` | The drawing, in Three.js |
| `layout.ts`, `controls.ts`, `sound.ts`, `main.ts` | Where things go, the wheel and sliders on the screen, the sound, and the page |

**The engine is Three.js**, with the car's handling written here. Bigger engines such as Babylon.js would make everybody download a lot more, and the good physics engines are WebAssembly, which the site's security rules don't allow. An arcade car is also easier to tune, and to test without a screen, when it is a page of our own rules. If the game later needs things like ramps or cars that crash into each other, a physics engine can go in behind `world.ts`, and that would need `'wasm-unsafe-eval'` adding to `script-src` in `public/_headers`.
