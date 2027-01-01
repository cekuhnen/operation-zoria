"""
Makes one part of the pilot: a finely sculpted version, a light one for the game, and pictures with the colours and the fine shape of the first.
Run in Blender: blender -b -P parts.py -- hand_right WORK
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import bpy
import numpy as np
import hands as H
from pose import MUG, P, STICK, holding, limb, throttle
from shapes import V, ball, box, cone, mesh, noise, smax, smin, step, turn, unit

BONES = ['torso', 'upper_left', 'fore_left', 'hand_left', 'upper_right', 'fore_right', 'hand_right', 'trigger', 'thigh_left', 'shin_left', 'foot_left', 'thigh_right', 'shin_right', 'foot_right']
rgb = lambda h: (lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))(np.array([h >> 16, h >> 8 & 255, h & 255]) / 255.)
SUIT, GSUIT, TAPE, GLOVE, LEATHER, BOOT, SOLE, VEST, POUCH, WEB, METAL, ZIP = map(rgb, (0x6c705a, 0x4b5142, 0x383d32, 0x61675a, 0x807b70, 0x24221f, 0x1b1a18, 0x454a3b, 0x505546, 0x6f6a57, 0x9aa1a6, 0x363934))
BLUE, YELLOW, NIGHT, BLACK = map(rgb, (0x2f62ad, 0xe3b93c, 0x1d2a44, 0x16181a))


# ---- Hands ----
THUMB_TIP = H.THUMB_THICK[3]
def hand(side):
    mug = side == 'mug'  # A second right hand, for the pilot who stands at the window with a coffee
    if mug: side = 'right'
    if mug:
        # The bar of the handle lies in the bend under the fingers, the fingers point past the mug, and the thumb rests on the handle's upper arm.
        yaw, lean, up = np.radians(MUG['yaw']), np.radians(MUG['lean']), V(0, 1, 0); f = V(np.sin(yaw), 0, -np.cos(yaw)); x, y = np.cos(lean) * up - np.sin(lean) * f, np.cos(lean) * f + np.sin(lean) * up; F = np.stack([x, y, np.cross(x, y)], 1); at = -F @ V(-.003, .084, -.0235); handle = H.mug_handle(MUG)
        target, spreads = V(0, MUG['arm'] + MUG['bar'] + THUMB_TIP, 0) + V(*MUG['thumb']), np.radians([-1, 0, 2, 4]); most = {}
        whole = lambda p: np.minimum(handle(p), H.mug_body(MUG)(p)); grips = (whole, V(-.06, -.07, -.14), V(.06, .07, .02)); world, place, arm_ = holding()
    elif side == 'right':  # Made in the mirrored world, so that it is a left hand too.
        yaw, lean, up = np.radians(28), np.radians(14), turn(V(1, 0, 0), -.12) @ V(0, 1, 0)
        f = V(np.sin(yaw), 0, -np.cos(yaw)); f = unit(f - up * (f @ up))
        x, y = np.cos(lean) * up - np.sin(lean) * f, np.cos(lean) * f + np.sin(lean) * up
        F = np.stack([x, y, np.cross(x, y)], 1); at = V(0, .18, 0) + up * .052 - F @ V(-.001, .074, -.0325); handle = H.stick
        target, spreads = V(0, .29, -.014) + turn(V(1, 0, 0), .55) @ V(.025, .036, .006), np.radians([-3, 0, 2, 5]); grips = (H.stick, V(-.06, .14, -.08), V(.06, .33, .06)); most = {}
        world, place = np.eye(3), STICK
    else:
        roll, yaw, tilt = .30, np.radians(6), turn(V(0, 0, 1), .22); z = turn(V(0, 0, 1), roll) @ V(0, 1, 0); y = turn(V(0, 1, 0), -yaw) @ V(0, 0, -1); y = unit(y - z * (y @ z)); x = np.cross(y, z)
        F = np.stack([x, y, z], 1); at = V(.006, .071, 0) + tilt @ V(0, .023, 0) + V(0, 0, -.036) - F @ V(0, .090, -.0165); handle = H.lever
        target, spreads = V(.006, .071, 0) + tilt @ V(.0335, -.004, -.047), np.radians([-3, 0, 2, 5]); grips = (H.lever, V(-.05, .02, -.07), V(.06, .12, .07)); most = {0: (75, 42, 25)}
        world, place = throttle(P['rest']['throttle'])
    M = V(-1, 1, 1) if side == 'right' else V(1, 1, 1)
    local = lambda q: handle(q @ F.T + at)
    bends = H.grasp(spreads, local, most); near = (lambda q: whole(q @ F.T + at)) if mug else local; th = H.reach(F.T @ (target - at), near)
    print('HAND', side, 'wrist', (at * M).round(4).tolist(), 'fingers', np.degrees(np.array(bends)).round().tolist(), 'thumb', np.degrees(th).round().tolist(), 'thumb misses by', np.linalg.norm(H.thumb(th)[0][3] - F.T @ (target - at)).round(4))
    a, m, b, *_ = arm_ if mug else limb('arm_' + side)
    toward = F.T @ ((world.T @ (m - b)) * M); toward = unit(toward)
    print('  wrist bends', np.degrees(np.arccos(-toward[1])).round(1), 'degrees; to the side', np.degrees(np.arctan2(toward[0], -toward[1])).round(1), 'up or down', np.degrees(np.arctan2(toward[2], -toward[1])).round(1))
    field, paint, chain, t = H.sculpt(bends, spreads, th, toward)
    pts = np.array([q for c in chain for q in c[0]] + t + [V(-.045, -.02, -.03), V(.045, -.02, .03), toward * .06])
    v, f = mesh(field, pts.min(0) - .024, pts.max(0) + .024, .00095)
    if mug: print('  thumb above the handle', (handle((t[2] + (t[3] - t[2]) * np.linspace(0, 1, 20)[:, None]) @ F.T + at) - np.linspace(H.THUMB_THICK[2], H.THUMB_THICK[3], 20)).min().round(4))
    if mug: assert np.allclose(at * M, MUG['wrist'], atol=.0005), 'put this wrist into mug.json'; print('  deepest in the handle', handle(v @ F.T + at).min().round(4), 'and in the mug', H.mug_body(MUG)(v @ F.T + at).min().round(4))
    leather, seam = paint(v); c = GLOVE * (1 - leather[:, None]) + LEATHER * leather[:, None]
    c = c * (1 - .5 * seam[:, None]) * (1 + .10 * noise(v, .03, 5) + .05 * noise(v, .007, 6))[:, None]
    # Weights: the end of the glove goes with the arm, the tip of the first finger pulls the trigger.
    w = np.zeros((len(v), len(BONES))); arm = step(.002, .042, v @ toward); w[:, BONES.index('fore_' + side)] = arm; w[:, BONES.index('hand_' + side)] = 1 - arm
    if side == 'right' and not mug:
        q = chain[0][0]; d = [np.min([cone(v, c[0][k], c[0][k + 1], .01, .01)[0] for k in (range(1, 3))], 0) for c in chain]
        pull = step(.0045, .0, d[0]) * step(-.0005, .0015, np.min(d[1:], 0) - d[0]) * step(-.004, .008, (v - q[1]) @ unit(q[2] - q[1])); w *= 1 - pull[:, None]; w[:, 7] = pull
        extra = {'trigger': place + (F @ q[1] + at) * M, 'trigger_axis': (F @ V(1, 0, 0)) * M}
    else: extra = {}
    put = lambda q: ((q @ F.T + at) * M) @ world.T + place
    hv, hf = mesh(grips[0], grips[1], grips[2], .002); hv = (hv * M) @ world.T + place
    if side == 'right': f, hf = f[:, ::-1], hf[:, ::-1]
    return dict(v=put(v), f=f, c=c, w=w, tris=9000, size=1024, beside=[(hv, hf)], reach=.0035, extra=extra)


# ---- Sleeves and trouser legs ----
def resample(q, nv, nu):
    """The net of the cloth with another number of rings and columns, through smooth curves."""
    def cubic(q, n, axis, ring):
        m = q.shape[axis]; t = np.arange(n) / n * m if ring else np.linspace(0, m - 1, n); i = np.floor(t).astype(int); i = i if ring else np.minimum(i, m - 2); u = t - i
        get = lambda k: np.take(q, (i + k) % m if ring else np.clip(i + k, 0, m - 1), axis)
        u = u.reshape([-1 if d == axis else 1 for d in range(q.ndim)])
        a, b, c, d = get(-1), get(0), get(1), get(2)
        return b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))
    return cubic(cubic(q, nv, 0, False), nu, 1, True)


def cloth(name, work):
    d = np.load(os.path.join(work, name + '.npz')); nu, nv = int(d['nu']), int(d['nv']); net = d['v'].reshape(nv, nu, 3)
    kind, side = name.split('_'); s1 = 1 if side == 'right' else -1; arm = kind == 'arm'
    root, mid, end, first, second, _ = limb(name); long = first + second; half = first / long
    middle = net.mean(1); radius = np.linalg.norm(net - middle[:, None], axis=2).mean(1)

    def facing(way, s):
        """The column of the net that looks most in this direction, at this place along the limb."""
        k = int(round(s * (nv - 1))); q = net[k] - middle[k]; return np.arctan2(*[(q @ way * f(np.arange(nu) / nu * 2 * np.pi)).sum() for f in (np.sin, np.cos)])
    wrap = lambda a: (a + np.pi) % (2 * np.pi) - np.pi

    def flat(s, a, s0, a0):
        """Metres round the limb and along it from a point on the cloth."""
        return wrap(a - a0) * np.interp(s0, np.linspace(0, 1, nv), radius), (s - s0) * long
    rect = lambda x, y, w, h, r: np.hypot(np.maximum(np.abs(x) - w + r, 0), np.maximum(np.abs(y) - h + r, 0)) + np.minimum(np.maximum(np.abs(x) - w + r, np.abs(y) - h + r), 0) - r
    line = lambda d, w: np.exp(-(d / w) ** 2)
    out = facing(V(s1, 0, 0), .25)

    def details(s, a):
        """For points on the cloth: colour, thickness on top of it, and the finest relief such as stitches."""
        n = len(s); c = np.tile(SUIT, (n, 1)); thick = np.zeros(n); fine = np.zeros(n)
        def layer(d, colour, high, edge=.0012):
            nonlocal c, thick
            m = step(edge, -edge, d); c = c * (1 - m[:, None]) + colour * m[:, None]; thick = np.maximum(thick, m * high)
        def stitches(d, along, inset=.0035):
            nonlocal c, fine
            run = line(d + inset, .0006) * (.5 + .5 * np.sign(np.sin(along * 2 * np.pi / .0036)) * .9); c = c * (1 - .30 * run[:, None]); fine -= line(d + inset, .0011) * .0005; fine += run * .0004
        def seam(d, along):
            nonlocal c, fine
            c = c * (1 - .45 * line(d, .0009)[:, None]); fine -= line(d, .0012) * .0009; stitches(np.abs(d), along, -.0032)
        def zipper(d, along, inside):
            """Closed, with its cloth on both sides."""
            nonlocal c, fine
            m = step(.0075, .0065, np.abs(d)) * inside; c = c * (1 - m[:, None]) + ZIP * m[:, None]
            tooth = step(.0024, .0018, np.abs(d)) * inside; shine = .5 + .5 * np.sin(along * 2 * np.pi / .0030 + np.sign(d) * 1.5)
            c = c * (1 - tooth[:, None]) + METAL * (.35 + .65 * shine)[:, None] * tooth[:, None]; fine += tooth * (.0004 + .0005 * shine) - m * (1 - tooth) * .0003
        if arm:
            under = out + np.pi; x, y = flat(s, a, .5, under); seam(x, y)
            # A pocket for pens on the left arm, and a badge above it on both.
            if side == 'left':
                x, y = flat(s, a, .345, out); e = rect(x, y, .036, .052, .006); layer(e, SUIT * .93, .0016); stitches(e, x + y); zipper(x * .97 + y * .26 + .004, y, step(.040, .038, np.abs(y)) * step(0, -.004, e))
                x, y = flat(s, a, .195, out); e = rect(x, y, .0275, .0185, .002); layer(e, BLUE, .0012); c[(e < -.0015) & (y > 0)] = YELLOW; stitches(e, x + y, .0014)
            else:
                x, y = flat(s, a, .215, out); r = np.hypot(x, y); layer(r - .036, YELLOW * .8, .0014); c[r < .0335] = NIGHT; stitches(r - .036, np.arctan2(y, x) * .036, .0013)
                # The morning star, over three waves
                star = (np.abs(x) ** .55 + np.abs(y + .006) ** .55) ** (1 / .55) < .0215; c[star & (r < .032)] = YELLOW
                wave = np.abs((y - .014 - .0014 * np.sin(x * 420)) % .0056 - .0028) < .0009; c[wave & (y > .012) & (y < .028) & (r < .031)] = BLUE * 1.5
            if side == 'left': x, y = flat(s, a, .895, out); layer(np.abs(y) - .0085, BLACK * 1.5, .0030); stitches(np.abs(y) - .0085, x, .0018)  # The strap of the watch
            # The cuff, closed with a tab
            x, y = flat(s, a, .945, out - .5); e = np.abs(s - .958) * long - .0175; layer(e, SUIT * .90, .0014); stitches(e, x)
            e = rect(x, y - .006, .026, .0125, .005); layer(e, SUIT * .80, .0026); stitches(e, x + y, .002)
        else:
            # The anti-g trousers go over the suit and leave the knee and the lap free.
            top = 0; x, y = flat(s, a, half + .012, top); knee = 1 - np.sqrt((x / .108) ** 2 + (y / .072) ** 2)
            e = np.maximum(knee * .06, (s - .915) * long); e = np.maximum(e, (.06 - s) * long); layer(e, GSUIT, .0034); tape = np.abs(e + .0035) - .0035; layer(tape, TAPE, .0042); stitches(tape, x + y, .0018)
            on = e < -.008
            inner = -s1 * np.sign(wrap(facing(V(s1, 0, 0), .3))) if False else 0
            x, y = flat(s, a, .24, wrap(facing(V(-s1, .55, 0), .24))); zipper(np.where(on, x, 1), y, step(.163, .160, np.abs(y)))
            x, y = flat(s, a, .76, wrap(facing(V(-s1, .3, 0), .76))); zipper(np.where(on, x, 1), y, step(.105, .102, np.abs(y)))
            # Cords down the outside, that make it fit
            for s0, tall in ((.25, .135), (.76, .085)):
                x, y = flat(s, a, s0, wrap(facing(V(s1, .15, 0), s0))); k = step(tall, tall - .003, np.abs(y)); layer(np.where(k > 0, np.abs(x) - .017, 1), TAPE, .0040)
                for z in (-1, 1): zig = np.abs(((y / .016 + z * x / .030) + .5) % 1 - .5) * .013; cord = line(zig, .0012) * step(.015, .014, np.abs(x)) * k; c = c * (1 - cord[:, None]) + WEB * 1.1 * cord[:, None]; fine += cord * .0011
            if side == 'right':
                x, y = flat(s, a, .245, wrap(facing(V(.42, 1, 0), .245))); e = rect(x, y, .058, .070, .008); layer(e, GSUIT * 1.10, .0052); stitches(e, x + y)
                e = rect(x, y + .050, .061, .024, .006); layer(e, GSUIT * 1.18, .0078); stitches(e, x + y); layer(np.hypot(x, y + .038) - .0055, METAL * .5, .0095, .0007)
            # Straps: the garter that pulls the legs back when the seat fires, and on the left thigh the two of the flight card
            for s0, w in ((.655, .019),) + (((.235, .0125), (.352, .0125)) if side == 'left' else ()):
                x, y = flat(s, a, s0, 0); e = np.abs(y) - w; layer(e, WEB * .80, .0062); fine += step(.001, -.001, e) * .00022 * np.sin(x * 2 * np.pi / .0021) * np.sin(y * 2 * np.pi / .0032); stitches(e, x, .0022)
            x, y = flat(s, a, .655, wrap(facing(V(-s1 * .5, .8, -.5), .655))); layer(rect(x, y, .017, .024, .004), METAL * .7, .0095, .0008); layer(rect(x, y, .009, .015, .002), WEB * .45, .0098, .0008)
            seam(np.where(np.abs(flat(s, a, half, 0)[0]) < .1, 1, flat(s, a, half, np.pi)[0]), s * long)
        # Wear: paler on the folds is left to the light; here only uneven dye and weave.
        ca, sa = np.cos(a) * .07, np.sin(a) * .07; q = np.stack([s * long, ca, sa], 1); c = c * (1 + .07 * noise(q, .06, 11) + .05 * noise(q, .012, 12))[:, None]
        r = np.interp(s, np.linspace(0, 1, nv), radius); fine += .00002 * (np.sin(a * r * 2 * np.pi / .0022 + s * long * 2 * np.pi / .0022) + noise(q, .004, 13))
        return np.clip(c, 0, 1), thick, fine

    def build(nv, nu):
        q = resample(net, nv, nu); s = np.repeat(np.linspace(0, 1, nv), nu); a = np.tile(np.arange(nu) / nu * 2 * np.pi, nv)
        e1 = np.roll(q, -1, 1) - np.roll(q, 1, 1); e2 = np.gradient(q, axis=0); n = np.cross(e1, e2); n /= np.linalg.norm(n, axis=2, keepdims=True)
        if ((q - q.mean(1, keepdims=True)) * n).sum() < 0: n = -n
        # The end of the sleeve is turned in, so that the cloth has an edge.
        i, j = np.meshgrid(np.arange(nu), np.arange(nv - 1)); k = (i + 1) % nu; f = np.stack([i + j * nu, k + j * nu, k + (j + 1) * nu, i + (j + 1) * nu], -1).reshape(-1, 4)
        if (np.cross(e1, e2) * n).sum() < 0: f = f[:, ::-1]
        thick = details(s, a)[1]
        return q.reshape(-1, 3) + n.reshape(-1, 3) * thick[:, None], f, s, a, i, j
    hv, hf, *_ = build(nv * 3, nu * 3)
    NV, NU = (76, 52) if arm else (104, 64)
    lv, lf, s, a, i, j = build(NV, NU)
    # The picture is the unrolled tube.
    uv = np.stack([np.stack([(i + di) / NU, (j + dj) / (NV - 1)], -1).reshape(-1, 2) for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
    if (lf[0] != np.array([0, 1, NU + 1, NU])).any(): uv = uv[:, ::-1]
    w = np.zeros((len(s), len(BONES))); m = s * long; bend = step(first - .055, first + .055, m)
    names = ('upper', 'fore', 'hand') if arm else ('thigh', 'shin', 'foot'); ids = [BONES.index(f'{n}_{side}') for n in names]
    top = step(.0, .09, m); w[:, 0] = 1 - top; w[:, ids[0]] = top * (1 - bend); last = step(long - .03, long, m) * .9 if arm else step(long - .10, long - .03, m) * .5; w[:, ids[1]] = bend * (1 - last); w[:, ids[2]] = bend * last
    # Things that are strapped on: where they stand, and which way is out and along.
    extra = {}
    def seat(s0, a0, bone):
        k = int(round(s0 * (nv - 1))); c0 = int(round((a0 % (2 * np.pi)) / (2 * np.pi) * nu)) % nu; o = unit(net[k, c0] - middle[k]); al = unit(middle[min(k + 6, nv - 1)] - middle[k - 6]); o = unit(o - al * (o @ al)); return np.stack([net[k, c0], o, al])
    if name == 'leg_left': extra['card'] = seat(.294, facing(V(-.10, 1, .15), .294), 'thigh')
    if name == 'arm_left': extra['watch'] = seat(.895, facing(V(.1, 1, 0), .895), 'fore')
    size = 1024
    x, y = np.meshgrid((np.arange(size) + .5) / size, (np.arange(size) + .5) / size); col, _, fine = details(y.ravel(), x.ravel() * 2 * np.pi)
    fine = fine.reshape(size, size); r = np.interp(y[:, 0], np.linspace(0, 1, nv), radius)
    slope = np.stack([-(np.roll(fine, -1, 1) - np.roll(fine, 1, 1)) * size / 2 / (2 * np.pi * r[:, None]), -np.gradient(fine, axis=0) * size / long], -1)
    unit3 = lambda q: q / np.maximum(np.linalg.norm(q, axis=2, keepdims=True), 1e-12); dot3 = lambda a, b: (a * b).sum(2, keepdims=True)

    def shape(q):
        du, dv = np.roll(q, -1, 1) - np.roll(q, 1, 1), np.gradient(q, axis=0); n = unit3(np.cross(du, dv)); return n * np.sign(((q - q.mean(1, keepdims=True)) * n).sum()), du, dv
    fine_n = shape(hv.reshape(nv * 3, nu * 3, 3))[0]; low_n, low_u, low_v = shape(lv.reshape(NV, NU, 3))

    def spread(q):
        """From the corners of a net to every point of the picture, straight between them as the graphics card does it."""
        h, w = q.shape[:2]; v = (np.arange(size) + .5) / size * (h - 1); u = (np.arange(size) + .5) / size * w; j, i = np.floor(v).astype(int), np.floor(u).astype(int); fv, fu = (v - j)[:, None, None], (u - i)[None, :, None]; j1, i1 = np.minimum(j + 1, h - 1), (i + 1) % w
        return (q[j][:, i] * (1 - fu) + q[j][:, i1] * fu) * (1 - fv) + (q[j1][:, i] * (1 - fu) + q[j1][:, i1] * fu) * fv
    N, F = unit3(spread(low_n)), unit3(spread(fine_n)); U = spread(low_u); U = unit3(U - N * dot3(U, N)); W = spread(low_v); W = unit3(W - N * dot3(W, N))
    relief = np.concatenate([dot3(F, U), dot3(F, W), np.maximum(dot3(F, N), .25)], 2)
    hs, ha = np.meshgrid(np.arange(nu * 3), np.arange(nv * 3 - 1)); huv = np.stack([np.stack([(hs + di) / (nu * 3), (ha + dj) / (nv * 3 - 1)], -1).reshape(-1, 2) for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
    if (hf[0] != np.array([0, 1, nu * 3 + 1, nu * 3])).any(): huv = huv[:, ::-1]
    return dict(v=hv, f=hf, c=None, low=(lv, lf, uv), lw=w, size=size, beside=[], reach=.009, extra=extra, colour=col.reshape(size, size, 3), slope=slope, relief=relief, high_uv=huv)


# ---- Boots ----
def boot(side):
    s = 1 if side == 'right' else -1; root, knee, ankle, *_ = limb('leg_' + side); tilt = P['pedal']['tilt']
    up = -(turn(V(1, 0, 0), tilt) @ V(0, 0, -1)); toe = turn(V(1, 0, 0), tilt) @ V(0, 1, 0)  # Out of the pedal, and up along it
    F = np.stack([np.cross(up, toe), up, toe], 1); shin = F.T @ unit(knee - ankle)

    def field(p, parts=False):
        x, y, z = p.T; q = p * V(s, 1, 1)  # q.x towards the outside of the foot
        wide = np.interp(z, [-.075, -.04, .02, .08, .125, .17, .205, .222], [.026, .036, .036, .043, .051, .047, .032, .010]); mid = np.interp(z, [-.07, .05, .13, .21], [0, 0, .004, -.008])
        edge = np.abs(q[:, 0] - mid) - wide; high = np.interp(z, [-.08, -.05, -.01, .035, .08, .13, .18, .21], [-.02, .0, .03, .034, .0, -.024, -.036, -.052])
        body = smax(smax(edge, y - high, .045), -(y + .070), .006); ends = np.maximum(-.070 - z, z - .213); body = smax(body, ends, .03)
        ankle_ = smin(cone(p * V(1.1, 1, 1), V(0, -.012, -.012), V(0, .012, .004) + shin * V(1.1, 1, 1) * .03, .041, .043)[0], body, .035)
        shaft, h = cone(p * V(1.06, 1, 1), V(0, .0, -.004), shin * V(1.06, 1, 1) * .135, .044, .0505); up_ = smin(ankle_, shaft, .03)
        up_ += .0009 * np.sin((p @ shin) * 2 * np.pi / .019 + 1.4 * np.sin(x * 60)) * step(.0, .03, p @ shin) * step(.03, -.03, z) + noise(p, .03, 3) * .0008
        up_ += .0012 * np.exp(-((z - .150 - .35 * np.abs(x)) / .0014) ** 2) * step(-.06, -.05, y)  # The seam of the toe cap
        up_ += .0010 * np.exp(-((np.abs(x) - .021) / .0013) ** 2) * step(.02, .04, z) * step(.145, .13, z)  # Both sides of the laces
        sole = smax(smax(edge - .0035, np.abs(y + .0775) - .0085, .003), np.maximum(-.075 - z, z - .218), .02); heel = smax(smax(edge - .002, np.abs(y + .088) - .009, .003), np.maximum(-.074 - z, z + .012), .004)
        rubber = np.minimum(sole, heel) + .0012 * step(.6, 1, np.sin(z * 2 * np.pi / .009)) * step(-.0790, -.0800, y)
        lace = np.full(len(p), 9.)
        for i in range(7):
            zz = .036 + i * .0155; yy = np.interp(zz, [.035, .08, .13], [.034, .0, -.024]) + .0035
            for k in (-1, 1): lace = np.minimum(lace, cone(p, V(-.019, yy - .003, zz), V(0, yy + .001, zz + k * .004), .0019, .0019)[0]); lace = np.minimum(lace, cone(p, V(0, yy + .001, zz + k * .004), V(.019, yy - .003, zz), .0019, .0019)[0])
        if parts: return np.stack([up_, rubber, lace], 1)
        return np.minimum(smin(up_, rubber, .0015), lace)
    v, f = mesh(field, V(-.075, -.105, -.095), V(.075, .16, .235), .0016)
    k = field(v, True).argmin(1); c = np.stack([BOOT * 1.25, SOLE, BLACK * 1.6])[k] * (1 + .12 * noise(v, .04, 8) + .06 * noise(v, .008, 9))[:, None]
    w = np.zeros((len(v), len(BONES))); t = step(.01, .08, v @ shin); w[:, BONES.index('shin_' + side)] = t; w[:, BONES.index('foot_' + side)] = 1 - t
    return dict(v=v @ F.T + ankle, f=f, c=c, w=w, tris=3600, size=512, beside=[], reach=.005, extra={'sole': np.stack([ankle + F @ V(0, -.097, .10)])})


# ---- Chest and lap ----
def torso():
    curve = lambda pts, n=70: (lambda t, p: np.stack([np.interp(np.linspace(0, 1, n), t, np.convolve(np.pad(p[:, i], 0, 'edge'), [1], 'same')) for i in range(3)], 1))(np.linspace(0, 1, len(pts)), np.array(pts, float))

    def smooth(pts, n=70):
        q = curve(pts, n)
        for _ in range(60): q[1:-1] = q[1:-1] * .5 + (q[2:] + q[:-2]) * .25
        return q

    def strap(p, path, middle, wide, thin):
        """Webbing that lies flat on the body: `middle` is a point inside it."""
        t = np.gradient(path, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); o = path - middle; o -= t * (o * t).sum(1, keepdims=True); o /= np.linalg.norm(o, axis=1, keepdims=True)
        near = np.full(len(p), 9.); k = np.zeros(len(p))
        for i in range(len(path) - 1):
            ab = path[i + 1] - path[i]; h = np.clip((p - path[i]) @ ab / (ab @ ab), 0, 1); q = np.linalg.norm(p - path[i] - h[:, None] * ab, axis=1); hit = q < near; near = np.where(hit, q, near); k = np.where(hit, i + h, k)
        at = lambda a: np.stack([np.interp(k, np.arange(len(path)), a[:, j]) for j in range(3)], 1)
        T, O, q = at(t), at(o), p - at(path); W = np.cross(T, O); dot = lambda a, b: (a * b).sum(1)
        e = np.stack([np.abs(dot(q, T)), np.abs(dot(q, W)) - wide, np.abs(dot(q, O)) - thin])
        return np.linalg.norm(np.maximum(e, 0), axis=0) + np.minimum(e[1:].max(0), 0) - .0006

    SHOULDER_CAP = V(*P['shoulder']) + V(.004, -.008, -.004)

    def clothes(p):
        m = np.c_[np.abs(p[:, 0]), p[:, 1:]]  # Both sides alike
        trunk = smin(ball(m, V(0, -.375, .112), (.160, .175, .108)), ball(m, V(0, -.545, .105), (.148, .15, .104)), .07); trunk = smin(trunk, ball(m, V(0, -.635, .115), (.172, .095, .118)), .05)
        trunk = smin(trunk, cone(m, V(.02, -.195, .125), V(.165, -.238, .120), .052, .052)[0], .05); trunk = smin(trunk, ball(m, V(.075, -.33, .045), (.075, .075, .055)), .05)
        trunk = smin(trunk, np.linalg.norm(m - SHOULDER_CAP, axis=1) - .0775, .035)
        suit = trunk - .006 - .0032 * noise(p * V(1, 1.5, 1), .075, 21) - .0016 * noise(p, .032, 22)
        neck = cone(p, V(0, -.20, .115), V(0, -.150, .095), .066, .064)[0]; suit = smin(suit, smax(neck, -cone(p, V(0, -.17, .1), V(0, -.10, .08), .055, .058)[0], .004), .012)
        cut = np.maximum(p[:, 1] + .215, -.515 - p[:, 1]); vest = smax(trunk - .0150 - .0018 * noise(p, .06, 23), cut, .008); vest = smax(vest, m[:, 0] - .150 + .30 * np.maximum(m[:, 1] + .30, 0), .01)
        vest += .0014 * np.exp(-(p[:, 0] / .0022) ** 2) * (p[:, 2] < .05)
        return suit, vest

    def lay(path, high=.0022):
        """Put a strap on the clothes, wherever they are."""
        path = path.copy(); f = lambda q: np.minimum(*clothes(q))
        for _ in range(12):
            g = np.stack([f(path + e) - f(path - e) for e in np.eye(3) * .002], 1); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9); path -= g * (f(path) - high)[:, None]
        for _ in range(3): path[1:-1] = path[1:-1] * .5 + (path[2:] + path[:-2]) * .25
        return path
    SHOULDER = lay(smooth([(.085, -.200, .215), (.108, -.183, .150), (.112, -.190, .080), (.112, -.250, -.005), (.100, -.340, -.034), (.060, -.430, -.040), (.018, -.488, -.036)]))
    LAP = lay(smooth([(.165, -.655, .110), (.165, -.610, .050), (.120, -.545, .000), (.030, -.505, -.030)])); CROTCH = lay(smooth([(0, -.505, -.034), (0, -.575, -.034), (0, -.650, -.020), (0, -.70, .0)]))
    front = lay(np.array([[0, -.492, -.042]]), .012)[0]; clip_at = lay(np.array([[.098, -.352, -.041]]), .0075)[0]

    def field(p, parts=False):
        m = np.c_[np.abs(p[:, 0]), p[:, 1:]]; suit, vest = clothes(p)
        collar = np.full(len(p), 9.); path = smooth([(.03, -.170, .185), (.085, -.178, .150), (.100, -.196, .085), (.092, -.235, .020), (.074, -.290, -.020), (.066, -.345, -.030)], 26)
        for i in range(25): collar = np.minimum(collar, cone(m, path[i], path[i + 1], .024, .024)[0])
        collar += .0022 * np.sin(np.interp(m[:, 1], [-.345, -.17], [0, 6]) * 2 * np.pi) * .5 + .001 * noise(p, .03, 24)
        pouch = np.full(len(p), 9.); flap = pouch.copy()
        for x, y, w, h in ((.088, -.425, .040, .042), (.128, -.335, .026, .034)):
            z = -.012 if x < .1 else .020; r = turn(V(0, 1, 0), -.32 if x < .1 else -.75); pouch = np.minimum(pouch, box(m, V(x, y, z), (w, h, .020), .009, r)); flap = np.minimum(flap, box(m, V(x, y + h * .62, z) + r @ V(0, 0, -.004), (w + .002, h * .42, .0195), .006, r))
        pouch -= .0008 * noise(p, .025, 25)
        webs = np.minimum(strap(m, SHOULDER, V(.06, -.36, .12), .0215, .0032), strap(m, LAP, V(0, -.60, .13), .0215, .0032)); webs = np.minimum(webs, strap(p, CROTCH, V(0, -.60, .13), .020, .0032))
        r = turn(V(1, 0, 0), -.10); q = (p - front) @ r; ring = np.hypot(q[:, 0], q[:, 1]); lock = np.maximum(ring - .031, np.abs(q[:, 2]) - .009) - .002; lock = np.minimum(lock, np.maximum(ring - .019, np.abs(q[:, 2] + .010) - .005) - .0015)
        for a in (.6, 2.54, -1.57): u = V(np.cos(a), np.sin(a), 0); lock = np.minimum(lock, box(q, u * .040, (.012, .016, .004), .002, np.stack([u, np.cross(V(0, 0, 1), u), V(0, 0, 1)], 1)))
        clip = box(m, clip_at, (.027, .010, .0055), .003, turn(V(0, 1, 0), -.2))
        all_ = [suit, vest, collar, pouch, flap, webs, np.minimum(lock, clip)]
        if parts: return np.stack(all_, 1)
        d = smin(suit, vest, .003)
        for e in all_[2:5]: d = smin(d, e, .003)
        return np.minimum(d, np.minimum(webs, all_[6]))
    v, f = mesh(field, V(-.29, -.75, -.075), V(.29, -.13, .245), .0026)
    k = field(v, True); c = np.stack([SUIT, VEST, GSUIT * .85, POUCH, POUCH * 1.12, WEB, METAL * .75])[k.argmin(1)] * (1 + .10 * noise(v, .05, 26) + .05 * noise(v, .012, 27))[:, None]
    gap = np.sort(k, 1); c *= (1 - .45 * step(.0025, 0, gap[:, 1] - gap[:, 0]))[:, None]  # Dark where two things meet
    w = np.zeros((len(v), len(BONES))); w[:, 0] = 1
    return dict(v=v, f=f, c=c, w=w, tris=16000, size=1024, beside=[], reach=.010, extra={}, plain=mesh(lambda p: field(p) - .0008, V(-.29, -.75, -.075), V(.29, -.13, .245), .0072))


# ---- From the fine model to the light one ----
def obj(name, v, f, uv=None, colour=None):
    m = bpy.data.meshes.new(name); m.from_pydata(v.tolist(), [], f.tolist()); m.update(); m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if uv is not None: m.uv_layers.new(name='UV').data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
    if colour is not None: m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[colour, np.ones(len(colour))].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o


def paint_with(o, image=None, glow=False):
    m = bpy.data.materials.new(o.name); m.use_nodes = True; t = m.node_tree; o.data.materials.clear(); o.data.materials.append(m)
    if image: n = t.nodes.new('ShaderNodeTexImage'); n.image = image; t.nodes.active = n; n.select = True
    if glow:
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; e = t.nodes.new('ShaderNodeEmission'); t.links.new(a.outputs['Color'], e.inputs['Color']); t.links.new(e.outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL').inputs['Surface'])


def finish(name, d, work):
    scene = bpy.context.scene; scene.render.engine = 'CYCLES'; size = d['size']
    high = obj('high', d['v'], d['f'], d.get('high_uv'), d['c'])
    if 'low' in d: low = obj('low', *d['low'])
    else:
        plain = d.get('plain', (d['v'], d['f'])); low = obj('low', *plain); bpy.context.view_layer.objects.active = low; low.select_set(True)
        m = low.modifiers.new('less', 'DECIMATE'); m.ratio = min(1, d['tris'] / (2 * len(plain[1]))); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='less')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=.006, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
        low.data.polygons.foreach_set('use_smooth', [True] * len(low.data.polygons))
    for i, (v, f) in enumerate(d['beside']): obj(f'beside{i}', v, f)
    scene.world = bpy.data.worlds.new('w'); scene.world.light_settings.distance = .05

    def bake(kind, samples, data=True):
        im = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; own = 'relief' in d; paint_with(high if own else low, im)
        bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); low.select_set(not own); low.hide_render = own; bpy.context.view_layer.objects.active = high if own else low; scene.cycles.samples = samples
        for o in scene.objects:
            if o.name.startswith('beside'): o.hide_render = kind != 'AO'
        bpy.ops.object.bake(type=kind, use_selected_to_active=not own, cage_extrusion=d['reach'], max_ray_distance=d['reach'] * 2.5, margin=10, margin_type='EXTEND', use_clear=True)
        a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(size, size, 4)[..., :3].astype(float)
    paint_with(high, glow=d['c'] is not None)
    normal = d['relief'] if 'relief' in d else bake('NORMAL', 4) * 2 - 1
    colour = d['colour'] if d['c'] is None else bake('EMIT', 2)
    shade = bake('AO', 40)[..., :1]
    # Where a ray found nothing the picture is black: take what is beside it.
    gone = (np.abs(normal + 1).sum(2) < .02) | (normal[..., 2] < .08) if 'relief' not in d else np.zeros((size, size), bool)
    if d['c'] is not None: gone |= colour.sum(2) < 2e-4
    for _ in range(40):
        if not gone.any(): break
        have = ~gone; total = np.zeros((size, size)); sums = [np.zeros_like(x) for x in (normal, colour, shade)]
        for ax, by in ((0, 1), (0, -1), (1, 1), (1, -1)):
            h = np.roll(have, by, ax); total += h
            for q, x in zip(sums, (normal, colour, shade)): q += np.roll(x, by, ax) * h[..., None]
        new = gone & (total > 0)
        for q, x in zip(sums, (normal, colour, shade)): x[new] = (q / np.maximum(total, 1)[..., None])[new]
        gone &= ~new
    if 'slope' in d:
        n = normal; n[..., :2] = n[..., :2] / np.maximum(n[..., 2:], .15) + d['slope']; n[..., 2] = 1
    normal = normal / np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-6)
    colour = np.clip(colour, 0, 1) * (.32 + .68 * np.clip(shade, 0, 1) ** 1.15)
    # One point for each corner that has its own place in the picture
    m = low.data; m.calc_loop_triangles(); n = len(m.loops)
    vi = np.empty(n, np.int32); m.loops.foreach_get('vertex_index', vi); uv = np.empty(n * 2, np.float32); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    co = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
    tri = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('loops', tri)
    key = np.c_[vi, np.round(uv * 16384).astype(int)]; _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel()
    if 'lw' in d: w = d['lw']
    else:  # The weights of the nearest point of the fine model
        from mathutils.kdtree import KDTree
        kd = KDTree(len(d['v'])); [kd.insert(p, i) for i, p in enumerate(d['v'])]; kd.balance(); w = d['w'][[kd.find(p)[1] for p in co]]
    np.savez(os.path.join(work, 'part_' + name + '.npz'), v=co[vi[first]], n=no[vi[first]], uv=uv[first], w=w[vi[first]], f=back[tri].reshape(-1, 3), colour=colour.astype(np.float32), normal=normal.astype(np.float32), **{'x_' + k: v for k, v in d['extra'].items()})
    print('PART', name, 'points', len(first), 'triangles', len(tri) // 3, 'fine', len(d['f']) * 2)


if __name__ == '__main__':
    name, work = sys.argv[sys.argv.index('--') + 1:][:2]; bpy.ops.wm.read_factory_settings(use_empty=True)
    kind, _, side = name.partition('_')
    finish(name, hand(side) if kind == 'hand' else boot(side) if kind == 'boot' else torso() if kind == 'torso' else cloth(name, work), work)
