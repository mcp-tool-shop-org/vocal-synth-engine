export declare const PAD_F1_MIN: number;
export declare const PAD_F1_MAX: number;
export declare const PAD_F2_MAX: number;
export declare const PAD_F2_MIN: number;

export interface VowelLandmark {
  id: string;
  ipa: string;
  label: string;
  example: string;
  f1: number;
  f2: number;
  f3: number;
  f4: number;
  bws: number[];
  amps: number[];
}

export interface VoiceCharacterPreset {
  id: string;
  name: string;
  register: string;
  tractScale: number;
  brightness: number;
  defaultHz: number;
  defaultVibRate: number;
  defaultVibDepth: number;
  defaultBreath: number;
}

export interface KeyboardNote {
  note: string;
  midi: number;
  hz: number;
  sharp: boolean;
}

export interface TimbreWeights {
  AH: number;
  EE: number;
  OO: number;
}

export interface FormantProfile {
  freqs: number[];
  bws: number[];
  amps: number[];
  weights: TimbreWeights;
}

export interface NoteInfo {
  midi: number;
  note: string;
  cents: number;
  isChromatic: boolean;
}

export declare const VOWEL_LANDMARKS: VowelLandmark[];
export declare const QUICK_VOWEL_IDS: string[];
export declare const VOICE_PRESETS: VoiceCharacterPreset[];
export declare const KEYBOARD_NOTES: KeyboardNote[];

export declare function clamp(val: number, lo: number, hi: number): number;
export declare function getPresetById(id: string): VoiceCharacterPreset;
export declare function getVowelById(id: string): VowelLandmark;
export declare function padNormToBaseFormants(normX: number, normY: number): { f1: number; f2: number };
export declare function baseFormantsToPadNorm(f1: number, f2: number): { normX: number; normY: number };
export declare function computeTimbreWeights(baseF1: number, baseF2: number): TimbreWeights;
export declare function nearestVowel(baseF1: number, baseF2: number): VowelLandmark;
export declare function resolveFormantProfile(baseF1: number, baseF2: number, preset: VoiceCharacterPreset): FormantProfile;
export declare function formantGain(freqHz: number, profile: FormantProfile): number;
export declare function computeHarmonicAmps(f0: number, profile: FormantProfile, maxFreq?: number, maxPartials?: number): number[];
export declare function hzToNoteInfo(hz: number): NoteInfo;
export declare function buildScoreEventJson(state: {
  presetId: string;
  f0: number;
  weights: TimbreWeights;
  breathiness: number;
  vibRate: number;
  vibDepth: number;
}): string;
