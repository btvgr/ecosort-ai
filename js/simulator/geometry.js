import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../vendor/three/RoundedBoxGeometry.js';

export function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .48, ...options });
}

export function mesh(parent, geometry, surface, x = 0, y = 0, z = 0) {
  const item = new THREE.Mesh(geometry, surface);
  item.position.set(x, y, z);
  item.castShadow = true;
  item.receiveShadow = true;
  parent.add(item);
  return item;
}

export function box(parent, size, surface, position, radius = 0) {
  const geometry = radius ? new RoundedBoxGeometry(...size, 1, radius) : new THREE.BoxGeometry(...size);
  return mesh(parent, geometry, surface, ...position);
}

export function face(parent, width, height, surface, position) {
  const item = mesh(parent, new THREE.PlaneGeometry(width, height), surface, ...position);
  item.castShadow = false;
  return item;
}

export function canvasSurface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { context, texture };
}

export function disposeTree(root) {
  const resources = new Set();
  root.traverse(item => {
    if (item.geometry) resources.add(item.geometry);
    for (const surface of [item.material].flat()) {
      if (!surface) continue;
      resources.add(surface);
      for (const value of Object.values(surface)) {
        if (value?.isTexture) resources.add(value);
      }
    }
  });
  for (const resource of resources) resource.dispose();
}
