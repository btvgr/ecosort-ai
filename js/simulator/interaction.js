import * as THREE from 'three';
import { detectionCenter, trayY } from './prototype.js';

export function bindInteraction(view, options) {
  const { canvas, camera, controls } = view;
  const raycaster = new THREE.Raycaster();
  const position = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -trayY);
  const point = new THREE.Vector3();
  const offset = new THREE.Vector3();
  let pointer = null;

  function cast(event) {
    const rect = canvas.getBoundingClientRect();
    position.set((event.clientX - rect.left) / rect.width * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(position, camera);
  }

  function down(event) {
    if (event.button !== 0 || pointer !== null) return;
    cast(event);
    const object = options.draggable();
    object?.updateWorldMatrix(true, true);
    if (object && raycaster.intersectObject(object, true).length &&
        raycaster.ray.intersectPlane(plane, point)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      pointer = event.pointerId;
      offset.subVectors(object.position, point);
      controls.enabled = false;
      canvas.setPointerCapture(pointer);
      canvas.classList.add('grabbing');
      options.onDrag(true);
      return;
    }
    if (!view.prototype.technical.visible) return;
    const hit = raycaster.intersectObject(view.prototype.root, true).find(({ object: mesh }) => {
      for (let node = mesh; node; node = node.parent) if (!node.visible) return false;
      return true;
    });
    if (!hit) return;
    for (let node = hit.object; node; node = node.parent) {
      if (node.userData.component) {
        options.onComponent(node.userData.component);
        break;
      }
    }
  }

  function move(event) {
    if (event.pointerId !== pointer) return;
    const object = options.draggable();
    if (!object) return;
    cast(event);
    if (raycaster.ray.intersectPlane(plane, point)) {
      object.position.set(THREE.MathUtils.clamp(point.x + offset.x, -.250, .250), trayY,
        THREE.MathUtils.clamp(point.z + offset.z, .426, .620));
    }
  }

  function end(event) {
    if (event && event.pointerId !== pointer) return;
    if (pointer === null) return;
    const id = pointer;
    pointer = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.classList.remove('grabbing');
    controls.enabled = true;
    options.onDrag(false);
  }

  canvas.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', move);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, end);
  return {
    end,
    dispose() {
      end();
      canvas.removeEventListener('pointerdown', down, true);
      canvas.removeEventListener('pointermove', move);
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.removeEventListener(event, end);
    }
  };
}

export function centerPosition() {
  return new THREE.Vector3(detectionCenter.x, trayY, detectionCenter.z);
}
