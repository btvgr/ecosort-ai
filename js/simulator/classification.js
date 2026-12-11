export async function classifySimulation(mode, spec, frame, engine, vision, progress, isCurrent) {
  if (mode === 'metadata') {
    return { origin: '3d-sim', category: spec.category, object: spec.name, confidence: null };
  }
  const reading = await vision.predict(engine, frame, progress, isCurrent);
  const { category, confidence, margin } = reading.prediction;
  const ambiguous = margin != null && margin < .14;
  const accepted = ['paper', 'plastic', 'other'].includes(category) && confidence >= reading.threshold && !ambiguous;
  const reason = category === 'empty' ? 'La IA indicó que no hay residuo.'
    : ambiguous ? 'La IA obtuvo una lectura ambigua.'
      : 'La IA no obtuvo una clasificación suficiente.';
  return {
    origin: '3d-ai', engine: reading.engine, category, confidence, object: reading.prediction.object,
    accepted, reason
  };
}
