// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// The Slidestick, a capacitive game piece: move, twist, lift and trigger
// Print everything in conductive PLA. Two parts, no supports, as laid out in "plate":
//   base : pads UP, spiral spring for the centre (lift) pad built in
//   cap  : top face DOWN, trigger lever and its hinge built in
// Assembly: flip the base over onto the cap. The trigger foot goes through the nose hole,
// the post goes into the centre plunger, and the keys go into the slots.
//
// Pads: TAIL, LEFT, RIGHT rigid; LIFT sprung down at the centre; FIRE under the nose.
// Press the ringed button in the middle of the top: the lever hinges at the tail and
// puts the FIRE foot on the glass. Let go and it springs back up.

/* [View] */
part    = "plate"; // [plate, base, cap, assembled, section]
fire    = false;   // assembled/section views: trigger pressed

/* [Piece] */
// Games can tell pieces apart by where the outer pads are. 1 is the Slidestick. The others
// have that many dots on the button, need join = "clips" and can share its cap.
piece   = 1;       // [1, 2, 3]

/* [Contact pads] */
pad_d        = 8;     // contact diameter
outer_pad_r  = 13;    // TAIL pad, behind centre; sets the piece width
side_x       = 4.4;   // LEFT and RIGHT pads: forward of centre
side_y       = 13.1;   // and out to each side; uneven triangle so heading is unique
edge         = 1;     // body beyond the outer pads
standoff     = 4;     // gap between the body and the glass
pad_chamfer  = 0.4;

/* [Spring] */
travel       = 2.5;   // how far the centre pad protrudes when off the glass
spring_t     = 0.42;  // thickness (force ~ t^3). At 0.08 layers this prints as 0.40 or 0.44.
                      // Much over 0.5 can lift the outer pads, because the piece is so light
arm_w        = 2.4;   // leg width
arm_gap      = 0.6;   // gap between legs
arms         = 3;
ring_in_r    = 13.2;  // inside radius of the spring rim

/* [Centre pad] */
centre       = "spiral"; // [spiral, foil, hinge]
// "foil" is an untested alternative: kitchen foil between the two parts carries the signal,
// so the legs only have to be a spring. Crumple the foil, smooth it out gently and then cut
// it round the template, because crumpling shrinks it. Glue its middle to the back of the pad or pin it with a peg.
foil_d       = 28;    // fits inside the keys, and is clamped around its edge
foil_tab_r   = 17;    // three tabs reach further out, between the keys, for a better contact
foil_room    = 0.5;   // extra depth in the cap, so the button clears the foil and the peg
foil_peg     = false; // pin the foil with a printed peg instead of glue
peg_d        = 5;     // hole in the back of the centre pad
peg_h        = 4;     // length of the peg
peg_taper    = 0.3;   // how much narrower the tip is
peg_fits     = [-0.15, -0.3, -0.45]; // one peg of each size, to suit the foil: this is added
                      // to peg_d. The notches in the rim count up as the pegs get smaller
peg_rim_d    = 10;    // thin rim: holds the peg to the bed, then clamps the foil to the pad
peg_rim_h    = 0.24;  // keep it thin, as the button passes just above it
// "hinge" is an untested alternative: a solid pad on one short, wide hinge, so the
// signal has a much shorter path than through the spiral legs. It needs no post.
tongue_t     = 0.32;  // hinge thickness (force ~ t^3). Keep the push under the weight of
                      // the piece, or it lifts itself as you let go
tongue_w     = 8;     // hinge width
tongue_l     = 9;     // hinge length
tongue_drop  = 1.2;    // how far the middle of the pad protrudes when off the glass
tongue_arm   = 3;     // thickness of the stiff part
tongue_ramp  = 0.8;   // the hinge thickens over this length at each end, so it has no sharp corner
tongue_gap   = 0.6;   // gap between the arm and the frame and strap that protect it
tongue_lip   = 7.2;   // how far the arm reaches past the pad, to be caught by the strap
tongue_bevel = 2;     // lower edge of the stiff part, cut back to clear the button
tongue_dir   = 127.5; // direction of the hinge, between two outer pads

