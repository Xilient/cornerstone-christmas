import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Ban,
  CheckCircle2,
  Download,
  Hash,
  Link2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_CONFIG,
  SAMPLE_NAMES,
  type ForbiddenRule,
  type PairResult,
  type RandomizerConfig,
} from '../types/randomizer';
import {
  checkFeasibility,
  getActiveParticipants,
  solvePairing,
  verifySolution,
} from '../utils/pairingSolver';
import {
  buildShareUrl,
  createRuleId,
  formatPairLabel,
  sanitizeConfig,
} from '../utils/storage';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SetupPageProps {
  config: RandomizerConfig;
  onChangeConfig: (next: RandomizerConfig) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export function SetupPage({ config, onChangeConfig, onBack, onToast }: SetupPageProps) {
  const participants = useMemo(() => getActiveParticipants(config), [config]);
  const feasibility = useMemo(() => checkFeasibility(config), [config]);

  const [ruleA, setRuleA] = useState<string>('');
  const [ruleB, setRuleB] = useState<string>('');
  const [ruleBidirectional, setRuleBidirectional] = useState<boolean>(true);
  const [groupSelection, setGroupSelection] = useState<Set<string>>(new Set());

  const [customNumInput, setCustomNumInput] = useState('');
  const [singleNameInput, setSingleNameInput] = useState('');
  const [bulkNamesText, setBulkNamesText] = useState(() => config.names.join('\n'));

  const [previewPairs, setPreviewPairs] = useState<PairResult[] | null>(null);
  const [previewStatus, setPreviewStatus] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fmt = (label: string) => formatPairLabel(label, config.participantMode);

  // Full number range chips (so excluded numbers can be toggled back on)
  const rangeNumbers = useMemo(() => {
    const start = Math.floor(Math.min(config.numberRange.start, config.numberRange.end));
    const end = Math.floor(Math.max(config.numberRange.start, config.numberRange.end));
    if (end - start > 100) return [];
    const list: number[] = [];
    for (let i = start; i <= end; i++) list.push(i);
    return list;
  }, [config.numberRange.start, config.numberRange.end]);

  const selectedA = participants.includes(ruleA) ? ruleA : participants[0] ?? '';
  const selectedB =
    participants.includes(ruleB) && ruleB !== selectedA
      ? ruleB
      : participants.find((p) => p !== selectedA) ?? '';

  const update = (patch: Partial<RandomizerConfig>) => {
    onChangeConfig({ ...config, ...patch });
    setPreviewPairs(null);
    setPreviewStatus(null);
    setPreviewError(null);
  };

  const toggleNumberExcluded = (n: number) => {
    const set = new Set(config.numberRange.excluded);
    if (set.has(n)) set.delete(n);
    else set.add(n);
    update({
      numberRange: {
        ...config.numberRange,
        excluded: Array.from(set).sort((a, b) => a - b),
      },
    });
  };

  const addCustomNumber = () => {
    const cleaned = customNumInput.trim();
    if (!cleaned) return;
    if (config.numberRange.customNumbers.includes(cleaned)) {
      onToast(`"${cleaned}" is already in the list.`);
      return;
    }
    update({
      numberRange: {
        ...config.numberRange,
        customNumbers: [...config.numberRange.customNumbers, cleaned],
      },
    });
    setCustomNumInput('');
  };

  const removeCustomNumber = (val: string) => {
    update({
      numberRange: {
        ...config.numberRange,
        customNumbers: config.numberRange.customNumbers.filter((x) => x !== val),
      },
    });
  };

  const applyBulkNames = (text: string) => {
    setBulkNamesText(text);
    const parsed = Array.from(
      new Set(
        text
          .split(/[\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    update({ names: parsed });
  };

  const addSingleName = () => {
    const cleaned = singleNameInput.trim();
    if (!cleaned) return;
    if (config.names.includes(cleaned)) {
      onToast(`"${cleaned}" is already in the list.`);
      return;
    }
    const nextNames = [...config.names, cleaned];
    setBulkNamesText(nextNames.join('\n'));
    update({ names: nextNames });
    setSingleNameInput('');
  };

  const removeName = (name: string) => {
    const nextNames = config.names.filter((n) => n !== name);
    setBulkNamesText(nextNames.join('\n'));
    update({ names: nextNames });
  };

  const ruleExists = (existing: ForbiddenRule[], a: string, b: string, bidir: boolean) => {
    return existing.some(
      (r) =>
        (r.a === a && r.b === b && (r.bidirectional || !bidir)) ||
        (r.a === b && r.b === a && r.bidirectional)
    );
  };

  const handleAddRule = () => {
    if (!selectedA || !selectedB || selectedA === selectedB) {
      onToast('Pick two different participants.');
      return;
    }
    const bidir = config.pairingStyle === 'partner-pairs' ? true : ruleBidirectional;
    if (ruleExists(config.forbiddenRules, selectedA, selectedB, bidir)) {
      onToast('That cannot-pair rule is already added.');
      return;
    }
    const nextRule: ForbiddenRule = {
      id: createRuleId(),
      a: selectedA,
      b: selectedB,
      bidirectional: bidir,
    };
    update({ forbiddenRules: [...config.forbiddenRules, nextRule] });
    onToast(`Added rule: ${fmt(selectedA)} ${bidir ? '✕' : '↛'} ${fmt(selectedB)}`);
  };

  const handleBlockGroup = () => {
    const chosen = Array.from(groupSelection).filter((p) => participants.includes(p));
    if (chosen.length < 2) {
      onToast('Select at least 2 participants to block together.');
      return;
    }
    const additions: ForbiddenRule[] = [];
    const current = [...config.forbiddenRules];
    for (let i = 0; i < chosen.length; i++) {
      for (let j = i + 1; j < chosen.length; j++) {
        const a = chosen[i];
        const b = chosen[j];
        if (!ruleExists(current, a, b, true)) {
          const rule: ForbiddenRule = { id: createRuleId(), a, b, bidirectional: true };
          additions.push(rule);
          current.push(rule);
        }
      }
    }
    if (additions.length === 0) {
      onToast('All pairs in that selection are already blocked.');
      return;
    }
    update({ forbiddenRules: current });
    setGroupSelection(new Set());
    onToast(`Added ${additions.length} group exclusion rule${additions.length === 1 ? '' : 's'}.`);
  };

  const toggleGroupItem = (label: string) => {
    setGroupSelection((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const handleTestDraw = () => {
    const res = solvePairing(participants, config.forbiddenRules, {
      style: config.pairingStyle,
      noReciprocalSwaps: config.noReciprocalSwaps,
      chainOrder: config.chainOrder,
    });
    if (!res.ok) {
      setPreviewPairs(null);
      setPreviewStatus(null);
      setPreviewError(res.reason);
      return;
    }
    const check = verifySolution(participants, config.forbiddenRules, res.pairs, {
      style: config.pairingStyle,
      noReciprocalSwaps: config.noReciprocalSwaps,
    });
    setPreviewError(null);
    setPreviewPairs(res.pairs);
    setPreviewStatus(
      check.valid
        ? `Verified: 0 rule violations across ${res.pairs.length} ${
            config.pairingStyle === 'gift-exchange' ? 'assignments' : 'groups'
          }.`
        : `Warning: ${check.violations[0]}`
    );
  };

  const handleCopyShareLink = async () => {
    const url = buildShareUrl(config, '/');
    try {
      await navigator.clipboard.writeText(url);
      onToast('Shareable link copied! Open it on the party screen to load this setup.');
    } catch {
      onToast('Could not copy automatically. Please check clipboard permissions.');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cornerstone-christmas-setup.json';
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported setup JSON.');
  };

  const handleImportJson = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const sanitized = sanitizeConfig(parsed);
        onChangeConfig(sanitized);
        setBulkNamesText(sanitized.names.join('\n'));
        onToast('Imported setup successfully!');
      } catch {
        onToast('Invalid JSON file. Could not import.');
      }
    };
    reader.readAsText(file);
  };

  const memberSet = useMemo(() => new Set(participants), [participants]);

  return (
    <div className="page-shell setup-shell">
      <nav className="setup-topbar" aria-label="Setup navigation">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={17} aria-hidden="true" />
          Back to Randomizer
        </button>

        <span className="count-badge">
          <ShieldCheck size={14} style={{ marginRight: 6 }} aria-hidden="true" />
          Private Organizer Setup
        </span>
      </nav>

      <header className="setup-header">
        <div>
          <h1>Christmas Randomizer Setup</h1>
          <p>
            Configure participants, pairing style, and secret &ldquo;cannot pair&rdquo; rules. Nothing about your rules is shown on the main screen.
          </p>
        </div>
      </header>

      <main className="setup-grid">
        {/* Live Feasibility Banner */}
        <div
          className={`alert-banner ${feasibility.feasible ? 'ok' : 'error'}`}
          role="status"
          aria-live="polite"
        >
          {feasibility.feasible ? (
            <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          ) : (
            <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          )}
          <div>
            <strong>{feasibility.feasible ? 'Setup Valid' : 'Rule Conflict Detected'}:</strong>{' '}
            {feasibility.message}
          </div>
        </div>

        {/* Card 1: Event & Mode */}
        <section className="setup-card" aria-labelledby="setup-event-heading">
          <div className="setup-card-header">
            <h2 id="setup-event-heading">
              <Sparkles size={19} aria-hidden="true" />
              Event &amp; Pairing Mode
            </h2>
          </div>

          <div className="field-grid">
            <div className="field">
              <label htmlFor="event-title-input">Event Title</label>
              <input
                id="event-title-input"
                type="text"
                className="text-input"
                value={config.eventTitle}
                onChange={(e) => update({ eventTitle: e.target.value })}
                placeholder="Cornerstone Christmas Randomizer"
              />
            </div>
            <div className="field">
              <label htmlFor="event-subtitle-input">Subtitle</label>
              <input
                id="event-subtitle-input"
                type="text"
                className="text-input"
                value={config.eventSubtitle}
                onChange={(e) => update({ eventSubtitle: e.target.value })}
                placeholder="Student Centre Holiday Gift Exchange"
              />
            </div>
          </div>

          <div className="radio-cards" role="radiogroup" aria-label="Pairing style">
            <label
              className={`radio-card ${config.pairingStyle === 'gift-exchange' ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name="pairingStyle"
                checked={config.pairingStyle === 'gift-exchange'}
                onChange={() => update({ pairingStyle: 'gift-exchange' })}
              />
              <span>
                <strong>Gift Exchange (Giver → Receiver)</strong>
                <small>Every participant gives one gift and receives one gift (Secret Santa).</small>
              </span>
            </label>

            <label
              className={`radio-card ${config.pairingStyle === 'partner-pairs' ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name="pairingStyle"
                checked={config.pairingStyle === 'partner-pairs'}
                onChange={() => update({ pairingStyle: 'partner-pairs' })}
              />
              <span>
                <strong>Partner Pairs (A ↔ B)</strong>
                <small>Splits people into pairs (and one trio if the total count is odd).</small>
              </span>
            </label>
          </div>

          {config.pairingStyle === 'gift-exchange' && (
            <div className="checkbox-row">
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={config.chainOrder}
                  onChange={(e) => update({ chainOrder: e.target.checked })}
                />
                Follow chain order (each receiver draws next)
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={config.noReciprocalSwaps}
                  onChange={(e) => update({ noReciprocalSwaps: e.target.checked })}
                />
                Avoid direct 2-person swaps (A ↔ B)
              </label>
            </div>
          )}
        </section>

        {/* Card 2: Participants */}
        <section className="setup-card" aria-labelledby="setup-participants-heading">
          <div className="setup-card-header">
            <h2 id="setup-participants-heading">
              {config.participantMode === 'numbers' ? (
                <Hash size={19} aria-hidden="true" />
              ) : (
                <Users size={19} aria-hidden="true" />
              )}
              Participants
            </h2>
            <span className="count-badge">{participants.length} Active</span>
          </div>

          <div className="mode-switcher" style={{ marginBottom: 18 }}>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={config.participantMode === 'numbers'}
              onClick={() => update({ participantMode: 'numbers' })}
            >
              <Hash size={16} aria-hidden="true" />
              Numbers
            </button>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={config.participantMode === 'names'}
              onClick={() => update({ participantMode: 'names' })}
            >
              <Users size={16} aria-hidden="true" />
              Names
            </button>
          </div>

          {config.participantMode === 'numbers' ? (
            <>
              <div className="field-grid">
                <div className="field">
                  <label htmlFor="num-start">From Number</label>
                  <input
                    id="num-start"
                    type="number"
                    className="text-input"
                    value={config.numberRange.start}
                    onChange={(e) =>
                      update({
                        numberRange: {
                          ...config.numberRange,
                          start: Number(e.target.value) || 0,
                        },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="num-end">To Number</label>
                  <input
                    id="num-end"
                    type="number"
                    className="text-input"
                    value={config.numberRange.end}
                    onChange={(e) =>
                      update({
                        numberRange: {
                          ...config.numberRange,
                          end: Number(e.target.value) || 0,
                        },
                      })
                    }
                  />
                </div>
              </div>

              {rangeNumbers.length > 0 && (
                <>
                  <p className="helper-note">
                    Tap any number to temporarily exclude/include it (e.g., if someone is absent):
                  </p>
                  <div className="chip-cloud" role="group" aria-label="Toggle numbers">
                    {rangeNumbers.map((num) => {
                      const isExcluded = config.numberRange.excluded.includes(num);
                      return (
                        <button
                          key={num}
                          type="button"
                          className={`chip-toggle ${isExcluded ? 'excluded' : ''}`}
                          aria-pressed={!isExcluded}
                          onClick={() => toggleNumberExcluded(num)}
                        >
                          {num}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="inline-add-row" style={{ marginTop: 18 }}>
                <label htmlFor="custom-num-input" className="visually-hidden">
                  Add extra custom number
                </label>
                <input
                  id="custom-num-input"
                  type="text"
                  className="text-input"
                  value={customNumInput}
                  onChange={(e) => setCustomNumInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomNumber();
                    }
                  }}
                  placeholder="Add extra number (e.g. 99 or A1)"
                />
                <button type="button" className="btn-gold" onClick={addCustomNumber}>
                  <Plus size={16} aria-hidden="true" />
                  Add Number
                </button>
              </div>

              {config.numberRange.customNumbers.length > 0 && (
                <div className="chip-cloud">
                  {config.numberRange.customNumbers.map((val) => (
                    <span key={val} className="name-chip">
                      {fmt(val)}
                      <button
                        type="button"
                        onClick={() => removeCustomNumber(val)}
                        aria-label={`Remove ${val}`}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="field">
                <label htmlFor="bulk-names-textarea">
                  Participant Names (one per line or comma-separated)
                </label>
                <textarea
                  id="bulk-names-textarea"
                  className="textarea-input"
                  value={bulkNamesText}
                  onChange={(e) => applyBulkNames(e.target.value)}
                  placeholder={'Grace\nNoah\nHannah\nDavid'}
                />
              </div>

              <div className="inline-add-row">
                <label htmlFor="single-name-input" className="visually-hidden">
                  Quick add a single name
                </label>
                <input
                  id="single-name-input"
                  type="text"
                  className="text-input"
                  value={singleNameInput}
                  onChange={(e) => setSingleNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSingleName();
                    }
                  }}
                  placeholder="Quick add a name…"
                />
                <button type="button" className="btn-gold" onClick={addSingleName}>
                  <Plus size={16} aria-hidden="true" />
                  Add Name
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => applyBulkNames(SAMPLE_NAMES.join('\n'))}
                >
                  Load Sample Names
                </button>
              </div>

              {config.names.length > 0 && (
                <div className="chip-cloud">
                  {config.names.map((name) => (
                    <span key={name} className="name-chip">
                      {name}
                      <button
                        type="button"
                        onClick={() => removeName(name)}
                        aria-label={`Remove ${name}`}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* Card 3: Cannot Pair Rules */}
        <section className="setup-card" aria-labelledby="setup-rules-heading">
          <div className="setup-card-header">
            <h2 id="setup-rules-heading">
              <Ban size={19} aria-hidden="true" />
              &ldquo;Cannot Pair&rdquo; Rules
            </h2>
            <span className="count-badge">
              {config.forbiddenRules.length} Rule{config.forbiddenRules.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="rule-builder">
            <div className="field">
              <label htmlFor="rule-a-select">Participant A</label>
              <select
                id="rule-a-select"
                className="select-input"
                value={selectedA}
                onChange={(e) => setRuleA(e.target.value)}
                disabled={participants.length < 2}
              >
                {participants.map((p) => (
                  <option key={p} value={p}>
                    {fmt(p)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="dir-toggle-btn"
              onClick={() => {
                if (config.pairingStyle === 'partner-pairs') return;
                setRuleBidirectional((v) => !v);
              }}
              disabled={config.pairingStyle === 'partner-pairs'}
              aria-label={
                config.pairingStyle === 'partner-pairs' || ruleBidirectional
                  ? 'Two-way exclusion: neither can pair with the other'
                  : 'One-way exclusion: A cannot draw B'
              }
            >
              {config.pairingStyle === 'partner-pairs' || ruleBidirectional ? (
                <>
                  <ArrowLeftRight size={15} aria-hidden="true" />
                  Either Way
                </>
              ) : (
                <>
                  <ArrowRight size={15} aria-hidden="true" />
                  A → B Only
                </>
              )}
            </button>

            <div className="field">
              <label htmlFor="rule-b-select">Participant B</label>
              <select
                id="rule-b-select"
                className="select-input"
                value={selectedB}
                onChange={(e) => setRuleB(e.target.value)}
                disabled={participants.length < 2}
              >
                {participants
                  .filter((p) => p !== selectedA)
                  .map((p) => (
                    <option key={p} value={p}>
                      {fmt(p)}
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              className="btn-primary-festive"
              style={{ minHeight: 44, padding: '0 22px', fontSize: '0.92rem' }}
              onClick={handleAddRule}
              disabled={participants.length < 2}
            >
              <Plus size={16} aria-hidden="true" />
              Add Rule
            </button>
          </div>

          <details className="group-details">
            <summary>Quick Group Block (prevent a family, table, or team from pairing together)</summary>
            <p className="helper-note">
              Select 2 or more participants below and block every combination between them at once:
            </p>
            <div className="chip-cloud">
              {participants.map((p) => {
                const active = groupSelection.has(p);
                return (
                  <button
                    key={p}
                    type="button"
                    className={`chip-toggle ${active ? 'selected' : ''}`}
                    aria-pressed={active}
                    onClick={() => toggleGroupItem(p)}
                  >
                    {fmt(p)}
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-gold"
                onClick={handleBlockGroup}
                disabled={groupSelection.size < 2}
              >
                Block All Pairs in Selection ({groupSelection.size})
              </button>
              {groupSelection.size > 0 && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setGroupSelection(new Set())}
                >
                  Clear Selection
                </button>
              )}
            </div>
          </details>

          {config.forbiddenRules.length > 0 ? (
            <>
              <ul className="rule-list" aria-label="Active cannot-pair rules">
                {config.forbiddenRules.map((rule) => {
                  const active = memberSet.has(rule.a) && memberSet.has(rule.b);
                  return (
                    <li
                      key={rule.id}
                      className="rule-chip"
                      style={active ? undefined : { opacity: 0.52 }}
                    >
                      <span>{fmt(rule.a)}</span>
                      <span className="rule-sep" aria-hidden="true">
                        {config.pairingStyle === 'partner-pairs' || rule.bidirectional ? '✕' : '↛'}
                      </span>
                      <span>{fmt(rule.b)}</span>
                      {!active && (
                        <small style={{ fontSize: '0.72rem', opacity: 0.85 }}>(inactive)</small>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            forbiddenRules: config.forbiddenRules.filter((r) => r.id !== rule.id),
                          })
                        }
                        aria-label={`Delete rule between ${fmt(rule.a)} and ${fmt(rule.b)}`}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn-danger-ghost"
                  onClick={() => update({ forbiddenRules: [] })}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Clear All Rules
                </button>
              </div>
            </>
          ) : (
            <p className="helper-note" style={{ marginTop: 14 }}>
              No cannot-pair rules yet. Every participant can be paired freely (except with themselves).
            </p>
          )}

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(223,177,82,0.2)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn-gold" onClick={handleTestDraw}>
              <ShieldCheck size={16} aria-hidden="true" />
              Test Draw
            </button>
            <span className="helper-note" style={{ margin: 0 }}>
              Runs a real draw privately here to double-check all rules.
            </span>
          </div>

          {previewError && (
            <div className="alert-banner error" style={{ marginTop: 14, marginBottom: 0 }}>
              <AlertTriangle size={18} aria-hidden="true" />
              <span>{previewError}</span>
            </div>
          )}

          {previewPairs && previewStatus && (
            <div className="preview-box">
              <div style={{ color: 'var(--status-ok-text)', fontWeight: 700, fontSize: '0.92rem' }}>
                ✓ {previewStatus}
              </div>
              <ul>
                {previewPairs.map((pair, idx) => (
                  <li key={idx}>
                    {pair.third
                      ? `${fmt(pair.from)} & ${fmt(pair.to)} & ${fmt(pair.third)}`
                      : `${fmt(pair.from)} ${
                          config.pairingStyle === 'gift-exchange' ? '→' : '↔'
                        } ${fmt(pair.to)}`}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Card 4: Share, Backup & Reset */}
        <section className="setup-card" aria-labelledby="setup-backup-heading">
          <div className="setup-card-header">
            <h2 id="setup-backup-heading">
              <Link2 size={19} aria-hidden="true" />
              Share &amp; Backup
            </h2>
          </div>

          <p className="helper-note" style={{ marginTop: 0, marginBottom: 14 }}>
            Want to set up rules on your phone and open them on the party laptop? Copy a shareable link or export a JSON file.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="btn-gold" onClick={handleCopyShareLink}>
              <Link2 size={16} aria-hidden="true" />
              Copy Shareable Setup Link
            </button>
            <button type="button" className="btn-ghost" onClick={handleExportJson}>
              <Download size={16} aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} aria-hidden="true" />
              Import JSON
            </button>
            <button
              type="button"
              className="btn-danger-ghost"
              onClick={() => setConfirmResetOpen(true)}
            >
              <RotateCcw size={16} aria-hidden="true" />
              Reset Defaults
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              handleImportJson(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </section>
      </main>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset all setup defaults?"
        message="This will restore numbers 1–20, default event titles, and remove all cannot-pair rules."
        confirmLabel="Reset Defaults"
        onConfirm={() => {
          onChangeConfig(DEFAULT_CONFIG);
          setBulkNamesText(DEFAULT_CONFIG.names.join('\n'));
          setConfirmResetOpen(false);
          onToast('Setup restored to defaults.');
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
