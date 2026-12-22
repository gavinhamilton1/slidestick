// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// A board game set: a dragon, a hero and two pawns for each player. They have no trigger, but
// each has the loose pillar that tells a lift from letting go.
// There are also four robots to use in their place: a drone, a runner, a blocker and a rover.
// Any figure fits any base. The base has the pads, so it is what the game recognises, and each
// base has the name of its figure underneath. Set theme to robots for the robot names. The pads
// are the same in both sets, so a Drone base is still a Dragon base to the screen.
//
// Print without supports, as laid out by each part:
//   figure : standing up, conductive PLA, light infill so it isn't top heavy
//   base   : pads UP, conductive PLA, 100% infill
//   pillar : flat end DOWN, conductive PLA, 100% infill
//   ring   : ordinary PLA in the player's colour
// Assembly: drop the pillar into the base, narrow end first, and put the ring over the base's
// cone. Push the figure on, then turn it about an eighth of a turn until it is tight.

/* [View] */
part   = "set";    // [set, pieces, figure, base, pillar, ring, section]
theme  = "medieval"; // [medieval, robots]
who    = "dragon"; // [dragon, hero, guard, scout, drone, runner, blocker, rover]
layout = 0;        // [0:7]

/* [Twist lock] */
// Three lugs on the base slide up slots in the figure, then wedge along sloping shelves. The
// slope takes up any difference in fit, so it just gets tight a little sooner or later.
lug_r      = 10.1;  // how far out the lugs reach
lug_arc    = 30;    // degrees
lug_h      = 2.2;
lock_turn  = 50;    // degrees to turn before it should be tight
lock_slope = 0.012; // mm of pull per degree, shallow enough that it can't work loose
fit        = 0.15;  // clearance round the plug; raise if the figure won't go on
slot_play  = 3;     // degrees of clearance each side of a lug

/* [Base] */
standoff = 4;
block_h  = 17;     // the same chamber and pillar as Slidestick.scad
pad_d    = 8;
plug_r   = 9;      // the part that goes up inside the figure
seam_r   = 12.5;   // where the figure meets the base
bore_d   = 12.6;
mouth_d  = 9.6;
stroke   = 3;
head_room = 0.5;
// Outer pads for each base. The pillar is in the middle. The first four are for one player.
layouts = [[[-0.68, 14.98], [-13.43, -6.67], [13.91, -5.62]],
    [[-1.20, 11.94], [-8.29, -8.68], [10.97, -4.87]],
    [[12.00, 9.00], [-14.98, 0.79], [-1.13, -11.95]],
    [[5.03, 14.13], [-12.81, -7.81], [11.60, -3.06]],
    [[11.99, 0.41], [-1.16, 11.94], [-9.22, -10.58]],
    [[11.78, 2.30], [-7.13, 13.20], [-3.14, -14.67]],
    [[7.56, 12.96], [-14.72, -2.88], [12.21, -8.71]],
    [[11.20, 9.98], [-12.20, 5.66], [2.19, -11.80]]];
// The figure that goes on each base in each set, which is also the name underneath it.
owners = ["dragon", "guard", "hero", "scout", "scout", "guard", "dragon", "hero"];
robots = ["drone", "blocker", "runner", "rover", "rover", "blocker", "drone", "runner"];
cast = theme == "robots" ? robots : owners;
// Where the name and number fit between the pads: turn, then [size, x, y] for each.
labels = [[334, [3.1, -1.0, 5.4], [4.5, 0.0, -9.9]],
    [ 82, [2.6,  1.5, 5.6], [4.5, 3.0, -9.9]],
    [322, [3.4,  0.0, 5.4], [4.5, 0.0, -9.9]],
    [338, [3.4,  0.0, 5.4], [4.5, 0.0, -9.9]],
    [124, [3.3, -1.0, 5.4], [4.5, 0.0, -9.9]],
    [196, [3.4,  1.5, 5.4], [4.5, 0.0, -9.9]],
    [312, [3.3,  0.5, 5.4], [4.5, 0.0, -9.9]],
    [338, [3.4,  0.0, 5.4], [4.5, 0.0, -9.9]]];
