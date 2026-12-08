"""Prepare closed, neutral mannequin surfaces from the CC BY 4.0 HRA skins.

Run with .cache/anatomy-env/Scripts/python.exe scripts/remesh-body.py.
Only the display skin is voxel-remeshed; organs and bones retain their source surfaces.
"""
import json
import sys
from pathlib import Path
import numpy as np
import trimesh
from scipy import ndimage
from skimage.measure import marching_cubes, find_contours, approximate_polygon
from skimage.draw import polygon


def smooth(value):
    t = np.clip(value, 0, 1)
    return t * t * (3 - 2 * t)


for sex, source in [('male', 'VH_M_Skin'), ('female', 'VH_F_Skin')]:
    if len(sys.argv) > 1 and sex not in sys.argv[1:]:
        continue
    mesh = trimesh.load(f'.cache/{source}.glb', force='scene').to_geometry()
    # glTF duplicates vertices at normal/UV seams. Weld before topology processing.
    mesh.merge_vertices(merge_tex=True, merge_norm=True, digits_vertex=6)
    v = mesh.vertices.copy()
    scale = 1.8 / np.ptp(v[:, 1])
    v[:, 1] -= (v[:, 1].min() + v[:, 1].max()) / 2
    v *= scale
    # A continuous pose warp brings the reference arms alongside the skeletal frame.
    side = np.sign(v[:, 0])
    angle = .33 * smooth((np.abs(v[:, 0]) - .20) / .075) * smooth((v[:, 1] + .42) / .12) * smooth((.69 - v[:, 1]) / .12)
    dx, dy = np.abs(v[:, 0]) - .165, v[:, 1] - .55
    v[:, 0] = side * (.165 + dx * np.cos(angle) + dy * np.sin(angle))
    v[:, 1] = .55 - dx * np.sin(angle) + dy * np.cos(angle)
    if sex == 'male':
        v[:, 0] -= np.sign(v[:, 0]) * .095 * smooth((-.13 - v[:, 1]) / .55)
    # Match the source wrist and finger surfaces to the skeleton's relaxed hands.
    # Limit the warp to the hands and distal forearms so it cannot move the hips.
    hand = smooth((np.abs(v[:, 0]) - .178) / .045) * smooth((.18 - v[:, 1]) / .16)
    v[:, 0] += side * hand * (.026 if sex == 'male' else .031)
    v[:, 2] += hand * (.025 if sex == 'male' else .064)
    if sex == 'male':
        v[:, 1] -= hand * np.clip(.009 - v[:, 1], 0, .13) * .40
    else:
        v[:, 1] += hand * .016
    # Bring the reference feet and ankles over the corresponding bones.
    if sex == 'male':
        ankle = smooth((-.61 - v[:, 1]) / .22)
        v[:, 0] -= side * ankle * .012
        v[:, 2] += ankle * .063
    else:
        lower_leg = smooth((-.26 - v[:, 1]) / .50)
        v[:, 0] -= side * lower_leg * np.where(side < 0, .068, .055)
        v[:, 2] += lower_leg * .054
    mesh.vertices = v
    mesh = mesh.simplify_quadric_decimation(face_count=45000)
    pitch = .003
    voxels = mesh.voxelized(pitch).fill()
    solid = np.pad(voxels.matrix, 3)
    origin = voxels.transform[:3, 3] - pitch * 3
    # Use broadcast grids to avoid allocating three full coordinate arrays.
    x = origin[0] + np.arange(solid.shape[0])[:, None, None] * pitch
    y = origin[1] + np.arange(solid.shape[1])[None, :, None] * pitch
    z = origin[2] + np.arange(solid.shape[2])[None, None, :] * pitch
    solid = ndimage.binary_closing(solid, iterations=1)
    solid = ndimage.binary_fill_holes(solid)
    distance = (ndimage.distance_transform_edt(solid) - ndimage.distance_transform_edt(~solid)).astype(np.float32) * pitch
    # Preserve the actual source hips and legs. A localized morphological opening
    # removes small external genital features without constructing replacement anatomy.
    opened = ndimage.binary_opening(solid, iterations=14 if sex=='male' else 10)
    neutral = (ndimage.distance_transform_edt(opened) - ndimage.distance_transform_edt(~opened)).astype(np.float32) * pitch
    weight = (smooth((.075-y)/.055) * smooth((y+.32)/.065) * smooth((.13-np.abs(x))/.045) * smooth((z+.055)/.04)).astype(np.float32)
    field = distance * (1-weight) + neutral * weight
    field = ndimage.gaussian_filter(field, sigma=1.0)
    positions, indices, _, _ = marching_cubes(field, level=.00005, spacing=(pitch, pitch, pitch), allow_degenerate=False)
    positions += origin
    if sex == 'male':
        # Soften the transition from the abdomen into the neutral pelvic surface.
        px, py, pz = positions.T
        blend = smooth((.10-np.abs(px))/.055) * smooth((.005-py)/.065) * smooth((py+.24)/.06)
        pz -= blend * np.maximum(pz - .096, 0)
    result = trimesh.Trimesh(positions, indices, process=True)
    components = result.split(only_watertight=False)
    result = max(components, key=lambda component: len(component.faces))
    result.fix_normals()
    result.fill_holes()
    print(sex, 'remeshed closure:', result.is_watertight, 'faces:', len(result.faces), flush=True)
    original = result
    result = original.simplify_quadric_decimation(face_count=26000)
    result.fill_holes()
    if not result.is_watertight:
        print(sex, 'preserving closed remesh because decimation altered topology', flush=True)
        result = original
    assert result.is_watertight, f'{sex} mannequin surface must be closed'
    target = Path(f'.cache/mannequin-{sex}.json')
    target.write_text(json.dumps({'positions': result.vertices.reshape(-1).tolist(), 'indices': result.faces.reshape(-1).tolist()}))
    if sex == 'male':
        points = np.column_stack((300 - result.vertices[:, 1] * 330, 120 + result.vertices[:, 0] * 330))
        silhouette = np.zeros((600, 240), dtype=bool)
        for face in result.faces:
            rows, columns = polygon(points[face, 0], points[face, 1], silhouette.shape)
            silhouette[rows, columns] = True
        paths = []
        for contour in find_contours(silhouette, .5):
            contour = approximate_polygon(contour, tolerance=.65)
            paths.append('M' + ' L'.join(f'{x:.1f},{y:.1f}' for y, x in contour) + ' Z')
        Path('public/assets/anatomy/loading-silhouette.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 600"><path fill="white" fill-rule="evenodd" d="' + ' '.join(paths) + '"/></svg>')
    print(sex, len(result.faces), 'faces; closed:', result.is_watertight, flush=True)
