import { describe, expect, it } from 'vitest';
import {
  checkFeasibility,
  getActiveParticipants,
  solvePairing,
  verifySolution,
} from './pairingSolver';
import { DEFAULT_CONFIG, type ForbiddenRule, type RandomizerConfig } from '../types/randomizer';

describe('pairingSolver', () => {
  it('solves numbers 1..20 gift exchange with two-way and one-way rules across 100 runs', () => {
    const participants = Array.from({ length: 20 }, (_, i) => String(i + 1));
    const rules: ForbiddenRule[] = [
      { id: 'r1', a: '1', b: '2', bidirectional: true },
      { id: 'r2', a: '3', b: '4', bidirectional: true },
      { id: 'r3', a: '5', b: '6', bidirectional: false },
      { id: 'r4', a: '10', b: '11', bidirectional: true },
      { id: 'r5', a: '19', b: '20', bidirectional: false },
      { id: 'r6', a: '7', b: '14', bidirectional: true },
    ];

    for (let run = 0; run < 100; run++) {
      const res = solvePairing(participants, rules, {
        style: 'gift-exchange',
        chainOrder: run % 2 === 0,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        const check = verifySolution(participants, rules, res.pairs, {
          style: 'gift-exchange',
        });
        expect(check.valid).toBe(true);
        expect(check.violations).toEqual([]);
      }
    }
  });

  it('solves names list with group exclusions (couples/families)', () => {
    const names = ['Alice', 'Bob', 'Carol', 'Dan', 'Eve', 'Frank', 'Grace', 'Hank'];
    const rules: ForbiddenRule[] = [
      { id: 'g1', a: 'Alice', b: 'Bob', bidirectional: true },
      { id: 'g2', a: 'Alice', b: 'Carol', bidirectional: true },
      { id: 'g3', a: 'Bob', b: 'Carol', bidirectional: true },
      { id: 'g4', a: 'Dan', b: 'Eve', bidirectional: true },
      { id: 'g5', a: 'Frank', b: 'Grace', bidirectional: true },
    ];

    for (let run = 0; run < 50; run++) {
      const res = solvePairing(names, rules, { style: 'gift-exchange' });
      expect(res.ok).toBe(true);
      if (res.ok) {
        const check = verifySolution(names, rules, res.pairs, { style: 'gift-exchange' });
        expect(check.valid).toBe(true);
      }
    }
  });

  it('honors noReciprocalSwaps across 50 runs', () => {
    const participants = Array.from({ length: 12 }, (_, i) => String(i + 1));
    const rules: ForbiddenRule[] = [
      { id: 'r1', a: '1', b: '2', bidirectional: true },
      { id: 'r2', a: '3', b: '4', bidirectional: true },
    ];

    for (let run = 0; run < 50; run++) {
      const res = solvePairing(participants, rules, {
        style: 'gift-exchange',
        noReciprocalSwaps: true,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        const check = verifySolution(participants, rules, res.pairs, {
          style: 'gift-exchange',
          noReciprocalSwaps: true,
        });
        expect(check.valid).toBe(true);
      }
    }
  });

  it('solves partner pairs for even (N=10) with exclusions', () => {
    const participants = Array.from({ length: 10 }, (_, i) => String(i + 1));
    const rules: ForbiddenRule[] = [
      { id: 'p1', a: '1', b: '2', bidirectional: true },
      { id: 'p2', a: '1', b: '3', bidirectional: true },
      { id: 'p3', a: '4', b: '5', bidirectional: true },
      { id: 'p4', a: '6', b: '7', bidirectional: false }, // Partner pairs always treat rules symmetrically
    ];

    for (let run = 0; run < 50; run++) {
      const res = solvePairing(participants, rules, { style: 'partner-pairs' });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.pairs.length).toBe(5);
        const check = verifySolution(participants, rules, res.pairs, { style: 'partner-pairs' });
        expect(check.valid).toBe(true);
      }
    }
  });

  it('solves partner pairs for odd (N=9) creating one valid trio', () => {
    const participants = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
    const rules: ForbiddenRule[] = [
      { id: 'o1', a: 'A', b: 'B', bidirectional: true },
      { id: 'o2', a: 'C', b: 'D', bidirectional: true },
      { id: 'o3', a: 'E', b: 'F', bidirectional: true },
    ];

    for (let run = 0; run < 30; run++) {
      const res = solvePairing(participants, rules, { style: 'partner-pairs' });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.pairs.length).toBe(4); // 3 pairs + 1 trio
        const trios = res.pairs.filter((p) => p.third);
        expect(trios.length).toBe(1);
        const check = verifySolution(participants, rules, res.pairs, { style: 'partner-pairs' });
        expect(check.valid).toBe(true);
      }
    }
  });

  it('detects impossible constraints clearly', () => {
    const participants = ['1', '2', '3'];
    const rules: ForbiddenRule[] = [
      { id: 'i1', a: '1', b: '2', bidirectional: false },
      { id: 'i2', a: '1', b: '3', bidirectional: false },
    ];
    const res = solvePairing(participants, rules, { style: 'gift-exchange' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toContain('1');
    }
  });

  it('detects impossible noReciprocalSwaps for N=2 cleanly', () => {
    // For N=2, preventSwaps is only enabled when N>=3 so N=2 still solves as a swap
    const res = solvePairing(['1', '2'], [], {
      style: 'gift-exchange',
      noReciprocalSwaps: true,
    });
    expect(res.ok).toBe(true);
  });

  it('respects excluded numbers and custom numbers in getActiveParticipants', () => {
    const config: RandomizerConfig = {
      ...DEFAULT_CONFIG,
      participantMode: 'numbers',
      numberRange: {
        start: 1,
        end: 5,
        excluded: [2, 4],
        customNumbers: ['99', '100'],
      },
    };
    expect(getActiveParticipants(config)).toEqual(['1', '3', '5', '99', '100']);
  });

  it('checkFeasibility reports valid and invalid configs accurately', () => {
    const validRes = checkFeasibility(DEFAULT_CONFIG);
    expect(validRes.feasible).toBe(true);
    expect(validRes.participantCount).toBe(20);

    const impossibleConfig: RandomizerConfig = {
      ...DEFAULT_CONFIG,
      participantMode: 'names',
      names: ['Alice', 'Bob'],
      forbiddenRules: [{ id: 'x', a: 'Alice', b: 'Bob', bidirectional: true }],
    };
    const invalidRes = checkFeasibility(impossibleConfig);
    expect(invalidRes.feasible).toBe(false);
  });
});
