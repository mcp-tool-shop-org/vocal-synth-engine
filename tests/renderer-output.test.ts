import { afterEach, describe, expect, it, vi } from 'vitest';
import wavefile from 'wavefile';
import { runCli } from '../src/cli/_runner.js';
import { encodeFloatWav, normalizeAndMeasure, wavOptions } from '../src/dsp/wav.js';
import { LiveSynthEngine } from '../src/engine/LiveSynthEngine.js';
import { MonophonicRenderer } from '../src/engine/renderer.js';
import { StreamingVocalSynthEngine } from '../src/engine/StreamingVocalSynthEngine.js';
import type { LoadedVoicePreset } from '../src/preset/schema.js';
import { RenderQueue } from '../src/server/services/renderQueue.js';
import { renderScoreToWav } from '../src/server/services/renderScoreToWav.js';

// A single harmonic with a flat envelope, no breath noise or voice assets.
const tone = {
  name: 'tone', kind: 'test',
  harmonicsMag: Float32Array.of(1),
  freqHz: Float32Array.of(0, 48000),
  envelopeDb: Float32Array.of(0, 0),
  noiseDb: Float32Array.of(0, 0),
  defaults: { breathiness: 0, hnrDb: 0, vibrato: { rateHz: 0, depthCents: 0, onsetMs: 0 } },
};
const preset: LoadedVoicePreset = {
  manifest: { sampleRateHz: 48000 } as LoadedVoicePreset['manifest'],
  timbres: { tone },
};
vi.mock('../src/preset/loader.js', () => ({ loadVoicePreset: async () => preset }));
vi.mock('../src/cli/_runner.js', async importOriginal => ({
  ...await importOriginal<typeof import('../src/cli/_runner.js')>(),
  runCli: vi.fn((_name: string, main: () => Promise<void>) => main()),
}));
const writeWav = vi.fn();
vi.mock('node:fs/promises', async importOriginal => ({
  ...await importOriginal<typeof import('node:fs/promises')>(),
  readFile: async () => JSON.stringify({ ...score, notes: [{ ...note, pan: -1 }] }),
  writeFile: (...args: unknown[]) => writeWav(...args),
}));
vi.mock('node:fs', async importOriginal => {
  const fs = await importOriginal<typeof import('node:fs')>();
  return {
    ...fs,
    existsSync: (path: string) => /synthetic-tone[/\\]voicepreset\.json$/.test(path) || fs.existsSync(path),
  };
});
afterEach(() => vi.restoreAllMocks());

const note = { id: 'pulse', midi: 69, startSec: 0, durationSec: 0.15, velocity: 1 };
const score = { bpm: 120, notes: [note] };
const config = {
  sampleRateHz: 48000, blockSize: 256, maxPolyphony: 1, rngSeed: 17,
  defaultTimbre: 'tone', deterministic: 'exact' as const, presetPath: 'unused',
};

function risingCrossings(samples: Float32Array) {
  let count = 0;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1] <= 0 && samples[i] > 0) count++;
  }
  return count;
}