// The same for the robot names. A fourth number narrows the letters, where the name is a tight fit.
robot_labels = [[334, [3.2,  0.0, 5.4], [4.5, 0.0, -9.9]],
    [ 82, [2.6,  1.5, 6.0, 0.74], [4.5, 3.0, -9.9]],
    [322, [2.8,  1.0, 5.7], [4.5, 0.0, -9.9]],
    [338, [3.4,  1.0, 5.5], [4.5, 0.0, -9.9]],
    [124, [3.2, -1.0, 5.5], [4.5, 0.0, -9.9]],
    [196, [2.7,  1.5, 5.7], [4.5, 0.0, -9.9]],
    [312, [3.4,  1.5, 5.7], [4.5, 0.0, -9.9]],
    [338, [3.0,  1.5, 5.4], [4.5, 0.0, -9.9]]];
label_depth = 0.6;

$fn = 64;
eps = 0.01;
pad_h  = block_h + standoff;
seam_z = pad_h - 8.5;     // height of the seam above the glass
cone_h = (bore_d - mouth_d)/2;
seat_z = block_h - 1.5 - cone_h;
head_h = seat_z - stroke - head_room;

// ---------- base, printed pads up ----------
module plinth_2d(n) hull() { for (p = layouts[n]) translate(p) circle(r = pad_d/2 + 0.5); circle(r = seam_r); }
// Lugs as they sit in the figure, with z = 0 at the seam. Their lower face is the sloping one.
plug_top = seam_r - plug_r + 5;
lug_z    = plug_top - lug_h;
module wedge(r, a0, a1) polygon([[0, 0], for (i = [0:2]) r/cos((a1 - a0)/4)*[cos(a0 + i*(a1 - a0)/2), sin(a0 + i*(a1 - a0)/2)]]);
module lugs() for (k = [0:2]) rotate(120*k) intersection() {
    union() for (a = [-lug_arc/2 : 3 : lug_arc/2 - 3]) {
        z = lug_z + lock_slope*(a + 3);
        translate([0, 0, z]) linear_extrude(plug_top - z) wedge(20, a - eps, a + 3 + eps);
    }
    union() {
        cylinder(r = lug_r, h = plug_top - 0.4);
        translate([0, 0, plug_top - 0.4 - eps]) cylinder(r1 = lug_r, r2 = lug_r - 0.4, h = 0.4 + eps);
    }
}
module shelves() intersection() {
    for (k = [0:2]) rotate(120*k) for (a = [lug_arc/2 + slot_play : 3 : 120 - lug_arc/2 - slot_play - 3])
        linear_extrude(lug_z - lock_slope*lock_turn + lock_slope*a) wedge(20, a - eps, a + 3 + eps);
    difference() {
        cylinder(r = 11.5, h = 20);
        translate([0, 0, -1]) cylinder(r = plug_r + fit, h = 30);
    }
}
// The name and number cut into the underside, so you can tell the bases apart.
module label_text(t, at) translate([at[1], at[2]]) scale([len(at) > 3 ? at[3] : 1, 1])
    text(t, size = at[0], font = "Liberation Sans:style=Bold", halign = "center", $fn = 24);
