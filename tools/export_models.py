# Blender batch exporter for the portfolio hero objects.
# usage: blender -b [file.blend] --python export.py -- KIND SRC OUT [hexcolor]
import bpy, sys, math
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
kind, src, out = args[0], args[1], args[2]
color = args[3] if len(args) > 3 else "cccccc"
size_arg = int(args[4]) if len(args) > 4 else 640


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def mat(name, hexc):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    r, g, b = (int(hexc[i:i + 2], 16) / 255 for i in (0, 2, 4))
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (r ** 2.2, g ** 2.2, b ** 2.2, 1)
    bsdf.inputs["Roughness"].default_value = 0.45
    return m


def finish(objs):
    """join, center, scale to unit size, export"""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    o.location = (0, 0, 0)
    s = 1.0 / max(o.dimensions)
    o.scale = (s, s, s)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format="GLB",
                              export_apply=True, export_yup=True, export_normals=True,
                              export_texcoords=False, export_cameras=False, export_lights=False)
    print("EXPORTED", out, len(o.data.polygons), "faces", tuple(round(d, 3) for d in o.dimensions))


def extrude_curves(objs, depth=0.06, bevel=0.012):
    meshes = []
    for o in objs:
        o.data.dimensions = "2D"
        o.data.fill_mode = "BOTH"
        o.data.extrude = depth
        o.data.bevel_depth = bevel
        o.data.bevel_resolution = 2
        o.data.resolution_u = 8
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.ops.object.convert(target="MESH")
        meshes.append(bpy.context.view_layer.objects.active)
    m = mat("logo_" + color, color)
    for o in meshes:
        o.data.materials.clear()
        o.data.materials.append(m)
    return meshes


def contours(alpha, level=0.5):
    """marching squares with linear interpolation -> list of closed loops (x, y)"""
    h, w = alpha.shape
    a = np.pad(alpha, 1)
    h += 2; w += 2
    segs = {}
    def interp(p1, p2, v1, v2):
        t = 0.5 if v2 == v1 else (level - v1) / (v2 - v1)
        return (p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1]))
    def key(p):
        return (round(p[0], 4), round(p[1], 4))
    edges = []
    for y in range(h - 1):
        row0, row1 = a[y], a[y + 1]
        for x in range(w - 1):
            v = (row0[x], row0[x + 1], row1[x + 1], row1[x])
            idx = (v[0] > level) | ((v[1] > level) << 1) | ((v[2] > level) << 2) | ((v[3] > level) << 3)
            if idx == 0 or idx == 15:
                continue
            c = [(x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)]
            e = {0: lambda: interp(c[0], c[1], v[0], v[1]), 1: lambda: interp(c[1], c[2], v[1], v[2]),
                 2: lambda: interp(c[2], c[3], v[2], v[3]), 3: lambda: interp(c[3], c[0], v[3], v[0])}
            table = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 5: [(3, 0), (1, 2)], 6: [(0, 2)], 7: [(3, 2)],
                     8: [(2, 3)], 9: [(2, 0)], 10: [(0, 1), (2, 3)], 11: [(2, 1)], 12: [(1, 3)], 13: [(1, 0)], 14: [(0, 3)]}
            for i, j in table[int(idx)]:
                edges.append((e[i](), e[j]()))
    nxt = {}
    for p, q in edges:
        nxt.setdefault(key(p), []).append(q)
    loops = []
    used = set()
    for p, q in edges:
        if (key(p), key(q)) in used:
            continue
        loop = [p]
        cur, nq = p, q
        used.add((key(cur), key(nq)))
        closed = True
        while key(nq) != key(p):
            loop.append(nq)
            cands = nxt.get(key(nq), [])
            nn = None
            for c2 in cands:
                if (key(nq), key(c2)) not in used:
                    nn = c2
                    break
            if nn is None:
                closed = False
                break
            used.add((key(nq), key(nn)))
            cur, nq = nq, nn
        if closed and len(loop) > 8:  # an open chain would be closed by a long stray chord
            loops.append(loop)
    return loops


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    p = np.array(pts)
    start, end = p[0], p[-1]
    d = end - start
    n = np.hypot(*d) or 1e-9
    dist = np.abs(np.cross(d, p - start)) / n
    i = int(np.argmax(dist))
    if dist[i] > eps:
        return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]


def load_px(path, size=640):
    img = bpy.data.images.load(path)
    img.scale(size, size)
    return np.array(img.pixels[:]).reshape(size, size, 4)[::-1]  # row 0 is top


def png_curves(path, size=640, alpha=None, name="logo"):
    if alpha is None:
        alpha = load_px(path, size)[:, :, 3]
    loops = contours(alpha)
    cu = bpy.data.curves.new(name, "CURVE")
    for lp in loops:
        half = len(lp) // 2
        simp = rdp(lp[:half + 1], 0.6)[:-1] + rdp(lp[half:] + [lp[0]], 0.6)[:-1]
        if len(simp) < 3:
            continue
        sp = cu.splines.new("POLY")
        sp.points.add(len(simp) - 1)
        for k, (x, y) in enumerate(simp):
            sp.points[k].co = (x / size, -y / size, 0, 1)
        sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    return [o]


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def png_layers(path, colors, size=640):
    """Base + inlays: the whole silhouette is extruded in colors[0],
    every other color is a slightly thicker inlay on top, so nothing is buried or z-fights.
    Each opaque pixel goes to the nearest palette color (8-bit PNG pixels are already sRGB)."""
    global color
    px = load_px(path, size)
    rgb = px[:, :, :3]
    alpha = px[:, :, 3]
    opaque = alpha > 0.5
    pal = np.stack([hexrgb(c) for c in colors])
    dist = ((rgb[:, :, None, :] - pal[None, None]) ** 2).sum(-1)
    near = dist.argmin(-1)
    color = colors[0]
    meshes = extrude_curves(png_curves(path, size, alpha=alpha, name="base"), depth=0.045, bevel=0.006)
    for k, c in enumerate(colors[1:], start=1):
        m = (opaque & (near == k)).astype(float)
        m = (m + np.roll(m, 1, 0) + np.roll(m, -1, 0) + np.roll(m, 1, 1) + np.roll(m, -1, 1)) / 5
        if m.max() < 0.5:
            continue
        color = c
        meshes += extrude_curves(png_curves(path, size, alpha=m, name="inlay%d" % k), depth=0.045 + 0.012 * k, bevel=0.004)
    return meshes


if kind == "scala":
    keep = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("Body")]
    for o in list(bpy.data.objects):
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    for o in keep:
        if o.parent:
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    finish(keep)
elif kind == "stl":
    clear()
    bpy.ops.wm.stl_import(filepath=src)
    objs = list(bpy.context.selected_objects)
    for o in objs:
        o.data = o.data.copy()
        o.data.materials.append(mat("body", color))
        dec = o.modifiers.new("d", "DECIMATE"); dec.ratio = 0.35
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="d")
    finish(objs)
elif kind == "svg":
    clear()
    bpy.ops.import_curve.svg(filepath=src)
    objs = [o for o in bpy.data.objects if o.type == "CURVE"]
    bpy.context.view_layer.update()
    md = max(max(o.dimensions) for o in objs)
    finish(extrude_curves(objs, depth=0.05 * md, bevel=0.008 * md))
elif kind == "png":
    clear()
    finish(extrude_curves(png_curves(src, size_arg), depth=0.05, bevel=0.008))
elif kind == "pngc":
    clear()
    finish(png_layers(src, color.split(",")))
