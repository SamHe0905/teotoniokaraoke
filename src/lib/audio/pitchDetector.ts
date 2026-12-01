export type PitchFrame = {
  hz: number | null;
  clarity: number; // 0-1
  rms: number;
  timestampMs: number;
};

const MIN_HZ = 70;
const MAX_HZ = 1100;

/**
 * Detecção de pitch por autocorrelação normalizada (NSDF, estilo McLeod/YIN simplificado)
 * sobre o buffer no domínio do tempo.
 * Faixa útil: 70–1100 Hz.
 */
export function detectPitchNSDF(
  buffer: Float32Array,
  sampleRate: number,
  timestampMs: number,
): PitchFrame {
  const n = buffer.length;

  // 1. RMS e remoção de DC offset
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += buffer[i];
  }
  const mean = sum / n;

  let energySum = 0;
  const centered = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = buffer[i] - mean;
    centered[i] = v;
    energySum += v * v;
  }
  const rms = Math.sqrt(energySum / n);

  // Sinal praticamente mudo: evita custo desnecessário
  if (rms < 0.001) {
    return { hz: null, clarity: 0, rms, timestampMs };
  }

  const minLag = Math.max(2, Math.floor(sampleRate / MAX_HZ));
  const maxLag = Math.min(Math.floor(n / 2), Math.ceil(sampleRate / MIN_HZ));

  if (maxLag <= minLag) {
    return { hz: null, clarity: 0, rms, timestampMs };
  }

  const windowSize = Math.min(1024, n - maxLag);

  // Soma prefixada dos quadrados para calcular m(tau) em O(1)
  const prefixSq = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) {
    prefixSq[i + 1] = prefixSq[i] + centered[i] * centered[i];
  }

  const nsdf = new Float32Array(maxLag + 1);
  const firstWindowEnergy = prefixSq[windowSize];

  for (let tau = minLag; tau <= maxLag; tau++) {
    let acf = 0;
    for (let j = 0; j < windowSize; j++) {
      acf += centered[j] * centered[j + tau];
    }
    const m = firstWindowEnergy + (prefixSq[tau + windowSize] - prefixSq[tau]);
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }

  // Encontra picos locais positivos após a primeira descida abaixo de zero (evita lag 0)
  // Como começamos em minLag, procuramos o maior pico de cada região positiva
  type Peak = { tau: number; value: number };
  const peaks: Peak[] = [];

  let inPositiveRegion = nsdf[minLag] > 0;
  let currentBestTau = minLag;
  let currentBestVal = nsdf[minLag];

  // Garante que estamos buscando picos reais (pulando eventual lóbulo inicial descendo)
  let passedFirstZero = nsdf[minLag] <= 0;

  for (let tau = minLag + 1; tau <= maxLag; tau++) {
    const val = nsdf[tau];

    if (!passedFirstZero) {
      if (val <= 0) {
        passedFirstZero = true;
        inPositiveRegion = false;
      }
      continue;
    }

    if (val > 0) {
      if (!inPositiveRegion) {
        inPositiveRegion = true;
        currentBestTau = tau;
        currentBestVal = val;
      } else if (val > currentBestVal) {
        currentBestTau = tau;
        currentBestVal = val;
      }
    } else if (inPositiveRegion) {
      peaks.push({ tau: currentBestTau, value: currentBestVal });
      inPositiveRegion = false;
    }
  }

  if (inPositiveRegion && passedFirstZero) {
    peaks.push({ tau: currentBestTau, value: currentBestVal });
  }

  // Fallback caso nunca tenha cruzado zero (frequência muito baixa)
  if (peaks.length === 0) {
    let bestTau = minLag;
    let bestVal = -1;
    for (let tau = minLag + 1; tau < maxLag; tau++) {
      if (nsdf[tau] > bestVal && nsdf[tau] >= nsdf[tau - 1] && nsdf[tau] >= nsdf[tau + 1]) {
        bestVal = nsdf[tau];
        bestTau = tau;
      }
    }
    if (bestVal > 0) {
      peaks.push({ tau: bestTau, value: bestVal });
    }
  }

  if (peaks.length === 0) {
    return { hz: null, clarity: 0, rms, timestampMs };
  }

  let maxPeakVal = 0;
  for (const p of peaks) {
    if (p.value > maxPeakVal) maxPeakVal = p.value;
  }

  // Seleciona o primeiro pico >= 90% do pico máximo (evita erro de oitava abaixo)
  const threshold = maxPeakVal * 0.9;
  const chosen = peaks.find((p) => p.value >= threshold) ?? peaks[0];

  // Interpolação parabólica ao redor do pico para precisão sub-amostra
  let refinedTau = chosen.tau;
  if (chosen.tau > minLag && chosen.tau < maxLag) {
    const y0 = nsdf[chosen.tau - 1];
    const y1 = nsdf[chosen.tau];
    const y2 = nsdf[chosen.tau + 1];
    const denom = 2 * (y0 - 2 * y1 + y2);
    if (Math.abs(denom) > 1e-9) {
      const delta = (y0 - y2) / denom;
      if (Math.abs(delta) < 1) {
        refinedTau = chosen.tau + delta;
      }
    }
  }

  const hz = sampleRate / refinedTau;
  const clarity = Math.max(0, Math.min(1, chosen.value));

  if (!Number.isFinite(hz) || hz < MIN_HZ || hz > MAX_HZ) {
    return { hz: null, clarity: 0, rms, timestampMs };
  }

  return { hz, clarity, rms, timestampMs };
}
