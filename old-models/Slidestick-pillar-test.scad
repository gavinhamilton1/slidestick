// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// A test of another centre pad for the Slidestick: a loose pillar in a chamber, with no
// spring. Lift the piece and the pillar stays on the glass under its own weight for the
// first few mm. Let go and nothing moves. There is no cap or trigger here.
// Print as laid out, with no supports. Drop a pillar in from the flat side, narrow end first.
use <Slidestick.scad>

part      = "plate"; // [plate, base, pillars, held, lifted]

standoff  = 4;     // gap between the body and the glass, as in Slidestick.scad
ring_h    = 3;     // and the thickness of its rim, which the outer pads start from
block_h   = 17;    // height of the body
stroke    = 3;     // how far the body rises before it picks the pillar up
bore_d    = 12.6;  // chamber
mouth_d   = 9.6;   // where the pillar comes out
mouth_h   = 1.5;   // thickness of the lip around it
gaps      = [0.2, 0.3, 0.4]; // one pillar for each, per side. The dots count up
head_room = 0.5;   // space above the pillar when it is on the glass
edge      = 0.4;   // bevels, which also absorb first-layer squish

$fn    = 96;
eps    = 0.01;
cone_h = (bore_d - mouth_d)/2;              // 45 degrees, so it needs no supports
seat_z = block_h - mouth_h - cone_h;        // where the chamber starts to narrow
glass  = block_h + standoff;
head_h = seat_z - stroke - head_room;
tip_h  = glass - (seat_z - stroke) - cone_h; // from the shoulder to the contact

module base() difference() {
    union() {
        linear_extrude(block_h) body_2d();
        translate([0, 0, block_h - ring_h]) outer_pads();
    }
    translate([0, 0, -1]) cylinder(d = bore_d, h = seat_z + 1 + eps);
    translate([0, 0, -eps]) cylinder(d1 = bore_d + 2*edge, d2 = bore_d, h = edge);
    translate([0, 0, seat_z]) cylinder(d1 = bore_d, d2 = mouth_d, h = cone_h);
    translate([0, 0, seat_z + cone_h - eps]) cylinder(d = mouth_d, h = mouth_h + 1);
}

module pillar(n = 0) {
    d = bore_d - 2*gaps[n];
    t = mouth_d - 2*gaps[n];
    difference() {
        union() {
            cylinder(d1 = d - 2*edge, d2 = d, h = edge);
            translate([0, 0, edge - eps]) cylinder(d = d, h = head_h - edge + 2*eps);
            translate([0, 0, head_h]) cylinder(d1 = d, d2 = t, h = cone_h);
            translate([0, 0, head_h + cone_h - eps]) cylinder(d = t, h = tip_h - edge + eps);
            translate([0, 0, head_h + cone_h + tip_h - edge - eps]) cylinder(d1 = t, d2 = t - 2*edge, h = edge + eps);
        }
        for (i = [0:n]) translate([(i - n/2)*3, 0, -1]) cylinder(d = 1.6, h = 1.4);
    }
}
module pillars() for (n = [0:2]) translate([18*n, 0, 0]) pillar(n);

if (part == "base") base();
else if (part == "pillars") pillars();
else if (part == "held" || part == "lifted") difference() {
    union() { color("gray") base(); color("teal") translate([0, 0, head_room + (part == "lifted" ? stroke : 0)]) pillar(1); }
    translate([-50, -100, -50]) cube(100);
}
else { base(); translate([-18, -32, 0]) pillars(); }
