# Tapbits

Touchscreens are great for tapping and swiping but they give you nothing to hold on to, so I make 3D printed pieces that you play with on the glass of a tablet, and games to go with them. They are printed in conductive PLA with no electronics at all, and the screen sees their pads as fingertips. There are two kinds:

- **The Slidebit** is a controller. You slide it to move, twist it to turn, press the button on top to fire and lift it off to pause.
- **Squadbits** are sixteen board game figures in four sets: medieval, robots, magic and the military. Each one stands on a base that the screen can recognise.

The controller used to be called Slidestick, and so did the whole project when that was all there was, so the repo, the model files and a few other places still use the name.

This repo has the 3D models, the code that tracks the pieces and four games: **Rocket Blaster** for one player, **Puck Duel** for two, **Portal Clash** for two, which uses Squadbits, and **Beat Deck**, which is a DJ playpen with a printed deck called the Deckbit. There is also the first version of **Street Shift**, a driving game with a steering wheel called the Drivebit. All of the games also play with your fingers or a mouse and keyboard, so you can try them before you print anything.

> **Where this is today:** I am still testing the Slidebit's design. The centre pad is now a loose pillar, which has been much more reliable on a screen than the spring I started with. The trigger was sticking on my last print, so it now has more room and a stronger hinge that I haven't printed yet. If you print one now you are very welcome to, but expect the design to change.

## Try the games

