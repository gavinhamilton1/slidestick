# Puck Duel: a brief for making its graphics

This is everything an artist or an image generator needs to draw Puck Duel without having played it. The game works today with simple neon outlines, and what I want now is proper artwork that fits the same shapes.

![Puck Duel as it looks today](images/puck-duel.png)

## The game

Puck Duel is a bit like air hockey for two players, who sit at opposite ends of a tablet lying flat between them. One player can also take on the computer. Each player holds a **Slidestick**, which is a 3D printed controller that sits on the glass: slide it to move, twist it to turn and press the button to fire.

What makes it different is that your Slidestick is both the goal and the shooter. A glowing ring surrounds it, and the opening at the front of the ring is your goal. Shots come out of the same opening, so you have to open yourself up to score. The rest of the ring is a wall that bounces pucks away. The first to three goals wins, or whoever is ahead after two minutes, and if it is level, the player who spent longer with their goal open to the other side takes it.

Lift off or let go and you are **frozen** for three seconds with your goal open.

**How it should feel:** a glowing sports arena at night, quick, cheeky and competitive. It has no story and no characters, and it is suitable for children.

## How the screen is laid out

- **Always upright**, with **Blue at the bottom and Orange at the top**. Design for 158 x 227 mm, which is an 11 inch tablet. An unfolded phone is nearly square (about 129 x 143 mm), so the table has to stretch or crop without looking wrong.
- **The two players face each other**, so nothing on the table can have a right way up. Turn the table half way round and swap the two colours, and it should look the same.
- **The strip across the middle**, 36 mm deep, is where the pieces can't go. It holds a score for each player, turned to face them, and one clock and the pause button at the left hand end. The clock is sideways, facing into the table with the bottom of the numbers towards the middle, which works for both players. Because of all that, keep the artwork quiet there. There is a line across the very middle.
- **The right hand edge** has a narrow bar, 4 x 82 mm, that shows who would win a tie, with "tie breaker" in small letters along it, facing in the same way.
- **Pucks bounce off all four sides**, so the edge of the screen is a wall and should look like one, no more than 2 mm thick.
- **Hands cover both ends** of the table, behind each piece. Put nothing important there.

## The real piece covers the middle of the ring

The Slidestick is a teardrop about 36 mm wide and 41.5 mm long, with its narrow end pointing at the opening. It hides whatever is under it, so **the ring around it is the main thing the players see**. The picture of the piece itself only shows for people using a mouse or their fingers.

## What to draw

The sizes are how big each thing is on the glass.

| Thing | Size | Today's colour | What it is and does |
|---|---|---|---|
| Table | The whole screen | `#081019` nearly black | The arena floor, tinted faintly blue at the bottom and orange at the top. No goals or half circles on it, because the only goals are the openings in the rings |
| Blue ring | 54 mm across, about 3 mm thick | `#5fd4ff` | The wall around Blue's piece, with an **opening of 80 degrees**. Draw the opening at the top |
| Orange ring | The same | `#ffa64d` | Exactly the same shape in orange, also with the opening at the top |
| Frozen ring | The same | `#dcecff` ice white | Covered in frost. Either player can have it |
| Goal posts | 3 mm | White | One at each end of the ring, on the opening |
| Open goal glow | A wedge of 80 degrees, reaching 41 mm from the centre | `#b6ff6b` green | Fills the opening. Bright when the goal faces the other player, and dim when it is turned away |
| Blue puck | 8 mm | `#5fd4ff` | A small, bright disc. It needs to look good spinning and leaves a trail |
| Orange puck | 8 mm | `#ffa64d` | The same in orange |
| Piece | 36 x 41.5 mm | Dark `#101d2e` with a coloured edge | A teardrop with a rounded point, pointing up. One in each colour |
| Turn arrow | 8 mm | `#b6ff6b` | Two chevrons that tell a player which way to face |
| Goal burst | 80 mm | Both colours | 8 frames, and the biggest moment in the game |
| Hit spark | 15 mm | White | 5 frames, for a puck bouncing off a ring |
| Freeze burst | 70 mm | `#dcecff` | 6 frames of ice crackling outwards |

**The gap is the goal, so its shape has to be exact.** The ring stops cleanly at each post, and nothing should hang into the opening or stick out of the outside of the ring, because players judge their bounces by it.

**Colour carries meaning, so please keep it:** everything blue belongs to Blue and everything orange belongs to Orange, green is an open goal, and ice white is frozen. Don't use green or white for decoration. It also helps anybody who is colour blind if the two sides have a different pattern as well, such as smooth panels for Blue and ridged ones for Orange.

**Also wanted**
- A **title logo** saying "Puck Duel" in chunky, stylised letters, half blue and half orange.
- A **cover picture**, landscape at 1200 x 834, with the two rings facing each other and a puck flying between them.
- A **victory picture** for each colour, which looks right from either end of the table.

## How to supply it

- PNG with a see-through background, or SVG. The table, cover and victory pictures are full pictures.
- **16 pixels for every mm**, so a ring is 864 px and a puck is 128 px. Leave a margin of about 10% for glows. The table is 2048 x 2944 px.
- **One thing in each picture**, seen from **straight above**, centred, and **pointing up**. The game turns everything.
- The ring has to be **empty in the middle**, and centred on the middle of the circle and not on the middle of the drawing.
- No perspective, no shadows and no lettering, apart from the logo.
- Blue and Orange have to match, so make one and recolour it.

## Prompts to start from

Put this style at the front of every prompt so that everything matches:

> Stylised futuristic air hockey arena game art for children, bold clean shapes, dark navy metal and glass, crisp neon light tubes, soft glow, smooth painted shading, strong silhouette that reads at a small size, top-down view from directly above, no perspective, no text, no people.

Then add one of these. For everything except the full pictures, finish with *"single object, centred, isolated on a transparent background"*.

- **Table:** upright air hockey table surface filling the whole frame, nearly black navy #081019 polished glass with a faint pattern of tiny air holes, thin glowing border on all four sides, one thin line across the exact middle, faint blue light at the bottom edge and faint orange light at the top edge, plain empty band across the middle, very dark and low contrast, the same when turned upside down.
- **Ring:** a circular neon blue #5fd4ff energy barrier ring, thin and even, made of armoured segments with a light tube along the middle, one clean opening of 80 degrees at the top with a small round white light on each end, completely empty in the middle.
- **Frozen ring:** the same ring covered in frost and small ice crystals, pale ice white #dcecff, light tube dimmed.
- **Puck:** a small round air hockey puck, glowing blue #5fd4ff rim, dark centre with a simple three-part swirl so that it can be seen to spin.
- **Piece:** a smooth teardrop-shaped controller, round at the bottom with one rounded point at the top, dark navy with a thin glowing blue #5fd4ff edge.
- **Goal burst:** an explosion of blue and white light, sparks and confetti in a circle, eight frames in a row on a grid.
- **Cover:** two glowing rings, one blue and one orange, facing each other across a dark glass air hockey table, a bright puck streaking between them with a light trail, sparks, dramatic, landscape.

Image generators are poor at exact angles, so expect to cut the 80 degree opening yourself, or ask for a whole ring and I'll cut it in code. Very few of them can make a true see-through background either, and a plain magenta one is easy to remove.
