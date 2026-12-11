import { Buzzer } from './audio.js';
import { BinStation, materials } from './bins.js';
import { Camera } from './camera.js';
import { categories, Classifier, Recognition } from './classifier.js';
import { ClipClassifier } from './clip.js';
import { formatProbability, Statistics } from './statistics.js';

const $ = id => document.getElementById(id);
const prefsKey = 'ecosort.preferences.v2';
const limits = { clip: { min: 50, default: 58 }, mobilenet: { min: 50, default: 85 } };
const engineNames = { clip: 'CLIP', mobilenet: 'MobileNet' };
const scoreLabels = { ...categories, empty: 'Sin residuo' };

function validThreshold(value, engine) {
  return Number.isInteger(value) && value >= limits[engine].min && value <= 100
    ? value : limits[engine].default;
}

function getPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(prefsKey) ?? '{}') ?? {};
    return {
      engine: value.engine === 'mobilenet' ? 'mobilenet' : 'clip',
      thresholds: {
        clip: validThreshold(value.thresholds?.clip, 'clip'),
        mobilenet: validThreshold(value.thresholds?.mobilenet ?? value.threshold, 'mobilenet')
      },
      sound: value.sound !== false
    };
  } catch {
    return { engine: 'clip', thresholds: { clip: limits.clip.default, mobilenet: limits.mobilenet.default }, sound: true };
  }
}

const preferences = getPreferences();
const engines = { clip: new ClipClassifier(), mobilenet: new Classifier() };
const recognition = new Recognition();
const buzzer = new Buzzer();
const statistics = new Statistics();
const camera = new Camera($('video'), $('viewfinder'), $('camera-select'), cameraChanged);
const station = new BinStation($('bins'), stationChanged);
const demoButtons = new Map();
let mode = 'demo';
let modelState = 'initial';
let modelError = '';
let loadMessage = '';
let loadVersion = 0;
let wantsAI = false;
let removalPending = false;
let activeScan = null;
let inferencePending = false;
let preferenceError = false;
const pendingLoads = new Map();
let visionInFlight = false;

function loadEngine(engine, onProgress) {
  const classifier = engines[engine];
  if (classifier.ready) return Promise.resolve();
  let pending = pendingLoads.get(engine);
  if (!pending) {
    const observers = new Set();
    const promise = Promise.resolve().then(() => classifier.load(progress => {
      for (const report of observers) report(progress);
    })).finally(() => pendingLoads.delete(engine));
    pending = { promise, observers };
    pendingLoads.set(engine, pending);
  }
  pending.observers.add(onProgress);
  return pending.promise;
}

