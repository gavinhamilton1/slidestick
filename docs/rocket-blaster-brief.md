# Rocket Blaster: a brief for making its graphics

This is everything an artist or an image generator needs to draw Rocket Blaster without having played it. The first set of artwork is now in the game. It is all SVG, it lives in `assets/rocket/` and `scripts/rocket-art.mjs` draws it, so use this brief if you want to change it or make a set of your own that fits the same shapes.

![Rocket Blaster before it had any artwork, which shows the shapes to fit](images/rocket-blaster.png)

## The game

Rocket Blaster is a space shooter for one player, seen from straight above on a tablet held upright. The player holds a **Slidestick**, which is a 3D printed controller that sits on the glass, and the Slidestick is the rocket: slide it to move, twist it to turn and press the button to fire. There are three levels of a few minutes each, and it is suitable for children.

You are flying up through an asteroid belt. Rocks tumble down at you, then alien drones and gun turrets join in, and at the end there is an alien mining station with a shield ring around it. The ring has one gap that keeps turning, and you can only damage the station through the gap. Break it and you go on to the nebula, where everything is alive, and then to the alien stronghold, where everything is armour.

**How it should feel:** fast, bright and exciting, like a good arcade game or a Saturday morning cartoon. It is a friendly sort of danger, with no gore, no people getting hurt and nothing frightening.

## How the screen is laid out

- **Always upright.** Design for 158 x 227 mm, which is an 11 inch tablet. An unfolded phone is nearly square (about 129 x 143 mm), so keep anything important away from the edges of a background, because the edges get cropped.
- **The rocket is usually in the bottom third**, pointing up, with the player's hand and wrist covering most of what is below it. Put nothing important down there.
- **Everything comes from the top two thirds**, from the top edge or the upper part of the sides, and flies down.
- **The top 20 mm** has the shields and the weapons on the left, the boss's health bar in the middle and the score on the right, so keep the background quiet there.
- **The stars drift down**, so it feels like flying up. A background should join up with itself top to bottom.

## The real piece covers the rocket

The Slidestick is a teardrop about 36 mm wide and 41.5 mm long, with its narrow end pointing the way the rocket points. It hides whatever is drawn under it, so the parts of the rocket the player really sees are outside it:

- a **shield ring** 54 mm across, which goes all the way round the piece
- a small **pointer** at the front of the ring, showing where shots go
- a **flame** behind the ring, which gets longer with speed

The rocket itself is still needed, because people who play with a mouse or their fingers see all of it, and it is good for the title and the icon.

## What to draw

The sizes are how big each thing is on the glass. Everything is hit as a **circle** of that size, so fill the circle and don't leave big empty corners.

| Thing | Size | Colour | What it is and does |
|---|---|---|---|
| Rocket | 36 mm long, 28 mm wide | `#7fe3ff` ice blue | The hero. Pointed nose, two swept fins, chunky and toy-like |
| Shield ring | 54 mm circle, empty in the middle | `#7fe3ff` | A thin energy ring. Also needs a red `#ff5d5d` one for being hit |
| Engine flame | 7 mm wide, 4 to 20 mm long | `#ffb347` amber | 4 to 6 frames that loop |
| Rocket shot | 2.5 mm wide, about 9 mm long | `#eaffff` white blue | A short, bright bolt |
| Large asteroid | 20 mm | `#c9b79c` sandy rock | Takes 3 hits and splits into two small ones. 3 shapes |
| Small asteroid | 10 mm | `#c9b79c` | Takes 1 hit. 3 or 4 shapes that look like pieces of the large one |
| Drone | 10 mm | `#ff7ad9` pink | A little alien arrowhead that chases you. 1 hit |
| Turret | 14 mm | `#ffa54d` orange | An alien gun that parks at the edge and shoots at you. 4 hits. Draw the **base and the barrel separately**, because the barrel turns |
| Enemy shot | 5 mm | `#ff5d5d` red | A glowing ball, always red so it reads as danger |
| Mining station | 44 mm | `#b9a3ff` violet | The first boss. 36 hits. See below |
| Weaver | 12 mm | `#45d6b4` teal | Level 2. A living glider that swings from side to side. 3 hits |
| Mine | 12 mm | `#7d3fc0` purple | Level 2. A spiky ball with an amber heart, which lets off six shots when it goes. 4 hits |
| Pod | 12 mm | `#f06ab8` magenta | Level 2. Goes round the hive, with a green eye. 8 hits |
| Hive | 46 mm | `#cf4aa6` magenta | The second boss. A **body**, a green **eye** and one **lid**, which the game uses six times |
| Phantom | 12 mm | `#a3bcff` pale blue | Level 3. A thin blade of a ship that fades in and out. 9 hits |
| Gunship | 18 mm | `#6d7c9e` steel | Level 3. Heavy and armoured, with a gun on each side. 24 hits |
| Dreadnought | 48 mm | steel, `#ff9a2e` amber ring | The third boss. A **body**, a red **core** and a **ring** with two gaps of 62 degrees, in amber and in red |
| Power up | 10 mm, with a glow | blue, purple, orange or mint | Blasters, plasma, a missile or a shield, in a round case |
| Stronger shots | up to 6 mm wide | purple, then pink | The same bolt, bigger and hotter. There is a homing missile as well |
| Warning arrow | 8 mm | `#ff5d5d` | Flashes at the edge where something is about to come in |
| Explosion | 20 mm and 60 mm | amber and white | 8 frames each |