function upper(s) = chr([for (c = s) ord(c) - 32]);
module label_2d(n) {
    at = theme == "robots" ? robot_labels[n] : labels[n];
    rotate(at[0]) {
        label_text(upper(cast[n]), at[1]);
        label_text(str(n + 1), at[2]);
    }
}
module base(n) difference() {
    union() {
        rotate([180, 0, 0]) translate([0, 0, -plug_top]) lugs();
        cylinder(r = plug_r, h = 8);
        translate([0, 0, 5]) cylinder(r1 = plug_r, r2 = seam_r, h = seam_r - plug_r);
        hull() {
            translate([0, 0, 8.5 - eps]) cylinder(r = seam_r, h = eps);
            translate([0, 0, 15]) linear_extrude(1.5) plinth_2d(n);
            translate([0, 0, 15]) linear_extrude(2) offset(delta = -0.5) plinth_2d(n);
        }
        for (p = layouts[n]) translate([p.x, p.y, 15]) {
            cylinder(d = pad_d, h = standoff + 1.6);
            cylinder(d = pad_d - 0.8, h = standoff + 2);
        }
    }
    translate([0, 0, -1]) cylinder(d = bore_d, h = seat_z + 1 + eps);
    translate([0, 0, seat_z]) cylinder(d1 = bore_d, d2 = mouth_d, h = cone_h);
    translate([0, 0, seat_z]) cylinder(d = mouth_d, h = 9);
    translate([0, 0, block_h - label_depth]) linear_extrude(label_depth + 1) label_2d(n);
}
module pillar(gap = 0.3) {
    d = bore_d - 2*gap; t = mouth_d - 2*gap;
    cylinder(d = d, h = head_h);
    translate([0, 0, head_h - eps]) cylinder(d1 = d, d2 = t, h = cone_h);
    cylinder(d = t, h = pad_h - head_room);
}
// ordinary coloured PLA, held between the two parts, to show whose piece it is
module player_ring() difference() {
    cylinder(r1 = seam_r + 4, r2 = seam_r + 2, h = 2.4);
    translate([0, 0, -eps]) cylinder(r1 = seam_r + 2.75, r2 = seam_r + 0.35, h = 2.4 + 2*eps);
}

// ---------- figures, printed standing up ----------
// z = 0 is the seam, +x is the front. Everything is built from flat facets.
module gem(p, r, n = 8) translate(p) rotate([0, 0, 180/n]) sphere(r = r, $fn = n);
module chain(l, n = 8) for (i = [0:len(l)-2]) hull() { gem(l[i][0], l[i][1], n); gem(l[i+1][0], l[i+1][1], n); }
// stack of eight-sided slices: [z, x radius, y radius, x offset]
module stack(l, n = 8) for (i = [0:len(l)-2]) hull() for (s = [l[i], l[i+1]])
    translate([s[3], 0, s[0]]) scale([s[1], s[2], 1]) rotate(180/n) cylinder(r = 1/cos(180/n), h = eps, $fn = n);
module pair() { children(); mirror([0, 1, 0]) children(); }

module socket() {
    groove = lug_r + 0.25;
    translate([0, 0, -eps]) cylinder(r1 = seam_r + 0.1, r2 = plug_r + fit, h = seam_r - plug_r);
    difference() {
        translate([0, 0, -eps]) cylinder(r = groove, h = plug_top + 0.3);
        shelves();
    }
    translate([0, 0, plug_top + 0.3 - 2*eps]) cylinder(r1 = groove, r2 = 1, h = groove - 1);
}
module finish() difference() {
    children();
    socket();
    translate([0, 0, -50]) cube(100, center = true);
}

