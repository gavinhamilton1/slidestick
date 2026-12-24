// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// The Slidestick, a capacitive game piece: move, twist, lift and trigger.
// Its centre pad is a loose pillar in a chamber.
// Lift the piece and the pillar stays on the glass for the first 3 mm under its own weight.
// Let go and nothing moves. No spring, foil, glue or peg.
//
// Print everything in conductive PLA, as laid out in "plate", with no supports:
//   base   : pads UP
//   cap    : top face DOWN, trigger and its hinge built in
//   pillar : flat end DOWN, 100% infill, because its weight is what holds it on the glass
// Assembly: drop the pillar into the flat side of the base, narrow end first. Guide the long
// trigger foot through the nose and press the two parts together until all four clips click.

/* [View] */
part = "plate"; // [plate, base, cap, pillars, assembled, section]
fire = false;   // assembled and section views: trigger pressed
lift = 0;       // assembled and section views: height off the glass

/* [Contact pads] */
pad_d       = 8;
outer_pad_r = 13;    // TAIL, behind centre
side_x      = 4.4;   // LEFT and RIGHT: forward of centre
side_y      = 13.1;  // and out to each side
fire_x      = 19.7;  // FIRE at rest. It swings back to about 17.2 as it reaches the glass
fire_d      = 6.5;
standoff    = 4;     // gap between the body and the glass
pad_chamfer = 0.4;

/* [Pillar] */
stroke      = 3;     // how far the body rises before it picks the pillar up
bore_d      = 12.6;  // chamber
mouth_d     = 9.6;   // where the pillar comes out
mouth_h     = 1.5;   // thickness of the lip around it
gaps        = [0.2, 0.3, 0.4]; // one pillar for each, per side. The dots count up
head_room   = 0.5;   // space above the pillar when it is on the glass

/* [Body] */
body_r      = 18;
nose_x      = 19.35; // centre of the rounded nose
nose_r      = 5.35;
block_h     = 17;    // height of the base without its pads
waist       = 3.6;   // how far the sides are pinched in for your fingers
waist_z     = 9;     // height of the narrowest point, measured down from the cap
flute       = 0.5;   // depth of the slanted grip lines
flute_n     = 36;    // how many there would be all the way round
flute_lean  = 1.8;   // how far they lean, in degrees per mm
dome_r      = 5;     // rounding of the top
tip_r       = 1.5;   // rounding of the two points beside the nose

/* [Trigger] */
cap_top     = 5;     // solid top
pocket_h    = 3.6;   // room for the lever to move down. It stops on the base just after contact
fire_travel = 2.5;   // height of the FIRE foot above the glass when not pressed
hinge_t     = 0.8;   // press and return force ~ t^3. 0.7 is about a third lighter
hinge_w     = 12;    // force ~ width
hinge_fillet = 0.6;  // thickens the hinge into the parts at each end, so it has no sharp corner
lever_gap   = 0.6;
button_r    = 7;
button_edge = 1.2;
foot_gap    = 0.45;  // clearance around the foot, per side
foot_swing  = 1.5;   // extra room towards the centre, in degrees of swing past the lever's stop
foot_side   = 0.3;   // and extra to each side there, in case the button is pressed off centre

/* [Clips] */
collar_h     = 3;    // height of the strips that the hooks catch
key_w        = 2.6;
key_fit      = 0.15; // clearance per side; raise if tight
clip_t       = 0.95; // thickness of the strips (force ~ t^3)
clip_catch   = 0.5;  // how far the hooks reach over them; lower if a strip snaps
clip_preload = 0.1;  // how hard the closed clips pull the parts together
clip_gap     = 0.6;  // slit that frees each strip

