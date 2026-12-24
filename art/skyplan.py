"""The ground plan of the palace isle, in metres round its middle: x east, z south, heights above the front court.

The game has the same plan in src/world/skyland.ts: keep the two in step.
"""
import math

R = 200.0
# The four courts: height, half width, back and front.
COURTS = ((0.0, 60.0, 116.0, 172.0), (18.0, 90.0, 68.0, 116.0), (42.0, 100.0, -42.0, 68.0), (72.0, 62.0, -128.0, -42.0))
SLOPE = ((-215.0, 71.0), (-170.0, 73.0), (-128.0, 67.0), (-42.0, 37.0), (68.0, 13.5), (116.0, -0.3), (176.0, -0.3), (215.0, -3.0))


def smooth(a, b, v):
    t = min(1.0, max(0.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def edge(a):
    """How far out the rim lies at an angle, counted from +x towards +z."""
    k = 1 + 0.035 * math.sin(3 * a + 0.6) + 0.028 * math.sin(5 * a + 2.2) + 0.016 * math.sin(11 * a + 1.0)
    return R / math.hypot(math.cos(a) / 0.88, math.sin(a)) * k


def hillside(z):
    for (a, p), (b, q) in zip(SLOPE, SLOPE[1:]):
        if z <= b:
            return p + (q - p) * min(1.0, max(0.0, (z - a) / (b - a)))
    return SLOPE[-1][1]


def ground(x, z):
    half = 62.0 if z > 116 or z < -42 else 92.0 if z > 68 else 102.0
    wild = smooth(0, 26, abs(x) - half) if -132 < z < 176 else 1.0
    y = hillside(z) + wild * (2.4 * math.sin(x * 0.047 + 1.3) * math.sin(z * 0.041 + 0.4) + 1.2 * math.sin(x * 0.11 + z * 0.07))
    return y - 7 * smooth(0.9, 1.0, math.hypot(x, z) / edge(math.atan2(z, x))) ** 2
