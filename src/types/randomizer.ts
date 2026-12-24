export type ParticipantMode = 'numbers' | 'names';
export type PairingStyle = 'gift-exchange' | 'partner-pairs';
export type RevealMode = 'one-by-one' | 'all-at-once';

export interface ForbiddenRule {
  id: string;
  a: string;
  b: string;
  bidirectional: boolean;
}

export interface PairResult {
  from: string;
  to: string;
  third?: string;
}

export interface NumberRangeConfig {
  start: number;
  end: number;
  excluded: number[];
  customNumbers: string[];
}

export interface RandomizerConfig {
  eventTitle: string;
  eventSubtitle: string;
  participantMode: ParticipantMode;
  numberRange: NumberRangeConfig;
  names: string[];
  pairingStyle: PairingStyle;
  noReciprocalSwaps: boolean;
  chainOrder: boolean;
  forbiddenRules: ForbiddenRule[];
  soundEnabled: boolean;
}

export const SAMPLE_NAMES: string[] = [
  'Grace',
  'Noah',
  'Hannah',
  'David',
  'Sarah',
  'Daniel',
  'Joy',
  'Joshua',
  'Ruth',
  'Samuel',
];

export const DEFAULT_CONFIG: RandomizerConfig = {
  eventTitle: 'Cornerstone Christmas Randomizer',
  eventSubtitle: 'Student Centre Holiday Gift Exchange',
  participantMode: 'numbers',
  numberRange: {
    start: 1,
    end: 20,
    excluded: [],
    customNumbers: [],
  },
  names: SAMPLE_NAMES,
  pairingStyle: 'gift-exchange',
  noReciprocalSwaps: false,
  chainOrder: true,
  forbiddenRules: [],
  soundEnabled: true,
};
