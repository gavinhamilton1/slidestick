// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// The rocker, for Boot Camp. It is one piece, printed on its side in conductive PLA with no supports.
//
// It stands on four pads. Roll it forward or back and it tips over the ridge in the middle of two of them, which stay
// down, until a single pad lands beyond them. So the screen sees a rectangle when it is level, and a triangle that
// points the way it has been rolled.
//
// Drawn the way up it prints: x is front to back, y is up from the screen and z is side to side.

part = "print"; // print, or level, forward and back to see it standing on the screen

w       = 37.5; // side to side. The pads are at the edges, so their middles are 27 apart
ridge   = 10;   // from the middle to the ridge that it rolls over
roll    = 15;   // degrees
reach   = 20;   // from the ridge to the middle of the single pad
pad_l   = 10;   // front to back
pad_w   = 10.5;
pad_h   = 2.5;  // how far the pads stick out
tall    = 52;   // A tall handle tips when you push it. A low one would slide instead
stem    = 15;
head    = 22;
edge    = 0.6;  // taken off the corners, so that the first layer doesn't stick out
$fn     = 64;

// It tips instead of sliding when the hand is higher than ridge / friction, and PLA on glass is about 0.25.
assert(tall > ridge/0.25, "The handle is too low, so it would slide when you try to roll it");
assert(w - pad_w == 27, "The pads have to be 27 apart, the same as pairMm in src/camp/config.ts");

out = reach + pad_l/2;
// A place on the slope in front, d from the ridge and h in from its surface
function on_slope(d, h) = [ridge + d*cos(roll) - h*sin(roll), d*sin(roll) + h*cos(roll)];
in_ridge = pad_h*tan(roll/2);

module both() { children(); mirror([1, 0]) children(); }

module side_view() offset(r = -4) offset(r = 4) offset(r = 1.2) offset(delta = -1.2) {
    both() polygon([[0, pad_h], [ridge - in_ridge, pad_h], on_slope(out, pad_h), on_slope(out, 9), [ridge, 15], [0, 15]]);
    translate([-stem/2, pad_h]) square([stem, tall - head/2]);
    hull() for (s = [-1, 1]) translate([s*(head/2 - 7), tall - 7]) circle(7);
}

// A pad between two places on the surface, with a slope under it so that it prints without supports
module pad(a, b, z, inside) {
    n = [-(b - a).y, (b - a).x]/norm(b - a);
    translate([0, 0, z]) linear_extrude(pad_w) polygon([a, b, b + n*(pad_h + 1.5), a + n*(pad_h + 1.5)]);
    if (z > 0) hull() {
        translate([0, 0, z]) linear_extrude(0.01) polygon([a, b, b + n*(pad_h + 1.5), a + n*(pad_h + 1.5)]);
        translate([0, 0, z - pad_h]) linear_extrude(0.01) polygon([a + n*pad_h, b + n*pad_h, b + n*(pad_h + 1.5), a + n*(pad_h + 1.5)]);
    }
}

module rocker() {
    steps = 3;
    for (i = [0:steps - 1]) for (top = [0, 1]) translate([0, 0, top ? w - (i + 1)*edge/steps : i*edge/steps]) linear_extrude(edge/steps + 0.001) offset(delta = -edge + i*edge/steps) side_view();
    translate([0, 0, edge]) linear_extrude(w - 2*edge) side_view();
    for (m = [0, 1]) mirror([m, 0, 0]) {
        for (z = [0, w - pad_w]) {
            pad([ridge - pad_l/2, 0], [ridge, 0], z);
            pad(on_slope(0, 0), on_slope(pad_l/2, 0), z);
        }
        pad(on_slope(reach - pad_l/2, 0), on_slope(out, 0), (w - pad_w)/2);
    }
}

module standing(way = 0) translate([0, way*ridge, 0]) rotate([-way*roll, 0, 0]) translate([0, -way*ridge, 0]) rotate([90, 0, 90]) translate([0, 0, -w/2]) rocker();

if (part == "print") rocker();
else color("#6b7a3a") standing(part == "forward" ? 1 : part == "back" ? -1 : 0);