async function predictFrame(engine, frame) {
  if (visionInFlight) throw new Error('El motor está terminando otra lectura. Intenta de nuevo.');
  visionInFlight = true;
  try {
    return await engines[engine].predict(frame);
  } finally {
    visionInFlight = false;
  }
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function showMessage(element, message) {
  setText(element, message);
  element.hidden = message === '';
}

function setChip(element, label, tone = '') {
  setText(element, label);
  element.dataset.tone = tone;
}

function savePreferences() {
  try {
    localStorage.setItem(prefsKey, JSON.stringify(preferences));
    preferenceError = false;
  } catch {
    preferenceError = true;
  }
  renderStorageStatus();
}

function renderStorageStatus() {
  showMessage($('storage-message'), !statistics.storageAvailable || preferenceError
    ? 'El navegador no pudo guardar todos los datos. Los cambios actuales siguen disponibles en esta sesión.'
    : '');
}

function renderSound() {
  buzzer.enabled = preferences.sound;
  const sound = $('sound');
  sound.setAttribute('aria-pressed', String(buzzer.enabled));
  sound.title = buzzer.enabled ? 'Silenciar sonido' : 'Activar sonido';
  sound.querySelector('use').setAttribute('href', `./assets/icons.svg#${buzzer.enabled ? 'volume' : 'mute'}`);
}

function renderControls() {
  const isDemo = mode === 'demo';
  $('mode-demo').setAttribute('aria-pressed', String(isDemo));
  $('mode-ai').setAttribute('aria-pressed', String(!isDemo));
  $('mode-ai').disabled = station.busy || Boolean(activeScan) || inferencePending || visionInFlight || modelState === 'loading';
  $('mode-demo').disabled = station.busy;
  $('settings').disabled = Boolean(activeScan) || station.busy || inferencePending || visionInFlight;
  $('demo-actions').hidden = !isDemo;
  for (const button of demoButtons.values()) button.disabled = station.busy;
  $('station-mode').lastChild.textContent = isDemo ? ' Simulación manual' : ' Clasificación por IA';
  $('scan').disabled = isDemo || !camera.live || !engines[preferences.engine].ready || station.busy ||
    removalPending || Boolean(activeScan) || inferencePending || visionInFlight;
  $('confirm-removal').hidden = isDemo || !removalPending || station.busy;
  $('use-mobilenet').hidden = preferences.engine !== 'clip' || modelState !== 'error';
  $('use-mobilenet').disabled = station.busy || inferencePending;
  $('reset').disabled = station.busy || !statistics.events.length;
  $('export').disabled = !statistics.events.length;
  const cameraPending = camera.status === 'pending';
  $('start-camera').disabled = camera.live || cameraPending;
  $('stop-camera').disabled = !camera.live && !cameraPending;
  $('camera-select').disabled = cameraPending;
  $('viewfinder').classList.toggle('live', camera.live);
  $('viewfinder').classList.toggle('scanning', Boolean(activeScan));
  $('camera-placeholder').hidden = camera.live;
  setText($('view-caption'), camera.live ? 'EN DIRECTO' : 'SIN SEÑAL');
  if (camera.live) setChip($('camera-chip'), 'Activa', 'good');
  else if (cameraPending) setChip($('camera-chip'), 'Solicitando permiso', 'loading');
  else if (camera.status === 'error') setChip($('camera-chip'), 'Sin acceso', 'error');
  else setChip($('camera-chip'), 'En espera');
  setText($('system-status'), station.busy ? 'Clasificando' : activeScan ? 'Escaneando'
    : isDemo ? 'Simulación lista' : camera.live ? 'IA lista' : 'IA sin cámara');
}

function renderPrediction(prediction = null) {
  setText($('prediction-label'), prediction?.object ?? 'Sin lectura');
  $('prediction-label').title = prediction?.label ?? '';
  setText($('confidence'), formatProbability(prediction?.confidence));
  $('confidence-bar').style.width = `${(prediction?.confidence ?? 0) * 100}%`;
  const assigned = $('assigned-category');
  assigned.className = prediction?.category ?? '';
  setText(assigned, prediction ? scoreLabels[prediction.category] ?? 'Sin asociación' : '—');
  $('model-scores').hidden = !prediction?.scores;
  for (const key of Object.keys(scoreLabels)) {
    setText($(`score-${key}`), formatProbability(prediction?.scores?.[key]));
  }
}

function renderEngine() {
  const isClip = preferences.engine === 'clip';
  setText($('ai-heading'), `Reconocimiento ${engineNames[preferences.engine]}`);
  setText($('prediction-metric'), isClip ? 'Descripción más afín' : 'Objeto reconocido');
  setText($('confidence-metric'), isClip ? 'Puntuación del grupo' : 'Confianza del objeto');
  setText($('category-metric'), isClip ? 'Grupo mejor puntuado' : 'Categoría asignada');
  setText($('model-explanation'), isClip
    ? 'CLIP compara la imagen con descripciones. Sus puntuaciones son relativas a esas descripciones y no garantizan el material.'
    : 'MobileNet reconoce objetos. EcoSort asigna el material mediante reglas de asociación.');
  $('model-progress').hidden = !isClip || modelState !== 'loading';
}

function setIdleStatus() {
  const status = mode === 'ai'
    ? removalPending ? 'Retira el objeto y confirma su retiro para escanear de nuevo.'
      : camera.live ? 'Coloca un objeto dentro del marco y pulsa Escanear objeto.' : 'Inicia la cámara para escanear.'
    : modelState === 'loading' ? loadMessage
      : modelError || `Modo demostración. Selecciona IA para cargar ${engineNames[preferences.engine]}.`;
  setText($('recognition-status'), status);
}

function setStationIdle() {
  setText($('station-status'), mode === 'demo' ? 'Selecciona un material para simular la clasificación.'
    : removalPending ? 'En espera del retiro del objeto.' : 'La estación se activa tras un escaneo confirmado.');
}

function cancelScan() {
  if (!activeScan) return;
  activeScan = null;
  recognition.reset();
}

function switchMode(nextMode) {
  cancelScan();
  mode = nextMode;
  renderPrediction();
  setIdleStatus();
  setStationIdle();
  renderControls();
}

async function enableAI() {
  wantsAI = true;
  void buzzer.unlock();
  const engine = preferences.engine;
  const classifier = engines[engine];
  if (classifier.ready) {
    modelState = 'ready';
    modelError = '';
    setChip($('model-status'), 'Modelo listo', 'good');
    switchMode('ai');
    return;
  }
  const version = ++loadVersion;
  modelState = 'loading';
  modelError = '';
  loadMessage = engine === 'clip' ? 'Cargando el motor de CLIP…' : 'Cargando el modelo local de MobileNet…';
  $('model-progress').removeAttribute('value');
  setChip($('model-status'), 'Cargando', 'loading');
  renderEngine();
  setIdleStatus();
  renderControls();
  try {
    await loadEngine(engine, progress => {
      if (version === loadVersion) renderProgress(progress);
    });
    if (version !== loadVersion) return;
    modelState = 'ready';
    setChip($('model-status'), 'Modelo listo', 'good');
    if (wantsAI) switchMode('ai');
  } catch (error) {
    if (version !== loadVersion) return;
    reportModelError(error.message, 'Error de carga');
  }
  renderEngine();
  if (!station.busy) setIdleStatus();
  renderControls();
}

function renderProgress({ phase, loaded, total }) {
  const bar = $('model-progress');
  if (phase === 'download' && Number.isFinite(loaded) && total > 0) {
    const percent = Math.min(100, Math.floor(100 * loaded / total));
    bar.value = percent;
    loadMessage = `Descargando los pesos de CLIP… ${percent}%`;
  } else {
    bar.removeAttribute('value');
    loadMessage = {
      runtime: 'Cargando Transformers.js…',
      files: 'Buscando los archivos de CLIP…',
      download: 'Descargando los pesos de CLIP…',
      initializing: 'Inicializando CLIP en el navegador…'
    }[phase];
  }
  if (!station.busy) setIdleStatus();
}

function reportModelError(message, chipLabel) {
  modelState = 'error';
  modelError = message;
  setChip($('model-status'), chipLabel, 'error');
}

function chooseEngine(engine, start) {
  if (engine === preferences.engine) return;
  loadVersion++;
  if (preferences.engine === 'clip') engines.clip.dispose();
  preferences.engine = engine;
  savePreferences();
  modelState = engines[engine].ready ? 'ready' : 'initial';
  modelError = '';
  wantsAI = false;
  setChip($('model-status'), modelState === 'ready' ? 'Modelo listo' : 'Sin cargar',
    modelState === 'ready' ? 'good' : '');
  renderEngine();
  switchMode('demo');
  if (start) void enableAI();
}

function cameraChanged(message) {
  if (!camera.live) {
    cancelScan();
    renderPrediction();
  }
  showMessage($('camera-message'), message);
  $('camera-message').classList.toggle('permission', camera.status === 'pending');
  if (!station.busy && mode === 'ai') setIdleStatus();
  renderControls();
}

function renderStatistics() {
  const counts = statistics.counts;
  const total = statistics.events.length;
  const chart = $('distribution');
  chart.replaceChildren();
  const labels = [];
  const legend = [];
  for (const material of materials) {
    const label = `${categories[material]}: ${counts[material]}`;
    labels.push(label);
    const segment = document.createElement('span');
    segment.className = material;
    segment.style.width = total ? `${counts[material] / total * 100}%` : '0';
    chart.append(segment);
    const item = document.createElement('span');
    item.className = material;
    const dot = document.createElement('i');
    dot.className = 'category-dot';
    item.append(dot, label);
    legend.push(item);
  }
  chart.setAttribute('aria-label', total ? labels.join(', ') : 'Sin residuos clasificados');
  $('distribution-legend').replaceChildren(...legend);
  setText($('total'), String(total));
  station.setCounts(counts);
  statistics.renderHistory($('history'));
  renderStorageStatus();
  renderControls();
}

function stationChanged(state, event) {
  const label = categories[event.category];
  const demo = event.origin === 'demo';
  if (state === 'idle') {
    setText($('station-status'), demo ? `Simulación de ${label.toLowerCase()} registrada.`
      : `${label} registrado. Retira el objeto.`);
    setIdleStatus();
  } else {
    const action = { opening: 'Abriendo', open: 'Abierto', closing: 'Cerrando' }[state];
    setText($('station-status'), `${action} · ${label}`);
    if (demo) {
      renderPrediction();
      setText($('prediction-label'), 'Simulación manual');
      const assigned = $('assigned-category');
      assigned.className = event.category;
      setText(assigned, label);
    }
    setText($('recognition-status'), demo ? `Secuencia simulada para ${label.toLowerCase()}.`
      : `Clasificación confirmada para ${label.toLowerCase()}.`);
  }
  renderControls();
}

function runStation(event) {
  void station.run(event, buzzer, completed => {
    statistics.record(completed);
    renderStatistics();
  });
}

const scanTiming = {
  clip: { duration: 20000, interval: 1050, maxGap: 8000 },
  mobilenet: { duration: 5000, interval: 220, maxGap: 1200 }
};
const scanMessages = {
  unknown: 'Objeto sin asociación. Acércalo o prueba con otro residuo.',
  uncertain: 'La puntuación es inferior al umbral.',
  ambiguous: 'Dos grupos tienen puntuaciones cercanas. Aísla el objeto y mejora la iluminación.',
  empty: 'Sin residuo en el marco.',
  stabilizing: 'Lectura válida. Mantén el objeto quieto.'
};

async function sample(scan) {
  if (activeScan !== scan) return;
  const now = performance.now();
  if (now >= scan.deadline) {
    finishScan(scan);
    return;
  }
  const frame = camera.frame();
  if (frame) {
    let prediction;
    inferencePending = true;
    try {
      prediction = await predictFrame(scan.engine, frame);
    } catch (error) {
      if (activeScan !== scan) return;
      if (scan.engine === 'clip') {
        engines.clip.dispose();
        reportModelError(error.message, 'Error de lectura');
        switchMode('demo');
      } else {
        finishScan(scan, 'Error durante la lectura de MobileNet. Intenta escanear de nuevo.');
      }
      return;
    } finally {
      inferencePending = false;
      if (!activeScan) renderControls();
    }
    if (activeScan !== scan) return;
    if (performance.now() >= scan.deadline) {
      finishScan(scan);
      return;
    }
    renderPrediction(prediction);
    const result = recognition.observe(prediction, preferences.thresholds[scan.engine] / 100, now, scan.timing.maxGap);
    scan.result = result === 'empty-confirmed' ? 'empty' : result;
    if (result === 'empty-confirmed') {
      finishScan(scan);
      return;
    }
    if (scan.result === 'confirmed') {
      removalPending = true;
      cancelScan();
      runStation({ category: prediction.category, object: prediction.object,
        confidence: prediction.confidence, origin: 'ia', engine: scan.engine });
      return;
    }
    setText($('recognition-status'), scanMessages[scan.result]);
  }
  setTimeout(() => void sample(scan), Math.max(0, scan.timing.interval - (performance.now() - now)));
}

function finishScan(scan, message) {
  if (activeScan !== scan) return;
  cancelScan();
  setText($('recognition-status'), message ?? ({
    unknown: 'Escaneo finalizado. El objeto no tiene un material asociado.',
    uncertain: 'Escaneo finalizado. La puntuación fue insuficiente.',
    ambiguous: 'Escaneo finalizado. La lectura fue ambigua.',
    empty: 'Escaneo finalizado. El grupo mejor puntuado fue Sin residuo.',
    stabilizing: 'Escaneo finalizado. La categoría no se mantuvo estable.'
  }[scan.result] ?? 'No se recibió una imagen de la cámara.'));
  renderControls();
}

for (const material of materials) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `button neutral ${material}`;
  const dot = document.createElement('i');
  dot.className = 'category-dot';
  button.append(dot, categories[material]);
  button.addEventListener('click', () => {
    if (station.busy || mode !== 'demo') return;
    wantsAI = false;
    void buzzer.unlock();
    runStation({ category: material, confidence: null, origin: 'demo' });
  });
  demoButtons.set(material, button);
  $('demo-actions').append(button);
}

