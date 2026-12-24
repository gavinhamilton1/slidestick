// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// A steering wheel for driving games, which clamps onto a tablet held upright: one hand steers, and the other
// works a gear slider that clicks into forward, neutral and reverse, and a handbrake that springs back when you let it go.
// The clamps, sliders and pillars are the same as the DJ deck's, so this needs ../deck/Deck.scad next to it.
//
// Only what you touch is conductive. No glue or supports.
//   Normal PLA, never conductive, or the screen sees it:
//     frame    : as it loads
//     clamps   : two arms, two thumbscrews and the handbrake's spring, as they load
//   Conductive PLA, 100% infill for the sliders and pillars:
//     wheel    : top face down
//     sliders  : the gear slider, which has the arms, stands the right way up, and the handbrake is top face down
//     pillars  : the short one is for the wheel
//
// Each control has one contact, a loose pillar that rests on the glass under its own weight and shows on top.
// The wheel's is at the top, and says how far the wheel is turned. That needs the wheel to stop before the pillar
// gets to the bottom, so there is a block in the frame that it runs into, 135 degrees each way.

use <../deck/Deck.scad>

part = "assembled"; // [assembled, exploded, section_wheel, section_gear, section_brake, frame, clamps, wheel, sliders, pillars, pillars_loose]
gear   = 0;         // assembled views: 1 is forward, 0 is neutral and -1 is reverse
pulled = 0;         // assembled views: the handbrake, from 0 to 1
turned = 0;         // assembled views: the wheel, clockwise in degrees
tablet = [179.5, 7]; // assembled views: how wide and thick the tablet is
threads = true;      // turn them off for quick checks, because they take minutes

/* [Frame] the first four have to match Deck.scad */
W = 150;
H = 17;
front   = 13;
ledge_z = 11;
D = 96;
corner  = 7;
fit     = 0.35;

/* [Where things are] from the front left corner. src/drive/config.ts has the same, from the middle */
wheel_at = [47, 48];
gear_at  = [106, 65.5];   // halfway along
brake_at = [131, 70];   // halfway along
gear_travel  = 32;     // 16 between each place
brake_travel = 22;
lock = 135;             // each way

/* [Wheel] */
wheel_d   = 86;
rim_w     = 13;
wheel_top = 25;
wheel_z   = 14;   // the rim runs on a ledge this high
contact_r = 32;
spoke_t   = 5;
hub_d     = 25;

/* [Gear slider] two springy arms on the front of it click into notches in the frame */
arm_l   = 17;
arm_t   = 1.2;    // force ~ t^3
arm_h   = 4.4;
bump    = 1;      // how far the arms have to bend between gears
notch_w = 3.4;

/* [Handbrake spring] */
pocket_w = 24;
folds    = 16;
fold_t   = 0.9;   // force ~ t^3
fold_h   = 4.3;
preload  = 3;     // how much it is squashed when the handbrake is off
pusher_w = 12.6;
bar_t    = 1.1;   // the bars that stop it from popping out

/* [Hidden] the sizes of the parts that come from Deck.scad */
$fn = 96;
round_fn = 180;
eps = 0.01;
foot_d  = 8.3;
bore_d  = 10.5;
slide_w = 13.6;
slide_l = 18;
cap_w   = 18;
top_z   = 29;
rail_w  = 10;
rail_h  = 6;
rail_z  = 2.8;
rail_fit = 0.3;
arm_y   = -5;
screw_x = 14;
screw_d = 8.4;
boss_d  = bore_d + 3.6;
stop_a  = 180 - lock - asin(boss_d/2/contact_r);  // half of the block's angle
gear_y0 = gear_at.y - gear_travel/2 - slide_l/2 - arm_l - 0.3;
gear_l  = gear_travel + slide_l + arm_l + 0.6;
gear_w  = slide_w + 2*fit;
off_y   = brake_at.y + brake_travel/2;            // the middle of the handbrake when it is off
brake_top = off_y + slide_l/2 + 0.3;
guide_y = brake_at.y - brake_travel/2 - slide_l/2 - 0.3; // the spring's pocket ends here
pocket_y = 5;
pocket_l = guide_y - pocket_y;
free_l  = pocket_l + preload;
pusher_l = brake_travel + 1;

assert(contact_r + boss_d/2 < wheel_d/2 - 2.5, "The wheel's pillar hits the frame");
assert(gear_y0 >= 4 && gear_y0 + gear_l <= D - 5, "The gear slider is too long for the frame");
assert(pocket_l - brake_travel > folds*(fold_t + 0.35), "The spring can't squash that far");