/* [Body] */
ring_h       = 3;     // thickness of the rigid rim
cap_top      = 5;       // solid top; its weight keeps the outer pads down
pocket_extra = 1.9; // room for the lever to move down
edge_r       = 2;     // rounding of the cap's top edges, including beside the button
tip_r        = 2;     // rounding of the two points beside the nose

/* [Trigger] */
fire_travel  = 2.5;   // height of the FIRE foot above the glass when not pressed
hinge_t      = 0.6;   // press force ~ t^3: 0.45 is about 2.4x lighter, 0.75 about 2x heavier
hinge_w      = 8;
fire_x       = 18.5;  // foot centre at rest
fire_d       = 6.5;
lever_gap    = 0.6;   // gap around the lever
button_r     = 7;
button_edge  = 1.2;   // rounding of the lever's own top edges

/* [Centre post: second signal path into the plunger] */
post_d       = 4.4;   // 0 = no post and a solid plunger
post_gap     = 0.7;   // radial gap; raise if the plunger sticks

/* [Keys: how the parts join] */
key_w        = 2.6;   // radial width
key_arc      = 52;    // degrees, rear keys
key_arc_f    = 12;    // degrees, front keys
key_fit      = 0.15;  // clearance per side; raise if tight, lower if loose
join         = "keys"; // [keys, clips]
// "clips" is an untested alternative that snaps together without glue. Solid hooks on the cap
// catch on thin strips in the edge of the base. The strips print flat, so they bend along
// the layers and not across them, and every catch is at 45 degrees, so it needs no supports.
clip_t       = 0.95;  // thickness of the strips (force ~ t^3)
clip_catch   = 0.5;   // how far the hooks reach over the strips; lower if a strip snaps
clip_preload = 0.1;   // how hard the closed clips pull the two parts together
clip_gap     = 0.6;   // slit that frees each strip

/* [Hidden] */
$fn      = 96;
eps      = 0.01;
hub_r    = pad_d / 2;
body_d   = 2 * (outer_pad_r + pad_d/2 + edge);
key_r    = (ring_in_r + body_d/2) / 2;
key_h    = ring_h - 0.5;
pocket_h = travel + pocket_extra + (centre == "foil" ? foil_room : 0);
cap_h    = cap_top + pocket_h;
pad_h    = ring_h + standoff;
stem_h   = pad_h + travel;
tip      = 1.6;                              // solid plastic behind the centre contact
bore_d   = post_d + 2*post_gap;
nose_x   = 18.15;                           // centre of the rounded nose
nose_r   = 5.35;
pivot_x  = -10.35;                          // middle of the hinge
fire_a   = asin(fire_travel / (fire_x - pivot_x)); // lever angle when fired
nose_gap = 3.4;                             // lever bottoms out on the base just after contact
glass_z  = cap_h + pad_h;                   // glass height in cap print coordinates
post_h   = pocket_extra + stem_h - tip - 2; // leaves room for the lever to move down
arm_sweep = (ring_in_r - hub_r + 1) * 360 / (arms * (arm_w + arm_gap));
steps    = 120;

// Angle the hinge bends through when the pad is pushed up level with the others.
// The line it turns about, from the centre: a strip loaded at the pad, not a simple pivot.
tongue_r0 = ring_in_r - tongue_l;
tongue_p  = 2/3 * (pow(ring_in_r, 3) - pow(tongue_r0, 3)) / (pow(ring_in_r, 2) - pow(tongue_r0, 2));
tongue_z  = pad_h - tongue_t/2;
tongue_a  = asin((tongue_drop + tongue_z) / norm([tongue_p, tongue_z])) - atan2(tongue_z, tongue_p);

assert(stem_h - peg_h - 0.4 - peg_d/2 >= tip, "Peg hole too close to the contact: reduce peg_h or peg_d");
assert(foil_d/2 < key_r - key_w/2, "Foil reaches the keys: reduce foil_d");
assert(post_d == 0 || (pad_d - bore_d)/2 >= 1, "Plunger wall under 1 mm: reduce post_d");
side_r   = norm([side_x, side_y]);
side_a   = atan2(side_y, side_x);
function lean(r) = max(0, ring_in_r + pad_d/2 - r);  // how far an outer pad leans in
lean_z0  = 1;
lean_z1  = pad_h - 0.8;
assert(side_r + pad_d/2 <= body_d/2, "Side pads overhang the body");
assert(lean(min(outer_pad_r, side_r)) <= lean_z1 - lean_z0, "Outer pads lean past 45 degrees: raise standoff or outer_pad_r");
assert(key_r - key_w/2 - key_fit - ring_in_r >= 0.6, "Slots too close to the spring: reduce key_w");