$('mode-demo').addEventListener('click', () => { wantsAI = false; switchMode('demo'); });
$('mode-ai').addEventListener('click', () => { if (mode !== 'ai') void enableAI(); });
$('use-mobilenet').addEventListener('click', () => chooseEngine('mobilenet', true));
$('sound').addEventListener('click', () => {
  preferences.sound = !preferences.sound;
  renderSound();
  savePreferences();
  void buzzer.unlock();
});
$('start-camera').addEventListener('click', () => { void buzzer.unlock(); void camera.start(); });
$('stop-camera').addEventListener('click', () => camera.stop());
$('camera-select').addEventListener('change', () => { if (camera.live) void camera.start(); });
$('scan').addEventListener('click', () => {
  if ($('scan').disabled || visionInFlight) return;
  void buzzer.unlock();
  const engine = preferences.engine;
  const timing = scanTiming[engine];
  const scan = { engine, timing, deadline: performance.now() + timing.duration, result: null };
  activeScan = scan;
  recognition.reset();
  renderPrediction();
  setText($('recognition-status'), 'Escaneando el objeto…');
  renderControls();
  void sample(scan);
});
$('confirm-removal').addEventListener('click', () => {
  removalPending = false;
  renderPrediction();
  setStationIdle();
  setIdleStatus();
  renderControls();
});

