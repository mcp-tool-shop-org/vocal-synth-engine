/**
 * Pure acoustic formant & additive harmonic math for the Vocal Synth Engine
 * interactive WebAudio Formant Vowel Instrument.
 *
 * Grounded directly in `src/cli/gen-vowel-wav.ts` (Peterson & Barney, 1952
 * Lorentzian resonance model) and `src/phonemize/arpabet.ts` (AH / EE / OO
 * timbre triangle). Zero Node.js or browser DOM dependencies.
 */

export const PAD_F1_MIN = 250;
export const PAD_F1_MAX = 900;
export const PAD_F2_MAX = 2500; // Left edge (front vowels)
export const PAD_F2_MIN = 700;  // Right edge (back vowels)

/** Authentic IPA / ARPAbet vowel landmarks (base male Peterson & Barney, 1952). */
export const VOWEL_LANDMARKS = [
  { id: 'IY', ipa: '/i/', label: 'EE', example: 'see',    f1: 270, f2: 2290, f3: 3010, f4: 3400, bws: [60, 100, 120, 130], amps: [1.0, 0.70, 0.30, 0.10] },
  { id: 'EY', ipa: '/e/', label: 'AY', example: 'say',    f1: 400, f2: 2050, f3: 2650, f4: 3400, bws: [65, 95,  120, 130], amps: [1.0, 0.62, 0.28, 0.10] },
  { id: 'EH', ipa: '/ɛ/', label: 'EH', example: 'bed',    f1: 530, f2: 1840, f3: 2480, f4: 3400, bws: [70, 95,  120, 130], amps: [1.0, 0.58, 0.26, 0.10] },
  { id: 'AE', ipa: '/æ/', label: 'AE', example: 'cat',    f1: 660, f2: 1720, f3: 2410, f4: 3400, bws: [75, 95,  120, 130], amps: [1.0, 0.56, 0.26, 0.10] },
  { id: 'AA', ipa: '/ɑ/', label: 'AH', example: 'father', f1: 730, f2: 1090, f3: 2440, f4: 3400, bws: [80, 90,  120, 130], amps: [1.0, 0.50, 0.25, 0.10] },
  { id: 'AO', ipa: '/ɔ/', label: 'AW', example: 'caught', f1: 570, f2: 840,  f3: 2410, f4: 3400, bws: [75, 90,  120, 130], amps: [1.0, 0.42, 0.20, 0.08] },
  { id: 'OW', ipa: '/o/', label: 'OH', example: 'go',     f1: 450, f2: 880,  f3: 2350, f4: 3400, bws: [65, 90,  120, 130], amps: [1.0, 0.36, 0.18, 0.07] },
  { id: 'UW', ipa: '/u/', label: 'OO', example: 'food',   f1: 300, f2: 870,  f3: 2240, f4: 3400, bws: [60, 90,  120, 130], amps: [1.0, 0.30, 0.15, 0.05] },
  { id: 'AX', ipa: '/ə/', label: 'UH', example: 'about',  f1: 500, f2: 1450, f3: 2490, f4: 3400, bws: [70, 90,  120, 130], amps: [1.0, 0.48, 0.22, 0.09] },
];

export const QUICK_VOWEL_IDS = ['IY', 'EH', 'AE', 'AA', 'OW', 'UW', 'AX'];

/** Voice character presets mapped to real `presets/` entries in vocal-synth-engine. */
export const VOICE_PRESETS = [
  {
    id: 'default-voice',
    name: 'Default Lab',
    register: 'Tenor / Neutral',
    tractScale: 1.0,
    brightness: 1.0,
    defaultHz: 220.0, // A3
    defaultVibRate: 5.5,
    defaultVibDepth: 18,
    defaultBreath: 10,
  },
  {
    id: 'bright-lab',
    name: 'Bright Lab',
    register: 'Bright Tenor',
    tractScale: 1.07,
    brightness: 1.35,
    defaultHz: 261.63, // C4
    defaultVibRate: 5.8,
    defaultVibDepth: 20,
    defaultBreath: 8,
  },
  {
    id: 'kokoro-af-heart',
    name: 'Heart Soprano',
    register: 'Warm Soprano',
    tractScale: 1.18,
    brightness: 1.15,
    defaultHz: 329.63, // E4
    defaultVibRate: 6.0,
    defaultVibDepth: 24,
    defaultBreath: 14,
  },
  {
    id: 'kokoro-af-sky',
    name: 'Sky Airy',
    register: 'Light Soprano',
    tractScale: 1.22,
    brightness: 1.25,
    defaultHz: 349.23, // F4
    defaultVibRate: 5.4,
    defaultVibDepth: 16,
    defaultBreath: 28,
  },
  {
    id: 'kokoro-am-fenrir',
    name: 'Fenrir Baritone',
    register: 'Baritone',
    tractScale: 0.91,
    brightness: 0.95,
    defaultHz: 146.83, // D3
    defaultVibRate: 5.2,
    defaultVibDepth: 22,
    defaultBreath: 12,
  },
  {
    id: 'kokoro-am-onyx',
    name: 'Onyx Bass',
    register: 'Deep Bass',
    tractScale: 0.84,
    brightness: 0.85,
    defaultHz: 110.0, // A2
    defaultVibRate: 4.8,
    defaultVibDepth: 20,
    defaultBreath: 15,
  },
];

