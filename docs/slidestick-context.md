# Slidestick: context for the whole project

This is everything you need to work on Slidestick without having seen how it was made: what it is, how the screen sees it, the printed pieces, every game, the look, the code, and what is settled and what isn't. Give it to any AI agent or person who is joining in.

It was written on 22 December 2026. Where it disagrees with the code, the code is right, and `src/config.ts` has every number.

## The short version

Touchscreens give you nothing to hold on to. The **Slidestick** is a 3D printed controller that sits on the glass of a tablet: slide it to move, twist it to turn, press the button on top to fire and lift it off to pause. It is printed in conductive PLA with no electronics, and the screen sees its pads as fingertips.

The project has three parts:

1. **The Slidestick**, a 3D model that anyone can print at home.
2. **A set of board game pieces** that work in the same way, with sixteen figures in four sets.
3. **Six games in a web browser**, which also play with bare fingers, or with a mouse and keyboard.

| | |
|---|---|
| Who makes it | Gavin Hamilton, as a personal open source project |
| Website and games | <https://slidestick.fun> and <https://slidestick.fun/play/> |
| Code and models | <https://github.com/gavinhamilton1/slidestick> |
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
- **There is a limit to how many touches a screen can follow.** A standard iPad is reported to see 11, most Android tablets about 10 and an iPhone only 5. A Slidestick uses 4, or 5 with the button pressed, and a board game piece uses 4. **So no game may ever need more than two printed pieces on the screen at once.**
- **A hand hides what is under and behind it**, so nothing important should appear there.
- **Real sizes matter.** The games work in millimetres, and the scale is a guess until the player runs Setup.

### The Slidestick's pads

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

## The Slidestick itself

A teardrop, 36 mm wide and 41.5 mm long, with a pinched waist for your fingers and a button on top. It comes in three parts, which print without supports:

| File | What it is |
|---|---|
| `Slidestick-base.stl` | The body with its three fixed pads, and the chamber for the pillar |
| `Slidestick-cap.stl` | The top, with the button on a thin hinge. It clips on with four catches |
| `Slidestick-pillars.stl` | Three pillars, each slightly thinner than the last. Use the one that slides most freely without rattling |
| `Slidestick.scad` | The OpenSCAD source for all three |

Print it in conductive PLA with the pillars at 100% infill, then rub the pads lightly on fine sandpaper laid flat and wipe off the dust.

**What was tried before:** a spring for the centre pad, which didn't register reliably, then foil and a peg, which was too fiddly. The loose pillar is much more reliable. The button was sticking on the last print and didn't come back strongly, so it now has more room and a thicker hinge, and **that hasn't been printed yet**. All of the earlier designs are in `old-models/`.

**There is only one Slidestick.** Never mention versions of it, because it is always just the latest. The choices a player sees are Slidestick, Fingers, or Mouse on a laptop or PC.

### Safety

- **It can permanently scratch a screen.** Use a screen protector you are happy to replace, and wipe the pads and the glass first. It isn't recommended for folding or soft plastic screens. Gavin tests on his own Galaxy Z Fold 7, so the games are made to fit one, but that isn't advice to put a print on yours.
- It has small parts, so keep it away from children under three and from pets.
- The full notes are at <https://slidestick.fun/safety/>. Any page that invites people to use a Slidestick should link to them.

## The board game pieces

Each piece is a **figure** twisted onto a **base**, with a coloured **ring** between them and a loose **pillar** inside. The base is what the screen recognises and the figure is only for show. Figures, bases and pillars are conductive PLA, and rings are ordinary PLA in teal or orange.

There are four sets, and the same four jobs in each:

| Job in the code | Medieval | Robots | Magic | Military | Teal base | Orange base |
|---|---|---|---|---|---|---|
| `dragon` | Dragon | Drone | Phoenix | Jet | 1 | 7 |
| `hero` | Hero | Runner | Sorcerer | Ranger | 3 | 8 |
| `scout` | Scout | Rover | Witch | Soldier | 4 | 5 |
| `guard` | Guard | Blocker | Dwarf | Tank | 2 | 6 |

![The sixteen figures](images/all-figures.png)

- Bases are up to 37 mm across, so **a square or box for one needs 38 mm**. Each has its number and the name of its figure underneath.
- The pads are the same in every set, so the screen can't tell a Phoenix from a Dragon. Players choose their set in the menu.
- Eight different bases is about as many as this size can tell apart reliably. In simulations 8 were read correctly 94% of the time on each reading, 10 dropped to 92% and 14 to 83%.
- The source is `Slidestick-figures.scad`, and the files to print are in `figures/`.
- **None of the figures or bases have been tried in a game on a real screen yet.**

