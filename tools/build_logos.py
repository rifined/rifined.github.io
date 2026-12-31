# 3D logos for the hero orbit and the case rows, built from the clean vector paths (not from traced pictures).
# Flat faces, straight sides, one narrow chamfer. Units: the longest side of a logo is 1.
# usage: blender -b --factory-startup -P tools/build_logos.py -- VECTOR_DIR OUT_DIR [name ...]   (vectors are kept outside the repo)
import bpy, sys, os, re, math, tempfile
from mathutils import Matrix

SRC, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1:]


def paths(name):
    """[(fill, d)] of the filled paths of an SVG, in drawing order"""
    t = open(os.path.join(SRC, name + ".svg")).read()
    out = []
    for m in re.finditer(r"<(path|polygon)\b([^>]*)>", t, re.S):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(2)))
        fill = a.get("fill") or a.get("class") or "#"
        if fill == "none":
            continue
        d = a.get("d") or "M" + a["points"] + "Z"
        out.append((fill, d))
    return out


def curve(ds):
    """one 2D curve object from path strings: inner outlines become holes"""
    f = tempfile.NamedTemporaryFile("w", suffix=".svg", delete=False)
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">' + "".join('<path fill="#000" d="%s"/>' % d for d in ds) + "</svg>")
    f.close()
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=f.name)
    os.unlink(f.name)
    objs = [o for o in bpy.data.objects if o not in before]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.data.dimensions = "3D"
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def outlines(o, whole, tol, step=24):
    """Bezier outlines -> polygons: as many points as the arc needs to look round (`tol` of the whole logo)"""
    out = []
    for s in o.data.splines:
        b, pts = s.bezier_points, []
        for i in range(len(b)):
            p0, p3 = b[i].co, b[(i + 1) % len(b)].co
            p1, p2 = b[i].handle_right, b[(i + 1) % len(b)].handle_left
            q = lambda t: p0 * (1 - t) ** 3 + p1 * (3 * t * (1 - t) ** 2) + p2 * (3 * t * t * (1 - t)) + p3 * t ** 3
            fine = [q(k / 24) for k in range(25)]
            seg = [b_ - a_ for a_, b_ in zip(fine, fine[1:]) if (b_ - a_).length > 1e-9]
            turn = sum(u.angle(v, 0) for u, v in zip(seg, seg[1:]))
            length = sum(v.length for v in seg) / whole
            n = max(1, math.ceil(math.degrees(turn) / step), math.ceil(math.sqrt(length * turn / (8 * tol))))
            pts += [q(k / n) for k in range(n)]
        size = max((v - pts[0]).length for v in pts) or 1
        clean = []
        for v in pts:
            if not clean or (v - clean[-1]).length > size * 2e-4:
                clean.append(v)
        while len(clean) > 1 and (clean[0] - clean[-1]).length <= size * 2e-4:
            clean.pop()
        if len(clean) > 2:
            out.append([(v.x, v.y) for v in clean])
    return out


def poly(o, whole, tol):
    loops = outlines(o, whole, tol)
    c = bpy.data.curves.new("logo", "CURVE")
    for lp in loops:
        s = c.splines.new("POLY")
        s.points.add(len(lp) - 1)
        for k, (x, y) in enumerate(lp):
            s.points[k].co = (x, y, 0, 1)
        s.use_cyclic_u = True
    n = bpy.data.objects.new("logo", c)
    bpy.context.collection.objects.link(n)
    bpy.data.objects.remove(o, do_unlink=True)
    return n


def bounds(objs):
    bpy.context.view_layer.update()
    p = [v.co for o in objs for s in o.data.splines for v in s.points]
    x, y = [q.x for q in p], [q.y for q in p]
    return min(x), min(y), max(x), max(y)


def material(name, rgb, rough=0.42):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    return m


def slab(o, z0, z1, chamfer, mat):
    """turn a flat curve into a slab between z0 and z1"""
    c = o.data
    c.dimensions, c.fill_mode = "2D", "BOTH"
    c.bevel_mode, c.bevel_resolution, c.bevel_depth = "ROUND", 0, chamfer
    c.offset = -chamfer  # the chamfer cuts the edge, it does not make the shape fatter
    c.extrude = (z1 - z0) / 2 - chamfer
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.view_layer.objects.active
    o.data.transform(Matrix.Translation((0, 0, (z0 + z1) / 2)))
    o.data.materials.clear()
    o.data.materials.append(mat)
    return o


def build(name, layers, chamfer=0.005, tol=0.00035):
    """layers: (list of path strings or list of lists, half thickness from, to, linear rgb); each is made on both sides"""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    made = []
    for groups, z0, z1, rgb, *opt in layers:
        for g in groups:
            made.append((curve(g), z0, z1, rgb, opt[0] if opt else chamfer))
    pts = [v.co for m in made for s in m[0].data.splines for v in s.bezier_points]
    whole = max(max(v[i] for v in pts) - min(v[i] for v in pts) for i in (0, 1))
    made = [(poly(m[0], whole, tol), *m[1:]) for m in made]
    x0, y0, x1, y1 = bounds([m[0] for m in made])
    k = 1 / max(x1 - x0, y1 - y0)
    fit = Matrix.Scale(k, 4) @ Matrix.Translation((-(x0 + x1) / 2, -(y0 + y1) / 2, 0))
    mats, objs = {}, []
    for o, z0, z1, rgb, ch in made:
        o.data.transform(fit)
        for s in o.data.splines:
            for v in s.points:
                v.radius = 1  # the transform scales it too, and it multiplies the thickness
        m = mats.setdefault(rgb, material("%s_%d" % (name, len(mats)), rgb))
        if z0 is None:
            objs.append(slab(o, -z1, z1, ch, m))
        else:
            back = o.copy()
            back.data = o.data.copy()
            bpy.context.collection.objects.link(back)
            objs += [slab(o, z0, z1, ch, m), slab(back, -z1, -z0, ch, m)]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(28))  # curves stay round, every real edge stays sharp
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_apply=True, export_yup=True,
                              export_normals=True, export_texcoords=False, export_cameras=False, export_lights=False)
    print("BUILT", name, sum(len(p.vertices) - 2 for p in o.data.polygons), "triangles", os.path.getsize(path) // 1024, "KB",
          tuple(round(d, 3) for d in o.dimensions))


