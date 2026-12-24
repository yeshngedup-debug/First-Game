"""Sculpts the golden hand of the Heaven-Toppling Palm: an open left hand, palm down, two metres from the wrist to the fingertips.

    blender -b --factory-startup --python art/hand.py -- hand src/assets/hand.glb

It is only a shape: src/systems/strokefx.ts clothes it in light. DRAFT=1 is quick and coarse, LOOK=sheet.jpg photographs it.
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flesh import DRAFT, Chain, Clay, Egg, arr, pick, say

OUT = sys.argv[sys.argv.index('--') + 2]
c = Clay('hand', (-.95, -.42, -1.12), (.66, .36, 1.08), .0085, twin=False, faces=26000)
add = lambda *a, k=.03: c.add(a[0], 'root', 'skin', k)

# The wrist, and the back of the hand arched over a hollow palm.
add(Chain([(0, .02, -1.10), (0, .02, -.86), (-.01, .015, -.66)], (.250, .235, .270), .74, (0, 1, 0)))
for x, r, z in ((-.27, .150, .06), (-.09, .160, .12), (.09, .155, .10), (.255, .135, .01)):
    add(Chain([(x * .55, .015, -.70), (x * .86, .045, -.34), (x, .030, z)], (.200, r * 1.14, r * .98), .80, (0, 1, 0)), k=.10)
# The heel of the hand, the ball of the thumb, and the pads below the fingers.
add(Egg((.185, -.085, -.40), (.150, .105, .310), (.05, .12, 0)), k=.09)
add(Egg((-.215, -.095, -.44), (.165, .125, .300), (.08, -.42, 0)), k=.09)
for x, z in ((-.24, .02), (-.08, .07), (.09, .055), (.245, -.03)):
    add(Egg((x, -.060, z), (.105, .070, .115)), k=.07)

# Fingers: three bones each, thicker at the joints, bent a little downwards, spread like the ribs of a fan.
FINGERS = (  # root, way out, lengths, how thick, how far bent
    ((-.275, .035, .08), -.13, (.36, .245, .190), .112, (.10, .15, .13)),
    ((-.090, .045, .14), -.035, (.41, .280, .205), .117, (.04, .12, .11)),
    ((.095, .040, .12), .055, (.38, .265, .200), .112, (.06, .14, .12)),
    ((.265, .025, .02), .165, (.30, .200, .175), .096, (.12, .18, .14)),
)


def finger(p, side, long, r, bend, tip=.90):
    pts, rad = [arr(*p)], [r * 1.02]
    a, q = .02, arr(*p)
    for i, (l, b) in enumerate(zip(long, bend)):
        a += b
        way = arr(math.sin(side) * math.cos(a), -math.sin(a), math.cos(side) * math.cos(a))
        s = (1.0, .90, .80)[i]
        pts += [q + way * l * .5, q + way * l]
        rad += [r * s * .93, r * s * (1.0 if i < 2 else .70)]
        q = q + way * l
    add(Chain([tuple(v) for v in pts], rad, n=30), k=.075)
    return pts, way


for p, side, long, r, bend in FINGERS:
    pts, way = finger(p, side, long, r, bend)
    # Soft pads under each bone, the knuckles over the joints, and a nail.
    for i, w in ((1, 1.0), (3, .92), (5, .84)):
        add(Egg(tuple(pts[i] - arr(0, r * .26, 0)), (r * .80 * w, r * .74 * w, r * 1.35 * w), (0, side, 0)), k=.05)
    for i, w in ((2, 1.0), (4, .9)):
        add(Egg(tuple(pts[i] + arr(0, r * .34 * w, 0)), (r * .66 * w, r * .54 * w, r * .60 * w), (0, side, 0)), k=.05)
        c.cut(Chain([tuple(pts[i] + arr(-r, -r * .95, 0)), tuple(pts[i] + arr(r, -r * .95, 0))], (.012, .012)), .05)
    add(Egg((p[0], p[1] + .070, p[2] - .015), (.075, .060, .085)), k=.08)
    tip = pts[6]
    nail = Egg(tuple(tip - way * .035 + arr(0, r * .50, 0)), (r * .50, r * .16, r * .78), (.42, side, 0))
    c.cut(Egg(tuple(tip - way * .035 + arr(0, r * .56, 0)), (r * .60, r * .20, r * .90), (.42, side, 0)), .008)
    add(nail, k=.004)
# Sinews that fan over the back of the hand.
for x, r, z in ((-.27, .024, .05), (-.09, .026, .11), (.09, .024, .09), (.25, .020, 0)):
    add(Chain([(x * .28, .205, -.78), (x * .70, .195, -.40), (x, .150, z - .04)], (.010, r, r * .8)), k=.09)

# The thumb stands off to the side, and turns its pad inwards.
t = [(-.215, -.030, -.60), (-.400, -.045, -.36), (-.560, -.055, -.14), (-.660, -.075, .06), (-.700, -.105, .21)]
add(Chain(t, (.170, .150, .122, .112, .074), n=30), k=.11)
add(Egg((-.585, -.085, -.02), (.090, .080, .140), (0, -.42, 0)), k=.06)
add(Egg((-.555, .035, -.13), (.080, .060, .070)), k=.06)
c.cut(Egg((-.715, .000, .150), (.062, .026, .095), (.30, -.30, .35)), .008)
add(Egg((-.712, -.008, .148), (.052, .020, .082), (.30, -.30, .35)), k=.004)

# The lines of the palm, and in its middle a wheel with eight spokes.
def skin(x, z):
    """Where the palm is, seen from below."""
    y = np.arange(-.40, .10, .004)
    d = c.sample(np.stack([np.full(len(y), x), y, np.full(len(y), z)], -1))
    return float(y[np.argmax(d < 0)])


laid = lambda pts, off=0.: [(x, skin(x, z) + off, z) for x, z in pts]
line = lambda pts, r=.012: c.cut(Chain(laid(pts), [r] * len(pts), n=26), .03)
line([(-.24, -.16), (-.12, -.19), (-.06, -.28), (-.03, -.40), (-.02, -.56)])
line([(.27, -.06), (.16, -.03), (.02, .0), (-.10, .03), (-.17, .06)])
for r_, w in ((.150, .013), (.052, .010)):
    ring = [(math.sin(i / 16 * math.tau) * r_ + .05, math.cos(i / 16 * math.tau) * r_ - .22) for i in range(17)]
    add(Chain(laid(ring), [w] * 17, n=48), k=.012)
for i in range(8):
    a = i / 8 * math.tau
    add(Chain(laid([(math.sin(a) * r_ + .05, math.cos(a) * r_ - .22) for r_ in (.05, .10, .15)]), (.009, .009, .009)), k=.012)

o = c.light()
me = o.data
for f in me.polygons:
    f.use_smooth = True
pick(o)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_materials='NONE', export_texcoords=False, export_animations=False)
say('hand', len(me.polygons), 'faces', os.path.getsize(OUT) // 1024, 'kB')

if os.environ.get('LOOK'):
    from mathutils import Vector
    sc = bpy.context.scene
    m = bpy.data.materials.new('gold')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (.8, .5, .14, 1)
    b.inputs['Roughness'].default_value = .42
    me.materials.append(m)
    for ob in [q for q in bpy.data.objects if q is not o]:
        bpy.data.objects.remove(ob)
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.25, .28, .34, 1)
    sc.world = w
    s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    s.data.energy, s.rotation_euler = 4, (.7, .5, .3)
    s2 = bpy.data.objects.new('sun2', bpy.data.lights.new('sun2', 'SUN'))
    s2.data.energy, s2.rotation_euler = 2.2, (2.5, -.4, 0)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    for q in (s, s2, cam):
        sc.collection.objects.link(q)
    cam.data.type, cam.data.ortho_scale = 'ORTHO', 2.5
    sc.camera, sc.render.resolution_x, sc.render.resolution_y = cam, 640, 640
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in type(sc.render).bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
    sc.render.image_settings.file_format = 'PNG'
    base = os.environ['LOOK'][:-4]
    for i, (d, up) in enumerate((((0, 0, 1), 'Y'), ((0, 0, -1), 'Y'), ((.9, -.9, .5), 'Z'))):
        v = Vector(d).normalized()
        cam.location = v * 6
        cam.rotation_euler = (-v).to_track_quat('-Z', up).to_euler()
        sc.render.filepath = f'{base}-{i}.png'
        bpy.ops.render.render(write_still=True)
