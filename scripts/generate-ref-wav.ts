import wavefile from 'wavefile';
import { writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { xorshift32 } from '../src/engine/curves.js';

export const DEFAULT_REF_WAV_SEED = 0x56534501;

export interface RefAhOptions {
  sampleRate?: number;
  durationSec?: number;
  f0?: number;
  seed?: number;
}

/**
 * Generate a deterministic, peak-normalized reference AH vowel buffer.
 * Uses seeded xorshift32 noise so repeated runs
 * produce byte-identical reference audio.
 */
export function generateRefAhSamples(options: RefAhOptions = {}): Float32Array {
  const sampleRate = options.sampleRate ?? 48000;
  const durationSec = options.durationSec ?? 2;
  const f0 = options.f0 ?? 220.0; // A3
  const rngState = { seed: options.seed ?? DEFAULT_REF_WAV_SEED };
  const numSamples = Math.round(sampleRate * durationSec);

  const buffer = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    // Add harmonics with a simple formant-like envelope
    for (let k = 1; k <= 20; k++) {
      const freq = k * f0;
      // Simple formant around 800 Hz
      const formantGain = Math.exp(-Math.pow(freq - 800, 2) / 200000);
      const baseGain = 1.0 / k;
      sample += (baseGain + formantGain * 2) * Math.sin(2 * Math.PI * freq * t);
    }

    // Add deterministic seeded breath noise
    sample += (xorshift32(rngState) * 2 - 1) * 0.05;

    buffer[i] = sample;
  }

  // Normalize
  let maxVal = 0;
  for (let i = 0; i < numSamples; i++) {
    if (Math.abs(buffer[i]) > maxVal) maxVal = Math.abs(buffer[i]);
  }
  if (maxVal > 0) {
    for (let i = 0; i < numSamples; i++) buffer[i] /= maxVal;
  }

  return buffer;
}

async function main() {
  const sampleRate = 48000;
  const buffer = generateRefAhSamples({ sampleRate, durationSec: 2, f0: 220.0 });

  const wav = new wavefile.WaveFile();
  wav.fromScratch(1, sampleRate, '32f', buffer);

  await mkdir('ref', { recursive: true });
  await writeFile(join('ref', 'ah_sustain.wav'), wav.toBuffer());
  console.log('Generated ref/ah_sustain.wav');
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch(console.error);
}
