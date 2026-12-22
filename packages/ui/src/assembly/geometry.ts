import * as THREE from "three";
import { parseResistorColorBands } from "@jumperbench/core";
import type { BoardSettings, Part } from "./layout.js";

const brass = 0xe9ac53, silver = 0xb7c1ce, black = 0x222732;
const stock = (color: THREE.ColorRepresentation, metalness = 0.05) =>
  new THREE.MeshStandardMaterial({ color, roughness: metalness > 0.2 ? 0.36 : 0.56, metalness });

function mesh(root: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  root.add(m);
  return m;
}

function box(root: THREE.Group, color: number, w: number, h: number, d: number, x: number, y: number, z: number) {
  return mesh(root, new THREE.BoxGeometry(w, h, d), stock(color, color === silver || color === brass ? 0.45 : 0.04), x, y, z);
}

function cylinder(root: THREE.Group, color: THREE.ColorRepresentation, radius: number, height: number,
  x: number, y: number, z: number, horizontal = false) {
  const m = mesh(root, new THREE.CylinderGeometry(radius, radius, height, 28),
    stock(color, color === silver || color === brass ? 0.46 : 0.08), x, y, z);
  if (horizontal) m.rotation.z = Math.PI / 2;
  return m;
}

export function outline(w: number, h: number, d: number, color: number) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 }));
  geometry.dispose();
  return lines;
}

function labelTexture(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, ctx: canvas.getContext("2d")! };
}

