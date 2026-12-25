import { useEffect, useId, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Hash,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { SAMPLE_NAMES, type RandomizerConfig } from '../types/randomizer';
import { formatPairLabel } from '../utils/storage';

interface ParticipantsBarProps {
  config: RandomizerConfig;
  participants: string[];
  onChangeConfig: (next: RandomizerConfig) => void;
  onToast: (msg: string) => void;
}

export function ParticipantsBar({
  config,
  participants,
  onChangeConfig,
  onToast,
}: ParticipantsBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [singleNameInput, setSingleNameInput] = useState('');
  const [customNumInput, setCustomNumInput] = useState('');
  const [bulkNamesText, setBulkNamesText] = useState(() => config.names.join('\n'));

  const drawerId = useId();
  const numStartId = useId();
  const numEndId = useId();
  const customNumId = useId();
  const quickNameId = useId();
  const bulkNamesId = useId();

  // Keep textarea synced when names change externally (e.g., from Setup or quick add/remove)
  useEffect(() => {
    const parsedCurrent = bulkNamesText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const same =
      parsedCurrent.length === config.names.length &&
      parsedCurrent.every((val, idx) => val === config.names[idx]);
    if (!same) {
      setBulkNamesText(config.names.join('\n'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.names]);

  const fmt = (label: string) => formatPairLabel(label, config.participantMode);

  const rangeNumbers = useMemo(() => {
    const start = Math.floor(Math.min(config.numberRange.start, config.numberRange.end));
    const end = Math.floor(Math.max(config.numberRange.start, config.numberRange.end));
    if (end - start > 100) return [];
    const list: number[] = [];
    for (let i = start; i <= end; i++) list.push(i);
    return list;
  }, [config.numberRange.start, config.numberRange.end]);

  const update = (patch: Partial<RandomizerConfig>) => {
    onChangeConfig({ ...config, ...patch });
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
    onToast(`Added ${cleaned}`);
  };

  const removeName = (name: string) => {
    const nextNames = config.names.filter((n) => n !== name);
    setBulkNamesText(nextNames.join('\n'));
    update({ names: nextNames });
  };

  const handleClearNames = () => {
    setBulkNamesText('');
    update({ names: [] });
  };

  return (
    <section className="participants-bar" aria-label="Participants">
      <div className="participants-bar-top">
        <div className="participants-mode-pills" role="group" aria-label="Participant type">
          <button
            type="button"
            className="participants-mode-btn"
            aria-pressed={config.participantMode === 'numbers'}
            onClick={() => update({ participantMode: 'numbers' })}
          >
            <Hash size={15} aria-hidden="true" />
            Numbers
          </button>
          <button
            type="button"
            className="participants-mode-btn"
            aria-pressed={config.participantMode === 'names'}
            onClick={() => update({ participantMode: 'names' })}
          >
            <Users size={15} aria-hidden="true" />
            Names
          </button>
        </div>

        <div className="participants-inline-controls">
          {config.participantMode === 'numbers' ? (
            <>
              <div className="compact-num-field">
                <label htmlFor={numStartId}>From</label>
                <input
                  id={numStartId}
                  type="number"
                  className="text-input compact-input"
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
              <span className="range-dash" aria-hidden="true">
                –
              </span>
              <div className="compact-num-field">
                <label htmlFor={numEndId}>To</label>
                <input
                  id={numEndId}
                  type="number"
                  className="text-input compact-input"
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
            </>
          ) : (
            <form
              className="quick-name-form"
              onSubmit={(e) => {
                e.preventDefault();
                addSingleName();
              }}
            >
              <label htmlFor={quickNameId} className="visually-hidden">
                Add a name
              </label>
              <input
                id={quickNameId}
                type="text"
                className="text-input compact-name-input"
                value={singleNameInput}
                onChange={(e) => setSingleNameInput(e.target.value)}
                placeholder="Add a name…"
              />
              <button type="submit" className="btn-gold compact-add-btn">
                <Plus size={15} aria-hidden="true" />
                Add
              </button>
            </form>
          )}
        </div>

        <div className="participants-bar-actions">
          <span className="count-badge participants-count-badge">
            {participants.length}{' '}
            {config.participantMode === 'numbers'
              ? 'active'
              : participants.length === 1
              ? 'name'
              : 'names'}
          </span>

          <button
            type="button"
            className="btn-ghost compact-toggle-btn"
            aria-expanded={expanded}
            aria-controls={drawerId}
            onClick={() => setExpanded((v) => !v)}
          >
            {config.participantMode === 'numbers' ? 'Customize' : 'Manage / Paste'}
            {expanded ? (
              <ChevronUp size={15} aria-hidden="true" />
            ) : (
              <ChevronDown size={15} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div id={drawerId} className="participants-drawer">
          {config.participantMode === 'numbers' ? (
            <>
              {rangeNumbers.length > 0 && (
                <>
                  <p className="helper-note" style={{ marginTop: 0 }}>
                    Tap any number to toggle it off or back on:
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

              <form
                className="inline-add-row"
                style={{ marginTop: 14 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  addCustomNumber();
                }}
              >
                <label htmlFor={customNumId} className="visually-hidden">
                  Add extra custom number
                </label>
                <input
                  id={customNumId}
                  type="text"
                  className="text-input"
                  value={customNumInput}
                  onChange={(e) => setCustomNumInput(e.target.value)}
                  placeholder="Add extra number (e.g. 99 or A1)"
                />
                <button type="submit" className="btn-gold">
                  <Plus size={16} aria-hidden="true" />
                  Add Number
                </button>
              </form>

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
                <label htmlFor={bulkNamesId}>
                  Paste or edit names (one per line or comma-separated)
                </label>
                <textarea
                  id={bulkNamesId}
                  className="textarea-input participants-textarea"
                  value={bulkNamesText}
                  onChange={(e) => applyBulkNames(e.target.value)}
                  placeholder={'Grace\nNoah\nHannah\nDavid'}
                />
              </div>

              <div className="participants-drawer-buttons">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => applyBulkNames(SAMPLE_NAMES.join('\n'))}
                >
                  Load Sample Names
                </button>
                {config.names.length > 0 && (
                  <button
                    type="button"
                    className="btn-danger-ghost"
                    onClick={handleClearNames}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Clear All
                  </button>
                )}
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
        </div>
      )}
    </section>
  );
}