// ---------- helpers ----------
module body_2d() hull() {
    circle(d = body_d);
    translate([nose_x, 0]) circle(r = nose_r);
}

// curved key or its slot, midway between the pads; grow = clearance per side
module keys_2d(grow = 0) offset(r = grow) {
    for (a = [1, -1]) rotate(a*127.5) hull_arc(key_r, key_w, key_arc);
    for (a = [1, -1]) rotate(a*39)    hull_arc(key_r, key_w, key_arc_f);
}
module hull_arc(r, w, arc) for (j = [0:11]) hull() {
    rotate(-arc/2 + arc*j/12)     translate([r, 0]) circle(d = w, $fn = 32);
    rotate(-arc/2 + arc*(j+1)/12) translate([r, 0]) circle(d = w, $fn = 32);
}

module pad(h) {
    cylinder(d = pad_d, h = h - pad_chamfer);
    translate([0, 0, h - pad_chamfer - eps])
        cylinder(d1 = pad_d, d2 = pad_d - 2*pad_chamfer, h = pad_chamfer + eps);
}

// hole from z=0 up, with a bed-side lead-in that absorbs first-layer squish
module hole(d, h, lead) {
    translate([0, 0, -1]) cylinder(d = d, h = h + 1);
    translate([0, 0, -eps]) cylinder(d1 = d + 2*lead, d2 = d, h = lead);
}

// Extrude with the bed-side edge rounded. It starts at 45 degrees, where a true
// round would overhang too far to print without supports.
function inset(z, r) = z < r*(1 - cos(45)) ? r*(2 - sqrt(2)) - z : r - sqrt(r*r - pow(r - z, 2));
module rounded_extrude(h, r, step = 0.08) {
    n = ceil(r / step);
    for (i = [0:n-1]) translate([0, 0, i*r/n]) linear_extrude(r/n + eps)
        offset(delta = -inset((i + 0.5)*r/n, r)) children();
    translate([0, 0, r]) linear_extrude(h - r) children();
}

// ---------- clips ----------
// Angles for one side, mirrored for the other: [key, hook, cut that frees the strip, slit]
clips = [[[115, 155], [117.5, 127], [114.5, 116.8], [115, 155]],
         [[43, 52],   [44, 50],     [50.2, 52.5],   [19.5, 51]]];
clip_p  = clip_catch + key_fit;                    // hook, measured from the face of its key
clip_z  = ring_h - clip_catch - key_fit - clip_preload; // where the hook starts to widen
clip_dz = 0.08;

module sector(a) polygon([[0, 0], for (i = [0:4]) 40*[cos(a[0] + i*(a[1]-a[0])/4), sin(a[0] + i*(a[1]-a[0])/4)]]);
// strip of the body's outline, between two depths in from its edge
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
    // underside, 45 degrees
    n = ceil(clip_p / clip_dz);
    for (i = [0:n-1]) translate([0, 0, clip_z + i*clip_p/n])
        linear_extrude(clip_p/n + eps) clip_hook_2d((i + 0.5)*clip_p/n);
    translate([0, 0, clip_z + clip_p]) linear_extrude(0.16) { clip_keys_2d(); clip_hook_2d(clip_p); }
    // lead-in, which pushes the strip aside as the parts close
    lead = clip_p + 0.3;
    m = ceil(lead / clip_dz);
    for (i = [0:m-1]) translate([0, 0, clip_z + clip_p + 0.16 - eps + i*lead/m])
        linear_extrude(lead/m + eps) clip_hook_2d(clip_p - (i + 0.5)*lead/m);
}
module clip_slots() {
    translate([0, 0, -1]) linear_extrude(ring_h + 2) {
        clip_keys_2d(key_fit);
        for (c = clips) both_sides() {
            offset(r = 0.25) offset(delta = -0.25) band(clip_t, clip_t + clip_gap, c[3]);
            band(-1, clip_t + 0.4, c[2]);
        }
    }
    // lead-in on the bed side
    translate([0, 0, -1]) linear_extrude(1.3) clip_keys_2d(key_fit + 0.2);
    // the edge that the hooks catch on
    n = ceil(clip_catch / clip_dz);
    for (i = [0:n]) translate([0, 0, ring_h - clip_catch + i*clip_catch/n])
        linear_extrude(clip_catch/n + eps) for (c = clips) both_sides()
            band(clip_t - min(i + 0.5, n)*clip_catch/n, clip_t + 0.4, [c[1][0] - 1.2, c[1][1] + 1.2]);
}