module dragon() finish() {
    // haunches, chest and neck
    stack([[0, 13.6, 13.6, 0], [5, 13.4, 13.6, 0], [12, 11.6, 11.6, 0], [20, 8.6, 8.2, 0.4], [26, 6.2, 5.8, -0.6]]);
    chain([[[-0.6, 0, 24], 6], [[-1.8, 0, 32], 4.6], [[-0.6, 0, 38], 4.2], [[1.6, 0, 42], 4.8]]);
    // head: brow, snout and jaw, tipped up so it prints without supports
    hull() { gem([1.2, 0, 42.5], 5); gem([4.5, 0, 45.5], 4.2); }
    hull() { gem([4.5, 0, 46], 3.8); gem([11.4, 0, 49.6], 2.3); }
    hull() { gem([3, 0, 42], 3.2); gem([8.8, 0, 46.2], 1.6); }
    pair() {
        chain([[[0.5, 2.9, 46], 2.1], [[-4, 4.6, 51.5], 1.5], [[-6.4, 5.2, 57], 0.7]], 6);      // horns
        hull() { gem([5.2, 2.4, 47.6], 1.3, 6); gem([1.2, 3.4, 49.6], 1, 6); }                    // brows
        // front legs and feet
        hull() { gem([5, 5.4, 17], 3.4); gem([11.2, 6, 2], 3); }
        hull() { gem([11.2, 6, 1], 3); gem([14, 6.4, 0], 2.2); }
        // folded wings, scalloped between three pointed tips
        top = [[-4, 4.5, 29], 1.5]; mid = [[-4.5, 5.5, 18], 1.8]; low = [[-6, 8, 4], 2];
        v1 = [[-10.4, 9.4, 24.5], 0.9]; v2 = [[-10.6, 10.6, 12.5], 0.9];
        for (w = [[top, mid, v1, [[-13.5, 11, 42], 0.7]], [mid, v1, v2, [[-15.2, 13, 30.5], 0.7]],
                  [mid, low, v2, [[-14.4, 13.8, 19], 0.7]]]) hull() for (g = w) gem(g[0], g[1], 6);
    }
    // spines
    for (s = [[-9.2, 19, 3.4], [-7.6, 25.5, 3.1], [-7, 32, 2.8], [-5.6, 38.5, 2.6]]) hull() {
        translate([s.x + 2.8, 0, s.y - 3]) cube([1, 2, 5], center = true);
        gem([s.x - s.z + 1.4, 0, s.y + 2.6], 0.6, 6);
    }
    // tail, curled round to the front
    chain([for (i = [0:9]) let (a = 190 + i*13.5) [[13.3*cos(a), 13.3*sin(a), 2.2 - i*0.08], 3.3 - i*0.2]], 6);
    translate([13.3*cos(318), 13.3*sin(318), 0]) rotate(48) hull() { gem([0, 0, 1], 1.8, 4); gem([4, 0, 4.4], 0.6, 4); gem([0, 0, 5], 0.8, 4); }
}

module hero() finish() {
    stack([[0, 13.4, 13.4, 0], [10, 12.5, 12.5, 0], [19, 7.4, 8, 0], [28, 7.2, 10, 0], [31, 4.4, 5.4, 0], [33, 3.4, 3.4, 0]]);
    // cape, thrown back
    hull() { translate([-12, 0, 0]) cylinder(r = 4, h = eps, $fn = 6); gem([-5, 6.4, 28], 2, 6); gem([-5, -6.4, 28], 2, 6);
             for (y = [-9.5, 9.5]) translate([-10, y, 0]) cylinder(r = 2.5, h = eps, $fn = 6); }
    pair() {
        hull() { gem([0, 8.4, 29], 3.8); gem([0, 5, 24], 3); }                                   // shoulders
        hull() { gem([1, 9.2, 26.5], 2.4, 6); gem([4.6, 6.8, 15], 2.2, 6); gem([10.6, 1.2, 22], 2, 6); } // arms
    }
    // sword, point down
    hull() { translate([12.4, 0, 0]) scale([0.5, 1, 1]) cylinder(r = 2.4, h = eps, $fn = 4); translate([11.4, 0, 20]) scale([0.5, 1, 1]) cylinder(r = 2.8, h = eps, $fn = 4); }
    hull() { translate([9.6, -1, 14]) cube([1, 2, 6]); translate([10.4, -1.2, 18.6]) cube([1.6, 2.4, 1]); }
    hull() { translate([10.2, -1, 16.4]) cube([2.4, 2, eps]); translate([10.2, -5.2, 20.4]) cube([2.4, 10.4, 1.4]); }
    chain([[[11.4, 0, 21], 1.5], [[11.4, 0, 26], 1.4]], 6); gem([11.4, 0, 27.4], 2, 6);
    // helmet with a visor and a swept crest
    stack([[32, 3.8, 3.8, 0], [34.5, 5.6, 5.2, 0.3], [39, 5.6, 5.2, 0.2], [42.5, 3.4, 3.2, -0.2], [43.6, 1, 1, -0.4]]);
    difference() {
        hull() { gem([2.6, 0, 36.6], 4.4); gem([6, 0, 37.4], 1.4, 6); }
        translate([4.4, -6, 37.6]) cube([6, 12, 1.1]);
    }
    hull() { translate([4.6, -0.9, 40]) cube([0.6, 1.8, 1.6]); translate([-5.6, -0.9, 37]) cube([1, 1.8, 3]); translate([-6.6, -0.7, 46.6]) cube([1.4, 1.4, 1]); translate([1, -0.8, 45.4]) cube([1, 1.6, 0.6]); }
}