/** A single indexed mesh keeps the drill walls portable to importers without GPU instancing. */
function drillWalls(b: BoardSettings, r: number) {
  const vertices: number[] = [], indices: number[] = [], normals: number[] = [];
  const steps = 16;
  for (let i = 0; i < b.columns; i++) for (let j = 0; j < b.rows; j++) {
    const x = (i - (b.columns - 1) / 2) * b.pitch;
    const z = (j - (b.rows - 1) / 2) * b.pitch;
    const first = vertices.length / 3;
    for (let k = 0; k < steps; k++) {
      const a = k * 2 * Math.PI / steps, dx = Math.cos(a), dz = Math.sin(a);
      for (const y of [0, -b.thickness]) {
        vertices.push(x + r * dx, y, z + r * dz);
        normals.push(-dx, 0, -dz);
      }
      const u = first + 2 * k, v = first + 2 * ((k + 1) % steps);
      indices.push(u, u + 1, v, v, u + 1, v + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

export function perfboard(b: BoardSettings) {
  const root = new THREE.Group();
  root.name = "Perfboard";
  const { width: w, depth: d, pitch, thickness: t, columns, rows } = b;
  const resolution = Math.min(26, 2048 / Math.max(w, d));
  const { ctx, texture } = labelTexture(Math.ceil(w * resolution), Math.ceil(d * resolution));
  ctx.scale(ctx.canvas.width / w, ctx.canvas.height / d);
  ctx.fillStyle = "#166a51"; ctx.fillRect(0, 0, w, d);
  ctx.lineWidth = 0.13; ctx.strokeStyle = "#9ed5b4"; ctx.strokeRect(0.42, 0.42, w - 0.84, d - 0.84);
  ctx.font = "bold 1.22px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const radius = Math.min(0.5, pitch * 0.2);
  mesh(root, drillWalls(b, radius), stock(0x94542a, 0.32), 0, 0, 0);
  const mx = (w - (columns - 1) * pitch) / 2, my = (d - (rows - 1) * pitch) / 2;
  for (let col = 0; col < columns; col++) {
    const x = mx + col * pitch;
    ctx.fillStyle = "#e0f5e2";
    if (my > 2.4 && pitch >= 1.8) {
      const text = col < 26 ? String.fromCharCode(65 + col) : String(col + 1);
      ctx.fillText(text, x, my / 2); ctx.fillText(text, x, d - my / 2);
    }
    for (let row = 0; row < rows; row++) {
      const z = d - my - row * pitch;
      if (!col && mx > 2.7 && pitch >= 1.8) {
        ctx.fillStyle = "#e0f5e2";
        ctx.fillText(String(row + 1).padStart(2, "0"), mx / 2, z);
        ctx.fillText(String(row + 1).padStart(2, "0"), w - mx / 2, z);
      }
      ctx.fillStyle = "#deb16c"; ctx.beginPath();
      ctx.arc(x, z, Math.min(pitch * 0.392, 1.12), 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath(); ctx.arc(x, z, radius, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }
  const mat = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.48 });
  for (const y of [0, -t]) mesh(root, new THREE.PlaneGeometry(w, d), mat, 0, y, 0).rotation.x = -Math.PI / 2;
  for (const side of [-1, 1]) {
    box(root, 0x13573f, w, t, 0.08, 0, -t / 2, side * (d / 2 - 0.04));
    box(root, 0x13573f, 0.08, t, d, side * (w / 2 - 0.04), -t / 2, 0);
  }
  return root;
}

function boardModel(root: THREE.Group, p: Part) {
  const display = p.model === "display", mcu = p.model === "controller";
  box(root, display ? 0x214892 : mcu ? 0x16232e : 0x19627a, 1, 0.22, 1, 0, 0.11, 0);
  const count = Math.max(2, Math.min(24, Math.ceil(p.contacts / (display ? 1 : 2))));
  for (let i = 0; i < count; i++) {
    const offset = (i / (count - 1) - 0.5) * 0.8;
    for (const edge of display ? [1] : [-1, 1]) {
      const x = display ? offset : edge * 0.426, z = display ? 0.44 : offset;
      cylinder(root, brass, Math.min(0.042, 0.39 / count), 0.025, x, 0.23, z);
      cylinder(root, black, Math.min(0.021, 0.19 / count), 0.03, x, 0.234, z);
    }
  }
  if (display) {
    box(root, black, 0.92, 0.62, 0.825, 0, 0.53, -0.05);
    box(root, 0x102336, 0.835, 0.16, 0.748, 0, 0.92, -0.05);
    return;
  }
  if (mcu) {
    box(root, silver, 0.46, 0.78, 0.25, 0, 0.61, -0.375);
    box(root, 0x111620, 0.38, 0.49, 0.018, 0, 0.62, -0.491);
    box(root, 0x5d6771, 0.31, 0.085, 0.022, 0, 0.62, -0.489);
    for (const x of [-0.305, 0.305]) {
      box(root, silver, 0.115, 0.26, 0.16, x, 0.35, -0.34);
      cylinder(root, 0x292a2d, 0.049, 0.18, x, 0.56, -0.34);
    }
    box(root, 0xc74632, 0.34, 0.25, 0.102, -0.12, 0.35, 0.395);
  } else {
    box(root, silver, 0.48, 0.78, 0.23, 0, 0.61, -0.315);
  }
  box(root, black, 0.34, 0.26, 0.29, 0, 0.35, 0.04);
  cylinder(root, 0x898b8c, 0.018, 0.027, -0.112, 0.48, -0.047);
  for (const x of [-0.242, 0.242]) for (let i = 0; i < 5; i++) {
    const z = -0.136 + i * 0.084;
    box(root, silver, 0.084, 0.12, 0.04, x, 0.28, z);
    box(root, i % 2 ? black : 0xbf925f, 0.052, 0.148, 0.041, x, 0.295, z);
  }
}

// All bodies are built in a unit envelope with their base at zero, then scaled in mm.
export function partModel(p: Part) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.name = p.name; root.userData.partId = p.id; root.add(body);
  root.position.set(p.x, 0, -p.y);
  root.rotation.y = -p.angle * Math.PI / 180;
  body.position.y = p.lift;
  body.scale.set(p.width, p.height, p.depth);
  switch (p.model) {
    case "brushless": {
      // Normalized envelope includes the shaft. Copper slots are illustrative.
      cylinder(body, black, .44, .12, 0, .06, 0);
      cylinder(body, 0x363b48, .5, .49, 0, .365, 0);
      cylinder(body, brass, .5, .04, 0, .63, 0);
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        const x = Math.cos(a), z = Math.sin(a);
        box(body, 0xc66a33, .21, .085, .11, .31*x, .68, .31*z).rotation.y = -a;
        box(body, black, .26, .07, .065, .3*x, .748, .3*z).rotation.y = -a;
      }
      cylinder(body, black, .2, .15, 0, .735, 0);
      cylinder(body, silver, .085, .19, 0, .905, 0);
      break;
    }
    case "barrel-jack":
      box(body, black, .85, 1, 1, .075, .5, 0);
      cylinder(body, 0x363b48, .49, .13, -.415, .5, 0, true);
      cylinder(body, 0x090a0d, .33, .005, -.4825, .5, 0, true);
      cylinder(body, silver, .114, .015, -.4925, .5, 0, true);
      break;
    case "to220":
      box(body, silver, 1, .48, .22, 0, .76, -.39);
      box(body, black, 1, .63, 1, 0, .315, 0);
      cylinder(body, black, .14, .015, 0, .82, -.27).rotation.x = Math.PI / 2;
      break;
    case "rotary":
      cylinder(body, silver, .5, .34, 0, .17, 0);
      cylinder(body, brass, .26, .23, 0, .455, 0);
      cylinder(body, silver, .18, .43, 0, .785, 0);
      box(body, black, .28, .015, .04, 0, .992, 0);
      break;
    case "trimmer":
      box(body, 0x1766bd, 1, .85, 1, 0, .425, 0);
      cylinder(body, brass, .22, .15, .22, .925, 0);
      box(body, black, .35, .015, .05, .22, .992, 0);
      break;
    case "module": case "display": case "controller": boardModel(body, p); break;
    case "resistor": case "fuse": case "diode": {
      const resistor = p.model === "resistor";
      const color = resistor ? 0xe2c188 : p.model === "fuse" ? 0xbde0dc : black;
      cylinder(body, color, 0.42, 0.98, 0, 0.5, 0, true);
      for (const sign of [-1, 1]) cylinder(body, resistor ? color : silver, 0.5, 0.17, sign * 0.414, 0.5, 0, true);
      if (p.leadSpan && p.leadSpan > p.width && p.model !== "fuse") {
        const end = p.leadSpan / 2;
        for (const side of [-1, 1]) {
          cylinder(root, silver, 0.23, end - p.width / 2 + 0.2, side * (end + p.width / 2) / 2, p.lift + p.height / 2, 0, true);
          cylinder(root, silver, 0.23, p.lift + p.height / 2, side * end, p.lift / 2 + p.height / 4, 0);
        }
      }
      const bands = resistor ? parseResistorColorBands(p.value) : p.model === "diode" ? ["#c3c4c7"] : [];
      bands?.forEach((c, i) => cylinder(body, c, 0.435, 0.064, [-0.26, -0.115, 0.03, 0.26][i]!, 0.5, 0, true));
      break;
    }
    case "capacitor":
      cylinder(body, 0x143d61, 0.5, 0.96, 0, 0.48, 0);
      cylinder(body, silver, 0.45, 0.04, 0, 0.98, 0);
      for (const a of [-1, 1]) box(body, 0x606872, 0.68, 0.008, 0.026, 0, 0.996, 0).rotation.y = a * Math.PI / 4;
      box(body, 0xc4d8e1, 0.08, 0.84, 0.16, 0.46, 0.48, 0);
      break;
    case "ceramic":
      mesh(body, new THREE.SphereGeometry(0.5, 24, 16), stock(0xe88429), 0, 0.5, 0);
      break;
    case "led": {
      const color = /green/i.test(p.value ?? "") ? 0x22ba76 : /blue/i.test(p.value ?? "") ? 0x3977ed : p.contacts > 2 ? 0xddd7ee : 0xe13e34;
      cylinder(body, color, 0.5, 0.12, 0, 0.06, 0);
      cylinder(body, color, 0.44, 0.56, 0, 0.4, 0);
      mesh(body, new THREE.SphereGeometry(0.44, 32, 20), stock(color), 0, 0.68, 0).scale.y = 0.72;
      break;
    }
    case "transistor":
      cylinder(body, black, 0.5, 0.82, 0, 0.59, 0);
      box(body, 0x252833, 0.86, 0.82, 0.35, 0, 0.59, 0.325);
      for (const x of [-0.42, 0, 0.42]) box(body, silver, 0.08, 0.2, 0.09, x, 0.1, 0);
      break;
    case "button":
      box(body, black, 1, 0.55, 1, 0, 0.275, 0);
      box(body, silver, 1, 0.08, 1, 0, 0.59, 0);
      cylinder(body, 0x1c2129, 0.31, 0.37, 0, 0.815, 0);
      for (const x of [-0.37, 0.37]) for (const z of [-0.37, 0.37]) cylinder(body, black, 0.056, 0.1, x, 0.65, z);
      break;
    case "header": {
      box(body, black, 1, 0.4, 1, 0, 0.2, 0);
      const n = Math.max(1, Math.min(40, p.contacts));
      for (let i = 0; i < n; i++) box(body, brass, 0.23 / n, 0.6, 0.23, (i + 0.5) / n - 0.5, 0.7, 0);
      break;
    }
    case "box": box(body, 0x8594aa, 1, 1, 1, 0, 0.5, 0); break;
  }
  if (p.lift > 0 && !(p.leadSpan && p.leadSpan > p.width && (p.model === "resistor" || p.model === "diode"))) {
    for (const sign of [-1, 1]) box(root, 0x292d36, Math.min(1.8, p.width * 0.12), p.lift,
      p.depth * 0.78, p.width * sign * 0.39, p.lift / 2, 0);
  }
  return root;
}

export function caseModel(b: BoardSettings) {
  const group = new THREE.Group();
  const { caseWidth: w, caseHeight: h, caseDepth: d } = b;
  group.name = "Inside of enclosure";
  group.position.y = h / 2 - b.standoff - b.thickness;
  group.add(outline(w, h, d, 0x67cafa));
  const shell = mesh(group, new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color: 0x71c7ff, transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide }),
    0, 0, 0);
  shell.castShadow = false;
  return group;
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments || object instanceof THREE.Line)) return;
    object.geometry.dispose();
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const m of materials) {
      if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
      m.dispose();
    }
  });
  root.removeFromParent();
}
