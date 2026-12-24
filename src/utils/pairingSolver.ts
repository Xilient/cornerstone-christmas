import type { ForbiddenRule, PairResult, PairingStyle, RandomizerConfig } from '../types/randomizer';

export interface SolveOptions {
  style: PairingStyle;
  noReciprocalSwaps?: boolean;
  chainOrder?: boolean;
}

export type SolveResult =
  | { ok: true; pairs: PairResult[] }
  | { ok: false; reason: string };

const MAX_STEPS = 150_000;

/**
 * Cryptographically strong Fisher-Yates shuffle.
 */
export function cryptoShuffle<T>(input: readonly T[]): T[] {
  const arr = [...input];
  const n = arr.length;
  if (n <= 1) return arr;

  const buf = new Uint32Array(n);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < n; i++) {
      buf[i] = Math.floor(Math.random() * 0x100000000);
    }
  }

  for (let i = n - 1; i > 0; i--) {
    const j = buf[i] % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Normalize participant labels for consistent matching.
 */
export function normalizeLabel(label: string): string {
  return label.trim();
}

/**
 * Return the active, deduplicated participant list for the current mode.
 */
export function getActiveParticipants(config: RandomizerConfig): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (raw: string) => {
    const clean = normalizeLabel(raw);
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    result.push(clean);
  };

  if (config.participantMode === 'numbers') {
    const start = Math.floor(Math.min(config.numberRange.start, config.numberRange.end));
    const end = Math.floor(Math.max(config.numberRange.start, config.numberRange.end));
    const excludedSet = new Set(config.numberRange.excluded.map((n) => String(n)));

    if (end - start <= 500) {
      for (let i = start; i <= end; i++) {
        const s = String(i);
        if (!excludedSet.has(s)) {
          pushUnique(s);
        }
      }
    }

    for (const custom of config.numberRange.customNumbers ?? []) {
      const s = normalizeLabel(custom);
      if (s && !excludedSet.has(s)) {
        pushUnique(s);
      }
    }
  } else {
    for (const name of config.names) {
      pushUnique(name);
    }
  }

  return result;
}

/**
 * Build a directed blocked lookup map (giver -> Set of forbidden receivers).
 */
function buildBlockedMap(
  participants: string[],
  rules: ForbiddenRule[],
  symmetric: boolean
): Map<string, Set<string>> {
  const memberSet = new Set(participants);
  const blocked = new Map<string, Set<string>>();

  for (const p of participants) {
    blocked.set(p, new Set([p])); // Self-pairing always forbidden
  }

  for (const rule of rules) {
    const a = normalizeLabel(rule.a);
    const b = normalizeLabel(rule.b);
    if (!memberSet.has(a) || !memberSet.has(b) || a === b) continue;

    blocked.get(a)!.add(b);
    if (symmetric || rule.bidirectional) {
      blocked.get(b)!.add(a);
    }
  }

  return blocked;
}

/**
 * Order gift exchange pairs either by walking cycles ("chain order")
 * so the receiver becomes the next giver, or randomly shuffled.
 */
function orderGiftExchangePairs(
  assignment: Map<string, string>,
  chainOrder: boolean
): PairResult[] {
  const allGivers = cryptoShuffle(Array.from(assignment.keys()));
  if (!chainOrder) {
    return allGivers.map((from) => ({ from, to: assignment.get(from)! }));
  }

  const visited = new Set<string>();
  const ordered: PairResult[] = [];

  for (const start of allGivers) {
    if (visited.has(start)) continue;
    let current = start;
    while (!visited.has(current)) {
      visited.add(current);
      const next = assignment.get(current)!;
      ordered.push({ from: current, to: next });
      current = next;
    }
  }

  return ordered;
}

