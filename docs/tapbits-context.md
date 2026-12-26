# Tapbits: context for the whole project

This is everything you need to work on Tapbits without having seen how it was made: what it is, how the screen sees it, the printed pieces, every game, the look, the code, and what is settled and what isn't. Give it to any AI agent or person who is joining in.

It was written on 22 December 2026. Where it disagrees with the code, the code is right, and `src/config.ts` has every number.

## The short version

Touchscreens give you nothing to hold on to, so Tapbits are 3D printed pieces that you play with on the glass. The first was the **Slidebit**, a 3D printed controller that sits on the glass of a tablet: slide it to move, twist it to turn, press the button on top to fire and lift it off to pause. It is printed in conductive PLA with no electronics, and the screen sees its pads as fingertips.

**Tapbits** is the name of the whole project: the site, the app, the printed pieces and the games. It was called Slidestick until 22 December 2026, when it had grown to cover more than the controller. The controller kept that name until 24 December 2026 and is now the **Slidebit**. **Slidebit only means the controller**, so don't use it for the project, and don't call the other pieces Slidebits. The repo, the model files and the code still use `slidestick`.

Every printed piece has a name that ends in "bit", and the logo of each one is made from the Tapbits logo by `scripts/piece-logos.mjs`, apart from the Slidebit's. The games keep their own names, so you play Beat Deck with the Deckbit.

The project has four parts:

1. **The Slidebit**, a controller that anyone can print at home.
2. **Squadbits**, sixteen board game figures in four sets that work in the same way.
3. **The Deckbit and the Drivebit**, a DJ deck for Beat Deck and a steering wheel for Street Shift. I haven't printed either of them yet.
4. **Four games in a web browser**, and the first version of a fifth, which also play with bare fingers, or with a mouse and keyboard.

| | |
|---|---|
| Who makes it | Gavin Hamilton, as a personal open source project |
| Website and games | <https://tapbits.fun> and <https://tapbits.fun/play/> |
| Code and models | <https://github.com/gavinhamilton1/slidestick>, which still has the old name |
| Licences | MIT for the code, CC BY 4.0 for the 3D models |
| Where it is today | Everything is still being tested, and the site is a testing ground that hasn't been announced |

**What Gavin is aiming for**
- A simple project to do at home: print it, clip it together and play. No glue, no wiring, no copper and nothing hard to buy.
- Games that suit children, are quick to pick up and take about 15 minutes at most.
- Something that others can print, change and build their own games for.

## How the screen sees a piece

A tablet looks for the electrical effect of a fingertip. The plastic conducts, so it carries the touch of your hand down to the pads. This leads to rules that every game has to live with:

- **A piece only exists while a hand is on it.** Let go and every touch vanishes, even though it is still standing there.
- **The screen only sees dots.** It can't tell a pad from a finger, so pieces are recognised by the distances between their pads.
- **There is a limit to how many touches a screen can follow.** A standard iPad is reported to see 11, most Android tablets about 10 and an iPhone only 5. A Slidebit uses 4, or 5 with the button pressed, and a board game piece uses 4. **So no game may ever need more than two printed pieces on the screen at once.**
- **A hand hides what is under and behind it**, so nothing important should appear there.
- **Real sizes matter.** The games work in millimetres, and the scale is a guess until a Slidebit has been held still on the screen for a second, which Rocket Blaster and Puck Duel use to measure it (`src/ui/measure.ts`).

### The Slidebit's pads

Positions are in mm from the centre, with the nose pointing along +x.

| Pad | Position | Job |
|---|---|---|
| `TAIL` | -13, 0 | Always on the glass |
| `LEFT` | 4.4, -13.1 | Always on the glass |
| `RIGHT` | 4.4, 13.1 | Always on the glass. The three make an uneven triangle, which gives the direction |
| `LIFT` | 0, 0 | A loose pillar in the middle that drops under its own weight, so it leaves the glass last |
| `FIRE` | 17.2, 0 | Under the nose, and only touches while the button is pressed |

**Lifting or letting go?** Both make the touches disappear. When you let go they all vanish together, and when you lift they go one after another. The tracker times the gap between the first and the last, and more than 18 ms counts as a lift. The setting can be tuned for each tablet in the Touch Lab.

A tracked piece is always in one of four states: `ABSENT`, `TRACKING`, `RELEASED` or `LIFTED`. The events are `acquired`, `triggerDown`, `triggerUp`, `released`, `lifted` and `cancelled`.

## The Slidebit itself

