export interface CameraView { x: number; y: number; z: number; tx: number; ty: number; tz: number }
export interface OrbitPose { yaw: number; radius: number; height: number; tx: number; ty: number; tz: number }
export interface CameraStop { scroll: number; pose: OrbitPose }
export interface ViewportRegion { left: number; right: number; top: number; bottom: number }

export function holdChapterPoses(stops: readonly CameraStop[], approach: number): CameraStop[] {
  return stops.flatMap((stop, index) => {
    const next = stops[index + 1];
    if (!next || next.scroll <= stop.scroll) return [stop];
    const distance = Math.min(approach, (next.scroll - stop.scroll) * .6);
    return [stop, { pose: stop.pose, scroll: next.scroll - distance }];
  });
}

/** Fit world points inside a region in normalized device coordinates. */
export function fitOrbit(points: readonly (readonly [number, number, number])[], region: ViewportRegion, yaw: number, fov: number, aspect: number, minRadius = .22): OrbitPose {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const projected = points.map(([x, y, z]) => [x * cos - z * sin, y, x * sin + z * cos]);
  const [u, v, w] = [0, 1, 2].map(axis => {
    const values = projected.map(point => point[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  });
  const tanY = Math.tan(fov / 2), tanX = tanY * aspect;
  const centerX = (region.left + region.right) * tanX / 2;
  const centerY = (region.top + region.bottom) * tanY / 2;
  const spanX = (region.right - region.left) * tanX / 2;
  const spanY = (region.top - region.bottom) * tanY / 2;
  let radius = minRadius;
  for (const [x, y, z] of projected) {
    const depth = z - w;
    radius = Math.max(radius, depth + .03, depth + Math.abs(x - u + centerX * depth) / spanX, depth + Math.abs(y - v + centerY * depth) / spanY);
  }
  const lateral = u - centerX * radius;
  return { yaw, radius, height: 0, tx: lateral * cos + w * sin, ty: v - centerY * radius, tz: -lateral * sin + w * cos };
}

export function cameraFromOrbit(pose: OrbitPose): CameraView {
  return { x: pose.tx + Math.sin(pose.yaw) * pose.radius, y: pose.ty + pose.height, z: pose.tz + Math.cos(pose.yaw) * pose.radius, tx: pose.tx, ty: pose.ty, tz: pose.tz };
}

/** Continuous orbit keeps the camera outside the anatomy throughout each transition. */
export function sampleOrbit(stops: readonly CameraStop[], scroll: number): OrbitPose {
  if (scroll <= stops[0].scroll) return { ...stops[0].pose };
  let index = 0;
  while (index < stops.length - 2 && scroll > stops[index + 1].scroll) index++;
  const first = stops[index], next = stops[index + 1];
  const raw = Math.min(1, Math.max(0, (scroll - first.scroll) / Math.max(1, next.scroll - first.scroll)));
  return blendOrbit(first.pose, next.pose, raw * raw * (3 - 2 * raw));
}

export function sampleCamera(stops: readonly CameraStop[], scroll: number): CameraView { return cameraFromOrbit(sampleOrbit(stops, scroll)); }

/** Filter scroll before evaluating the orbit. Filtering Cartesian coordinates cuts through the body. */
export function advanceScroll(current: number, target: number, delta: number, reduced = false): number {
  return Math.abs(target - current) < 0.1 ? target : current + (target - current) * cameraBlend(delta, reduced);
}

export function blendOrbit(from: OrbitPose, to: OrbitPose, progress: number): OrbitPose {
  const result = {} as OrbitPose;
  const turn = to.yaw - from.yaw;
  result.yaw = from.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * progress;
  for (const key of ['radius', 'height', 'tx', 'ty', 'tz'] as const) result[key] = from[key] + (to[key] - from[key]) * progress;
  return result;
}

/** One short, refresh-rate-independent filter; no second scroll animation clock. */
export function cameraBlend(deltaMilliseconds: number, reduced = false): number {
  return reduced ? 1 : 1 - Math.exp(-Math.min(64, Math.max(0, deltaMilliseconds)) / 45);
}
