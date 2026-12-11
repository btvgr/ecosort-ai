import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { box, canvasSurface, disposeTree, material, mesh } from './geometry.js';
import { createPrototype, detectionCenter, detectionSize, trayY } from './prototype.js';
import { createVirtualCamera } from './virtual-camera.js';

const focus = new THREE.Vector3(0, .386, .145);
const viewpoints = {
  perspective: [1.00, .62, 1.43], front: [0, .09, 1.76], left: [-1.73, .11, 0],
  right: [1.73, .11, 0], back: [0, .11, -1.78], top: [0, 1.88, .002], bottom: [0, -1.88, .002]
};

function makeRoom(scene) {
  const { context, texture } = canvasSurface(512, 512);
  let random = 631;
  const pixels = context.createImageData(512, 512);
  for (let i = 0; i < pixels.data.length; i += 4) {
    random = random * 16807 % 2147483647;
    const shade = 78 + random % 17;
    pixels.data.set([shade, shade + 5, shade + 9, 255], i);
  }
  context.putImageData(pixels, 0, 0);
  context.fillStyle = '#454f58';
  context.fillRect(0, 0, 512, 4);
  context.fillRect(0, 0, 4, 512);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 14);
  texture.anisotropy = 4;
  const floor = mesh(scene, new THREE.PlaneGeometry(8, 8), material(0xffffff, { map: texture, roughness: .82 }));
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const wallSurface = material(0x273745, { roughness: .79 });
  const wall = mesh(scene, new THREE.PlaneGeometry(4.8, 2.5), wallSurface, 0, 1.25, -1.38);
  wall.castShadow = false;
  const side = mesh(scene, new THREE.PlaneGeometry(4.8, 2.5), wallSurface, -2.25, 1.25, .7);
  side.rotation.y = Math.PI / 2;
  side.castShadow = false;
  const trim = new THREE.Group();
  scene.add(trim);
  const panel = material(0x324857, { roughness: .65, metalness: .11 });
  box(trim, [4.8, .045, .020], panel, [0, .04, -1.367]);
  for (let x = -2.1; x <= 2.2; x += .53) {
    box(trim, [.011, 2.35, .012], panel, [x, 1.23, -1.367]);
  }
  const strip = new THREE.MeshBasicMaterial({ color: 0x579eaa });
  box(trim, [2.3, .011, .015], strip, [0, 1.07, -1.354]);
  return { floor, trim };
}

function makeZone(scene) {
  const group = new THREE.Group();
  group.position.copy(detectionCenter);
  scene.add(group);
  const geometry = new THREE.BoxGeometry(detectionSize.x, detectionSize.y, detectionSize.z);
  const edges = new THREE.EdgesGeometry(geometry);
  geometry.dispose();
  const rim = new THREE.LineBasicMaterial({ color: 0x45c8ed, transparent: true, opacity: .75 });
  group.add(new THREE.LineSegments(edges, rim));
  const base = mesh(group, new THREE.PlaneGeometry(detectionSize.x, detectionSize.z),
    new THREE.MeshBasicMaterial({ color: 0x53dfff, transparent: true, opacity: .10, depthWrite: false,
      side: THREE.DoubleSide }), 0, trayY - detectionCenter.y + .002);
  base.rotation.x = -Math.PI / 2;
  base.castShadow = false;
  const scan = new THREE.Mesh(
    new THREE.PlaneGeometry(detectionSize.x * .98, detectionSize.z * .98),
    new THREE.MeshBasicMaterial({ color: 0x45ffab, transparent: true, opacity: .30, depthWrite: false,
      side: THREE.DoubleSide })
  );
  scan.rotation.x = -Math.PI / 2;
  group.add(scan);
  const light = new THREE.PointLight(0x33e5ae, 0, .47);
  light.position.set(0, .106, .012);
  group.add(light);
  return {
    group,
    tick(t, present, scanning) {
      rim.color.setHex(present ? 0x55ffb4 : 0x45c8ed);
      scan.visible = scanning;
      scan.position.y = -.094 + .185 * ((t % 960) / 960);
      light.intensity = scanning ? .49 : 0;
    }
  };
}

export function createScene(stage, preview, onContextLoss) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Modelo 3D interactivo de EcoSort AI');
  stage.append(canvas);
  const contextLost = event => { event.preventDefault(); onContextLoss(); };
  canvas.addEventListener('webglcontextlost', contextLost);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x182731);
  const room = makeRoom(scene);
  scene.add(new THREE.HemisphereLight(0xe3f0ff, 0x506576, 2.25));
  const key = new THREE.DirectionalLight(0xfff2df, 2.9);
  key.position.set(-1.6, 2.8, 1.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, far: 6 });
  key.shadow.bias = -.00045;
  key.shadow.normalBias = .008;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x93d3f8, 1.5);
  fill.position.set(2.0, 1.8, -.7);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(36, 1, .02, 20);
  camera.position.fromArray(viewpoints.perspective).add(focus);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(focus);
  controls.enableDamping = true;
  controls.dampingFactor = .095;
  controls.minDistance = .46;
  controls.maxDistance = 4.3;
  controls.minPolarAngle = .001;
  controls.maxPolarAngle = Math.PI - .001;
  controls.update();
  const prototype = createPrototype(scene);
  const zone = makeZone(scene);
  const virtual = createVirtualCamera(renderer, scene, preview, zone.group);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let animation;

  const view = (id, now = performance.now()) => {
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const to = new THREE.Spherical().setFromVector3(new THREE.Vector3(...viewpoints[id]));
    let theta = to.theta - from.theta;
    theta = Math.atan2(Math.sin(theta), Math.cos(theta));
    to.theta = from.theta + theta;
    animation = { from, to, target: controls.target.clone(), now };
  };
  const interruptView = () => { animation = null; };
  controls.addEventListener('start', interruptView);
  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.zoom = Math.min(1, camera.aspect / .98);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  });
  resize.observe(stage);

  return {
    scene, canvas, camera, controls, prototype, zone, virtual, view,
    paint(now, present, scanning) {
      if (animation) {
        const { from, to, target, now: start } = animation;
        const elapsed = reduced.matches ? 1 : Math.min(1, (now - start) / 570);
        const t = 1 - (1 - elapsed) ** 3;
        controls.target.lerpVectors(target, focus, t);
        camera.position.setFromSpherical(new THREE.Spherical(
          THREE.MathUtils.lerp(from.radius, to.radius, t),
          THREE.MathUtils.lerp(from.phi, to.phi, t),
          THREE.MathUtils.lerp(from.theta, to.theta, t)
        )).add(controls.target);
        if (elapsed >= 1) animation = null;
      }
      controls.update();
      room.floor.visible = camera.position.y >= 0;
      room.trim.visible = camera.position.z > -1.35;
      zone.tick(now, present, scanning);
      renderer.render(scene, camera);
    },
    dispose() {
      resize.disconnect();
      canvas.removeEventListener('webglcontextlost', contextLost);
      controls.dispose();
      virtual.dispose();
      disposeTree(scene);
      key.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
  };
}
