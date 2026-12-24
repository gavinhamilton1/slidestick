// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// A DJ deck that clamps onto a tablet held upright, with the eight controls you use the most:
// a jog wheel, play and cue buttons on spiral springs, tempo and volume sliders, bass and filter knobs,
// and a crossfader. The clamps fit tablets from 160 to 218 mm wide and 5 to 12 mm thick.
//
// Only what you touch is conductive. No glue or supports.
//   Normal PLA, never conductive, or the screen sees it:
//     frame    : as it loads
//     clamps   : two arms, two thumbscrews and the two springs for the buttons, as they load
//   Conductive PLA, 100% infill for the controls and pillars:
//     platter  : top face down
//     controls : knobs, sliders and button tops are top face down, and the two button feet stand up
//     pillars  : the short one is for the platter
//
// Each control has one contact. The knobs, sliders and platter use a loose pillar that rests on the glass
// under its own weight, and shows on top as the marker. The buttons have a foot, which is pushed onto the
// top through the spring. Everything else conductive stays at least 10 mm above the glass.
//
// The arms slide out of the front of the frame. The hook on the end slopes, so pushing it against the tablet
// pulls the deck down onto the glass, and the thumbscrew only holds it there.

part = "assembled"; // [assembled, exploded, section_platter, section_buttons, section_clamp, frame, clamps, platter, controls, pillars, pillars_loose]
pressed = 0;        // assembled views: how far the buttons are pressed
tablet  = [179.5, 7]; // assembled views: how wide and thick the tablet is

/* [Frame] */
W = 150;
D = 114;
H = 17;
corner  = 7;
ledge_z = 11;   // the knobs and sliders sit this high, to keep them away from the glass
fit     = 0.35; // gap around the moving parts, per side

/* [Where things are] from the front left corner */
platter_at = [41, 72];
bass_at    = [94, 95];
filter_at  = [94, 60];
tempo_at   = [117.5, 72.5];
volume_at  = [138.5, 72.5];
play_at    = [17, 17];
cue_at     = [43, 17];
cross_at   = [104, 17];

/* [Contact pillars] */
foot_d  = 8.3;
mouth_d = 8.9;
bore_d  = 10.5;
mouth_h = 1.4;
stroke  = 1;
proud   = 1;

/* [Platter] */
platter_d   = 76;
platter_top = 23;
platter_z   = 14;  // the rim runs on a ledge this high
platter_t   = 3.6;
platter_r   = 28;  // contact, from the middle

/* [Knobs and sliders] */
knob_d    = 24;
top_z     = 29;
contact_r = 5.1;
slide_w   = 13.6;
slide_l   = 18;
cap_w     = 18;
travel    = 50;

/* [Play and cue buttons] */
pad_w    = 22.5;
pad_l    = 26;
pad_top  = 21.5;
pad_down = 2.5;   // from rest to the glass
spring_z = 13;    // top of the spring
spring_t = 1.2;   // force ~ t^3
arm_w    = 1.2;   // force ~ width
arms     = 3;
sweep    = 285;   // how far round each arm goes, in degrees. Longer is softer and stronger
hub_r    = 4.6;
ring_r   = 9.5;
ring_h   = 3;
peg_d    = 4.6;
peg_l    = 7.6;   // through the spring and into the foot

/* [Clamps] */
front    = 13;    // how much of the frame is in front of the controls, for the arms
arm_y    = -5;    // the middle of them
rail_w   = 10;
rail_h   = 6;
rail_z   = 2.8;   // over the edge of a case
rail_fit = 0.3;
rail_l   = 64;
arm_max  = 34;    // how far out they go
jaw_l    = 70;
jaw_t    = 5;
thin     = 4;     // the tablets it fits, with a bit to spare
thick    = 12;
lip_t    = 1.8;
screw_x  = 14;    // from the side of the frame
screw_d  = 8.4;   // the thread is a circle that goes round this far from the middle
screw_e  = 0.8;
pitch    = 3;
head_d   = 15.4;
head_h   = 7;
head_gap = 1.5;   // under the head when it is tight

