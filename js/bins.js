import { categories } from './classifier.js';

export const materials = ['paper', 'plastic', 'other'];
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

const body = `<svg viewBox="0 0 180 143" aria-hidden="true">
  <ellipse cx="91" cy="127" rx="71" ry="12" fill="#030a105e"/>
  <path class="bin-side" d="M122 46 152 24 144 108Q143 115 137 118l-20 12Z"/>
  <path class="bin-front" d="M29 42h95l-7 83q-1 7-8 7H44q-6 0-7-7Z"/>
  <path fill="#ffffff19" d="M36 51h12l5 77h-8q-3 0-4-4Z"/>
  <path fill="#00000025" d="m115 51-7 76h-8l6-76Zm18 0 11-9-7 65-8 6Z"/>
  <path class="bin-rim" d="M25 41 57 20h96l-27 24Z"/>
  <path class="bin-cavity" d="m37 40 23-16h81l-18 16Z"/>
  <path class="bin-rim" d="M25 42h102l-1 8H27Z"/>
  <path class="bin-side" d="m127 43 26-23-1 8-26 22Z"/>
  <circle class="bin-cavity" cx="78" cy="59" r="6"/>
  <circle class="bin-led" cx="78" cy="59" r="3.8"/>
  <use class="bin-recycle" href="./assets/icons.svg#recycle" x="59" y="72" width="38" height="38"/>
  <path d="M50 119h53" stroke="#ffffff25" stroke-width="1.5" stroke-linecap="round"/>
</svg>`;
const lid = `<div class="bin-lid" aria-hidden="true"><svg viewBox="0 0 149 40">
  <path class="bin-side" d="M4 29 40 5h100v7l-28 24H8q-4 0-4-4Z"/>
  <path class="bin-top" d="M5 27 39 5q2-2 6-2h92q6 0 3 4l-29 23H7q-4 0-2-3Z"/>
  <path class="bin-rim" d="M4 29h107v7H8q-4 0-4-4Z"/>
  <path d="M46 9h75L104 24H26Zm-4 5h73M35 19h74" stroke="#ffffff39" fill="none" stroke-width="1.4"/>
  <path class="bin-side" d="m62 26 5-4h24l-5 4Z"/>
</svg></div>`;

export class BinStation {
  #state = 'idle';
  #elements = new Map();
  #onChange;

  constructor(container, onChange) {
    this.#onChange = onChange;
    for (const material of materials) {
      const bin = document.createElement('article');
      bin.className = `bin ${material}`;
      bin.innerHTML = `<div class="bin-scene"><div class="bin-model">${body}${lid}</div></div>
        <div class="bin-info"><div><h3>${categories[material]}</h3><span class="bin-status">Cerrado</span></div>
        <div class="bin-count"><span>0</span> <small>registros</small></div></div>`;
      this.#elements.set(material, {
        bin, status: bin.querySelector('.bin-status'), count: bin.querySelector('.bin-count span')
      });
      container.append(bin);
    }
  }

  get busy() { return this.#state !== 'idle'; }

  setCounts(counts) {
    for (const [key, element] of this.#elements) element.count.textContent = counts[key];
  }

  async run(event, buzzer, record) {
    const item = this.#elements.get(event.category);
    if (this.busy || !item) return;
    this.#state = 'opening';
    const motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650;
    try {
      this.#onChange(this.#state, event);
      item.bin.classList.add('active');
      void buzzer.play();
      item.status.textContent = 'Abriendo';
      item.bin.classList.add('open');
      await delay(motion);
      this.#state = 'open';
      item.status.textContent = 'Abierto';
      this.#onChange(this.#state, event);
      await delay(4000);
      this.#state = 'closing';
      item.bin.classList.remove('open');
      item.status.textContent = 'Cerrando';
      this.#onChange(this.#state, event);
      await delay(motion);
      item.status.textContent = 'Cerrado';
      item.bin.classList.remove('active');
      record(event);
    } finally {
      this.#state = 'idle';
      item.bin.classList.remove('active', 'open');
      item.status.textContent = 'Cerrado';
      this.#onChange(this.#state, event);
    }
  }
}