/* [Hidden] */
$fn     = 96;
eps     = 0.01;
pad_h   = block_h + standoff;
cap_h   = cap_top + pocket_h;
glass_z = cap_h + pad_h;          // glass height in cap print coordinates
pocket_r = 13.2;
pivot_x = -10.35;                 // middle of the hinge
fire_a  = asin(fire_travel / (fire_x - pivot_x));
stop_a  = atan2(pocket_h, nose_x + nose_r - pivot_x); // lever angle when it stops on the base
step_in = clip_t + clip_gap + 0.1; // the body steps in below the collar, to free the strips
sleeve_r = fire_d/2 + foot_gap + 1.3; // keeps a wall around the foot

cone_h = (bore_d - mouth_d)/2;     // 45 degrees, so it needs no supports
seat_z = block_h - mouth_h - cone_h;
head_h = seat_z - stroke - head_room;
tip_h  = pad_h - (seat_z - stroke) - cone_h;

assert(stop_a > fire_a + 0.5, "Lever stops before FIRE touches: raise pocket_h");
assert(nose_x + nose_r - fire_x - fire_d/2 - foot_gap >= 1.2, "Wall in front of the foot is too thin");
assert(body_r - waist - flute - bore_d/2 >= 2.5, "Waist is too close to the chamber");
assert(norm([side_x, side_y]) + pad_d/2 <= body_r, "Side pads overhang the body");

// ---------- outline ----------
module body_2d() hull() { circle(r = body_r); translate([nose_x, 0]) circle(r = nose_r); }

// The same teardrop in polar form: how far out it reaches at angle a, for any two radii
function reach(a, R, r) = let (
    t = abs(((a + 180) % 360 + 360) % 360 - 180), phi = acos((R - r)/nose_x),
    psi = atan2(r*sin(phi), nose_x + r*cos(phi)))
    t >= phi ? R : t >= psi ? R/cos(t - phi)
        : nose_x*cos(t) + sqrt(r*r - pow(nose_x*sin(t), 2));

// Solid through a stack of outlines. Each row is [z, body radius, nose radius, flute depth]
module skin(rows, n = 288) {
    // The flutes fade out at the nose and tail. The points slide round with them, so that each
    // line runs along the mesh and prints cleanly.
    function at(w, i) = let (a0 = i*360/n, s = a0 > 180 ? -1 : 1, t = a0 > 180 ? 360 - a0 : a0,
        side = sin(min(180, max(0, (t - 42)*180/118))), a = a0 + s*side*flute_lean*(w[0] - waist_z),
        d = reach(a, w[1], w[2]) - w[3]*min(1, 1.6*side)*pow(sin(flute_n*a0/2), 2))
        [d*cos(a), d*sin(a), w[0]];
    m = len(rows);
    polyhedron(
        points = [for (w = rows) for (i = [0:n-1]) at(w, i)],
        faces = concat([[for (i = [0:n-1]) i]], [[for (i = [n-1:-1:0]) (m-1)*n + i]],
            [for (j = [0:m-2]) for (i = [0:n-1]) let (k = (i+1) % n) each
                [[j*n+i, (j+1)*n+i, (j+1)*n+k], [j*n+i, (j+1)*n+k, j*n+k]]]),
        convexity = 6);
}

module pad(h) {
    cylinder(d = pad_d, h = h - pad_chamfer);
    translate([0, 0, h - pad_chamfer - eps])
        cylinder(d1 = pad_d, d2 = pad_d - 2*pad_chamfer, h = pad_chamfer + eps);
}

// Bed-side rounding that starts at 45 degrees, so it prints without supports
function inset(z, r) = z >= r ? 0 : z < r*(1 - cos(45)) ? r*(2 - sqrt(2)) - z : r - sqrt(r*r - pow(r - z, 2));
module rounded_extrude(h, r, step = 0.1) {
    n = ceil(r / step);
    for (i = [0:n-1]) translate([0, 0, i*r/n]) linear_extrude(r/n + eps)
        offset(delta = -inset((i + 0.5)*r/n, r)) children();
    translate([0, 0, r]) linear_extrude(h - r) children();
}

