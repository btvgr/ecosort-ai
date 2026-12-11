import * as THREE from 'three';
import { box, canvasSurface, face, material, mesh } from './geometry.js';

export const trayY = .351;
export const detectionCenter = new THREE.Vector3(0, .45, .529);
export const detectionSize = new THREE.Vector3(.284, .198, .252);
export const opticalPosition = new THREE.Vector3(0, .742, .107);
export const dropHeight = .79;

const binSpecs = [
  ['paper', 'Papel', 0x157abb, -.282],
  ['plastic', 'Plástico', 0xe6a900, 0],
  ['other', 'Otros', 0x455862, .282]
];

function label(parent, size, position, text, decorate) {
  const { context, texture } = canvasSurface(512, 256);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#f2fbff';
  context.font = '700 71px sans-serif';
  context.fillText(text, 256, decorate ? 64 : 128);
  if (decorate) decorate(context);
  face(parent, ...size, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), position);
}

function recycle(context) {
  context.save();
  context.translate(256, 175);
  for (let i = 0; i < 3; i++) {
    context.rotate(2 * Math.PI / 3);
    context.beginPath();
    context.moveTo(-32, -52);
    context.lineTo(12, -52);
    context.lineTo(12, -65);
    context.lineTo(34, -42);
    context.lineTo(12, -18);
    context.lineTo(12, -32);
    context.lineTo(-32, -32);
    context.closePath();
    context.fill();
  }
  context.restore();
}

