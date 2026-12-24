// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// The rocker, for Boot Camp. It is a joystick in one piece, printed upside down in conductive PLA with no supports.
//
// It stands on four pads in a square. Push the ball forward, back, left or right and it tips over that edge of the
// square, until a single pad lands beyond it. The two pads on the edge stay down. So the screen sees a square when it
// is level, and a triangle that points the way it has been tilted. It stands itself up again when you let go.
//
// Drawn standing up: x is left to right, y is front to back and z is up from the screen.

part = "print"; // print, or level, forward, back, left and right to see it standing on the screen

edge     = 15;  // from the middle to the edges that it tips over
tilt     = 17;  // degrees
reach    = 15;  // from an edge to the middle of the single pad, along the slope
corner   = 8;   // how far each corner pad comes in from the edges
outside  = 5;   // and how far it carries on past them, up the slope
single_d = 9;
pad_h    = 2.5; // how far the pads stick out
rim      = 11;  // how high up the base is at its widest
flare    = 28;  // the slope from there up to the stick, which is 45 degrees so that it prints
stick_d  = 16;
ball_d   = 30;
flat_d   = 21;  // on top of the ball, which is what it prints on
tall     = 76;
$fn      = 72;

// It tips instead of sliding when it is pushed higher up than edge / friction, and PLA on glass is about 0.25.
assert(tall - ball_d/2 >= edge/0.25, "The ball is too low, so it would slide when you try to tilt it");
assert(2*edge - corner == 22, "The pads have to be 22 apart, the same as pairMm in src/camp/config.ts");

arm = edge + reach*cos(tilt); // from the middle to the single pad, seen from above
ball_r = ball_d/2;
drop = sqrt(ball_r*ball_r - flat_d*flat_d/4);

// Everything above the flat bottom and its four slopes
module above(up = 0) translate([0, 0, up]) hull() {
    translate([-edge, -edge, 0]) cube([2*edge, 2*edge, 0.001]);
    s = edge + 60/tan(tilt);
    translate([-s, -s, 60]) cube([2*s, 2*s, 0.001]);
}

// A diamond that points the four ways that it tilts
module diamond() hull() for (a = [0:90:270]) rotate(a) translate([arm, 0]) circle(6);

module pads() for (a = [0:90:270]) rotate(a) {
    translate([arm, 0]) circle(d = single_d);
    intersection() {
        translate([edge - corner, edge - corner]) square(corner + outside);
        rotate(45) translate([0, -50]) square([sqrt(2)*(edge + outside/2), 100]);
    }
}

module rocker() {
    intersection() {
        above(pad_h);
        union() {
            linear_extrude(rim) diamond();
            hull() {
                translate([0, 0, rim - 0.01]) linear_extrude(0.01) diamond();
                translate([0, 0, rim + flare]) cylinder(d = stick_d, h = 0.01);
            }
            cylinder(d = stick_d, h = tall - ball_r);
        }
    }
    translate([0, 0, tall - drop]) intersection() { sphere(r = ball_r); translate([-50, -50, -50]) cube([100, 100, 50 + drop]); }
    // A cone under the ball, so that there isn't a thin neck
    translate([0, 0, tall - drop - ball_r - 5]) cylinder(d1 = stick_d, d2 = stick_d + 3, h = 9);
    difference() {
        intersection() { above(); linear_extrude(20) pads(); }
        above(pad_h + 1);
    }
}

module standing(x = 0, y = 0) translate([x*edge, y*edge, 0]) rotate([-y*tilt, x*tilt, 0]) translate([-x*edge, -y*edge, 0]) rocker();

if (part == "print") translate([0, 0, tall]) rotate([180, 0, 0]) rocker();
else color("#6b7a3a") standing(part == "right" ? 1 : part == "left" ? -1 : 0, part == "forward" ? 1 : part == "back" ? -1 : 0);
