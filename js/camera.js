const errors = {
  NotAllowedError: 'Permiso denegado. Habilita la cámara en los permisos del navegador e inténtalo de nuevo.',
  NotFoundError: 'No se encontró una cámara disponible.',
  OverconstrainedError: 'La cámara seleccionada ya no está disponible. Selecciona otra cámara.',
  NotReadableError: 'No se pudo acceder a la cámara. Comprueba que otra aplicación no la esté usando.',
  SecurityError: 'El navegador bloqueó la cámara. Abre la página en localhost o mediante HTTPS.'
};

const scanCoverage = 0.82;

export class Camera {
  #stream = null;
  #generation = 0;
  #status = 'idle';
  #video;
  #view;
  #select;
  #onChange;
  #canvas = document.createElement('canvas');
  #context = this.#canvas.getContext('2d', { willReadFrequently: true });

  constructor(video, view, select, onChange) {
    this.#video = video;
    this.#view = view;
    this.#select = select;
    this.#onChange = onChange;
    this.#canvas.width = this.#canvas.height = 224;
    video.addEventListener('resize', () => this.#resizeReticle());
    new ResizeObserver(() => this.#resizeReticle()).observe(view);
    navigator.mediaDevices?.addEventListener('devicechange', () => void this.updateDevices());
  }

  get status() { return this.#status; }
  get live() { return this.#status === 'live'; }

  #resizeReticle() {
    const { videoWidth, videoHeight } = this.#video;
    if (!videoWidth || !videoHeight) return;
    const scale = Math.min(this.#view.clientWidth / videoWidth, this.#view.clientHeight / videoHeight);
    const size = Math.min(videoWidth, videoHeight) * scale * scanCoverage;
    this.#view.style.setProperty('--scan-size', `${size}px`);
  }

  frame() {
    const { videoWidth, videoHeight, readyState } = this.#video;
    if (!this.live || readyState < 2 || !videoWidth || !videoHeight) return null;
    const size = Math.min(videoWidth, videoHeight) * scanCoverage;
    this.#context.drawImage(this.#video, (videoWidth - size) / 2, (videoHeight - size) / 2,
      size, size, 0, 0, 224, 224);
    return this.#canvas;
  }

  async updateDevices() {
    try {
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'videoinput');
      const selected = this.#select.value;
      const options = devices.filter(device => device.deviceId).map((device, index) =>
        new Option(device.label || `Cámara ${index + 1}`, device.deviceId));
      this.#select.replaceChildren(new Option('Cámara predeterminada', ''), ...options);
      this.#select.value = options.some(option => option.value === selected) ? selected : '';
    } catch {
      // La lista puede estar restringida antes de conceder permisos.
    }
  }

  async start() {
    const device = this.#select.value;
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      this.stop('La cámara requiere un servidor en localhost o una página con HTTPS.');
      return;
    }
    const generation = this.#generation;
    this.#status = 'pending';
    this.#onChange('Acepta la solicitud de permiso de la cámara si aparece.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 },
          ...(device ? { deviceId: { exact: device } } : {}) }
      });
      if (generation !== this.#generation) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.#stream = stream;
      const [track] = stream.getVideoTracks();
      track.addEventListener('ended', () => {
        if (generation === this.#generation) this.stop('La cámara se desconectó. Vuelve a iniciarla.');
      }, { once: true });
      this.#video.srcObject = stream;
      await this.#video.play();
      if (generation !== this.#generation) return;
      this.#status = 'live';
      this.#resizeReticle();
      this.#onChange('');
      void this.updateDevices();
    } catch (error) {
      if (generation === this.#generation) {
        this.stop(errors[error.name] ?? 'No se pudo iniciar la cámara. Inténtalo de nuevo.');
      }
    }
  }

  stop(message = '') {
    this.#generation++;
    this.#stream?.getTracks().forEach(track => track.stop());
    this.#stream = null;
    this.#video.srcObject = null;
    this.#status = message ? 'error' : 'idle';
    this.#onChange(message);
  }
}
