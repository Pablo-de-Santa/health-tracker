"""Fit independent male and female skeletal references to the atlas pose."""
import json
import sys
from pathlib import Path
from runpy import run_path
from urllib.request import urlretrieve

import numpy as np
import trimesh
from scipy import ndimage
from skimage.measure import marching_cubes

shell_tools = run_path(str(Path(__file__).with_name('fit-body-shells.py')))
AnatomyAsset = shell_tools['AnatomyAsset']
smooth = shell_tools['smooth']
PREFIX = 'reference-female-'
SOURCE = 'BoneHub Visible Human Female and Z-Anatomy'
REVISION = 'c315569199186c94e72e4bc509cd0110eb3b78e6'
BONEHUB = f'https://raw.githubusercontent.com/BoneHub/Educational-Atlas/{REVISION}/webpage/Mesh/02_Female'
CACHE = Path('.anatomy/sources/bonehub-female')
ASSETS = Path('public/assets/anatomy')


def source_bone(region, name):
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / (name + '.stl')
    if not path.exists():
        temporary = path.with_suffix('.download')
        urlretrieve(f'{BONEHUB}/{region}/{name}.stl', temporary)
        temporary.replace(path)
    mesh = trimesh.load_mesh(path)
    mesh.vertices = mesh.vertices[:, [0, 2, 1]] * [1, 1, -1]
    return mesh


def female_pose(vertices):
    points = vertices.copy()
    x, y, _ = points.T
    shoulders = smooth((y - .17) / .30) * smooth((.74 - y) / .13)
    trunk = 1 - smooth((np.abs(x) - .175) / .052)
    waist = smooth((y - .065) / .12) * smooth((.38 - y) / .13)
    hips = smooth((y + .26) / .16) * smooth((.16 - y) / .14)
    x *= 1 - .168 * shoulders + trunk * (.076 * hips - .132 * waist)
    return points


def refine_female_contours(vertices):
    x, y, z = vertices.T
    chest_height = smooth((y - .29) / .086) * smooth((.51 - y) / .095)
    chest_front = smooth((z - .055) / .077)
    chest_lateral = np.exp(-((np.abs(x) - .074) / .045) ** 2)
    sternum = 1 - smooth(np.abs(x) / .052)
    z += chest_front * chest_height * (.028 * chest_lateral - .009 * sternum)

    trunk = 1 - smooth((np.abs(x) - .125) / .075)
    waist = smooth((y - .025) / .12) * smooth((.35 - y) / .105)
    z -= .015 * trunk * waist * smooth((z - .045) / .075)
    pelvis = smooth((y + .22) / .15) * smooth((.23 - y) / .14)
    z += .023 * trunk * pelvis * smooth((-.065 - z) / .09)


def posed(mesh):
    mesh.vertices = female_pose(mesh.vertices)
    return mesh


def bone_ends(mesh, axis):
    points = mesh.vertices
    low, high = mesh.bounds[:, axis]
    end = .13 * (high - low)
    return np.array([points[points[:, axis] <= low + end].mean(axis=0),
                     points[points[:, axis] >= high - end].mean(axis=0)])


def register_bone(mesh, target, axis):
    source_ends = bone_ends(mesh, axis)
    target_ends = bone_ends(target, axis)
    old_axis = source_ends[1] - source_ends[0]
    new_axis = target_ends[1] - target_ends[0]
    rotation = trimesh.geometry.align_vectors(old_axis, new_axis)[:3, :3]
    mesh.vertices = (mesh.vertices - source_ends[0]) @ rotation.T * (
        np.linalg.norm(new_axis) / np.linalg.norm(old_axis)
    ) + target_ends[0]
    return mesh


def with_budget(mesh, count):
    if len(mesh.faces) > count:
        return mesh.simplify_quadric_decimation(face_count=count)
    return mesh.copy()


