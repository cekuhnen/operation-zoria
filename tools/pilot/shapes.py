"""Small helpers to sculpt with distance fields. Lengths are metres; points are arrays of shape (n, 3)."""
import numpy as np


def V(*p):
    return np.array(p, dtype=np.float64)


def unit(v):
    return v / np.linalg.norm(v)


def turn(axis, a):
    """The matrix that turns by `a` round `axis`."""
    x, y, z = unit(np.asarray(axis, float))
    c, s, k = np.cos(a), np.sin(a), 1 - np.cos(a)
    return np.array([[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]])


def smin(a, b, k):
    """The nearer of two surfaces, with a soft fillet of about size k where they meet."""
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def smax(a, b, k):
    return -smin(-a, -b, k)


def cone(p, a, b, ra, rb):
    """A bone with round ends: thickness ra at a, rb at b. Also gives how far along each point is, 0 to 1."""
    ab = b - a
    h = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - h[:, None] * ab, axis=1) - (ra + (rb - ra) * h), h


def ball(p, c, r, m=None):
    """An ellipsoid with radii r, its axes the columns of m."""
    q = (p - c) if m is None else (p - c) @ m
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def box(p, c, half, soft, m=None):
    q = np.abs((p - c) if m is None else (p - c) @ m) - (np.asarray(half) - soft)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - soft


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(p, size, seed=0):
    """Soft, even noise between about -1 and 1."""
    r = np.random.default_rng(seed)
    out = np.zeros(len(p))
    for _ in range(14):
        d = unit(r.normal(size=3))
        out += np.sin(p @ d * (2 * np.pi / size) * r.uniform(0.6, 1.5) + r.uniform(0, 6.28))
    return out / 4.5


def mesh(field, low, high, voxel, chunk=400000):
    """Points and four-sided faces of the surface where `field(points)` is zero."""
    import openvdb
    low, high = np.asarray(low, float), np.asarray(high, float)
    n = np.ceil((high - low) / voxel).astype(int) + 1
    axes = [low[i] + np.arange(n[i]) * voxel for i in range(3)]
    p = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([field(p[i:i + chunk]) for i in range(0, len(p), chunk)]).reshape(n)
    band = voxel * 4
    grid = openvdb.FloatGrid(band)
    grid.copyFromArray(np.clip(d, -band, band).astype(np.float32))
    v, f = grid.convertToQuads(0.0)
    return low + np.asarray(v, float) * voxel, np.asarray(f)[:, ::-1]