## The games

Every game can be played with fingers or a mouse, and all but Rocket Blaster can be played against a person or the computer.

| Game | Players | Address | Played with |
|---|---|---|---|
| Rocket Blaster | 1 | `/play/#play` | Slidestick, fingers, mouse |
| Puck Duel | 2, or 1 | `/play/#duel` | Two Slidesticks, fingers, mouse and keyboard |
| Portal Clash | 2, or 1 | `/play/clash/` | Printed figures, fingers, mouse |
| Ember | 2, or 1 | `/play/#ember` | Printed figures, fingers, mouse |
| Bedrock | 2, or 1 | `/play/#bedrock` | Printed figures, fingers, mouse |
| Showdown | 2, or 1 | `/play/#showdown` | Printed figures, fingers, mouse |

### Rocket Blaster

An arcade space shooter where the Slidestick is the rocket. A brief for its graphics is in [rocket-blaster-brief.md](rocket-blaster-brief.md).

- **Always upright.** The rocket starts low down, pointing up. Asteroids and aliens only come in from the top two thirds of the screen, because the player's hand hides the rest. A drone that gets past flies off the bottom and doesn't turn back.
- Seven waves in about two or three minutes: small asteroids, large ones that split in two, drones that chase you, gun turrets, and then the **mining station**. The station can only be damaged through the gap in its turning ring, and at half health it speeds up and launches drones.
- One press is one shot. You have five shields, and a hit costs one. Five kills in a row raise the score multiplier, up to 4.
- Letting go slows time down for a moment and then pauses. Lifting off pauses straight away.

### Puck Duel

Air hockey where the Slidestick is both the goal and the shooter. A brief for its graphics is in [puck-duel-brief.md](puck-duel-brief.md).

- **Always upright**, with Blue at the bottom and Orange at the top, facing each other.
- A ring 54 mm across surrounds each piece. The 80 degree opening at the front is the goal, and shots come out of it, so you have to open yourself up to score. The rest of the ring bounces pucks away.
- You have one puck at a time, and it lasts 5 seconds. Your own rebound can score against you.
- Lift off or let go and you freeze facing forward for 3 seconds with your goal open.
- First to 3 goals, or whoever is ahead after 2 minutes. If it is level, the player who spent longer with their goal facing the other side wins.

### Portal Clash

The main game for the figures, and the most finished. Its full name is Showdown: Portal Clash. Everything about it, including the story, artwork, odds and code, is in [showdown-brief.md](showdown-brief.md).

- **Story:** crystals have torn open portals between eras. Two teams of four want the one **Time Crystal**.
- Every round, each player holds one piece in one of their three boxes until its ring is charged, which takes 0.8 seconds. Then each champion fires through the crystal at one of the other side's boxes, picked by luck.
- A hit takes the attack off the other piece's defence and puts one energy in your vault. **The first vault to reach ten wins the crystal.** Knocking out the whole team wins as well.

| Job | Attack | Defence | Special |
|---|---|---|---|
| Dragon | 4 | 8 | Rests for two rounds after playing. Can use the crystal |
| Hero | 3 | 9 | Can use the crystal |
| Scout | 2 | 5 | If it survives the round, one of the other side's boxes is blocked for the next one |
| Guard | 1 | 10 | The hardest to knock out |

- Every other piece rests for one round. The Dragon and the Hero can each go **on the Time Crystal** once in a battle, which hits all three boxes at half power.
- A game is one battle or the best of three. Gavin finds that it takes 3 to 4 minutes in real play.
- It has been simulated thousands of times to look for a way to always win, and there isn't one that we have found. **Run those simulations again if you change the numbers.**

### Ember

A strategy game where the pieces move freely and there are no squares. An ember lies in the middle, and the first Hero to carry it back to their castle wins.

- Move two different pieces a turn, except that the first turn of the game is one move.
- The Scout goes furthest, enemies can't slide past a Guard, the Dragon flies and leaves a line of fire, and only the Hero can carry the ember.
- Stop next to an enemy to attack. Whoever has more pieces close by wins, and the loser goes back to their castle.
- Left alone for too long, the ember flares and knocks out everyone near it.

### Bedrock

A cross between chess and a block building game, for children of about 8. It has a plain board for now, because the rules came first.

- A board of 6 x 8 squares with blocks of different heights. Dig up crystals, carry them home and be the first to put three on your beacon.
- Move one piece and then do one thing with it: dig, build, attack, or handle a crystal. The turn passes by itself.
- Everyone has four hearts and no turn can take more than two, so nobody is ever knocked out in one blow. Pieces come back after three turns, but a Hero beaten twice loses the game. Stealing crystals is allowed.
- On a small screen the board stretches round the piece you are playing, so that a printed base fits.

