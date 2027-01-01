"""
The pilot's gloved hands. Both are made as a left hand: x towards the thumb, y towards the fingers, z out of the back of the hand,
with the wrist at zero. The right one is made for the mirrored stick and mirrored back.
Bones have the lengths of a grown man's hand. Every joint closes until the finger touches the real handle, so the grip is one a hand can make.
"""
import numpy as np
from shapes import V, ball, box, cone, noise, smin, smax, step, turn, unit

KNUCKLE = [V(.0265, .090, .0035), V(.0050, .0925, .0070), V(-.0150, .0870, .0050), V(-.0325, .0780, -.0005)]
ROOT = [V(.0145, .020, .001), V(.0035, .021, .003), V(-.0075, .020, .002), V(-.0175, .018, -.002)]
BONES = [(.0435, .0260, .0185), (.0480, .0300, .0195), (.0445, .0280, .0195), (.0345, .0210, .0180)]
THICK = [(.0112, .0101, .0090, .0079), (.0114, .0103, .0091, .0080), (.0108, .0098, .0087, .0077), (.0098, .0088, .0078, .0069)]
THUMB = V(.0225, .0165, -.0095)
THUMB_BONES, THUMB_THICK = (.0460, .0335, .0250), (.0150, .0128, .0115, .0088)
LIMIT = np.radians([88, 102, 55])


def finger(i, spread, bends):
    """The four joints of finger i, and the direction out of the back of each bone."""
    m = turn(V(0, 0, 1), spread)
    p, out, back = KNUCKLE[i], [KNUCKLE[i]], []
    for long, b in zip(BONES[i], bends):
        m = m @ turn(V(1, 0, 0), -b)
        p = p + m @ V(0, long, 0)
        out.append(p); back.append(m @ V(0, 0, 1))
    return out, back


def grasp(spreads, handle, most=None):
    """Close the fingers joint by joint until they rest on the handle. A finger that finds nothing to rest on goes along with its neighbour."""
    all_bends = []
    for i in range(4):
        bends = [0, 0, 0]; cap = np.minimum(LIMIT, np.array(all_bends[-1]) + np.radians([9, 14, 10])) if all_bends else LIMIT
        if most and i in most: cap = np.minimum(cap, np.radians(most[i]))
        for k in range(3):
            if k == 2: cap[2] = min(cap[2], max(np.radians(8), bends[1] * .75))
            for b in np.arange(0, cap[k], np.radians(1)):
                bends[k] = b
                q, _ = finger(i, spreads[i], bends)
                t = np.linspace(.15, 1, 9)[:, None]
                r = THICK[i][k] + (THICK[i][k + 1] - THICK[i][k]) * t[:, 0]
                if (handle(q[k] * (1 - t) + q[k + 1] * t) - r).min() < -.0006: break
        all_bends.append(bends)
    return all_bends


def thumb(angles):
    """The joints of the thumb: out to the side, towards the palm, and the bend of its two outer joints."""
    side, under, a, b = angles
    d = turn(V(1, 0, 0), -under) @ turn(V(0, 0, 1), -side) @ V(0, 1, 0)
    axis = unit(np.cross(d, unit(V(.35, 0, -1))))  # The thumb bends across the palm.
    p, out = THUMB, [THUMB]
    for long, bend in zip(THUMB_BONES, (0, a, b)):
        d = turn(axis, bend) @ d
        p = p + d * long
        out.append(p)
    return out, axis


def reach(target, handle, seed=1):
    """Bend the thumb so that its tip lies on the target without passing through the handle."""
    r = np.random.default_rng(seed)
    low, high, rest = np.radians([5, -10, -15, -15]), np.radians([62, 62, 55, 75]), np.radians([32, 25, 15, 20])

    def cost(a):
        q, _ = thumb(a)
        deep = 0
        for k in range(3):
            t = np.linspace(0, 1, 8)[:, None]
            rad = THUMB_THICK[k] + (THUMB_THICK[k + 1] - THUMB_THICK[k]) * t[:, 0]
            deep += np.maximum(-(handle(q[k] * (1 - t) + q[k + 1] * t) - rad + .0008), 0).sum()
        return np.linalg.norm(q[3] - target) * 6 + deep * 40 + ((a - rest) ** 2).sum() * .006
    best = rest; c = cost(best); size = .5
    for i in range(6000):
        a = np.clip(best + r.normal(size=4) * size, low, high); n = cost(a)
        if n < c: best, c = a, n
        size = max(.004, size * .9992)
    return best