function brandPlate(root, rubber) {
  const { context, texture } = canvasSurface(512, 128);
  context.fillStyle = '#10242c';
  context.fillRect(0, 0, 512, 128);
  context.fillStyle = '#53f0a0';
  context.beginPath();
  context.ellipse(75, 63, 33, 19, -.68, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#10242c';
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(53, 80);
  context.lineTo(92, 51);
  context.stroke();
  context.textBaseline = 'middle';
  context.font = '700 63px sans-serif';
  context.fillStyle = '#eaf6f9';
  context.fillText('EcoSort', 120, 68);
  context.fillStyle = '#53f0a0';
  context.fillText('AI', 367, 68);
  box(root, [.198, .048, .012], rubber, [-.290, .753, -.106], .005);
  face(root, .188, .041, new THREE.MeshBasicMaterial({ map: texture }), [-.290, .753, -.099]);
}

function makeBin(root, [key, title, color, x], rubber, metal) {
  const bin = new THREE.Group();
  root.add(bin);
  bin.position.x = x;
  const outer = material(color, { roughness: .32 });
  const inner = material(new THREE.Color(color).multiplyScalar(.25), { roughness: .62 });
  const y = .32;
  for (const side of [-1, 1]) {
    box(bin, [.257, .40, .020], outer, [0, y, .013 + side * .163], .008);
    box(bin, [.019, .40, .330], outer, [side * .120, y, .014], .008);
    box(bin, [.231, .36, .003], inner, [0, y, .013 + side * .151]);
    box(bin, [.003, .36, .303], inner, [side * .109, y, .014]);
  }
  box(bin, [.260, .033, .352], outer, [0, .107, .015], .01);
  box(bin, [.220, .011, .300], inner, [0, .131, .015]);
  box(bin, [.256, .020, .022], outer, [0, .522, .178], .005);
  const hinge = new THREE.Group();
  hinge.position.set(0, .536, -.158);
  bin.add(hinge);
  for (const end of [-1, 1]) {
    mesh(bin, new THREE.CylinderGeometry(.012, .012, .046, 14), metal, end * .083, .537, -.159).rotation.z = Math.PI / 2;
  }
  box(hinge, [.267, .031, .359], outer, [0, .012, .177], .011);
  box(hinge, [.206, .005, .263], material(new THREE.Color(color).multiplyScalar(1.13)), [0, .03, .167], .003);
  box(hinge, [.064, .007, .014], rubber, [0, .031, .273], .004);
  const indicator = material(0x26745b, { emissive: 0x1efba0, emissiveIntensity: .10 });
  box(bin, [.051, .011, .007], rubber, [0, .465, .186], .003);
  box(bin, [.040, .006, .005], indicator, [0, .466, .191], .002);
  label(bin, [.182, .135], [0, .362, .187], title, recycle);
  return { model: bin, hinge, indicator, target: new THREE.Vector3(x, .34, .015), key };
}

function makeCamera(root, metal, rubber, glow) {
  const camera = new THREE.Group();
  camera.position.set(0, .775, .042);
  camera.rotation.x = .49;
  root.add(camera);
  box(camera, [.162, .091, .098], metal, [0, 0, 0], .014);
  box(camera, [.132, .069, .012], rubber, [0, 0, .049], .008);
  const glass = material(0x082d45, { metalness: .56, roughness: .16 });
  mesh(camera, new THREE.CylinderGeometry(.032, .032, .013, 24), metal, 0, 0, .058).rotation.x = Math.PI / 2;
  mesh(camera, new THREE.CylinderGeometry(.026, .027, .015, 24), rubber, 0, 0, .065).rotation.x = Math.PI / 2;
  mesh(camera, new THREE.SphereGeometry(.020, 20, 12), glass, 0, 0, .068).scale.z = .39;
  mesh(camera, new THREE.SphereGeometry(.003, 10, 8), glow, .052, .014, .057);
  return camera;
}

function makeTechnical(root, rubber, metal, glow, camera, bins) {
  const parts = new THREE.Group();
  parts.visible = false;
  root.add(parts);
  const select = (parent, name, description) => {
    parent.userData.component = { name, description };
  };
  const board = new THREE.Group();
  board.position.set(.29, .685, .038);
  parts.add(board);
  select(board, 'ESP32', 'Coordinaría la señal de clasificación, los servomotores, los LEDs y el buzzer.');
  box(board, [.115, .074, .011], material(0x23515a), [0, 0, 0], .002);
  box(board, [.049, .039, .009], metal, [.006, .002, .008], .002);
  for (let i = 0; i < 8; i++) {
    for (const sign of [-1, 1]) box(board, [.004, .004, .007], metal, [(-3.5 + i) * .012, sign * .029, .009]);
  }
  const buzzer = mesh(parts, new THREE.CylinderGeometry(.025, .025, .019, 18), rubber, -.302, .697, .045);
  buzzer.rotation.x = Math.PI / 2;
  select(buzzer, 'Buzzer', 'Emitiría una señal sonora breve cuando se confirma la clasificación.');
  mesh(buzzer, new THREE.CylinderGeometry(.006, .006, .002, 12), metal, 0, .010, 0);
  for (const bin of bins) {
    const x = bin.target.x;
    const servo = new THREE.Group();
    servo.position.set(x + .085, .599, -.137);
    parts.add(servo);
    select(servo, 'Servomotor', 'Accionaría el giro de la tapa a través de una palanca y su bisagra trasera.');
    box(servo, [.070, .048, .047], material(0x225780), [0, 0, 0], .004);
    mesh(servo, new THREE.CylinderGeometry(.016, .016, .009, 12), metal, -.018, .027, 0);
    box(servo, [.059, .008, .012], metal, [-.029, .031, 0], .002);
    const led = mesh(parts, new THREE.SphereGeometry(.011, 12, 8), glow, x + .052, .466, .204);
    select(led, 'LED de contenedor', 'Indicaría cuál de los contenedores se encuentra activo.');
    const cable = new THREE.CatmullRomCurve3([
      new THREE.Vector3(.29, .651, .01), new THREE.Vector3(.34, .621, -.01),
      new THREE.Vector3(x + .12, .634, -.063), new THREE.Vector3(x + .085, .60, -.12)
    ]);
    mesh(parts, new THREE.TubeGeometry(cable, 12, .0032, 5, false), material(0x36b7a8));
    select(bin.hinge, 'Tapa y bisagra', 'La tapa rota alrededor del eje fijo situado en su borde posterior.');
  }
  select(camera, 'Cámara virtual', 'El lente apunta al centro de la bandeja. Su imagen alimenta la vista de cámara y la IA experimental.');
  return parts;
}

export function createPrototype(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const metal = material(0xb8c8d3, { metalness: .43, roughness: .34 });
  const trim = material(0x566c79, { metalness: .46 });
  const rubber = material(0x121c25, { roughness: .69 });
  const glow = material(0x37da91, { emissive: 0x30ff9d, emissiveIntensity: 1.15 });
  box(root, [.90, .052, .50], metal, [0, .060, 0], .015);
  for (const x of [-.380, .380]) {
    for (const z of [-.203, .203]) {
      mesh(root, new THREE.CylinderGeometry(.036, .030, .036, 16), rubber, x, .018, z);
    }
  }
  box(root, [.861, .627, .031], metal, [0, .387, -.225], .008);
  for (const x of [-.276, .276]) {
    for (let i = 0; i < 4; i++) box(root, [.151, .008, .003], rubber, [x, .126 + i * .016, -.242], .001);
  }
  for (const side of [-1, 1]) {
    const x = side * .425;
    box(root, [.048, .60, .071], metal, [x, .431, -.179], .012);
    box(root, [.048, .378, .409], metal, [x, .275, .018], .013);
    const slope = box(root, [.048, .047, .46], metal, [x, .524, -.007], .011);
    slope.rotation.x = .53;
    box(root, [.006, .008, .24], glow, [side * .45, .381, .054], .002);
    box(root, [.114, .008, .007], glow, [side * .112, .762, -.111], .003);
  }
  box(root, [.90, .060, .116], metal, [0, .750, -.176], .017);
  const camera = makeCamera(root, metal, rubber, glow);
  brandPlate(root, rubber);
  const screen = canvasSurface(512, 96);
  box(root, [.195, .047, .015], rubber, [.292, .753, -.104], .004);
  face(root, .182, .034, new THREE.MeshBasicMaterial({ map: screen.texture }), [.292, .753, -.095]);
  function display(text) {
    const ctx = screen.context;
    ctx.fillStyle = '#091e27';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#75f2af';
    ctx.font = '650 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.toLocaleUpperCase('es'), 256, 50, 480);
    screen.texture.needsUpdate = true;
  }
  display('En espera');
  const bins = binSpecs.map(spec => makeBin(root, spec, rubber, trim));
  const tray = new THREE.Group();
  root.add(tray);
  box(tray, [.664, .030, .343], metal, [0, trayY - .023, .53], .010);
  box(tray, [.638, .010, .317], material(0x374851, { roughness: .63 }), [0, trayY - .005, .53], .006);
  for (const x of [-.277, .277]) {
    box(tray, [.032, .046, .201], trim, [x, trayY - .052, .333], .004);
    box(tray, [.032, .235, .035], metal, [x, .193, .242], .005);
  }
  const technical = makeTechnical(root, rubber, trim, glow, camera, bins);
  function explode(amount) {
    for (const bin of bins) {
      bin.model.position.x = bin.target.x * (1 + .35 * amount);
      bin.model.position.y = .066 * amount;
      bin.model.position.z = .095 * amount;
    }
    camera.position.y = .775 + .125 * amount;
    tray.position.z = .225 * amount;
    technical.position.y = .070 * amount;
  }
  return { root, bins: Object.fromEntries(bins.map(bin => [bin.key, bin])), technical, display, explode };
}
