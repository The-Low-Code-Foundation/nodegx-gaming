"""
The pet cat and dog (round 18, task 04), built from a script so they can be built again.

  blender --background --python tools/pets/build_pets.py                      # writes assets/animals/pet-cat.glb, pet-dog.glb
  blender --background --python tools/pets/build_pets.py -- --render OUT_DIR  # and renders stills into OUT_DIR

The look is the round's artboard "B" (tasks/art/pets-B.jpg): smooth, rounded, a big head, big glossy eyes, short legs,
like a soft vinyl toy. Every part is a smooth ellipsoid, capsule or cone with a plain colour; no textures.

The rules the game needs (tasks/R18-04-new-cat-and-dog.md):
- One armature each. No scale anywhere: not on the armature, not on a bone, not in a clip. Bones only turn; the hips
  also move (up and down, a little forward and back). The old dog grew as it walked because its clips moved leg bones.
- Clips loop and stay in place: the game moves the pet.
- Colours are materials by part (coat, belly, stripe, ear, nose, eye, shine, cheek): the game recolours them by the
  coat it picks (pets.mjs PETS `coats`). Built in the first coat.
- The model faces +Z in glTF (-Y in Blender), up is +Y, the ground is y = 0, and it stands about knee high.

Blinks and closed eyes: each eye is a dark disc on its own bone. Turning the bone 90 degrees shows the disc edge-on, a
thin dark line, which reads as a closed eye in this style.
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '..', '..'))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RENDER = argv[argv.index('--render') + 1] if '--render' in argv else None
FPS = 30

def rgb(hex_):
    """sRGB hex to linear RGBA (glTF colour factors are linear)."""
    return tuple((((hex_ >> s) & 255) / 255) ** 2.2 for s in (16, 8, 0)) + (1.0,)

# ---- the two animals, as numbers (metres, Blender axes: x across, -y forward, z up) ----
CAT = dict(
    name='cat',
    coat={'coat': 0xE8913A, 'belly': 0xFCE6C8, 'stripe': 0xC4661E, 'ear': 0xF4A9B4, 'nose': 0xEE8F9C, 'eye': 0x2A1A14, 'shine': 0xFFFFFF, 'cheek': 0xF6A8A0},
    body=dict(c=(0, 0.0, 0.17), r=(0.085, 0.14, 0.08)),
    head=dict(c=(0, -0.15, 0.30), r=(0.118, 0.105, 0.105)),
    leg=dict(x=0.048, front=-0.075, back=0.085, top=0.15, len=0.13, r=0.03),
    tail=dict(n=4, start=(0, 0.125, 0.2), step=(0, 0.032, 0.036), r=0.027, curl=16),
    ears='cat', muzzle=dict(r=(0.045, 0.03, 0.03), z=-0.04), nose_r=0.013,
)
DOG = dict(
    name='dog',
    coat={'coat': 0xE0AE62, 'belly': 0xF8E2B8, 'stripe': 0xE0AE62, 'ear': 0xC98E45, 'nose': 0x2B2220, 'eye': 0x2A1A14, 'shine': 0xFFFFFF, 'cheek': 0xF4A49A},
    body=dict(c=(0, 0.0, 0.2), r=(0.1, 0.165, 0.095)),
    head=dict(c=(0, -0.18, 0.355), r=(0.135, 0.12, 0.122)),
    leg=dict(x=0.058, front=-0.095, back=0.1, top=0.18, len=0.155, r=0.036),
    tail=dict(n=3, start=(0, 0.16, 0.23), step=(0, 0.03, 0.04), r=0.024, curl=-8),
    ears='dog', muzzle=dict(r=(0.062, 0.05, 0.045), z=-0.05), nose_r=0.022,
)

MATS = ['coat', 'belly', 'stripe', 'ear', 'nose', 'eye', 'shine', 'cheek']

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, hex_, rough=0.55):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = rgb(hex_)
    b.inputs['Roughness'].default_value = 0.15 if name in ('eye', 'shine', 'nose') else rough
    return m

# ---- building parts: each part is a list of (vertices, faces, material, weights) merged into one mesh ----
class Builder:
    def __init__(self):
        self.bm = bmesh.new()
        self.weights = []  # per vertex: {bone: w}
        self.mat_of = []   # per face: material index

    def add(self, make, mat, weigh, matrix=Matrix()):
        """`make(bm)` makes geometry in a fresh bmesh; it is transformed, appended, and weighted by `weigh(co)`."""
        tmp = bmesh.new()
        make(tmp)
        tmp.transform(matrix)
        offset = len(self.bm.verts)
        vmap = []
        for v in tmp.verts:
            nv = self.bm.verts.new(v.co)
            vmap.append(nv)
            self.weights.append(weigh(v.co.copy()))
        self.bm.verts.ensure_lookup_table()
        for f in tmp.faces:
            try:
                self.bm.faces.new([vmap[v.index] for v in f.verts])
                self.mat_of.append(MATS.index(mat))
            except ValueError:
                pass
        tmp.free()

def sphere(seg=28, ring=18):
    return lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1.0)

def cone(seg=20):
    return lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=1.0, radius2=0.0, depth=1.0)

def ellipsoid(c, r, rot=Matrix()):
    return Matrix.Translation(Vector(c)) @ rot @ Matrix.Diagonal((r[0], r[1], r[2], 1.0))

def capsule(a, b, r):
    """A long sphere from point a to point b (radius r)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((r, r, d.length / 2 + r, 1.0))

