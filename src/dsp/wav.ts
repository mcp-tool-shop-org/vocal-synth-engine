import wavefile from 'wavefile';
import { z } from 'zod';

/** Bound explicit output overrides before sizing any render buffers. */
export const wavOptions = z.object({
  sampleRateHz: z.number().int().min(8000).max(192000).optional(),
  channels: z.union([z.literal(1), z.literal(2)]).optional(),
});

/** Reject NaN / ±Infinity samples before normalization or IEEE-float WAV encoding. */
function assertFiniteSamples(samples: Float32Array): void {
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) {
      throw new RangeError(`WAV audio buffer contains non-finite sample at index ${i}`);
    }
  }
}

/** Preserve channel balance with one gain. Compare consecutive frames on
 * each channel so a panned signal does not register as a click. */
export function normalizeAndMeasure(samples: Float32Array, channels: 1 | 2) {
  assertFiniteSamples(samples);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  if (peak > 0) {
    for (let i = 0; i < samples.length; i++) samples[i] /= peak;
  }
  let maxAbsDelta = 0;
  let maxDeltaIndex = 0;
  for (let i = channels; i < samples.length; i++) {
    const delta = Math.abs(samples[i] - samples[i - channels]);
    if (delta > maxAbsDelta) {
      maxAbsDelta = delta;
      maxDeltaIndex = Math.floor(i / channels);
    }
  }
  return { peakDbfs: peak > 0 ? 20 * Math.log10(peak) : -Infinity, maxAbsDelta, maxDeltaIndex };
}

/** Encode interleaved IEEE float PCM. Mono sources must pass 1 explicitly. */
export function encodeFloatWav(samples: Float32Array, sampleRateHz: number, channels: 1 | 2): Buffer {
  if ((channels !== 1 && channels !== 2) || samples.length % channels !== 0) {
    throw new RangeError('WAV requires complete mono or stereo frames');
  }
  if (!Number.isInteger(sampleRateHz) || sampleRateHz <= 0 || sampleRateHz * channels * 4 > 0xffffffff) {
    throw new RangeError('Invalid WAV sample rate');
  }
  assertFiniteSamples(samples);
  const wav = new wavefile.WaveFile();
  wav.fromScratch(channels, sampleRateHz, '32f', samples);
  // wavefile defaults to a 16-byte PCM fmt chunk and omits fact for float.
  Object.assign(wav.fmt, { chunkSize: 18, cbSize: 0 });
  wav.fact = { chunkId: 'fact', chunkSize: 4, dwSampleLength: samples.length / channels };
  wav.setTag('ISFT', 'vocal-synth-engine');
  const bytes = wav.toBuffer();
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
