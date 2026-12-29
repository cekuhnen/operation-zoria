"""
One sleeve or trouser leg, as real cloth: it starts as a loose tube on a straight limb, and the limb then bends into the cockpit pose.
Run in Blender: blender -b -P cloth.py -- arm_right out.npz
"""
import os, struct, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import bpy
import numpy as np
from pose import limb
from shapes import V, noise, step, unit

name, out = sys.argv[sys.argv.index('--') + 1:][:2]
ARM = name.startswith('arm')
BIG = 10  # Blender's cloth behaves better on large things.
BENDING, REST = 44, 34
root, mid, end, first, second, pole = limb(name)
long = first + second
NU, NV = (88, 120) if ARM else (120, 168)

# Half the thickness of the limb along its length: at the outer side of the joint, at the inner side, and across. Then the room inside the cloth.
if ARM:
    S = [0, .12, .30, .48, .553, .62, .74, .88, 1]
    OUTER = [.064, .058, .049, .043, .041, .043, .040, .032, .026]
    INNER = [.056, .056, .053, .044, .040, .044, .042, .034, .025]
    ACROSS = [.060, .054, .047, .043, .043, .046, .043, .036, .030]
    EASE = [.010, .013, .014, .014, .014, .013, .012, .011, .006]
    EXTRA, FROM, TO = 1.085, .02, .985
else:
    S = [0, .10, .28, .42, .503, .58, .70, .86, 1]
    OUTER = [.080, .082, .077, .066, .058, .050, .047, .045, .047]
    INNER = [.082, .084, .074, .062, .054, .060, .064, .052, .050]
    ACROSS = [.090, .088, .078, .064, .058, .057, .057, .047, .044]
    EASE = [.008, .010, .011, .013, .016, .014, .012, .012, .008]
    EXTRA, FROM, TO = 1.08, .0, .945


def pose(u):
    """The three joints while the limb bends: 0 is nearly straight, 1 is the cockpit pose."""
    w = end - root; d1 = np.linalg.norm(w); d0 = long * .9985
    from pose import bend
    e = root + unit(w) * (d0 + (d1 - d0) * u)
    return root, bend(root, e, first, second, pole), e


def surface(u, s, a, radius):
    """Points on a tube round the bent limb: s runs along it, a round it from the outer side of the joint."""
    A, M, B = pose(u); half = first / long
    d1, d2 = unit(M - A), unit(B - M); side = unit(np.cross(d1, d2)) if u > .02 else unit(np.cross(unit(B - A), M - (A + B) / 2))
    if side @ np.cross(unit(end - root), unit(pole)) * -1 < 0: side = -side
    # The bend is spread over a short stretch, like a real joint.
    soft = .055 / long; w = step(half - soft, half + soft, s)
    total = np.arccos(np.clip(d1 @ d2, -1, 1)); t = total * w
    o1 = unit(np.cross(side, d1)); o1 = o1 if o1 @ (M - (A + B) / 2 + 1e-9 * pole) > 0 else -o1
    along = np.cos(t)[:, None] * d1 - np.sin(t)[:, None] * o1; outer = np.cos(t)[:, None] * o1 + np.sin(t)[:, None] * d1
    # Walk along the middle line, then stretch it so that it ends at the wrist or ankle.
    fine = np.linspace(0, 1, 2001); tf = total * step(half - soft, half + soft, fine); path = np.cumsum(np.cos(tf)[:, None] * d1 - np.sin(tf)[:, None] * o1, 0) * long / 2000
    path += A + (B - A - path[-1]) * fine[:, None]
    c = np.stack([np.interp(s, fine, path[:, i]) for i in range(3)], 1)
    ro, ri, rs = radius(s); ca, sa = np.cos(a), np.sin(a); r = np.where(ca > 0, ro, ri)
    return c + outer * (r * ca)[:, None] + side * (rs * sa)[:, None]


def limb_radius(s): return np.interp(s, S, OUTER), np.interp(s, S, INNER), np.interp(s, S, ACROSS)
def cloth_radius(s): e = np.interp(s, S, EASE); return tuple(r + e for r in limb_radius(s))


def grid(nu, nv, s0, s1):
    s = np.repeat(np.linspace(s0, s1, nv), nu); a = np.tile(np.arange(nu) / nu * 2 * np.pi, nv)
    i, j = np.meshgrid(np.arange(nu), np.arange(nv - 1)); k = (i + 1) % nu
    return s, a, np.stack([i + j * nu, k + j * nu, k + (j + 1) * nu, i + (j + 1) * nu], -1).reshape(-1, 4)


