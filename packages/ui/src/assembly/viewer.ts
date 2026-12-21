import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import type { NormalizedWire } from "@jumperbench/core";
import { cadModel, type CadScene } from "./cad.js";
import { caseModel, disposeObject, outline, partModel, perfboard } from "./geometry.js";
import { round, type BoardSettings, type Part } from "./layout.js";
import { frameCamera, identifyView, matchCamera, resizeCamera, type Camera, type Projection, type View } from "./camera.js";

export interface SceneData {
  cad?: CadScene;
  board: BoardSettings; parts: Part[]; wires: NormalizedWire[];
  selected: string | null; enclosure: boolean; showWires: boolean; move: boolean; snap: boolean;
  measure: boolean; onDistance: (value: string) => void;
  select: (id: string | null) => void;
  moveTo: (id: string, x: number, y: number) => void;
}

export function createViewer(canvas: HTMLCanvasElement, labels: HTMLElement, onFailure: () => void,
  onView: (name: View | "Free", projection: Projection) => void, axes: SVGSVGElement) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context) throw new Error("WebGL 2 unavailable");
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const ortho = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.1, 12000);
  const perspective = new THREE.PerspectiveCamera(36, 1, 0.1, 40000);
  let camera: Camera = ortho;
  camera.position.set(100, 140, 150);
  const controls = new OrbitControls<Camera>(camera, canvas);
  controls.minDistance = 0.5;
  controls.maxDistance = 20000;
  controls.enableDamping = false;
  controls.minZoom = 0.04; controls.maxZoom = 45;
  controls.screenSpacePanning = true;
  const light = new THREE.DirectionalLight(0xfff1dc, 2.35);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.bias = -0.0002; light.shadow.normalBias = 0.04;
  const rim = new THREE.DirectionalLight(0xb0d3ff, 1.55);
  rim.position.set(1, 0.5, -1);
  const assembly = new THREE.Group(), bodies = new THREE.Group();
  assembly.name = "Perfboard assembly"; assembly.add(bodies);
  scene.add(assembly, light, rim, new THREE.HemisphereLight(0xfffdf7, 0xc5d6e4, 1.62));
  let data: SceneData, boardMesh: THREE.Group, shell: THREE.Group;
  let selection: THREE.LineSegments | undefined, links: THREE.Group | undefined;
  let width = 1, height = 1, frame = 0, viewSize = 100;
  let pointer: { x: number; y: number; id?: string; offset?: THREE.Vector3; object?: THREE.Object3D } | undefined;
  const ray = new THREE.Raycaster();
  const visibleBodies = () => bodies.children.filter(item => item.visible);
  const ruler = new THREE.Group();
  scene.add(ruler);
  function clearRuler() {
    for (const item of [...ruler.children]) disposeObject(item);
    data.onDistance("");
  }
  function measureAt(e: PointerEvent) {
    point(e);
    const hit = ray.intersectObjects([...(boardMesh.visible ? [boardMesh] : []), ...visibleBodies()], true)[0];
    if (!hit) return;
    if (ruler.children.length > 1) clearRuler();
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffc65a, depthTest: false, transparent: true }));
    marker.position.copy(hit.point); marker.renderOrder = 12; ruler.add(marker);
    if (ruler.children.length === 1) data.onDistance("Pick the second point");
    else {
      const first = ruler.children[0]!.position;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([first, hit.point]),
        new THREE.LineBasicMaterial({ color: 0xffc65a, depthTest: false, transparent: true }));
      line.renderOrder = 11; ruler.add(line);
      const delta = hit.point.clone().sub(first);
      data.onDistance(`${delta.length().toFixed(2)} mm · Horizontal ${Math.hypot(delta.x, delta.z).toFixed(2)} · Vertical ${Math.abs(delta.y).toFixed(2)}`);
    }
    invalidate();
  }
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const axisVectors = [new THREE.Vector3(1,0,0), new THREE.Vector3(0,0,-1), new THREE.Vector3(0,1,0)];
  const axisNodes = Array.from(axes.querySelectorAll<SVGGElement>("g[data-axis]"));
  function updateAxes() {
    // Rotate the small orientation indicator with the camera, independent of zoom.
    const inverse = camera.quaternion.clone().invert();
    axisNodes.forEach((node, index) => {
      const pos = axisVectors[index]!.clone().applyQuaternion(inverse).multiplyScalar(29);
      node.querySelector("line")!.setAttribute("x2", String(pos.x));
      node.querySelector("line")!.setAttribute("y2", String(-pos.y));
      node.querySelector("g")!.setAttribute("transform", "translate(" + pos.x + "," + -pos.y + ")");
    });
  }
  function draw() {
    frame = 0;
    if (!data) return;
    renderer.render(scene, camera);
    updateAxes();
    onView(camera === ortho ? identifyView(camera) : "Free", camera === ortho ? "Orthographic" : "Perspective");
    const elements = labels.querySelectorAll<HTMLElement>("[data-label]");
    for (const el of elements) {
      const part = data.parts.find(p => p.id === el.dataset.label);
      const bbox = data.cad?.meshes.find(m => m.id === el.dataset.label)?.geometry.boundingBox;
      if (!part && !bbox) continue;
      const pos = bbox ? bbox.getCenter(new THREE.Vector3()).setY(bbox.max.y + 1)
        : new THREE.Vector3(part!.x, part!.height + part!.lift + 1, -part!.y);
      pos.project(camera);
      el.hidden = Math.abs(pos.z) > 1;
      el.style.left = (pos.x + 1) * 50 + "%";
      el.style.top = (1 - pos.y) * 50 + "%";
    }
  }
  function invalidate() { if (!frame) frame = requestAnimationFrame(draw); }
  function resize() {
    width = Math.max(1, canvas.clientWidth); height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    resizeCamera(camera, width, height, viewSize);
    invalidate();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", invalidate);

  function projection(mode: Projection) {
    const next = mode === "Orthographic" ? ortho : perspective;
    if (next === camera) return;
    viewSize = matchCamera(camera, next, controls.target, width, height);
    camera = next;
    controls.object = next;
    controls.update();
    invalidate();
  }

  function fit(view?: View) {
    if (view) projection("Orthographic");
    const { board: b } = data;
    const bounds = new THREE.Box3();
    if (boardMesh.visible) bounds.expandByObject(boardMesh);
    for (const object of visibleBodies()) bounds.expandByObject(object);
    if (bounds.isEmpty()) bounds.expandByObject(boardMesh);
    if (data.enclosure) bounds.expandByObject(shell);
    viewSize = frameCamera(camera, controls.target, bounds, width, height, view);
    controls.update();
    invalidate();
    const s = Math.max(b.width, b.depth, 30);
    light.position.set(-s, s * 2, s);
    Object.assign(light.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 5 * s });
    light.shadow.camera.updateProjectionMatrix();
  }

  function update(next: SceneData) {
    const previous = data;
    data = next;
    const solidsChanged = previous?.cad?.meshes !== data.cad?.meshes ||
      previous?.cad?.illustrated !== data.cad?.illustrated;
    const visibilityChanged = previous?.cad?.hidden !== data.cad?.hidden;
    if (previous && (previous.measure !== next.measure || previous.parts !== data.parts || solidsChanged || visibilityChanged)) clearRuler();
    const changed = !previous || previous.board !== data.board;
    if (changed) {
      if (boardMesh) disposeObject(boardMesh);
      if (shell) disposeObject(shell);
      boardMesh = perfboard(data.board); shell = caseModel(data.board);
      assembly.add(boardMesh); scene.add(shell);
    }
    shell.visible = data.enclosure;
    boardMesh.visible = !data.cad?.hidden.has("perfboard");
    if (!previous || previous.parts !== data.parts || solidsChanged) {
      if (pointer) cancel();
      for (const child of [...bodies.children]) disposeObject(child);
      if (data.cad) {
        const parts = new Map(data.parts.map(p => [p.id, p]));
        for (const mesh of data.cad.meshes) {
          const part = data.cad.illustrated && mesh.envelope && parts.get(mesh.id);
          bodies.add(part ? partModel(part) : cadModel(mesh));
        }
      } else {
        for (const p of data.parts) if (!p.excluded) bodies.add(partModel(p));
      }
    }
    if (data.cad) {
      for (const object of bodies.children) {
        const id = object.userData.partId;
        object.visible = !data.cad.hidden.has(id);
        if (object instanceof THREE.Mesh) object.material.emissive.setHex(id === data.cad.selected ? 0x9f5611 : 0);
      }
    }
    if (selection) { disposeObject(selection); selection = undefined; }
    const part = data.parts.find(p => !p.excluded && p.id === data.selected);
    const illustrated = data.cad?.illustrated && data.cad.meshes.some(m => m.envelope && m.id === part?.id);
    if (part && (!data.cad || (illustrated && !data.cad.hidden.has(part.id)))) {
      selection = outline(part.width + 0.6, part.height + 0.5, part.depth + 0.6, 0xffbe48);
      selection.position.set(part.x, part.lift + part.height / 2, -part.y);
      selection.rotation.y = -part.angle * Math.PI / 180;
      scene.add(selection);
    }
    if (links) { disposeObject(links); links = undefined; }
    if (data.showWires) {
      links = new THREE.Group();
      const map = new Map(data.parts.filter(p => !p.excluded).map(p => [p.id, p]));
      for (const wire of data.wires) {
        const a = map.get(wire.fromBoardId), b = map.get(wire.toBoardId);
        if (!a || !b || (data.selected && a.id !== data.selected && b.id !== data.selected)) continue;
        const start = new THREE.Vector3(a.x, a.lift + a.height, -a.y);
        const end = new THREE.Vector3(b.x, b.lift + b.height, -b.y);
        const middle = start.clone().lerp(end, 0.5);
        middle.y = Math.max(start.y, end.y) + 8 + start.distanceTo(end) * 0.22;
        const arc = new THREE.QuadraticBezierCurve3(start, middle, end);
        const color = wire.isPower ? 0xff8c61 : 0x62d5ff;
        links.add(new THREE.Mesh(new THREE.TubeGeometry(arc, 28, 0.19, 6), new THREE.MeshBasicMaterial({ color })));
      }
      scene.add(links);
    }
    if (!previous) { resize(); fit("Isometric"); }
    else if (changed || previous.cad?.meshes !== data.cad?.meshes || previous.enclosure !== next.enclosure) fit();
    invalidate();
  }

  function point(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / width * 2 - 1, 1 - (e.clientY - r.top) / height * 2), camera);
    return ray.ray.intersectPlane(ground, new THREE.Vector3());
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary) return;
    const world = point(e);
    let object: THREE.Object3D | undefined = ray.intersectObjects(visibleBodies(), true)[0]?.object;
    while (object && object.parent !== bodies) object = object.parent ?? undefined;
    pointer = { x: e.clientX, y: e.clientY, id: object?.userData.partId };
    if (!data.cad && data.move && object && world && Math.abs(ray.ray.direction.y) > 0.04) {
      controls.enabled = false;
      pointer.object = object;
      pointer.offset = object.position.clone().sub(world);
      canvas.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
    }
  }
  function move(e: PointerEvent) {
    if (!pointer?.object || !pointer.offset || !e.isPrimary) return;
    const hit = point(e)?.add(pointer.offset);
    const p = data.parts.find(p => p.id === pointer?.id);
    if (!hit || !p) return;
    const snap = (value: number, base: number) => {
      const pitch = data.board.pitch;
      const v = data.snap ? base + Math.round((value - base) / pitch) * pitch : round(value);
      return Math.max(-500, Math.min(500, v));
    };
    pointer.object.position.set(snap(hit.x, p.x), 0, snap(hit.z, -p.y));
    if (selection) selection.visible = false;
    invalidate();
  }
  function up(e: PointerEvent) {
    if (!pointer || !e.isPrimary) return;
    const { x, y, id, object } = pointer;
    pointer = undefined;
    controls.enabled = true;
    if (object && id) {
      const p = data.parts.find(item => item.id === id);
      const x = round(object.position.x), y = round(-object.position.z);
      if (selection) selection.visible = true;
      if (p && (p.x !== x || p.y !== y)) data.moveTo(id, x, y);
      else data.select(id);
      e.stopImmediatePropagation();
    } else if (Math.hypot(e.clientX - x, e.clientY - y) < 4) {
      if (data.measure) measureAt(e);
      else data.select(id ?? null);
    }
  }
  function cancel() {
    if (pointer?.object) {
      const p = data.parts.find(item => item.id === pointer?.id);
      if (p) pointer.object.position.set(p.x, 0, -p.y);
      if (selection) selection.visible = true;
    }
    pointer = undefined; controls.enabled = true; invalidate();
  }
  canvas.addEventListener("pointerdown", down, true);
  canvas.addEventListener("pointermove", move, true);
  canvas.addEventListener("pointerup", up, true);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("lostpointercapture", cancel);
  canvas.addEventListener("webglcontextlost", onFailure);

  return {
    update, fit, projection,
    async glb() {
      const model = assembly.clone(true);
      model.scale.setScalar(0.001); // glTF uses metres.
      const result = await new GLTFExporter().parseAsync(model, { binary: true });
      if (!(result instanceof ArrayBuffer)) throw Error("GLB export failed");
      return new Blob([result], { type: "model/gltf-binary" });
    },
    dispose() {
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerup", up, true);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("lostpointercapture", cancel);
      canvas.removeEventListener("webglcontextlost", onFailure);
      cancelAnimationFrame(frame);
      controls.removeEventListener("change", invalidate); controls.dispose();
      light.shadow.dispose(); disposeObject(scene); renderer.dispose();
    },
  };
}