/* [Hidden] */
$fn = 96;
eps = 0.01;
knobs_at   = [bass_at, filter_at];
upright_at = [tempo_at, volume_at];
pads_at    = [play_at, cue_at];
cone   = (bore_d - mouth_d)/2;
seat_z = ledge_z + mouth_h + cone;

assert(rail_l - arm_max >= 2*screw_x, "The screw misses the end of the arm");
assert(contact_r + bore_d/2 + 1.5 <= knob_d/2, "Knob wall is too thin");
assert((ring_r - hub_r)/(arms*sweep/360) - arm_w >= 0.5, "Spring arms are too close together");

module rounded(w, d, r) translate([r - w/2, r - d/2]) offset(r = r) square([w - 2*r, d - 2*r]);
module over(z) translate([0, 0, z]) rotate([180, 0, 0]) children();

// ---------- pillar and its bore ----------
module pillar(top, gap = 0.3) {
    f = mouth_d - 2*gap; b = bore_d - 2*gap; e = 0.4; s = seat_z + stroke;
    rotate_extrude() polygon([[0, 0], [f/2 - e, 0], [f/2, e], [f/2, s - (b - f)/2], [b/2, s],
        [b/2, top + proud - e], [b/2 - e, top + proud], [0, top + proud]]);
}
module bore(top) {
    translate([0, 0, ledge_z - 1]) cylinder(d = mouth_d, h = 10);
    translate([0, 0, ledge_z + mouth_h]) cylinder(d1 = mouth_d, d2 = bore_d, h = cone + eps);
    translate([0, 0, seat_z]) cylinder(d = bore_d, h = 60);
    translate([0, 0, top - 0.4]) cylinder(d1 = bore_d, d2 = bore_d + 0.8, h = 0.4 + eps);
}

// ---------- moving parts, where they sit ----------
module platter() difference() {
    union() {
        translate([0, 0, platter_top - platter_t]) cylinder(d = platter_d, h = platter_t - 0.8, $fn = 180);
        translate([0, 0, platter_top - 0.8 - eps]) cylinder(d1 = platter_d, d2 = platter_d - 1.6, h = 0.8 + eps, $fn = 180);
        difference() {
            translate([0, 0, platter_z]) cylinder(d = platter_d, h = platter_top - platter_z - 1, $fn = 180);
            translate([0, 0, platter_z - 1]) cylinder(d = platter_d - 9, h = 50, $fn = 180);
        }
        translate([platter_r, 0, ledge_z]) cylinder(d = bore_d + 3.6, h = platter_top - ledge_z - 1);
    }
    translate([platter_r, 0, 0]) bore(platter_top);
    // grip round the edge that stands above the frame
    for (a = [0:6:359]) rotate(a) translate([platter_d/2 + 0.5, 0, H + 0.8]) cylinder(d = 2, h = 20, $fn = 20);
    // record grooves and a label, 0.4 mm deep so they bridge on the bed
    for (r = [14.5, 17, 19.5, 33.8]) translate([0, 0, platter_top - 0.4]) difference() {
        cylinder(r = r + 0.35, h = 1); translate([0, 0, -1]) cylinder(r = r - 0.35, h = 3);
    }
    translate([0, 0, platter_top - 0.4]) cylinder(d = 4, h = 1);
}
module knob() difference() {
    union() {
        translate([0, 0, ledge_z]) cylinder(d = knob_d, h = top_z - ledge_z - 0.8);
        translate([0, 0, top_z - 0.8 - eps]) cylinder(d1 = knob_d, d2 = knob_d - 1.6, h = 0.8 + eps);
    }
    for (a = [54:18:306]) rotate(a) translate([knob_d/2 + 0.7, 0, H + 1.5]) cylinder(d = 2.6, h = 30, $fn = 24);
    translate([contact_r, 0, 0]) bore(top_z);
}
// Slides along y
module slider() difference() {
    union() {
        translate([-slide_w/2, -slide_l/2, ledge_z]) cube([slide_w, slide_l, H - ledge_z + 1]);
        translate([0, 0, H + 0.8]) linear_extrude(top_z - H - 0.8) rounded(cap_w, slide_l, 1.5);
    }
    bore(top_z);
    for (y = [-7.2, 7.2]) translate([-cap_w/2 - 1, y, top_z]) rotate([0, 90, 0]) cylinder(d = 1.6, h = cap_w + 2, $fn = 24);
}
// The button's spring: a frame that sits in the well, three spiral arms, and the contact in the middle
module arm() for (i = [0:47]) hull() for (k = [i, i + 1]) let (a = sweep*k/48, r = hub_r + 0.2 + (ring_r - hub_r)*k/48)
    rotate(a) translate([r, 0]) circle(d = arm_w, $fn = 16);