def registered_bones(legacy):
    names = {name: posed(mesh.copy()) for name, mesh in legacy.items()}
    frame = {}

    # Register the scans against the upright spine so ribs and vertebrae
    # remain in the same frame. C1 and C2 use their anatomical catalogue IDs.
    spine = {'C1': 'bone-atlas-c1-', 'C2': 'bone-axis-c2-'}
    spine.update({f'{region}{level}': f'bone-vertebra-{region.lower()}{level}'
                  for region, count in [('C', 7), ('T', 12), ('L', 5)]
                  for level in range(1, count + 1) if region != 'C' or level > 2})
    donors = {level: source_bone('SPINAL_COLUMN', 'VERTEBRA_' + level) for level in spine}
    landmarks = sorted(
        [(donors[level].bounds.mean(axis=0), names[name].bounds.mean(axis=0))
         for level, name in spine.items()], key=lambda pair: pair[0][1],
    )
    raw, upright = map(np.array, zip(*landmarks))

    def torso(mesh):
        p = mesh.vertices
        x, y, z = p.T
        torso_y = np.interp(y, raw[:, 1], upright[:, 1])
        torso_y += .0011 * (np.minimum(y - raw[0, 1], 0) + np.maximum(y - raw[-1, 1], 0))
        x = (x - np.interp(y, raw[:, 1], raw[:, 0])) * .00104
        z = (z - np.interp(y, raw[:, 1], raw[:, 2])) * .00105 + np.interp(y, raw[:, 1], upright[:, 2])
        mesh.vertices = np.column_stack((x, torso_y, z))
        return mesh

    for level, name in spine.items():
        frame[name] = torso(donors[level])
    ordinal = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split()
    for side in ['LEFT', 'RIGHT']:
        suffix = side[0].lower()
        for number, order in enumerate(ordinal, 1):
            key = f'bone-{order}-rib{suffix}'
            frame[key] = torso(source_bone('THORAX', f'RIB_{number}_{side}'))
        region = f'UPPER_EXTREMITY_{side}'
        clavicle = f'bone-clavicle{suffix}'
        frame[clavicle] = register_bone(torso(source_bone(region, f'CLAVICLE_{side}')), names[clavicle], 0)
        scapula = f'bone-scapula{suffix}'
        blade = torso(source_bone(region, f'SCAPULA_{side}'))
        lateral = int(side == 'LEFT')
        blade.vertices += bone_ends(names[scapula], 0)[lateral] - bone_ends(blade, 0)[lateral]
        frame[scapula] = blade

    sternum = torso(source_bone('THORAX', 'STERNUM'))
    frame['sternum'] = sternum
    sternum_low, sternum_high = sternum.bounds[:, 1]
    sternum_position = (sternum.triangles_center[:, 1] - sternum_low) / (sternum_high - sternum_low)
    for name, start, end in [('bone-manubrium-of-sternum', .75, 1), ('bone-body-of-sternum', .15, .75),
                             ('bone-xiphoid-process', 0, .15)]:
        names[name] = sternum.submesh([(sternum_position >= start) & (sternum_position <= end)], append=True)

    sacrum = source_bone('SPINAL_COLUMN', 'SACRUM')
    sacral_origin = sacrum.bounds.mean(axis=0)

    def pelvis(mesh):
        mesh.vertices = (mesh.vertices - sacral_origin) * [.001065, .00105, .00103] + [0, .072, -.051]
        return mesh

    frame['bone-sacrum'] = pelvis(sacrum)
    for side in ['LEFT', 'RIGHT']:
        suffix = side[0].lower()
        region = f'LOWER_EXTREMITY_{side}'
        frame[f'bone-hip-bone{suffix}'] = pelvis(source_bone(region, f'HIP_{side}'))
        for bone in ['FEMUR', 'TIBIA', 'FIBULA']:
            name = f'bone-{bone.lower()}{suffix}'
            frame[name] = register_bone(source_bone(region, f'{bone}_{side}'), names[name], 1)
        name = f'bone-patella{suffix}'
        knee = source_bone(region, f'PATELLA_{side}')
        knee.vertices = (knee.vertices - knee.bounds.mean(axis=0)) * .00105 + names[name].bounds.mean(axis=0)
        frame[name] = knee

    head = source_bone('SKULL', 'SKULL_CRANIAL_MAXILLA')
    jaw = source_bone('SKULL', 'SKULL_MANDIBLE')
    head_bounds = trimesh.util.concatenate([head, jaw]).bounds
    offset = np.array([0, .778, .016]) - head_bounds.mean(axis=0) * .00102
    for mesh in [head, jaw]:
        mesh.vertices = mesh.vertices * .00102 + offset
    frame['cranium'] = head
    frame['bone-mandible'] = jaw

    # The donor combines the cranium and maxilla, and the sacrum and coccyx.
    # Retain fitted legacy catalogue cutaways and individual digits for detail.
    for name, mesh in names.items():
        if name.startswith('bone-') and mesh.bounds[0, 1] > .65 and name not in frame:
            mesh.vertices = (mesh.vertices - [0, .778, .016]) * [.91, .96, .96] + [0, .778, .016]
        if name not in frame and not (mesh.bounds[0, 1] > .65 or name in {
            'bone-coccyx', 'bone-manubrium-of-sternum', 'bone-body-of-sternum', 'bone-xiphoid-process',
        }):
            frame[name] = mesh
    names.update({name: mesh for name, mesh in frame.items() if name in names})
    return frame, names