// ---------- moving parts, where they sit ----------
// Straight ahead, so its pillar is at the top
module wheel() difference() {
    union() {
        difference() {
            union() {
                translate([0, 0, wheel_z]) cylinder(d = wheel_d, h = wheel_top - wheel_z - 1.5 + eps, $fn = round_fn);
                translate([0, 0, wheel_top - 1.5]) cylinder(d1 = wheel_d, d2 = wheel_d - 3, h = 1.5, $fn = round_fn);
            }
            // only the outside of the rim goes down to the ledge
            translate([0, 0, wheel_z - 1]) cylinder(d = wheel_d - 9, h = wheel_top - wheel_z - spoke_t + 1, $fn = round_fn);
            translate([0, 0, wheel_z - 1]) cylinder(d = wheel_d - 2*rim_w, h = 50, $fn = round_fn);
        }
        translate([0, contact_r, ledge_z]) cylinder(d = boss_d, h = wheel_top - ledge_z);
        translate([0, 0, wheel_top - spoke_t]) {
            cylinder(d = hub_d, h = spoke_t);
            intersection() {
                cylinder(d = wheel_d - 6, h = spoke_t);
                for (a = [0, 180, 270]) rotate(a) translate([0, -6.5, 0]) cube([wheel_d/2, 13, spoke_t]);
            }
        }
    }
    translate([0, contact_r, 0]) bore(wheel_top);
    // somewhere for fingers, round the part of the rim that is above the frame
    for (a = [0:12:359]) rotate(a) translate([wheel_d/2 + 1.6, 0, H + 1]) cylinder(d = 5, h = 20, $fn = 32);
    // a badge on the hub, 0.4 mm deep so that it bridges on the bed
    translate([0, 0, wheel_top - 0.4]) difference() { cylinder(d = hub_d - 5, h = 1); translate([0, 0, -1]) cylinder(d = hub_d - 7, h = 3); }
}

// An arm is fixed to the slider, and the bump on its end clicks into the notches
module detent() {
    translate([slide_w/2 - arm_t - bump - 0.15, 0, 0]) cube([arm_t, arm_l, arm_h]);
    // it reaches most of the way into a notch, and the arm has room behind it to bend out again
    out = bump + 0.15 + fit + 0.9*bump;
    translate([slide_w/2 - bump - 0.16, arm_l - 1.9, 0]) linear_extrude(arm_h) polygon([[0, -1.9], [out - 1.5, -1.9], [out, -0.4], [out, 0.4], [out - 1.5, 1.9], [0, 1.9]]);
}
// The same as the deck's slider, with a slope under the top so that it can stand up to print. Its arms need the bed.
module gear_slider() {
    z = H + 0.6;
    difference() {
        union() {
            translate([-slide_w/2, -slide_l/2, ledge_z]) cube([slide_w, slide_l, z - ledge_z + eps]);
            hull() {
                translate([-slide_w/2, -slide_l/2, z]) cube([slide_w, slide_l, eps]);
                translate([0, 0, z + 2.3]) linear_extrude(eps) rounded(cap_w, slide_l, 1.5);
            }
            translate([0, 0, z + 2.3]) linear_extrude(top_z - z - 2.3) rounded(cap_w, slide_l, 1.5);
        }
        bore(top_z);
        for (y = [-7.2, 7.2]) translate([-cap_w/2 - 1, y, top_z]) rotate([0, 90, 0]) cylinder(d = 1.6, h = cap_w + 2, $fn = 24);
    }
    for (mx = [0, 1]) mirror([0, 1, 0]) mirror([mx, 0, 0]) translate([0, slide_l/2 - eps, ledge_z]) detent();
}
module brake_slider() slider();

// Goes up and down across the pocket, with the pusher that runs in front of the slider. `l` is how long the folds are.
module brake_spring(l) {
    span = pocket_w - 1.6 - fold_t;
    linear_extrude(fold_h, convexity = 10) {
        for (i = [0:folds - 1]) let (s = i % 2 ? 1 : -1, p = l/folds) {
            hull() { translate([-s*span/2, i*p + fold_t/2]) circle(d = fold_t, $fn = 16); translate([s*span/2, i*p + fold_t/2]) circle(d = fold_t, $fn = 16); }
            if (i < folds - 1) hull() { translate([s*span/2, i*p + fold_t/2]) circle(d = fold_t, $fn = 16); translate([s*span/2, (i + 1)*p + fold_t/2]) circle(d = fold_t, $fn = 16); }
        }
        // the last fold joins the pusher in the middle
        translate([-pusher_w/2, (folds - 1)*l/folds]) square([pusher_w, l/folds + pusher_l]);
    }
}