module spring() {
    translate([0, 0, spring_z - spring_t]) linear_extrude(spring_t, convexity = 8) {
        for (i = [0:arms-1]) rotate(i*360/arms) arm();
    }
    difference() {
        translate([0, 0, spring_z - ring_h]) linear_extrude(ring_h) rounded(pad_w, pad_l, 3);
        translate([0, 0, 0]) cylinder(r = ring_r, h = 50);
    }
    difference() {
        union() {
            translate([0, 0, spring_z - 2.4]) cylinder(d1 = 2*hub_r - 0.8, d2 = 2*hub_r, h = 0.4 + eps);
            translate([0, 0, spring_z - 2]) cylinder(r = hub_r, h = 2);
        }
        translate([0, 0, spring_z - 5]) cylinder(d = peg_d + 0.7, h = 10);
    }
}
// The button's contact. The peg on the button's top holds it under the spring.
module foot() difference() {
    union() {
        translate([0, 0, pad_down]) cylinder(d1 = foot_d - 0.8, d2 = foot_d, h = 0.4 + eps);
        translate([0, 0, pad_down + 0.4]) cylinder(d = foot_d, h = spring_z - 2.4 - pad_down - 0.4);
    }
    translate([0, 0, spring_z - peg_l - 0.6]) cylinder(d = peg_d + 0.3, h = 20);
    translate([0, 0, spring_z - 2.9]) cylinder(d1 = peg_d + 0.3, d2 = peg_d + 1.3, h = 0.5 + eps);
}
// The sign on top, 0.4 mm deep so it bridges on the bed
module sign(cue) {
    if (cue) text("CUE", size = 5.6, font = "Helvetica:style=Bold", halign = "center", valign = "center");
    else { polygon([[-7, -4.2], [-7, 4.2], [0.4, 0]]); for (x = [2, 5]) translate([x, -4.2]) square([1.9, 8.4]); }
}
module pad_cap(cue = false) {
    b = spring_z + pad_down + 0.8;
    difference() {
        union() {
            translate([0, 0, b]) linear_extrude(pad_top - b - 0.8) rounded(pad_w, pad_l, 3);
            translate([0, 0, pad_top - 0.8 - eps]) hull() {
                linear_extrude(eps) rounded(pad_w, pad_l, 3);
                translate([0, 0, 0.8]) linear_extrude(eps) offset(delta = -0.8) rounded(pad_w, pad_l, 3);
            }
        }
        translate([0, 0, pad_top - 0.4]) linear_extrude(1) sign(cue);
    }
    translate([0, 0, spring_z]) cylinder(r = hub_r - 0.3, h = b - spring_z + eps);
    translate([0, 0, spring_z - peg_l]) cylinder(d1 = peg_d - 0.8, d2 = peg_d, h = 0.6);
    translate([0, 0, spring_z - peg_l + 0.6 - eps]) cylinder(d = peg_d, h = peg_l);
    // ridges that get squashed, so that it stays in the foot
    for (a = [0, 120, 240]) rotate(a) translate([peg_d/2 - 0.08, 0, spring_z - peg_l + 1]) cylinder(d = 0.6, h = peg_l - 3.6, $fn = 16);
}

