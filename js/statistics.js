import { categories } from './classifier.js';
import { materials } from './bins.js';

const key = 'ecosort.history.v1';
const percent = new Intl.NumberFormat('es-PE', { style: 'percent', maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'medium' });

export function formatProbability(value) {
  return value == null ? '—' : percent.format(value);
}

function formatOrigin(event) {
  if (event.origin === '3d-sim') return 'Simulación 3D';
  if (event.origin === '3d-ai') return event.engine === 'clip' ? 'IA 3D · CLIP' : 'IA 3D · MobileNet';
  if (event.origin !== 'ia') return 'Simulación';
  return event.engine === 'clip' ? 'IA · CLIP' : 'IA';
}

const isInference = event => event.origin === 'ia' || event.origin === '3d-ai';

export class Statistics {
  #events = [];
  #storageAvailable = true;

  constructor() {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(stored)) {
        this.#events = stored.filter(event => event && materials.includes(event.category) &&
          typeof event.time === 'string' && Number.isFinite(Date.parse(event.time)) &&
          (event.origin === 'demo' || event.origin === '3d-sim' || (isInference(event) &&
          Number.isFinite(event.confidence) && event.confidence >= 0 && event.confidence <= 1)));
      }
    } catch {
      this.#storageAvailable = false;
    }
  }

  get events() { return this.#events; }
  get storageAvailable() { return this.#storageAvailable; }
  get counts() {
    const counts = { paper: 0, plastic: 0, other: 0 };
    for (const event of this.#events) counts[event.category]++;
    return counts;
  }

  #save() {
    try {
      localStorage.setItem(key, JSON.stringify(this.#events));
      this.#storageAvailable = true;
    } catch {
      this.#storageAvailable = false;
    }
  }

  record(event) {
    this.#events.unshift({ ...event, time: new Date().toISOString() });
    this.#save();
  }

  clear() {
    this.#events = [];
    this.#save();
  }

  renderHistory(tbody) {
    const rows = document.createDocumentFragment();
    for (const event of this.#events) {
      const row = rows.appendChild(document.createElement('tr'));
      const time = row.insertCell().appendChild(document.createElement('time'));
      time.dateTime = event.time;
      time.textContent = date.format(new Date(event.time));
      row.insertCell().textContent = categories[event.category];
      row.insertCell().textContent = typeof event.object === 'string' ? event.object : '—';
      row.insertCell().textContent = formatProbability(isInference(event) ? event.confidence : null);
      const origin = row.insertCell().appendChild(document.createElement('span'));
      origin.className = `origin ${event.origin}`;
      origin.textContent = formatOrigin(event);
    }
    if (!this.#events.length) {
      const cell = rows.appendChild(document.createElement('tr')).insertCell();
      cell.colSpan = 5;
      cell.textContent = 'Aún no hay clasificaciones registradas.';
    }
    tbody.replaceChildren(rows);
  }

  exportCsv() {
    const records = [['Fecha y hora (UTC)', 'Categoría', 'Objeto o descripción', 'Puntuación', 'Origen']];
    for (const event of this.#events) {
      records.push([event.time, categories[event.category],
        typeof event.object === 'string' ? event.object : '',
        isInference(event) ? formatProbability(event.confidence) : '',
        formatOrigin(event)]);
    }
    const csv = records.map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv, '\r\n'], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `ecosort-historial-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
