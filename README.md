# Slidestick

Touchscreens are great for tapping and swiping but they give you nothing to hold on to, so I designed the Slidestick: a 3D printed controller that sits on the glass of a tablet. You slide it to move, twist it to turn, press the button on top to fire and lift it off to pause. It is printed in conductive PLA with no electronics at all, and the screen sees its pads as fingertips.

This repo has the 3D model, the code that tracks the piece and six games: **Rocket Blaster** for one player, **Puck Duel** for two, three board games for two, **Ember**, **Bedrock** and **Showdown**, and **Portal Clash**, which is a new version of Showdown. Ember has its own set of printed pieces. They also play with your fingers or a mouse and keyboard, so you can try them before you print anything.

> **Where this is today:** I am still testing the design. The centre pad is now a loose pillar, which has been much more reliable on a screen than the spring I started with. The trigger was sticking on my last print, so it now has more room and a stronger hinge that I haven't printed yet. If you print one now you are very welcome to, but expect the design to change.

## Try the games

**[Play them in your browser](https://slidestick.fun/play/)**, on a computer or a tablet, with nothing to install.

To run them from the code you will need Node 22 or later.

```bash
git clone https://github.com/gavinhamilton1/slidestick.git
cd slidestick
npm install
npm run dev
```

Open the address it prints and choose a game.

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

The mining station at the end only takes damage through the gap in its ring, so you need to move around below it and fire when the gap comes round to you.

### Puck Duel

This is a bit like air hockey, except that your Slidestick is both the goal and the shooter. The opening at the front of your ring is your goal, so you have to open yourself up to take a shot. It is played upright as well, with Blue at the bottom and Orange at the top.

- Press the trigger to fire a puck. It bounces off every side, lasts 5 seconds and you can only have one in play at a time.
- Use the rest of your ring to deflect pucks, and watch your own rebounds because an own goal counts for your opponent.
- If you lift off or let go, you freeze facing forward for 3 seconds with your goal open, and you stay frozen until your Slidestick is back on the glass.
- The first to 3 goals wins, or whoever is ahead after 2 minutes. You can change both before you start.
- If the scores are level at the end, the player who spent longer facing forward, with their goal open to their opponent, wins. An arrow shows you which way to turn when you aren't facing forward, and the bar down the side shows who is ahead.

You can play against another person or the computer. On a keyboard, Blue uses the Rocket Blaster controls above and Orange uses these:

| Input | Action |
|---|---|
| Arrow keys | Move |
| Comma and full stop | Turn |
| Enter | Fire |
| P | Lift, then P again to put it back |

### Ember

A strategy game for two, or for one against the computer. An ember lies in the middle of the board, and the first Hero to carry it back to their castle wins. I'm still working out the rules, so let me know what you think of them.

- Each turn you move two different pieces, except that the first turn of the game is only one move. Touch a piece and the board shows how far it can go. You can undo anything until you end your turn.
- The **Scout** goes furthest. Enemies can't slide past a **Guard**. The **Dragon** flies over anything and leaves a line of fire that blocks the other side for a turn. Only the **Hero** can pick up the ember, and carrying it slows them down.
- Stop next to an enemy to attack it. Each side counts its pieces close by, and the smaller side loses a piece until it comes back in its castle. If the sides are level, nothing happens.
- The lights round the ember go out one at a time, every turn that nobody has it. When the last one goes it flares, and knocks out everyone in the ring.

Drag the pieces with a mouse or a finger, or use the [printed ones](#board-game-pieces). You can mix the two, so you only need to print the pieces you want. With the real Dragon, lift it off the glass and put it down where you want it to land.

### Bedrock

A cross between chess and a block building game, for two or for one against the computer, and simple enough for children of about 8. Dig up crystals, carry them home and be the first to fill your beacon with three. This is a plain board for trying out the rules, so expect both the rules and the graphics to change.

- On your turn, move one piece and then do one thing with it: dig, build, attack, or handle a crystal. The turn then passes by itself after a moment, which gives you time to undo, and you only need **End turn** if you don't want to use the rest of it. There are three hints each.
- The numbers show how high the ground is. You can climb one block and drop any distance. Attacks from above take an extra half heart.
- The **Hero** moves one square in any direction. The **Guard** moves two, breaks stone in one hit, is the only one who can build with it, and shoves enemies back. The **Scout** moves like a knight, climbs two blocks, digs two a turn and can act before it moves. The **Dragon** flies up to three squares in a straight line and breathes fire over two, but then has to rest for a turn. It can't carry crystals.
- Everyone has four hearts and no turn can take more than two. A hit makes a piece drop its crystal. With no hearts left it misses three turns and comes back with two hearts, but a Hero beaten twice loses the game.
- You can steal the top crystal from the other beacon, so raise yours on blocks to keep it out of reach.
- The game lasts one day, which is 20 turns each. At nightfall the fullest beacon wins, and then whoever has the most hearts.

If one player is stronger, have them collect four crystals. You can play with a finger, a mouse or the same printed pieces as Ember.

The printed pieces need squares of about 38 mm, which is more than most tablets have room for, so the board changes shape around the piece you are playing. The squares it can reach grow, its own square opens up underneath it, and the rest squash up with a dotted line to every piece in them, so you can always see the whole board. To play a printed piece, put it down anywhere to choose it, slide or lift it to a lit square and let go. Only the piece you are playing needs to be on the screen, so take it off when your turn ends. The menu shows how big the squares are on your screen, which is a guess until you calibrate, and you can turn the zoom off. I haven't tried this with real pieces yet.

### Showdown

A 4 v 4 battle for two, or for one against the computer, where you race to take the other side's crystal.

- Each player has a Dragon, a Hero, a Scout and a Guard, and three boxes on their side of the screen. Every round you both hold one piece in one of your boxes at the same time, and nothing happens until both of you are holding.
- Then a line is drawn from every box to a random box on the other side. If the line from your box ends on the box the other piece is in, you hit it, and your attack comes off its defence. Defence is the piece's life, so at 0 it is out.
- Every hit moves that piece a step towards the other side's crystal, which is 5 steps away. A piece that gets there has to fight the Guard, round after round, and beating the Guard takes the crystal and wins the game. If a whole team is knocked out the other side wins instead.
- The Dragon hits hardest (attack 4, defence 8), the Hero is good at both (3 and 9), the Scout is weak (2 and 5) and the Guard has the most defence but hardly any attack (1 and 10). The Guard stays home to look after the crystal until everyone else is out.
- Playing the Scout makes your line in the next round certain to land, which is worth a lot, but it is easy to knock out and it can't go two rounds running.

Each game is about 25 rounds. In computer-against-computer games just over half end with the crystal taken, and the hard computer beats the easy one about 6 times in 10, so the luck of the lines matters more than the choices, which suits younger players.

The printed pieces from Ember work here too, and only two are ever on the screen because each base uses four touches. A printed piece only shows up while a hand is on it, which is what holding means here, and the game knows which piece it is from its base. With fingers, tap the piece on your cards and hold a finger in a box. With a mouse, click a card and then a box, and against another person your choice stays hidden until both of you have picked. The boxes go down each side of the screen, or along the top and bottom with the players facing each other when that makes them bigger, so on a folding phone they should come out at the full 38 mm. I haven't tried this with real pieces yet.

### Portal Clash

The new version of Showdown, for two or for one against the computer. Medieval champions, robots, magic and the military are fighting over one Time Crystal, and each side has the same four jobs.

- Every round you both hold a piece in one of your three boxes until its ring is full, and then the two champions take it in turns to fire. Each shot goes into the Time Crystal and comes out towards one of the three boxes on the other side, picked by luck.
- A hit takes your attack off their defence and puts energy in your vault. The first to fill their vault with ten hits takes the Time Crystal, and if both fill in the same round, the next side to hit on its own wins.
- Every piece rests for a round after it plays, but the Dragon, Drone, Phoenix and Jet need two, because they hit the hardest.
- After you play your Scout, Rover, Witch or Soldier one of the other side's boxes is blocked for the next round. They can't play there and you won't fire there, so your next shot has a 1 in 2 chance instead of 1 in 3. If your Scout was knocked out it never got back, so nothing is blocked.
- Once each in a battle your flyer and your hero can go on the Time Crystal instead of in a box, if nobody else got there first. The crystal splits their shot across all three of the other side's boxes at half power, so it always hits, but they can still be hit while they're up there. A small crystal on the card shows who still has their go.
- A game is the best of three battles, or a single battle if you're short of time.
- Each side can be any of the four sets, or you can both have the same one, and every champion has its own attack. Against the computer you choose its figures as well as your own, and which colour you are.
- The game knows a printed piece by its job, so a base for a dragon plays as a Jet if you've chosen the military. Two people need their own bases though, 1 to 4 for one and 5 to 8 for the other, because it can't tell two of the same base apart.
- If you haven't printed the figures, choose **Fingers** in the menu, then tap one of your cards to pick who plays and hold a finger in a box. Each player has their own choice, so one of you can have the figures while the other uses fingers.
- The champions stand on their boxes, but if you're holding a printed piece there the game doesn't draw one, and the shots and hits land on your piece instead.
- Two people sit at opposite ends of the tablet, and each of them has their cards, instructions and numbers facing them.
- When somebody fills their vault the crystal floats over to them and their whole team gathers round it to celebrate.

It has a page of its own at [slidestick.fun/play/clash](https://slidestick.fun/play/clash/), because it uses [PixiJS](https://pixijs.com) for the animation. I haven't tried it with real pieces yet.

### Install it as an app

You can install the site so that the games open full screen from their own icon, and it saves everything on the device so they work without the internet too. Linked screens are the exception, because they talk to each other through the relay.

- **Android:** open [slidestick.fun/play](https://slidestick.fun/play/) in Chrome and tap **Install full screen app** at the bottom of the menu. If the button isn't there, use **Add to Home screen** in Chrome's own menu.
- **iPad:** open the same page in Safari, tap **Share** and then **Add to Home Screen**. The browser goes away but iPadOS keeps the clock and battery at the top, and a website can't turn those off. The app keeps its own settings, so you will need to go through **Setup** again if you had already done it in Safari.
- **Laptop or PC:** Chrome and Edge show an install icon in the address bar, and the app opens in a window of its own.

When I push a new version you get it the next time you open the app with a connection.

### No Slidestick? Use your fingers

On a tablet, choose **Fingers** on the title screen and hold your hand on the glass as if you were gripping a Slidestick:

- Your thumb, middle and ring fingers steer, so slide your hand to move and twist it to turn. The game turns further than your wrist does, so you don't have to contort yourself.
- Tap with your index finger to fire.
- Lift your hand off to pause Rocket Blaster; in Puck Duel you freeze, just as you would with a Slidestick.

If you run out of twist, lift one steering finger at a time and put it back down where it is comfortable. There is nothing to calibrate, but the iPad gesture setting below still applies, and two people playing Puck Duel need a screen that can track eight touches at once. I haven't tried this with real hands on a tablet yet, so let me know how you get on.

### Run it without a server

The games are a single static page and don't need a backend; only the **Link screens** test does. Run `npm run build` and you get `dist/play/index.html`, which you can double-click to open on a computer or put on any static web host. Portal Clash is the exception: it is in `dist/play/clash/` and only runs from a web address. For a tablet you will want it on a web address, because tablets don't reliably run pages opened as files.

## Before it touches your screen

**A Slidestick can permanently scratch or damage a screen.** It is hard plastic sliding on glass, and a rough print or a grain of grit under a pad can leave marks. Fit a screen protector that you are happy to replace, wipe the pads and the glass before every game, and never use it on a folding or soft plastic screen. I haven't done any long-term wear testing and you use it at your own risk.

It also has small parts that can snap off, so keep it away from children under three and from pets. The full notes are at [slidestick.fun/safety](https://slidestick.fun/safety/).

## Print a Slidestick

The model is [Slidestick.scad](Slidestick.scad) (the OpenSCAD source), and there are three files to print: [Slidestick-base.stl](Slidestick-base.stl), [Slidestick-cap.stl](Slidestick-cap.stl) and [Slidestick-pillars.stl](Slidestick-pillars.stl).

1. Print everything in **conductive PLA** without supports, the way up it loads, with the pillars at 100% infill because their weight is what holds them on the glass. There are three pillars, each slightly thinner than the last, and you only need the one that slides most freely without rattling.
2. Drop the pillar into the flat side of the base, narrow end first. Guide the trigger foot through the hole in the nose and press the two parts together until all four clips click.
3. Lay a sheet of fine sandpaper on something flat and gently drag the Slidestick over it a few times, pads down, so that the contacts are smooth. Wipe off all of the dust before it goes near your screen.

Printers vary, so if the fit or the feel is off these are the values in the `.scad` file I would look at first:

| Value | Changes |
|---|---|
| `key_fit` | How tightly the two parts join |
| `clip_catch` | How firmly the clips hold; lower it if one snaps |
| `hinge_t` | How hard the button is to press, and how strongly it comes back; force goes up with the cube of the thickness |
| `foot_swing` | Raise it if the trigger sticks, to give the foot more room towards the centre |
| `gaps` | How loosely each of the three pillars fits |

Earlier designs and test prints are in [old-models](old-models/), and you don't need any of them to print a Slidestick.

### How it works

The piece has no capacitance of its own and simply carries the touch of your hand, which means the screen only sees the pads while you are holding it. Each pad has a specific job:

| Pad | Job |
|---|---|
| `TAIL`, `LEFT`, `RIGHT` | Always on the glass, and their uneven triangle gives the direction |
| `LIFT` | A loose pillar in the centre, so it leaves the glass last and we can tell a lift from letting go |
| `FIRE` | Under the nose, and touches the glass only while the button is pressed |

## Use it on a tablet

I would recommend a tablet. iPhones only track five touches and the Slidestick can use all of them, so one stray finger is enough to lose tracking. Puck Duel with two Slidesticks needs a screen that can track ten touches at once.

1. Open [the games](https://slidestick.fun/play/) on the tablet. To try your own changes, put it on the same network as your computer, run `npm run dev` and open the `Network` address it prints; if that doesn't load, check that your firewall allows Node.
2. On an iPad, turn off **Four & Five Finger Gestures** in Settings, under Multitasking & Gestures, otherwise iPadOS can cancel the touches.
3. On the title screen choose **Slidestick**, tap **Setup** and follow the steps. It shows you which pads are touching.

The Touch Lab shows every pad live. It also times how far apart the pads leave the glass, because they should all go at once when you let go and one after another when you lift. **Start test** asks for 10 releases and 10 lifts, shows you whether the two can be told apart and suggests the best setting. **Guess mine** turns it round: lift or let go as you like, and it guesses which one you did while you keep score. This works even if the centre pad isn't registering. The games use the same timing and the same setting, so whatever you choose here carries over to them.

The **Touch counter** shows how many touches the screen can see right now and the most it has seen at once. Add fingers one at a time until the number stops going up and you have the limit for your tablet, and it tells you if the screen cancels touches when you go over. A standard iPad is reported to see 11 and each piece uses four or five, so I am designing the games around no more than two pieces on the screen. It is also worth standing a few pieces on the glass and letting go, because the number should go back to 0.

The **Piece identifier**, on the title screen and in the Touch Lab, is for games that need to know which piece is which, because each piece has its pads in different places. It knows the eight board game bases below, and two more Slidesticks, which you can make by setting `piece` to 2 or 3 and `join` to `clips` in [the earlier model](old-models/Slidestick.scad). I haven't tested any of these on a real screen yet. The screen only sees a piece while you hold it, so a piece you let go of stays where you left it until you pick it up again.

**Link screens**, also in the Touch Lab, is a first try at games that spread over more than one tablet. Choose **Get a code** on one, then point the camera of the other at the square or type the code. Put them side by side and swipe from the middle of each one towards the other, aiming both swipes at the same spot between them, and they work out where they are. You can then roll a ball from one to the other, and it tells you how far your finger landed from where it was expected. Calibrate each tablet first, as otherwise their sizes are a guess. It works with up to four screens, and I have only tried it with browser windows on a computer so far.

**If you print one, I'd really like to see your data.** Please open an issue with your tablet model, your filament and the file from **Export JSON**, which includes your browser and device type along with the touches you recorded.

## Board game pieces

I'm also designing a set of pieces for [Ember](#ember): a dragon, a hero, a guard and a scout for each player. I haven't printed them yet, so please treat them as a work in progress. The model is [Slidestick-figures.scad](Slidestick-figures.scad) and the files to print are in [figures/medieval](figures/medieval/), [figures/robots](figures/robots/), [figures/magic](figures/magic/) and [figures/military](figures/military/), with the pillar and ring that every set uses in [figures](figures/).

Each piece is a figure on a base, and it is the base that the screen recognises. There are eight in a set, and each has its number and the name of its figure underneath. Print everything without supports, the way up it loads. The figures, bases and pillars are conductive PLA, with the bases and pillars at 100% infill, and the rings are ordinary PLA in each player's colour. Drop the pillar into the base narrow end first, put the ring over the cone, push the figure on and turn it clockwise until it is tight.

There are three more sets with the same four jobs and their own names under their bases: robots, sorcerers and witches, and the military. The pads are the same in every set, so the games see a drone, a phoenix or a jet as a dragon, and so on along each row of the table below, and the medieval names are the ones the **Piece identifier** shows. Set `theme` to `robots`, `magic` or `military` in the model to see a set together. [Portal Clash](#portal-clash) draws all four sets, and the other games stick with the medieval ones.

This is the base to print for each figure, and the file names say the same:

| Medieval | Robot | Magic | Military | Teal base | Orange base |
|---|---|---|---|---|---|
| Dragon | Drone | Phoenix | Jet | 1 | 7 |
| Hero | Runner | Sorcerer | Ranger | 3 | 8 |
| Scout | Rover | Witch | Soldier | 4 | 5 |
| Guard | Blocker | Dwarf | Tank | 2 | 6 |

![The military figures, each above its two bases](docs/images/bases-military.png)

![The magic figures, each above its two bases](docs/images/bases-magic.png)

![The robot figures, each above its two bases](docs/images/bases-robots.png)

![The medieval figures, each above its two bases](docs/images/bases-medieval.png)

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

If you don't have a printed piece, use `PieceSimulator` in place of `TouchSource` and it will send the same kind of touches from a mouse and keyboard. For two Slidesticks on one screen, `PairTracker` sorts the touches and gives you a tracker for each. `FingerTracker` gives you the same position, heading and trigger from a bare hand.

## Develop

| Command | What it does |
|---|---|
| `npm test` | Unit tests, including bots that play both games |
| `npm run test:smoke` | Browser tests, using your installed Chrome |
| `npm run relay` | The relay for linked screens, which you run next to `npm run dev` after building once |
| `npm run build` | Type check, then build the website and games into `dist/` |

| Folder | Contents |
|---|---|
| `src/piece/` | The tracker, with the pad positions in `profiles.ts` |
| `src/game/` | Rocket Blaster's rules, level, drawing and sound |
| `src/duel/` | Puck Duel's rules, drawing and computer opponent |
| `src/ember/` | Ember's rules, drawing and computer opponent |
| `src/link/` | Linking screens: the connection, the positions and the QR code |
| `relay/` | The relay that passes messages between linked screens |
| `src/bedrock/` | Bedrock's rules, drawing and computer opponent |
| `src/showdown/` | Showdown's rules, drawing and computer opponent |
| `src/clash/` | Portal Clash's rules, drawing and computer opponent |
| `docs/` | [Context for the whole project](docs/slidestick-context.md) and [a brief on Showdown](docs/showdown-brief.md), its rules and its pieces, for anyone (or any AI agent) working on them, and briefs for making graphics for [Rocket Blaster](docs/rocket-blaster-brief.md) and [Puck Duel](docs/puck-duel-brief.md) |
| `src/ui/` | Menus, setup and the Touch Lab |
| `figures/` | The board game pieces to print |
| `old-models/` | Earlier Slidesticks and test prints |
| `index.html`, `safety/`, `site/` | The website, with its styles, pictures and fonts |
| `play/` | The page the games run in |
| `src/config.ts` | Every number you might want to tune |
| `tests/traces/` | Labelled recordings from the Touch Lab, which run as tests |

Add `?sim=1` to the address to force the simulator, or `?sim=0` to force touch.

**Next steps:** test a printed Slidestick on a real screen, then two of them together, followed by keeping the screen awake and performance checks on a tablet.

## Host the website

The website and the games are plain files, hosted on Cloudflare Workers as static assets with the settings in `wrangler.jsonc`. The one exception is a small relay that passes messages between linked screens. It stores nothing, and the link is gone when the last screen leaves. `npm run deploy` builds and publishes them if you are signed in to Cloudflare.

## Licence

- **Code:** [MIT](LICENSE)
- **Website fonts** (`site/fonts/`): [SIL Open Font License](site/fonts/OFL.txt)
- **3D models** (the `.scad` and `.stl` files): [CC BY 4.0](LICENSE-3D-MODEL.md)

Both allow commercial use; I just ask that you keep the copyright notice with the code and give credit when you share the model.