describe('output clock', () => {
  it.each([24000, 44100, 48000, 96000])('keeps 440 Hz on both engines at %i Hz', sampleRateHz => {
    const frames = sampleRateHz / 10;
    const cfg = { ...config, sampleRateHz, blockSize: frames };
    const stream = new StreamingVocalSynthEngine(cfg, preset, score);
    const live = new LiveSynthEngine(cfg, preset);
    live.play();
    live.noteOn({ noteId: note.id, midi: note.midi, velocity: 1, breathiness: 0 });
    for (const samples of [stream.render(frames), live.render()]) {
      expect(samples).toHaveLength(frames);
      expect(Math.abs(risingCrossings(samples) - 44)).toBeLessThanOrEqual(1);
    }
    expect(stream.getCurrentTime()).toBeCloseTo(0.1);
    expect(live.currentTimeSec).toBeCloseTo(0.1);
    expect(preset.manifest.sampleRateHz).toBe(48000);
  });

  it.each([24000, 48000, 96000])('preserves 10 ms smoothing and the 4.8 kHz profile at %i Hz', sampleRateHz => {
    const frames = sampleRateHz / 100;
    const spy = vi.spyOn(MonophonicRenderer.prototype, 'renderBlock').mockImplementation(() => {});
    const stream = new StreamingVocalSynthEngine(
      { ...config, sampleRateHz, blockSize: frames },
      { ...preset, timbres: { tone, other: tone } },
      {
        ...score,
        lanes: { timbreMorph: { other: [{ tSec: 0, value: 1 }] } },
        phonemes: [{ tSec: 0, durSec: 0.1, kind: 'consonant', phoneme: 'HH' }],
      },
    );
    stream.render(frames);
    const [params] = spy.mock.calls[0];
    const expected = (1 - 0.002) ** 480;
    expect(params.timbreWeights.tone[frames - 1]).toBeCloseTo(expected, 6);
    expect(params.harmonicGain[frames - 1]).toBeCloseTo(expected, 6);
    expect(params.consonantHpfCutoff[frames - 1] * sampleRateHz).toBeCloseTo(4800, 2);
  });

  it('uses the preset rate for direct renderer callers and keeps the noise gamma argument', () => {
    const ones = new Float32Array(480).fill(1);
    const zeros = new Float32Array(480);
    const params = {
      f0Hz: new Float32Array(480).fill(500), amp: ones, timbreWeights: { tone: ones },
      breathiness: zeros, harmonicGain: ones, consonantAmp: zeros, consonantHpfCutoff: zeros,
    };
    const original = new Float32Array(480);
    const explicit = new Float32Array(480);
    new MonophonicRenderer(preset, 17, 1.2).renderBlock(params, original);
    new MonophonicRenderer(preset, 17, 1.2, 48000).renderBlock(params, explicit);
    expect(original).toEqual(explicit);
    expect(original[23]).toBeCloseTo(1, 4);
    expect(() => new MonophonicRenderer(preset, 17, 1.2, 0)).toThrow(/sampleRateHz/);
  });
});

