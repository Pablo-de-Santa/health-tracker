"""Register the reference skins and keep their surfaces closed."""
import io
import json
import struct
import zipfile
from pathlib import Path

import numpy as np
import trimesh
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
from skimage.measure import marching_cubes

PITCH = .004
GRID_MIN = np.array([-112, -234, -75])
SHAPE = (225, 469, 161)
ORIGIN = GRID_MIN * PITCH


def smooth(value):
    t = np.clip(value, 0, 1)
    return t * t * (3 - 2 * t)


class AnatomyAsset:
    def __init__(self, path):
        data = Path(path).read_bytes()
        length = struct.unpack_from('<I', data, 12)[0]
        self.document = json.loads(data[20:20 + length])
        self.binary = bytearray(data[28 + length:])
        self.nodes = {node['name']: node for node in self.document['nodes']}

    def primitive(self, name):
        return self.document['meshes'][self.nodes[name]['mesh']]['primitives'][0]

    def read(self, index, dtype, size):
        accessor = self.document['accessors'][index]
        view = self.document['bufferViews'][accessor['bufferView']]
        count = accessor['count'] * (3 if accessor['type'] == 'VEC3' else 1)
        return np.frombuffer(self.binary, dtype, count,
                             view.get('byteOffset', 0) + accessor.get('byteOffset', 0)).copy().reshape(-1, size)

    def mesh(self, name):
        primitive = self.primitive(name)
        positions = self.read(primitive['attributes']['POSITION'], '<f4', 3)
        indices = self.read(primitive['indices'], '<u4', 3)
        mesh = trimesh.Trimesh(positions, indices, process=False)
        mesh.remove_unreferenced_vertices()
        return mesh

    def write(self, index, array, bounds=None):
        accessor = self.document['accessors'][index]
        view = self.document['bufferViews'][accessor['bufferView']]
        data = array.tobytes()
        view.update(byteOffset=len(self.binary), byteLength=len(data))
        self.binary.extend(data)
        accessor.update(count=len(array), **(bounds or {}))

    def replace(self, name, mesh, part):
        bounds = dict(min=mesh.bounds[0].tolist(), max=mesh.bounds[1].tolist())
        primitive = self.primitive(name)
        self.write(primitive['attributes']['POSITION'], mesh.vertices.astype('<f4'), bounds)
        self.write(primitive['indices'], mesh.faces.astype('<u4').ravel())
        part.update(bounds, center=mesh.bounds.mean(axis=0).tolist(), triangles=len(mesh.faces))

    def add(self, name, mesh, part, **extras):
        primitive = {'attributes': {}}
        for attribute, size, kind, target in (
            ('POSITION', 3, 5126, 34962), ('indices', 1, 5125, 34963),
        ):
            index = len(self.document['accessors'])
            view = len(self.document['bufferViews'])
            self.document['bufferViews'].append({'buffer': 0, 'target': target})
            self.document['accessors'].append({
                'bufferView': view, 'componentType': kind, 'type': 'VEC3' if size == 3 else 'SCALAR',
            })
            if attribute == 'POSITION':
                primitive['attributes'][attribute] = index
            else:
                primitive[attribute] = index
        node = {'name': name, 'mesh': len(self.document['meshes']), 'extras': {
            'system': part['system'], **extras,
        }}
        self.document['scenes'][self.document['scene']]['nodes'].append(len(self.document['nodes']))
        self.document['nodes'].append(node)
        self.document['meshes'].append({'name': name, 'primitives': [primitive]})
        self.nodes[name] = node
        self.replace(name, mesh, part)

    def save(self, path):
        self.document['buffers'][0]['byteLength'] = len(self.binary)
        header = json.dumps(self.document, separators=(',', ':')).encode()
        header += b' ' * (-len(header) % 4)
        with Path(path).open('wb') as output:
            output.write(struct.pack('<IIIII', 0x46546C67, 2, 28 + len(header) + len(self.binary), len(header), 0x4e4f534a))
            output.write(header)
            output.write(struct.pack('<II', len(self.binary), 0x004e4942))
            output.write(self.binary)


def voxelize(mesh):
    cells = np.round(mesh.voxelized(PITCH).points / PITCH).astype(np.int32) - GRID_MIN
    cells = cells[np.all((cells >= 0) & (cells < SHAPE), axis=1)]
    mask = np.zeros(SHAPE, bool)
    mask[tuple(cells.T)] = True
    return ndimage.binary_fill_holes(mask)


def signed_distance(mask):
    return (ndimage.distance_transform_edt(mask) - ndimage.distance_transform_edt(~mask)).astype(np.float32) * PITCH


def hand_surface():
    # BodyParts3D skin shares the provenance and relaxed hand pose of the
    # Z-Anatomy skeleton. Use only its distal hands and wrists.
    with zipfile.ZipFile('.anatomy/sources/bodyparts3d.zip') as archive:
        entry = next(name for name in archive.namelist() if name.endswith('/FJ2810.obj'))
        mesh = trimesh.load(io.BytesIO(archive.read(entry)), file_type='obj', process=False)
    points = (mesh.vertices - mesh.bounds.mean(axis=0)) * (1.8 / mesh.extents[2])
    mesh.vertices = points[:, [0, 2, 1]] * [1, 1, -1]
    return signed_distance(voxelize(mesh))