function solveGiftExchange(
  participants: string[],
  rules: ForbiddenRule[],
  noReciprocalSwaps: boolean,
  chainOrder: boolean
): SolveResult {
  const n = participants.length;
  if (n < 2) {
    return { ok: false, reason: 'Add at least 2 participants to create a gift exchange.' };
  }

  const preventSwaps = Boolean(noReciprocalSwaps && n >= 3);
  const blocked = buildBlockedMap(participants, rules, false);

  // Quick degree check
  for (const p of participants) {
    const allowedCount = n - blocked.get(p)!.size;
    if (allowedCount <= 0) {
      return {
        ok: false,
        reason: `"${p}" has no valid recipient left after applying the cannot-pair rules.`,
      };
    }
  }

  const assigned = new Map<string, string>();
  const takenReceivers = new Set<string>();
  let steps = 0;
  let stepLimitHit = false;

  // Map index for speed and deterministic shuffled candidates
  const candidateOrder = new Map<string, string[]>();
  for (const p of participants) {
    const allowed = participants.filter((q) => !blocked.get(p)!.has(q));
    candidateOrder.set(p, cryptoShuffle(allowed));
  }

  const getValidOptions = (giver: string): string[] => {
    const options: string[] = [];
    const base = candidateOrder.get(giver)!;
    for (const receiver of base) {
      if (takenReceivers.has(receiver)) continue;
      if (preventSwaps && assigned.get(receiver) === giver) continue;
      options.push(receiver);
    }
    return options;
  };

  const forwardCheckOk = (): boolean => {
    // Every unassigned giver must still have >= 1 option
    for (const u of participants) {
      if (assigned.has(u)) continue;
      let hasAny = false;
      for (const v of candidateOrder.get(u)!) {
        if (takenReceivers.has(v)) continue;
        if (preventSwaps && assigned.get(v) === u) continue;
        hasAny = true;
        break;
      }
      if (!hasAny) return false;
    }

    // Every untaken receiver must still be reachable by >= 1 unassigned giver
    for (const v of participants) {
      if (takenReceivers.has(v)) continue;
      let reachable = false;
      for (const u of participants) {
        if (assigned.has(u)) continue;
        if (blocked.get(u)!.has(v)) continue;
        if (preventSwaps && assigned.get(v) === u) continue;
        reachable = true;
        break;
      }
      if (!reachable) return false;
    }

    return true;
  };

  const backtrack = (): boolean => {
    if (assigned.size === n) return true;
    steps++;
    if (steps > MAX_STEPS) {
      stepLimitHit = true;
      return false;
    }

    // Minimum Remaining Values (MRV) heuristic with random tie-break
    let chosenGiver: string | null = null;
    let chosenOptions: string[] = [];
    let bestCount = Infinity;

    for (const u of participants) {
      if (assigned.has(u)) continue;
      const opts = getValidOptions(u);
      if (opts.length === 0) return false;
      if (opts.length < bestCount || (opts.length === bestCount && Math.random() < 0.35)) {
        bestCount = opts.length;
        chosenGiver = u;
        chosenOptions = opts;
      }
    }

    if (!chosenGiver) return false;

    for (const receiver of chosenOptions) {
      assigned.set(chosenGiver, receiver);
      takenReceivers.add(receiver);

      if (forwardCheckOk() && backtrack()) {
        return true;
      }

      assigned.delete(chosenGiver);
      takenReceivers.delete(receiver);
      if (stepLimitHit) return false;
    }

    return false;
  };

  const found = backtrack();
  if (!found) {
    if (stepLimitHit) {
      return {
        ok: false,
        reason:
          'Too many conflicting rules to find a valid gift exchange quickly. Try removing a few cannot-pair rules.',
      };
    }
    return {
      ok: false,
      reason: preventSwaps
        ? 'No valid gift exchange exists with these rules and "avoid 2-person swaps" enabled.'
        : 'No valid gift exchange exists with the current cannot-pair rules. Please loosen a rule.',
    };
  }

  return {
    ok: true,
    pairs: orderGiftExchangePairs(assigned, chainOrder),
  };
}

