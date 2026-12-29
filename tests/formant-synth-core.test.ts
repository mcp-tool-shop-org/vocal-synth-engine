import { describe, it, expect } from 'vitest';
import {
  getPresetById,
  getVowelById,
  padNormToBaseFormants,
  baseFormantsToPadNorm,
  computeTimbreWeights,
  nearestVowel,
  resolveFormantProfile,
  formantGain,
  computeHarmonicAmps,
  hzToNoteInfo,
  buildScoreEventJson,
} from '../site/src/lib/formant-synth-core.mjs';

describe('formant-synth-core', () => {
  it('round-trips pad normalized coordinates and Peterson & Barney vowel landmarks', () => {
    const ah = getVowelById('AA');
    const norm = baseFormantsToPadNorm(ah.f1, ah.f2);
    const back = padNormToBaseFormants(norm.normX, norm.normY);
    expect(back.f1).toBe(ah.f1);
    expect(back.f2).toBe(ah.f2);
    expect(nearestVowel(ah.f1, ah.f2).id).toBe('AA');
    expect(nearestVowel(270, 2290).id).toBe('IY');
    expect(nearestVowel(300, 870).id).toBe('UW');
  });

  it('computes normalized barycentric AH/EE/OO weights summing to 1.0', () => {
    for (const [f1, f2, expectedTop] of [
      [730, 1090, 'AH'],
      [270, 2290, 'EE'],
      [300, 870, 'OO'],
      [500, 1450, null],
    ] as const) {
      const w = computeTimbreWeights(f1, f2);
      expect(w.AH + w.EE + w.OO).toBeCloseTo(1, 2);
      expect(w.AH).toBeGreaterThanOrEqual(0);
      expect(w.EE).toBeGreaterThanOrEqual(0);
      expect(w.OO).toBeGreaterThanOrEqual(0);
      if (expectedTop) {
        expect(w[expectedTop]).toBeGreaterThan(0.95);
      }
    }
  });

  it('scales vocal-tract formants per preset and peaks Lorentzian gain at formant centers', () => {
    const bass = getPresetById('kokoro-am-onyx');
    const soprano = getPresetById('kokoro-af-heart');
    const profBass = resolveFormantProfile(730, 1090, bass);
    const profSop = resolveFormantProfile(730, 1090, soprano);
    expect(profSop.freqs[0]).toBeGreaterThan(profBass.freqs[0]);
    expect(profSop.freqs[1]).toBeGreaterThan(profBass.freqs[1]);

    const peakF1 = formantGain(profBass.freqs[0], profBass);
    const valley = formantGain(profBass.freqs[0] + 1500, profBass);
    expect(peakF1).toBeGreaterThan(valley);

    const amps = computeHarmonicAmps(220, profBass);
    expect(amps.length).toBeGreaterThan(10);
    expect(Math.max(...amps)).toBeCloseTo(1, 5);
  });

  it('derives accurate chromatic note info and valid VocalScore JSON', () => {
    expect(hzToNoteInfo(220)).toMatchObject({ midi: 57, note: 'A3', isChromatic: true });
    expect(hzToNoteInfo(329.63)).toMatchObject({ midi: 64, note: 'E4', isChromatic: true });
    expect(hzToNoteInfo(138.59)).toMatchObject({ midi: 49, note: 'C#3', isChromatic: true });
    expect(hzToNoteInfo(226).isChromatic).toBe(false);

    const json = buildScoreEventJson({
      presetId: 'kokoro-af-heart',
      f0: 329.63,
      weights: { AH: 0.7, EE: 0.2, OO: 0.1 },
      breathiness: 14,
      vibRate: 6.0,
      vibDepth: 24,
    });
    const parsed = JSON.parse(json);
    expect(parsed.preset).toBe('kokoro-af-heart');
    expect(parsed.midi).toBe(64);
    expect(parsed.note).toBe('E4');
    expect(parsed.breathiness).toBe(0.14);
    expect(parsed.vibrato.depthCents).toBe(24);
  });
});
