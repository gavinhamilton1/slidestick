# Showdown: Portal Clash, a brief for other agents

This is everything you need to work on Showdown: Portal Clash without having seen how it was made: the story, the rules, the pieces, the look, the artwork, and where the code is.

> **The whole game in this brief is built, at `/play/clash/`, and the menu has it as Portal Clash, beside the older Showdown.** [What is built today](#what-is-built-today) says how the two differ.

## The short version

Showdown: Portal Clash is a fast 4 v 4 battle for two players sharing one tablet, or for one against the computer. It is made for the 3D printed pieces of the Slidestick project, which a touchscreen can feel without any electronics.

Crystals are scattered across the multiverse, and their energy has torn open portals between eras. Medieval, Robot, Magic and Military champions have been pulled onto the same battlefield, two teams meet at a time, and both want **the Time Crystal**. Every round, both players hold one piece in one of their three boxes to charge its weapon. When both reach 100%, the two champions take turns to fire, and every shot goes through the Time Crystal and out to the other side. A hit wears the other piece down and puts energy in your team's Crystal Vault. The first team to fill its vault with 10 hits takes the Time Crystal and opens its way home.

- **Who it is for:** children of 6 to 12, playing with a friend, a parent or the computer.
- **How it should feel:** quick, tense, friendly and physical. Holding a piece still is something the touchscreen needs, and charging a weapon makes it part of the fun.
- **How long it takes:** about 9 minutes for a best of three battles, or 4 for a single one, which is still to be tried with real children.
- **Where it is:** <https://slidestick.fun/play/clash/>, with its code in `src/clash/`. In the code and the address, `showdown` means the older game.

## What is built today

Portal Clash has its own page at `/play/clash/`, with four sets of four champions, the full rules, the computer player, the cards, the intro and the ending. Each side can have any set in either colour, and you can play one battle or a best of three. It uses [PixiJS](https://pixijs.com) (MIT), and it is a page of its own because the other games have to stay as one file. The older Showdown at `/play/#showdown` stays as it is until Gavin takes it out, and this is how it differs:

| | In the older Showdown | In Portal Clash |
|---|---|---|
| Name and story | Showdown, with a crystal on each side | Showdown: Portal Clash, with one Time Crystal that both sides want |
| Figures on screen | Medieval names for both sides | Any of the four sets against any other, or against itself. Against the computer you choose both |
| Where they stand | In the box, as a symbol | On the box, unless there is a printed piece there, which takes the champion's place |
| After a Scout | The next line is certain to land, even if the Scout was knocked out | One of the other side's boxes is blocked for the next round, but only if the Scout or Rover survived |
| Repeat plays | Only the Scout has to rest | Every piece rests for a round after it plays, and the Dragon, Drone, Phoenix and Jet for two |
| The Guard | Stays home until its team is out | Plays like anybody else |
| Holding a piece | A silent wait of 0.8 seconds | A ring that fills from 0% to 100% in the same 0.8 seconds |
| Progress | Each piece takes its own 5 steps to the crystal | The team's hits fill a vault with 10 parts |
| Lines | All six boxes send one, all at once | Only the two champions fire, one after the other, through the Time Crystal |
| Winning | A piece that reaches the crystal has to beat the Guard | The first full vault takes the crystal |
| Length | One game | A best of three battles, or just one |
| Stats | On the cards along the bottom | At the box as well, with a small card for the whole team |
| Artwork | Flat symbols | The pictures from [assets/showdown/](../assets/showdown/), brought to life |

## Words to use

| Word | Meaning |
|---|---|
| Teal, Orange | The two sides. Either can have any set of figures. With two people Teal is always on the left or at the bottom, and against the computer you choose which you are. The game starts with Teal as Medieval and Orange as Robots, and this brief uses those |
| Set | Medieval, Robots, Magic or Military, each with a champion for all four jobs |
| Champion, piece | One of the sixteen, listed below |
| Box | One of the three places on each side where a piece is held |
| Charge ring | The ring that fills over 0.8 seconds while a piece is held still |
| Shot, attack | The fire, laser, arrows or whatever else is fired from the champion's box, through the Time Crystal |
| Battle, match | A battle ends when somebody wins the crystal or a team is out. A match is one battle or the best of three |
| Hit | An attack that lands on the box holding the other side's piece |
| Attack, defence | The damage a piece does, and the life it has left |
| Crystal Vault | The 10 part energy container that each team fills with hits |
| Time Crystal | The one prize that both sides are after |
| Resting, recharging | Sitting out after playing. Robots recharge and everybody else rests |
| Scouted | The Scout's or Rover's bonus: if it survives the round, one of the other side's boxes is blocked for the next one |
| Crystal shot | Once each in a battle, a Dragon and a Hero can go on the Time Crystal and fire at all three boxes with half the power |
| Next hit wins | What happens when both vaults fill in the same round |

Say "out" or "knocked out", or "out of power" for robots, and never "killed" or "dead". Don't call defence "health" or "HP".

## The champions

| Job in the code | Medieval | Robots | Magic | Military | Attack | Defence | What it is for |
|---|---|---|---|---|---|
| `dragon` | Dragon | Drone | Phoenix | Jet | 4 | 8 | Hits the hardest, but rests for 2 rounds |
| `hero` | Hero | Runner | Sorcerer | Ranger | 3 | 9 | Good at both |
| `scout` | Scout | Rover | Witch | Soldier | 2 | 5 | If it survives, it blocks one of the other side's boxes for the next round |
| `guard` | Guard | Blocker | Dwarf | Tank | 1 | 10 | The hardest to knock out |

Hits needed to knock out a piece with full defence:

| Attacker | Dragon | Hero | Scout | Guard |
|---|---|---|---|---|
| **Dragon** | 2 | 3 | 2 | 3 |
| **Hero** | 3 | 3 | 2 | 4 |
| **Scout** | 4 | 5 | 3 | 5 |
| **Guard** | 8 | 9 | 5 | 10 |

The table uses the medieval names, and so do the rules below. The other sets have the same numbers and follow the same rules, job for job, so the choice of set never makes a side stronger.

## The rules

### A round

1. **Pick and charge.** Each player holds one piece they are allowed to play in one of their three boxes, unless it is blocked. The charge ring fills over 0.8 seconds while it stays there.
2. **Fire.** Once both rings are at 100%, each champion fires at one of the other side's three boxes, picked at random, leaving out any box that is blocked. The screen shows one shot and then the other, and the sides take it in turns to go first. Every shot goes through the Time Crystal, and a thinner version of the same fire, laser, arrows or bolts runs ahead of it to the box it is aimed at. An empty box never fires.
3. **Hit.** If the attack lands on the box their piece is in, your attack comes off its defence. Both sides always get their shot, whoever went first, so both can hit, both can miss, and a piece that is knocked out still does its damage.
4. **Fill the vault.** Every hit adds 1 energy to that team's vault, whatever the attack was, and 10 fills it. It belongs to the team, so it is kept when a piece is knocked out.
5. **Rest.** The piece that just played sits out the next round. The Dragon sits out the next two, and so does the Drone, which has to recharge.

### The crystal shot

Once each in a battle, a side's Dragon and its Hero (or the Drone, Phoenix, Jet, Runner, Sorcerer and Ranger) can be held on the Time Crystal instead of in a box.

- The crystal splits the attack three ways, so it hits all three of the other side's boxes, blocked or not. It always finds their piece and always earns 1 energy.
- It does half the damage, rounded up, so it takes 2 off for either of them.
- The piece on the crystal can still be hit, and the odds are the same as in a box. A shot that misses goes through to an empty box.
- There is only room for one piece, so whoever starts holding there first has it for that round. The computer makes its mind up before you do, so if it is there first you have to use a box. Two people sharing a mouse choose in turn, so Teal gets the first chance.
- It rests afterwards like any other turn, and a piece that is knocked out loses its go.
- A small crystal on a piece's card shows that it still has its go. When a card like that is chosen, a ring turns round the Time Crystal.

A printed piece on the crystal isn't in anybody's box, so the game goes by its base: 1 to 4 are Teal's and 5 to 8 are Orange's, until one turns up in the other side's box and then they swap. A finger there belongs to whoever has chosen a card that can use it.

**Room on a small screen:** on an 11 inch tablet a piece on the crystal clears the ones in the boxes. On a folding phone with the players facing each other, it would touch a piece in the other side's box 2, so whoever is second has to use box 1 or 3. That comes from the sizes on the screen and hasn't been tried with real pieces.

### Who can play

- Any piece that is still in and isn't resting. The Guard and Blocker can play from the first round, like anybody else.
- If everyone a side has left is resting, whichever has the fewest rounds to go can play, so nobody is ever stuck.
- The card of a resting piece shows how many more rounds it has to sit out.

### Scouted

When a side's Scout or Rover gets back, one of the other side's three boxes is blocked for the next round. That side can't play there and nothing is fired at it, so the shot has a 1 in 2 chance of hitting instead of 1 in 3. It doesn't matter whether the Scout hit anything.

**The Scout has to survive the round.** If it is knocked out it never gets back to its team, so nothing is blocked. Its own shot in that round still counts, like anybody else's. A Scout that is hit but still in does get back.

The box is picked at random as soon as the round is over, before anybody chooses, and a cross in the Scout's colour goes over it. The cross stays until the shot lands. Holding a piece there doesn't charge it, and the screen says "That box is blocked!". The team's card says "Scouted!" for that round. If both sides played their Scouts, each has a box blocked. With both sides picking at random, about one Scout in eight is knocked out in the round it plays.

### Winning

- **The first side to fill its vault with 10 hits takes the Time Crystal and wins the battle.** There is no fight with the Guard first.
- If both vaults fill in the same round, the battle carries on and the next side to hit without being hit wins. This happens in about 5% of battles.
- A side also wins by knocking out all four of the other side's pieces, and if both sides lose their last piece together it is a draw. Ten hits nearly always come first: in 20,000 simulated battles with both sides picking at random, fewer than 1 in 1,000 ended with a team wiped out.

### Who is still in at the end

With both sides picking at random, the winners finish with about 3 of their 4 pieces and the losers with between 2 and 3. These figures are with both sides using their crystal shots now and then. The first piece usually goes out around round 12, about halfway through.

| Still in at the end | Winners | Losers |
|---|---|---|
| Dragon | 91% | 80% |
| Guard | 92% | 80% |
| Hero | 88% | 71% |
| Scout | 57% | 29% |

The Scout has the least defence, so it is the one that goes. With a vault of 6 the winners kept nearly everybody, and with 12 the losers were down to one or two.

### Is there a way to always win?

Not one we have found. Every order of preferring the four pieces was played against a side picking at random, 4,000 battles each:

- With both sides using the crystal now and then, the best orders win about 54%. Leaving the Hero and the Dragon until last wins about 43%, and everything else is in between.
- **Using both crystal shots matters, and when you use them hardly does.** Against somebody who also uses both, rushing to the crystal wins about 51%. Against somebody who forgets one now and then it wins about 56%, and against somebody who never goes there about 64%. That is why the cards and the crystal remind you.
- Four goes each, one for every piece, was tried in an earlier simulation. Rushing the crystal then won about 68% against somebody who used it now and then.
- The hard computer beats the easy one about 59% of the time, mostly because it never forgets its crystal shots. Luck still matters more than choices, which suits younger players.
- **The Scout used to make the next shot certain to hit, and that was the winning path.** Playing it whenever it was rested won about 69%, whatever was played in between and however long the Dragon rested.

There is a test for this in `clash.test.ts`, so run the simulations again if you change the rests, the vault, the Scout or the crystal shot. Giving the Dragon 2 energy for a hit was tried, and made one order win about 80%.

### How long a game lasts

A **battle** ends when somebody takes the Time Crystal or a whole team is out, and everyone is back for the next one. A **match** is the best of 3 battles, or a single battle for a quick game. A drawn battle counts for nobody.

With both sides picking at random, a typical battle is about **21 rounds** and a typical best of 3 is about **53**. A round takes about 6 seconds to charge and watch, plus however long the players take to choose. At 17 seconds a round that is about 6 minutes for a battle and 15 for a match, which is close to the 15 minutes Gavin had in mind, but the 17 seconds was a guess. **In real play Gavin finds it takes around 3 to 4 minutes**, so go by that and not the estimate. Most matches are between 38 and 71 rounds. To change it, alter `battles` or `vault` in `src/config.ts`. A different vault needs its pictures drawn again, with `node scripts/vault-gauges.mjs` and then `node scripts/clash-art.mjs energy`.

Which box you choose still makes no difference to the odds, except for the crystal.

## The world

**One battlefield, split down the middle by a crackling rift.**

| | Castle side | Factory side |
|---|---|---|
| Who comes from there | Medieval and Magic | Robots and Military |
| The place | A castle courtyard with battlements and torches | A workshop floor with metal panels, pipes and warning lights |
| The boxes | Glowing stone | Metal docking bays |
| The vault | A stone tower | A metal safe |
| Sounds | Soft and magical | Hard and mechanical |

- Attacks always come from the champion, or from the printed piece that is standing in for it.
- The Dragon breathes fire, and the Hero, Scout and Guard fire spirit arrows. The Drone and Blocker fire lasers, and the Runner and Rover fire pulse bolts.
- The Phoenix breathes fire, the Sorcerer sends one big spell, the Witch flicks three stars and the Dwarf throws a spinning hammer. The Jet fires two missiles, the Ranger four tracers, the Soldier two flares and the Tank one big shell.
- A robot that is knocked out loses power and goes dark, and the screen says "Out of power!". Anybody else turns into light, with "Out of the battle!".
- Everything a side owns is in its colour, so an orange Dragon breathes orange fire and a teal Drone has a teal laser. The battlefield turns round when that puts both sides on their own ground, and if they come from the same place it stays as it is drawn.
- Winning opens the portal home, so the portal is the picture to finish on.

## The artwork

![The concept sheet the artwork comes from](images/showdown-concept.webp)

Everything on the sheet, which is Medieval and Robots, is now its own SVG in [assets/showdown/](../assets/showdown/), and [overview.png](../assets/showdown/overview.png) shows them all.

| Folder | What is in it |
|---|---|
| `logo/` | The title with the portal behind it |
| `champions/` | All eight, each on its base |
| `portraits/` | Head and shoulders of all eight |
| `prize/` | The Time Crystal and both vaults |
| `effects/` | Dragon fire, spirit arrow, laser beam, pulse bolt, HIT! and the portal. The attacks point right, so turn them to face the target |
| `board/` | `board.svg` with the boxes on it, and `board-empty.svg` for when the game places its own |
| `boxes/` | `box-` is round and seen at an angle, `slab-` is square and seen from above to match the board. Numbers 1 to 3 in both colours |
| `gauges/` | Charge rings, resting, target locks (no longer used), and vault energy from 0 to 10. The vault gauges are drawn by `scripts/vault-gauges.mjs` |
| `cards/` | A stat card for each champion, a blank one for each side, and a card for each whole team |

**Magic and Military** aren't on the sheet and have no SVGs. They are 3D models made in code, in [scripts/champions/](../scripts/champions/), posed like the printed figures and painted with outlines and brush strokes to match the rest. The script draws each champion, portrait and shot in both colours, straight into `src/clash/art/`. It needs three.js, which the project itself doesn't use, so run `npm install --no-save three` and then `node scripts/champions/render.mjs`. It also prints where the hands, mouth and feet are in each picture, for `puppet.ts`.

**Using them**

- The backgrounds are see-through, and so are the glows. The glows are made for dark backgrounds.
- **Charge ring:** put the SVG in the page and set `stroke-dasharray` on the `.charge` circles to `65 100` for 65%. Swap to `charge-ring-ready.svg` at 100%.
- **Stat cards:** the bars are `attack-1` to `attack-4`, `defence-1` to `defence-10` and `energy-1` to `energy-5`. These cards were drawn for a vault of 5, and the game doesn't use them, so redraw that bar with 10 parts before you do. Those ids repeat from card to card, so only put one card straight into a page, or rename them.
- The numbers on the cards are drawn in, and match `src/config.ts` today. Change both together, or use the blank cards.
- **Load only what you need.** Together they are about 12 MB before compression, and the board alone is nearly 1 MB. Turn the big ones into bitmaps once at the size you need, and don't redraw the SVG every frame.

**What was put right from the sheet:** four of the six box numbers were wrong, the card marked Dragon had a picture of the Hero, and the small lettering was garbled.

**Where the art and the printed figures differ.** The figure in your hand should match the one on the screen, so these are worth another look before anyone prints a set for this game. The game uses the artwork:

| Piece | In the artwork | In the print |
|---|---|---|
| Dragon | Wings spread, breathing fire | Wings folded |
| Guard | A five-sided shield and a torch | An eight-sided shield and no torch |
| Drone | On a metal pole | On a column of air |
| Runner | Carrying two guns | Empty hands |

The Runner's guns also deserve a thought with 6 year olds playing. Glowing hands or a wrist blaster would do the same job.

**Shape of the board.** The artwork is 1200 x 626, as on the sheet, and the plan was 1200 x 720. It is also only for players on the left and right. The game turns the board on tall screens so that the boxes stay big enough, and mirrors it when the side on the left comes from the factory and the other from the castle. A version drawn for tall screens would look better.

**Both colours.** Magic and Military are drawn in teal and in orange, as `-teal` and `-orange`. There is only one drawing of each Medieval and Robot champion, attack and vault, so for the other colour the game dyes it, by turning teal into orange or orange into teal. New artwork should come in both, which looks better. The game only fetches the champions that have been chosen.

### Colours

| Colour | Hex | Used for |
|---|---|---|
| Teal | `#35b6c9` | The Teal side |
| Orange | `#f08a24` | The Orange side |
| Lime | `#d2f632` | Titles and buttons |
| Pink | `#f5306f` | Hits and speed streaks |
| Gold | `#ffd166` | Numbers, the crystal and the ready glow |
| Navy | `#10123e` | Outlines |
| Near black | `#0b0f1b` | Behind the board |

## The printed pieces

![The sixteen figures, rendered from the print files](images/all-figures.png)

Each piece is a **figure** twisted onto a **base**, with a coloured **ring** between them and a loose **pillar** inside. The figure is only for show. The base is what the screen recognises.

| Part | Printed in | Notes |
|---|---|---|
| Figure | Conductive PLA, which is black or dark grey | Any figure fits any base |
| Base | Conductive PLA, solid | Up to 37 mm across. Has its number and the name of its figure underneath |
| Pillar | Conductive PLA, solid | Slides up and down, and is the pad in the middle |
| Ring | Ordinary PLA, teal or orange | 33 mm across, and the only part that shows whose piece it is |

| Piece | What the figure looks like | Height on its base |
|---|---|---|
| Dragon | Sitting up, long neck, two tall horns, folded wings with three points | 70 mm |
| Hero | Crested helmet, cape, both hands on a sword pointing down | 60 mm |
| Scout | Pointed hood with the face in shadow, holding a staff with a crystal on top | 50 mm |
| Guard | Short and round, brimmed helmet, eight-sided shield | 44 mm |
| Drone | Four round rotors and a camera in its nose, held up on a column of air | 61 mm |
| Runner | In mid stride over a rock, two aerials, a pack with a core showing at the back | 63 mm |
| Rover | Six wheels, a wide head with two lenses, a dish at the back | 55 mm |
| Blocker | Squat, on tracks, behind a ram plate, with one eye and one aerial | 46 mm |
| Phoenix | Rising out of flames, wings held up in long feathers, a crest and three tail plumes | 72 mm |
| Sorcerer | A big figure with a pointed hat, long beard and cloak, a staff in one hand and a flame in the other | 72 mm |
| Witch | A crooked hat and long hair, holding up a wand with a star on it over a bubbling cauldron | 61 mm |
| Dwarf | As wide as he is tall, with a horned helmet and a big beard, leaning on a hammer | 50 mm |
| Jet | A fighter jet climbing straight up on a column of smoke, with its cockpit facing forward | 71 mm |
| Ranger | A special forces soldier with one boot up on a rock, goggles pushed up on the helmet, and a rifle held across the chest | 64 mm |
| Soldier | A lookout behind sandbags with binoculars and a radio on the back | 61 mm |
| Tank | Low and heavy, with its gun raised | 48 mm |

The model is [Slidestick-figures.scad](../Slidestick-figures.scad). The files to print are in [figures/medieval/](../figures/medieval/), [figures/robots/](../figures/robots/), [figures/magic/](../figures/magic/) and [figures/military/](../figures/military/), and the pillar and ring in [figures/](../figures/) are the same for every set.

**All four sets are in the game, and the pads are the same in each.** The screen can't tell a Phoenix base from a Dragon base, so players choose their set in the menu. After that a piece is known by its job, and it belongs to whoever's box it is in, so a base from either colour works.

**Print bases 1 to 4 with teal rings for one side and bases 5 to 8 with orange rings for the other, from any set.** Two people can't both use the same base number, because the screen can't tell two of the same base apart when both are down.

### Which base is which

| Base | Piece id in code | Side | Medieval name underneath | Robot name underneath | Magic name underneath | Military name underneath |
|---|---|---|---|---|---|---|
| 1 | 0 | Teal | Dragon | Drone | Phoenix | Jet |
| 2 | 1 | Teal | Guard | Blocker | Dwarf | Tank |
| 3 | 2 | Teal | Hero | Runner | Sorcerer | Ranger |
| 4 | 3 | Teal | Scout | Rover | Witch | Soldier |
| 5 | 4 | Orange | Scout | Rover | Witch | Soldier |
| 6 | 5 | Orange | Guard | Blocker | Dwarf | Tank |
| 7 | 6 | Orange | Dragon | Drone | Phoenix | Jet |
| 8 | 7 | Orange | Hero | Runner | Sorcerer | Ranger |

The two sides are in a different order, so look pieces up in `ROSTER` and don't work it out from the number. These pictures show each figure above its bases: [medieval](images/bases-medieval.png), [robots](images/bases-robots.png), [magic](images/bases-magic.png) and [military](images/bases-military.png).

### How the screen sees them

- Each base has four pads, 8 mm across: three round the outside in a different triangle for each base, and the pillar in the middle. The screen sees four fingertips and the triangle says which piece it is.
- **A piece only shows up while a hand is on it.** Let go and it disappears, even if it is still standing there. This is why the game is built around holding.
- **Never need more than two pieces on the screen.** Two use eight touches, a standard iPad is reported to see about 11 and most tablets about 10.
- **Boxes should be 38 mm**, so that a base fits with a little to spare.
- Sizes in mm are a guess until the screen has been calibrated in the Touch Lab.

**Nobody has tried these figures and bases with Showdown on a real screen yet.** The tests imitate their touches.

## The screen

- **Two layouts.** The boxes go down the left and right, or along the bottom and top with the players facing each other. Against the computer you always sit on the left or at the bottom, and with two people that is Teal. The game uses whichever makes the boxes bigger, except that two people on a touchscreen always sit at the bottom and the top.
- **On the box:** the champion stands on its box. If there is a printed piece in the box instead, no champion is drawn for that side, and the shots leave from and land on the piece itself.
- **At the box:** the charge ring goes round the piece. Its attack and defence are under the champion, or beside a printed piece, and so is the hit sign. A hand and a figure cover most of the box, so keep both outside the 38 mm.
- **When a side fires:** a thinner version of its attack runs through the crystal to the box it is aimed at, which gets a border in the attacker's colour. The real attack follows it, and the crystal flares as it goes through.
- **Instructions:** large gold lettering with a navy outline, like the HIT! sign, as big as fits between the boxes. Keep them short, such as "Choose a card!". Once a round is over they say "Remove your pieces!", or "Lift your finger!" to somebody playing with fingers, until everything is off the glass.
- **Readable from both ends:** two people have the tablet between them, so each has their own cards, box numbers and instructions facing them. Anything both of them need, such as the attack and defence numbers, "Miss", the damage, "Next hit wins!" and the result, is shown twice with one copy turned round. Against the computer, or with a mouse, everything faces the same way.
- **The celebration:** the board goes dark and the Time Crystal comes forward with beams of light behind it, then it floats over to the winners. All four of their figures gather round it and jump about with fireworks going off, including any that were knocked out, and "Teal wins!" goes across the other half. It takes about 7 seconds, faces the winner, and then the result comes up. With reduced motion turned on nobody jumps and there are no fireworks.
- **For each team:** the vault with its 10 parts, which glows when it is one hit from full, and a small card with all four pieces. In a best of three, the crystals beside its name show the battles it has won.
- **On pieces that can't play:** the resting badge.

**The menu** has the opponent, how good the computer is, a set of figures for each side, whether each player has printed figures or uses fingers, your colour against the computer, the length, sound and reduced motion. It remembers what you chose.

| Playing with | How you pick |
|---|---|
| Printed pieces | Hold the piece in a box. The game knows which one it is |
| Fingers | Tap a card, then hold a finger in a box. The cards you can play glow until you tap one, and any touch in your boxes counts as a finger |
| Mouse | Click a card, then a box. Against another person the first choice stays hidden until both have picked |

The computer has already chosen when the round starts, and shows a question mark until both are charged.

## The code

**Portal Clash** is TypeScript with PixiJS for the drawing, and everything is in [src/clash](../src/clash). It borrows the list of pieces, the layout of the boxes and the touch input from the older game, so those have to stay when it goes. Its numbers are under `clash` in [src/config.ts](../src/config.ts), apart from the attack, defence and number of boxes, which it shares with `showdown`.

| File | What it does |
|---|---|
| [world.ts](../src/clash/world.ts) | The rules. Knows nothing about the screen |
| [charge.ts](../src/clash/charge.ts) | The two charge rings |
| [bot.ts](../src/clash/bot.ts) | The computer player |
| [look.ts](../src/clash/look.ts) | Which set each side has, and which colour it wears |
| [pictures.ts](../src/clash/pictures.ts) | Loads the pictures, and dyes the ones that only come in one colour |
| [cast.ts](../src/clash/cast.ts) | The four sets, with the name, picture, size and weapon of each champion |
| [puppet.ts](../src/clash/puppet.ts) | How each champion moves, by bending its picture |
| [scene.ts](../src/clash/scene.ts) | The battlefield, the attacks and the order things happen in |
| [lens.ts](../src/clash/lens.ts), [particles.ts](../src/clash/particles.ts) | Shockwaves and ripples, and sparks and smoke |
| [cards.ts](../src/clash/cards.ts), [intro.ts](../src/clash/intro.ts), [main.ts](../src/clash/main.ts) | The cards, the menu, and the page that runs it all |

After you change any of the artwork, run `node scripts/clash-art.mjs` to make the game's pictures again, or `node scripts/champions/render.mjs` for Magic and Military. The tests are [clash.test.ts](../tests/unit/clash.test.ts) and [clash.spec.ts](../tests/smoke/clash.spec.ts).

You can play a whole battle without a screen:

```ts
import { choose } from './src/clash/bot';
import { ClashWorld } from './src/clash/world';

const world = ClashWorld.seeded(1); // the same seed gives the same shots
while (!world.state.over) {
  world.play([choose(world, 0, 'hard'), choose(world, 1, 'easy')]); // [Teal, Orange]
}
console.log(world.state.over); // { winner: 0, 1 or null, why: 'crystal' or 'out' }
```

`play` also takes the two boxes being fired at as a second argument, so a test can decide who hits. `world.choices(side)` gives the pieces a side can play, and `world.whyNot(id)` says why one can't. The rules only know side 0, on the left or at the bottom, and side 1. Which figures they have and what colour they are is up to `look.ts`.

To run it, use `npm run dev` and open `/play/clash/`. You can add `?sim=1` for a mouse, `?sim=0` for touch, `?seed=7` for the same shots each time, `?fast` to skip most of the waiting, and `?debug` for the frame rate and a `clash` object in the console. Check your work with `npx tsc --noEmit -p .`, `npm test` and `npm run test:smoke`.

**The older Showdown** is TypeScript and Canvas 2D, with no game engine, no UI framework and nothing to install at run time.

| File | What it does |
|---|---|
| [src/config.ts](../src/config.ts) | Every number, under `showdown` |
| [src/showdown/world.ts](../src/showdown/world.ts) | The rules. Knows nothing about the screen |
| [src/showdown/bot.ts](../src/showdown/bot.ts) | The computer player, which only chooses a piece |
| [src/showdown/render.ts](../src/showdown/render.ts) | The layout and the board |
| [src/ui/showdown.ts](../src/ui/showdown.ts) | The phases, menus, cards and messages |
| [src/ui/showdownInput.ts](../src/ui/showdownInput.ts) | What is being held on a touchscreen |
| [src/ui/showdownIntro.ts](../src/ui/showdownIntro.ts) | The intro card and its pictures |
| [src/piece/profiles.ts](../src/piece/profiles.ts) | Where the pads are on each base (`boardSet`) |
| [tests/unit/showdown.test.ts](../tests/unit/showdown.test.ts), [tests/smoke/showdown.spec.ts](../tests/smoke/showdown.spec.ts) | Tests for the rules, and in a browser |

It is at `/play/#showdown`, and takes the same options before the `#`.

## Rules for working on it

- Put every number you might want to tune in `src/config.ts`, and have text and pictures read from there.
- Keep the rules out of the drawing code, and the screen out of the rules.
- Don't add libraries, engines or files from elsewhere without asking Gavin. PixiJS is agreed for Portal Clash only.
- Write in British English for an 8 year old and the adult with them. Use plain, connected sentences with no em-dashes and no emojis.
- There is only one Slidestick, so never mention versions of it.
- If real touches don't match what is written here, say so and suggest a change. Don't work round it quietly.
- Ask Gavin before you commit, push or publish. A push to `main` goes live on slidestick.fun by itself.
- The code is MIT and the models are CC BY 4.0, so only add things that can be shared that way.
- Keep `dragon`, `hero`, `scout` and `guard` as the names in the code for every set. The names, pictures and sounds of each set belong with the screen.
- Try two real pieces, which is eight touches, on a real tablet in the Touch Lab before settling how much a piece can move or drop out while it charges.

## What is settled and what isn't

**Gavin decided:** the name and the story, one Time Crystal, four sets of figures with Magic and Military added after the first two, every piece resting after it plays, the charge ring, a team vault with 10 parts, winning as soon as it is full with no Guard fight, a longer rest for the Dragon and Drone, stats at the box, attacks only from the champions, the numbers for each piece, the Scout blocking one box before the next round and having to survive to do it, a crystal shot each for the Dragon and the Hero, large lettering for instructions, the ages, the look of the concept sheet, a best of three, shots that go in turn and through the crystal, printed pieces taking the champion's place on the screen, using PixiJS, the concept art on the screen where it differs from the prints, and how the effects feel.

**Still open:**

- Whether a best of 3 is the right length. Real play takes around 3 to 4 minutes, and the first aim was about 15.
- Whether attack and defence matter enough. With a vault of 10 most battles lose a piece or two on the losing side, but hardly any are decided by a knockout.
- When the older Showdown comes out of the menu.
- Whether two printed pieces read reliably when both are held for the whole charge.
