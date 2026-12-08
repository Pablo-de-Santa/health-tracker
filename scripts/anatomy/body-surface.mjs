/** Drop gross outliers without cutting valid long triangles along the femur or tibia. */
export function removeBridgeFaces(positions, indices, maxEdge = 0.24) {
  const clean = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const edge = (p, q) => Math.hypot(positions[p] - positions[q], positions[p + 1] - positions[q + 1], positions[p + 2] - positions[q + 2]);
    if (Math.max(edge(a,b), edge(a,c), edge(b,c)) <= maxEdge) clean.push(indices[i], indices[i + 1], indices[i + 2]);
  }
  return new Uint32Array(clean);
}

/** Separate coincident surface fans joined by decimation. Positions stay unchanged. */
export function splitSurfaceFans(positions, indices) {
  const edges = new Map(), faces = new Map();
  const edgeKey = (a,b) => a < b ? a + ',' + b : b + ',' + a;
  for (let i = 0; i < indices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indices[i+k], b = indices[i+(k+1)%3], key = edgeKey(a,b);
      if (!edges.has(key)) edges.set(key, []); edges.get(key).push(i);
      if (!faces.has(a)) faces.set(a, []); faces.get(a).push(i);
    }
  }
  const affected = new Set();
  for (const [key, edge] of edges) if (edge.length > 2) key.split(',').forEach(vertex => affected.add(Number(vertex)));
  if (!affected.size) return { positions, indices };
  const output = [...positions], result = new Uint32Array(indices);
  for (const vertex of affected) {
    const remaining = new Set(faces.get(vertex)), components = [];
    while (remaining.size) {
      const queue = [remaining.values().next().value], component = [];
      remaining.delete(queue[0]);
      while (queue.length) {
        const face = queue.pop(); component.push(face);
        for (let k = 0; k < 3; k++) {
          const neighbor = indices[face+k]; if (neighbor === vertex) continue;
          const edge = edges.get(edgeKey(vertex,neighbor));
          if (edge?.length !== 2) continue;
          for (const adjacent of edge) if (remaining.delete(adjacent)) queue.push(adjacent);
        }
      }
      components.push(component);
    }
    for (const component of components.slice(1)) {
      const duplicate = output.length / 3;
      output.push(...positions.subarray(vertex*3,vertex*3+3));
      for (const face of component) for (let k=0;k<3;k++) if (indices[face+k] === vertex) result[face+k] = duplicate;
    }
  }
  return { positions: new Float32Array(output), indices: result };
}

export function isClosedSurface(indices, vertexCount) {
  const edges=new Map();
  for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
    const a=indices[i+k],b=indices[i+(k+1)%3],key=Math.min(a,b)*vertexCount+Math.max(a,b);
    edges.set(key,(edges.get(key)??0)+1);
  }
  return [...edges.values()].every(count=>count===2);
}
import { ShapeUtils, Vector2, Vector3 } from 'three';


/** Patch small, unambiguous tears in exterior meshes. Leave larger source openings as-is. */
export function repairSmallHoles(positions, indices, maxDiameter) {
  const edges = new Map();
  const vertexCount = positions.length / 3;
  for (let i = 0; i < indices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indices[i + k], b = indices[i + (k + 1) % 3];
      const key = Math.min(a, b) * vertexCount + Math.max(a, b);
      if (edges.has(key)) edges.set(key, null);
      else edges.set(key, [a, b]);
    }
  }
  const next = new Map(), incoming = new Map();
  for (const edge of edges.values()) {
    if (!edge) continue;
    const [a, b] = edge;
    next.set(a, next.has(a) ? null : b);
    incoming.set(b, (incoming.get(b) ?? 0) + 1);
  }
  const patches = [], visited = new Set();
  for (const start of next.keys()) {
    if (visited.has(start)) continue;
    const loop = [];
    let at = start;
    while (at != null && !visited.has(at) && incoming.get(at) === 1) {
      visited.add(at);
      loop.push(at);
      at = next.get(at);
    }
    if (at !== start || loop.length < 3 || loop.length > 128) continue;
    const points = loop.map(index => new Vector3().fromArray(positions, index * 3));
    if (points.some((point, i) => points.slice(i + 1).some(other => point.distanceToSquared(other) > maxDiameter ** 2))) continue;
    const normal = new Vector3();
    const cross = new Vector3();
    points.forEach((point, i) => normal.add(cross.crossVectors(point, points[(i + 1) % points.length])));
    const [x, y, z] = normal.toArray().map(Math.abs);
    if (Math.max(x, y, z) < 1e-12) continue;
    const contour = points.map(p => x >= y && x >= z ? new Vector2(p.y, p.z) : y >= z ? new Vector2(p.z, p.x) : new Vector2(p.x, p.y));
    const faces = ShapeUtils.triangulateShape(contour, []);
    if (faces.length !== loop.length - 2) continue;
    // The patch must traverse a shared edge opposite to the source surface.
    const [a, b, c] = faces[0];
    const signedArea = (contour[b].x - contour[a].x) * (contour[c].y - contour[a].y) - (contour[b].y - contour[a].y) * (contour[c].x - contour[a].x);
    const reverse = (signedArea < 0) === ShapeUtils.isClockWise(contour);
    for (const [a, b, c] of faces) patches.push(loop[a], loop[reverse ? c : b], loop[reverse ? b : c]);
  }
  if (!patches.length) return indices;
  const repaired = new Uint32Array(indices.length + patches.length);
  repaired.set(indices); repaired.set(patches, indices.length);
  return repaired;
}