def fit_female_surface(skin, support):
    voxelize = shell_tools['voxelize']
    signed_distance = shell_tools['signed_distance']
    pitch, origin = shell_tools['PITCH'], shell_tools['ORIGIN']
    skin = posed(skin)
    vertices = skin.vertices.copy()
    refine_female_contours(vertices)
    skin.vertices = vertices
    current = signed_distance(voxelize(skin))
    solid = np.zeros(current.shape, dtype=bool)
    for mesh in support:
        solid |= voxelize(mesh)
    padding = .010 - ndimage.distance_transform_edt(~solid).astype(np.float32) * pitch
    grid_x = origin[0] + np.arange(current.shape[0])[:, None, None] * pitch
    grid_y = origin[1] + np.arange(current.shape[1])[None, :, None] * pitch
    fingers = smooth((np.abs(grid_x) - .193) / .045) * smooth((.014 - grid_y) / .065) * smooth((grid_y + .23) / .047)
    padding -= .006 * fingers
    field = ndimage.gaussian_filter(np.maximum(current, padding), .65)
    vertices, faces, _, _ = marching_cubes(field, level=0, spacing=(pitch,) * 3, allow_degenerate=False)
    vertices += origin
    surface = trimesh.Trimesh(vertices, faces, process=False)
    surface = max(surface.split(only_watertight=False), key=lambda item: len(item.faces))
    surface.fix_normals()
    for count in [40000, 65000, 95000]:
        simplified = with_budget(surface, count)
        if simplified.is_watertight:
            return simplified
    assert surface.is_watertight, 'Female skin must form a closed surface'
    return surface


def main():
    path = ASSETS / 'manifest.json'
    catalogue_path = ASSETS / 'systems-manifest.json'
    manifest = json.loads(path.read_text(encoding='utf8'))
    catalogue = json.loads(catalogue_path.read_text(encoding='utf8'))
    core = AnatomyAsset(sys.argv[1] if len(sys.argv) > 1 else '.anatomy/build/body-fitted.glb')
    details = AnatomyAsset('.anatomy/build/systems-uncompressed.glb')
    male = {name: details.mesh(name) for name in details.nodes if name.startswith('bone-')}
    frame, variants = registered_bones(male)
    high = trimesh.util.concatenate([with_budget(mesh, 4200) for mesh in frame.values()])
    low = with_budget(high, 68000)
    joints = posed(core.mesh('skeleton-joints'))
    print(f'Prepared female reference with {len(frame)} assembled components', flush=True)

    path_parts = manifest['parts']
    for id, mesh in [('skeleton', high), ('skeleton-lod', low), ('skeleton-joints', joints)]:
        part = {'system': 'skeletal', 'source': SOURCE, 'license': 'CC BY-SA 4.0'}
        path_parts[PREFIX + id] = part
        display = {'displayOf': PREFIX + 'skeleton'} if id.endswith('-lod') else {}
        core.add(PREFIX + id, mesh, part, **display)

    print('Fitting the two reference shells', flush=True)
    male_skin = core.mesh('body-male')
    male_vertices = male_skin.vertices.copy()
    shell_tools['refine_male_contours'](male_vertices)
    male_skin.vertices = male_vertices
    organs = ('heart', 'left-ventricle', 'right-ventricle', 'liver', 'pancreas',
              'left-kidney', 'right-kidney', 'left-lung', 'right-lung')
    female_skin = fit_female_surface(core.mesh('body-female'), [high, joints, *(core.mesh(name) for name in organs)])
    for sex, skin in [('male', male_skin), ('female', female_skin)]:
        name = 'body-' + sex
        core.replace(name, skin, path_parts[name])
        core.replace(name + '-lod', with_budget(skin, 16000), path_parts[name + '-lod'])
        path_parts[name]['transformation'] = (
            shell_tools['MALE_SHELL_TRANSFORMATION'] if sex == 'male'
            else shell_tools['SHELL_TRANSFORMATION'] + ' The shoulder girdle and skin are fitted to a petite frame with a tapered waist, a rounded hip line and a softly defined chest contour.'
        )

    for name, mesh in variants.items():
        part = {
            'system': 'skeletal', 'source': SOURCE, 'license': 'CC BY-SA 4.0',
            'referenceOf': name,
        }
        catalogue['parts'][PREFIX + name] = part
        details.add(PREFIX + name, with_budget(mesh, 4200), part)

    attribution = ' Female skeletal geometry adapted from BoneHub Visible Human Female, CC BY 4.0.'
    for asset in (core, details):
        copyright = asset.document['asset'].get('copyright', '')
        asset.document['asset']['copyright'] = copyright + attribution
    manifest['source'] = 'Z-Anatomy and BoneHub skeletal references; Human Reference Atlas organs and adapted mannequin surfaces; BodyParts3D aorta'
    core.save('.anatomy/build/body-references.glb')
    details.save('.anatomy/build/systems-references.glb')
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf8')
    catalogue_path.write_text(json.dumps(catalogue, ensure_ascii=False, indent=2), encoding='utf8')


if __name__ == '__main__':
    main()