// ---------- clips ----------
// Angles for one side, mirrored for the other: [key, hook, cut that frees the strip, slit]
key_r = 15.6;
clips = [[[115, 155], [117.5, 127], [114.5, 116.8], [115, 155]],
         [[43, 52],   [44, 50],     [50.2, 52.5],   [19.5, 51]]];
clip_p  = clip_catch + key_fit;
clip_z  = collar_h - clip_catch - key_fit - clip_preload;
clip_dz = 0.08;
lead    = clip_p + 0.3;
hook_h  = clip_z + clip_p + 0.16 + lead;   // top of the hooks

module sector(a) polygon([[0, 0], for (i = [0:4]) 40*[cos(a[0] + i*(a[1]-a[0])/4), sin(a[0] + i*(a[1]-a[0])/4)]]);
module band(d0, d1, a) intersection() {
    difference() { offset(delta = -d0) body_2d(); offset(delta = -d1) body_2d(); }
    sector(a);
}
module both_sides() { children(); mirror([0, 1]) children(); }
module clip_keys_2d(grow = 0) {
    g = grow * 180 / (PI * key_r);
    for (c = clips) both_sides() offset(r = 0.4) offset(delta = -0.4)
        band(clip_t + key_fit - grow, clip_t + key_fit + key_w + grow, [c[0][0] - g, c[0][1] + g]);
}
module clip_hook_2d(p) for (c = clips) both_sides()
    band(clip_t + key_fit - p, clip_t + key_fit + 1.5, c[1]);

module clip_hooks() {
    linear_extrude(clip_z + clip_p) clip_keys_2d();
    n = ceil(clip_p / clip_dz);
    for (i = [0:n-1]) translate([0, 0, clip_z + i*clip_p/n])
        linear_extrude(clip_p/n + eps) clip_hook_2d((i + 0.5)*clip_p/n);
    translate([0, 0, clip_z + clip_p]) linear_extrude(0.16) { clip_keys_2d(); clip_hook_2d(clip_p); }
    m = ceil(lead / clip_dz);
    for (i = [0:m-1]) translate([0, 0, clip_z + clip_p + 0.16 - eps + i*lead/m])
        linear_extrude(lead/m + eps) clip_hook_2d(clip_p - (i + 0.5)*lead/m);
}
module clip_slots() {
    translate([0, 0, -1]) linear_extrude(collar_h + 1 + eps) {
        clip_keys_2d(key_fit);
        for (c = clips) both_sides() {
            offset(r = 0.25) offset(delta = -0.25) band(clip_t, clip_t + clip_gap, c[3]);
            band(-1, clip_t + 0.4, c[2]);
        }
    }
    translate([0, 0, -1]) linear_extrude(1.3) clip_keys_2d(key_fit + 0.2);
    n = ceil(clip_catch / clip_dz);
    for (i = [0:n]) translate([0, 0, collar_h - clip_catch + i*clip_catch/n])
        linear_extrude(clip_catch/n + eps) for (c = clips) both_sides()
            band(clip_t - min(i + 0.5, n)*clip_catch/n, clip_t + 0.4, [c[1][0] - 1.2, c[1][1] + 1.2]);
    // Below the collar each slot is open to the side, with a roof that slopes out at 45 degrees.
    deep = clip_t + 2*key_fit + key_w;
    top  = hook_h + 0.3;
    r    = 0.2;
    translate([0, 0, collar_h]) linear_extrude(top - collar_h + eps) slot_2d(deep);
    for (i = [0:ceil((deep - 1)/r)]) translate([0, 0, top + i*r])
        linear_extrude(r + eps) slot_2d(deep - (i + 1)*r);
}
module slot_2d(d) if (d > 0) for (c = clips) both_sides() band(-1, d, [c[0][0] - 1, c[0][1] + 1]);