**[Play them in your browser](https://tapbits.fun/play/)**, on a computer or a tablet, with nothing to install.

To run them from the code you will need Node 22 or later.

```bash
git clone https://github.com/gavinhamilton1/slidestick.git
cd slidestick
npm install
npm run dev
```

Open the address it prints and choose a game.

Every game has a pause button, and Escape does the same on a keyboard. From there you can carry on, start again or change the match, turn the sound off, or quit to the menu.

### Rocket Blaster

| Input | Action |
|---|---|
| Mouse | Move |
| Q and E, or the wheel | Turn |
| Space or click | Fire, one shot per press |
| L | Lift the piece to pause, then L again to put it back |
| R | Let go, which slows time, then R again to grip |
| N | Add 1 mm of noise, to imitate a poor touchscreen |

The game is played upright, with the rocket pointing up. Asteroids and aliens only come from the top two thirds of the screen, because your hand hides the rest. If a tablet is on its side the game asks you to turn it, and on a computer you get an upright play area in the middle of the window.

There are three levels, and each one is harder than the last and ends with a boss. Once you have beaten a level you can start from the next one whenever you like.

1. **Asteroid Belt.** The mining station at the end only takes damage through the gap in its ring, so you need to move around below it and fire when the gap comes round to you.
2. **Drone Nebula.** The hive keeps its eye shut until you have shot all the pods going round it, and then you have seven seconds before it grows some more.
3. **Alien Stronghold.** The dreadnought has two gaps in its ring and a beam that follows you, holds still for a moment and then fires, so get out of the way when the line turns white.

You have to keep moving. If you stay in one place for about four seconds while there are enemies around, a red target appears on you, and you have just under two seconds to get out of it before something lands there.

Your guns also heat up with every shot, which the two bars around the rocket show. If you hammer the button they get too hot and lock until they have cooled down, and stronger weapons heat up faster, so pick your shots and ease off before the bars turn red.

Some enemies leave a power up behind when you shoot them. Go and fetch it to add more blasters, hotter plasma or homing missiles, but every hit you take costs you one of them. When you have everything, a power up mends a shield instead.

### Puck Duel

This is a bit like air hockey, except that your Slidebit is both the goal and the shooter. The opening at the front of your ring is your goal, so you have to open yourself up to take a shot. It is played upright as well, with Blue at the bottom and Orange at the top.

- Press the trigger to fire a puck. It bounces off every side, lasts 5 seconds and you can only have one in play at a time.
- Use the rest of your ring to deflect pucks, and watch your own rebounds because an own goal counts for your opponent.
- If you lift off or let go, you freeze facing forward for 3 seconds with your goal open, and you stay frozen until your Slidebit is back on the glass.
- The first to 3 goals wins, or whoever is ahead after 2 minutes. You can change both before you start.
- If the scores are level at the end, the player who spent longer facing forward, with their goal open to their opponent, wins. An arrow shows you which way to turn when you aren't facing forward, and the bar down the side shows who is ahead.

You can play against another person or the computer. On a keyboard, Blue uses the Rocket Blaster controls above and Orange uses these:

| Input | Action |
|---|---|
| Arrow keys | Move |
| Comma and full stop | Turn |
| Enter | Fire |
| P | Lift, then P again to put it back |

### Portal Clash

A 4 v 4 battle for two, or for one against the computer. Medieval champions, robots, magic and the military are fighting over one Time Crystal, and each side has the same four jobs.

- Every round you both hold a piece in one of your three boxes until its ring is full, and then the two champions take it in turns to fire. Each shot goes into the Time Crystal and comes out towards one of the three boxes on the other side, picked by luck.
- A hit takes your attack off their defence and puts energy in your vault. The first to fill their vault with ten hits takes the Time Crystal, and if both fill in the same round, the next side to hit on its own wins.
- Every piece rests for a round after it plays, but the Dragon, Drone, Phoenix and Jet need two, because they hit the hardest.
- After you play your Scout, Rover, Witch or Soldier one of the other side's boxes is blocked for the next round. They can't play there and you won't fire there, so your next shot has a 1 in 2 chance instead of 1 in 3. If your Scout was knocked out it never got back, so nothing is blocked.
- Once each in a battle your flyer and your attacker can go on the Time Crystal instead of in a box, if nobody else got there first. The crystal splits their shot across all three of the other side's boxes at half power, so it always hits. While they're up there a marker shows which of your boxes they are playing from, and the other side has a 1 in 3 chance of hitting it, for half the usual damage. A small crystal on the card shows who still has their go.
- A game is the best of three battles, or a single battle if you're short of time.
- The A squad is teal and the B squad is orange. Either can be any of the four sets, or both can be the same one, and every champion has its own attack. It is the same choice as in the settings on the games page. Against the computer you choose which squad you play.
- The game knows a printed piece by its base, so A1 is a Jet if you've set the A squad to the military, whichever figure is standing on it. Two people need a squad of bases each, because it can't tell two of the same base apart.
- If you haven't printed any Squadbits, choose **Fingers** in the menu, then tap one of your cards to pick who plays and hold a finger in a box. Each player has their own choice, so one of you can have the Squadbits while the other uses fingers.
- The champions stand on their boxes, but if you're holding a printed piece there the game doesn't draw one, and the shots and hits land on your piece instead.
- Two people sit at opposite ends of the tablet, and each of them has their cards, instructions and numbers facing them.
- When somebody fills their vault the crystal floats over to them and their whole team gathers round it to celebrate.

It has a page of its own at [tapbits.fun/play/clash](https://tapbits.fun/play/clash/). I haven't tried it with real pieces yet.

### Beat Deck

Beat Deck is a playpen for mixing music rather than a game, so there is no score and nothing to get wrong. There are two records, A and B, and you play them together and mix from one to the other. It is played upright, like Rocket Blaster.

The deck has the twelve controls that you use most on a real one:

- **Jog wheel:** hold it to stop the record, turn it back and forth to scratch, or nudge it along.
- **Play:** starts and stops the record.
- **Cue:** while the record is playing it goes back to the marked spot and stops. While it is stopped it marks the spot, or if you are already there it plays for as long as you hold it.
- **Tempo:** up is faster and down is slower, by up to 16%, and the mark in the middle is the normal speed.
- **A/B:** changes which record the rest of the deck works.
- **Volume, treble, bass and filter:** treble and bass turn the high or low notes up and down. The filter takes away the high notes when you turn it left and the low notes when you turn it right.
- **Two effects buttons:** Echo and Stutter to begin with, and you can give them anything from the list below.
- **Crossfader:** slides between A and B, and in the middle you hear all of both.

You can also tap a record's wave, its name or its big **A** or **B** to choose it. The bar with a handle next to each wave is the whole track, so drag it or tap anywhere along it to jump to that part. The crossfader always works on both. **Sync** changes the speed of a record to match the other one and lines up their beats, and you can see it happen because the waves meet in the middle of the screen.

To change what an effects button does, tap **Effects** at the top of the screen. The music carries on while you choose, so you can hear each one as you tap it. There are 30 of them:

- **Eleven change the record** for as long as you hold the button: echo, big hall, two stutters, reverse, slow stop, chop, wobble, jet, phone and old game. The track carries on underneath, so it is still in time with the other one when you let go.
- **Eight are drum beats**, such as house, hip hop, drum and bass, rock and a drum roll. They follow the speed of whatever is playing for as long as you hold the button.
- **Eleven are single sounds**, such as a cymbal crash, a cymbal swell, a snare, an air horn and a siren. These play to the end from one press.

All of the drums and sounds are made by the app itself, so they work without the internet and there is nothing to credit.

The music comes from three places:

- **Record box:** 20 tracks that come with it, from house and disco to techno, drum and bass and hip hop, with links to where each one is from. The first four work without the internet and the rest load when you pick them.
- **My music:** your own files, which stay on your device and are never uploaded. Whatever you play from here or from a library is kept on the device, up to 600 MB, so it is still there next time without the internet. If you haven't been back for a while the browser may clear it, particularly in Safari, unless you have installed the site as an app.
- **Find music:** a search of [Kevin MacLeod's music](https://incompetech.com/music/), which he lets anybody use. There are a few hundred tracks that suit a deck, hardly any of them have singing, and he says how fast each one is, which helps when you mix them.

A grown-up can turn on two more libraries in the settings on the games page. They are off to begin with because lots of different people add to them, and although I leave out anything that says it is explicit, not everything does. What you type goes to whichever one you are searching.

- **Netlabels:** small record labels that give their music away, on the [Internet Archive](https://archive.org/details/netlabels).
- **Audius:** artists sharing their own music on [Audius](https://audius.co). These are only kept on the device if the artist allows downloads.

I leave out tracks with a licence that doesn't allow remixing. Many of the others are only for non-commercial use, so check the licence next to a track before you do anything with it besides playing around.

It doesn't work with Spotify, because their rules for developers don't allow mixing and they don't give out the sound itself.

With a keyboard, Space is play, C is the cue, E and R are the effects buttons, A and B choose the record, S is sync, the arrow keys work the crossfader and volume, and comma and full stop nudge the record.

#### Print a Deckbit

The Deckbit is the deck to print for it, and the files are in [models/deck](models/deck/). It has a jog wheel and knobs that turn, three sliders and two buttons on springs. It clamps onto a tablet held upright. I haven't printed it yet, so treat it as a first draft. **It doesn't have the A/B button, the treble knob or the two effects yet, and it won't line up with the deck in the app until I've updated it, so hold off printing the frame and the controls for now.**

Only the parts that you touch are conductive. Everything else has to be normal PLA, or the screen will pick it up as well. None of it needs supports.

| Print in | File | What is in it |
|---|---|---|
| Normal PLA | `Deck-normal-frame.stl` | The frame |
| Normal PLA | `Deck-normal-clamps.stl` | Two clamp arms, two thumbscrews and the springs for the buttons. Add a brim, because the arms are tall and thin |
| Conductive PLA | `Deck-conductive-platter.stl` | The jog wheel |
| Conductive PLA, 100% infill | `Deck-conductive-controls.stl` | Two knobs, three sliders, two button tops and two button feet |
| Conductive PLA, 100% infill | `Deck-conductive-pillars.stl` | The six contacts. They should drop through their holes, so if they stick print `Deck-conductive-pillars-loose.stl` instead |

To put it together:

1. Hold a button foot under the middle of a spring with its open end up, and push the peg on the button top down through the spring and into it. Do both, then drop them into the two wells at the front left.
2. Drop in the jog wheel, knobs and sliders, and then a pillar into the hole in each one. The short pillar is for the jog wheel.
3. Slide an arm into each side at the front, with the hook pointing down and running back along the side, and start the thumbscrews.
4. Put the Deckbit on the outline on the screen, hook an arm under each edge of the tablet and push both in by hand until the deck sits flat. The marks on the arms are 5 mm apart, so set both sides the same to keep it in the middle.
5. Tighten the screws. They only need to be finger tight, and they hold the arms where they are rather than squeezing the tablet.

The clamps should fit tablets from 160 to 218 mm wide and 5 to 12 mm thick, which covers the 11 and 13 inch iPads and leaves room for a thin case. The hooks slope, so they fit any thickness in between and pull the deck down as you push them in. They go underneath, so the front of the tablet sits about 7 mm higher than the back. If they slip or you are worried about scratches, stick some thin foam or felt on the slopes. Keep them off any buttons on the side. An iPad mini or an unfolded phone is narrower than the deck, so it won't fit those.

[tapbits.fun/play/#deck](https://tapbits.fun/play/#deck) shows whether the screen follows each part of it.

The credits for the music are in [assets/deck](assets/deck/).

### Install it as an app

You can install the site so that the games open full screen from their own icon, and it saves everything on the device so they work without the internet too. Linked screens are the exception, because they talk to each other through the relay.

- **Android:** open [tapbits.fun/play](https://tapbits.fun/play/) in Chrome and tap the gear and then **Install full screen app**. If the button isn't there, use **Add to Home screen** in Chrome's own menu.
- **iPad:** open the same page in Safari, tap **Share** and then **Add to Home Screen**. The browser goes away but iPadOS keeps the clock and battery at the top, and a website can't turn those off. The app keeps its own settings, so you will need to choose them again if you had already done it in Safari.
- **Laptop or PC:** Chrome and Edge show an install icon in the address bar, and the app opens in a window of its own.

When I push a new version you get it the next time you open the app with a connection.

### No Slidebit? Use your fingers

On a tablet, tap the gear on the games page, choose **Fingers** and hold your hand on the glass as if you were gripping a Slidebit:

- Your thumb, middle and ring fingers steer, so slide your hand to move and twist it to turn. The game turns further than your wrist does, so you don't have to contort yourself.
- Tap with your index finger to fire.
- Lift your hand off to pause Rocket Blaster; in Puck Duel you freeze, just as you would with a Slidebit.

If you run out of twist, lift one steering finger at a time and put it back down where it is comfortable. There is nothing to calibrate, but the iPad gesture setting below still applies, and two people playing Puck Duel need a screen that can track eight touches at once. I haven't tried this with real hands on a tablet yet, so let me know how you get on.

### Run it without a server

The games are a single static page and don't need a backend; only the **Link screens** test does. Run `npm run build` and you get `dist/play/index.html`, which you can double-click to open on a computer or put on any static web host. Portal Clash and Beat Deck are the exceptions: they are in `dist/play/clash/` and `dist/play/deck/`, and only run from a web address. For a tablet you will want it on a web address, because tablets don't reliably run pages opened as files.

## Before it touches your screen

**A Slidebit can permanently scratch or damage a screen.** It is hard plastic sliding on glass, and a rough print or a grain of grit under a pad can leave marks. Fit a screen protector that you are happy to replace, wipe the pads and the glass before every game, and never use it on a folding or soft plastic screen. I haven't done any long-term wear testing and you use it at your own risk.

It also has small parts that can snap off, so keep it away from children under three and from pets. The full notes are at [tapbits.fun/safety](https://tapbits.fun/safety/).

## Print a Slidebit

The model is [Slidestick.scad](models/Slidestick/Slidestick.scad) (the OpenSCAD source), and there are three files to print: [Slidestick-base.stl](models/Slidestick/Slidestick-base.stl), [Slidestick-cap.stl](models/Slidestick/Slidestick-cap.stl) and [Slidestick-pillars.stl](models/Slidestick/Slidestick-pillars.stl).

1. Print everything in **conductive PLA** without supports, the way up it loads, with the pillars at 100% infill because their weight is what holds them on the glass. There are three pillars, each slightly thinner than the last, and you only need the one that slides most freely without rattling.
2. Drop the pillar into the flat side of the base, narrow end first. Guide the trigger foot through the hole in the nose and press the two parts together until all four clips click.
3. Lay a sheet of fine sandpaper on something flat and gently drag the Slidebit over it a few times, pads down, so that the contacts are smooth. Wipe off all of the dust before it goes near your screen.

Printers vary, so if the fit or the feel is off these are the values in the `.scad` file I would look at first:

| Value | Changes |
|---|---|
| `key_fit` | How tightly the two parts join |
| `clip_catch` | How firmly the clips hold; lower it if one snaps |
| `hinge_t` | How hard the button is to press, and how strongly it comes back; force goes up with the cube of the thickness |
| `foot_swing` | Raise it if the trigger sticks, to give the foot more room towards the centre |
| `gaps` | How loosely each of the three pillars fits |

Earlier designs and test prints are in [old-models](old-models/), and you don't need any of them to print a Slidebit.

### How it works

The piece has no capacitance of its own and simply carries the touch of your hand, which means the screen only sees the pads while you are holding it. Each pad has a specific job:

| Pad | Job |
|---|---|
| `TAIL`, `LEFT`, `RIGHT` | Always on the glass, and their uneven triangle gives the direction |
| `LIFT` | A loose pillar in the centre, so it leaves the glass last and we can tell a lift from letting go |
| `FIRE` | Under the nose, and touches the glass only while the button is pressed |

## Use it on a tablet

I would recommend a tablet. iPhones only track five touches and the Slidebit can use all of them, so one stray finger is enough to lose tracking. Puck Duel with two Slidebits needs a screen that can track ten touches at once.

1. Open [the games](https://tapbits.fun/play/) on the tablet. To try your own changes, put it on the same network as your computer, run `npm run dev` and open the `Network` address it prints; if that doesn't load, check that your firewall allows Node.
2. On an iPad, turn off **Four & Five Finger Gestures** in Settings, under Multitasking & Gestures, otherwise iPadOS can cancel the touches.
3. Tap a game and put your Slidebit on the glass. The first time, hold it still for about a second, because the game uses it to work out the real size of your screen and then remembers it. If you are using your fingers, tap **Use my fingers**.

The Touch Lab is for working on the pieces, so it isn't on the games page and you open it at [tapbits.fun/play/#lab](https://tapbits.fun/play/#lab). It shows every pad live. It also times how far apart the pads leave the glass, because they should all go at once when you let go and one after another when you lift. **Start test** asks for 10 releases and 10 lifts, shows you whether the two can be told apart and suggests the best setting. **Guess mine** turns it round: lift or let go as you like, and it guesses which one you did while you keep score. This works even if the centre pad isn't registering. The games use the same timing and the same setting, so whatever you choose here carries over to them.

The **Touch counter** shows how many touches the screen can see right now and the most it has seen at once. Add fingers one at a time until the number stops going up and you have the limit for your tablet, and it tells you if the screen cancels touches when you go over. A standard iPad is reported to see 11 and each piece uses four or five, so I am designing the games around no more than two pieces on the screen. It is also worth standing a few pieces on the glass and letting go, because the number should go back to 0.

The **Piece identifier**, behind the gear on the games page, is for games that need to know which piece is which, because each piece has its pads in different places. It knows the eight board game bases below, and two more Slidebits, which you can make by setting `piece` to 2 or 3 and `join` to `clips` in [the earlier model](old-models/Slidestick.scad). I haven't tested any of these on a real screen yet. The screen only sees a piece while you hold it, so a piece you let go of stays where you left it until you pick it up again.

**Link screens**, also in the Touch Lab, is a first try at games that spread over more than one tablet. Choose **Get a code** on one, then point the camera of the other at the square or type the code. Put them side by side and swipe from the middle of each one towards the other, aiming both swipes at the same spot between them, and they work out where they are. You can then roll a ball from one to the other, and it tells you how far your finger landed from where it was expected. Calibrate each tablet first, as otherwise their sizes are a guess. It works with up to four screens, and I have only tried it with browser windows on a computer so far.

**If you print one, I'd really like to see your data.** Please open an issue with your tablet model, your filament and the file from **Export JSON**, which includes your browser and device type along with the touches you recorded.

## Squadbits

Squadbits are the board game pieces, and they are for [Portal Clash](#portal-clash). I haven't printed them yet, so please treat them as a work in progress. The model is [Slidestick-figures.scad](models/Slidestick/Slidestick-figures.scad).

Each Squadbit is a figure on a base, and it is the base that the screen recognises. There are only eight bases, and they fit every figure: four for the **A squad** and four for the **B squad**, with the squad and the job underneath. You choose which figures each squad is in the settings, behind the gear on the games page, so you only print the bases once and can then add as many figures as you like.

| Base | Job | Medieval | Robots | Magic | Military |
|---|---|---|---|---|---|
| A1 and B1 | Flyer | Dragon | Drone | Phoenix | Jet |
| A2 and B2 | Attacker | Knight | Runner | Sorcerer | Ranger |
| A3 and B3 | Scout | Scout | Rover | Witch | Soldier |
| A4 and B4 | Defender | Guard | Blocker | Dwarf | Tank |

![The sixteen figures](docs/images/all-figures.png)

![The eight bases from underneath, with the figures that go on each](docs/images/bases.png)

Print these:

- **Bases:** all eight in [models/figures/bases](models/figures/bases/), or just the A squad if you are playing against the computer.
- **Figures:** four for each squad, from [models/figures/medieval](models/figures/medieval/), [models/figures/robots](models/figures/robots/), [models/figures/magic](models/figures/magic/) or [models/figures/military](models/figures/military/).
- **The pillar and the ring** in [models/figures](models/figures/), one of each for every base. The game shows the A squad in teal and the B squad in orange, so those are the colours for the rings.

Print everything without supports, the way up it loads. The figures, bases and pillars are conductive PLA, with the bases and pillars at 100% infill, and the rings are ordinary PLA. Drop the pillar into the base narrow end first, put the ring over the cone, push the figure on and turn it clockwise until it is tight.

If you have already printed a base with a figure's name on it, it still works, because the pads haven't changed. The old 1, 3, 4 and 2 are now A1 to A4, and 7, 8, 5 and 6 are B1 to B4.

## Build your own game

I have several more games in mind, so the tracker in `src/piece/` is completely separate from it and has no dependencies. I haven't published it as a package yet; for now, copy the folder along with the `CONFIG.piece` settings from [src/config.ts](src/config.ts).

```ts
import { CONFIG } from './config';
import { PieceTracker, TouchSource, slidestick } from './piece';

const surface = document.querySelector('canvas')!;
const pxPerMm = 5.2; // differs by device: measure it with Calibrator

const source = new TouchSource(surface);
const tracker = new PieceTracker(slidestick, CONFIG.piece.tracker, pxPerMm);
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

If you don't have a printed piece, use `PieceSimulator` in place of `TouchSource` and it will send the same kind of touches from a mouse and keyboard. For two Slidebits on one screen, `PairTracker` sorts the touches and gives you a tracker for each. `FingerTracker` gives you the same position, heading and trigger from a bare hand.

## Develop

| Command | What it does |
|---|---|
| `npm test` | Unit tests, including bots that play the games |
| `npm run test:smoke` | Browser tests, using your installed Chrome |
| `npm run relay` | The relay for linked screens, which you run next to `npm run dev` after building once |
| `npm run build` | Type check, then build the website and games into `dist/` |

| Folder | Contents |
|---|---|
| `src/piece/` | The tracker, with the pad positions in `profiles.ts` |
| `src/game/` | Rocket Blaster's rules, level, drawing and sound |
| `src/duel/` | Puck Duel's rules, drawing and computer opponent |
| `src/link/` | Linking screens: the connection, the positions and the QR code |
| `relay/` | The relay that passes messages between linked screens, and Kevin MacLeod's music |
| `src/clash/` | Portal Clash's rules, drawing and computer opponent |
| `docs/` | [Context for the whole project](docs/tapbits-context.md) and [a brief on Portal Clash](docs/portal-clash-brief.md), its rules and its pieces, for anyone (or any AI agent) working on them, and briefs for making graphics for [Rocket Blaster](docs/rocket-blaster-brief.md) and [Puck Duel](docs/puck-duel-brief.md) |
| `src/ui/` | The games page, menus and the Touch Lab |
| `src/deck/` | Beat Deck: reading the deck, the player and mixer, finding the beat, the music and the drawing |
| `models/Slidestick/` | The Slidebit to print, and the OpenSCAD source for it and Squadbits |
| `models/figures/` | Squadbits to print, which are the figures and their bases |
| `models/deck/` | The Deckbit to print |
| `src/drive/`, `models/drive/` | Street Shift, a driving game that I have only just started, and the Drivebit to print for it. There is more in [its brief](docs/street-shift-brief.md) |
| `src/camp/`, `models/camp/` | Boot Camp, a running game on an assault course that I have only just started, and the rocker to print for it. There is more in [its brief](docs/boot-camp-brief.md) |
| `old-models/` | Earlier Slidebits and test prints |
| `index.html`, `safety/`, `site/` | The website, with its styles, pictures and fonts |
| `play/` | The page the games run in |
| `src/config.ts` | Every number you might want to tune |
| `tests/traces/` | Labelled recordings from the Touch Lab, which run as tests |

Add `?sim=1` to the address to force the simulator, or `?sim=0` to force touch.

**Next steps:** test a printed Slidebit on a real screen, then two of them together, followed by keeping the screen awake and performance checks on a tablet.

## Host the website

The website and the games are plain files, hosted on Cloudflare Workers as static assets with the settings in `wrangler.jsonc`. The one exception is a small relay that passes messages between linked screens, and passes on Kevin MacLeod's music because browsers won't let the site read it directly. It stores nothing, and the link is gone when the last screen leaves. `npm run deploy` builds and publishes them if you are signed in to Cloudflare.

## Licence

- **Code:** [MIT](LICENSE)
- **Website fonts** (`site/fonts/`): [SIL Open Font License](site/fonts/OFL.txt)
- **3D models** (the `.scad` and `.stl` files): [CC BY 4.0](LICENSE-3D-MODEL.md)

Both allow commercial use; I just ask that you keep the copyright notice with the code and give credit when you share the model.
