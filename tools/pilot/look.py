"""Quick pictures of the parts, to judge them while working."""
import bpy, math
import numpy as np
from mathutils import Matrix, Vector


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add(name, v, f, color=None, smooth=True, rough=.85, flat=(.5, .5, .5)):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in q) for q in f]); m.update()
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    mat = bpy.data.materials.new(name); mat.use_nodes = True; b = mat.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    b.inputs['Base Color'].default_value = (*flat, 1)
    if color is not None:
        a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[color, np.ones(len(color))].astype(np.float32).ravel())
        n = mat.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Col'; mat.node_tree.links.new(n.outputs['Color'], b.inputs['Base Color'])
    m.materials.append(mat)
    return o


def shoot(path, eye, target, fov=35, size=(700, 700), samples=24, up=(0, 1, 0), sun=(.5, 1, .6)):
    s = bpy.context.scene
    for o in [o for o in s.objects if o.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(o)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam
    e, t = Vector(eye), Vector(target); back = (e - t).normalized(); x = Vector(up).cross(back).normalized(); y = back.cross(x)
    cam.matrix_world = Matrix.Translation(e) @ Matrix((x, y, back)).transposed().to_4x4()
    cam.data.angle = math.radians(fov); cam.data.clip_start = .005
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 3.2; l.data.angle = .1; s.collection.objects.link(l)
    l.rotation_mode = 'QUATERNION'; l.rotation_quaternion = Vector(sun).to_track_quat('Z', 'Y')
    if not s.world: s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True; bg = s.world.node_tree.nodes.get('Background') or s.world.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (.55, .62, .7, 1); bg.inputs[1].default_value = .55
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'Standard'
    s.render.filepath = path; bpy.ops.render.render(write_still=True)
