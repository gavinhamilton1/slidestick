// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// A board game set: a dragon, a hero and two pawns for each player. They have no trigger, but
// each has the loose pillar that tells a lift from letting go.
// Any figure fits any base. The base has the pads, so it is what the game recognises.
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
who    = "dragon"; // [dragon, hero, guard, scout]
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
block_h  = 17;     // the same chamber and pillar as Slidestick-pillar.scad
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
    // dots underneath, one to eight, to tell the bases apart
    for (i = [0:n]) rotate(i*24) translate([6.5, 0, block_h - 0.5]) cylinder(d = 1.5, h = 1, $fn = 24);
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

module figure(w) { if (w == "dragon") dragon(); if (w == "hero") hero(); if (w == "guard") guard(); if (w == "scout") scout(); }
module flip(z) translate([0, 0, z]) rotate([180, 0, 0]) children();
module piece(w, n, c) {
    color("#4a4e57") translate([0, 0, seam_z]) figure(w);
    color("#34373d") flip(pad_h) base(n);
    color(c) translate([0, 0, seam_z - 2.4]) player_ring();
    color("#34373d") flip(pad_h - head_room) pillar();
}
names = ["dragon", "hero", "guard", "scout"];
if (part == "figure") figure(who);
else if (part == "base") base(layout);
else if (part == "pillar") pillar();
else if (part == "ring") player_ring();
else if (part == "section") difference() { piece(who, layout, "teal"); translate([-50, -100, -1]) cube([100, 100, 100]); }
else if (part == "pieces") for (i = [0:3]) translate([0, 46*(1.5 - i), 0]) piece(names[i], i, "#35b6c9");
else for (p = [0, 1]) for (i = [0:3]) translate([p*62, 46*(1.5 - i), 0]) rotate(p*180) piece(names[p ? 3 - i : i], i + 4*p, p ? "#f08a24" : "#35b6c9");
