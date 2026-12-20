# Fire and smoke simulated in Blender (Mantaflow) and rendered to frames for the game's flipbooks.
#   Blender --factory-startup -b -P sim.py -- barrel|blast <outdir> [--res N] [--only f,f,f] [--nobake]
# One render carries everything: the fire's own light goes to RED, a lamp lights the smoke in GREEN,
# and alpha is how much the smoke hides. pack.py turns the frames into one sheet.
import bpy, sys, os, math
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]
kind, out = A[0], os.path.abspath(A[1])
opt = lambda k, d: A[A.index(k) + 1] if k in A else d
SPEC = {
    # dom: domain size (m); frames: simulated; first: first frame kept; view: (centre z, height, aspect w/h); px: cell height
    'barrel': dict(dom=(1.1, 1.1, 2.0), res=160, frames=112, view=(0.80, 1.6, 0.5), px=256, start=33, step=1),
    'blast':  dict(dom=(8, 8, 8), res=144, frames=64, view=(3.2, 6.8, 1.0), px=256, start=1, step=1),
}[kind]
res = int(opt('--res', SPEC['res']))
# (loading factory settings wipes the add-ons' unpacked packages, so never in the user's own profile)
if not os.environ.get('BLENDER_USER_RESOURCES'): sys.exit('Set BLENDER_USER_RESOURCES to a scratch folder first')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 24; sc.frame_start = 1; sc.frame_end = SPEC['frames']
dx, dy, dz = SPEC['dom']

bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, dz / 2 - (0.06 if kind == 'barrel' else 0.1)))
dom = bpy.context.object; dom.name = 'Domain'; dom.scale = (dx, dy, dz)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
m = dom.modifiers.new('Fluid', 'FLUID'); m.fluid_type = 'DOMAIN'; d = m.domain_settings
d.domain_type = 'GAS'; d.resolution_max = res
d.cache_type = 'ALL'; d.cache_directory = os.path.join(out, f'cache_{res}'); d.cache_frame_start = 1; d.cache_frame_end = SPEC['frames']
d.use_adaptive_timesteps = True; d.cfl_condition = 3; d.timesteps_max = 6
for s in ('front', 'back', 'left', 'right', 'top'): setattr(d, f'use_collision_border_{s}', False)
d.use_collision_border_bottom = kind == 'blast'

def flow(name, **kw):
    o = bpy.context.object; o.name = name; o.hide_render = True
    f = o.modifiers.new('Fluid', 'FLUID'); f.fluid_type = 'FLOW'; s = f.flow_settings
    s.flow_type = 'BOTH'; s.flow_behavior = 'INFLOW'; s.smoke_color = (1, 1, 1)
    for k, v in kw.items(): setattr(s, k, v)
    return o, s
def noise(s, size, speed):
    t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = size; t.contrast = 2.2; t.intensity = 0.95
    s.use_texture = True; s.noise_texture = t; s.texture_size = 1
    s.texture_offset = 0; s.keyframe_insert('texture_offset', frame=1)
    s.texture_offset = speed * SPEC['frames'] / 24; s.keyframe_insert('texture_offset', frame=SPEC['frames'])

if kind == 'barrel':
    # The burning wood at the drum's rim: separate tongues, each flaring and dying on its own time.
    import random; random.seed(3)
    for i in range(7):
        a = i * 2.4; r = 0 if i == 0 else 0.13
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=0.045, location=(math.cos(a) * r, math.sin(a) * r, 0.03))
        o, s = flow(f'Tongue{i}', fuel_amount=1.0, density=0.06, temperature=1.0, surface_distance=0.4, use_initial_velocity=True, velocity_coord=(0, 0, 0.5))
        f = 1
        while f < SPEC['frames']:
            s.fuel_amount = random.choice((0.25, 0.6, 1.0, 1.4, 1.8)); s.keyframe_insert('fuel_amount', frame=f); f += random.randint(4, 9)
    d.alpha = 0.1; d.beta = 3.0; d.vorticity = 0.3
    d.burning_rate = 0.5; d.flame_smoke = 0.12; d.flame_vorticity = 0.8; d.flame_ignition = 1.2; d.flame_max_temp = 2.6
    d.use_dissolve_smoke = True; d.dissolve_speed = 24
    bpy.ops.object.effector_add(type='TURBULENCE', location=(0, 0, 0.8)); e = bpy.context.object.field; e.strength = 2.2; e.size = 0.25; e.flow = 0.3
