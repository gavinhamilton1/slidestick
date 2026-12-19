# Slidestick

Touchscreens are great for tapping and swiping but they give you nothing to hold on to, so I designed the Slidestick: a 3D printed controller that sits on the glass of a tablet. You slide it to move, twist it to turn, press the button on top to fire and lift it off to pause. It is printed in conductive PLA with no electronics at all, and the screen sees its pads as fingertips.

This repo has the 3D model, the code that tracks the piece and the first game for it, **Rocket Blaster**. The game also plays with a mouse and keyboard, so you can try it before you print anything.

> **Where this is today:** the v4 design has been modelled but I haven't tested it on a screen yet, and the tracking and the game have only been run against a simulator. If you print one now you are very welcome to, but expect the design to change.

## Try the game

You will need Node 22 or later.

```bash
git clone https://github.com/gavinhamilton1/slidestick.git
cd slidestick
npm install
npm run dev
```

Open the address it prints and choose **Play**.

| Input | Action |
|---|---|
| Mouse | Move |
| Q and E, or the wheel | Turn |
| Space or click | Fire, one shot per press |
| L | Lift the piece to pause, then L again to put it back |
| R | Let go, which slows time, then R again to grip |
| N | Add 1 mm of noise, to imitate a poor touchscreen |

The boss only takes damage through the gap in its ring, so you need to circle it and keep the nose pointed inwards.

## Print a Slidestick

The model is in [Slidestick.scad](Slidestick.scad) (the OpenSCAD source) and [Slidestick.stl](Slidestick.stl), which has both parts laid out ready to print.

1. Print both parts in **conductive PLA** without supports. The base prints with its pads up and the cap prints with its top face down.
2. Flip the base over onto the cap, so that the trigger foot goes through the hole in the nose, the post goes into the centre plunger and the keys go into the slots.

Printers vary, so if the fit or the feel is off these are the values in the `.scad` file I would look at first:

| Value | Changes |
|---|---|
| `key_fit` | How tightly the two parts join |
| `hinge_t` | How hard the button is to press |
| `spring_t` | How strong the centre spring is (one 0.3 mm layer or two 0.15 mm layers) |
| `post_gap` | Raise it if the centre plunger sticks |

### How it works

The piece has no capacitance of its own and simply carries the touch of your hand, which means the screen only sees the pads while you are holding it. Each pad has a specific job:

| Pad | Job |
|---|---|
| `TAIL`, `LEFT`, `RIGHT` | Always on the glass, and their uneven triangle gives the direction |
| `LIFT` | On a spring in the centre, so it leaves the glass last and we can tell a lift from letting go |
| `FIRE` | Under the nose, and touches the glass only while the button is pressed |

## Use it on a tablet

I would recommend a tablet. iPhones only track five touches and the Slidestick can use all of them, so one stray finger is enough to lose tracking.

1. Put the tablet on the same network as your computer, run `npm run dev` and open the `Network` address it prints. If it doesn't load, check that your firewall allows Node.
2. On an iPad, turn off **Four & Five Finger Gestures** in Settings, under Multitasking & Gestures, otherwise iPadOS can cancel the touches.
3. Open **Touch Lab**, choose your Slidestick, tap **Calibrate** and hold it still for one second.

The Touch Lab shows every pad live, and **Start test** asks for 10 releases and 10 lifts before suggesting the best setting for telling them apart. The `v3` option is an earlier prototype without a button.

**If you print one, I'd really like to see your data.** Please open an issue with your tablet model, your filament and the file from **Export JSON**, which includes your browser and device type along with the touches you recorded.

## Build your own game

Rocket Blaster is the first of several games I have in mind, so the tracker in `src/piece/` is completely separate from it and has no dependencies. I haven't published it as a package yet; for now, copy the folder along with the `CONFIG.piece` settings from [src/config.ts](src/config.ts).

```ts
import { CONFIG } from './config';
import { PieceTracker, TouchSource, v4 } from './piece';

const surface = document.querySelector('canvas')!;
const pxPerMm = 5.2; // differs by device: measure it with Calibrator

const source = new TouchSource(surface);
const tracker = new PieceTracker(v4, CONFIG.piece.tracker, pxPerMm);
source.onFrame((frame) => tracker.handleFrame(frame));

tracker.onEvent((event) => {
  if (event.type === 'triggerDown') console.log('fire');
  if (event.type === 'lifted') console.log('pause');
});

function loop() {
  tracker.tick(performance.now());
  const { status, x, y, heading } = tracker.state; // mm and radians
  if (status === 'TRACKING') console.log(x, y, heading);
  requestAnimationFrame(loop);
}
loop();
```

If you don't have a printed piece, use `PieceSimulator` in place of `TouchSource` and it will send the same kind of touches from a mouse and keyboard.

## Develop

| Command | What it does |
|---|---|
| `npm test` | Unit tests, including a bot that plays the whole level |
| `npm run test:smoke` | Browser tests, using your installed Chrome |
| `npm run build` | Type check and production build |

| Folder | Contents |
|---|---|
| `src/piece/` | The tracker, with the pad positions in `profiles.ts` |
| `src/game/` | Rocket Blaster's rules, level, drawing and sound |
| `src/ui/` | Menus, setup and the Touch Lab |
| `src/config.ts` | Every number you might want to tune |
| `tests/traces/` | Labelled recordings from the Touch Lab, which run as tests |

Add `?sim=1` to the address to force the simulator, or `?sim=0` to force touch.

**Next steps:** test a printed v4 on a real screen, then offline install, keeping the screen awake and performance checks on a tablet.

## Licence

- **Code:** [MIT](LICENSE)
- **3D model** (`Slidestick.scad` and `Slidestick.stl`): [CC BY 4.0](LICENSE-3D-MODEL.md)

Both allow commercial use; I just ask that you keep the copyright notice with the code and give credit when you share the model.
