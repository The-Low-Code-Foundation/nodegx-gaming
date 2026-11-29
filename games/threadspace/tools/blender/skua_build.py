# Builds the Skua, the carrier's two-seat torpedo bomber, from the layout's `skua` entry (ships/carrier/skua.json,
# written by tools/skua.mjs through tools/carrier-v2.mjs), to the drawing agreed in the 28 November 2026 design review.
#
# The fighter's bigger sister, built the same way (fighter_build.py, shipkit.py), and what a bomber has to carry decides
# her shape:
#   - the pilot forward, under the canopy, in the fighter's own cockpit: its tub, panel, screens, HUD, consoles, stick,
#     legs and canopy are taken from assets/carrier/fighter.glb and moved forward `cockpitDz` metres, so the seat you
#     signed off in the Fighter Sound Lab is the seat you fly her from;
#   - a longer, deeper body behind it (the drive's propellant and the jet gas in saddle tanks along her flanks);
#   - the gunner aft, in a ball turret on her back with twin light cannon over the rear half of the sky; no forward guns;
#   - four Mattock torpedoes on rails under her belly, an inner and an outer a side, each on its pylon;
#   - radiators that fold up beside the body for stowage and spread flat in flight, roll jets at their tips;
#   - a bigger drive on its gimbal, a jet quad at each cluster the physics fires, longer landing gear (she stands over
#     her torpedoes on the pad), navigation lights and a strobe.
#
#   blender -b --factory-startup --python tools/blender/skua_build.py              (from the threadspace folder)
#   blender -b --factory-startup --python tools/blender/skua_build.py -- --blend /tmp/skua.blend --render /tmp/skua
#
# Output: assets/carrier/skua.glb. The game (src/carrier/fighter-model.mjs `makeSkua`) finds by name what it finds on the
# fighter (canopy, wing_l, wing_r, gear, legs, mfd_l, mfd_c, mfd_r, hud, strobe, eye, nozzle, decal_l, decal_r) and her
# own:
#   turret           the ball: origin at its centre, rotation about y trains it (0: the guns dead ahead; she rests aft)
#   turret_guns      the twin cannon in it: origin on the trunnions, rotation about x elevates them
#   tmuzzle_l, tmuzzle_r, geye   empties in turret_guns' frame: the muzzles, and the gunner's eye down the guns
#   mattock_0..3     the torpedoes on their rails (hidden by the game once fired); origin at each one's middle
# `--render <prefix>` also renders stills of her (prefix-side.png, -top.png, -three.png) for the design notes.
import sys, os, json, math

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shipkit as K
import bpy
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(HERE))
S = json.load(open(os.path.join(ROOT, 'ships', 'carrier', 'skua.json')))['skua']
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
blend = args[args.index('--blend') + 1] if '--blend' in args else None
render = args[args.index('--render') + 1] if '--render' in args else None
OUT = os.path.join(ROOT, 'assets', 'carrier', 'skua.glb')
FIGHTER = os.path.join(ROOT, 'assets', 'carrier', 'fighter.glb')
DZ = S['cockpitDz']

K.reset()

# --- the cockpit, from the fighter -----------------------------------------------------------------------------------------
# Imported first, so its materials keep their names (CanopyGlass, HudGlass, Screen*: the game swaps those by name).
KEEP = ['canopy', 'cockpit', 'cockpit-labels', 'legs', 'mfd_l', 'mfd_c', 'mfd_r', 'hud', 'eye']
bpy.ops.import_scene.gltf(filepath=FIGHTER)
kept = {}
for ob in list(bpy.data.objects):
    base = ob.name.split('.')[0]
    if base in KEEP and ob.parent is None and base not in kept:
        kept[base] = ob
for ob in list(bpy.data.objects):
    if ob not in kept.values() and not any(ob.parent == k for k in kept.values()):
        bpy.data.objects.remove(ob, do_unlink=True)
shift = K.B(0, 0, DZ)
for name, ob in kept.items():
    ob.name = name
    ob.location = ob.location + shift
