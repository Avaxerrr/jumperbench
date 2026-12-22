import { describe, expect, it } from "vitest";
import { Box3, OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import { directionFor, frameCamera, identifyView, matchCamera, viewNames } from "../camera.js";

describe("mechanical views", () => {
  const box = new Box3(new Vector3(-32, -8, -41), new Vector3(32, 19, 41));

  it("gives equal screen length to equal displacements along all three isometric axes", () => {
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 12000);
    const origin = new Vector3();
    frameCamera(camera, origin, box, 1000, 620, "Isometric");
    const projected = origin.clone().project(camera);
    const lengths = [0, 1, 2].map(i => {
      const end = origin.clone().setComponent(i, origin.getComponent(i) + 10).project(camera);
      return Math.hypot((end.x - projected.x) * 500, (end.y - projected.y) * 310);
    });
    expect(lengths[0]).toBeGreaterThan(0);
    expect(lengths[1]).toBeCloseTo(lengths[0]!, 9);
    expect(lengths[2]).toBeCloseTo(lengths[0]!, 9);
    expect(directionFor("Angle")).not.toEqual(directionFor("Isometric"));
  });

  it("frames all corners in landscape and portrait for both projections", () => {
    for (const camera of [new PerspectiveCamera(36, 1, 0.1, 40000), new OrthographicCamera(-1,1,1,-1,0.1,12000)])
      for (const name of viewNames) for (const [width, height] of [[960, 430], [320, 570]] as const) {
        frameCamera(camera, new Vector3(), box, width, height, name);
        expect(identifyView(camera)).toBe(name);
        for (let i = 0; i < 8; i++) {
          const corner = new Vector3(i & 1 ? box.min.x : box.max.x, i & 2 ? box.min.y : box.max.y,
            i & 4 ? box.min.z : box.max.z).project(camera);
          expect(Math.max(Math.abs(corner.x), Math.abs(corner.y), Math.abs(corner.z))).toBeLessThan(1);
        }
      }
  });

  it("recognizes a rotated top view as free orbit even at a pole", () => {
    const camera = new OrthographicCamera();
    frameCamera(camera, new Vector3(), box, 600, 600, "Top");
    camera.rotateZ(0.3);
    expect(identifyView(camera)).toBe("Free");
  });

  it("preserves the panned target, viewing direction and scale at the target plane", () => {
    const ortho = new OrthographicCamera(-1,1,1,-1,0.1,12000);
    const perspective = new PerspectiveCamera(36, 1, 0.1, 40000);
    const target = new Vector3();
    frameCamera(ortho, target, box, 640, 960, "Top");
    target.x += 7;
    ortho.position.x += 7;
    ortho.zoom = 1.8;
    ortho.updateProjectionMatrix();
    ortho.updateMatrixWorld();
    const sample = target.clone().add(new Vector3(5,0,0));
    const x = sample.clone().project(ortho).x;
    matchCamera(ortho, perspective, target, 640, 960);
    expect(sample.clone().project(perspective).x).toBeCloseTo(x, 8);
    expect(identifyView(perspective)).toBe("Top");
    matchCamera(perspective, ortho, target, 640, 960);
    expect(sample.clone().project(ortho).x).toBeCloseTo(x, 8);
  });
});