**The mining station is three separate pictures**, all with the same centre, because each part moves differently:

1. **The core**, 21 mm across, with a green `#b6ff6b` glow. This is the weak spot and it turns slowly.
2. **The body**, the dark machinery between the core and the ring, which stays still.
3. **The shield ring**, 44 mm across and about 3 mm thick, with **a gap of 70 degrees**. Draw the gap at the top and the game will turn it. There are two versions, violet for the first half of the fight and red `#ff5d5d` for the second half, when it gets angry. The gap has to be obvious at a glance, because it is the whole fight.

**Colour carries meaning, so please keep it:** blue is you, sandy is rock, pink and orange are aliens, red hurts, green is where to aim, and mint `#7ee0a1` is your shields. The background is nearly black, `#060914`.

**Also wanted**
- A **background**: deep space with a few faint nebulas and far off rocks, dark enough for everything above to stand out.
- A **title logo** saying "Rocket Blaster" in chunky, stylised letters.
- A **cover picture**, landscape at 1200 x 834, with the rocket taking on the station.
- A **victory picture**: the station breaking apart in green and gold light, with the rocket flying clear.

## How to supply it

- PNG with a see-through background, or SVG. The background, cover and victory pictures are full pictures.
- **16 pixels for every mm**, so a large asteroid is 320 px and the station is 704 px. Leave a margin of about 10% for glows. The background is 2048 x 2944 px.
- **One thing in each picture**, seen from **straight above**, centred, and **pointing up**.
- No shadows on the ground, no perspective and no lettering, apart from the logo.
- Light from the top left on everything, except things that glow.
- Check each one at its real size, because a drone is only 10 mm across. Bold shapes and few details work best.

## Prompts to start from

Put this style at the front of every prompt so that everything matches:

> Stylised arcade space game art for children, bold clean shapes, chunky toy-like proportions, smooth painted shading, crisp bright rim light and a soft neon glow, dark navy metal with bright accents, strong silhouette that reads at a very small size, top-down view from directly above, no perspective, no text, no people.

Then add one of these. For everything except the full pictures, finish with *"single object, centred, isolated on a transparent background"*.

- **Rocket:** a small heroic rocket ship seen from directly above, pointing straight up, rounded nose, two swept-back fins, dark navy hull with ice blue #7fe3ff glowing edges and a round blue cockpit window.
- **Large asteroid:** a chunky sandy brown asteroid, roughly circular, with a few big craters and facets, warm rim light.
- **Small asteroid:** a small broken chunk of sandy brown asteroid, roughly circular, with one crater and a fresh broken face.
- **Drone:** a small mischievous alien drone, arrowhead shape pointing straight up, dark body with hot pink #ff7ad9 glowing edges and one glowing eye.
- **Turret base:** a round armoured alien gun base with four bolts, dark metal, orange #ffa54d glowing trim, no gun barrel.
- **Turret barrel:** a short, thick alien gun barrel pointing straight up, dark metal, orange #ffa54d glowing tip.
- **Station core:** a glowing green #b6ff6b hexagonal reactor crystal in a dark metal housing.
- **Station body:** a round alien mining station, dark machinery, drills and pipes in a ring, with an empty round hole in the middle for a reactor.
- **Station shield ring:** a thin, heavy violet #b9a3ff energy shield ring with one clean gap of 70 degrees at the top, empty in the middle.
- **Background:** upright deep space background, nearly black navy #060914, faint violet and blue nebula clouds, tiny stars, very dark and low contrast, calm at the top, no planets, no ships, no large bright areas, tiles seamlessly from top to bottom.
- **Cover:** a blue rocket ship firing a bright bolt up at a huge round violet alien mining station with a gap in its glowing shield ring, green reactor light spilling out of the gap, asteroids tumbling past, dramatic, landscape.

Image generators are poor at exact angles, so expect to cut the 70 degree gap yourself, or ask for a whole ring and I'll cut it in code. Very few of them can make a true see-through background either, and a plain magenta one is easy to remove.