module guard() finish() {
    stack([[0, 13.4, 13.4, 0], [9, 12.7, 12.7, 0], [15, 8.4, 9.6, 0], [18.5, 5.6, 6.4, 0], [20, 4, 4, 0]]);
    pair() hull() { gem([0, 8, 14.5], 3.6); gem([0, 6, 10], 3); }
    // head and a round helmet with a brim
    stack([[18, 3.8, 3.8, 0], [20.5, 5.2, 5.2, 0.2], [23.2, 5.2, 5.2, 0.2]]);
    stack([[21.8, 4.8, 4.8, 0], [23.8, 6.7, 6.7, 0], [24.8, 6.7, 6.7, 0], [27.4, 5, 5, 0], [29, 2.2, 2.2, 0], [31, 0.8, 0.8, 0]]);
    // eight-sided shield standing on the ground
    translate([11.2, 0, 7.6]) rotate([0, 90, 0]) rotate(22.5) {
        cylinder(r1 = 8.6, r2 = 8.2, h = 1.8, $fn = 8);
        difference() { cylinder(r = 8.2, h = 2.8, $fn = 8); translate([0, 0, 1]) cylinder(r = 6.8, h = 4, $fn = 8); }
        cylinder(r1 = 4, r2 = 1.4, h = 4, $fn = 8);
    }
    translate([7, -4, 0]) cube([4.6, 8, 14]);
}

module scout() finish() {
    stack([[0, 13.4, 13.4, 0], [9, 12.5, 12.5, 0], [18, 6.6, 7.2, 0], [21, 5, 5.6, 0], [23, 5, 5, 0]]);
    // hood, with the face in shadow
    difference() {
        hull() { gem([0.4, 0, 25.4], 6.4); gem([-1.6, 0, 31], 3.6); gem([-4.6, 0, 36.4], 0.7, 6); }
        hull() { gem([7.2, 0, 24.6], 3.4); gem([6.4, 0, 27.6], 2.4); }
    }
    gem([1.6, 0, 25.4], 3.6);
    // staff, held out to one side, with a crystal on top
    translate([4.4, -11.4, 0]) {
        cylinder(r = 1.8, h = 30, $fn = 8);
        translate([0, 0, 28]) cylinder(r1 = 1.2, r2 = 3, h = 2.6, $fn = 6);
        translate([0, 0, 30.6 - eps]) cylinder(r1 = 3, r2 = 0.5, h = 5.4, $fn = 6);
    }
    hull() { gem([1, -6, 16.5], 2.6, 6); gem([4.4, -11, 18.5], 2.3, 6); gem([2, -8, 11], 2, 6); }
}

// ---------- robots, with the same four jobs ----------
// a wheel or roller lying across the robot, between y0 and y1
module roller(x, z, r, y0, y1, n = 8) translate([x, y0, z]) rotate([-90, 0, 0]) rotate(180/n) cylinder(r = r/cos(180/n), h = y1 - y0, $fn = n);

// like stack, but each slice is turned a little further: [z, radius]
module twisted(l, n, turn) for (i = [0:len(l)-2]) hull() for (j = [i, i+1])
    translate([0, 0, l[j][0]]) rotate(j*turn) cylinder(r = l[j][1]/cos(180/n), h = eps, $fn = n);

