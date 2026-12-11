import * as THREE from 'three';
import { box, canvasSurface, material, mesh } from './geometry.js';

export const inventory = [
  ['sheet', 'Hoja de papel', 'paper'],
  ['crumpled', 'Papel arrugado', 'paper'],
  ['cardboard', 'Caja de cartón', 'paper'],
  ['bottle', 'Botella de agua', 'plastic'],
  ['cup', 'Vaso de plástico', 'plastic'],
  ['container', 'Envase de plástico', 'plastic'],
  ['can', 'Lata de aluminio', 'other'],
  ['peel', 'Cáscara de plátano', 'other'],
  ['apple', 'Restos de manzana', 'other']
].map(([id, name, category]) => ({ id, name, category }));

function lathe(root, profile, surface, x = 0, y = 0, z = 0) {
  return mesh(root, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 24), surface, x, y, z);
}

function ring(root, radius, thickness, surface, y) {
  mesh(root, new THREE.TorusGeometry(radius, thickness, 7, 24), surface, 0, y).rotation.x = Math.PI / 2;
}

function sheet(root) {
  const { context, texture } = canvasSurface(192, 256);
  context.fillStyle = '#f5f1e7';
  context.fillRect(0, 0, 192, 256);
  context.fillStyle = '#79929d';
  for (let y = 35; y < 215; y += 17) context.fillRect(24, y, y % 5 ? 136 : 104, 2);
  const geometry = new THREE.PlaneGeometry(.129, .174, 5, 6);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const y = vertices.getY(i);
    vertices.setZ(i, Math.max(0, x + y - .07) * .39 + .003 * Math.cos(y * 31));
  }
  geometry.computeVertexNormals();
  mesh(root, geometry, material(0xffffff, { map: texture, side: THREE.DoubleSide, roughness: .86 }), 0, .005).rotation.x = -Math.PI / 2;
}

function crumpled(root) {
  const geometry = new THREE.IcosahedronGeometry(.065, 2);
  const attr = geometry.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i);
    const factor = 1 + .20 * Math.sin(83 * x + 116 * z) * Math.cos(145 * y - 56 * z);
    attr.setXYZ(i, x * factor, y * factor * .87, z * factor);
  }
  geometry.computeVertexNormals();
  mesh(root, geometry, material(0xf5f3ec, { flatShading: true, roughness: .91 }), 0, .062);
}

function cardboard(root) {
  const kraft = material(0xaf7847, { roughness: .94 });
  const tape = material(0xd6b07b, { roughness: .62 });
  box(root, [.158, .100, .116], kraft, [0, .051, 0], .004);
  box(root, [.161, .004, .026], tape, [0, .102, 0]);
  box(root, [.005, .031, .026], tape, [.080, .087, 0]);
  const ink = material(0x60482f);
  for (let i = 0; i < 6; i++) box(root, [.002 + i % 2 * .002, .021, .001], ink, [.026 + .006 * i, .043, .059]);
}

function bottle(root) {
  const clear = material(0x9fd8f1, { transparent: true, opacity: .58, depthWrite: false, metalness: .12,
    roughness: .18, side: THREE.DoubleSide });
  const blue = material(0x176eb8, { roughness: .36 });
  const body = new THREE.Group();
  root.add(body);
  body.position.y = .040;
  body.rotation.z = Math.PI / 2;
  const profile = [[0, -.096], [.030, -.096], [.038, -.087], [.038, -.070]];
  for (let y = -.067; y <= .035; y += .021) profile.push([.035, y], [.038, y + .005], [.038, y + .015]);
  profile.push([.037, .049], [.034, .059], [.025, .072], [.016, .082], [.015, .100], [0, .100]);
  lathe(body, profile, clear).castShadow = false;
  lathe(body, [[.038, -.041], [.038, .007]], material(0xc2e6f2, { roughness: .42, side: THREE.DoubleSide }));
  mesh(body, new THREE.CylinderGeometry(.017, .017, .019, 20), blue, 0, .103);
  const grip = material(0x3c9bde);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    box(body, [.002, .015, .002], grip, [.017 * Math.cos(angle), .103, .017 * Math.sin(angle)]);
  }
  ring(body, .017, .0018, blue, .092);
}