def cache(path, frames):
    """A PC2 file: where every point is in every frame."""
    with open(path, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, len(frames[0]), 1.0, 1.0, len(frames)))
        for q in frames: f.write((q * BIG).astype('<f4').tobytes())


def outward(v, f, nu):
    """Faces that look out of the tube: the cloth only feels the limb from that side."""
    middle = v.reshape(-1, nu, 3).mean(1); n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 0]])
    return f if ((v[f].mean(1) - middle[f[:, 0] // nu]) * n).sum(1).mean() > 0 else f[:, ::-1]


def thing(label, v, faces, frames, nu):
    faces = outward(v, faces, nu)
    m = bpy.data.meshes.new(label); m.from_pydata((v * BIG).tolist(), [], faces.tolist()); m.update()
    o = bpy.data.objects.new(label, m); bpy.context.scene.collection.objects.link(o)
    path = os.path.join(tempfile.mkdtemp(prefix='pilot-'), label + '.pc2'); cache(path, frames)
    c = o.modifiers.new('move', 'MESH_CACHE'); c.cache_format = 'PC2'; c.filepath = path; c.frame_start = 1; c.forward_axis = 'POS_Y'; c.up_axis = 'POS_Z'; c.interpolation = 'LINEAR'
    return o


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; last = BENDING + REST; scene.frame_start, scene.frame_end = 1, last
us = [min(1, k / BENDING) for k in range(last)]; us = [u * u * (3 - 2 * u) for u in us]
# The limb itself
s, a, faces = grid(48, 110, -.04, 1.05)
body = [surface(u, s, a, limb_radius) for u in us]
b = thing('limb', body[0], faces, body, 48); hit = b.modifiers.new('hit', 'COLLISION'); b.collision.thickness_outer = .02; b.collision.cloth_friction = 9; b.collision.use_culling = False; b.collision.use_normal = False; b.collision.damping = .4
# The cloth: longer than the limb at first, so that it gathers when its ends come to their places.
s, a, faces = grid(NU, NV, 0, 1)
frames = []
for k, u in enumerate(us):
    reach = EXTRA + (1 - EXTRA) * step(0, BENDING * .8, k); at = FROM + (TO - FROM) * s * reach
    v = surface(u, np.minimum(at, 1.0), a, cloth_radius)
    over = np.maximum(at - 1.0, 0) * long; A, M, B = pose(u); v += over[:, None] * unit(B - M)
    frames.append(v)
g = thing('cloth', frames[0], faces, frames, NU)
wobble = noise(np.c_[s * long, np.cos(a) * .07, np.sin(a) * .07], .05, 7) * .0012  # Nothing is perfectly even.
pins = g.vertex_groups.new(name='pins'); ring = np.arange(NU)
pins.add(ring.tolist(), 1, 'REPLACE'); pins.add((NU + ring).tolist(), 1, 'REPLACE'); pins.add((NU * (NV - 1) + ring).tolist(), 1, 'REPLACE'); pins.add((NU * (NV - 2) + ring).tolist(), 1, 'REPLACE')
mod = g.modifiers.new('cloth', 'CLOTH'); c, h = mod.settings, mod.collision_settings
c.quality = 9; c.mass = .22; c.air_damping = 2.2; c.tension_stiffness = 28; c.compression_stiffness = 28; c.shear_stiffness = 9; c.bending_stiffness = 2.2 if ARM else 3.2; c.tension_damping = c.compression_damping = 12; c.shear_damping = 8; c.bending_damping = 1.2
c.vertex_group_mass = 'pins'; c.pin_stiffness = 1
h.use_collision = True; h.distance_min = .018; h.collision_quality = 4; h.use_self_collision = True; h.self_distance_min = .012; h.self_friction = 4
scene.gravity = (0, -9.81, 0); mod.point_cache.frame_start, mod.point_cache.frame_end = 1, last
for f in range(1, last + 1): scene.frame_set(f)
e = g.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh()
v = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3) / BIG
q = v.reshape(NV, NU, 3)
for _ in range(2):  # Take out the smallest crinkles, which are only as wide as the net itself.
    n = (np.roll(q, 1, 1) + np.roll(q, -1, 1)) * .25; up = q.copy(); up[1:-1] = (q[2:] + q[:-2]) / 2
    q = q * .4 + (n + up * .5) * .6
v = q.reshape(-1, 3)
print('CLOTH', name, len(v), 'moved', np.abs(v - frames[-1]).max().round(4), 'finite', np.isfinite(v).all())
faces = outward(v, faces, NU)
np.savez(out, v=v, f=faces, limb=body[-1], s=s, a=a, start=frames[-1], nu=NU, nv=NV)