function solveEvenPartnerMatching(
  pool: string[],
  blocked: Map<string, Set<string>>
): { ok: true; pairs: PairResult[] } | { ok: false; stepLimitHit: boolean } {
  const remaining = new Set(pool);
  const pairs: PairResult[] = [];
  let steps = 0;
  let stepLimitHit = false;

  const allowedNeighbors = new Map<string, string[]>();
  for (const p of pool) {
    const allowed = pool.filter((q) => q !== p && !blocked.get(p)!.has(q));
    allowedNeighbors.set(p, cryptoShuffle(allowed));
  }

  const getAvailable = (u: string): string[] => {
    const list: string[] = [];
    for (const v of allowedNeighbors.get(u)!) {
      if (remaining.has(v)) list.push(v);
    }
    return list;
  };

  const backtrack = (): boolean => {
    if (remaining.size === 0) return true;
    steps++;
    if (steps > MAX_STEPS) {
      stepLimitHit = true;
      return false;
    }

    // MRV: pick remaining participant with fewest valid partners
    let chosen: string | null = null;
    let chosenOptions: string[] = [];
    let bestCount = Infinity;

    for (const u of remaining) {
      const opts = getAvailable(u);
      if (opts.length === 0) return false;
      if (opts.length < bestCount || (opts.length === bestCount && Math.random() < 0.35)) {
        bestCount = opts.length;
        chosen = u;
        chosenOptions = opts;
      }
    }

    if (!chosen) return false;

    remaining.delete(chosen);
    for (const partner of chosenOptions) {
      remaining.delete(partner);
      pairs.push({ from: chosen, to: partner });

      if (backtrack()) return true;

      pairs.pop();
      remaining.add(partner);
      if (stepLimitHit) {
        remaining.add(chosen);
        return false;
      }
    }
    remaining.add(chosen);
    return false;
  };

  if (backtrack()) {
    return { ok: true, pairs };
  }
  return { ok: false, stepLimitHit };
}

function solvePartnerPairs(participants: string[], rules: ForbiddenRule[]): SolveResult {
  const n = participants.length;
  if (n < 2) {
    return { ok: false, reason: 'Add at least 2 participants to form partner pairs.' };
  }

  const blocked = buildBlockedMap(participants, rules, true);

  for (const p of participants) {
    if (n - blocked.get(p)!.size <= 0) {
      return {
        ok: false,
        reason: `"${p}" cannot be paired with anyone under the current rules.`,
      };
    }
  }

  if (n % 2 === 0) {
    const res = solveEvenPartnerMatching(participants, blocked);
    if (!res.ok) {
      return {
        ok: false,
        reason: res.stepLimitHit
          ? 'Could not find a valid pairing within the search limit. Try relaxing a few rules.'
          : 'No valid partner pairing exists with the current cannot-pair rules.',
      };
    }
    return { ok: true, pairs: cryptoShuffle(res.pairs) };
  }

  // Odd count (N >= 3): choose one mutually-allowed trio, then pair the remaining even N - 3
  const shuffled = cryptoShuffle(participants);
  for (let i = 0; i < n; i++) {
    const a = shuffled[i];
    const allowedA = cryptoShuffle(shuffled.filter((x) => x !== a && !blocked.get(a)!.has(x)));
    for (let j = 0; j < allowedA.length; j++) {
      const b = allowedA[j];
      for (let k = j + 1; k < allowedA.length; k++) {
        const c = allowedA[k];
        if (blocked.get(b)!.has(c)) continue;

        const rest = participants.filter((x) => x !== a && x !== b && x !== c);
        if (rest.length === 0) {
          return { ok: true, pairs: [{ from: a, to: b, third: c }] };
        }
        const matched = solveEvenPartnerMatching(rest, blocked);
        if (matched.ok) {
          const allPairs = cryptoShuffle([...matched.pairs, { from: a, to: b, third: c }]);
          return { ok: true, pairs: allPairs };
        }
      }
    }
  }

  return {
    ok: false,
    reason:
      'With an odd number of participants, one group of 3 mutually allowed people is needed, but the current rules prevent it.',
  };
}

/**
 * Post-solve safety verification ensuring zero rule violations.
 */
