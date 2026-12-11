export class Buzzer {
  #context;
  enabled = true;

  async unlock() {
    if (!this.enabled || !globalThis.AudioContext) return;
    try {
      this.#context ??= new AudioContext();
      if (this.#context.state === 'suspended') await this.#context.resume();
    } catch {
      // El audio puede estar bloqueado por el navegador.
    }
  }

  async play() {
    await this.unlock();
    const context = this.#context;
    if (!this.enabled || context?.state !== 'running') return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(720, now);
    oscillator.frequency.setValueAtTime(540, now + 0.13);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.25);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  }
}
