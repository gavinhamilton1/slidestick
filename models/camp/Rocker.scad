// SPDX-FileCopyrightText: 2026 Gavin Hamilton
// SPDX-License-Identifier: CC-BY-4.0
//
// The rocker, for Boot Camp. It is a joystick in one piece, printed upside down in conductive PLA with no supports.
//
// It stands on a shallow dome. Push the ball any way and the dome rolls, so the spot where it meets the glass moves
// that way too, and the screen sees one finger sliding. Past the end of the dome there is a short slope that lies flat
// on the glass, which is where it stops. It stands itself up again when you let go.
//
// Drawn standing up: z is up from the screen.

part = "print"; // print, or test for only the base on a short stick, or level and tilted to see it standing on the screen

curve    = 60;  // radius of the dome. More makes a bigger touch, and moves it further for the same tilt
tilt     = 16;  // degrees, to where it stops
stop     = 3;   // how long the slope at the end is
edge_r   = 2;   // rounds off the rim, so that there is nothing sharp on the glass
rim      = 7;   // how high up the base is at its widest
stick_d  = 16;
ball_d   = 30;
ball_z   = 48;  // the middle of the ball
flat_d   = 21;  // on top of the ball, which is what it prints on
test_z   = 32;  // how tall the test is
$fn      = 120;

// Below the middle of the curve, pressing down on the ball helps it to stand up. Above that, it would fall over.
assert(ball_z < curve - 5, "The ball is too high, so pressing on it would tip the rocker over");

ball_r = ball_d/2;
drop   = sqrt(ball_r*ball_r - flat_d*flat_d/4);
tall   = ball_z + drop;
end    = [curve*sin(tilt) + stop*cos(tilt), curve*(1 - cos(tilt)) + stop*sin(tilt)]; // of the slope
wide   = end[0] + edge_r*(1 - sin(tilt)); // the radius of the base
flare  = wide - stick_d/2;                // 45 degrees, so that it prints

echo(roll = curve*tilt*PI/180, across = 2*wide, tall = tall);

module base() rotate_extrude() polygon(concat(
    [for (a = [0:0.5:tilt]) [curve*sin(a), curve*(1 - cos(a))]],
    [for (a = [tilt:4:90]) end + edge_r*[sin(a) - sin(tilt), cos(tilt) - cos(a)]],
    [[wide, rim], [stick_d/2, rim + flare], [0, rim + flare]]
));

// It starts inside the base, so that nothing shows through the dome
module stick(top) translate([0, 0, rim]) cylinder(d = stick_d, h = top - rim);

module rocker() {
    base();
    stick(ball_z);
    translate([0, 0, ball_z]) intersection() { sphere(r = ball_r); translate([-50, -50, -50]) cube([100, 100, 50 + drop]); }
    // A cone under the ball, so that there isn't a thin neck
    translate([0, 0, ball_z - ball_r - 5]) cylinder(d1 = stick_d, d2 = stick_d + 3, h = 9);
}

if (part == "print") translate([0, 0, tall]) rotate([180, 0, 0]) rocker();
else if (part == "test") translate([0, 0, test_z]) rotate([180, 0, 0]) { base(); stick(test_z); }
else color("#6b7a3a") if (part == "tilted") translate([curve*tilt*PI/180, 0, curve]) rotate([0, tilt, 0]) translate([0, 0, -curve]) rocker(); else rocker();