// the dragon's job: flies, held up by its own downdraught
module drone() finish() {
    twisted([[0, 13.6], [4, 13.2], [9, 12], [14, 8.6], [19, 5.6], [25, 4.2], [31, 4]], 6, 15);
    // body, with a camera in the nose and a raised back
    stack([[30, 3.8, 3.8, 0], [35.5, 9, 7, 0.4], [39, 9.4, 7.2, 0.4], [42, 6, 4.8, -0.6], [43.2, 3.6, 2.8, -1]]);
    hull() { gem([6, 0, 36.6], 3.4); gem([9.6, 0, 38.6], 2.8); }
    hull() { gem([5, 0, 32.8], 2, 6); translate([10.4, 0, 38.8]) rotate([0, 72, 0]) cylinder(r = 2.4, h = 1.4, $fn = 12); }
    translate([10.4, 0, 38.8]) rotate([0, 72, 0]) difference() { cylinder(r = 2.4, h = 2.6, $fn = 12); translate([0, 0, 1.6]) cylinder(r = 1.5, h = 2, $fn = 12); }
    hull() { translate([-8, -0.8, 38]) cube([6, 1.6, 2]); translate([-10.6, -0.7, 47]) cube([2.4, 1.4, 0.6]); }
    // arms and ducted rotors
    for (a = [45, 135, 225, 315]) rotate(a) {
        hull() { gem([4.6, 0, 35.8], 2.6, 6); gem([12.8, 0, 43.8], 2, 6); }
        translate([12.8, 0, 42.2]) difference() {
            union() { cylinder(r1 = 1.6, r2 = 6, h = 4.4, $fn = 12); translate([0, 0, 4.4 - eps]) cylinder(r = 6, h = 2, $fn = 12); }
            difference() {
                translate([0, 0, 4.6]) cylinder(r = 4.8, h = 4, $fn = 12);
                cylinder(r = 1.5, h = 6.4, $fn = 8);
                for (k = [0:2]) rotate(120*k + 20) translate([0, -0.7, 0]) cube([5, 1.4, 5.5]);
            }
        }
    }
}

// the hero's job: carries the core home, in the pack on its back
module runner() finish() {
    twisted([[0, 13.6], [7, 13.2], [13, 10], [17, 6.2], [20.4, 3]], 7, 22);                                // a rock to stride over
    // legs, in mid stride
    chain([[[-6, -3, 14], 2.6], [[-3.6, -3.2, 20], 2.7], [[0, -2.6, 26], 2.8]]);
    chain([[[4.6, 3, 14], 2.6], [[5.6, 3.2, 19.6], 2.8], [[0.4, 2.6, 26], 2.8]]);
    // body, leaning forward
    hull() { gem([0.2, 0, 26], 4); gem([0.6, 0, 28], 4.4); }
    hull() { gem([0.4, 0, 28.6], 4.4); pair() gem([2, 4.6, 34.6], 3.2); gem([3.8, 0, 34], 3); gem([1.4, 0, 37], 3); }
    // arms, pumping
    chain([[[0.8, 3, 26.6], 1.6], [[-2.6, 8, 32.6], 2.2], [[1.8, 7.6, 35.8], 2.8]], 6);
    chain([[[-2.6, 8, 32.6], 2.1], [[2.8, 9, 38.6], 2.2]], 6);
    chain([[[0.8, -3, 26.6], 1.6], [[3.4, -8, 32.4], 2.2], [[1.8, -7.6, 35.8], 2.8]], 6);
    chain([[[3.4, -8, 32.4], 2.1], [[8.6, -7.4, 38.2], 2.2]], 6);
    // pack, with the core showing at the back
    hull() { gem([-1.6, 0, 27.6], 2.4); translate([-7.4, -3.6, 33]) cube([6, 7.2, 6.6]); translate([-6.4, -2.4, 40.4]) cube([5, 4.8, 0.6]); }
    translate([-6.6, 0, 36.4]) rotate([0, -90, 0]) rotate(22.5) difference() { cylinder(r1 = 3.8, r2 = 2.6, h = 1.8, $fn = 8); translate([0, 0, 1]) cylinder(r = 1.8, h = 2, $fn = 8); }
    // head, with a visor and two aerials
    stack([[36, 3, 3, 2.4], [38.6, 3, 3, 2.8], [41, 5, 4.6, 3.2], [45, 5, 4.6, 3.4], [47.4, 3, 2.8, 2.8]]);
    difference() {
        hull() { gem([4.4, 0, 42], 3.6); gem([7.6, 0, 43.6], 2.2); }
        translate([7, -6, 42.8]) cube([6, 12, 1.4]);
    }
    pair() hull() { gem([2.4, 4.4, 43], 1.4, 6); gem([-0.6, 5, 50], 0.8, 6); }
}