// ---------- frame ----------
module label(t, x, y, s = 4) translate([x, y, H - 0.6]) linear_extrude(1) text(t, size = s, font = "Helvetica:style=Bold", halign = "center", valign = "center");
module notch(y) for (m = [0, 1]) translate([gear_at.x, y, ledge_z]) mirror([m, 0, 0])
    translate([gear_w/2 - 0.02, 0, 0]) linear_extrude(50) polygon([[-0.1, -notch_w/2 - 0.1], [bump + 0.2, -0.6], [bump + 0.2, 0.6], [-0.1, notch_w/2 + 0.1]]);
module frame() difference() {
    union() {
        difference() {
            translate([W/2, (D - front)/2, 0]) {
                linear_extrude(0.4 + eps) offset(delta = -0.4) rounded(W, D + front, corner);
                translate([0, 0, 0.4]) linear_extrude(H - 1.2 + eps) rounded(W, D + front, corner);
                translate([0, 0, H - 0.8]) linear_extrude(0.8) offset(delta = -0.5) rounded(W, D + front, corner);
            }
            translate(wheel_at) {
                translate([0, 0, wheel_z]) cylinder(d = wheel_d + 2*fit, h = 50, $fn = round_fn);
                translate([0, 0, -1]) cylinder(d = wheel_d - 5, h = 50, $fn = round_fn);
            }
        }
        // the block that stops the wheel. It is lower at the back, where the rim goes over it.
        translate(wheel_at) intersection() {
            rotate(-90) rotate([0, 0, -stop_a]) rotate_extrude(angle = 2*stop_a, $fn = round_fn)
                polygon([[contact_r - boss_d/2 + 1, 0], [wheel_d/2 - 2, 0], [wheel_d/2 - 2, wheel_z - 0.6], [wheel_d/2 - 5.2, wheel_z - 0.6], [wheel_d/2 - 5.2, 17], [contact_r - boss_d/2 + 1, 17]]);
            cylinder(d = 200, h = 50);
        }
    }
    // the clamps, the same as the deck
    translate([-1, arm_y - rail_w/2 - rail_fit, rail_z - rail_fit]) cube([W + 2, rail_w + 2*rail_fit, rail_h + 2*rail_fit]);
    for (x = [screw_x, W - screw_x]) translate([x, arm_y, rail_z + 1]) {
        if (threads) thread(screw_d + 0.7, H - rail_z); else cylinder(d = screw_d + 2.4, h = H);
        translate([0, 0, H - rail_z - 1.8]) cylinder(d1 = screw_d, d2 = screw_d + 3.2, h = 0.8 + eps);
    }
    // gears
    translate([gear_at.x - gear_w/2, gear_y0, ledge_z]) cube([gear_w, gear_l, 50]);
    translate([gear_at.x - foot_d/2 - 1.1, gear_at.y - gear_travel/2 - foot_d/2 - 1.1, -1]) cube([foot_d + 2.2, gear_travel + foot_d + 2.2, 50]);
    for (g = [-1:1]) notch(gear_y(g) - slide_l/2 - arm_l + 1.9);
    // handbrake
    translate([brake_at.x - gear_w/2, guide_y - eps, ledge_z]) cube([gear_w, brake_top - guide_y, 50]);
    translate([brake_at.x - foot_d/2 - 1.1, brake_at.y - brake_travel/2 - foot_d/2 - 1.1, -1]) cube([foot_d + 2.2, brake_travel + foot_d + 2.2, 50]);
    difference() {
        translate([brake_at.x - pocket_w/2, pocket_y, ledge_z]) cube([pocket_w, pocket_l, 50]);
        // The spring slides in under these from the handbrake's end
        for (y = [pocket_y + 6, pocket_y + pocket_l/2 - 1.5, guide_y - 10]) translate([brake_at.x - pocket_w/2 - 1, y, H - bar_t]) cube([pocket_w + 2, 3, bar_t]);
    }
    for (g = [-1:1]) label(["R", "N", "F"][g + 1], 94, gear_y(g), 4.5);
    label("GEAR", gear_at.x, D - 2.7, 2.6);
    label("BRAKE", brake_at.x, D - 2.7, 2.6);
}