def decal(c, r, u, long_hint, length, width, thick):
    """A thin patch lying on an ellipsoid's surface (centre c, radii r), in direction u from the centre, its length
    along `long_hint` (made to lie flat on the surface). Length, width and thickness are half-sizes, like radii."""
    c, r, u = Vector(c), Vector(r), Vector(u).normalized()
    t = 1 / math.sqrt(sum((u[i] / r[i]) ** 2 for i in range(3)))
    p = c + u * t
    n = Vector(((p - c)[i] / r[i] ** 2 for i in range(3))).normalized()
    l = (Vector(long_hint) - n * n.dot(Vector(long_hint))).normalized()
    a = n.cross(l)
    m = Matrix((a * width, l * length, n * thick)).transposed().to_4x4()
    return Matrix.Translation(p - n * thick * 0.7) @ m

def rigid(bone):
    return lambda co: {bone: 1.0}

def between(b0, b1, y0, y1):
    """Weights blending from bone b0 (at y0) to b1 (at y1) along y: the body bends smoothly between them."""
    def w(co):
        t = min(1, max(0, (co.y - y0) / (y1 - y0)))
        t = t * t * (3 - 2 * t)
        return {b0: 1 - t, b1: t}
    return w

def build(spec):
    B = Builder()
    body, head, leg, tail = spec['body'], spec['head'], spec['leg'], spec['tail']
    bc, br = Vector(body['c']), Vector(body['r'])
    hc, hr = Vector(head['c']), Vector(head['r'])
    # The joints (Blender axes, facing -y).
    J = {
        'root': Vector((0, 0, 0)),
        'hips': Vector((0, bc.y + br.y * 0.55, bc.z)),
        'chest': Vector((0, bc.y - br.y * 0.05, bc.z + 0.005)),
        'neck': Vector((0, bc.y - br.y * 0.7, bc.z + br.z * 0.45)),
        'head': Vector((0, hc.y + 0.02, hc.z - hr.z * 0.55)),
    }
    # Body: one smooth ellipsoid, bent between hips and chest; a belly patch under it.
    B.add(sphere(), 'coat', between('hips', 'chest', J['hips'].y - 0.02, J['chest'].y - 0.06), ellipsoid(bc, br))
    B.add(sphere(), 'belly', between('hips', 'chest', J['hips'].y - 0.02, J['chest'].y - 0.06),
          ellipsoid(bc + Vector((0, -br.y * 0.35, -br.z * 0.35)), (br.x * 0.72, br.y * 0.5, br.z * 0.6)))
    # Neck: a short capsule from the chest into the head.
    B.add(sphere(20, 12), 'coat', rigid('neck'), capsule(J['neck'], J['head'] + Vector((0, 0, 0.02)), br.x * 0.62))
    # Head: big and round, with a muzzle, a nose, eyes, cheeks and ears.
    B.add(sphere(32, 20), 'coat', rigid('head'), ellipsoid(hc, hr))
    mz = spec['muzzle']
    front = hc.y - hr.y
    mc = Vector((0, front + mz['r'][1] * (1.0 if spec['ears'] == 'cat' else 0.55), hc.z + mz['z']))
    if spec['ears'] == 'cat':
        for s in (-1, 1):
            B.add(sphere(), 'belly', rigid('head'), ellipsoid(mc + Vector((s * mz['r'][0] * 0.5, 0, 0)), (mz['r'][0] * 0.62, mz['r'][1], mz['r'][2])))
        B.add(sphere(16, 10), 'nose', rigid('head'), ellipsoid(mc + Vector((0, -mz['r'][1] * 0.75, mz['r'][2] * 0.75)), (spec['nose_r'] * 1.2, spec['nose_r'] * 0.7, spec['nose_r'] * 0.8)))
    else:
        B.add(sphere(), 'belly', rigid('head'), ellipsoid(mc, mz['r']))
        B.add(sphere(16, 10), 'nose', rigid('head'), ellipsoid(mc + Vector((0, -mz['r'][1] * 0.85, mz['r'][2] * 0.55)), (spec['nose_r'] * 1.25, spec['nose_r'] * 0.8, spec['nose_r'] * 0.9)))
        # A blaze up the forehead (the coat's colour unless the coat says otherwise).
        B.add(sphere(), 'stripe', rigid('head'), ellipsoid(hc + Vector((0, -hr.y * 0.86, hr.z * 0.3)), (hr.x * 0.16, hr.y * 0.2, hr.z * 0.55)))
    eyes = {}
    for s, side in ((-1, 'R'), (1, 'L')):
        ec = Vector((s * hr.x * 0.42, front + hr.y * 0.16, hc.z + hr.z * 0.08))
        eyes[side] = ec
        er = hr.x * 0.2
        B.add(sphere(24, 16), 'eye', rigid('eye_' + side), ellipsoid(ec, (er * 0.9, er * 0.32, er * 1.05)))
        B.add(sphere(12, 8), 'shine', rigid('eye_' + side), ellipsoid(ec + Vector((s * -er * 0.28, -er * 0.3, er * 0.38)), (er * 0.3, er * 0.06, er * 0.3)))
        B.add(sphere(16, 10), 'cheek', rigid('head'), ellipsoid(Vector((s * hr.x * 0.62, front + hr.y * 0.3, hc.z - hr.z * 0.3)), (hr.x * 0.17, hr.y * 0.06, hr.z * 0.11)))
    ears = {}
    for s, side in ((-1, 'R'), (1, 'L')):
        if spec['ears'] == 'cat':
            base = hc + Vector((s * hr.x * 0.55, 0.005, hr.z * 0.72))
            tilt = Matrix.Rotation(math.radians(-s * 18), 4, 'Y')
            ears[side] = (base, base + tilt.to_3x3() @ Vector((0, 0, 0.09)))
            B.add(cone(), 'coat', rigid('ear_' + side), Matrix.Translation(base + tilt.to_3x3() @ Vector((0, 0, 0.04))) @ tilt @ Matrix.Diagonal((0.045, 0.022, 0.085, 1)))
            B.add(cone(), 'ear', rigid('ear_' + side), Matrix.Translation(base + tilt.to_3x3() @ Vector((0, -0.012, 0.032))) @ tilt @ Matrix.Diagonal((0.03, 0.012, 0.06, 1)))
        else:
            base = hc + Vector((s * hr.x * 0.8, 0.012, hr.z * 0.5))
            ears[side] = (base, base + Vector((s * 0.02, 0, -0.1)))
            rot = Matrix.Rotation(math.radians(-s * 12), 4, 'Y')
            B.add(sphere(), 'ear', rigid('ear_' + side), Matrix.Translation(base + Vector((s * 0.016, 0, -0.058))) @ rot @ Matrix.Diagonal((0.024, 0.058, 0.09, 1)))
    if spec['ears'] == 'cat':
        # Tabby stripes on the forehead and the back (the coat's colour on a plain coat).
        for dx in (-0.3, 0, 0.3):
            B.add(sphere(12, 8), 'stripe', rigid('head'), decal(hc, hr, (dx, -0.75, 0.9), (0, -0.5, 0.85), 0.024, 0.0055, 0.006))
        for k in (-0.6, -0.15, 0.3, 0.75):
            B.add(sphere(16, 8), 'stripe', between('hips', 'chest', J['hips'].y - 0.02, J['chest'].y - 0.06), decal(bc, br, (0, k, 1), (1, 0, 0), br.x * 0.6, 0.008, 0.006))
    # Legs: thigh and shin capsules, a round paw.
    legs = {}
    for end, y in (('F', leg['front']), ('B', leg['back'])):
        for s, side in ((-1, 'R'), (1, 'L')):
            top = Vector((s * leg['x'], bc.y + y, leg['top']))
            knee = top + Vector((0, 0.005 if end == 'F' else -0.01, -leg['len'] * 0.5))
            foot = Vector((s * leg['x'], bc.y + y, leg['r'] * 0.9))
            n = f'{end}{side}'
            legs[n] = (top, knee, foot)
            B.add(sphere(20, 12), 'coat', rigid('thigh_' + n), capsule(top, knee, leg['r'] * 1.1))
            B.add(sphere(20, 12), 'coat', rigid('shin_' + n), capsule(knee, foot, leg['r']))
            B.add(sphere(20, 12), 'belly', rigid('shin_' + n), ellipsoid(foot + Vector((0, -leg['r'] * 0.35, -leg['r'] * 0.25)), (leg['r'] * 1.15, leg['r'] * 1.35, leg['r'] * 0.75)))
    # Tail: a chain of capsules, each on its own bone, curling a little.
    tl = []
    p = Vector(tail['start'])
    step = Vector(tail['step'])
    for i in range(tail['n']):
        q = p + Matrix.Rotation(math.radians(tail['curl'] * i), 3, 'X') @ step
        tl.append((p.copy(), q.copy()))
        B.add(sphere(16, 10), 'coat', rigid(f'tail{i}'), capsule(p, q, tail['r'] * (1 - 0.12 * i)))
        p = q
    if spec['ears'] == 'cat':
        B.add(sphere(16, 10), 'stripe', rigid(f'tail{tail["n"] - 1}'), ellipsoid(p, (tail['r'] * 0.78,) * 3))
    return B, J, eyes, ears, legs, tl

