import json
from pathlib import Path
import numpy as np
from skimage.draw import polygon
from skimage.measure import find_contours, approximate_polygon
for sex in ['male','female']:
    mesh=json.loads(Path(f'.anatomy/build/outline-{sex}.json').read_text())
    vertices=np.array(mesh['positions']).reshape(-1,3)
    faces=np.array(mesh['indices']).reshape(-1,3)
    silhouette=np.zeros((600,240),dtype=bool)
    points=np.column_stack((300-vertices[:,1]*330,120+vertices[:,0]*330))
    for face in faces:
        rows,columns=polygon(points[face,0],points[face,1],silhouette.shape)
        silhouette[rows,columns]=True
    paths=[]
    for contour in find_contours(silhouette,.5):
        contour=approximate_polygon(contour,tolerance=.65)
        paths.append('M'+' L'.join(f'{x:.1f},{y:.1f}' for y,x in contour)+' Z')
    Path(f'public/assets/anatomy/loading-{sex}.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 600"><path fill="white" fill-rule="evenodd" d="'+' '.join(paths)+'"/></svg>')
    print(sex,'loading outline matches delivered body mesh')
