export interface Vec3 { x: number; y: number; z: number }
export interface Quat { x: number; y: number; z: number; w: number }

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
export const cross = (a: Vec3, b: Vec3): Vec3 =>
  v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const scale = (a: Vec3, k: number): Vec3 => v3(a.x * k, a.y * k, a.z * k);
export const norm = (a: Vec3): Vec3 => scale(a, 1 / (len(a) || 1));
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (lo: number, hi: number, x: number) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

export const qmul = (a: Quat, b: Quat): Quat => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});
export const qnorm = (q: Quat): Quat => {
  const k = 1 / Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x * k, y: q.y * k, z: q.z * k, w: q.w * k };
};
export const rotate = (q: Quat, v: Vec3): Vec3 => {
  const u = v3(q.x, q.y, q.z), t = scale(cross(u, v), 2), c = cross(u, t);
  return v3(v.x + q.w * t.x + c.x, v.y + q.w * t.y + c.y, v.z + q.w * t.z + c.z);
};
/** Wings-level attitude. Heading is clockwise from north (-Z), pitch is nose-up, radians. */
export const fromHeadingPitch = (heading: number, pitch: number): Quat => qmul(
  { x: 0, y: Math.sin(-heading / 2), z: 0, w: Math.cos(heading / 2) },
  { x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) },
);