const settings = $('settings-dialog');
const engineSelect = $('recognition-engine');
const threshold = $('threshold');
const thresholdValue = $('threshold-value');
let draftThresholds;

function showDraftThreshold() {
  const engine = engineSelect.value;
  threshold.value = draftThresholds[engine];
  thresholdValue.value = `${threshold.value}%`;
  setText($('threshold-metric'), engine === 'clip' ? 'puntuación' : 'confianza');
}

$('settings').addEventListener('click', () => {
  draftThresholds = { ...preferences.thresholds };
  engineSelect.value = preferences.engine;
  showDraftThreshold();
  settings.showModal();
});
engineSelect.addEventListener('change', showDraftThreshold);
threshold.addEventListener('input', () => {
  draftThresholds[engineSelect.value] = Number(threshold.value);
  thresholdValue.value = `${threshold.value}%`;
});
settings.querySelectorAll('[data-close]').forEach(button =>
  button.addEventListener('click', () => settings.close()));
$('settings-form').addEventListener('submit', event => {
  event.preventDefault();
  preferences.thresholds = draftThresholds;
  settings.close();
  if (engineSelect.value !== preferences.engine) chooseEngine(engineSelect.value, wantsAI || mode === 'ai');
  else savePreferences();
});

const resetDialog = $('reset-dialog');
$('reset').addEventListener('click', () => { resetDialog.returnValue = ''; resetDialog.showModal(); });
resetDialog.addEventListener('close', () => {
  if (resetDialog.returnValue === 'reset' && !station.busy) {
    statistics.clear();
    renderStatistics();
  }
});
$('export').addEventListener('click', () => statistics.exportCsv());

