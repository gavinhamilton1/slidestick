// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// Only for a picture of the deck with the twelve controls that Beat Deck has on the screen, which the posters use.
// It isn't for printing: models/deck/Deck.scad is, and that still has the first eight.
//
//   openscad -o deck.png --imgsize=3600,2900 --camera=0,0,0,38,0,14,430 --viewall --autocenter --colorscheme=Tomorrow scripts/deck-picture.scad
//
// Then the background is cut out, and it's saved as assets/deck/model.webp.

include <../models/deck/Deck.scad>

// The same places as `deck` in src/config.ts, but from the front left corner.
function at(x, y) = [W/2 + x, D/2 - y];
platter_at = at(-34, -15);
tempo_at   = at(42.5, -5.5);
volume_at  = at(63.5, -5.5);
cross_at   = at(37.5, 40);
play_at    = at(-59.5, 40);
cue_at     = at(-35, 40);
ab_at      = at(-10.5, 40);
fx_at      = [at(41.8, -44.5), at(62.4, -44.5)];
knobs_at   = [at(19, -41.5), at(19, -14.5), at(19, 12.5)]; // treble, bass and filter
knob_d     = 22;
contact_r  = 4.25;
fx_w       = 18.5;
short      = 35; // travel of the upright sliders
turned     = [130, 90, 50];
set        = [-13, 0, 9]; // where the crossfader, tempo and volume are
words      = "Helvetica:style=Bold Oblique";

module slot(p, long, turn, h = 50) translate(p) rotate(turn) translate([-5, -long/2 - 5, ledge_z]) cube([10, long + 10, h]);
module slots(h = 50) { slot(cross_at, travel, 90, h); for (u = [tempo_at, volume_at]) slot(u, short, 0, h); }
module well(p, w, l) translate([p.x, p.y, spring_z]) linear_extrude(50) rounded(w + 2*fit, l + 2*fit, 3 + fit);
module frame() difference() {
    translate([W/2, (D - front)/2, 0]) {
        linear_extrude(H - 0.8 + eps) rounded(W, D + front, corner);
        translate([0, 0, H - 0.8]) linear_extrude(0.8) offset(delta = -0.5) rounded(W, D + front, corner);
    }
    translate([-1, arm_y - rail_w/2 - rail_fit, rail_z - rail_fit]) cube([W + 2, rail_w + 2*rail_fit, rail_h + 2*rail_fit]);
    translate(platter_at) translate([0, 0, platter_z]) cylinder(d = platter_d + 2*fit, h = 50, $fn = 180);
    for (k = knobs_at) translate([k.x, k.y, ledge_z]) cylinder(d = knob_d + 2*fit, h = 50);
    slots();
    for (p = [play_at, cue_at, ab_at]) well(p, pad_w, pad_l);
    for (p = fx_at) well(p, fx_w, fx_w);
}
// `side` is for half of one
module top(w, l, side) intersection() { rounded(w, l, 3); if (side == 0) square(100, center = true); else translate([side*50.4, 0]) square(100, center = true); }
module cap(w, l, side = 0) {
    translate([0, 0, spring_z]) linear_extrude(pad_top - spring_z - 0.8) top(w, l, side);
    translate([0, 0, pad_top - 0.8 - eps]) hull() {
        linear_extrude(eps) top(w, l, side);
        translate([0, 0, 0.8]) linear_extrude(eps) offset(delta = -0.8) top(w, l, side);
    }
}
module ink(p, z, size, t) translate([p.x, p.y, z]) linear_extrude(0.15) text(t, size = size, font = words, halign = "center", valign = "center");

module moving(up = 0) {
    color("#30335c") translate(platter_at) rotate(50) platter();
    color("#5fd4ff") translate(platter_at) rotate(50) translate([platter_r, 0]) pillar(platter_top);
    for (i = [0:2]) translate(knobs_at[i]) rotate(turned[i]) { color("#a06be0") knob(); color("#5fd4ff") translate([contact_r, 0]) pillar(top_z); }
    for (s = [[cross_at + [set[0], 0], 90], [tempo_at + [0, set[1]], 0], [volume_at + [0, set[2]], 0]]) translate(s[0]) rotate(s[1]) { color("#eef0ff") difference() { slider(); translate([-50, -50, -1]) cube([100, 100, H + 1.8]); } color("#5fd4ff") pillar(top_z); }
    color("#d3f531") translate(play_at) cap(pad_w, pad_l);
    color("#fb9a3c") translate(cue_at) cap(pad_w, pad_l);
    color("#5fd4ff") translate(ab_at) cap(pad_w, pad_l, -1);
    color("#f5306f") translate(ab_at) cap(pad_w, pad_l, 1);
    color("#c792ff") translate(fx_at[0]) cap(fx_w, fx_w);
    color("#6fe3b4") translate(fx_at[1]) cap(fx_w, fx_w);
    color("#0a0b2a") {
        slots(0.2); // dark at the bottom
        translate([play_at.x, play_at.y, pad_top]) linear_extrude(0.15) sign(false);
        ink(cue_at, pad_top, 5.6, "CUE");
        ink(ab_at + [-5.4, 0], pad_top, 6.6, "A"); ink(ab_at + [5.4, 0], pad_top, 6.6, "B");
        ink(fx_at[0], pad_top, 3.7, "ECHO"); ink(fx_at[1], pad_top, 2.4, "STUTTER");
    }
    color("#e6e8ff") {
        ink(tempo_at - [0, 30], H, 4.2, "TEMPO"); ink(volume_at - [0, 30], H, 4.2, "VOL");
        ink(cross_at - [32.8, 0], H, 4.6, "A"); ink(cross_at + [32.8, 0], H, 4.6, "B");
        for (i = [0:2]) ink(knobs_at[i] - [0, 13.4], H, 2.7, ["TREBLE", "BASS", "FILTER"][i]);
    }
}