// ---------- spring ----------
function spiral(s) = let (r = hub_r - 0.5 + s*(ring_in_r - hub_r + 1), a = s*arm_sweep)
    [r*cos(a), r*sin(a)];

module arm_2d()
    for (i = [0:steps-1]) hull() {
        translate(spiral(i/steps))     circle(d = arm_w, $fn = 32);
        translate(spiral((i+1)/steps)) circle(d = arm_w, $fn = 32);
    }

module spring_2d()
    offset(r = -0.2) offset(r = 0.2) {
        intersection() {
            for (i = [0:arms-1]) rotate(i*360/arms) arm_2d();
            circle(d = body_d - 1);
        }
        circle(r = hub_r);
        difference() { body_2d(); circle(r = ring_in_r); }
    }

// ---------- parts ----------
// outer pad: foot on the rim, leaning in over the spring to the contact position
module leaning_pad(r) {
    lean = lean(r);
    intersection() {
        union() {
            hull() {
                translate([lean, 0, lean_z0]) cylinder(d = pad_d, h = eps);
                translate([0, 0, lean_z1])    cylinder(d = pad_d, h = eps);
            }
            translate([lean, 0, 0]) cylinder(d = pad_d, h = lean_z0 + eps);
        }
        translate([-r, 0, 0]) cylinder(d = body_d, h = pad_h);
    }
    translate([0, 0, lean_z1]) pad(pad_h - lean_z1);
}

// ---------- hinged centre pad ----------
// a = 0 as printed, a = tongue_a with the pad flat on the glass
module tongue(a = 0) rotate(tongue_dir) {
    translate([tongue_r0 - eps, -tongue_w/2, 0]) cube([tongue_l + 1, tongue_w, tongue_t]);
    // thicker at the rim, and at the arm below
    tongue_ramp(ring_in_r + 0.5, ring_in_r - tongue_ramp);
    translate([tongue_p, 0, tongue_t/2]) rotate([0, -a, 0]) translate([-tongue_p, 0, -tongue_t/2]) {
        tongue_ramp(tongue_r0 - 0.5, tongue_r0 + tongue_ramp);
        // stiff arm, with its lower edges cut back to clear the lever
        hull() for (z = [[0, tongue_bevel], [tongue_bevel, 0]]) translate([0, 0, z[0]]) linear_extrude(tongue_arm - z[0])
            offset(delta = -z[1]) tongue_2d();
        translate([tongue_r0 - 2, -tongue_w/2, 0]) cube([2, tongue_w, tongue_arm]);
        // the pad leans as printed, so that it is upright and flat when on the glass
        intersection() {
            translate([tongue_p, 0, tongue_t/2]) rotate([0, tongue_a, 0]) translate([-tongue_p, 0, -tongue_t/2])
                translate([0, 0, -5]) pad(pad_h + 5);
            translate([-20, -20, 1]) cube(40);
        }
    }
}
module tongue_ramp(thick, thin) hull() {
    translate([thick, 0, 0.5])      cube([eps, tongue_w, 1], center = true);
    translate([thin, 0, tongue_t/2]) cube([eps, tongue_w, tongue_t], center = true);
}
module tongue_2d() hull() {
    circle(r = hub_r + 0.3);
    translate([tongue_r0 - 1, -tongue_w/2]) square([1, tongue_w]);
    translate([-tongue_lip, -hub_r]) square([1, 2*hub_r]);
}
// Fills the middle around the arm, so that knocks push on this and not on the hinge.
// The strap over the arm's lip stops it dropping further than it needs to.
module tongue_guard() rotate(tongue_dir) {
    wide = hub_r + 0.3 + tongue_gap;
    linear_extrude(ring_h) difference() {
        circle(r = ring_in_r + 0.1);
        offset(r = tongue_gap) tongue_2d();
        translate([0, -tongue_w/2 - tongue_gap]) square([ring_in_r + 1, tongue_w + 2*tongue_gap]);
    }
    translate([-tongue_lip - 0.2, 0, 0]) {
        for (y = [-wide - 2, wide]) translate([0, y, 0]) cube([2, 2, tongue_arm + tongue_gap + 1.6]);
        translate([0, -wide - 1, tongue_arm + tongue_gap]) cube([2, 2*wide + 2, 1.6]);
    }
}