missing = [k for k in KEEP if k not in kept]
if missing:
    raise SystemExit(f'fighter.glb is missing {missing}: build it first (fighter_build.py)')


def game(v):
    return (v.x, v.z, -v.y)


def origin_at(ob, p):
    o = K.B(*p)
    ob.data.transform(Matrix.Translation(-o))
    ob.location = o
    return ob


def empty(name, p, parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = K.B(*p)
    bpy.context.collection.objects.link(e)
    if parent is not None:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e


def solid(ob, t=0.02):
    mod = ob.modifiers.new('solid', 'SOLIDIFY')
    mod.thickness = t
    mod.offset = 0
    K.apply(ob)
    return ob


M = {
    'paint': K.material('SkuaPaint', '#c4c0b2', 0.2, 0.55),
    'paintB': K.material('SkuaPaintB', '#b6b2a4', 0.2, 0.6),
    'paintC': K.material('SkuaPaintC', '#d0ccbf', 0.2, 0.5),
    'belly': K.material('SkuaBelly', '#6b6f74', 0.25, 0.6),
    'armour': K.material('SkuaArmour', '#8a877d', 0.3, 0.65),
    'dark': K.material('SkuaDark', '#2a2f36', 0.4, 0.55),
    'trim': K.material('SkuaTrim', '#3a414d', 0.4, 0.5),
    'bell': K.material('SkuaBell', '#2a2e35', 0.6, 0.4),
    'throat': K.material('SkuaThroat', '#3a6cb0', 0.0, 0.5, emit='#58b0ff', strength=1.4),
    'hazard': K.material('SkuaHazard', '#d8b030', 0.1, 0.6),
    'gold': K.material('SkuaGold', '#e0b440', 0.15, 0.5),
    'tank': K.material('SkuaTank', '#b4afa1', 0.25, 0.5),
    'strap': K.material('SkuaStrap', '#3a414d', 0.4, 0.5),
    'panelRad': K.material('SkuaRadiatorPanel', '#30343a', 0.3, 0.6),
    'pipe': K.material('SkuaRadiatorPipe', '#9a6a40', 0.5, 0.45),
    'sensor': K.material('SkuaSensor', '#151a20', 0.5, 0.2),
    'ballGlass': K.material('SkuaBallGlass', '#1a2a3a', 0.6, 0.1),
    'gun': K.material('SkuaGun', '#262a30', 0.6, 0.4),
    'mattock': K.material('SkuaMattock', '#5c6250', 0.3, 0.55),
    'warhead': K.material('SkuaWarhead', '#8a3a2a', 0.2, 0.55),
    'red': K.material('SkuaNavRed', '#ff3020', 0.0, 0.5, emit='#ff3020', strength=8),
    'green': K.material('SkuaNavGreen', '#30ff60', 0.0, 0.5, emit='#30ff60', strength=8),
    'white': K.material('SkuaNavWhite', '#ffffff', 0.0, 0.5, emit='#ffffff', strength=8),
    'strobe': K.material('SkuaStrobe', '#ffffff', 0.0, 0.5, emit='#ffffff', strength=12),
}

parts = []

# --- the body ------------------------------------------------------------------------------------------------------------
# Forward, the pilot's capsule: the fighter's section (2.1 × 1.8 m) from just ahead of the canopy to just behind it, so the
# cockpit cut and the canopy fit it exactly. Aft of that she deepens and widens into the bomb bay's body (2.8 × 2.2 m),
# then tapers into the drive.
FUSE = [
    {'z': -7.5, 'w': 0.55, 'h': 0.48, 'y': -0.16, 'c': 0.45},
    {'z': -7.0, 'w': 1.3, 'h': 1.05, 'y': -0.1, 'c': 0.42},
    {'z': -6.35, 'w': 1.9, 'h': 1.5, 'y': -0.03, 'c': 0.38},
    {'z': -5.95, 'w': 2.1, 'h': 1.8, 'y': 0.03, 'c': 0.34},
    {'z': -2.7, 'w': 2.1, 'h': 1.8, 'y': 0.03, 'c': 0.34},
    {'z': -1.7, 'w': 2.8, 'h': 2.2, 'y': 0.0, 'c': 0.3},
    {'z': 3.7, 'w': 2.8, 'h': 2.2, 'y': 0.0, 'c': 0.3},
    {'z': 4.8, 'w': 2.3, 'h': 1.95, 'y': 0.0, 'c': 0.3},
    {'z': 5.9, 'w': 1.75, 'h': 1.55, 'y': 0.0, 'c': 0.3},
    {'z': 6.25, 'w': 1.35, 'h': 1.2, 'y': 0.0, 'c': 0.3},
]
SILL = 0.92
hull = K.loft('fuselage', FUSE, [M['paint'], M['paintB'], M['paintC'], M['belly']], panel=0.9, relief=0.35, seed=11, inset=0.03,
              depths=(0.012, -0.012, 0.02), min_area=0.2, pick=lambda c, r: 3 if game(c)[1] < -0.55 else r.randrange(3))
# The cockpit opening, the fighter's moved forward with her cockpit.
K.cut(hull, K.box('cockpit-cut', (0, 0.55, -0.35 + DZ), (1.22, 1.8, 3.0), M['dark']))
parts.append(hull)
for s in (-1, 1):
    parts.append(K.box(f'coaming-{s}', (s * 0.64, SILL - 0.01, -0.35 + DZ), (0.07, 0.05, 3.0), M['trim']))
parts.append(K.box('coaming-f', (0, SILL - 0.01, -1.86 + DZ), (1.34, 0.05, 0.06), M['trim']))
parts.append(K.box('turtle', (0, SILL - 0.04, 0.95 + DZ), (1.2, 0.04, 0.42), M['trim']))
# Armour: a plated collar round the capsule, a band of Gold flight's colour round the nose.
for z in (-5.7, -3.0):
    parts.append(K.cyl(f'armour-band-{z}', (0, 0.03, z - 0.08), (0, 0.03, z + 0.08), 1.08, 1.08, M['armour'], segs=8))
parts.append(K.cyl('nose-band', (0, -0.08, -6.85), (0, -0.08, -6.6), 0.72, 0.8, M['gold'], segs=8, cap=False))
parts.append(solid(K.lathe('nose-dome', [(0, 0.24), (0.5, 0.2), (1, 0.02)], (0, -0.16, -7.47), (0, -0.16, -7.85), M['sensor'], segs=16), 0.02))
parts.append(K.cyl('probe', (0.4, -0.3, -6.8), (0.4, -0.3, -8.1), 0.022, 0.012, M['dark'], segs=6))
# The step down from the capsule's armour to the body: a fairing over the join, and the spine's top.
parts.append(K.box('spine', (0, 1.12, 0.9), (1.0, 0.12, 5.4), M['paintB'], bevel=0.04))
for i in range(6):
    parts.append(K.box(f'louvre-{i}', (0, 1.2, -0.9 + i * 0.32), (0.75, 0.025, 0.12), M['dark']))
# Access panels and a squadron stripe down her flanks.
for s in (-1, 1):
    parts.append(K.box(f'stripe-{s}', (s * 1.405, 0.55, 1.0), (0.012, 0.12, 5.0), M['gold']))
    for z in (-0.8, 1.2, 3.0):
        parts.append(K.box(f'access-{s}-{z}', (s * 1.405, 0.15, z), (0.012, 0.5, 0.7), M['dark']))

# --- the saddle tanks: drive propellant to port, jet gas to starboard -------------------------------------------------------
TX, TY, TR, TZ0, TZ1 = 1.5, -0.3, 0.5, -1.6, 3.6
for s in (-1, 1):
    x = s * TX
    parts.append(K.cyl(f'tank-{s}', (x, TY, TZ0), (x, TY, TZ1), TR, TR, M['tank'], segs=20, cap=False))
    for z, sgn in ((TZ0, -1), (TZ1, 1)):
        prof = [(math.sin(a) * 1.0, math.cos(a) * TR) for a in [i * math.pi / 2 / 6 for i in range(7)]]
        parts.append(solid(K.lathe(f'tank-end-{s}-{sgn}', prof, (x, TY, z), (x, TY, z + sgn * TR), M['tank'], segs=20), 0.01))
    for z in (-0.9, 1.0, 2.9):
        parts.append(K.cyl(f'strap-{s}-{z}', (x, TY, z - 0.06), (x, TY, z + 0.06), TR + 0.025, TR + 0.025, M['strap'], segs=20))
    parts.append(K.cyl(f'tank-haz-{s}', (x, TY, 2.2), (x, TY, 2.3), TR + 0.012, TR + 0.012, M['hazard'], segs=20))
    parts.append(K.box(f'fill-{s}', (x + s * 0.35, TY + 0.36, 0.0), (0.14, 0.04, 0.14), M['dark']))

# --- the main drive -------------------------------------------------------------------------------------------------------
main = S['thrusters']['main'][0]
mz, mr = main['at'][2], main['r']
for i in range(6):
    a = i * math.pi / 3 + math.pi / 6
    parts.append(K.cyl(f'thrust-strut-{i}', (math.cos(a) * 0.62, math.sin(a) * 0.55, 6.2), (math.cos(a) * mr * 0.8, math.sin(a) * mr * 0.8, mz - 0.1), 0.055, 0.055, M['trim'], segs=6))
parts.append(K.cyl('pump-housing', (0, 0, 6.2), (0, 0, mz), 0.42, 0.36, M['dark'], segs=12))
parts.append(solid(K.lathe('bell', [(0, mr * 0.55), (0.3, mr * 0.75), (1, mr * 1.02)], (0, 0, mz - 0.05), (0, 0, 7.5), M['bell'], segs=24), 0.04))
parts.append(K.cyl('gimbal', (0, 0, mz - 0.15), (0, 0, mz + 0.02), mr * 0.68, mr * 0.68, M['trim'], segs=24))
for i in range(4):
    a = i * math.pi / 2 + math.pi / 4
    parts.append(K.cyl(f'actuator-{i}', (math.cos(a) * 0.55, math.sin(a) * 0.55, 6.25), (math.cos(a) * mr * 0.8, math.sin(a) * mr * 0.8, mz + 0.4), 0.04, 0.04, M['trim'], segs=6))
parts.append(K.cyl('throat', (0, 0, mz + 0.25), (0, 0, mz + 0.27), mr * 0.5, mr * 0.5, M['throat'], segs=20))
empty('nozzle', (0, 0, 7.5))

# --- the jet quads, at the bow and stern clusters ---------------------------------------------------------------------------
com = S['flight']['com']
for i, c in enumerate(S['thrusters']['rcs']):
    x, y, z = c['at']
    sx, sy, sz = [1 if r >= 0 else -1 for r in (x - com[0], y - com[1], z - com[2])]
    parts.append(K.box(f'rcs-arm-{i}', (sx * 1.1, y, z), (abs(x) * 0.7, 0.14, 0.2), M['trim']))
    parts.append(K.box(f'rcs-{i}', (x - sx * 0.05, y, z), (0.34, 0.32, 0.4), M['dark'], bevel=0.04))
    parts.append(K.box(f'rcs-haz-{i}', (x - sx * 0.05, y + sy * 0.161, z), (0.3, 0.005, 0.36), M['hazard']))
    for d in ((sx, 0, 0), (0, sy, 0), (0, 0, sz)):
        a = (x + d[0] * 0.1, y + d[1] * 0.1, z + d[2] * 0.14)
        b = (x + d[0] * 0.27, y + d[1] * 0.25, z + d[2] * 0.32)
        parts.append(K.cyl(f'rcs-n-{i}-{d}', a, b, 0.045, 0.08, M['bell'], segs=8, cap=False))

# --- the radiators: hinged along the top of the body, folded up for stowage, spread flat in flight ---------------------------
HX, HY, HZ0, HZ1, SPAN = 1.0, 1.12, -1.2, 3.0, 3.0
wings = []
for s in (-1, 1):
    parts.append(K.cyl(f'hinge-{s}', (s * HX, HY, HZ0), (s * HX, HY, HZ1), 0.065, 0.065, M['trim'], segs=8))
    rad = []
    x0, x1 = s * (HX + 0.06), s * (HX + SPAN)
    rad.append(K.box(f'rad-sheet-{s}', ((x0 + x1) / 2, HY, (HZ0 + HZ1) / 2), (SPAN - 0.06, 0.03, HZ1 - HZ0 - 0.1), M['panelRad']))
    for z in (HZ0, HZ1):
        rad.append(K.box(f'rad-edge-{s}-{z}', ((x0 + x1) / 2, HY, z), (SPAN - 0.06, 0.06, 0.06), M['trim']))
    rad.append(K.box(f'rad-tip-{s}', (x1, HY, (HZ0 + HZ1) / 2), (0.08, 0.08, HZ1 - HZ0 + 0.06), M['gold']))
    rad.append(K.cyl(f'rad-header-{s}', (x0 + s * 0.05, HY, HZ0 + 0.05), (x0 + s * 0.05, HY, HZ1 - 0.05), 0.05, 0.05, M['pipe'], segs=8))
    for k in range(12):
        z = HZ0 + 0.16 + k * (HZ1 - HZ0 - 0.32) / 11
        for side in (1, -1):
            rad.append(K.cyl(f'rad-pipe-{s}-{k}-{side}', (x0 + s * 0.05, HY + side * 0.022, z), (x1 - s * 0.06, HY + side * 0.022, z), 0.014, 0.014, M['pipe'], segs=5, cap=False))
    # The roll jets at the tip: a pod with a nozzle up and one down.
    tip = (x1 + s * 0.05, HY, 0.9)
    rad.append(K.box(f'tipjet-{s}', tip, (0.22, 0.2, 0.42), M['dark'], bevel=0.03))
    for d in (1, -1):
        rad.append(K.cyl(f'tipjet-n-{s}-{d}', (tip[0], HY + d * 0.1, 0.9), (tip[0], HY + d * 0.24, 0.9), 0.04, 0.07, M['bell'], segs=8, cap=False))
    rad.append(K.box(f'nav-{s}', (x1 + s * 0.05, HY, HZ0 + 0.2), (0.07, 0.07, 0.2), M['green'] if s > 0 else M['red']))
    w = K.join(rad, 'wing_r' if s > 0 else 'wing_l')
    origin_at(w, (s * HX, HY, (HZ0 + HZ1) / 2))
    wings.append(w)

# --- the ball turret: on her back, aft --------------------------------------------------------------------------------------
T = S['turret']
tc = T['at']
TR_ = T['r']
# The ring it turns on, set into her back, and a fairing behind it.
parts.append(K.cyl('turret-ring', (tc[0], tc[1] - TR_ * 0.55, tc[2]), (tc[0], tc[1] - TR_ * 0.85, tc[2]), TR_ * 0.95, TR_ * 1.05, M['trim'], segs=24))
parts.append(K.box('turret-plinth', (0, 1.0, tc[2]), (1.6, 0.25, 1.8), M['armour'], bevel=0.05))
ball = []
# The ball: armour in two hemispheres with a seam, a band of vision blocks round the gunner's eye, the slot the guns run in.
ball.append(solid(K.lathe('ball-shell', [(i / 12, TR_ * math.sqrt(max(0.0, 1 - (i / 6 - 1) ** 2)) + 0.001) for i in range(13)], (0, 0, TR_), (0, 0, -TR_), M['armour'], segs=24), 0.03))
ball.append(K.cyl('ball-seam', (-TR_ * 1.01, 0, 0), (TR_ * 1.01, 0, 0), 0.06, 0.06, M['trim'], segs=8))
ball.append(K.cyl('ball-belt', (0, -0.04, 0), (0, 0.04, 0), TR_ + 0.012, TR_ + 0.012, M['trim'], segs=24))
for k, a in enumerate((-0.5, -0.17, 0.17, 0.5)):
    ball.append(K.box(f'ball-window-{k}', (math.sin(a) * TR_ * 0.93, 0.22, -math.cos(a) * TR_ * 0.93), (0.16, 0.14, 0.05), M['ballGlass']))
ball.append(solid(K.lathe('ball-cupola', [(0, 0.24), (0.6, 0.2), (1, 0.02)], (0, TR_ * 0.9, 0.12), (0, TR_ * 1.12, 0.12), M['ballGlass'], segs=12), 0.02))
for o in ball:  # into the mesh, not the object's place: join keeps the first object's place and moves none
    o.data.transform(Matrix.Translation(K.B(*tc)))
turret = K.join(ball, 'turret')
origin_at(turret, tuple(tc))
# The guns: twin light cannon in a cradle through the ball's slot, elevating on trunnions at its centre.
gn = []
gn.append(K.box('cradle', (0, 0, -0.35), (0.62, 0.26, 0.6), M['dark'], bevel=0.03))
for (mx, my, mzz), nm in zip(T['muzzles'], ('tmuzzle_l', 'tmuzzle_r')):
    gn.append(K.cyl(f'barrel-{nm}', (mx, my, -0.4), (mx, my, mzz + 0.05), 0.05, 0.04, M['gun'], segs=10))
    gn.append(K.cyl(f'jacket-{nm}', (mx, my, -0.45), (mx, my, -1.0), 0.075, 0.075, M['gun'], segs=10))
    gn.append(K.cyl(f'brake-{nm}', (mx, my, mzz + 0.2), (mx, my, mzz - 0.02), 0.07, 0.07, M['gun'], segs=10))
gn.append(K.cyl('trunnion', (-0.36, 0, 0), (0.36, 0, 0), 0.07, 0.07, M['trim'], segs=10))
for o in gn:
    o.data.transform(Matrix.Translation(K.B(*tc)))
guns = K.join(gn, 'turret_guns')
origin_at(guns, tuple(tc))
guns.parent = turret
guns.matrix_parent_inverse = turret.matrix_world.inverted()
for (mx, my, mzz), nm in zip(T['muzzles'], ('tmuzzle_l', 'tmuzzle_r')):
    empty(nm, (tc[0] + mx, tc[1] + my, tc[2] + mzz), parent=guns)
ge = T['eye']
empty('geye', (tc[0] + ge[0], tc[1] + ge[1], tc[2] + ge[2]), parent=guns)
# At rest the guns point aft (the game turns the ball to `rest` too): built facing ahead, the turret is turned here.
turret.rotation_mode = 'XYZ'
turret.rotation_euler[2] = math.pi  # Blender's z is the game's y

# --- the Mattocks, on their rails under the belly ----------------------------------------------------------------------------
MT = S['mattock']
ML, MR = MT['length'], MT['radius']
for i, (x, y, z) in enumerate(MT['rails']):
    # The pylon and the rail it hangs from: part of her, they stay when it is fired.
    top = -1.1 if abs(x) < 1.0 else -0.95
    parts.append(K.box(f'pylon-{i}', (x, (top + y + MR) / 2 + 0.02, z - 0.3), (0.14, top - (y + MR) + 0.06, 2.4), M['dark']))
    parts.append(K.box(f'rail-{i}', (x, y + MR + 0.04, z), (0.1, 0.06, ML * 0.75), M['trim']))
    m = []
    z0, z1 = z - ML / 2, z + ML / 2
    m.append(K.cyl(f'm-body-{i}', (x, y, z0 + 0.9), (x, y, z1 - 0.35), MR, MR, M['mattock'], segs=14))
    m.append(K.cyl(f'm-head-{i}', (x, y, z0 + 0.9), (x, y, z0 + 0.25), MR, MR * 0.82, M['warhead'], segs=14))
    m.append(solid(K.lathe(f'm-nose-{i}', [(0, MR * 0.82), (0.5, MR * 0.6), (1, 0.03)], (x, y, z0 + 0.25), (x, y, z0 - 0.05), M['warhead'], segs=14), 0.01))
    m.append(K.cyl(f'm-seeker-{i}', (x, y, z0 - 0.04), (x, y, z0 - 0.1), 0.05, 0.03, M['sensor'], segs=8))
    m.append(K.cyl(f'm-band-{i}', (x, y, z0 + 1.6), (x, y, z0 + 1.72), MR + 0.008, MR + 0.008, M['hazard'], segs=14))
    m.append(solid(K.lathe(f'm-tail-{i}', [(0, MR), (1, MR * 0.55)], (x, y, z1 - 0.35), (x, y, z1), M['mattock'], segs=14), 0.01))
    m.append(K.cyl(f'm-motor-{i}', (x, y, z1 - 0.02), (x, y, z1 + 0.12), MR * 0.45, MR * 0.5, M['bell'], segs=10, cap=False))
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        fx, fy = math.cos(a), math.sin(a)
        m.append(K.box(f'm-fin-{i}-{k}', (x + fx * (MR + 0.12), y + fy * (MR + 0.12), z1 - 0.6), (0.02 + abs(fx) * 0.22, 0.02 + abs(fy) * 0.22, 0.6), M['dark']))
    mo = K.join(m, f'mattock_{i}')
    origin_at(mo, (x, y, z))

# --- lights, gear -----------------------------------------------------------------------------------------------------------
parts.append(K.box('nav-tail', (0, -0.9, 6.1), (0.12, 0.06, 0.1), M['white']))
K.box('strobe', (0, 1.22, 3.35), (0.1, 0.05, 0.14), M['strobe'])
gear = []
for (x, z) in ((0, -5.0), (-1.05, 4.6), (1.05, 4.6)):
    gear.append(K.cyl(f'strut-{x}-{z}', (x, -0.95, z), (x, -1.85, z), 0.07, 0.07, M['trim'], segs=8))
    gear.append(K.cyl(f'oleo-{x}-{z}', (x, -1.45, z), (x, -1.8, z), 0.09, 0.09, M['trim'], segs=8))
    gear.append(K.box(f'pad-{x}-{z}', (x, -1.9, z), (0.48, 0.09, 0.66), M['dark'], bevel=0.02))
K.join(gear, 'gear')
for s, nm in ((-1, 'decal_l'), (1, 'decal_r')):
    empty(nm, (s * 1.42, 0.62, -0.6))

body = K.join(parts, 'body')

if render:
    # Stills for the design notes: three views on a dark ground, lit like the hangar. Radiators spread for the top view.
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 1600, 900
    scene.render.film_transparent = False
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.016, 0.022, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    scene.world = world
    for name, rot, energy in (('key', (0.9, 0.2, -0.6), 4.0), ('fill', (1.2, 0, 2.4), 1.4), ('rim', (-0.7, 0, 3.0), 2.5)):
        l = bpy.data.objects.new(name, bpy.data.lights.new(name, 'SUN'))
        l.data.energy = energy
        l.rotation_euler = rot
        bpy.context.collection.objects.link(l)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    def shoot(path, pos, look, ortho=None, fold=0.0):
        for w, s in zip(wings, (-1, 1)):
            w.rotation_euler[1] = -s * fold * 1.62  # Blender's y is the game's -z
        cam.location = K.B(*pos)
        d = K.B(*look) - cam.location
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        if ortho:
            cam.data.type = 'ORTHO'
            cam.data.ortho_scale = ortho
        else:
            cam.data.type = 'PERSP'
            cam.data.lens = 50
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)

    shoot(render + '-three.png', (-14, 6.5, -15), (0, 0, 0))
    shoot(render + '-side.png', (-40, 0.3, 0), (0, 0.3, 0), ortho=17.5)
    shoot(render + '-top.png', (0, 40, 0.01), (0, 0, 0), ortho=17.5)
    shoot(render + '-folded.png', (-12, 4, 14), (0, 0.5, 0), fold=1.0)
    shoot(render + '-rear.png', (6, 5, 16), (0, 1, 1))
    for w in wings:
        w.rotation_euler[1] = 0

kb = K.export(OUT, blend)
print(f'skua.glb: {kb} KB')