// ---------- clamps ----------
module thread(d, h) linear_extrude(h, twist = -360*h/pitch, slices = ceil(h*6), convexity = 6) translate([screw_e, 0]) circle(d = d, $fn = 48);
module screw() {
    difference() {
        union() { cylinder(d1 = head_d - 1, d2 = head_d, h = 0.5 + eps); translate([0, 0, 0.5]) cylinder(d = head_d, h = head_h - 0.5); }
        for (a = [0:36:359]) rotate(a) translate([head_d/2 + 0.7, 0, -1]) cylinder(d = 3, h = head_h + 2, $fn = 24);
    }
    l = H - rail_z - rail_h + head_gap;
    intersection() {
        translate([0, 0, head_h - eps]) thread(screw_d, l + 1);
        union() { cylinder(d = 20, h = head_h + l - 1.5 + eps); translate([0, 0, head_h + l - 1.5]) cylinder(d1 = screw_d + 2, d2 = screw_d - 1, h = 1.5); }
    }
}
// The right arm, with the inside of the hook at x = 0 and its front at y = 0
module hook_shape() {
    b = -thick - lip_t;
    polygon([[0, 2.2], [0, -thin], [thin - thick, -thick], [thin - thick, b + 0.5], [thin - thick + 0.5, b], [jaw_t - 1.5, b], [jaw_t, b + 1.5], [jaw_t, 2.2 - 0.6], [jaw_t - 0.6, 2.2]]);
}
module arm_right() difference() {
    union() {
        translate([0, jaw_l, 0]) rotate([90, 0, 0]) linear_extrude(jaw_l, convexity = 4) hook_shape();
        translate([0, rail_w, 0]) rotate([90, 0, 0]) linear_extrude(rail_w, convexity = 4) difference() {
            polygon([[-rail_l, rail_z + 0.6], [-rail_l + 0.6, rail_z], [-0.6, rail_z], [0, rail_z - 0.8], [0, 0], [jaw_t, 0], [jaw_t, rail_z + rail_h - 2.5], [jaw_t - 2.5, rail_z + rail_h], [-rail_l + 0.6, rail_z + rail_h], [-rail_l, rail_z + rail_h - 0.6]]);
        }
        // spreads the load from the rail along the hook
        hull() { translate([0, 0, -1]) cube([jaw_t, rail_w, rail_z + rail_h - 1.5]); translate([0, 0, -1]) cube([jaw_t, rail_w + 22, 1]); }
    }
    // a mark every 5 mm, so both sides can be the same. Every other one is longer.
    for (i = [1:6]) translate([-5*i - 0.4, -1, rail_z + rail_h - 0.5]) cube([0.8, i % 2 ? 4 : 7, 1]);
}
module arm_left() mirror([1, 0, 0]) arm_right();
// Where they are when they hold the tablet
function reach(t) = t[0]/2 - W/2 + max(t[1] - thin, 0);
module arms(t = tablet) {
    translate([W + reach(t), arm_y - rail_w/2, 0]) arm_right();
    translate([-reach(t), arm_y - rail_w/2, 0]) arm_left();
}
// The screw goes down until it meets the arm
module screws(up = 0) for (x = [screw_x, W - screw_x]) translate([x, arm_y, H + head_gap + 0.02 + up])
    rotate(360*(H + head_gap - rail_z - 1)/pitch) rotate([180, 0, 0]) translate([0, 0, -head_h]) screw();

// ---------- frame ----------
module channel(at, turn) translate(at) rotate(turn) for (c = [[foot_d + 2.2, -1], [slide_w + 2*fit, ledge_z]])
    translate([-c[0]/2, -(travel + slide_l)/2 - 0.3, c[1]]) cube([c[0], travel + slide_l + 0.6, 50]);