// the guard's job: squat, on tracks, behind a shield
module blocker() finish() {
    stack([[0, 13.4, 13.4, 0], [8, 12.8, 12.8, 0], [12, 11.4, 11.4, 0], [18.5, 7.6, 8.8, 0], [19.5, 6.6, 7.8, 0]]);
    pair() difference() {
        hull() { roller(-8, 5.6, 5.6, 8.6, 14.4); roller(7.6, 5.6, 5.6, 8.6, 14.4); }
        for (i = [-3:3]) translate([i*3.5 - 0.5, 8, 10.4]) cube([1, 8, 3]);                                    // treads
        hull() { roller(-7.6, 5.6, 3.2, 13.6, 15); roller(7.2, 5.6, 3.2, 13.6, 15); }
    }
    pair() for (x = [-7.6, 0, 7.2]) roller(x, 5.6, 2.2, 12, 14.4);
    // shield: a ram plate, bent back at the sides, with a slot to see through
    difference() {
        union() {
            hull() { translate([12, -5, 0]) cube([3, 10, 21]); translate([12, -3.4, 23]) cube([2.4, 6.8, 0.6]); }
            pair() hull() { translate([12, 4, 0]) cube([3, 1, 21]); translate([8.6, 11.6, 0]) cube([2.6, 1.6, 16]); }
        }
        translate([10, -3.6, 17]) cube([8, 7.2, 1.6]);
        translate([14.2, -2.8, 4]) cube([2, 5.6, 1]);
        translate([14.2, -2.8, 7]) cube([2, 5.6, 1]);
        translate([14.2, -2.8, 10]) cube([2, 5.6, 1]);
    }
    translate([4, -4, 0]) cube([9, 8, 15]);
    // engine
    difference() {
        hull() { translate([-15, -5.4, 0]) cube([6, 10.8, 9]); translate([-12, -4.4, 12]) cube([4, 8.8, 1]); }
        for (z = [3, 5.4, 7.8]) translate([-16, -3.6, z]) cube([1.8, 7.2, 1]);
    }
    // shoulders and a small head with one eye
    pair() { hull() { gem([0, 6, 12], 3.4); gem([-0.4, 8.6, 17.6], 3.6); } hull() { gem([0, 8.6, 17], 2.4, 6); translate([4, 5, 0]) cube([8, 4.4, 10]); translate([9.6, 5.8, 0]) cube([2.4, 3.4, 15]); } }
    stack([[19, 4, 4, -0.6], [21.4, 5.4, 5.6, -0.6], [25, 5.4, 5.6, -0.6], [27, 3.6, 4, -1]]);
    translate([3.6, 0, 23.2]) rotate([0, 90, 0]) difference() { rotate(22.5) cylinder(r = 1.9, h = 2.8, $fn = 8); translate([0, 0, 2]) cylinder(r = 1, h = 2, $fn = 8); }
    hull() { translate([-5, 2, 25]) cylinder(r = 1.4, h = 1, $fn = 6); translate([-5.6, 2, 32]) cylinder(r = 0.9, h = 1, $fn = 6); }
}

