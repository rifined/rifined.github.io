# Light display model of the Skarv console for the landing ring.
# Built from the front outline drawing and the published dimensions, not from the CAD files.
# usage: blender -b --python tools/skarv_console.py -- SCREEN.jpg OUT.glb [check.png]
# Units are millimetres: x to the right, z up, the front faces -y.
import bpy, sys, math
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
SCREEN, OUT = args[0], args[1]
CHECK = args[2] if len(args) > 2 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
D, C = bpy.data, bpy.context
objs = []


def mat(name, hexc, rough, metal=0.0):
    m = D.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*[(int(hexc[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)], 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


BODY = mat("body", "d6d5d1", .55)
KEY = mat("keys", "e0dfdb", .5)
LINE = mat("gaps", "77766f", .7)
DARK = mat("stick", "17181a", .5)
GLASS = mat("glass", "08090a", .12)
METAL = mat("tubes", "d9dadc", .2, 1.0)
ORANGE = mat("orange", "fe460d", .45)


def rrect(w, h, r, n=5, cx=0, cz=0, rot=0):
    """outline of a rounded rectangle, counter-clockwise"""
    p = []
    for sx, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            p.append((sx * (w / 2 - r) + r * math.cos(a), sz * (h / 2 - r) + r * math.sin(a)))
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return [(cx + x * c - z * s, cz + x * s + z * c) for x, z in p]


def circle(r, cx, cz, n=28):
    return [(cx + r * math.cos(2 * math.pi * k / n), cz + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def slab(pts, y0, y1, m, bev=0.0, axis="y"):
    """outline in the x/z plane, extruded from y0 (front) to y1 (back). axis "x": outline in y/z, extruded along x"""
    n = len(pts)
    f = (lambda a, b, d: (a, d, b)) if axis == "y" else (lambda a, b, d: (d, a, b))
    vs = [f(a, b, y0) for a, b in pts] + [f(a, b, y1) for a, b in pts]
    fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, k + n, (k + 1) % n + n, (k + 1) % n) for k in range(n)]
    me = D.meshes.new("s")
    me.from_pydata(vs, [], fs)
    me.validate()
    o = D.objects.new("s", me)
    C.collection.objects.link(o)
    me.materials.append(m)
    C.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    if bev:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bev, 2, "ANGLE", math.radians(50)
        bpy.ops.object.modifier_apply(modifier="b")
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    objs.append(o)
    return o


def tube(pts, r, m, n=14):
    c = D.curves.new("t", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", r, 3
    s = c.splines.new("POLY")
    s.points.add(len(pts) - 1)
    for q, p in zip(s.points, pts):
        q.co = (*p, 1)
    c.materials.append(m)
    o = D.objects.new("t", c)
    C.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    C.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.shade_smooth()
    objs.append(C.view_layer.objects.active)


F, B = -10.0, 10.0   # front and back faces, 20 mm thick

# centre: a comb profile gives the ribs on the back, with a smooth strip under them for the mark
prof = [(F, -55.1), (F, 55.1), (B, 55.1)]
z = 51.0
while z > -40:
    prof += [(B, z), (B - 1.8, z), (B - 1.8, z - 1.7), (B, z - 1.7)]
    z -= 6.0
prof += [(B, -55.1)]
slab(prof, -97.6, 97.6, BODY, axis="x")
slab(rrect(195.2, 110.2, 2.2), F - .9, F, BODY, .6)
slab(rrect(192, 106.4, 1.2), F - 1.25, F - .5, GLASS)
for cx in (-62.5, -51):
    slab(rrect(10.5, 2, .9, cx=cx, cz=55.6), -4, 2, KEY)

# screen, 151.8 x 95.1 mm
me = D.meshes.new("scr")
w, h, y = 151.8 / 2, 95.1 / 2, F - 1.4
me.from_pydata([(-w, y, -h), (w, y, -h), (w, y, h), (-w, y, h)], [], [(0, 1, 2, 3)])
uv = me.uv_layers.new()
for i, p in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
    uv.data[i].uv = p
sm = mat("screen", "000000", .35)
t = sm.node_tree.nodes.new("ShaderNodeTexImage")
t.image = D.images.load(SCREEN)
sm.node_tree.links.new(t.outputs[0], sm.node_tree.nodes["Principled BSDF"].inputs["Emission Color"])
sm.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 1
me.materials.append(sm)
o = D.objects.new("scr", me)
C.collection.objects.link(o)
objs.append(o)

# the mark on the back, 11 mm high, seen from behind on the right
sign = [(112.436, 40.886), (163.543, 143.1), (153.321, 143.1), (112.436, 61.329), (51.107, 143.1), (0, 143.1), (25.554, 120.102), (102.214, 51.107), (10.221, 10.221), (10.221, 0)]
k = 11 / 143.1
slab([(-80 - x * k, -42.5 - q * k) for x, q in sign], B - .1, B + .25, ORANGE)

LETTERS = {"X": "x.x.x.x.x".replace(".", " "), "Y": "x x x  x ", "A": " x xxxx x", "B": "x  xx xx "}
for sd in (-1, 1):
    X = lambda v: sd * v   # v is the distance from the middle
    g = 130.65             # middle of the grip
    slab(rrect(30.1, 95.1, 2, cx=X(g), cz=7.55), F, B, BODY, .7)
    slab(rrect(30.3, .9, .2, n=1, cx=X(g), cz=24.7), F - .06, F + .4, LINE)
    foot = X(123.1)
    slab(rrect(15, 17, 1.6, cx=foot, cz=-46.9), F, B, BODY, .5)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            slab(circle(1.5, foot + i * 4, -48 + j * 4, 14), F - .08, F + .4, DARK)
    # trigger wraps the outer corner
    wrap = [(119.3, 55.0), (119.3, 57.9), (145.6, 57.9), (146.5, 57.5), (146.9, 56.6), (146.9, 47.2), (145.5, 47.2), (145.5, 55.0)]
    slab([(X(a), b) for a, b in wrap], F + 2, B + 1.5, BODY, .4)
    # stick
    slab(circle(8.9, X(g), 40, 36), F - .5, F + .2, LINE)
    slab(circle(5, X(g), 40, 24), F - 4, F, DARK)
    slab(circle(8, X(g), 40, 36), F - 7.6, F - 3.6, DARK, .9)
    # flat bridge above, round tube below, bent tube from the grip into the speaker
    slab(rrect(4.4, 12.5, 2.1, n=6, cx=0, cz=44.6), min(X(95), X(117)), max(X(95), X(117)), METAL, axis="x")
    tube([(X(95), 0, -49), (X(117), 0, -49)], 2, METAL)
    arc = [(X(139.4), 0, -38), (X(139.4), 0, -43)] + [(X(133.4 + 6 * math.cos(math.radians(a))), 0, -43 - 6 * math.sin(math.radians(a))) for a in range(15, 91, 15)] + [(X(129), 0, -49)]
    tube(arc, 2, METAL)
    # start and select
    slab(rrect(16.2, 4.4, 2.15, n=6, cx=X(124.9), cz=-32, rot=-sd * 45), F - .08, F + .4, LINE)
    slab(rrect(15.4, 3.6, 1.75, n=6, cx=X(124.9), cz=-32, rot=-sd * 45), F - .5, F + .2, ORANGE, .2)
    if sd < 0:
        slab(circle(13.6, -g, 9.1, 44), F - .08, F + .4, LINE)
        slab(circle(12.6, -g, 9.1, 44), F - 1.5, F + .2, KEY, .5)
        for a in range(4):
            dx, dz = ((0, 1), (1, 0), (0, -1), (-1, 0))[a]
            slab(rrect(.7 if dz else 2.2, 2.2 if dz else .7, .2, n=1, cx=-g + dx * 10, cz=9.1 + dz * 10), F - 1.85, F - 1.3, LINE)
        slab(rrect(12.6, 4.1, 2, n=6, cx=-123.4, cz=-9.1, rot=18), F - .08, F + .4, LINE)
        slab(rrect(11.6, 3.1, 1.5, n=6, cx=-123.4, cz=-9.1, rot=18), F - .4, F + .2, KEY, .15)
    else:
        for n, dx, dz in (("X", 0, 9), ("Y", -9, 0), ("A", 9, 0), ("B", 0, -9)):
            cx, cz = g + dx, 9.1 + dz
            slab(rrect(8.9, 8.9, 1.2, n=3, cx=cx, cz=cz), F - .08, F + .4, LINE)
            slab(rrect(8.2, 8.2, 1, n=3, cx=cx, cz=cz), F - .7, F + .2, KEY, .25)
            slab(circle(2.95, cx, cz, 22), F - 1.8, F, KEY, .35)
            for q, ch in enumerate(LETTERS[n]):
                if ch == "x":
                    slab(rrect(1, 1, .01, n=1, cx=cx + (q % 3 - 1), cz=cz + 1 - q // 3), F - 1.95, F - 1.5, DARK)

bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
C.view_layer.objects.active = objs[0]
bpy.ops.object.join()
o = C.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
o.location = (0, 0, 0)
s = 1 / max(o.dimensions)
o.scale = (s, s, s)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format="GLB", export_apply=True, export_yup=True,
                          export_normals=True, export_texcoords=True, export_image_format="JPEG", export_jpeg_quality=86,
                          export_cameras=False, export_lights=False)
print("EXPORTED", len(o.data.polygons), "faces", tuple(round(d, 3) for d in o.dimensions))

if CHECK:
    S = C.scene
    wd = D.worlds.new("w"); S.world = wd; wd.use_nodes = True
    wd.node_tree.nodes["Background"].inputs[0].default_value = (.9, .92, 1, 1)
    l = D.lights.new("l", "SUN"); l.energy = 3; l.angle = .3
    lo = D.objects.new("l", l); C.collection.objects.link(lo); lo.rotation_euler = (math.radians(50), 0, math.radians(-35))
    c = D.cameras.new("c"); c.lens = 70; co = D.objects.new("c", c); C.collection.objects.link(co); S.camera = co
    S.render.engine = "CYCLES"; S.cycles.samples = 24; S.cycles.use_denoising = True
    S.render.resolution_x, S.render.resolution_y = 1400, 700
    S.view_settings.view_transform = "Standard"
    for tag, loc in (("a", (-.9, -2.1, .35)), ("b", (1.0, 2.0, .45))):
        co.location = loc
        co.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        S.render.filepath = CHECK.replace(".png", "_%s.png" % tag)
        bpy.ops.render.render(write_still=True)