A teardrop, 36 mm wide and 41.5 mm long, with a pinched waist for your fingers and a button on top. It comes in three parts, which print without supports:

| File | What it is |
|---|---|
| `models/Slidestick/Slidestick-base.stl` | The body with its three fixed pads, and the chamber for the pillar |
| `models/Slidestick/Slidestick-cap.stl` | The top, with the button on a thin hinge. It clips on with four catches |
| `models/Slidestick/Slidestick-pillars.stl` | Three pillars, each slightly thinner than the last. Use the one that slides most freely without rattling |
| `models/Slidestick/Slidestick.scad` | The OpenSCAD source for all three |

Print it in conductive PLA with the pillars at 100% infill, then rub the pads lightly on fine sandpaper laid flat and wipe off the dust.

**What was tried before:** a spring for the centre pad, which didn't register reliably, then foil and a peg, which was too fiddly. The loose pillar is much more reliable. The button was sticking on the last print and didn't come back strongly, so it now has more room and a thicker hinge, and **that hasn't been printed yet**. All of the earlier designs are in `old-models/`.

**There is only one Slidebit.** Never mention versions of it, because it is always just the latest. The choices a player sees are Slidebit, Fingers, or Mouse on a laptop or PC.

### Safety

- **It can permanently scratch a screen.** Use a screen protector you are happy to replace, and wipe the pads and the glass first. It isn't recommended for folding or soft plastic screens. Gavin tests on his own Galaxy Z Fold 7, so the games are made to fit one, but that isn't advice to put a print on yours.
- It has small parts, so keep it away from children under three and from pets.
- The full notes are at <https://tapbits.fun/safety/>. Any page that invites people to use a Slidebit should link to them.

## Squadbits

Each Squadbit is a **figure** twisted onto a **base**, with a coloured **ring** between them and a loose **pillar** inside. The base is what the screen recognises and the figure is only for show. Figures, bases and pillars are conductive PLA, and rings are ordinary PLA in teal or orange.

There are four sets of figures, and **the same eight bases for all of them**: A1 to A4 for the A squad and B1 to B4 for the B squad. The settings on the games page say which set each squad is, and every game should use them (`src/ui/squads.ts`).

| Base | Job | Medieval | Robots | Magic | Military |
|---|---|---|---|---|---|
| A1 and B1 | Flyer | Dragon | Drone | Phoenix | Jet |
| A2 and B2 | Attacker | Knight | Runner | Sorcerer | Ranger |
| A3 and B3 | Scout | Scout | Rover | Witch | Soldier |
| A4 and B4 | Defender | Guard | Blocker | Dwarf | Tank |

In the code the jobs go by the first set's names: `dragon` is the flyer, `knight` the attacker, `scout` the scout and `guard` the defender.

![The sixteen figures](images/all-figures.png)

- Bases are up to 37 mm across, so **a square or box for one needs 38 mm**. Each has its squad, number and job underneath, such as A1 FLYER.
- The pads are the same in every set, so the screen can't tell a Phoenix from a Dragon and goes by the settings. A new set only needs four figures and no new bases.
- Eight different bases is about as many as this size can tell apart reliably. In simulations 8 were read correctly 94% of the time on each reading, 10 dropped to 92% and 14 to 83%.
- The source is `models/Slidestick/Slidestick-figures.scad`, and the files to print are in `models/figures/`.
- **None of the figures or bases have been tried in a game on a real screen yet.**

## The games

Every game can be played with fingers or a mouse, and all but Rocket Blaster can be played against a person or the computer.

| Game | Players | Address | Played with |
|---|---|---|---|
| Rocket Blaster | 1 | `/play/#play` | Slidebit, fingers, mouse |
| Puck Duel | 2, or 1 | `/play/#duel` | Two Slidebits, fingers, mouse and keyboard |
| Portal Clash | 2, or 1 | `/play/clash/` | Squadbits, fingers, mouse |
| Beat Deck | 1 | `/play/deck/` | Fingers, mouse, or the Deckbit |

**Every game has a pause button**, or Escape on a keyboard, with Resume, Start again or Change match, the sound and motion settings, and Quit. The other hand is often holding a piece, and browsers don't make a click out of a tap while something else is touching the screen, so use `button` or `onTap` from `src/ui/menuParts.ts` for anything that can be pressed during a game.

### Rocket Blaster

An arcade space shooter where the Slidebit is the rocket. A brief for its graphics is in [rocket-blaster-brief.md](rocket-blaster-brief.md).