// Contact positions and the angle of each foot, which keeps clear of the clips. These must
// match src/piece/profiles.ts. Piece 3 is the mirror image of piece 2.
set_pads = [[[-13, 0.9], 176], [[6.6, -12.35], -74], [[-1.1, 12.45], 95]];
foot_r   = ring_in_r + pad_d/2;
assert(piece == 1 || join == "clips", "Pieces 2 and 3 need join = clips, as the pads would cover the keys");

module set_pad(at, a) {
    foot = foot_r*[cos(a), sin(a)];
    assert(norm(at - foot) <= lean_z1 - lean_z0, "Pad leans past 45 degrees");
    intersection() {
        union() {
            hull() {
                translate([foot.x, foot.y, lean_z0]) cylinder(d = pad_d, h = eps);
                translate([at.x, at.y, lean_z1])     cylinder(d = pad_d, h = eps);
            }
            translate([foot.x, foot.y, 0]) cylinder(d = pad_d, h = lean_z0 + eps);
        }
        cylinder(d = body_d, h = pad_h);
    }
    translate([at.x, at.y, lean_z1]) pad(pad_h - lean_z1);
}

module outer_pads() if (piece == 1) slidestick_pads();
    else mirror([0, piece == 3 ? 1 : 0]) for (p = set_pads) set_pad(p[0], p[1]);

module slidestick_pads() for (p = [[180, outer_pad_r], [side_a, side_r], [-side_a, side_r]])
    rotate(p[0]) translate([p[1], 0]) leaning_pad(p[1]);

module base(tongue_angle = 0) {
    difference() {
        union() {
            if (centre == "hinge") { tongue(tongue_angle); tongue_guard(); }
            else linear_extrude(spring_t) spring_2d();
            difference() {
                linear_extrude(ring_h) body_2d();
                translate([0, 0, -1]) cylinder(r = ring_in_r, h = ring_h + 2);
            }
            if (centre != "hinge") pad(stem_h);
            outer_pads();
        }
        if (has_post) hole(bore_d, stem_h - tip, 0.3);
        if (centre == "foil" && foil_peg) {
            hole(peg_d, peg_h + 0.4, 0.3);
            // pointed roof at 45 degrees, so the hole prints without supports
            translate([0, 0, peg_h + 0.4 - eps]) cylinder(d1 = peg_d, d2 = 0, h = peg_d/2);
        }
        // hole for the FIRE foot, long enough for its arc
        translate([0, 0, -1]) linear_extrude(ring_h + 2) hull()
            for (x = [fire_x - 0.75, fire_x + 0.1]) translate([x, 0]) circle(d = fire_d + 0.9);
        // slots, with a small bed-side lead-in for first-layer squish
        if (join == "clips") clip_slots();
        else {
            translate([0, 0, -1]) linear_extrude(ring_h + 2) keys_2d(key_fit);
            translate([0, 0, -1]) linear_extrude(1.3) keys_2d(key_fit + 0.2);
        }
    }
}