export function verifySolution(
  participants: string[],
  rules: ForbiddenRule[],
  pairs: PairResult[],
  options: SolveOptions
): { valid: boolean; violations: string[] } {
  const violations: string[] = [];
  const memberSet = new Set(participants);

  if (options.style === 'gift-exchange') {
    const blocked = buildBlockedMap(participants, rules, false);
    const seenFrom = new Set<string>();
    const seenTo = new Set<string>();
    const edgeMap = new Map<string, string>();

    for (const pair of pairs) {
      if (!memberSet.has(pair.from) || !memberSet.has(pair.to)) {
        violations.push(`Unknown participant in ${pair.from} -> ${pair.to}`);
      }
      if (pair.from === pair.to) {
        violations.push(`${pair.from} drew themselves`);
      }
      if (seenFrom.has(pair.from)) {
        violations.push(`${pair.from} appears multiple times as giver`);
      }
      if (seenTo.has(pair.to)) {
        violations.push(`${pair.to} appears multiple times as receiver`);
      }
      if (blocked.get(pair.from)?.has(pair.to)) {
        violations.push(`Forbidden pair violated: ${pair.from} -> ${pair.to}`);
      }
      seenFrom.add(pair.from);
      seenTo.add(pair.to);
      edgeMap.set(pair.from, pair.to);
    }

    if (seenFrom.size !== participants.length || seenTo.size !== participants.length) {
      violations.push('Not all participants are included in the draw');
    }

    if (options.noReciprocalSwaps && participants.length >= 3) {
      for (const [u, v] of edgeMap.entries()) {
        if (edgeMap.get(v) === u) {
          violations.push(`Reciprocal 2-person swap detected: ${u} <-> ${v}`);
        }
      }
    }
  } else {
    const blocked = buildBlockedMap(participants, rules, true);
    const seen = new Set<string>();
    let trios = 0;

    for (const pair of pairs) {
      const members = pair.third ? [pair.from, pair.to, pair.third] : [pair.from, pair.to];
      if (pair.third) trios++;

      for (const m of members) {
        if (!memberSet.has(m)) violations.push(`Unknown participant: ${m}`);
        if (seen.has(m)) violations.push(`Duplicate participant in pairs: ${m}`);
        seen.add(m);
      }

      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          if (blocked.get(members[i])?.has(members[j])) {
            violations.push(`Forbidden pair violated: ${members[i]} & ${members[j]}`);
          }
        }
      }
    }

    if (seen.size !== participants.length) {
      violations.push('Not all participants were assigned a partner');
    }
    const expectedTrios = participants.length % 2 === 1 ? 1 : 0;
    if (trios !== expectedTrios) {
      violations.push(`Unexpected number of trios: ${trios} (expected ${expectedTrios})`);
    }
  }

  return { valid: violations.length === 0, violations };
}

/**
 * Main solver entrypoint: solves and self-verifies before returning pairs.
 */
export function solvePairing(
  participants: string[],
  rules: ForbiddenRule[],
  options: SolveOptions
): SolveResult {
  const unique = Array.from(new Set(participants.map(normalizeLabel).filter(Boolean)));
  const rawResult =
    options.style === 'gift-exchange'
      ? solveGiftExchange(
          unique,
          rules,
          Boolean(options.noReciprocalSwaps),
          options.chainOrder ?? true
        )
      : solvePartnerPairs(unique, rules);

  if (!rawResult.ok) return rawResult;

  const check = verifySolution(unique, rules, rawResult.pairs, options);
  if (!check.valid) {
    return {
      ok: false,
      reason: `Internal verification caught an issue: ${check.violations[0]}`,
    };
  }

  return rawResult;
}

/**
 * Live feasibility check used on the Setup page banner.
 */
export function checkFeasibility(config: RandomizerConfig): {
  feasible: boolean;
  participantCount: number;
  activeRuleCount: number;
  message: string;
} {
  const participants = getActiveParticipants(config);
  const memberSet = new Set(participants);
  const activeRuleCount = config.forbiddenRules.filter(
    (r) =>
      memberSet.has(normalizeLabel(r.a)) &&
      memberSet.has(normalizeLabel(r.b)) &&
      normalizeLabel(r.a) !== normalizeLabel(r.b)
  ).length;

  const result = solvePairing(participants, config.forbiddenRules, {
    style: config.pairingStyle,
    noReciprocalSwaps: config.noReciprocalSwaps,
    chainOrder: config.chainOrder,
  });

  if (result.ok) {
    return {
      feasible: true,
      participantCount: participants.length,
      activeRuleCount,
      message:
        activeRuleCount === 0
          ? `Ready! ${participants.length} participants can be paired freely.`
          : `Valid setup! Found a pairing honoring all ${activeRuleCount} active cannot-pair rule${
              activeRuleCount === 1 ? '' : 's'
            }.`,
    };
  }

  return {
    feasible: false,
    participantCount: participants.length,
    activeRuleCount,
    message: result.reason,
  };
}