export const KEYBOARD_NOTES = [
  { note: 'C3',  midi: 48, hz: 130.81, sharp: false },
  { note: 'C#3', midi: 49, hz: 138.59, sharp: true  },
  { note: 'D3',  midi: 50, hz: 146.83, sharp: false },
  { note: 'D#3', midi: 51, hz: 155.56, sharp: true  },
  { note: 'E3',  midi: 52, hz: 164.81, sharp: false },
  { note: 'F3',  midi: 53, hz: 174.61, sharp: false },
  { note: 'F#3', midi: 54, hz: 185.00, sharp: true  },
  { note: 'G3',  midi: 55, hz: 196.00, sharp: false },
  { note: 'G#3', midi: 56, hz: 207.65, sharp: true  },
  { note: 'A3',  midi: 57, hz: 220.00, sharp: false },
  { note: 'A#3', midi: 58, hz: 233.08, sharp: true  },
  { note: 'B3',  midi: 59, hz: 246.94, sharp: false },
  { note: 'C4',  midi: 60, hz: 261.63, sharp: false },
];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function clamp(val, lo, hi) {
  return Math.max(lo, Math.min(hi, val));
}

export function getPresetById(id) {
  return VOICE_PRESETS.find((p) => p.id === id) ?? VOICE_PRESETS[0];
}

export function getVowelById(id) {
  return VOWEL_LANDMARKS.find((v) => v.id === id) ?? VOWEL_LANDMARKS[4]; // AA
}

/** Map normalized pad coordinates (x: 0..1 front->back, y: 0..1 close->open) to unscaled base F1/F2. */
export function padNormToBaseFormants(normX, normY) {
  const x = clamp(normX, 0, 1);
  const y = clamp(normY, 0, 1);
  const f2 = Math.round(PAD_F2_MAX - x * (PAD_F2_MAX - PAD_F2_MIN));
  const f1 = Math.round(PAD_F1_MIN + y * (PAD_F1_MAX - PAD_F1_MIN));
  return { f1, f2 };
}

/** Map unscaled base F1/F2 to normalized pad coordinates (0..1). */
export function baseFormantsToPadNorm(f1, f2) {
  const normX = clamp((PAD_F2_MAX - f2) / (PAD_F2_MAX - PAD_F2_MIN), 0, 1);
  const normY = clamp((f1 - PAD_F1_MIN) / (PAD_F1_MAX - PAD_F1_MIN), 0, 1);
  return { normX, normY };
}

/**
 * Compute barycentric AH / EE / OO timbre weights (sum = 1.0) from base F1/F2
 * matching vocal-synth-engine's AH / EE / OO triangle.
 */
export function computeTimbreWeights(baseF1, baseF2) {
  const ah = getVowelById('AA');
  const ee = getVowelById('IY');
  const oo = getVowelById('UW');

  // Normalize axes so F1 (650 Hz range) and F2 (1800 Hz range) contribute equally
  const sx = (f2) => (PAD_F2_MAX - f2) / (PAD_F2_MAX - PAD_F2_MIN);
  const sy = (f1) => (f1 - PAD_F1_MIN) / (PAD_F1_MAX - PAD_F1_MIN);

  const px = sx(baseF2), py = sy(baseF1);
  const x1 = sx(ah.f2),  y1 = sy(ah.f1);
  const x2 = sx(ee.f2),  y2 = sy(ee.f1);
  const x3 = sx(oo.f2),  y3 = sy(oo.f1);

  const det = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  if (Math.abs(det) < 1e-9) return { AH: 1, EE: 0, OO: 0 };

  let wAH = ((y2 - y3) * (px - x3) + (x3 - x2) * (py - y3)) / det;
  let wEE = ((y3 - y1) * (px - x3) + (x1 - x3) * (py - y3)) / det;
  let wOO = 1 - wAH - wEE;

  // Clamp outside the triangle cleanly onto the nearest edge and renormalize
  wAH = Math.max(0, wAH);
  wEE = Math.max(0, wEE);
  wOO = Math.max(0, wOO);
  const sum = wAH + wEE + wOO;
  if (sum <= 0) return { AH: 1, EE: 0, OO: 0 };
  return {
    AH: Number((wAH / sum).toFixed(3)),
    EE: Number((wEE / sum).toFixed(3)),
    OO: Number((wOO / sum).toFixed(3)),
  };
}