def by(name, *fills):
    return [d for f, d in paths(name) if not fills or f in fills]


one = lambda ds: [[d] for d in ds]  # every path is a separate piece


def bonch(): build("bonch", [(one(by("p10")), None, 0.036, (0.991, 0.06, 0.001))])
def bonch_black(): build("bonch-black", [(one(by("p10")), None, 0.036, (0.008, 0.008, 0.008))])  # for the orange cover
def ab(): build("ab", [(one(by("ab")), None, 0.045, (0.01, 0.01, 0.01))], 0.009)
def abdesign(): build("abdesign", [(one(by("abdsn")), None, 0.028, (0.01, 0.01, 0.01))], 0.004)
def vist(): build("vist", [(one(by("vist2")[:2]), None, 0.036, (0.041, 0.051, 0.032)), (one(by("vist2")[:2]), 0.036, 0.052, (0.46, 0.63, 0.248))], 0.004)
def fortuna(): build("fortuna", [(one(by("p5")), None, 0.034, (0.22, 0.18, 1))], 0.004)
def enhavor(): build("enhavor", [(one(by("p4")), None, 0.045, (0.843, 0.074, 0.01))], 0.005)
def tdk(): build("tdk", [(one(by("p9")), None, 0.045, (0.128, 0.049, 0.41))], 0.006)
def tdk_violet(): build("tdk-violet", [(one(by("p9")), None, 0.045, (0.254, 0.107, 0.871))], 0.006)


def trainx():
    lime, navy = by("p8", "#b0ff01"), by("p8", "#0b2027")
    build("trainx", [([[lime[0]]], None, 0.04, (0.442, 1, 0.0)), (one(navy), 0.03, 0.047, (0.0, 0.007, 0.017)),
                     (one(lime[1:]), 0.03, 0.054, (0.442, 1, 0.0))], 0.003)


def cyberbonch(name="cyberbonch", ink=(0.004, 0.004, 0.007), face=(0.836, 1, 0.0)):
    y = by("p11", "#ecff03")
    size = lambda d: [float(v) for v in re.findall(r"-?\d+\.?\d*", d)]
    pill = max(y, key=lambda d: max(size(d)[1::2]))  # the lowest shape is the plate with the words
    letters = [d for d in y if d is not pill]
    words = by("p11", "#1a1a1a")
    build(name, [(one(y), None, 0.036, ink), (one(letters) + [[pill] + words], 0.036, 0.052, face)], 0.003)


def cyberbonch_black():  # for the yellow cover
    cyberbonch("cyberbonch-black", (0.836, 1, 0.0), (0.006, 0.006, 0.008))


def dushechkina():
    dark, green = (0.012, 0.045, 0.041), (0.085, 0.334, 0.28)
    frame = by("p7", "#223e3c")[0]
    build("dushechkina", [([[re.findall(r"M[^M]*", frame)[-1]]], None, 0.036, dark), (one(by("p7", "#4d9689")), 0.03, 0.042, green),
                          (one(by("p7", "#80cfd4")), 0.04, 0.047, (0.216, 0.624, 0.658)), (one(by("p7", "#f1f1f1")), 0.04, 0.047, (0.82, 0.85, 0.84)),
                          ([[frame]], 0.03, 0.052, dark)], 0.002, 0.0009)


def sel():
    white, blue, red = (0.86, 0.9, 0.95), (0.028, 0.167, 0.523), (0.805, 0.006, 0.053)
    build("sel", [([by("sel_base")], None, 0.036, white), ([[d] for d in by("sel_blue")], 0.03, 0.05, blue),
                  ([[d] for d in by("sel_red")], 0.03, 0.05, red)], 0.003)


def transit():
    # a subway sign: the discs stand on the plate, the letters stand on the discs
    build("transit", [(one(by("transit", "#000000")), None, 0.036, (0.008, 0.008, 0.008)), (one(by("transit", "#ee372e")), 0.03, 0.05, (0.855, 0.038, 0.027)),
                      (one(by("transit", "#01933b")), 0.03, 0.05, (0.0, 0.292, 0.044)), (one(by("transit", "#ffffff")[:1]), 0.03, 0.05, (0.88, 0.88, 0.88)),
                      (one(by("transit", "#ffffff")[1:]), 0.044, 0.061, (0.88, 0.88, 0.88))], 0.004)


for f in (bonch, bonch_black, cyberbonch_black, ab, abdesign, vist, fortuna, enhavor, tdk, tdk_violet, trainx, cyberbonch, dushechkina, sel, transit):
    if not ONLY or f.__name__ in ONLY:
        f()