// the scout's job: light, quick and always looking ahead
module rover() finish() {
    stack([[0, 13.4, 12.8, 0], [4, 13.4, 12.4, 0], [9.6, 12.2, 11.8, 0], [15, 8.4, 7.4, 0], [19, 5.4, 4.8, 0]]);
    pair() for (x = [-9.4, 0, 9.4]) difference() {
        roller(x, 3.2, 4.5, 9, 14.6, 12);
        roller(x, 3.2, 2.6, 13.8, 16, 8);
    }
    pair() for (x = [-9.4, 0, 9.4]) roller(x, 3.2, 1.3, 13, 14.6, 6);
    pair() translate([-11.6, 7, 0]) cube([23.2, 4, 6]);                                                       // chassis
    difference() {                                                                                           // nose
        hull() { translate([6, -5.2, 0]) cube([9, 10.4, 6]); translate([3, -3.8, 17]) cube([5.5, 7.6, 1]); }
        translate([14.2, -3.6, 2]) cube([2, 7.2, 1]);
        translate([14.2, -3.6, 4]) cube([2, 7.2, 1]);
    }
    // neck and a wide head with two lenses
    stack([[18, 4.4, 4, 1], [23, 3, 3, 1.6], [25, 3, 3, 2]]);
    hull() { translate([0, -3, 24.6]) cube([4.6, 6, eps]); translate([-1.6, -7.4, 29]) cube([8.6, 14.8, 4]); translate([-0.8, -5.6, 34.6]) cube([6, 11.2, 0.4]); }
    pair() translate([6.6, 3.6, 31]) rotate([0, 90, 0]) difference() { rotate(22.5) cylinder(r = 2.6, h = 1.7, $fn = 8); translate([0, 0, 0.8]) cylinder(r = 1.5, h = 2, $fn = 8); }
    // aerial and dish at the back
    translate([-8.4, 0, 0]) {
        cylinder(r = 1.9, h = 36, $fn = 8);
        translate([0, 0, 31]) difference() { cylinder(r1 = 1.6, r2 = 6, h = 5, $fn = 12); translate([0, 0, 1.8]) cylinder(r1 = 1.6, r2 = 5.4, h = 4, $fn = 12); }
        cylinder(r = 1.1, h = 41, $fn = 8); gem([0, 0, 41], 1.7, 6);
    }
    hull() { translate([-9.4, -0.9, 9]) cube([1, 1.8, 13]); translate([-4, -0.9, 9]) cube([1, 1.8, 8]); }
}

module figure(w) {
    if (w == "dragon") dragon(); if (w == "hero") hero(); if (w == "guard") guard(); if (w == "scout") scout();
    if (w == "drone") drone(); if (w == "runner") runner(); if (w == "blocker") blocker(); if (w == "rover") rover();
}
module flip(z) translate([0, 0, z]) rotate([180, 0, 0]) children();
module piece(w, n, c) {
    color("#4a4e57") translate([0, 0, seam_z]) figure(w);
    color("#34373d") flip(pad_h) base(n);
    color(c) translate([0, 0, seam_z - 2.4]) player_ring();
    color("#34373d") flip(pad_h - head_room) pillar();
}
if (part == "figure") figure(who);
else if (part == "base") base(layout);
else if (part == "pillar") pillar();
else if (part == "ring") player_ring();
else if (part == "section") difference() { piece(who, layout, "teal"); translate([-50, -100, -1]) cube([100, 100, 100]); }
else if (part == "pieces") for (i = [0:3]) translate([0, 46*(1.5 - i), 0]) piece(cast[i], i, "#35b6c9");
else for (p = [0, 1]) for (i = [0:3]) translate([p*62, 46*(1.5 - i), 0]) rotate(p*180) piece(cast[i + 4*p], i + 4*p, p ? "#f08a24" : "#35b6c9");