describe('frame and channel layout', () => {
  it('keeps hard-left samples on the left when a note releases inside a grown block', () => {
    const stream = new StreamingVocalSynthEngine(
      { ...config, channels: 2, sampleRateHz: 24000 }, preset,
      { ...score, notes: [{ ...note, pan: -1, durationSec: 0.04 }] },
    );
    const block = stream.render(3840);
    expect(block).toHaveLength(7680);
    expect(block.some((value, i) => i % 2 === 0 && Math.abs(value) > 0.1)).toBe(true);
    expect(block.every((value, i) => i % 2 === 0 || value === 0)).toBe(true);
    expect(stream.getTelemetryAndReset().samplesRendered).toBe(3840);
  });

  it('normalizes the final channel too and reports the click in frames', () => {
    const samples = Float32Array.of(1, -1, 1, -1, 1, 2);
    const stats = normalizeAndMeasure(samples, 2);
    expect([...samples]).toEqual([0.5, -0.5, 0.5, -0.5, 0.5, 1]);
    expect(stats.peakDbfs).toBeCloseTo(6.0206);
    expect(stats.maxAbsDelta).toBe(1.5);
    expect(stats.maxDeltaIndex).toBe(2);
    expect(normalizeAndMeasure(Float32Array.of(1, -1, 1, -1), 2).maxAbsDelta).toBe(0);
  });

  it.each([1, 2] as const)('writes IEEE float WAV with three frames and %i channel(s)', channels => {
    const samples = Float32Array.of(1, -1, 0.5, -0.5, 0, 0.25).subarray(0, 3 * channels);
    const bytes = encodeFloatWav(samples, 44100, channels);
    const wav = new wavefile.WaveFile(bytes);
    expect(bytes.readUInt32LE(4)).toBe(bytes.length - 8);
    expect(wav.fmt).toMatchObject({
      audioFormat: 3, bitsPerSample: 32, sampleRate: 44100, numChannels: channels,
      byteRate: 44100 * channels * 4, blockAlign: 4 * channels, chunkSize: 18, cbSize: 0,
    });
    expect(wav.fact).toMatchObject({ chunkId: 'fact', chunkSize: 4, dwSampleLength: 3 });
    expect(wav.getTag('ISFT')).toBe('vocal-synth-engine');
    expect(wav.getSamples(true, Float32Array)).toEqual(samples);
  });

  it('rejects incomplete stereo frames and invalid overrides', () => {
    expect(() => encodeFloatWav(Float32Array.of(1), 44100, 2)).toThrow(/frames/);
    expect(() => encodeFloatWav(Float32Array.of(1), 0, 1)).toThrow(/sample rate/);
    expect(wavOptions.safeParse({ sampleRateHz: 44100.5 }).success).toBe(false);
    expect(wavOptions.safeParse({ channels: 3 }).success).toBe(false);
  });

  it('keeps the partial last block in CLI stereo output', async () => {
    const argv = process.argv;
    try {
      vi.spyOn(console, 'log').mockImplementation(() => {});
      process.argv = ['node', 'play-score', 'unused', 'test.json', 'test.wav', '--sample-rate=24000', '--channels=2'];
      await import('../src/cli/play-score.js');
      await vi.mocked(runCli).mock.results[0].value;
      const wav = new wavefile.WaveFile(writeWav.mock.calls[0][1]);
      expect(wav.fmt).toMatchObject({ numChannels: 2, sampleRate: 24000 });
      expect(wav.fact).toMatchObject({ dwSampleLength: 8400 });
      const pcm = wav.getSamples(true, Float32Array) as unknown as Float32Array;
      expect(pcm).toHaveLength(16800);
      expect(pcm.every((s, i) => i % 2 === 0 || s === 0)).toBe(true);
      expect(pcm.subarray(9600, 9856).some(s => Math.abs(s) > 0.1)).toBe(true);
    } finally {
      process.argv = argv;
    }
  });

  it('preserves default mono and matches queued stereo across block boundaries', async () => {
    const base = { presetId: 'synthetic-tone', blockSize: 128, maxPolyphony: 1 };
    const mono = await renderScoreToWav({ score, config: base });
    const explicit = await renderScoreToWav({ score, config: { ...base, channels: 1, sampleRateHz: 48000 } });
    expect(mono.wavBytes.equals(explicit.wavBytes)).toBe(true);
    expect(new wavefile.WaveFile(mono.wavBytes).fmt).toMatchObject({ numChannels: 1, sampleRate: 48000 });

    const request = {
      score: { ...score, notes: [{ ...note, pan: -1 }] },
      config: { ...base, channels: 2, sampleRateHz: 24000 },
    };
    const direct = await renderScoreToWav(request);
    const queued = await new RenderQueue().submit(request).promise;
    const frames = Math.ceil(0.45 * 24000 / 128) * 128;
    const wav = new wavefile.WaveFile(direct.wavBytes);
    expect(wav.fmt).toMatchObject({ numChannels: 2, sampleRate: 24000 });
    expect(wav.fact).toMatchObject({ dwSampleLength: frames });
    const pcm = wav.getSamples(true, Float32Array) as unknown as Float32Array;
    expect(pcm).toHaveLength(2 * frames);
    expect(pcm.every((s, i) => i % 2 === 0 || s === 0)).toBe(true);
    // The release still has energy well past half of the active span.
    expect(pcm.subarray(2 * 4800, 2 * 4928).some(s => Math.abs(s) > 0.1)).toBe(true);
    expect(queued.wavBytes.equals(direct.wavBytes)).toBe(true);
    for (const result of [direct, queued]) {
      expect(result.durationSec).toBe(frames / 24000);
      expect(result.telemetry.totalSamples).toBe(frames);
      expect(result.telemetry.blocksRendered).toBe(frames / 128);
      expect(result.telemetry.maxDeltaTimeSec).toBe(result.telemetry.maxDeltaIndex / 24000);
    }
  });
});
