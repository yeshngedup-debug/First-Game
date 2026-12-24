"""Bodies for the demons of art/demons.py: muscles, hands, feet and faces that can be stretched into anybody.

A `Figure` is drawn two metres tall and upright, then bent and scaled: `hunch` leans the back, `wide` spreads the shoulders,
`arms`, `chest`, `legs` and `belly` say how heavy each part is. Muscles are laid along the bones one by one.
"""
import math

import numpy as np

from flesh import Chain, Clay, Egg, arr, unit


def rot(p, o, a):
    """Turns a place about a sideways axis through o: a positive angle bows forwards."""
    y, z = p[1] - o[1], p[2] - o[2]
    c, s = math.cos(a), math.sin(a)
    return arr(p[0], o[1] + y * c - z * s, o[2] + y * s + z * c)


def ease(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Figure:
    def __init__(self, S=1., hunch=(0., 0.), wide=1., upper=.33, fore=.29, leg=1., spread=.62, bend=.25, arms=1., chest=1., legs=1., neck=1., belly=0., head=1., nod=0., jut=0., stance=1., hands=1., crouch=0.):
        self.__dict__.update({k: v for k, v in locals().items() if k != 'self'})
        self.up = .98 * (leg - 1)
        self.o1, self.o2 = arr(0, 1.16, -.01), rot(arr(0, 1.36, -.02), (0, 1.16, -.01), hunch[0])
        J = self.J = {}
        for n, p in dict(hips=(0, 1.02, 0), spine=(0, 1.16, -.01), chest=(0, 1.36, -.02), neck=(0, 1.64, -.01), clavL=(.04, 1.58, 0), uArmL=(.24, 1.58, -.02)).items():
            J[n] = self.T(*p)
        a = unit(arr(math.sin(spread), -math.cos(spread), .03))
        J['fArmL'] = J['uArmL'] + a * upper * S
        b = unit(arr(math.sin(spread - .04), -math.cos(spread - .04), math.tan(bend)))
        J['handL'] = J['fArmL'] + b * fore * S
        s = stance
        J['thighL'] = arr(.112, .98 + self.up, 0) * S
        J['shinL'] = arr(.112 + .045 * s, .535 * leg, .03 + crouch * .5) * S
        J['footL'] = arr(.112 + .062 * s, .105, -.035) * S
        J['toeL'] = arr(.112 + .085 * s, .035, .10) * S
        J['head'] = J['neck'] + arr(0, .085, .035 + jut) * S
        self.HC = J['head'] + arr(0, .085, .03) * S * (.4 + .6 * head)
        # Another face on the same skull: turned by `yaw`, set off by `shift`, and drawn one half at a time.
        self.yaw, self.half, self.shift = 0., 1, arr(0, 0, 0)
        J['jaw'] = self.H(0, -.03, .0)
        self.root = 'hips'

    def T(self, x, y, z):
        """A place on the upright body, bent and scaled."""
        x = x * (1 + (self.wide - 1) * ease(1.08, 1.5, y))
        p = arr(x, y, z)
        if y > 1.0:
            p = rot(p, (0, 1.16, -.01), self.hunch[0] * ease(1.02, 1.30, y))
        if y > 1.2:
            p = rot(p, self.o2, self.hunch[1] * ease(1.25, 1.55, y))
        return (p + arr(0, self.up, 0)) * self.S

    def lean(self, y):
        return self.hunch[0] * ease(1.02, 1.30, y) + self.hunch[1] * ease(1.25, 1.55, y)

    def H(self, x, y, z):
        """A place on the head: from the middle of the skull, which is a quarter of a metre tall."""
        k = self.S * self.head
        c, s = math.cos(self.nod), math.sin(self.nod)
        x, y, z = x * self.half, y * c - z * s, y * s + z * c
        c, s = math.cos(self.yaw), math.sin(self.yaw)
        return self.HC + self.shift * k + arr(x * c + z * s, y, z * c - x * s) * k

    def limb(self, a, b, out=None):
        """A frame along a limb: (share along, metres out, metres forwards)."""
        A, B = self.J[a], self.J[b]
        d = unit(B - A)
        f = unit(arr(0, 0, 1) - d * d[2])
        o = np.cross(f, d)
        o = o if o[0] > 0 else -o
        f = f if f[2] > 0 else -f
        S = self.S
        return lambda t, x, z: A + (B - A) * t + o * x * S + f * z * S

    def bones(self, extra=()):
        J = self.J
        out = [('hips', None, J['hips']), ('spine', 'hips', J['spine']), ('chest', 'spine', J['chest']), ('neck', 'chest', J['neck']), ('head', 'neck', J['head']), ('jaw', 'head', J['jaw'])]
        m = lambda p: arr(-p[0], p[1], p[2])
        for s, f in (('L', lambda p: p), ('R', m)):
            for n, up in (('clav', 'chest'), ('uArm', 'clav'), ('fArm', 'uArm'), ('hand', 'fArm'), ('fing', 'hand'), ('thumb', 'hand'), ('thigh', 'hips'), ('shin', 'thigh'), ('foot', 'shin'), ('toe', 'foot')):
                if n + 'L' in J:
                    out.append((n + s, up if up in ('chest', 'hips') else up + s, f(J[n + 'L'])))
        return out + [(n, p, arr(*q)) for n, p, q in extra]

    # Trunk. ------------------------------------------------------------------------------------------
    def trunk(self, c: Clay, k=.018, kind='skin', cut=1.):
        S, T, B, W = self.S, self.T, self.chest, self.belly
        r = lambda *q: [x * S for x in q]
        turn = lambda y: (-self.lean(y) * -1, 0, 0)
        def egg(x, y, z, rx, ry, rz, bone, k=k, t=0., kd=kind):
            c.add(Egg(T(x, y, z), r(rx, ry, rz), (self.lean(y), 0, t)), bone, kd, k * S)
        def run(pts, rad, bone, k=k, flat=1., side=(0, 0, 1), kd=kind):
            c.add(Chain([T(*p) for p in pts], r(*rad), flat, side), bone, kd, k * S)
        egg(0, 1.40, -.02, .20 * B, .235, .138 * B, 'chest', .05)
        egg(0, 1.14, -.004 + W * .05, .150 + W * .11, .20, .110 + W * .13, 'spine', .06)
        egg(0, 1.00, -.01, .168 + W * .05, .115, .122 + W * .04, 'hips', .06)
        run([(0, 1.55, -.03), (.20, 1.56, -.03)], (.10 * B, .085), 'chest', .05)
        run([(0, 1.54, -.03), (0, 1.75, .01 + self.jut * .8)], (.088 * self.neck, .074 * self.neck), ['chest', 'neck'], .05)
        run([(.02, 1.575, .06), (.05 * self.neck, 1.67, .035 + self.jut * .5), (.066 * self.neck, 1.755, .0 + self.jut)], (.016, .019, .014), ['chest', 'neck'], .012)
        run([(.03, 1.745, -.05), (.10, 1.665, -.045), (.215, 1.605, -.035)], (.034, .056 * B, .036), ['neck', 'chest', 'clavL'], .025)
        # Breast: two fans that meet at the shoulder.
        run([(.034, 1.50, .092), (.10, 1.515, .098), (.172, 1.538, .066), (.225, 1.545, .03)], (.040 * B, .056 * B, .050 * B, .03), ['chest', 'chest', 'clavL'], .016)
        run([(.036, 1.435, .100 * B), (.105, 1.440, .108 * B), (.180, 1.495, .068), (.228, 1.53, .02)], (.044 * B, .064 * B, .048 * B, .028), ['chest', 'chest', 'clavL'], .014)
        run([(.20, 1.49, -.07), (.192 * B, 1.34, -.07 + W * .02), (.105 + W * .10, 1.13, -.075 + W * .04)], (.052 * B, .062 * B, .028 + W * .05), ['chest', 'chest', 'spine'], .02 + W * .03)
        if W > .3:
            run([(.13, 1.36, .02), (.16 + W * .06, 1.20, .02), (.13 + W * .04, 1.03, .01)], (.10, .10 + W * .03, .08), ['chest', 'spine', 'hips'], .06)
        egg(.118, 1.475, -.112, .078, .090, .040 * B, 'chest', .016, .25)
        egg(.075, 1.36, -.115, .060, .080, .030, 'chest', .02, -.2)
        run([(.034, 1.56, -.120), (.040, 1.28, -.112), (.042, 1.03, -.112)], (.026, .034, .032), ['chest', 'spine', 'hips'], .014)
        egg(.086, .965, -.086, .088, .098, .078, 'hips', .02)
        lean = 1 - min(1, W * 1.1)
        for i in range(4):
            y = 1.385 - i * .046
            run([(.140 * B, y - .012, .085 * B), (.178 * B, y + .012, .045), (.196 * B, y + .034, -.01)], (.012, .019, .010), 'chest', .010)
        if lean > .15:
            for i, y in enumerate((1.318, 1.245, 1.172)):
                egg(.045, y, .098 - .004 * i + W * .12, .043, .037, .024 * lean + .004, 'spine', .008)
            egg(.036, 1.075, .092 + W * .1, .042, .068, .022 * lean + .004, ['spine', 'hips'] and 'spine', .010)
            run([(.150, 1.29, .035), (.160 + W * .08, 1.15, .045 + W * .06), (.110, 1.04, .080)], (.034, .046, .022), 'spine', .012)
        else:
            # A belly that hangs, with a fold under it and a deep navel.
            egg(0, 1.09, .055 + W * .06, .150 + W * .07, .13, .085 + W * .04, 'spine', .04)
            c.cut(Egg(T(0, 1.105, .150 + W * .155), r(.012, .016, .03)), .012 * S)
        return self

    def arm(self, c: Clay, k=.013, kind='skin', a='uArmL', b='fArmL', h='handL', roll='clavL', size=1.):
        A, F = self.limb(a, b), self.limb(b, h)
        S, M = self.S, self.arms * size
        def run(L, pts, rad, bone, k=k, flat=1.):
            c.add(Chain([L(p[0], p[1] * M, p[2] * M) for p in pts], [x * S * M for x in rad], flat), bone, kind, k * S)
        run(A, [(-.12, 0, 0), (1, 0, 0)], (.055, .043), [roll, a, a, a, b], .03)
        for q in (1, -1):
            run(A, [(-.08, .022, .036 * q), (.22, .046, .046 * q), (.58, .022, .016 * q)], (.036, .050, .014), [roll, a, a], .010)
        run(A, [(-.10, .030, 0), (.20, .074, 0), (.60, .034, 0)], (.040, .054, .014), [roll, a, a], .010)
        run(A, [(.14, -.004, .026), (.42, -.006, .046), (.66, -.004, .048), (.98, 0, .022)], (.022, .046, .046, .016), a, .010)
        run(A, [(.10, -.022, -.030), (.42, -.022, -.056), (.70, -.012, -.046), (.96, 0, -.030)], (.026, .046, .034, .016), a, .010)
        run(A, [(.22, .026, -.026), (.48, .034, -.036), (.82, .016, -.032)], (.018, .036, .014), a, .008)
        c.add(Egg(A(1.0, .004 * M, -.030 * M), (.020 * S * M, .026 * S * M, .020 * S * M)), b, kind, .012 * S)
        run(F, [(-.08, 0, 0), (1, 0, 0)], (.044, .030), [a, b, b, b, h], .03)
        run(F, [(-.20, .026, .016), (.18, .040, .022), (.55, .022, .016), (.95, .010, .006)], (.018, .044, .030, .014), [a, b, b, b], .010)
        run(F, [(-.02, -.028, .012), (.28, -.034, .014), (.62, -.018, .010), (.95, -.006, .004)], (.026, .042, .026, .014), b, .010)
        run(F, [(-.02, .010, -.028), (.30, .014, -.036), (.65, .012, -.022), (.95, .008, -.006)], (.022, .036, .022, .012), b, .009)
        return self

    def hand(self, c: Clay, curl=(.30, .45, .40), fan=.10, claw=.045, kind='skin', nail='claw', b='fArmL', h='handL', f='fingL', t='thumbL', size=1., grip=None):
        """Four fingers and a thumb. The palm faces the body and the thumb points ahead. `grip` closes them round a shaft of that radius."""
        J, k = self.J, self.S * self.hands * size
        H = J[h]
        d = unit(H - J[b])
        fw = unit(arr(0, 0, 1) - d * d[2])
        o = np.cross(fw, d)
        o = o if o[0] > 0 else -o
        at = lambda x, y, z: H + (d * x + o * y + fw * z) * k
        J[f] = at(.088, .0, 0)
        J[t] = at(.024, -.008, .036)
        c.add(Chain([at(-.02, 0, 0), at(.03, 0, .004), at(.085, .003, .002)], [.032 * k, .046 * k, .049 * k], .52, o), h, kind, .015 * k)
        c.add(Egg(at(.036, -.016, .026), (.020 * k, .026 * k, .022 * k)), h, kind, .012 * k)
        if grip:
            curl = (1.25, 1.45, 1.0)
        for i in range(4):
            z = (.036, .012, -.012, -.034)[i]
            size_i = (.94, 1.03, .98, .82)[i]
            a, p = 0., at(.088 + (.004 if i in (1, 2) else -.002), .004, z)
            side = fan * (1.5 - i)
            pts = [p]
            for s, (l, q) in enumerate(zip((.046, .034, .026), curl)):
                a += q
                step = d * math.cos(a) - o * math.sin(a) + fw * side * (1 if s == 0 else .5)
                p = p + unit(step) * l * size_i * k
                pts.append(p)
            c.add(Egg(pts[0] + o * .004 * k, (.0145 * k,) * 3), [f] and f, kind, .010 * k)
            c.add(Chain(pts, [.0150 * k, .0138 * k, .0124 * k, .0104 * k], n=9), [h, f, f, f], kind, .007 * k)
            for q in (1, 2):
                c.add(Egg(pts[q] + o * .004 * k, (.0135 * k,) * 3), f, kind, .006 * k)
            if claw:
                a += .25
                e = unit(d * math.cos(a) - o * math.sin(a) + fw * side * .5)
                e2 = unit(d * math.cos(a + .6) - o * math.sin(a + .6))
                c.add(Chain([pts[3] - e * .012 * k + o * .003 * k, pts[3] + e * claw * .45 * k, pts[3] + (e * .55 + e2 * .5) * claw * k], [.0092 * k, .0072 * k, .0008 * k]), f, nail, .002 * k)
        q = [at(.018, -.006, .036), at(.050, -.018, .062), at(.082, -.030 - (.02 if grip else 0), .066 - (.02 if grip else 0)), at(.108, -.044 - (.018 if grip else 0), .058 - (.035 if grip else 0))]
        c.add(Chain(q, [.018 * k, .0170 * k, .0148 * k, .0118 * k], n=8), [h, t, t, t], kind, .010 * k)
        if claw:
            e = unit(q[3] - q[2])
            c.add(Chain([q[3] - e * .01 * k, q[3] + e * claw * .5 * k - o * .002 * k, q[3] + e * claw * .95 * k - o * .012 * k], [.0100 * k, .0076 * k, .0008 * k]), t, nail, .002 * k)
        return self

    def leg_(self, c: Clay, k=.014, kind='skin'):
        A, F = self.limb('thighL', 'shinL'), self.limb('shinL', 'footL')
        S, M = self.S, self.legs
        def run(L, pts, rad, bone, k=k, flat=1.):
            c.add(Chain([L(p[0], p[1] * M, p[2] * M) for p in pts], [x * S * M for x in rad], flat), bone, kind, k * S)
        run(A, [(-.05, 0, 0), (.4, 0, 0), (1, 0, 0)], (.095, .080, .054), ['hips', 'thighL', 'thighL', 'thighL', 'shinL'], .04)
        run(A, [(.02, -.004, .048), (.36, .004, .074), (.66, .002, .064), (.92, 0, .040)], (.040, .062, .046, .020), ['hips', 'thighL', 'thighL', 'thighL'], .011)
        run(A, [(.06, .050, .012), (.42, .062, .030), (.72, .046, .036), (.95, .026, .030)], (.044, .058, .042, .018), ['hips', 'thighL', 'thighL', 'thighL'], .011)
        run(A, [(.42, -.038, .034), (.70, -.042, .042), (.93, -.028, .032)], (.028, .046, .024), 'thighL', .011)
        run(A, [(.02, .008, -.050), (.45, .014, -.060), (.96, .030, -.030)], (.054, .058, .020), ['hips', 'thighL', 'thighL'], .013)
        run(A, [(.10, -.030, -.040), (.50, -.024, -.052), (.98, -.026, -.026)], (.050, .050, .018), ['hips', 'thighL', 'thighL'], .013)
        run(A, [(-.06, -.040, .010), (.30, -.044, .008), (.68, -.030, .006)], (.052, .054, .026), ['hips', 'thighL', 'thighL'], .02)
        c.add(Egg(A(1.0, 0, .040 * M), (.036 * S * M, .044 * S * M, .026 * S * M)), 'shinL', kind, .012 * S)
        run(F, [(-.04, 0, 0), (1, 0, 0)], (.050, .036), ['thighL', 'shinL', 'shinL', 'shinL', 'footL'], .03)
        run(F, [(-.02, -.018, -.034), (.26, -.028, -.060), (.52, -.016, -.044), (.80, -.004, -.026)], (.022, .050, .034, .014), 'shinL', .009)
        run(F, [(-.02, .022, -.030), (.24, .034, -.052), (.48, .020, -.040), (.76, .006, -.026)], (.022, .046, .032, .014), 'shinL', .009)
        run(F, [(.03, .012, .020), (.28, .020, .024), (.62, .010, .018), (.95, .0, .012)], (.024, .034, .024, .014), 'shinL', .009)
        run(F, [(.60, 0, -.032), (1.02, 0, -.040)], (.016, .015), ['shinL', 'footL'], .012)
        return self

    def foot(self, c: Clay, toes=3, claw=.05, kind='skin', nail='claw', size=1.):
        J, k = self.J, self.S * self.legs ** .5 * size
        A, B = J['footL'], J['toeL']
        g = lambda x, y, z: arr(A[0] + x * k, y * k, A[2] + z * k)
        turn = (B[0] - A[0]) / max(B[2] - A[2], 1e-3)
        c.add(Chain([A + arr(0, .01 * k, 0), g(0, .050, -.030)], [.042 * k, .040 * k]), ['shinL', 'footL'], kind, .03 * k)
        c.add(Egg(g(0, .036, -.022), (.036 * k, .036 * k, .040 * k)), 'footL', kind, .03 * k)
        c.add(Chain([g(0, .085, .010), g(.012, .060, .070), g(.022, .036, .125)], [.044 * k, .042 * k, .034 * k], .8, (0, 1, 0)), ['footL', 'footL', 'toeL'], kind, .02 * k)
        spread = {3: (-.036, .002, .040), 4: (-.038, -.012, .014, .040), 5: (-.034, -.012, .008, .026, .042)}[toes]
        for i, x in enumerate(spread):
            r = (.024 if toes == 3 else .018) * (1.15 if i == 0 else 1)
            long = .070 if toes == 3 else .050
            p = [g(x * .8 + .016, .040, .100), g(x * 1.15 + .022, .036, .100 + long * .6), g(x * 1.4 + .026, .022, .100 + long)]
            c.add(Chain(p, [r * k, r * .95 * k, r * .75 * k], n=5), ['footL', 'toeL', 'toeL'], kind, .009 * k)
            c.add(Egg(p[1] + arr(0, .006 * k, 0), (r * .86 * k,) * 3), 'toeL', kind, .006 * k)
            if claw:
                c.add(Chain([p[2] + arr(0, .006, -.012) * k, p[2] + arr(x * .1, .010, claw * .5) * k, p[2] + arr(x * .2, -.012, claw) * k], [r * .60 * k, r * .48 * k, .0009 * k]), 'toeL', nail, .002 * k)
        return self

    def hoof(self, c: Clay, size=1., kind='skin'):
        J, k = self.J, self.S * size
        A = J['footL']
        g = lambda x, y, z: arr(A[0] + x * k, y * k, A[2] + z * k)
        c.add(Chain([A, g(.004, .085, .030)], [.044 * k, .046 * k]), ['shinL', 'footL'], kind, .02 * k)
        c.add(Chain([g(.004, .080, .034), g(.006, .040, .055), g(.008, .004, .075)], [.050 * k, .058 * k, .066 * k], .9, (0, 0, 1)), 'footL', 'hoof', .004 * k)
        c.cut(Chain([g(.006, .06, .13), g(.008, -.01, .15)], [.006 * k, .012 * k], .5, (1, 0, 0)), .004 * k)
        c.cut(Egg(g(0, -.05 * 1, .05), (.2 * k, .05 * k, .2 * k)), .003 * k)
        return self