// ---------- base ----------
function ease(t) = (1 - cos(180*min(1, max(0, t))))/2;
waist_end = block_h - 1;
function pinch(z) = z < waist_z ? step_in + (waist - step_in)*ease((z - collar_h)/(waist_z - collar_h))
                                : waist*(1 - ease((z - waist_z)/(waist_end - waist_z)));
module stem() {
    n = 26;
    skin([for (i = [0:n]) let (z = collar_h - 0.5 + i*(block_h - collar_h + 0.5)/n, p = pinch(z),
               foot = max(0, z - waist_end)*0.7)
        [z, body_r - p - foot, max(sleeve_r, nose_r - p) - foot*0.2,
         flute*ease((z - collar_h - 1.5)/3)*ease((block_h - 1.5 - z)/3)]]);
}
// The foot swings towards the centre as it goes down, and furthest at the glass
module foot_hole() {
    hull() for (p = [[0, 0], [stop_a + foot_swing, foot_side]]) translate([0, 0, -cap_h]) swing(p[0])
        translate([fire_x, 0, cap_h - 4]) cylinder(d = fire_d + 2*(foot_gap + p[1]), h = pad_h + 8);
    // lead-in on the bed side for first-layer squish, which also clears the root of the foot
    hull() for (p = [[0, 0.5], [0.5 + eps, 0]]) translate([0, 0, p[0] - eps]) linear_extrude(eps)
        offset(r = p[1]) hull() for (x = [fire_x, fire_x - 1.8]) translate([x, 0]) circle(d = fire_d + 2*foot_gap);
}

module base() difference() {
    union() {
        linear_extrude(collar_h) body_2d();
        stem();
        for (p = [[-outer_pad_r, 0], [side_x, side_y], [side_x, -side_y]])
            translate([p.x, p.y, block_h - 2]) pad(standoff + 2);
    }
    translate([0, 0, -1]) cylinder(d = bore_d, h = seat_z + 1 + eps);
    translate([0, 0, -eps]) cylinder(d1 = bore_d + 0.8, d2 = bore_d, h = 0.4);
    translate([0, 0, seat_z]) cylinder(d1 = bore_d, d2 = mouth_d, h = cone_h);
    translate([0, 0, seat_z + cone_h - eps]) cylinder(d = mouth_d, h = mouth_h + 1);
    foot_hole();
    clip_slots();
}

// ---------- pillar ----------
module pillar(n = 1) {
    d = bore_d - 2*gaps[n];
    t = mouth_d - 2*gaps[n];
    e = pad_chamfer;
    difference() {
        rotate_extrude() polygon([[0, 0], [d/2 - e, 0], [d/2, e], [d/2, head_h], [t/2, head_h + cone_h],
            [t/2, head_h + cone_h + tip_h - e], [t/2 - e, head_h + cone_h + tip_h], [0, head_h + cone_h + tip_h]]);
        for (i = [0:n]) translate([(i - n/2)*3, 0, -1]) cylinder(d = 1.6, h = 1.4);
    }
}

// ---------- cap ----------
module lever_2d() {
    circle(r = button_r);
    intersection() {
        hull() { circle(r = nose_r); translate([nose_x, 0]) circle(r = nose_r); }
        body_2d();
    }
}
module swing(a) translate([pivot_x, 0, hinge_t/2]) rotate([0, -a, 0]) translate([-pivot_x, 0, -hinge_t/2]) children();

module dome() {
    n = 24;
    skin([for (i = [0:n+1]) let (z = i > n ? cap_h + 1 : i*dome_r/n, s = inset(z, dome_r))
        [z, body_r - s, nose_r - s, 0]]);
}

// Lines in the top face, swept back like the mascot's. 0.4 mm deep and narrow enough to bridge
module engrave() translate([0, 0, -1]) linear_extrude(1.4) children();
module stripe(a, b, w) hull() { translate(a) circle(d = w, $fn = 24); translate(b) circle(d = w*0.5, $fn = 24); }
module stripes_2d() both_sides() {
    stripe([3.5, 9.9], [-7.5, 8.9], 1.0);
    stripe([1.5, 11.7], [-5.2, 11.3], 1.0);
}
module arrow_2d() for (x = [10.8, 13.6, 16.4]) both_sides() stripe([x, 0], [x - 2, 2.1], 0.95);