- **Always upright.** The rocket starts low down, pointing up. Asteroids and aliens only come in from the top two thirds of the screen, because the player's hand hides the rest. A drone that gets past flies off the bottom and doesn't turn back.
- **Three levels**, each with six waves and a boss, and each takes a few minutes. The score and the power ups carry over, and the shields fill up again. Once a level has been beaten you can start from the next one.
  - **Asteroid Belt:** asteroids, drones that chase you and gun turrets, then the **mining station**. It can only be damaged through the gap in its turning ring, and at half health it speeds up and launches drones.
  - **Drone Nebula:** adds weavers, which swing from side to side, and mines, which let off a ring of shots when they go. The **hive** can only be damaged while its eye is open, which is for seven seconds after its pods have all been shot.
  - **Alien Stronghold:** adds phantoms, which hide and turn up somewhere else, and gunships. The **dreadnought** has two gaps in its ring and a beam that you have to get out of the way of, and it loses the ring altogether near the end.
- **Power ups** come from some of the enemies, and from a boss each time it gets angrier. They add blasters, plasma and homing missiles in a fixed order (`weapons.order` in `src/config.ts`), and with everything on board they mend a shield. A hit costs one, but never the ones that a later level starts you with.
- **You have to keep moving.** With enemies about, a rocket that stays within 34 mm for around four seconds gets a red target on it, and 1.7 seconds later something lands there and costs a shield. It can't be shot down.
- **The guns heat up** with each press, and faster with more power ups. Two bars climb the sides of the ring to show it. At the top the guns lock for about three and a half seconds, so firing in bursts beats hammering the button.
- Power ups are only pulled in from 38 mm, so you have to go and get them. About half of what flies in heads straight for the rocket.
- One press fires everything the rocket has. You have five shields, and a hit costs one. Five kills in a row raise the score multiplier, up to 4.
- Letting go slows time down for a moment and then pauses. Lifting off pauses straight away.

### Puck Duel

Air hockey where the Slidebit is both the goal and the shooter. A brief for its graphics is in [puck-duel-brief.md](puck-duel-brief.md).

- **Always upright**, with Blue at the bottom and Orange at the top, facing each other.
- A ring 54 mm across surrounds each piece. The 80 degree opening at the front is the goal, and shots come out of it, so you have to open yourself up to score. The rest of the ring bounces pucks away.
- You have one puck at a time, and it lasts 5 seconds. Your own rebound can score against you.
- Lift off or let go and you freeze facing forward for 3 seconds with your goal open.
- First to 3 goals, or whoever is ahead after 2 minutes. If it is level, the player who spent longer with their goal facing the other side wins.

### Portal Clash

The game for Squadbits, and the most finished of the three. Everything about it, including the story, artwork, odds and code, is in [portal-clash-brief.md](portal-clash-brief.md).

- **Story:** crystals have torn open portals between eras. Two teams of four want the one **Time Crystal**.
- Every round, each player holds one piece in one of their three boxes until its ring is charged, which takes 0.8 seconds. Then each champion fires through the crystal at one of the other side's boxes, picked by luck.
- A hit takes the attack off the other piece's defence and puts one energy in your vault. **The first vault to reach ten wins the crystal.** Knocking out the whole team wins as well.

| Job | Attack | Defence | Special |
|---|---|---|---|
| Dragon | 4 | 8 | Rests for two rounds after playing. Can use the crystal |
| Knight | 3 | 9 | Can use the crystal |
| Scout | 2 | 5 | If it survives the round, one of the other side's boxes is blocked for the next one |
| Guard | 1 | 10 | The hardest to knock out |

- Every other piece rests for one round. The Dragon and the Knight can each go **on the Time Crystal** once in a battle, which hits all three boxes at half power. While they're up there one of their boxes is marked, and a shot at that one hits them. They have a 1 in 3 chance of being hit, and a hit does half the damage.
- A game is one battle or the best of three. Gavin finds that it takes 3 to 4 minutes in real play.
- It has been simulated thousands of times to look for a way to always win, and there isn't one that we have found. **Run those simulations again if you change the numbers.**

### Beat Deck

This is a playpen rather than a game, with no score, levels or losing. There are two records, A and B, whose waves scroll next to each other above a deck at the bottom of an upright screen. The deck has twelve controls: jog wheel, play, cue, A/B, tempo, volume, treble, bass, filter, crossfader, and two effects buttons. What each effects button does is chosen with **Effects** at the top of the screen, or in the pause menu, from 30 record effects, drum beats and sounds (`effects.ts`), and the drums and sounds are worked out by `kit.ts` rather than recorded. A/B, or tapping a record on the screen, chooses which one the deck works, and the crossfader always works on both. Sync matches the speeds and lines up the beats.