else:
    # A charge at the ground: several lobes of fuel thrown out and up at once, burnt in a moment.
    import random; random.seed(7)
    for i in range(9):
        a = i * 2.4; r = 0 if i == 0 else 0.55
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.62 if i == 0 else random.uniform(0.28, 0.48), location=(math.cos(a) * r, math.sin(a) * r, 0.5 + random.uniform(-0.1, 0.35)))
        v = (math.cos(a) * r * random.uniform(22, 48), math.sin(a) * r * random.uniform(22, 48), random.uniform(14, 34) if i else 30)
        o, s = flow(f'Lobe{i}', fuel_amount=3.4, density=1.6, temperature=2.0, surface_distance=0.8, use_initial_velocity=True, velocity_coord=v)
        noise(s, 0.6, 3)
        s.use_inflow = True; s.keyframe_insert('use_inflow', frame=1)
        s.keyframe_insert('use_inflow', frame=4); s.use_inflow = False; s.keyframe_insert('use_inflow', frame=5 + i % 3)
    d.alpha = 0.25; d.beta = 1.5; d.vorticity = 0.35
    d.burning_rate = 0.2; d.flame_smoke = 1.6; d.flame_vorticity = 0.9; d.flame_ignition = 1.5; d.flame_max_temp = 3
    d.use_dissolve_smoke = True; d.dissolve_speed = 110
    bpy.ops.object.effector_add(type='TURBULENCE', location=(0, 0, 3)); e = bpy.context.object.field; e.strength = 9; e.size = 1.6; e.flow = 0.4

# Material: smoke scatters and hides; fire adds red only.
mat = bpy.data.materials.new('Gas'); mat.use_nodes = True; n = mat.node_tree; n.nodes.clear()
N = n.nodes.new; L = n.links.new
o = N('ShaderNodeOutputMaterial'); pv = N('ShaderNodeVolumePrincipled')
pv.inputs['Color'].default_value = (0.75, 0.75, 0.75, 1); pv.inputs['Density'].default_value = 0; pv.inputs['Density Attribute'].default_value = ''
den = N('ShaderNodeAttribute'); den.attribute_name = 'density'; fl = N('ShaderNodeAttribute'); fl.attribute_name = 'flame'
k = N('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = {'barrel': 5.0, 'blast': 9.0}[kind]
p = N('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = {'barrel': 1.8, 'blast': 1.7}[kind]
g = N('ShaderNodeMath'); g.operation = 'MULTIPLY'; g.inputs[1].default_value = {'barrel': 9.0, 'blast': 2.6}[kind]
L(den.outputs['Fac'], k.inputs[0]); L(k.outputs[0], pv.inputs['Density'])
L(fl.outputs['Fac'], p.inputs[0]); L(p.outputs[0], g.inputs[0]); L(g.outputs[0], pv.inputs['Emission Strength'])
pv.inputs['Emission Color'].default_value = (1, 0, 0, 1)
L(pv.outputs[0], o.inputs['Volume']); dom.data.materials.append(mat)

# Light for the smoke: a soft key from above and the left, a weak fill all round, green only.
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0, 1, 0, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.35
sun = bpy.data.lights.new('Key', 'SUN'); sun.color = (0, 1, 0); sun.energy = 3.2; sun.angle = 0.3
so = bpy.data.objects.new('Key', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(38), math.radians(-32), 0)

cz, h, asp = SPEC['view']
cam = bpy.data.cameras.new('Cam'); co = bpy.data.objects.new('Cam', cam); sc.collection.objects.link(co); sc.camera = co
cam.type = 'ORTHO'; cam.ortho_scale = h * max(1, asp); co.location = (0, -dy * 2, cz); co.rotation_euler = (math.pi / 2, 0, 0)
r = sc.render; r.resolution_y = SPEC['px'] * 2; r.resolution_x = int(SPEC['px'] * 2 * asp); r.film_transparent = True
r.engine = 'CYCLES'; c = sc.cycles; c.samples = 48; c.use_denoising = True; c.volume_bounces = 1; c.volume_step_rate = 1
cp = bpy.context.preferences.addons['cycles'].preferences; cp.compute_device_type = 'METAL'; cp.get_devices()
for dv in cp.devices: dv.use = dv.type == 'METAL'
c.device = 'GPU'
sc.view_settings.view_transform = 'Raw'
r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'

os.makedirs(out, exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, f'{kind}.blend'))
if '--nobake' not in A:
    bpy.context.view_layer.objects.active = dom; dom.select_set(True)
    import time; t = time.time()
    with bpy.context.temp_override(object=dom, active_object=dom, scene=sc): bpy.ops.fluid.bake_all()
    print('BAKED', round(time.time() - t), 's', tuple(d.domain_resolution), flush=True)
only = opt('--only', None)
frames = [int(x) for x in only.split(',')] if only else range(SPEC['start'], SPEC['frames'] + 1, SPEC['step'])
for f in frames:
    sc.frame_set(f); r.filepath = os.path.join(out, 'exr', f'{f:04d}.exr'); bpy.ops.render.render(write_still=True)
print('RENDERED', len(list(frames)), flush=True)