/** Find the nearest IPA/ARPAbet vowel landmark in normalized F1 x F2 space. */
export function nearestVowel(baseF1, baseF2) {
  const { normX, normY } = baseFormantsToPadNorm(baseF1, baseF2);
  let best = VOWEL_LANDMARKS[0];
  let bestDist = Infinity;
  for (const v of VOWEL_LANDMARKS) {
    const p = baseFormantsToPadNorm(v.f1, v.f2);
    const d = Math.hypot(normX - p.normX, normY - p.normY);
    if (d < bestDist) {
      bestDist = d;
      best = v;
    }
  }
  return best;
}

/**
 * Derive full F1-F4 formant profile (Hz, bandwidths, amplitudes) from base F1/F2
 * and active voice character preset (tractScale + brightness).
 */
export function resolveFormantProfile(baseF1, baseF2, preset) {
  const weights = computeTimbreWeights(baseF1, baseF2);
  const ah = getVowelById('AA');
  const ee = getVowelById('IY');
  const oo = getVowelById('UW');

  const baseF3 = Math.round(weights.AH * ah.f3 + weights.EE * ee.f3 + weights.OO * oo.f3);
  const baseF4 = 3400;
  const scale = preset.tractScale;
  const bright = preset.brightness;

  const freqs = [
    Math.round(clamp(baseF1 * scale, 180, 1150)),
    Math.round(clamp(baseF2 * scale, 550, 3100)),
    Math.round(clamp(baseF3 * scale, 1800, 3800)),
    Math.round(clamp(baseF4 * scale, 2600, 4400)),
  ];
  const bws = [
    Math.round(weights.AH * ah.bws[0] + weights.EE * ee.bws[0] + weights.OO * oo.bws[0]),
    Math.round(weights.AH * ah.bws[1] + weights.EE * ee.bws[1] + weights.OO * oo.bws[1]),
    120,
    130,
  ];
  const amps = [
    1.0,
    Number(((weights.AH * ah.amps[1] + weights.EE * ee.amps[1] + weights.OO * oo.amps[1]) * bright).toFixed(3)),
    Number(((weights.AH * ah.amps[2] + weights.EE * ee.amps[2] + weights.OO * oo.amps[2]) * bright).toFixed(3)),
    Number((0.1 * bright).toFixed(3)),
  ];

  return { freqs, bws, amps, weights };
}

/**
 * Exact Lorentzian formant resonance gain from `src/cli/gen-vowel-wav.ts`.
 */
export function formantGain(freqHz, profile) {
  let gain = 0;
  for (let i = 0; i < profile.freqs.length; i++) {
    const f = profile.freqs[i];
    const bw = profile.bws[i];
    const a = profile.amps[i];
    const x = (freqHz - f) / (bw / 2);
    gain += a / (1 + x * x);
  }
  return gain;
}

/**
 * Compute normalized additive harmonic partial amplitudes at k * f0
 * (used identically by WebAudio PeriodicWave and the Harmonic Spectrum visualizer).
 */
export function computeHarmonicAmps(f0, profile, maxFreq = 4800, maxPartials = 48) {
  const safeF0 = clamp(f0, 55, 880);
  const count = Math.min(maxPartials, Math.max(4, Math.floor(maxFreq / safeF0)));
  const amps = new Array(count);
  let peak = 0;
  for (let k = 1; k <= count; k++) {
    const freq = k * safeF0;
    // Gentle glottal spectral tilt (~-3 dB/oct above fundamental) times Lorentzian formants
    const glottalTilt = 1 / Math.pow(k, 0.45);
    const val = formantGain(freq, profile) * glottalTilt;
    amps[k - 1] = val;
    if (val > peak) peak = val;
  }
  if (peak > 0) {
    for (let i = 0; i < count; i++) amps[i] /= peak;
  }
  return amps;
}

/** Derive exact nearest MIDI note name and cents offset from any frequency in Hz. */
export function hzToNoteInfo(hz) {
  const safeHz = clamp(hz, 55, 1760);
  const exactMidi = 69 + 12 * Math.log2(safeHz / 440);
  const midi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - midi) * 100);
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  const note = `${name}${octave}`;
  const isChromatic = Math.abs(cents) <= 6;
  return { midi, note, cents, isChromatic };
}

/** Build a clean copyable VocalScore event JSON snippet synced to live instrument state. */
export function buildScoreEventJson(state) {
  const noteInfo = hzToNoteInfo(state.f0);
  const payload = {
    preset: state.presetId,
    midi: noteInfo.midi,
    note: noteInfo.note,
    timbreWeights: state.weights,
    breathiness: Number((state.breathiness / 100).toFixed(2)),
    vibrato: {
      rateHz: Number(state.vibRate.toFixed(1)),
      depthCents: Math.round(state.vibDepth),
      onsetSec: 0.15,
    },
  };
  return JSON.stringify(payload);
}
