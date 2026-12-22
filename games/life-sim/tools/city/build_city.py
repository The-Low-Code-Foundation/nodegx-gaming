# Builds the town's buildings (assets/city/) out of the pieces of Quaternius's Downtown City MegaKit (CC0):
#   python3 -I tools/city/build_city.py <the pack's glTF folder> assets/city
# The kit is walls, windows, cornices and roofs on a 2 m by 3 m grid, their fronts facing +Z. A building here is a list of
# storeys, each a row of pieces from left to right; the sides are plain brick, and there is no back (nobody goes there).
# `brick` and `paint` multiply the kit's own colours (its brick is a deep red: green and blue about 3 make it cream).
# Each building becomes one .gltf with one piece per material. The pictures (the .webp files beside them) are the pack's own,
# made smaller with cwebp: colours at 1024 px, bumps at 512 px.
import json, math, os, struct, sys

SRC, OUT = sys.argv[1], sys.argv[2]
STOREY = 3.0

# The kit's material -> [ours, picture, bumps, colour]. The glass is left out: the rooms behind it are painted.
MATERIALS = {
    'MI_RedBrick': ('Brick', 'T_RedBrick', True), 'MI_RedBrick_Pale': ('Brick', 'T_RedBrick', True), 'MI_Trim': ('Trim', 'T_Trim', True),
    'MI_Trim_Green': ('Paint', 'T_Trim', True), 'MI_Trim_Dark': ('Paint', 'T_Trim', True), 'MI_Trim_MetalConcrete': ('Metal', 'T_MetalConcrete', True),
    'MI_FakeInterior': ('Room', 'T_lit_interior_1', False), 'MI_Roof_Slate': ('Slate', 'T_RoofSlate', True), 'MI_Asphalt': ('Roof', 'T_Concrete_Asphalt', False),
}
ROOMS = ['T_lit_interior_1', 'T_dark_interior', 'T_lit_interior_2']

# name: width, depth, brick colour, paint colour, `from` (the height the first storey starts at), storeys, top.
# A shop's upstairs (Over…) stands on a shop front, 3.2 m up.
W4 = lambda n, k: [n] * k
BUILDINGS = {
    'Block_1': dict(w=12, d=8, brick=(1, 1.1, 1.1), paint=(0.35, 0.6, 0.5), storeys=[['Trim_FirstFloor_Window_001'] * 2 + ['Trim_FirstFloor_Wall'] * 1 + ['DoorFrame_Trim'] + ['Trim_FirstFloor_Window_001'] * 2] + [W4('Brick_Window_CurvedDouble', 3)] * 3, top='Cornice_Trim'),
    'Block_2': dict(w=12, d=8, brick=(1.5, 2.9, 3.2), paint=(0.5, 0.55, 0.7), storeys=[['Trim_Window'] * 2 + ['DoorFrame_Trim'] + ['Trim_Window'] * 3] + [W4('Brick_Inset_Window', 3)] * 2, top='slate'),
    'Block_3': dict(w=12, d=8, brick=(0.75, 1.25, 1.5), paint=(0.3, 0.33, 0.38), storeys=[['Metal_FirstFloor_Window'] * 3 + ['Metal_FirstFloor_Wall'] + ['Metal_FirstFloor_Window'] * 2] + [W4('Metal_Window', 3)] * 3, top='Cornice_Metal'),
    'Block_4': dict(w=8, d=8, brick=(1.35, 1.6, 1.3), paint=(0.7, 0.4, 0.35), storeys=[['Trim_Window', 'DoorFrame_Trim', 'Trim_Window', 'Trim_Window']] + [W4('Brick_Window_Trim', 4)] * 3, top='Cornice_Brick'),
    'Block_5': dict(w=12, d=8, brick=(1.5, 2.8, 3.0), paint=(0.4, 0.5, 0.42), storeys=[['Trim_FirstFloor_Window_001'] * 3 + ['DoorFrame_Trim'] + ['Trim_FirstFloor_Window_001'] * 2] + [W4('Trim_Window', 6)] * 3, top='Cornice_Trim'),
    'Block_6': dict(w=8, d=8, brick=(1, 1, 1), paint=(0.3, 0.4, 0.6), storeys=[['Trim_Window', 'Trim_Window', 'DoorFrame_Trim', 'Trim_Window']] + [W4('Brick_RedWhite_DoubleWindow', 2)] * 2, top='slate'),
    'House_1': dict(w=8, d=8, brick=(1.5, 2.9, 3.2), paint=(0.3, 0.42, 0.55), storeys=[['Brick_Window_Trim_Single', 'DoorFrame_Trim', 'Brick_Window_Trim', 'Brick_Window_Trim_Single'], W4('Brick_RedWhite_DoubleWindow', 2)], top='slate'),
    'House_2': dict(w=8, d=8, brick=(1.25, 1.9, 1.8), paint=(0.55, 0.3, 0.28), storeys=[['Trim_Window', 'Trim_Window', 'DoorFrame_Trim', 'Trim_Window'], W4('Brick_Window_Square_Single', 4)], top='Cornice_Trim'),
    'Over_1': dict(w=8, d=5, up=3.2, brick=(1.5, 3.0, 3.5), storeys=[W4('Brick_Inset_Window', 2)], top='slate'),
    'Over_2': dict(w=8, d=5, up=3.2, brick=(1.05, 1.15, 1.15), storeys=[W4('Brick_Window_CurvedDouble', 2)] * 2, top='Cornice_Trim'),
    'Over_3': dict(w=12, d=5, up=3.2, brick=(1.5, 2.8, 3.0), storeys=[W4('Trim_Window', 6)], top='Cornice_Trim'),
    'Over_4': dict(w=8, d=5, up=3.2, brick=(1.45, 2.4, 2.1), storeys=[W4('Brick_Window_Trim', 4)] * 2, top='Cornice_Brick'),
    'Over_5': dict(w=8, d=5, up=3.2, brick=(1.0, 1.5, 1.6), storeys=[W4('Brick_RedWhite_DoubleWindow', 2)], top='slate'),
}

