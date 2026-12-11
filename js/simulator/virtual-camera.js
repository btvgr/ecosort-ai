import * as THREE from 'three';
import { detectionCenter, opticalPosition } from './prototype.js';

export function createVirtualCamera(renderer, scene, preview, detectionGraphics) {
  const width = preview.width;
  const height = preview.height;
  const camera = new THREE.PerspectiveCamera(43, width / height, .018, 3);
  camera.position.copy(opticalPosition);
  camera.lookAt(detectionCenter.clone().add(new THREE.Vector3(0, -.052, 0)));
  const target = new THREE.WebGLRenderTarget(width, height, { colorSpace: THREE.SRGBColorSpace });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const pixels = new Uint8Array(width * height * 4);
  const context = preview.getContext('2d', { willReadFrequently: true });
  const image = context.createImageData(width, height);
  return {
    capture() {
      const previous = renderer.getRenderTarget();
      const wasVisible = detectionGraphics.visible;
      const shadowRefresh = renderer.shadowMap.autoUpdate;
      try {
        detectionGraphics.visible = false;
        renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      } finally {
        renderer.setRenderTarget(previous);
        renderer.shadowMap.autoUpdate = shadowRefresh;
        detectionGraphics.visible = wasVisible;
      }
      const stride = width * 4;
      for (let y = 0; y < height; y++) {
        const start = (height - 1 - y) * stride;
        image.data.set(pixels.subarray(start, start + stride), y * stride);
      }
      context.putImageData(image, 0, 0);
      return preview;
    },
    dispose() {
      target.dispose();
      context.clearRect(0, 0, width, height);
    }
  };
}