function cup(root) {
  const translucent = material(0xc2d8df, { side: THREE.DoubleSide, roughness: .31 });
  const lip = material(0xe0eef1);
  lathe(root, [[0, 0], [.039, 0], [.042, .007], [.047, .027], [.056, .110], [.053, .110],
    [.044, .028], [.039, .010], [0, .010]], translucent);
  ring(root, .055, .0029, lip, .110);
  for (let y = .022; y <= .051; y += .010) ring(root, .043 + y * .1, .001, lip, y);
}

function container(root) {
  const tray = material(0xe5e6d2, { roughness: .34 });
  box(root, [.163, .009, .114], tray, [0, .005, 0], .003);
  for (const side of [-1, 1]) {
    box(root, [.164, .039, .006], tray, [0, .026, side * .057], .002).rotation.x = side * .13;
    box(root, [.006, .039, .114], tray, [side * .082, .026, 0], .002).rotation.z = side * -.13;
    box(root, [.176, .005, .012], tray, [0, .047, side * .060], .002);
  }
  for (let i = -2; i <= 2; i++) box(root, [.136, .002, .003], tray, [0, .011, .016 * i]);
}

function can(root) {
  const silver = material(0xc3cbcd, { metalness: .68, roughness: .30 });
  const top = material(0xa6adb0, { metalness: .54, roughness: .35 });
  lathe(root, [[0, 0], [.033, 0], [.040, .008], [.041, .014], [.041, .120], [.037, .130], [0, .130]], silver);
  ring(root, .036, .0035, silver, .132);
  ring(root, .034, .003, silver, .006);
  mesh(root, new THREE.CylinderGeometry(.033, .033, .002, 22), top, 0, .133);
  mesh(root, new THREE.CircleGeometry(.010, 16), material(0x292e31), .011, .135, 0).rotation.x = -Math.PI / 2;
  const tab = mesh(root, new THREE.TorusGeometry(.011, .003, 6, 18), silver, -.013, .136);
  tab.rotation.x = Math.PI / 2;
  tab.scale.x = 1.27;
}

function peel(root) {
  const yellow = material(0xe9b331, { roughness: .63 });
  const tip = material(0x695034);
  for (let i = 0; i < 3; i++) {
    const lobe = new THREE.Group();
    lobe.rotation.y = i * Math.PI * 2 / 3 + .2;
    root.add(lobe);
    const shape = new THREE.Shape();
    shape.moveTo(.007, .053);
    shape.bezierCurveTo(.028, .039, .035, .015, .072, .008);
    shape.quadraticCurveTo(.096, .004, .108, .018);
    shape.quadraticCurveTo(.102, -.001, .073, .001);
    shape.bezierCurveTo(.037, .004, .021, .008, .000, .049);
    mesh(lobe, new THREE.ExtrudeGeometry(shape, { depth: .020, curveSegments: 5,
      bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 1 }), yellow, 0, .004, -.01);
    mesh(lobe, new THREE.SphereGeometry(.007, 8, 6), tip, .102, .017).scale.set(.65, .70, 1.2);
  }
  mesh(root, new THREE.CylinderGeometry(.008, .012, .027, 10), yellow, 0, .064);
  mesh(root, new THREE.CylinderGeometry(.007, .008, .006, 10), tip, 0, .079);
}

function apple(root) {
  const flesh = material(0xeada9b, { roughness: .84 });
  const skin = material(0xa93d30, { roughness: .52 });
  lathe(root, [[0, .005], [.027, .005], [.037, .014], [.030, .029], [.018, .040], [.017, .055],
    [.023, .072], [.036, .085], [.031, .096], [0, .095]], flesh);
  lathe(root, [[.036, .085], [.034, .093], [.021, .099]], skin);
  lathe(root, [[.030, .009], [.038, .015], [.035, .022]], skin);
  const stem = mesh(root, new THREE.CylinderGeometry(.004, .006, .025, 8), material(0x6e4725), 0, .106);
  stem.rotation.z = -.28;
}

const models = { sheet, crumpled, cardboard, bottle, cup, container, can, peel, apple };

export function createResidue(spec) {
  const root = new THREE.Group();
  models[spec.id](root);
  return root;
}