cache = {}
def piece(name):
    if name in cache: return cache[name]
    j = json.load(open(os.path.join(SRC, name + '.gltf')))
    blob = open(os.path.join(SRC, j['buffers'][0]['uri']), 'rb').read()
    def read(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        f, size = {5126: ('f', 4), 5123: ('H', 2), 5125: ('I', 4), 5121: ('B', 1)}[a['componentType']]
        at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', n * size)
        out = [struct.unpack_from('<' + f * n, blob, at + k * step) for k in range(a['count'])]
        return [o[0] for o in out] if n == 1 else out
    parts = []
    for m in j['meshes']:
        for p in m['primitives']:
            at = p['attributes']
            parts.append((j['materials'][p['material']]['name'], read(at['POSITION']), read(at['NORMAL']), read(at['TEXCOORD_0']), read(p['indices'])))
    cache[name] = parts
    return parts

class Building:
    def __init__(self): self.by = {}; self.rooms = 0
    def add(self, name, x, y, z, turn=0, pivot=0.0):
        c, s = round(math.cos(turn)), round(math.sin(turn))
        room = ROOMS[(self.rooms * 7 // 3) % 3]
        used = False
        for mat, P, N, U, I in piece(name):
            if mat not in MATERIALS: continue
            ours, pic, bumps = MATERIALS[mat]
            if ours == 'Room': ours, pic, used = 'Room_' + room, room, True
            b = self.by.setdefault((ours, pic, bumps), ([], [], [], []))
            at = len(b[0])
            for (px, py, pz), (nx, ny, nz), u in zip(P, N, U):
                pz -= pivot
                b[0].append((px * c + pz * s + x, py + y, -px * s + pz * c + pivot + z)); b[1].append((nx * c + nz * s, ny, -nx * s + nz * c)); b[2].append(u)
            b[3].extend(i + at for i in I)
        self.rooms += used
    def quad(self, x0, x1, y, z0, z1):
        b = self.by.setdefault(('Roof', 'T_Concrete_Asphalt', False), ([], [], [], [])); at = len(b[0])
        for x, z in [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]: b[0].append((x, y, z)); b[1].append((0, 1, 0)); b[2].append((x / 4, z / 4))
        b[3].extend(at + i for i in (0, 1, 2, 0, 2, 3))
    # The dark hall behind a glass door.
    def dark(self, x, y, z):
        b = self.by.setdefault(('Room_T_dark_interior', 'T_dark_interior', False), ([], [], [], [])); at = len(b[0])
        for u, v in [(0, 1), (1, 1), (1, 0), (0, 0)]: b[0].append((x + (u - 0.5) * 1.8, y + (1 - v) * 2.95, z)); b[1].append((0, 0, 1)); b[2].append((u, v))
        b[3].extend(at + i for i in (0, 1, 2, 0, 2, 3))

def width(name):
    xs = [p[0] for _, P, *_ in piece(name) for p in P]
    return 4 if max(xs) - min(xs) > 3 else 2

def build(name, w, d, storeys, top, up=0, **_):
    b, q = Building(), math.pi / 2
    y = up
    for row in storeys:
        x = -w / 2
        for p in row:
            pw = width(p); b.add(p, x + pw / 2, y, 0); x += pw
        assert abs(x - w / 2) < 1e-6, (name, row, x)
        if 'Door' in ''.join(row):  # The door in its frame, shut.
            at = -w / 2
            for p in row:
                if p.startswith('DoorFrame'): b.add('Door_3', at + 1.5, y, -0.12), b.dark(at + 1, y, -0.24)
                at += width(p)
        for k in range(int(d // 2)):
            b.add('Brick_Plain_3', -w / 2, y, -2 * k - 1, -q), b.add('Brick_Plain_3', w / 2, y, -2 * k - 1, q)
        y += STOREY
    n = w // 2
    if top == 'slate':
        for k in range(1, n - 1): b.add('Roof_SlateCornice_Window_1' if k % 2 else 'Roof_SlateCornice_Center', -w / 2 + 2 * k + 1, y, 0)
        b.add('Roof_SlateCornice_Corner', -w / 2 + 1, y, 0), b.add('Roof_SlateCornice_Corner', w / 2 - 1, y, 0, q, pivot=-1)
        for k in range(1, int(d // 2)): b.add('Roof_SlateCornice_Center', -w / 2, y, -2 * k - 1, -q), b.add('Roof_SlateCornice_Center', w / 2, y, -2 * k - 1, q)
        b.quad(-w / 2 + 1.2, w / 2 - 1.2, y + 3.0, -d, -1.2)
    else:
        for k in range(n): b.add(top + ('_L' if k == 0 else '_R' if k == n - 1 else '_Center'), -w / 2 + 2 * k + 1, y, 0)
        for k in range(int(d // 2)): b.add('Brick_Plain_1', -w / 2, y, -2 * k - 1, -q), b.add('Brick_Plain_1', w / 2, y, -2 * k - 1, q)
        b.quad(-w / 2, w / 2, y + 0.05, -d, 0)
    return b

def write(name, b, brick, paint):
    blob, views, acc, prims, mats, texs, imgs = bytearray(), [], [], [], [], [], []
    def put(data, target):
        while len(blob) % 4: blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target}); blob.extend(data)
        return len(views) - 1
    def tex(pic):
        if pic not in imgs: imgs.append(pic); texs.append({'source': len(imgs) - 1, 'sampler': 0})
        return {'index': imgs.index(pic)}
    tris = 0
    for (mat, pic, bumps), (P, N, U, I) in sorted(b.by.items()):
        # The same corner once.
        seen, idx, V = {}, [], []
        for i in I:
            k = (*[round(v, 4) for v in P[i]], *[round(v, 2) for v in N[i]], *[round(v, 4) for v in U[i]])
            if k not in seen: seen[k] = len(V); V.append(k)
            idx.append(seen[k])
        f = lambda rows: struct.pack('<%df' % sum(map(len, rows)), *[v for r in rows for v in r])
        n = len(V); pos = [v[:3] for v in V]
        a0 = len(acc)
        acc.append({'bufferView': put(f(pos), 34962), 'componentType': 5126, 'count': n, 'type': 'VEC3', 'min': [min(p[k] for p in pos) for k in range(3)], 'max': [max(p[k] for p in pos) for k in range(3)]})
        nb = b''.join(struct.pack('<4b', *[max(-127, min(127, round(c * 127))) for c in v[3:6]], 0) for v in V)
        acc.append({'bufferView': put(nb, 34962), 'componentType': 5120, 'normalized': True, 'count': n, 'type': 'VEC3'}); views[-1]['byteStride'] = 4
        acc.append({'bufferView': put(f([v[6:] for v in V]), 34962), 'componentType': 5126, 'count': n, 'type': 'VEC2'})
        big = n > 65535
        acc.append({'bufferView': put(struct.pack('<%d%s' % (len(idx), 'I' if big else 'H'), *idx), 34963), 'componentType': 5125 if big else 5123, 'count': len(idx), 'type': 'SCALAR'})
        tint = {'Brick': brick, 'Paint': paint}.get(mat, (1, 1, 1))
        m = {'name': mat, 'extras': {'tint': list(tint)}, 'pbrMetallicRoughness': {'baseColorTexture': tex(pic), 'metallicFactor': 0, 'roughnessFactor': 0.25 if mat.startswith('Room') else 0.85}}
        if bumps: m['normalTexture'] = tex(pic + '_N')
        mats.append(m); prims.append({'attributes': {'POSITION': a0, 'NORMAL': a0 + 1, 'TEXCOORD_0': a0 + 2}, 'indices': a0 + 3, 'material': len(mats) - 1}); tris += len(idx) // 3
    open(os.path.join(OUT, name + '.bin'), 'wb').write(blob)
    json.dump({'asset': {'version': '2.0', 'generator': 'tools/city/build_city.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': name}], 'meshes': [{'primitives': prims}], 'materials': mats,
               'textures': texs, 'images': [{'uri': p + '.webp'} for p in imgs], 'samplers': [{'wrapS': 10497, 'wrapT': 10497, 'minFilter': 9987, 'magFilter': 9729}], 'accessors': acc, 'bufferViews': views,
               'buffers': [{'uri': name + '.bin', 'byteLength': len(blob)}]}, open(os.path.join(OUT, name + '.gltf'), 'w'), separators=(',', ':'))
    print(f'{name}: {tris} triangles, {len(prims)} materials, {len(blob) // 1024} KB')

for name, spec in BUILDINGS.items():
    write(name, build(name, **spec), spec['brick'], spec.get('paint', (1, 1, 1)))