- **Controls never jump.** One deck works both records, so each setting moves from where it was when the control moves. A printed crossfader is the exception, because where it is always counts.
- **The music** comes from a record box of 20 tracks that are free to use, your own files, which never leave the device, or a search of Kevin MacLeod's music. A grown-up can also turn on the Internet Archive's netlabels and Audius in the settings. What gets played is kept on the device. Only use tracks that the artist or their label shared themselves, because the licences on other uploads are often wrong. It has to suit children.
- **Spotify isn't possible.** Their developer rules don't allow mixing and there is no way to get at the sound.
- `player.worklet.js` plays both records on one clock, `beats.ts` works out the speed of a track and `mixer.ts` has the settings.
- The deck is drawn on the screen for fingers or a mouse, in the same places as the Deckbit, the printed one, will have them. Its model still has the eight controls from before A/B, treble and the effects were added, so it needs updating to match `src/config.ts`. The Deckbit is 150 x 127 mm and hasn't been tested yet. Only the parts you touch are conductive, and the frame, springs and clamps are normal PLA. The clamps fit tablets from 160 to 218 mm wide. It counts as one piece, but each control that is being held is a touch.

### Street Shift

A driving game that is still a first version, at `/play/drive/`. You drive round a small 3D city, either freely or to deliver a parcel. It has a printed piece of its own, the Drivebit, with a steering wheel, a slider for forward, neutral and reverse, and a handbrake, which needs 3 touches and hasn't been printed yet. The car sets off by itself in forward, so there are no pedals. Everything about it is in [street-shift-brief.md](street-shift-brief.md).

### Boot Camp

A running game that has only just been started, at `/play/camp/`. A recruit runs down a military assault course with three lanes. It has a printed piece of its own, the rocker, which is a joystick that tilts left or right to change lane, forward to jump and back to duck. You can also slide it from lane to lane. It rolls on a dome, so the screen sees it as one sliding touch, and it hasn't been printed yet. Everything about it is in [boot-camp-brief.md](boot-camp-brief.md).

### The games page and the test tools

- **The games page** (`/play/`) is a poster for each game and nothing else. Games open straight away, with no setup first. The gear has the choice of Slidebit, fingers or mouse, the sound and motion settings, the piece identifier and installing the app.
- **The posters** are put together from each game's artwork by `scripts/posters.mjs`.
- **Touch Lab** (`/play/#lab`, which nothing links to) shows every pad live, tests lifting against letting go, counts touches and records them to a file.
- **Piece identifier** (`/play/#pieces`) says which piece is on the glass.
- **Link screens** (`/play/#link`) joins up to four tablets into one play area through a small relay.

## Playing without a Slidebit

- **Fingers:** hold your hand as if you were gripping one. Thumb, middle and ring fingers steer, and the index finger taps to fire. Portal Clash just needs a finger on a box.
- **Mouse and keyboard:** the mouse moves, Q and E turn, Space or a click fires, L lifts. In Puck Duel, Orange has the arrow keys, comma and full stop, Enter, and P.

## The look

There isn't one style for the whole project yet, so each game has its own:

| | Style | Main colours |
|---|---|---|
| Website and games page | Bold and playful, from the logo, with slanted speed lines and Barlow lettering | Navy `#10123d`, lime `#d3f531`, pink `#f5306f`, orange `#fb9a3c` |
| Menus inside games | Dark and plain | Near black `#070b16`, text `#dfe6f7`, blue buttons `#2f6fed` |
| Rocket Blaster | Neon outlines on black | Ice blue `#7fe3ff`, violet `#b9a3ff`, green `#b6ff6b`, red `#ff5d5d` |
| Puck Duel | A neon sports arena at night, with light tubes, dark metal and lots of sparks | Blue `#5fd4ff`, orange `#ffa64d`, green `#b6ff6b` |
| Portal Clash | Colourful cartoon with thick outlines and big effects | Teal `#35b6c9`, orange `#f08a24`, lime `#d2f632`, gold `#ffd166`, navy `#10123e` |
| Beat Deck | A night club with a crowd, glowing waves and a big record. A is cyan and B is pink | Lime `#d3f531`, pink `#f5306f`, cyan `#5fd4ff`, orange `#fb9a3c`, violet `#c792ff`, navy `#0a0b2a` |

- **Two people sit at opposite ends of the tablet**, so anything both of them need to read is shown twice, once facing each way.
- **Instructions on the board are large, stylised and short.**
- With a mouse, the cursor always stays visible.
- There is a **Reduced motion** setting, and every new effect has to respect it.

