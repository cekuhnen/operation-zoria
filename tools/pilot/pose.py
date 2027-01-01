"""Where every joint is in the pose the body is sculpted in: the stick upright, the throttle in the middle of its way, the pedals level."""
import json, os, re
import numpy as np
from shapes import V, turn, unit

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', '..', 'src', 'cockpit')
P = json.load(open(os.path.join(SRC, 'pilot.json')))
_seat = open(os.path.join(SRC, 'seat.ts')).read()
_num = lambda name, key: float(re.search(r'export const %s = \{[^}]*\b%s: (-?[\d.]+)' % (name, key), _seat)[1])
DESK = V(-_num('DESK', 'x'), _num('DESK', 'y'), 0)
IDLE, FULL = _num('THROTTLE', 'idle'), _num('THROTTLE', 'full')
STICK = V(*P['stick'])


def bend(a, b, first, second, pole):
    w = b - a; d = np.linalg.norm(w); w = w / d; d = min(max(d, abs(first - second) + 1e-4), first + second - 1e-4)
    along = (first ** 2 - second ** 2 + d * d) / (2 * d); o = unit(pole - w * (pole @ w))
    return a + w * along + o * np.sqrt(max(0, first ** 2 - along ** 2))


def throttle(t):
    """The frame of the throttle's grip: how it is turned, and where it stands."""
    return turn(V(1, 0, 0), .2 - .4 * t), DESK + V(0, 0, IDLE + (FULL - IDLE) * t)


MUG = json.load(open(os.path.join(SRC, '..', 'render', 'mug.json')))


def holding():
    """The frame of the mug's handle, and the right arm of a standing pilot who holds it, as in `coffee.ts`."""
    r, at = turn(V(0, 1, 0), MUG['turn']), V(*MUG['at']); a, b = V(*P['shoulder']), r @ V(*MUG['wrist']) + at
    return r, at, (a, bend(a, b, P['upper'], P['fore'], V(*MUG['elbow'])), b)


def limb(name, t=None, pitch=0, roll=0, push=0):
    """Root, middle and end of a limb, the lengths of its bones, and the side its middle joint points to."""
    kind, side = name.split('_'); s = 1 if side == 'right' else -1; m = V(s, 1, 1)
    if kind == 'leg':
        a, b, x, y, pole = V(*P['hip']) * m, V(*P['ankle']) * m - V(0, 0, push), P['thigh'], P['shin'], V(*P['knee']) * m
    else:
        a, x, y, pole = V(*P['shoulder']) * m, P['upper'], P['fore'], V(*P['elbow'][side])
        if s > 0: b = turn(V(1, 0, 0), pitch * .1) @ turn(V(0, 0, 1), -roll * .1) @ V(*P['onStick']) + STICK
        else: r, at = throttle(P['rest']['throttle'] if t is None else t); b = r @ V(*P['onThrottle']) + at
    return a, bend(a, b, x, y, pole), b, x, y, pole


if __name__ == '__main__':
    def angle(a, m, b): return round(float(np.degrees(np.arccos(unit(a - m) @ unit(b - m)))))
    for args in [('arm_right',), ('arm_right', None, 1, 1), ('arm_right', None, -1, -1), ('arm_right', None, -1, 1), ('arm_left', 0), ('arm_left', .3), ('arm_left', .6), ('arm_left', 1), ('leg_right',)]:
        a, m, b, *_ = limb(*args); print(args, 'joint', m.round(3), 'end', b.round(3), 'angle', angle(a, m, b))
