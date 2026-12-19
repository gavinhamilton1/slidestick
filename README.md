# Rocket Blaster

A space shooter played with the Slidestick, a 3D printed piece, on a touchscreen, or with a mouse and
keyboard.

**Status:** the Touch Lab and the full level are built and tested with the simulator
only. Nothing has been tested with a printed piece yet. Offline install (PWA), wake lock
and performance checks on a tablet are still to do.

## Run it

Needs Node 22 or later.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests for the tracker and the game, including a bot that plays the level |
| `npm run test:smoke` | Browser tests. Uses your installed Chrome |
| `npm run build` | Type check and production build |

## Open it on a tablet

1. Put the tablet on the same network as this computer.
2. Run `npm run dev` and open the `Network` address it prints.
3. On an iPad, turn off **Four & Five Finger Gestures** in Settings, under
   Multitasking & Gestures. Otherwise iPadOS can cancel the pads.
4. Open **Touch Lab**, choose your Slidestick, tap **Calibrate** and hold it still
   for one second. Until then the screen scale is a guess and the piece may not
   be recognised.

If the page does not load, check that the firewall allows Node to accept connections.

## Play with a mouse and keyboard

Open the page on a computer and choose **Play**. The mouse moves the rocket, Q and E (or
the wheel) turn it, and Space (or a click) fires one shot per press. L lifts the rocket,
which pauses the game, and L again puts it back. The boss can only be hurt through the gap
in its ring.

## Simulator

On by default without a touchscreen. `?sim=1` forces it on and `?sim=0` forces it off.
`?simScale=7` changes the virtual px per mm, to try calibration.

| Input | Action |
|---|---|
| Mouse move | Move the piece |
| Wheel, or Q and E | Rotate |
| Click or Space | Press the trigger (v4 only) |
| R | Release, then hold again |
| L | Lift, then place again |
| N | Toggle 1 mm of noise |

## Touch traces

**Start test** asks for 10 releases and 10 lifts, records them with labels and suggests a
`liftGapMs`. Export the trace and put the file in `tests/traces/`. `npm test` then checks
that at least 95% of its labelled actions are classified correctly.
`simulated-v4-labelled.json` came from the simulator, not from a real piece.

## Code

- `src/piece/` is the standalone tracker. It imports nothing from the rest of the app.
- `src/game/` holds the rules, level data, drawing and sound. `world.ts` has all the rules and
  knows nothing about screens or touches. The level is data in `level1.ts`.
- `src/ui/` holds the screens.
- `src/config.ts` holds every tunable number. Pad layouts are in `src/piece/profiles.ts`.

## Licence

- **Code:** [MIT](LICENSE).
- **3D model** (`Slidestick.scad` and `Slidestick.stl`): [CC BY 4.0](LICENSE-3D-MODEL.md).

Both allow commercial use. Keep the copyright notice with the code, and give credit when you
share the model.