module label(t, x, y, s = 4) translate([x, y, H - 0.6]) linear_extrude(1) text(t, size = s, font = "Helvetica:style=Bold", halign = "center", valign = "center");
module frame() difference() {
    translate([W/2, (D - front)/2, 0]) {
        linear_extrude(0.4 + eps) offset(delta = -0.4) rounded(W, D + front, corner);
        translate([0, 0, 0.4]) linear_extrude(H - 1.2 + eps) rounded(W, D + front, corner);
        translate([0, 0, H - 0.8]) linear_extrude(0.8) offset(delta = -0.5) rounded(W, D + front, corner);
    }
    translate([-1, arm_y - rail_w/2 - rail_fit, rail_z - rail_fit]) cube([W + 2, rail_w + 2*rail_fit, rail_h + 2*rail_fit]);
    for (x = [screw_x, W - screw_x]) translate([x, arm_y, rail_z + 1]) {
        thread(screw_d + 0.7, H - rail_z);
        translate([0, 0, H - rail_z - 1.8]) cylinder(d1 = screw_d, d2 = screw_d + 3.2, h = 0.8 + eps);
    }
    translate(platter_at) {
        translate([0, 0, platter_z]) cylinder(d = platter_d + 2*fit, h = 50, $fn = 180);
        translate([0, 0, -1]) cylinder(d = platter_d - 5, h = 50, $fn = 180);
    }
    for (k = knobs_at) translate(k) {
        translate([0, 0, -1]) cylinder(r = contact_r + foot_d/2 + 1.2, h = 50);
        translate([0, 0, ledge_z]) cylinder(d = knob_d + 2*fit, h = 50);
    }
    channel(cross_at, 90);
    for (u = upright_at) channel(u, 0);
    for (p = pads_at) translate(p) {
        translate([0, 0, -1]) cylinder(r = ring_r + 0.2, h = 50);
        translate([0, 0, spring_z - ring_h]) linear_extrude(50) rounded(pad_w + 2*fit, pad_l + 2*fit, 3 + fit);
    }
    label("BASS", bass_at.x, bass_at.y - 15.5);
    label("FILTER", filter_at.x, filter_at.y - 15.5);
    label("TEMPO", tempo_at.x, 33.5);
    label("VOL", volume_at.x, 33.5);
    label("A", cross_at.x - 40, cross_at.y, 6);
    label("B", cross_at.x + 39.5, cross_at.y, 6);
    // the normal speed, halfway up the tempo slider
    for (x = [-8.6, 8.6]) translate([tempo_at.x + x, tempo_at.y, H - 0.6]) linear_extrude(1) square([2, 0.9], center = true);
}

// ---------- views ----------
module moving(up = 0) {
    color("#30335c") translate([0, 0, up]) translate(platter_at) rotate(50) platter();
    color("#a06be0") translate([0, 0, up]) for (i = [0, 1]) translate(knobs_at[i]) rotate([130, 50][i]) knob();
    color("#eef0ff") translate([0, 0, up]) { translate(cross_at) rotate(90) slider(); translate(tempo_at) slider(); translate([volume_at.x, volume_at.y + 10]) slider(); }
    for (i = [0, 1]) translate([pads_at[i].x, pads_at[i].y, -pressed]) {
        color("#8a90d8") translate([0, 0, up*0.6]) spring();
        color("#5fd4ff") translate([0, 0, -up*0.2]) foot();
        color(i == 1 ? "#fb9a3c" : "#d3f531") translate([0, 0, up*1.2]) pad_cap(i == 1);
    }
    color("#5fd4ff") translate([0, 0, up*2]) {
        translate(platter_at) rotate(50) translate([platter_r, 0]) pillar(platter_top);
        for (i = [0, 1]) translate(knobs_at[i]) rotate([130, 50][i]) translate([contact_r, 0]) pillar(top_z);
        translate(cross_at) pillar(top_z);
        translate(tempo_at) pillar(top_z);
        translate([volume_at.x, volume_at.y + 10]) pillar(top_z);
    }
}
module clamped(up = 0) { color("#8a90d8") arms([tablet.x + up*1.5, tablet.y]); color("#8a90d8") screws(up); }
module assembled(up = 0) { color("#4a50b8") frame(); moving(up); clamped(up); }
module cut(p, turn) difference() { assembled(); translate([p.x, p.y, 0]) rotate(turn) translate([-200, -400, -1]) cube(400); }
module glass() translate([W/2 - tablet.x/2, -23, -tablet.y]) cube([tablet.x, 248, tablet.y - eps]);