// ---------- views ----------
function gear_y(g) = gear_at.y + gear_travel*g/2;
module gear_there(g = gear) translate([gear_at.x, gear_y(g), 0]) children();
module brake_there(p = pulled) translate([brake_at.x, off_y - brake_travel*p, 0]) children();
module spring_there(p = pulled) translate([brake_at.x, pocket_y, ledge_z + 0.15]) brake_spring(pocket_l - 1 - brake_travel*p);
module wheel_there(a = turned) translate(wheel_at) rotate(-a) children();
module clamped(up = 0) {
    arms([tablet.x + up*1.5, tablet.y]);
    for (x = [screw_x, W - screw_x]) translate([x, arm_y, H + 1.52 + up]) rotate(360*(H + 1.5 - rail_z - 1)/3) rotate([180, 0, 0]) translate([0, 0, -7]) screw();
}
module assembled(up = 0) {
    color("#4a50b8") frame();
    color("#8a90d8") clamped(up);
    color("#d3f531") translate([0, 0, up*0.5]) spring_there();
    color("#30335c") translate([0, 0, up]) wheel_there() wheel();
    color("#eef0ff") translate([0, 0, up]) gear_there() gear_slider();
    color("#f5306f") translate([0, 0, up]) brake_there() brake_slider();
    color("#5fd4ff") translate([0, 0, up*2]) {
        wheel_there() translate([0, contact_r, 0]) pillar(wheel_top);
        gear_there() pillar(top_z);
        brake_there() pillar(top_z);
    }
}
module cut_x(x) difference() { assembled(); translate([x, -200, -50]) cube(400); }

if (part == "frame") frame();
else if (part == "clamps") {
    rotate([90, 0, 0]) arm_right();
    translate([-60, 24, 0]) rotate([90, 0, 0]) arm_left();
    for (i = [0, 1]) translate([-50 + 20*i, -24, 0]) screw();
    translate([-30, 40, 0]) brake_spring(free_l - 1);
}
else if (part == "wheel") over(wheel_top) wheel();
else if (part == "sliders") { translate([0, 0, -ledge_z]) gear_slider(); translate([24, 0, 0]) over(top_z) brake_slider(); }
else if (part == "pillars" || part == "pillars_loose") let (g = part == "pillars" ? 0.3 : 0.4) {
    for (i = [0, 1]) translate([15*i, 0, 0]) over(top_z + 1) pillar(top_z, g);
    translate([30, 0, 0]) over(wheel_top + 1) pillar(wheel_top, g);
}
else if (part == "exploded") assembled(32);
else if (part == "section_wheel") cut_x(wheel_at.x);
else if (part == "section_gear") cut_x(gear_at.x);
else if (part == "section_brake") cut_x(brake_at.x);
// These should all come out empty: the frame against what moves, with the wheel at `turned`, and then the moving parts against each other
else if (part == "clash_wheel") intersection() { frame(); translate([0, 0, eps]) wheel_there() { wheel(); translate([0, contact_r, 0]) pillar(wheel_top); } }
else if (part == "clash_gear") intersection() { frame(); translate([0, 0, eps]) for (g = [-1:1]) gear_there(g) { gear_slider(); pillar(top_z); } }
else if (part == "clash_brake") intersection() { frame(); translate([0, 0, eps]) for (p = [0, 1]) { brake_there(p) { brake_slider(); pillar(top_z); } spring_there(p); } }
else if (part == "clash_moving") {
    for (p = [0, 0.5, 1]) { intersection() { brake_there(p) brake_slider(); spring_there(p); } for (g = [-1:1]) intersection() { brake_there(p) brake_slider(); gear_there(g) gear_slider(); } }
    for (g = [-1:1], a = [0, 90]) intersection() { gear_there(g) gear_slider(); wheel_there(a) wheel(); }
    intersection() { clamped(); union() { wheel_there() wheel(); gear_there(-1) gear_slider(); brake_there(1) brake_slider(); } }
}
// And these two shouldn't: just past the end of its turn the wheel meets the block, and between two gears the arms have to bend
else if (part == "stop") intersection() { frame(); translate([0, 0, eps]) wheel_there(lock + 2) wheel(); }
else if (part == "click") intersection() { frame(); translate([0, 0, eps]) gear_there(0.5) gear_slider(); }
else assembled();