def sculpt(bends, spreads, thumbs, cuff):
    """The distance field of the gloved hand, and a painter that says what each point of it is made of."""
    chain = [finger(i, spreads[i], bends[i]) for i in range(4)]
    th, axis = thumb(thumbs)
    pad = unit(np.cross(axis, th[3] - th[2]))  # The side the thumb bends to

    def crease(p, joints, back, r):
        """Leather gathers inside a bent joint."""
        d = np.zeros(len(p))
        for k in (1, 2):
            along = unit(joints[k + 1] - joints[k - 1]); q = p - joints[k]
            s, inside = q @ along, step(-.2, .7, -(q @ unit(back[k - 1] + back[k])) / r[k]) * np.exp(-(np.linalg.norm(q, axis=1) / (r[k] * 1.9)) ** 4)
            for at in (-.0034, 0, .0036): d += inside * .0009 * np.exp(-((s - at) / .0011) ** 2)
            # Over the back of the joint the cloth is tight, with a flat fold on each side of it.
            d -= .0006 * np.exp(-(s / .0055) ** 2) * step(.1, .8, (q @ unit(back[k - 1] + back[k])) / r[k])
        return d

    def field(p):
        # The palm: four long bones side by side, filled between them, thicker at the heel.
        palm = None
        for i in range(4):
            a, _ = cone(p, ROOT[i] + V(0, 0, -.003), KNUCKLE[i] + V(0, -.004, -.0035), .0135, .0128 if i < 3 else .0118)
            palm = a if palm is None else smin(palm, a, .012)
        palm = smin(palm, ball(p, V(-.0245, .036, -.0125), (.0145, .031, .0125)), .012)  # Heel of the hand, on the side of the little finger
        palm = smin(palm, ball(p, V(-.002, .083, -.0098), (.034, .0105, .0072), turn(V(0, 0, 1), .13)), .010)  # The pads under the fingers
        palm = smax(palm, -ball(p, V(.002, .058, -.0275), (.0125, .024, .0125)), .014)  # The hollow of the palm
        ways = [cone(p, th[0], th[1], *THUMB_THICK[:2])[0]]
        ways.append(ball(p, th[0] * .52 + th[1] * .48 + V(-.004, 0, -.003), (.0155, .0285, .0145), np.stack([unit(np.cross(th[1] - th[0], V(0, 0, 1))), unit(th[1] - th[0]), unit(np.cross(np.cross(th[1] - th[0], V(0, 0, 1)), th[1] - th[0]))], 1)))
        ball_of_thumb = smin(ways[0], ways[1], .010)
        # The skin between thumb and first finger
        web = smin(ball_of_thumb, palm, .022)
        # Wrist, flatter than it is wide
        q = p * V(1, 1, 1.36)
        w, _ = cone(q, V(0, .024, 0), V(0, -.004, 0) * V(1, 1, 1.36), .0285, .0270)
        body = smin(web, w / 1.15, .016)
        t2, h = cone(p, th[1], th[2], *THUMB_THICK[1:3]); t3, h3 = cone(p, th[2], th[3], *THUMB_THICK[2:4])
        t3 = smin(t3, ball(p, th[2] * .35 + th[3] * .65 + pad * .0012, (.0098, .0098, .0135), np.stack([axis, pad, unit(th[3] - th[2])], 1)), .004)
        tip = smin(t2, t3, .004) + crease(p, th, [-pad, -pad, -pad], THUMB_THICK) * .8
        whole = smin(body, tip, .008)
        for i in range(4):
            q, back = chain[i]; r = THICK[i]; f = None
            for k in range(3):
                a, _ = cone(p, q[k], q[k + 1], r[k], r[k + 1])
                f = a if f is None else smin(f, a, .003)
            # Joints are a little wider than the bones between them; the fleshy pads sit on the inside.
            for k in (1, 2): f = smin(f, np.linalg.norm(p - q[k] - back[k - 1] * .0008, axis=1) - r[k] * 1.035, .004)
            for k in range(3): f = smin(f, ball(p, (q[k] + q[k + 1]) / 2 - back[k] * r[k] * .30, (r[k] * .93, r[k] * .80, BONES[i][k] * .36), np.stack([unit(np.cross(back[k], q[k + 1] - q[k])), back[k], unit(q[k + 1] - q[k])], 1)), .004)
            f = f + crease(p, q, back, r)
            knuckle = ball(p, q[0] + unit(back[0] + V(0, 0, 1)) * .0022, (.0098, .0105, .0098))
            # Each finger melts into the palm, but only touches its neighbour.
            joined = smin(body, smin(f, knuckle, .006), .009)
            whole = smin(whole, joined, .0014)
        # Glove: three stitched ribs on the back, and an elastic band at the wrist
        back_side = step(.004, .012, p[:, 2])
        for i in (0, 1, 2):
            a, b = ROOT[i] * .4 + KNUCKLE[i] * .6 + V(-.010, 0, 0), KNUCKLE[i] + V(-.010, -.010, 0)
            s = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            far = np.linalg.norm((p - a - s[:, None] * (b - a))[:, :2], axis=1)
            whole -= back_side * .0010 * np.exp(-(far / .0013) ** 2)
        band = np.exp(-((p[:, 1] - .002) / .010) ** 4)
        whole += band * (.0012 + .0007 * np.sin(p[:, 1] * 2 * np.pi / .0042))
        cloth = noise(p, .034, 3) * .0006 + noise(p, .013, 4) * .00018 - .0009 * step(.25, 0, np.abs(noise(p * V(.55, 1, 1), .024, 9))) * step(-.004, .008, p[:, 2])  # Loose cloth over the back
        # The end of the glove goes up under the sleeve, along the arm.
        c, h = cone(p * V(1, 1, 1), V(0, .004, 0), cuff * .062, .0, .0)
        q2 = p - (V(0, .004, 0) + h[:, None] * (cuff * .062 - V(0, .004, 0)))
        side = unit(np.cross(cuff, V(0, 0, 1))); up = unit(np.cross(side, cuff))
        tube = np.sqrt((q2 @ side) ** 2 + (q2 @ up * 1.28) ** 2 + (q2 @ cuff) ** 2 * 1.3) - (.0275 + .004 * h)
        return smin(whole, tube / 1.12, .008) - cloth

    def paint(p):
        """How much of each point is grey leather, the palm and the inside of the fingers, rather than green cloth; and how dark a seam is there."""
        near, tall = [], []
        for i in range(4):
            q, back = chain[i]; r = THICK[i]
            for k in range(3):
                d, h = cone(p, q[k], q[k + 1], r[k], r[k + 1]); near.append(d)
                tall.append(((p - q[k] - h[:, None] * (q[k + 1] - q[k])) @ back[k]) / r[k] - (h * .9 if k == 2 else 0))
        for k in range(3):
            d, h = cone(p, th[k], th[k + 1], THUMB_THICK[k], THUMB_THICK[k + 1]); near.append(d)
            tall.append(-((p - th[k] - h[:, None] * (th[k + 1] - th[k])) @ pad) / THUMB_THICK[k] - (h * .9 if k == 2 else 0) + (.25 if k == 0 else 0))
        near.append(np.min([cone(p, ROOT[i], KNUCKLE[i], .0128, .0125)[0] for i in range(4)], 0) - .001); tall.append((p[:, 2] + .004) / .012)
        # Blend between neighbouring bones, so that the seam runs on without a step.
        near = np.array(near); w = np.exp(-(near - near.min(0)) / .0016); height = (w * np.array(tall)).sum(0) / w.sum(0)
        hand = step(.0, .006, p[:, 1])
        return step(.27, .19, height) * hand, np.exp(-((height - .23) / .07) ** 2) * hand
    return field, paint, chain, th