## The code

TypeScript in strict mode, built with Vite. All four games are drawn with PixiJS, and there is no framework or engine besides that. Street Shift is the exception, and uses Three.js because it is in 3D. Portal Clash, Beat Deck and Street Shift each have a page of their own. The rest build into a single HTML file that runs straight from disk.

| Folder | What is in it |
|---|---|
| `src/config.ts` | Every number you might want to tune |
| `src/piece/` | The tracker. It is separate from the games and has no dependencies, so it can be copied into another project |
| `src/game/`, `src/duel/`, `src/clash/` | One folder for each game. `world.ts` has the rules, `scene.ts` the drawing and `bot.ts` the computer player |
| `src/ui/` | The games page, menus, settings, the Touch Lab, and the page around each game. `portrait.ts` keeps a game upright |
| `src/link/`, `relay/` | Linked screens, and the relay they talk through |
| `index.html`, `safety/`, `site/` | The website |
| `play/` | The pages the games run in |
| `assets/`, `scripts/` | The artwork for the games, and the scripts that prepare it. `scripts/duel-art.mjs` draws everything in `assets/duel/`, and `scripts/rocket-art.mjs` everything in `assets/rocket/` |
| `models/`, `old-models/` | The pieces to print, and earlier designs |
| `tests/unit/`, `tests/smoke/` | Tests for the rules and the tracker, and tests in a real browser |

**How a touch becomes a move:** `TouchSource` turns browser events into frames, a tracker turns frames into a position, a heading and events, and the game's world takes those as its input. `PieceSimulator` makes the same frames from a mouse, so everything after it runs exactly as it would with a real piece. For two pieces there is `PairTracker`, for the board game pieces `PieceSetTracker`, and for hands `FingerTracker`.

| Command | What it does |
|---|---|
| `npm install`, then `npm run dev` | Runs everything at `http://localhost:5173/play/`, and prints an address for a tablet on the same network |
| `npm test` | Unit tests, including bots that play whole games |
| `npm run test:smoke` | Browser tests, which need Chrome. Never run two at once, because they share ports |
| `npm run build` | Checks the types and builds into `dist/` |
| `npm run relay` | The relay for linked screens, next to `npm run dev` |

Add to the address, before the `#`: `?sim=1` for a mouse, `?sim=0` for touch, or `?debug=1` to reach the game from the console.

**Publishing:** every push to `main` goes live on tapbits.fun through Cloudflare Workers in about a minute. The site can be installed as an app and works offline, apart from linked screens.

## Rules for working on it

- **Ask Gavin before you commit, push or publish anything**, because a push goes live by itself.
- Put every number you might want to tune in `src/config.ts`. Keep the rules out of the drawing code, and the screen out of the rules.
- Don't add libraries, engines or files from elsewhere without asking. PixiJS is agreed for all of the games, and Three.js for Street Shift.
- Never need more than two printed pieces on the screen.
- If real touches don't match what is written here, say so and suggest a change. Don't work round it quietly.
- Every game needs unit tests for its rules, a bot, and a browser test, and has to fit an 11 inch tablet, an unfolded phone of about 129 x 143 mm and a laptop.
- Only add things that can be shared under the licences above.
- The repo is public, so keep personal details, addresses and printer project files (`.3mf`) out of it.

**Writing**
- British English, in plain, connected sentences, with no em-dashes and no emojis. Public text is written as Gavin, in the first person.
- For the games, write for an 8 year old and the adult with them.
- Say "out" or "knocked out", and never "killed" or "dead". It is "defence" in Portal Clash, not "health".
- Be honest about what hasn't been tested.

## What is settled and what isn't

**Settled:** the four games, the pillar for the centre pad, one Slidebit with no versions, fingers and mouse as the other ways to play, two pieces at most on the screen, both licences, Tapbits as the name, Slidebit, Squadbits, Deckbit and Drivebit for the pieces, tapbits.fun as the address, the four sets of figures and their jobs, and Rocket Blaster and Puck Duel being upright only.

**Not tried on real hardware yet**
- The stronger hinge and the extra room for the button.
- Two Slidebits on one screen.
- Any of the printed bases in a game, including two held at once in Portal Clash.
- The upright versions of Rocket Blaster and Puck Duel.
- Playing with bare hands, and linked screens on real tablets.

**Still open**
- New artwork for Rocket Blaster, using its brief.
- Whether a Portal Clash match should be longer.
- Whether all of the games should share one look.
- Longer term, games that spread over several tablets.