// Printed on its rim, which stays on. The narrow end goes through the foil into the pad
// until the rim is flat against it.
module peg(n = 1) {
    d = peg_d + peg_fits[n];
    linear_extrude(peg_rim_h) difference() {
        circle(d = peg_rim_d);
        for (i = [0:n]) rotate(i*40) translate([peg_rim_d/2, 0]) circle(d = 1.6, $fn = 24);
    }
    cylinder(d1 = d, d2 = d - peg_taper, h = peg_rim_h + peg_h);
}
// The notches between the tabs leave room for the keys or clips, and for the trigger.
module foil_template() linear_extrude(1) offset(r = -0.8) offset(r = 1.6) offset(r = -0.8) {
    circle(d = foil_d);
    side = join == "clips" ? [58, 109] : [58, 93];
    intersection() {
        circle(r = foil_tab_r);
        union() { sector([163, 197]); both_sides() sector(side); }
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
module hinge_2d() translate([-ring_in_r - 1, -hinge_w/2]) square([ring_in_r + 1 - 6, hinge_w]);

// rotate the lever about its hinge, nose towards the glass
module swing(a) translate([pivot_x, 0, hinge_t/2]) rotate([0, -a, 0]) translate([-pivot_x, 0, -hinge_t/2]) children();

module lever() difference() {
    union() {
        rounded_extrude(cap_top, button_edge) lever_2d();
        linear_extrude(button_edge + 1) intersection() { // square where the hinge joins
            lever_2d();
            translate([-button_r, -hinge_w/2]) square([4, hinge_w]);
        }
        // deep nose block: carries the foot and acts as the press stop
        translate([0, 0, button_edge]) linear_extrude(cap_h - nose_gap - button_edge) intersection() {
            lever_2d();
            translate([ring_in_r + 0.9, -20]) square(40);
        }
        // foot, cut so its face is flat on the glass when pressed
        intersection() {
            translate([fire_x, 0, 0]) cylinder(d = fire_d, h = glass_z + 5);
            swing(-fire_a) translate([-50, -50, -50]) cube([100, 100, 50 + glass_z]);
        }
        // centre post, offset half of its sideways swing
        if (has_post) translate([post_shift, 0, cap_top - eps]) {
            cylinder(d = post_d, h = post_h - 0.5);
            translate([0, 0, post_h - 0.5 - eps]) cylinder(d1 = post_d, d2 = post_d - 1, h = 0.5);
        }
    }
    // button ring engraved in the top face
    translate([0, 0, -1]) linear_extrude(1.4) difference() { circle(r = 5.4); circle(r = 4.6); }
    if (piece > 1) translate([0, 0, -1]) linear_extrude(1.4)
        for (i = [0:piece-1]) translate([0, (i - (piece-1)/2) * 2.6]) circle(d = 1.6, $fn = 32);
}
post_shift = 0.45;
has_post = post_d > 0 && centre == "spiral";

// outline of the cap around the lever, with every outward point rounded off
module frame_2d() offset(r = tip_r) offset(r = -tip_r) difference() {
    body_2d();
    offset(r = lever_gap) lever_2d();
    translate([-ring_in_r, -hinge_w/2 - lever_gap]) square([ring_in_r - 6, hinge_w + 2*lever_gap]);
}

module frame() {
    difference() {
        union() {
            rounded_extrude(cap_h, edge_r) frame_2d();
            // keep the hinge's root square, so it stays firmly attached
            translate([-ring_in_r - 2.5, -hinge_w/2 - lever_gap, 0]) cube([2.5, hinge_w + 2*lever_gap, edge_r + 1]);
        }
        translate([0, 0, cap_top]) cylinder(r = ring_in_r, h = pocket_h + 1);
    }
    translate([0, 0, cap_h - eps]) if (join == "clips") clip_hooks(); else {
        linear_extrude(key_h - 0.4) keys_2d();
        linear_extrude(key_h) keys_2d(-0.3);
    }
}

module cap(a = 0) {
    frame();
    linear_extrude(hinge_t) hinge_2d();
    swing(a) lever();
}

// in use, pads down, outer pads at z = 0
module flip(z) translate([0, 0, z]) rotate([180, 0, 0]) children();

module assembled() {
    color("dimgray") flip(pad_h) base(tongue_a);
    color("steelblue") flip(pad_h + cap_h) cap(fire ? fire_a : 0);
}

if (part == "base") base();
else if (part == "cap") cap();
else if (part == "assembled") assembled();
else if (part == "section") difference() {
    assembled();
    translate([-100, -200, -100]) cube(200);
}
else {
    base();
    translate([body_d + 11, 0, 0]) cap();
    if (centre == "foil") {
        if (foil_peg) for (n = [0:2]) translate([-24 + 12*n, -body_d/2 - 8, 0]) peg(n);
        translate([body_d/2 + 9, -body_d/2 - foil_tab_r - 3, 0]) foil_template();
    }
}