# The handles, as in `room.ts`, each in its own frame.
def stick(p):
    """The grip of the stick, its head and its trigger."""
    q = (p - V(0, .18, 0)) @ turn(V(1, 0, 0), -.12)
    size = V(.95, 1.35, 1.25); s = q / size
    h = np.array([0, .003, .007, .013, .024, .036, .048, .060, .070, .078]); r = np.array([.0255, .0265, .025, .019, .0165, .0178, .0165, .0172, .019, .018])
    flat = np.hypot(s[:, 0], s[:, 2]); real = np.hypot(q[:, 0], q[:, 2])
    d = (flat - np.interp(s[:, 1], h, r)) * real / np.maximum(flat, 1e-6)
    d = np.maximum(d, np.maximum(-q[:, 1], q[:, 1] - .105))
    d = np.minimum(d, box(p, V(0, .29, -.014), (.037, .014, .023), .012, turn(V(1, 0, 0), .55)))
    for x in (-.028, .028): d = np.minimum(d, box(p, V(0, .29, -.014) + turn(V(1, 0, 0), .55) @ V(x, .018, -.002), (.012, .008, .012), .004, turn(V(1, 0, 0), .55)))
    return np.minimum(d, box(p, V(0, .245, -.036), (.0045, .013, .0045), .003))


def handle_line(m):
    """The middle of the mug's handle, from its upper end on the mug to its lower one."""
    a, c, far = m['arm'], m['corner'], -m['gap'] - .003
    up = [V(0, a, far)] + [V(0, a - c + c * np.sin(q), c * np.cos(q) - c) for q in np.linspace(np.pi / 2, 0, 5)]
    return up + [p * V(1, -1, 1) for p in up[::-1]]


def mug_handle(m):
    line = handle_line(m)
    return lambda p: np.min([cone(p, a, b, m['bar'], m['bar'])[0] for a, b in zip(line, line[1:])], 0)


def mug_body(m):
    def f(p):
        d, h = np.hypot(p[:, 0], p[:, 2] + m['gap'] + m['radius']) - m['radius'], np.abs(p[:, 1]) - m['half']
        return np.minimum(np.maximum(d, h), 0) + np.hypot(np.maximum(d, 0), np.maximum(h, 0))
    return f


def lever(p):
    """The grip of the throttle."""
    return box(p, V(.006, .071, 0), (.023, .023, .047), .015, turn(V(0, 0, 1), .22))