if (part == "frame") frame();
else if (part == "clamps") {
    // they stand on their front, so that the layers go round the hook
    rotate([90, 0, 0]) arm_right();
    translate([-rail_l + 4, 24, 0]) rotate([90, 0, 0]) arm_left();
    for (i = [0, 1]) { translate([-50 + 20*i, -24, 0]) screw(); translate([-35 + 27*i, 38, 0]) over(spring_z) spring(); }
}
else if (part == "platter") over(platter_top) platter();
else if (part == "controls") {
    for (i = [0, 1]) {
        translate([28*i, 0, 0]) over(top_z) knob();
        translate([28*i, 30, 0]) over(pad_top) pad_cap(i == 1);
        translate([56 + 14*i, 28, -pad_down]) foot();
    }
    for (i = [0:2]) translate([56 + 23*i, 0, 0]) over(top_z) slider();
}
else if (part == "pillars" || part == "pillars_loose") let (g = part == "pillars" ? 0.3 : 0.4) {
    for (i = [0:4]) translate([15*i, 0, 0]) over(top_z + proud) pillar(top_z, g);
    translate([75, 0, 0]) over(platter_top + proud) pillar(platter_top, g);
}
else if (part == "exploded") assembled(32);
else if (part == "section_platter") cut(platter_at, 50);
else if (part == "section_buttons") cut(pads_at[0], 0);
else if (part == "section_clamp") { difference() { union() { assembled(); color("#222") glass(); } translate([-50, arm_y - 400, -50]) cube(400); } }
// the arms at each end of what they fit, and then the screws, against what is near them
else if (part == "clash_clamps") for (t = [[160, 5], [218, 5], [208, 12]]) intersection() { arms(t); union() { frame(); translate([W/2 - t.x/2 + 0.02, -23, -t.y + 0.02]) cube([t.x - 0.04, 248, t.y - 0.04]); } }
else if (part == "clash_screws") intersection() { screws(); union() {
    arms(); translate([play_at.x, play_at.y, 0]) pad_cap(); translate([cross_at.x + travel/2, cross_at.y, 0]) rotate(90) slider();
    difference() { translate([screw_x, arm_y, rail_z + rail_h + 0.5]) cylinder(d = 14, h = H - rail_z - rail_h - 0.5); translate([screw_x, arm_y, rail_z + 1]) thread(screw_d + 0.7, 40); } } }
else if (part == "clash") intersection() { frame(); union() {
    translate([0, 0, eps]) translate(platter_at) platter();
    translate([0, 0, eps]) { for (k = knobs_at) translate(k) knob(); for (s = [-1, 1]) { translate([cross_at.x + s*travel/2, cross_at.y]) rotate(90) slider(); for (u = upright_at) translate([u.x, u.y + s*travel/2]) slider(); } }
    for (p = pads_at) translate([p.x, p.y, 0]) { translate([0, 0, eps]) spring(); translate([0, 0, -pad_down]) foot(); translate([0, 0, -pad_down]) pad_cap(); } } }
// the moving parts must not touch each other either
else if (part == "clash_moving") { intersection() { translate(knobs_at[0]) knob(); translate(knobs_at[1]) knob(); }
    intersection() { translate([tempo_at.x, tempo_at.y]) slider(); translate([volume_at.x, volume_at.y]) slider(); }
    intersection() { union() { translate(platter_at) platter(); for (k = knobs_at) translate(k) knob(); for (p = pads_at) translate(p) pad_cap(); }
        union() { for (s = [-1:0.5:1]) { translate([cross_at.x + s*travel/2, cross_at.y]) rotate(90) slider(); for (u = upright_at) translate([u.x, u.y + s*travel/2]) slider(); } } }
    intersection() { translate(platter_at) platter(); union() { for (k = knobs_at) translate(k) knob(); for (p = pads_at) translate(p) pad_cap(); } } }
else assembled();