module lever() difference() {
    union() {
        intersection() {
            union() {
                rounded_extrude(cap_top, button_edge) lever_2d();
                linear_extrude(button_edge + 1) intersection() { // square where the hinge joins
                    lever_2d();
                    translate([-button_r, -hinge_w/2]) square([button_r - 2, hinge_w]);
                }
            }
            dome();
        }
        // foot, cut so its face is flat on the glass when pressed, with a wide root
        intersection() {
            translate([fire_x, 0, 1.5]) {
                cylinder(d = fire_d, h = glass_z + 5);
                translate([0, 0, cap_top - 1.5 - eps]) cylinder(d1 = fire_d + 2, d2 = fire_d, h = 1);
            }
            swing(-fire_a) translate([-50, -50, -50]) cube([100, 100, 50 + glass_z]);
        }
    }
    engrave() { difference() { circle(r = 5.4); circle(r = 4.6); } arrow_2d(); }
}

module frame_2d() offset(r = tip_r) offset(r = -tip_r) difference() {
    body_2d();
    offset(r = lever_gap) lever_2d();
    translate([-pocket_r, -hinge_w/2 - lever_gap]) square([pocket_r - 6, hinge_w + 2*lever_gap]);
}
module frame() {
    difference() {
        intersection() {
            union() {
                linear_extrude(cap_h) frame_2d();
                // keep the hinge's root square, so it stays firmly attached
                translate([-pocket_r - 2.5, -hinge_w/2 - lever_gap, 0]) cube([2.5, hinge_w + 2*lever_gap, 3]);
            }
            dome();
        }
        translate([0, 0, cap_top]) cylinder(r = pocket_r, h = pocket_h + 1);
        engrave() stripes_2d();
    }
    translate([0, 0, cap_h - eps]) clip_hooks();
}
// 45 degree fillet on top of the hinge. At the lever it follows the curve of the button
module hinge_root(x, way) translate([0, 0, hinge_t - eps]) for (i = [0:5]) let (w = hinge_fillet*(1 - i/6))
    translate([0, 0, i*hinge_fillet/6]) linear_extrude(hinge_fillet/6 + eps) if (way > 0)
        translate([x - 0.5, -hinge_w/2]) square([w + 0.5, hinge_w]);
    else intersection() {
        offset(r = w) lever_2d();
        translate([-button_r - 2, -hinge_w/2]) square([button_r, hinge_w]);
    }
module cap(a = 0) {
    frame();
    linear_extrude(hinge_t) translate([-pocket_r - 1, -hinge_w/2]) square([pocket_r + 1 - 3, hinge_w]);
    hinge_root(-pocket_r, 1);
    swing(a) hinge_root(0, -1);
    swing(a) lever();
}

// ---------- views ----------
module flip(z) translate([0, 0, z]) rotate([180, 0, 0]) children();
module assembled() {
    translate([0, 0, lift]) {
        color("dimgray") flip(pad_h) base();
        color("steelblue") flip(pad_h + cap_h) cap(fire ? fire_a : 0);
    }
    color("orange") translate([0, 0, max(0, lift - stroke)]) flip(pad_h - head_room) pillar(1);
}

if (part == "base") base();
else if (part == "cap") cap();
else if (part == "pillars") for (n = [0:2]) translate([18*n, 0, 0]) pillar(n);
else if (part == "assembled") assembled();
else if (part == "section") difference() {
    assembled();
    translate([-100, -200, -100]) cube(200);
}
else {
    base();
    translate([2*body_r + 13, 0, 0]) cap();
    translate([0, -body_r - 12, 0]) pillar(1);
}