def make(spec):
    clear()
    scene = bpy.context.scene
    scene.render.fps = FPS
    B, J, eyes, ears, legs, tl = build(spec)
    mesh = bpy.data.meshes.new(spec['name'])
    B.bm.to_mesh(mesh)
    B.bm.free()
    for name in MATS:
        mesh.materials.append(material(name, spec['coat'][name]))
    for poly, mi in zip(mesh.polygons, B.mat_of):
        poly.material_index = mi
        poly.use_smooth = True
    body = bpy.data.objects.new(spec['name'], mesh)
    scene.collection.objects.link(body)
    # The armature.
    arm_data = bpy.data.armatures.new(spec['name'] + '_rig')
    arm = bpy.data.objects.new(spec['name'] + '_rig', arm_data)
    scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones
    def bone(name, head, tail, parent=None, roll=0.0):
        b = eb.new(name)
        b.head, b.tail, b.roll = Vector(head), Vector(tail), roll
        if parent:
            b.parent = eb[parent]
        return b
    bone('root', J['root'], J['root'] + Vector((0, 0, 0.05)))
    bone('hips', J['hips'], J['chest'], 'root')
    bone('chest', J['chest'], J['neck'], 'hips')
    bone('neck', J['neck'], J['head'], 'chest')
    bone('head', J['head'], J['head'] + Vector((0, 0, 0.12)), 'neck')
    for side, ec in eyes.items():
        bone('eye_' + side, ec, ec + Vector((0, -0.03, 0)), 'head')
    for side, (a, b) in ears.items():
        bone('ear_' + side, a, b, 'head')
    for n, (top, knee, foot) in legs.items():
        bone('thigh_' + n, top, knee, 'chest' if n[0] == 'F' else 'hips')
        bone('shin_' + n, knee, foot, 'thigh_' + n)
    for i, (a, b) in enumerate(tl):
        bone(f'tail{i}', a, b, f'tail{i - 1}' if i else 'hips')
    bpy.ops.object.mode_set(mode='OBJECT')
    # Skin: the weights from the builder.
    groups = {b.name: body.vertex_groups.new(name=b.name) for b in arm_data.bones}
    for i, w in enumerate(B.weights):
        for bn, v in w.items():
            if v > 0.001:
                groups[bn].add([i], v, 'REPLACE')
    body.parent = arm
    mod = body.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    animate(arm, spec)
    return arm, body

