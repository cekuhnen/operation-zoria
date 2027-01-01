"""Puts all parts of the pilot into one light model for the game, with one picture for the colours and one for the fine shape."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import bpy
import numpy as np
from pose import DESK, FULL, IDLE, MUG, P

work, out, *more = sys.argv[sys.argv.index('--') + 1:]; mug = more == ['mug']; os.makedirs(out, exist_ok=True)
TILE, WIDE, HIGH = 1024, 4, 2
PLACE = {'hand_right': (0, 0, 1), 'hand_left': (1, 0, 1), 'arm_right': (2, 0, 1), 'arm_left': (3, 0, 1), 'leg_right': (0, 1, 1), 'leg_left': (1, 1, 1), 'torso': (2, 1, 1), 'boot_right': (3, 1, .5), 'boot_left': (3.5, 1, .5)}
if mug: PLACE, WIDE, HIGH = {'hand_mug': (0, 0, 1)}, 1, 1  # The hand that holds the mug is a model of its own.
BONES = 14
colour = np.zeros((TILE * HIGH, TILE * WIDE, 3), np.float32); normal = np.zeros_like(colour); normal[..., 2] = 1
v, n, uv, w, f, extra, count = [], [], [], [], [], {}, 0
for name, (x, y, k) in PLACE.items():
    d = np.load(os.path.join(work, f'part_{name}.npz')); size = d['colour'].shape[0]; assert size == TILE * k, name
    px, py = int(x * TILE), int(y * TILE); colour[py:py + size, px:px + size] = d['colour']; normal[py:py + size, px:px + size] = d['normal']
    v.append(d['v']); n.append(d['n']); uv.append((np.clip(d['uv'], .5 / size, 1 - .5 / size) * k + [x, y]) / [WIDE, HIGH]); w.append(d['w']); f.append(d['f'] + count); count += len(d['v'])
    extra |= {k2[2:]: np.asarray(d[k2]).round(5).tolist() for k2 in d.files if k2.startswith('x_') and k2 != 'x_sole'}
v, n, uv, w, f = map(np.concatenate, (v, n, uv, w, f)); assert count < 65536
# At most four bones for each point
order = np.argsort(-w, 1)[:, :4]; part = np.take_along_axis(w, order, 1); part = part / part.sum(1, keepdims=True); q = np.round(part * 255).astype(int); q[:, 0] += 255 - q.sum(1)
low, high = v.min(0), v.max(0)
head = json.dumps({'points': count, 'triangles': len(f), 'low': low.tolist(), 'high': high.tolist(), 'extra': extra,
                   # The pose it was made in. A test compares it with the game's, so that they cannot drift apart.
                   'made': {k: MUG[k] for k in MUG if k != 'about'} if mug else {**{k: P[k] for k in P if k != 'about'}, 'throttle': [DESK[0], DESK[1], IDLE, FULL]}}, separators=(',', ':')).encode()
head += b' ' * (-(len(head) + 4) % 4)
pad = lambda a: np.c_[a, np.zeros(len(a), a.dtype)]
with open(os.path.join(out, 'mug.bin' if mug else 'body.bin'), 'wb') as o:
    o.write(np.uint32(len(head)).tobytes()); o.write(head)
    o.write(pad(np.round((v - low) / (high - low) * 65535).astype('<u2')).tobytes()); o.write(pad(np.round(np.clip(n, -1, 1) * 32767).astype('<i2')).tobytes())
    o.write(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes()); o.write(order.astype(np.uint8).tobytes()); o.write(q.astype(np.uint8).tobytes()); o.write(f.astype('<u2').tobytes())


def save(name, a, quality):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0]); im.pixels.foreach_set(np.dstack([a, np.ones(a.shape[:2])]).astype(np.float32).ravel())
    im.filepath_raw = os.path.join(out, ('mug-' if mug else '') + name + '.webp'); im.file_format = 'WEBP'; im.save(quality=quality)
c = np.clip(colour, 0, 1); save('colour', np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055), 86); save('normal', normal * .5 + .5, 88)
print('PACKED points', count, 'triangles', len(f), {p: round(os.path.getsize(os.path.join(out, p)) / 1e6, 2) for p in os.listdir(out)}, 'extra', list(extra))