### Showdown

The first version of Portal Clash, with flat symbols, lines from every box and a race to each other's crystal. It is still in the menu and will probably come out.

### Setup and the Touch Lab

- **Setup** measures the Slidestick on the screen to work out the real scale, and shows which pads are touching.
- **Touch Lab** (`/play/#lab`) shows every pad live, tests lifting against letting go, counts touches and records them to a file.
- **Piece identifier** (`/play/#pieces`) says which piece is on the glass.
- **Link screens** (`/play/#link`) joins up to four tablets into one play area through a small relay.

## Playing without a Slidestick

- **Fingers:** hold your hand as if you were gripping one. Thumb, middle and ring fingers steer, and the index finger taps to fire. The board games just use a finger on a piece or a box.
- **Mouse and keyboard:** the mouse moves, Q and E turn, Space or a click fires, L lifts. In Puck Duel, Orange has the arrow keys, comma and full stop, Enter, and P.

## The look

There isn't one style for the whole project yet, so each game has its own:

| | Style | Main colours |
|---|---|---|
| Website and menus | Dark and plain, with a friendly logo and mascot | Near black `#070b16`, text `#dfe6f7`, blue buttons `#2f6fed` |
| Rocket Blaster | Neon outlines on black | Ice blue `#7fe3ff`, violet `#b9a3ff`, green `#b6ff6b`, red `#ff5d5d` |
| Puck Duel | Neon outlines on a dark table | Blue `#5fd4ff`, orange `#ffa64d`, green `#b6ff6b` |
| Portal Clash | Colourful cartoon with thick outlines and big effects | Teal `#35b6c9`, orange `#f08a24`, lime `#d2f632`, gold `#ffd166`, navy `#10123e` |

- **Two people sit at opposite ends of the tablet**, so anything both of them need to read is shown twice, once facing each way.
- **Instructions on the board are large, stylised and short.**
- With a mouse, the cursor always stays visible.
- There is a **Reduced motion** setting, and every new effect has to respect it.

## The code

TypeScript in strict mode, built with Vite. The games are drawn with Canvas 2D and have no framework or engine, except for Portal Clash, which uses PixiJS and has a page of its own. The rest build into a single HTML file that runs straight from disk.

| Folder | What is in it |
|---|---|
| `src/config.ts` | Every number you might want to tune |
| `src/piece/` | The tracker. It is separate from the games and has no dependencies, so it can be copied into another project |
| `src/game/`, `src/duel/`, `src/ember/`, `src/bedrock/`, `src/showdown/`, `src/clash/` | One folder for each game. `world.ts` has the rules, `render.ts` the drawing and `bot.ts` the computer player |
| `src/ui/` | Menus, settings, Setup, the Touch Lab, and the page around each game. `portrait.ts` keeps a game upright |
| `src/link/`, `relay/` | Linked screens, and the relay they talk through |
| `index.html`, `safety/`, `site/` | The website |
| `play/` | The pages the games run in |
| `assets/`, `scripts/` | Portal Clash's artwork, and the scripts that prepare it |
| `figures/`, `old-models/` | The pieces to print, and earlier designs |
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

**Publishing:** every push to `main` goes live on slidestick.fun through Cloudflare Workers in about a minute. The site can be installed as an app and works offline, apart from linked screens.

## Rules for working on it

- **Ask Gavin before you commit, push or publish anything**, because a push goes live by itself.
- Put every number you might want to tune in `src/config.ts`. Keep the rules out of the drawing code, and the screen out of the rules.
- Don't add libraries, engines or files from elsewhere without asking. PixiJS is agreed for Portal Clash only.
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

**Settled:** the pillar for the centre pad, one Slidestick with no versions, fingers and mouse as the other ways to play, two pieces at most on the screen, both licences, slidestick.fun as the address, the four sets of figures and their jobs, and Rocket Blaster and Puck Duel being upright only.

**Not tried on real hardware yet**
- The stronger hinge and the extra room for the button.
- Two Slidesticks on one screen.
- Any of the printed bases in a game, including two held at once in Portal Clash.
- The upright versions of Rocket Blaster and Puck Duel.
- Playing with bare hands, and linked screens on real tablets.

**Still open**
- New artwork for Rocket Blaster and Puck Duel, using their briefs.
- Whether a Portal Clash match should be longer.
- When the older Showdown comes out of the menu.
- Proper graphics for Bedrock and Ember, if the rules hold up.
- Whether all of the games should share one look.
- Longer term, games that spread over several tablets.