# ---- the clips ----
# A pose: {bone: [(axis, degrees), ...]} turns about Blender's world axes as they are at rest, or about a vector given
# as (x, y, z), each turn after the ones before it ('x' pitches: + is nose
# down for the spine and head, foot back for a leg; 'z' yaws; 'y' rolls), and 'lift': (dx, dy, dz) for the hips.
AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}

def set_pose(arm, pose):
    for pb in arm.pose.bones:
        rest = pb.bone.matrix_local.to_3x3()
        q = Quaternion()
        for axis, deg in pose.get(pb.name, []):
            a = rest.inverted() @ (AX[axis] if isinstance(axis, str) else Vector(axis).normalized())
            q = Quaternion(a, math.radians(deg)) @ q
        pb.rotation_quaternion = q
        pb.location = rest.inverted() @ Vector(pose.get('lift', (0, 0, 0))) if pb.name == 'hips' else Vector()

def merge(*poses):
    out = {}
    for p in poses:
        for k, v in p.items():
            if k == 'lift':
                a = out.get('lift', (0, 0, 0))
                out['lift'] = tuple(x + y for x, y in zip(a, v))
            else:
                out[k] = out.get(k, []) + list(v)
    return out

def clip(arm, name, keys, only=None):
    """`keys`: [(frame, pose)], the last frame the same as the first for a loop. `only`: keep just these bones."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for f, p in keys:
        if only:
            p = {k: v for k, v in p.items() if k in only}
        set_pose(arm, p)
        for pb in arm.pose.bones:
            if only and pb.name not in only:
                continue
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if pb.name == 'hips' and not only:
                pb.keyframe_insert('location', frame=f)
    return act

def animate(arm, spec):
    arm.animation_data_create()
    cat = spec['name'] == 'cat'
    T = [f'tail{i}' for i in range(spec['tail']['n'])]
    L = spec['leg']['len']
    closed = {'eye_L': [('x', 88)], 'eye_R': [('x', 88)]}
    def tail(yaw, pitch=0):
        return {t: [('z', yaw * (0.6 + 0.4 * i)), ('x', pitch)] for i, t in enumerate(T)}
    up = -25 if not cat else -10  # a dog's tail held up
    # Standing still, breathing, an ear twitch and a blink.
    stand = merge(tail(0, up))
    idle = [
        (1, merge(stand, {'chest': [('x', 0)]})),
        (25, merge(stand, {'chest': [('x', -2)], 'head': [('y', 5)]}, tail(8, up))),
        (45, merge(stand, {'chest': [('x', 0)], 'head': [('y', 5)], 'ear_L': [('y', -25)]}, tail(-6, up))),
        (50, merge(stand, {'head': [('y', 4)]}, tail(-8, up))),
        (70, merge(stand, {'chest': [('x', -2)], 'head': [('y', -3)]}, tail(4, up))),
        (73, merge(stand, {'chest': [('x', -2)], 'head': [('y', -3)]}, closed, tail(3, up))),
        (76, merge(stand, {'chest': [('x', -2)], 'head': [('y', -3)]}, tail(2, up))),
        (90, merge(stand, {'chest': [('x', 0)]})),
    ]
    clip(arm, 'Idle', idle)
    def gait(n, amp, bob, knee, wag):
        keys = []
        for i in range(5):
            f = 1 + i * n / 4
            ph = i * math.pi / 2
            s = math.sin(ph)
            c = math.cos(ph)
            pose = {
                'thigh_FL': [('x', amp * s)], 'thigh_BR': [('x', amp * s)],
                'thigh_FR': [('x', -amp * s)], 'thigh_BL': [('x', -amp * s)],
                'shin_FL': [('x', -knee * max(0, -c))], 'shin_BR': [('x', knee * max(0, -c))],
                'shin_FR': [('x', -knee * max(0, c))], 'shin_BL': [('x', knee * max(0, c))],
                'lift': (0, 0, bob * abs(c) - bob * 0.5),
                'head': [('x', 3 * abs(c))],
            }
            keys.append((f, merge(pose, tail(wag * s, up))))
        return keys
    clip(arm, 'Walk', gait(24, 24, 0.01, 30, 12))
    clip(arm, 'Run', gait(14, 36, 0.025, 50, 18))
    # Sitting: the rear down, the body tipped up, the front legs straight down, the back legs folded forward.
    tip = 32
    # How far the front legs' tops rise when the body tips up about the hips: lowered by that, the front paws stay down.
    hips_j = arm.data.bones['hips'].head_local
    fl = arm.data.bones['thigh_FL'].head_local - hips_j
    rise = (Matrix.Rotation(math.radians(-tip), 3, 'X') @ fl).z - fl.z
    sit = {
        'hips': [('x', -tip)], 'lift': (0, 0.0, -rise),
        'thigh_FL': [('x', tip)], 'thigh_FR': [('x', tip)],
        'thigh_BL': [('x', tip - 85)], 'thigh_BR': [('x', tip - 85)],
        'shin_BL': [('x', 125)], 'shin_BR': [('x', 125)],
        'neck': [('x', tip * 0.4)], 'head': [('x', tip * 0.35)],
    }
    sit_tail = {t: [('x', 40 if i == 0 else 10), ('z', 30 * (i > 0))] for i, t in enumerate(T)}
    clip(arm, 'Sit', [
        (1, merge(sit, sit_tail)),
        (30, merge(sit, sit_tail, {'chest': [('x', -2)]})),
        (55, merge(sit, sit_tail, closed)),
        (58, merge(sit, sit_tail)),
        (60, merge(sit, sit_tail)),
    ])
    look = merge(sit, sit_tail, {'neck': [('x', -18)], 'head': [('x', -22)], 'ear_L': [('x', -10)], 'ear_R': [('x', -10)]})
    clip(arm, 'LookUp', [(1, look), (20, merge(look, {'head': [('y', 10)]}, tail(12, 0))), (40, merge(look, {'head': [('y', -6)]})), (60, look)])
    # Lying down: low on the floor, front legs forward, back legs tucked.
    lie = {
        'lift': (0, 0, -L * 0.78),
        'thigh_FL': [('x', -78)], 'thigh_FR': [('x', -78)], 'shin_FL': [('x', -5)], 'shin_FR': [('x', -5)],
        'thigh_BL': [('x', -95)], 'thigh_BR': [('x', -95)], 'shin_BL': [('x', 160)], 'shin_BR': [('x', 160)],
        'neck': [('x', -6)],
    }
    lie_tail = tail(30, 25)
    clip(arm, 'Lie', [(1, merge(lie, lie_tail)), (40, merge(lie, lie_tail, {'chest': [('x', -2)], 'head': [('y', 8)]})), (80, merge(lie, lie_tail))])
    # Asleep, curled up: the spine bent round, the head on the tail, eyes shut, slow breaths.
    curl = merge(lie, closed, {
        'hips': [('z', 22)], 'chest': [('z', 30)], 'neck': [('z', 35), ('x', 25)], 'head': [('z', 30), ('x', 25), ('y', -25)],
        'thigh_FL': [('z', 20)], 'thigh_FR': [('z', 20)],
    }, {T[0]: [('x', -65), ('z', 75)]}, {t: [((0, -0.9, 0.42), 38)] for t in T[1:]})
    clip(arm, 'Sleep', [(1, curl), (45, merge(curl, {'chest': [('x', -3)]})), (90, curl)])
    # Eating from the bowl: head down, little bobs.
    eat = merge({'neck': [('x', 55)], 'head': [('x', 15)], 'thigh_FL': [('x', -8)], 'thigh_FR': [('x', -8)]}, tail(0, up))
    clip(arm, 'Eat', [(1, eat), (6, merge(eat, {'head': [('x', 10)]})), (12, eat), (18, merge(eat, {'head': [('x', 10)]}, tail(10, up))), (24, eat)])
    # Playing: a play bow, then a hop.
    bow = {'hips': [('x', 18)], 'lift': (0, 0, -0.01), 'thigh_FL': [('x', -45)], 'thigh_FR': [('x', -45)], 'shin_FL': [('x', -30)], 'shin_FR': [('x', -30)],
           'thigh_BL': [('x', -18)], 'thigh_BR': [('x', -18)], 'neck': [('x', -30)], 'head': [('x', -10)]}
    hop = {'lift': (0, 0, 0.07), 'hips': [('x', -10)], 'thigh_FL': [('x', -35)], 'thigh_FR': [('x', -35)], 'thigh_BL': [('x', 25)], 'thigh_BR': [('x', 25)], 'head': [('x', -10)]}
    clip(arm, 'Play', [(1, merge(bow, tail(20, up - 10))), (8, merge(bow, tail(-20, up - 10))), (14, merge(bow, tail(20, up - 10))),
                       (19, merge(hop, tail(0, up - 15))), (24, merge(bow, tail(-20, up - 10))), (30, merge(bow, tail(20, up - 10)))])
    # Being stroked: sitting, leaning in, eyes shut, ears back, tail slow.
    pet = merge(sit, sit_tail, closed, {'head': [('y', 16), ('x', -8)], 'neck': [('y', 6)], 'ear_L': [('x', 25)], 'ear_R': [('x', 25)], 'hips': [('y', 5)]})
    clip(arm, 'Stroked', [(1, pet), (30, merge(pet, {'head': [('y', -10)]}, tail(15, 0))), (60, pet)])
    # Stretching: a long bow, then back.
    stretch = merge(bow, {'thigh_FL': [('x', -25)], 'thigh_FR': [('x', -25)], 'shin_FL': [('x', 0)], 'shin_FR': [('x', 0)], 'hips': [('x', 6)], 'neck': [('x', 15)]}, tail(0, up - 20))
    clip(arm, 'Stretch', [(1, stand), (20, stretch), (45, stretch), (60, stand)])
    if cat:
        # Grooming: sitting, a front paw up to the mouth, the head down to it.
        groom = merge(sit, sit_tail, {'thigh_FL': [('x', -55), ('z', -10)], 'shin_FL': [('x', -95)], 'neck': [('x', 10), ('z', 15)], 'head': [('x', 25), ('z', 10)]})
        clip(arm, 'Groom', [(1, groom), (7, merge(groom, {'head': [('x', -12)]}, closed)), (14, groom), (21, merge(groom, {'head': [('x', -12)]}, closed)), (28, groom)])
        # Rubbing round a leg: leaning, the head rolled, the tail up.
        rub = merge(stand, {'hips': [('y', 8), ('z', -8)], 'chest': [('y', 8), ('z', -10)], 'head': [('y', 25), ('z', -15)]}, closed, tail(0, -40))
        clip(arm, 'Rub', [(1, merge(rub, tail(10, -40))), (20, merge(rub, {'head': [('y', 10)]}, tail(-10, -40))), (40, merge(rub, tail(10, -40)))])
        clip(arm, 'TailFlick', [(1, tail(0, -5)), (5, tail(35, -15)), (9, tail(-15, -5)), (14, tail(0, -5))], only=set(T))
    else:
        # Begging: sitting up on the back legs, front paws up.
        beg = merge(sit, sit_tail, {'hips': [('x', -35)], 'lift': (0, 0.01, 0.0), 'thigh_FL': [('x', -35)], 'thigh_FR': [('x', -35)], 'shin_FL': [('x', -80)], 'shin_FR': [('x', -80)],
                                     'neck': [('x', 25)], 'head': [('x', 12)]})
        clip(arm, 'Beg', [(1, beg), (12, merge(beg, {'shin_FL': [('x', -20)], 'shin_FR': [('x', -20)]})), (24, beg)])
        clip(arm, 'Wag', [(1, tail(-30, up)), (5, tail(30, up)), (10, tail(-30, up))], only=set(T))
    arm.animation_data.action = bpy.data.actions['Idle']
    set_pose(arm, {})

def export(arm, body, path):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_animation_mode='ACTIONS', export_yup=True,
                              export_apply=False, export_skins=True, export_morph=False, export_materials='EXPORT',
                              export_extras=False, export_cameras=False, export_lights=False,
                              export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=False)
    print('wrote', path, os.path.getsize(path), 'bytes')

# ---- stills for looking at (not part of the game) ----
def render_stills(arm, body, spec, out):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x, scene.render.resolution_y = 900, 700
    scene.render.film_transparent = False
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = rgb(0xF6EEDC)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    ground = bpy.data.meshes.new('g')
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=3)
    bm.to_mesh(ground)
    g = bpy.data.objects.new('ground', ground)
    gm = bpy.data.materials.new('gm')
    gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = rgb(0xEADFC8)
    ground.materials.append(gm)
    scene.collection.objects.link(g)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    h = spec['head']['c'][2]
    for act_name, frame, view in [('Idle', 1, (-1.2, -1.5, 0.75)), ('Walk', 7, (-1.5, -0.2, 0.6)), ('Sit', 1, (-0.9, -1.4, 0.7)),
                                  ('Sleep', 1, (-0.4, -0.5, 1.6)), ('Play', 1, (-1.4, -0.9, 0.6)), ('Stroked', 1, (-1.0, -1.3, 0.6)),
                                  ('Eat', 1, (-1.3, -0.9, 0.7)), ('LookUp', 1, (-0.9, -1.3, 0.5))]:
        arm.animation_data.action = bpy.data.actions[act_name]
        scene.frame_set(frame)
        k = 0.7 if spec['name'] == 'cat' else 0.85
        cam.location = Vector(view) * k
        target = Vector((0, -0.05, h * 0.6))
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = 50
        scene.render.filepath = os.path.join(out, f"{spec['name']}-{act_name}.png")
        bpy.ops.render.render(write_still=True)

for spec in (CAT, DOG):
    arm, body = make(spec)
    export(arm, body, os.path.join(GAME, 'assets', 'animals', f"pet-{spec['name']}.glb"))
    if RENDER:
        os.makedirs(RENDER, exist_ok=True)
        render_stills(arm, body, spec, RENDER)
