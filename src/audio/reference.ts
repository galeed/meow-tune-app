import FFT from "fft.js";
const SAMPLE_RATE = 48000;

// Análisis de la referencia: espectro promedio (en dB), LUFS y ancho estéreo
export interface ReferenceAnalysis {
  spectrum: Float32Array; // magnitudes en dB, un valor por bin de 1/3 de octava
  frequencies: Float32Array; // frecuencias centrales de cada banda
  lufs: number;
  width: number; // relación side/mid
}

// Frecuencias centrales de bandas de 1/3 de octava (20 Hz a 20 kHz)
const THIRD_OCTAVE_FREQS = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
  800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000,
  12500, 16000, 20000,
];

// Calcula la FFT por tramos y devuelve el espectro promedio en dB
function computeAverageSpectrum(
  buffer: AudioBuffer,
  fftSize: number = 4096,
  hopSize: number = fftSize / 2
): Float32Array {
  const channel = buffer.getChannelData(0); // análisis mono
  const fft = new FFT(fftSize);
  const input = new Array(fftSize).fill(0);
  const output = fft.createComplexArray();

  const binCount = fftSize / 2;
  const magnitudes = new Float64Array(binCount);
  let frameCount = 0;

  for (let start = 0; start + fftSize <= channel.length; start += hopSize) {
    for (let i = 0; i < fftSize; i++) {
      // Ventana Hann para reducir leakage
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
      input[i] = channel[start + i] * w;
    }
    fft.transform(output, input);
    // fft.js devuelve pares (real, imag) en output
    for (let i = 0; i < binCount; i++) {
      const re = output[2 * i];
      const im = output[2 * i + 1];
      magnitudes[i] += Math.hypot(re, im);
    }
    frameCount++;
  }

  const avg = new Float32Array(binCount);
  for (let i = 0; i < binCount; i++) {
    const mag = magnitudes[i] / Math.max(1, frameCount);
    avg[i] = 20 * Math.log10(Math.max(1e-12, mag)); // a dB
  }
  return avg;
}

// Promedia el espectro en bandas de 1/3 de octava
function reduceToThirdOctave(
  spectrum: Float32Array,
  frequencies: Float32Array
): Float32Array {
  const result = new Float32Array(THIRD_OCTAVE_FREQS.length);
  for (let b = 0; b < THIRD_OCTAVE_FREQS.length; b++) {
    const fCenter = THIRD_OCTAVE_FREQS[b];
    const fLow = fCenter / Math.pow(2, 1 / 6);
    const fHigh = fCenter * Math.pow(2, 1 / 6);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < frequencies.length; i++) {
      if (frequencies[i] >= fLow && frequencies[i] < fHigh) {
        sum += spectrum[i];
        count++;
      }
    }
    result[b] = count > 0 ? sum / count : -120;
  }
  return result;
}

// Ancho estéreo: relación energía side / energía mid
function computeStereoWidth(buffer: AudioBuffer): number {
  if (buffer.numberOfChannels < 2) return 0;
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  let midEnergy = 0;
  let sideEnergy = 0;
  for (let i = 0; i < left.length; i++) {
    const m = (left[i] + right[i]) * 0.5;
    const s = (left[i] - right[i]) * 0.5;
    midEnergy += m * m;
    sideEnergy += s * s;
  }
  return midEnergy > 0 ? sideEnergy / midEnergy : 0;
}

// Función principal de análisis de la referencia
export async function analyzeReference(
  buffer: AudioBuffer
): Promise<ReferenceAnalysis> {
  const fftSize = 4096;
  const rawSpectrum = computeAverageSpectrum(buffer, fftSize);
  const binCount = rawSpectrum.length;
  const frequencies = new Float32Array(binCount);
  for (let i = 0; i < binCount; i++) {
    frequencies[i] = (i * SAMPLE_RATE) / fftSize;
  }
  const thirdOctave = reduceToThirdOctave(rawSpectrum, frequencies);

  // LUFS: puedes reutilizar analyzeAudio de engine.ts si lo importas,
  // pero aquí una aproximación simple por RMS no es suficiente.
  // Por simplicidad, calculamos RMS y lo convertimos a una estimación de LUFS.
  // En producción, importa analyzeAudio desde engine.ts.
  const rms = calculateRms(buffer);
  const lufsEstimate = 20 * Math.log10(Math.max(1e-8, rms)) - 0.691; // aproximación

  const width = computeStereoWidth(buffer);

  return {
    spectrum: thirdOctave,
    frequencies: new Float32Array(THIRD_OCTAVE_FREQS),
    lufs: lufsEstimate,
    width,
  };
}

function calculateRms(buffer: AudioBuffer): number {
  let sum = 0;
  let count = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      sum += data[i] * data[i];
      count++;
    }
  }
  return Math.sqrt(sum / Math.max(1, count));
}

// Calcula la curva de corrección de EQ (dB por banda de 1/3 de octava)
export function computeEqCorrection(
  refSpectrum: Float32Array,
  mixSpectrum: Float32Array,
  maxBoostDb: number = 6
): Float32Array {
  const n = Math.min(refSpectrum.length, mixSpectrum.length);
  const correction = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    correction[i] = refSpectrum[i] - mixSpectrum[i];
  }

  // Suavizado: media móvil de 3 bandas para evitar curvas agresivas
  const smoothed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - 1);
    const hi = Math.min(n - 1, i + 1);
    let sum = 0;
    for (let j = lo; j <= hi; j++) sum += correction[j];
    smoothed[i] = sum / (hi - lo + 1);
  }

  // Limitar a ±maxBoostDb
  for (let i = 0; i < n; i++) {
    smoothed[i] = Math.max(-maxBoostDb, Math.min(maxBoostDb, smoothed[i]));
  }
  return smoothed;
}

// Aplica la curva de corrección como una cadena de filtros peaking
export function applyReferenceEq(
  offline: OfflineAudioContext,
  inputNode: AudioNode,
  correction: Float32Array,
  frequencies: Float32Array
): AudioNode {
  let last = inputNode;
  for (let i = 0; i < correction.length; i++) {
    const gain = correction[i];
    if (Math.abs(gain) < 0.1) continue; // ignorar bandas con corrección mínima
    const filter = offline.createBiquadFilter();
    filter.type = "peaking";
    filter.frequency.value = frequencies[i];
    filter.Q.value = 1.4; // Q típico para 1/3 de octava
    filter.gain.value = gain;
    last.connect(filter);
    last = filter;
  }
  return last;
}