def flatten_abdomen(vertices):
    x, y, z = vertices.T
    # Float32 rounding can move a clipped endpoint outside the spline domain.
    depth = PchipInterpolator(
        [-.09, -.03, .035, .09, .145, .217, .27, .317, .37, .41],
        [.090, .093, .103, .112, .117, .128, .141, .146, .15, .156],
        extrapolate=False,
    )(np.clip(y.astype(np.float64, copy=False), -.09, .41))
    front = np.maximum(z - depth, 0)
    torso = (1 - smooth((np.abs(x) - .125) / .08)) * smooth((y + .09) / .09) * smooth((.41 - y) / .065)
    # A smooth cap flattens the profile while leaving room for the bowel and
    # blending through the ribs, pelvis and sides of the existing skin.
    z -= .98 * torso * front ** 2 / (front + .0014)


def refine_male_contours(vertices):
    x, y, z = vertices.T
    trunk = 1 - smooth((np.abs(x) - .12) / .08)
    abdomen_depth = PchipInterpolator(
        [.10, .145, .20, .26, .30, .34, .376, .41],
        [.118, .119, .120, .122, .124, .129, .140, .148],
    )(np.clip(y, .10, .41))
    abdomen = smooth((y - .10) / .08) * smooth((.42 - y) / .06)
    excess = np.maximum(z - abdomen_depth, 0)
    z -= .99 * trunk * abdomen * excess ** 2 / (excess + .001)

    chest = smooth((y - .345) / .062) * smooth((.54 - y) / .094)
    front = smooth((z - .058) / .065)
    z += .011 * trunk * chest * front


def fit_shell(mesh, sex, hands, support):
    points = mesh.vertices.copy()
    x, y, z = points.T
    # Align the HRA female reference's posterior posture to the shared upright
    # frame before fitting its skin. Preserve the existing torso contours.
    if sex == 'female':
        shift = np.interp(y, [-.2, -.05, .15, .34, .53, .66, .79, .9],
                          [0, .056, .062, .067, .069, .066, .048, .039])
        trunk = 1 - smooth((np.abs(x) - .15) / .11)
        x -= .006 * smooth((y - .56) / .17)
        z += shift * trunk
    else:
        z -= .01 * smooth((y - .65) / .14)
    mesh.vertices = points
    field = signed_distance(voxelize(mesh))
    gx = (ORIGIN[0] + np.arange(SHAPE[0])[:, None, None] * PITCH)
    gy = (ORIGIN[1] + np.arange(SHAPE[1])[None, :, None] * PITCH)
    hand_weight = smooth((np.abs(gx) - .18) / .049) * smooth((.085 - gy) / .12) * smooth((gy + .29) / .075)
    field += hand_weight * (hands - field)
    field = ndimage.gaussian_filter(np.maximum(field, support), .8)
    vertices, triangles, _, _ = marching_cubes(field, level=0, spacing=(PITCH,) * 3, allow_degenerate=False)
    vertices += ORIGIN
    # Retain the neutral contours across both existing skin references.
    px, py, pz = vertices.T
    pelvis = smooth((.094 - np.abs(px)) / .049) * smooth((.003 - py) / .063) * smooth((py + .235) / .056)
    pz -= pelvis * np.maximum(pz - .094, 0)
    flatten_abdomen(vertices)
    shell = trimesh.Trimesh(vertices, triangles, process=False)
    shell = max(shell.split(only_watertight=False), key=lambda component: len(component.faces))
    shell.fix_normals()
    assert shell.is_watertight, f'{sex} skin must form a closed surface'
    for faces in (40000, 65000, 95000):
        reduced = shell.simplify_quadric_decimation(face_count=faces)
        reduced.fill_holes()
        if reduced.is_watertight:
            return reduced
    return shell


SHELL_TRANSFORMATION = 'Reference skin fitted to the selected skeletal frame with articulated hand surfaces, a flat abdomen and a neutral pelvis.'
MALE_SHELL_TRANSFORMATION = SHELL_TRANSFORMATION + ' The male chest uses a broad pectoral contour above a tapered abdomen.'


def main():
    asset = AnatomyAsset('.anatomy/build/body-uncompressed.glb')
    solid = np.zeros(SHAPE, bool)
    for name in ('skeleton', 'skeleton-joints', 'brain', 'spinal-cord', 'heart', 'left-ventricle',
                 'right-ventricle', 'liver', 'pancreas', 'left-kidney', 'right-kidney', 'left-lung', 'right-lung'):
        solid |= voxelize(asset.mesh(name))
    support = .010 - ndimage.distance_transform_edt(~solid).astype(np.float32) * PITCH
    x_grid = ORIGIN[0] + np.arange(SHAPE[0])[:, None, None] * PITCH
    y_grid = ORIGIN[1] + np.arange(SHAPE[1])[None, :, None] * PITCH
    fingers = smooth((np.abs(x_grid) - .193) / .035) * smooth((.014 - y_grid) / .065) * smooth((y_grid + .23) / .047)
    support -= .0058 * fingers
    hands = hand_surface()
    manifest_path = Path('public/assets/anatomy/manifest.json')
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    for part in manifest['parts'].values():
        part.pop('male', None)
        part.pop('female', None)
    for sex in ('male', 'female'):
        name = 'body-' + sex
        shell = fit_shell(asset.mesh(name), sex, hands, support)
        part = manifest['parts'][name]
        asset.replace(name, shell, part)
        low = shell.simplify_quadric_decimation(face_count=16000)
        asset.replace(name + '-lod', low, manifest['parts'][name + '-lod'])
        part['transformation'] = SHELL_TRANSFORMATION
        print(sex, len(shell.faces), 'triangles; closed fitted shell', flush=True)
    asset.save('.anatomy/build/body-fitted.glb')
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
