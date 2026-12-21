import { Box3, OrthographicCamera, PerspectiveCamera, Vector3 } from "three";

// Board coordinates +X right, +Y back, +Z up map to Three's X, -Z, Y.
export const views = {
  Isometric: [1, 1, 1], Angle: [0.67, 1.28, 1.13],
  Top: [0, 1, 0], Bottom: [0, -1, 0],
  Front: [0, 0, 1], Back: [0, 0, -1], Right: [1, 0, 0], Left: [-1, 0, 0],
} as const;
export type View = keyof typeof views;
export type Projection = "Orthographic" | "Perspective";
export type Camera = OrthographicCamera | PerspectiveCamera;
export const viewNames = Object.keys(views) as View[];
const orthoDistance = 3100;
const tangent = (c: PerspectiveCamera) => Math.tan(c.fov * Math.PI / 360);

export function directionFor(view: View) {
  const vector = new Vector3(...views[view]);
  // Give polar views a consistent screen-up direction when orbiting.
  if (view === "Top" || view === "Bottom") vector.z = 1e-6;
  return vector.normalize();
}

export function identifyView(camera: Camera): View | "Free" {
  const direction = camera.getWorldDirection(new Vector3()).negate();
  // A horizontal drag at a pole rolls the view without noticeably changing its direction.
  const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  return viewNames.find(name => {
    const expected = directionFor(name);
    return direction.distanceToSquared(expected) < 1e-12 &&
      right.distanceToSquared(new Vector3().crossVectors(camera.up, expected).normalize()) < 1e-12;
  }) ?? "Free";
}

export function resizeCamera(camera: Camera, w: number, h: number, size: number) {
  if (camera instanceof OrthographicCamera) {
    const unit = size / Math.min(w, h);
    camera.left = -w * unit / 2; camera.right = -camera.left;
    camera.bottom = -h * unit / 2; camera.top = -camera.bottom;
  } else camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

export function frameCamera(camera: Camera, target: Vector3, bounds: Box3, width: number, height: number, view?: View) {
  const direction = view ? directionFor(view) : camera.position.clone().sub(target).normalize();
  bounds.getCenter(target);
  camera.position.copy(target).addScaledVector(direction, orthoDistance);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const extent = bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new Vector3());
  const size = Math.max(10, Math.max(extent.x / width, extent.y / height) * Math.min(width, height) * 1.28);
  camera.zoom = 1;
  resizeCamera(camera, width, height, size);
  if (camera instanceof PerspectiveCamera) {
    // Fit even the nearest face of the bounding box inside the perspective frustum.
    const distance = size * height / Math.min(width, height) / (2 * tangent(camera)) + extent.z / 2;
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.updateMatrixWorld();
  }
  return size;
}

// Match the target plane's apparent size so a projection change preserves pan and zoom.
export function matchCamera(from: Camera, to: Camera, target: Vector3, width: number, height: number) {
  const direction = from.position.clone().sub(target);
  const span = from instanceof PerspectiveCamera ? 2 * direction.length() * tangent(from) / from.zoom
    : (from.top - from.bottom) / from.zoom;
  const size = span * Math.min(width, height) / height;
  const distance = to instanceof PerspectiveCamera ? span / (2 * tangent(to)) : orthoDistance;
  to.position.copy(target).addScaledVector(direction.normalize(), distance);
  to.quaternion.copy(from.quaternion);
  to.zoom = 1;
  resizeCamera(to, width, height, size);
  to.updateMatrixWorld();
  return size;
}
