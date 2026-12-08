"""Prepare the official BodyParts3D meshes as a small, selectable glTF asset.

Input files in .anatomy/sources/ come from the LSDB BodyParts3D archive (CC BY 4.0).
The conversion keeps the original organ topology and converts Z-up millimetres
to Y-up metres. Bounded-error mesh simplification happens in the Node pipeline.
No third-party Python packages are required.
"""
import array
import collections
import csv
import json
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / '.anatomy/sources'
BUILD = ROOT / '.anatomy/build'
BUILD.mkdir(parents=True, exist_ok=True)
OUT = ROOT / 'public/assets/anatomy'
OUT.mkdir(parents=True, exist_ok=True)
archive = zipfile.ZipFile(SOURCE / 'bodyparts3d.zip')
files = {Path(n).stem: n for n in archive.namelist() if n.endswith('.obj')}
elements = collections.defaultdict(set)
with (SOURCE / 'elements.tsv').open(encoding='utf-8-sig') as source:
    for row in csv.DictReader(source, delimiter='\t'):
        elements[row['name']].add(row['element file id'])


def read_obj(file_id):
    vertices, triangles = [], []
    for line in archive.read(files[file_id]).decode().splitlines():
        if line.startswith('v '):
            vertices.append(tuple(map(float, line.split()[1:4])))
        elif line.startswith('f '):
            ids = [int(item.split('/')[0]) - 1 for item in line.split()[1:]]
            for i in range(1, len(ids) - 1):
                triangles.append((ids[0], ids[i], ids[i+1]))
    return vertices, triangles


skin_vertices, _ = read_obj(next(iter(elements['skin'])))
mins = [min(v[i] for v in skin_vertices) for i in range(3)]
maxs = [max(v[i] for v in skin_vertices) for i in range(3)]
center = [(mins[i] + maxs[i]) / 2 for i in range(3)]
scale = 1.8 / (maxs[2] - mins[2])


def normalized(v):
    return ((v[0] - center[0]) * scale, (v[2] - center[2]) * scale, -(v[1] - center[1]) * scale)


heart_detail = elements['left ventricle'] | elements['right ventricle']
skeletal = set(elements['skeletal system'])
for side in ['left', 'right']:
    for bone in ['femur', 'tibia', 'fibula', 'humerus', 'radius', 'ulna', 'hip bone', 'patella', 'clavicle', 'scapula']:
        skeletal.update(elements[f'{side} {bone}'])
    for name, members in elements.items():
        if name.startswith(f'skeleton of {side}') or (name.startswith(side + ' ') and any(word in name for word in ['tarsal bone', 'metatarsal', 'phalanx', 'calcaneus', 'talus'])):
            skeletal.update(members)
skeletal.update(elements['sacrum'])
skeletal.update(elements['vertebral column'])
groups = [
    ('skin', 'skin', elements['skin'], 6.0),
    ('skeleton', 'skeletal', skeletal, 3.5),
    ('brain', 'neural', elements['brain'], 4.0),
    ('spinal-cord', 'neural', elements['spinal cord'], 1.0),
    ('heart', 'cardio', elements['heart'] - heart_detail, 1.2),
    ('left-ventricle', 'cardio', elements['left ventricle'], 1.0),
    ('right-ventricle', 'cardio', elements['right ventricle'], 1.0),
    ('aorta', 'cardio', elements['aorta'], 1.0),
    ('liver', 'metabolic', elements['liver'], 3.0),
    ('pancreas', 'metabolic', elements['pancreas'], 1.2),
    ('left-kidney', 'hydration', elements['left kidney'], 1.2),
    ('right-kidney', 'hydration', elements['right kidney'], 1.2),
    ('left-lung', 'respiratory', elements['left lung'], 2.5),
    ('right-lung', 'respiratory', elements['right lung'], 2.5),
]

binary = bytearray()
gltf = {
    'asset': {'version': '2.0', 'generator': 'BioStream BodyParts3D preparation', 'copyright': 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International'},
    'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [],
}
manifest = {'source': 'BodyParts3D', 'license': 'CC BY 4.0', 'height': 1.8, 'parts': {}}


def accessor(values, component_type, count, kind, target, bounds=None):
    while len(binary) % 4:
        binary.append(0)
    offset = len(binary)
    binary.extend(values.tobytes())
    view = len(gltf['bufferViews'])
    gltf['bufferViews'].append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(values) * values.itemsize, 'target': target})
    item = {'bufferView': view, 'componentType': component_type, 'count': count, 'type': kind}
    if bounds:
        item['min'], item['max'] = bounds
    gltf['accessors'].append(item)
    return len(gltf['accessors']) - 1


for name, system, members, cell in groups:
    if name in ['skin', 'skeleton']:
        continue
    positions, indices = [], []
    for file_id in sorted(members):
        if file_id not in files:
            continue
        vertices, triangles = read_obj(file_id)
        base = len(positions)
        positions.extend(normalized(vertex) for vertex in vertices)
        unique_triangles = set()
        for triangle in triangles:
            ids = triangle
            if len(set(ids)) == 3 and ids not in unique_triangles:
                unique_triangles.add(ids)
                indices.extend(base + i for i in ids)
    low = [min(v[i] for v in positions) for i in range(3)]
    high = [max(v[i] for v in positions) for i in range(3)]
    p = accessor(array.array('f', [v for point in positions for v in point]), 5126, len(positions), 'VEC3', 34962, (low, high))
    ix = accessor(array.array('I', indices), 5125, len(indices), 'SCALAR', 34963)
    mesh_index = len(gltf['meshes'])
    gltf['meshes'].append({'name': name, 'primitives': [{'attributes': {'POSITION': p}, 'indices': ix}]})
    gltf['nodes'].append({'name': name, 'mesh': mesh_index, 'extras': {'system': system, 'anatomyId': name}})
    gltf['scenes'][0]['nodes'].append(mesh_index)
    manifest['parts'][name] = {'system': system, 'center': [(low[i] + high[i]) / 2 for i in range(3)], 'min': low, 'max': high, 'triangles': len(indices) // 3}
    print(name, len(positions), 'vertices,', len(indices) // 3, 'triangles')

gltf['buffers'].append({'byteLength': len(binary)})
json_bytes = json.dumps(gltf, separators=(',', ':')).encode()
json_bytes += b' ' * (-len(json_bytes) % 4)
binary += b'\x00' * (-len(binary) % 4)
length = 12 + 8 + len(json_bytes) + 8 + len(binary)
with (BUILD / 'body-uncompressed.glb').open('wb') as destination:
    destination.write(struct.pack('<III', 0x46546C67, 2, length))
    destination.write(struct.pack('<II', len(json_bytes), 0x4E4F534A))
    destination.write(json_bytes)
    destination.write(struct.pack('<II', len(binary), 0x004E4942))
    destination.write(binary)
(OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
print('Prepared', round(length / 1e6, 2), 'MB GLB')