const navLinks = document.querySelectorAll('nav a');
const simulator = $('simulador-3d');
const simContent = $('sim-content');
const simLoad = $('sim-load');
let simulatorVersion = 0;
let disposeSimulator;

function hideSimulator() {
  simulatorVersion++;
  disposeSimulator?.();
  disposeSimulator = null;
  simulator.hidden = true;
  $('principal').classList.remove('sim-active');
  renderControls();
}

async function showSimulator() {
  const version = ++simulatorVersion;
  cancelScan();
  setIdleStatus();
  renderControls();
  simulator.hidden = false;
  $('principal').classList.add('sim-active');
  simContent.hidden = true;
  showMessage(simLoad, 'Cargando el entorno 3D…');
  window.scrollTo(0, 0);
  const reportError = message => {
    if (version !== simulatorVersion) return;
    disposeSimulator?.();
    disposeSimulator = null;
    simContent.hidden = true;
    showMessage(simLoad, `${message} La estación web sigue disponible en el menú.`);
  };
  try {
    const { mountSimulator } = await import('./simulator/ui.js');
    if (version !== simulatorVersion) return;
    showMessage(simLoad, '');
    simContent.hidden = false;
    disposeSimulator = mountSimulator({
      vision: {
        defaultEngine: preferences.engine,
        predict: async (engine, frame, progress, isCurrent) => {
          progress(`Preparando ${engineNames[engine]}…`);
          await loadEngine(engine, ({ phase, loaded, total }) => {
            if (phase === 'download' && total > 0) {
              progress(`Descargando CLIP… ${Math.min(100, Math.floor(loaded / total * 100))}%`);
            }
            if (phase === 'initializing') progress('Inicializando CLIP…');
          });
          if (version !== simulatorVersion || !isCurrent()) throw new Error('Se canceló la lectura.');
          if (engine === preferences.engine) {
            modelState = 'ready';
            modelError = '';
            setChip($('model-status'), 'Modelo listo', 'good');
          }
          progress('Analizando la imagen de la cámara virtual…');
          try {
            const prediction = await predictFrame(engine, frame);
            return { prediction, engine, threshold: preferences.thresholds[engine] / 100 };
          } finally {
            renderControls();
          }
        }
      },
      buzzer,
      record: event => { statistics.record(event); renderStatistics(); },
      onError: reportError
    });
  } catch (error) {
    const reason = /webgl|context/i.test(error.message)
      ? 'No se pudo iniciar WebGL 2 en este equipo.' : 'No se pudo cargar el simulador. Revisa los archivos locales de Three.js.';
    reportError(reason);
  }
}

function syncNavigation() {
  for (const link of navLinks) {
    if (link.hash === (location.hash === '#principal' ? '#estacion' : location.hash || '#estacion')) {
      link.setAttribute('aria-current', 'location');
    }
    else link.removeAttribute('aria-current');
  }
  if (location.hash === '#simulador-3d') {
    if (simulator.hidden) void showSimulator();
  } else if (!simulator.hidden) {
    hideSimulator();
    const target = document.getElementById(location.hash.slice(1));
    if (target) requestAnimationFrame(() => target.scrollIntoView());
  }
}
addEventListener('hashchange', syncNavigation);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !activeScan) return;
  finishScan(activeScan, 'Escaneo cancelado al salir de la pestaña.');
});
addEventListener('pagehide', () => {
  camera.stop();
  if (!simulator.hidden) hideSimulator();
});
addEventListener('pageshow', syncNavigation);

renderSound();
renderEngine();
setIdleStatus();
setStationIdle();
renderStatistics();
syncNavigation();
void camera.updateDevices();
