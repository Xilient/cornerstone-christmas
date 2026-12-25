import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Gift,
  Grid,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PairResult, RandomizerConfig, RevealMode } from '../types/randomizer';
import { getActiveParticipants, solvePairing } from '../utils/pairingSolver';
import { formatPairLabel } from '../utils/storage';
import { playFanfare, playRevealChime, playTick } from '../utils/sound';
import { CelebrationBurst } from '../components/CelebrationBurst';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ParticipantsBar } from '../components/ParticipantsBar';

interface RandomizerPageProps {
  config: RandomizerConfig;
  snowPaused: boolean;
  onChangeConfig: (next: RandomizerConfig) => void;
  onToggleSnow: () => void;
  onToggleSound: () => void;
  onOpenSetup: () => void;
  onToast: (msg: string) => void;
}

export function RandomizerPage({
  config,
  snowPaused,
  onChangeConfig,
  onToggleSnow,
  onToggleSound,
  onOpenSetup,
  onToast,
}: RandomizerPageProps) {
  const participants = useMemo(() => getActiveParticipants(config), [config]);
  const [revealMode, setRevealMode] = useState<RevealMode>('one-by-one');

  // One-by-one state
  const [deck, setDeck] = useState<PairResult[]>([]);
  const [revealedCount, setRevealedCount] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinFromPreview, setSpinFromPreview] = useState<string>('');
  const [spinToPreview, setSpinToPreview] = useState<string>('');
  const [popKey, setPopKey] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const [burstOrigin, setBurstOrigin] = useState<{ x: number; y: number } | null>(null);
  const giftMedallionRef = useRef<HTMLDivElement | null>(null);

  const fireBurst = useCallback(() => {
    const el = giftMedallionRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setBurstOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    } else {
      setBurstOrigin(null);
    }
    setBurstKey((k) => k + 1);
  }, []);

  // All-at-once state
  const [allPairs, setAllPairs] = useState<PairResult[]>([]);
  const [unwrappedSet, setUnwrappedSet] = useState<Set<number>>(new Set());

  const [roundError, setRoundError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const spinTimerRef = useRef<number | null>(null);

  const clearSpinTimer = useCallback(() => {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
  }, []);

  // Reset drawn deck cleanly if core config changes
  const configSig = useMemo(
    () =>
      JSON.stringify({
        m: config.participantMode,
        p: participants,
        s: config.pairingStyle,
        n: config.noReciprocalSwaps,
        c: config.chainOrder,
        r: config.forbiddenRules,
      }),
    [config.participantMode, participants, config.pairingStyle, config.noReciprocalSwaps, config.chainOrder, config.forbiddenRules]
  );

  useEffect(() => {
    clearSpinTimer();
    setIsSpinning(false);
    setDeck([]);
    setRevealedCount(0);
    setAllPairs([]);
    setUnwrappedSet(new Set());
    setRoundError(null);
  }, [configSig, clearSpinTimer]);

  useEffect(() => () => clearSpinTimer(), [clearSpinTimer]);

  const fmt = useCallback(
    (label: string) => formatPairLabel(label, config.participantMode),
    [config.participantMode]
  );

  const currentPair: PairResult | null =
    revealedCount > 0 && deck[revealedCount - 1] ? deck[revealedCount - 1] : null;
  const revealedPairs = deck.slice(0, revealedCount);
  const totalPairs = deck.length > 0 ? deck.length : config.pairingStyle === 'gift-exchange' ? participants.length : Math.floor(participants.length / 2);
  const isRoundComplete = deck.length > 0 && revealedCount >= deck.length;

  const ensureDeck = useCallback((): PairResult[] | null => {
    const solved = solvePairing(participants, config.forbiddenRules, {
      style: config.pairingStyle,
      noReciprocalSwaps: config.noReciprocalSwaps,
      chainOrder: config.chainOrder,
    });
    if (!solved.ok) {
      setRoundError(
        'Unable to generate pairings with the current event setup. Please ask the organizer to check the configuration.'
      );
      return null;
    }
    setRoundError(null);
    return solved.pairs;
  }, [participants, config.forbiddenRules, config.pairingStyle, config.noReciprocalSwaps, config.chainOrder]);

  const handleDrawNext = useCallback(() => {
    if (isSpinning) return;

    let activeDeck = deck;
    let nextIndex = revealedCount;

    if (activeDeck.length === 0 || revealedCount >= activeDeck.length) {
      const fresh = ensureDeck();
      if (!fresh || fresh.length === 0) return;
      activeDeck = fresh;
      setDeck(fresh);
      setRevealedCount(0);
      nextIndex = 0;
    }

    const target = activeDeck[nextIndex];
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || participants.length < 2) {
      setRevealedCount(nextIndex + 1);
      setPopKey((k) => k + 1);
      if (config.soundEnabled) {
        if (nextIndex + 1 === activeDeck.length) playFanfare();
        else playRevealChime();
      }
      return;
    }

    setIsSpinning(true);
    // In gift-exchange chainOrder after step 0, keep giver locked visually to previous receiver
    const keepFromLocked = config.pairingStyle === 'gift-exchange' && config.chainOrder && nextIndex > 0;
    const totalTicks = 16;
    let tick = 0;

    const stepSpin = () => {
      tick++;
      const randFrom = participants[Math.floor(Math.random() * participants.length)];
      const randTo = participants[Math.floor(Math.random() * participants.length)];
      setSpinFromPreview(keepFromLocked ? target.from : randFrom);
      setSpinToPreview(randTo);

      if (config.soundEnabled && tick % 2 === 0) {
        playTick(tick);
      }

      if (tick >= totalTicks) {
        setIsSpinning(false);
        setRevealedCount(nextIndex + 1);
        setPopKey((k) => k + 1);
        fireBurst();
        if (config.soundEnabled) {
          if (nextIndex + 1 === activeDeck.length) {
            playFanfare();
          } else {
            playRevealChime();
          }
        }
        return;
      }

      // Smooth deceleration curve
      const delay = 48 + Math.pow(tick / totalTicks, 2.2) * 145;
      spinTimerRef.current = window.setTimeout(stepSpin, delay);
    };

    stepSpin();
  }, [
    isSpinning,
    deck,
    revealedCount,
    ensureDeck,
    participants,
    config.soundEnabled,
    config.pairingStyle,
    config.chainOrder,
    fireBurst,
  ]);

  const handleRevealRemaining = () => {
    clearSpinTimer();
    setIsSpinning(false);
    let activeDeck = deck;
    if (activeDeck.length === 0) {
      const fresh = ensureDeck();
      if (!fresh) return;
      activeDeck = fresh;
      setDeck(fresh);
    }
    setRevealedCount(activeDeck.length);
    fireBurst();
    setPopKey((k) => k + 1);
    if (config.soundEnabled) playFanfare();
  };

  const handleResetRound = () => {
    clearSpinTimer();
    setIsSpinning(false);
    setDeck([]);
    setRevealedCount(0);
    setAllPairs([]);
    setUnwrappedSet(new Set());
    setConfirmResetOpen(false);
    onToast('Ready for a fresh holiday draw!');
  };

  const handleGenerateAll = () => {
    const fresh = ensureDeck();
    if (!fresh) return;
    setAllPairs(fresh);
    setUnwrappedSet(new Set());
    fireBurst();
    if (config.soundEnabled) playRevealChime();
  };

  const toggleCardUnwrap = (idx: number) => {
    setUnwrappedSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
        if (config.soundEnabled) playTick(idx);
      }
      return next;
    });
  };

  const handleCopyResults = async (list: PairResult[]) => {
    if (list.length === 0) return;
    const lines = [
      `${config.eventTitle}`,
      config.eventSubtitle ? `${config.eventSubtitle}` : '',
      '',
      ...list.map((p, i) => {
        if (p.third) {
          return `${i + 1}. ${fmt(p.from)} & ${fmt(p.to)} & ${fmt(p.third)}`;
        }
        const sep = config.pairingStyle === 'gift-exchange' ? '→' : '↔';
        return `${i + 1}. ${fmt(p.from)} ${sep} ${fmt(p.to)}`;
      }),
    ].filter((line, idx) => idx !== 1 || Boolean(line));

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      onToast('Copied pairings to clipboard!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Could not access clipboard on this browser.');
    }
  };

  const leftHeading =
    config.pairingStyle === 'gift-exchange' ? 'Gift Giver' : 'Partner A';
  const rightHeading =
    config.pairingStyle === 'gift-exchange' ? 'Receives Gift' : 'Partner B';
  const ribbonText =
    config.pairingStyle === 'gift-exchange' ? 'Gives Gift To' : 'Paired With';

  const progressPct = totalPairs > 0 ? Math.min(100, Math.round((revealedCount / totalPairs) * 100)) : 0;

  return (
    <>
      {/* Discreet secret top-right ornament button — opens Setup */}
      <button
        type="button"
        className="secret-star-btn"
        onClick={onOpenSetup}
        aria-label="Open Setup Configuration"
      >
        <svg
          className="secret-star-svg"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 1.5l2.2 6.8L21 12l-6.8 3.7L12 22.5l-2.2-6.8L3 12l6.8-3.7z"
            fill="currentColor"
          />
          <circle cx="12" cy="12" r="2.2" fill="#fffaf0" opacity="0.85" />
          <path
            d="M5.5 5.5l3.2 3.2M18.5 5.5l-3.2 3.2M5.5 18.5l3.2-3.2M18.5 18.5l-3.2-3.2"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.7"
          />
        </svg>
      </button>

      <CelebrationBurst burstKey={burstKey} origin={burstOrigin} />

      <div className="page-shell">
        <header className="hero-header">
          <div className="logo-crest">
            <img
              src="./cornerstone-logo.png"
              alt="Cornerstone Student Centre"
              fetchPriority="high"
              width={439}
              height={107}
            />
          </div>

          <span className="hero-kicker">
            <Sparkles size={14} aria-hidden="true" />
            Merry Christmas
            <Sparkles size={14} aria-hidden="true" />
          </span>

          <h1 className="hero-title">{config.eventTitle}</h1>
          {config.eventSubtitle && (
            <p className="hero-subtitle">{config.eventSubtitle}</p>
          )}
        </header>

        <main>
          <div className="mode-switcher-wrap" role="group" aria-label="Display mode">
            <div className="mode-switcher">
              <button
                type="button"
                className="mode-tab"
                aria-pressed={revealMode === 'one-by-one'}
                onClick={() => setRevealMode('one-by-one')}
              >
                <Gift size={17} aria-hidden="true" />
                Stage Draw
              </button>
              <button
                type="button"
                className="mode-tab"
                aria-pressed={revealMode === 'all-at-once'}
                onClick={() => setRevealMode('all-at-once')}
              >
                <Grid size={17} aria-hidden="true" />
                All Pairs Grid
              </button>
            </div>
          </div>

          <ParticipantsBar
            config={config}
            participants={participants}
            onChangeConfig={onChangeConfig}
            onToast={onToast}
          />

          {roundError && (
            <div className="alert-banner error" role="alert">
              <span>{roundError}</span>
            </div>
          )}

          {revealMode === 'one-by-one' ? (
            <>
              <section className="stage-panel" aria-label="Gift draw stage">
                <div className="stage-progress-row">
                  <span className="progress-pill">
                    <Sparkles size={14} aria-hidden="true" />
                    {revealedCount} / {totalPairs} Revealed
                  </span>
                  <div
                    className="progress-track"
                    role="progressbar"
                    aria-valuenow={revealedCount}
                    aria-valuemin={0}
                    aria-valuemax={Math.max(1, totalPairs)}
                    aria-label="Draw progress"
                  >
                    <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                  </div>
                </div>

                <div className="stage-trio">
                  <div
                    key={`from-${popKey}`}
                    className={`reveal-card ${currentPair && !isSpinning ? 'revealed pop' : ''}`}
                  >
                    <span className="reveal-card-label">{leftHeading}</span>
                    <div
                      className={`reveal-card-value ${
                        isSpinning ? 'spinning' : currentPair ? '' : 'placeholder'
                      }`}
                      aria-live="polite"
                    >
                      {isSpinning
                        ? fmt(spinFromPreview)
                        : currentPair
                        ? fmt(currentPair.from)
                        : 'Ready?'}
                    </div>
                  </div>

                  <div className="gift-center">
                    <div
                      ref={giftMedallionRef}
                      className={`gift-medallion ${isSpinning ? 'spinning' : ''}`}
                    >
                      <img
                        src="./art/gift-box-hero.webp"
                        alt="Festive red and gold wrapped Christmas gift box"
                        width={360}
                        height={360}
                      />
                    </div>
                    <span className="ribbon-badge">
                      <Gift size={13} aria-hidden="true" />
                      {ribbonText}
                    </span>
                  </div>

                  <div
                    key={`to-${popKey}`}
                    className={`reveal-card ${currentPair && !isSpinning ? 'revealed pop' : ''}`}
                  >
                    <span className="reveal-card-label">{rightHeading}</span>
                    <div
                      className={`reveal-card-value ${
                        isSpinning ? 'spinning' : currentPair ? '' : 'placeholder'
                      }`}
                      aria-live="polite"
                    >
                      {isSpinning
                        ? fmt(spinToPreview)
                        : currentPair
                        ? fmt(currentPair.to)
                        : 'Tap Draw'}
                    </div>
                    {!isSpinning && currentPair?.third && (
                      <span className="trio-extra-chip">
                        + {fmt(currentPair.third)} (Trio)
                      </span>
                    )}
                  </div>
                </div>

                <div className="stage-actions">
                  <button
                    type="button"
                    className="btn-primary-festive"
                    onClick={handleDrawNext}
                    disabled={isSpinning || participants.length < 2}
                  >
                    {isSpinning ? (
                      <>
                        <Shuffle size={20} aria-hidden="true" />
                        Shuffling Gifts…
                      </>
                    ) : revealedCount === 0 ? (
                      <>
                        <Gift size={20} aria-hidden="true" />
                        Draw First Pair
                      </>
                    ) : isRoundComplete ? (
                      <>
                        <RotateCcw size={20} aria-hidden="true" />
                        Start New Round
                      </>
                    ) : (
                      <>
                        <Sparkles size={20} aria-hidden="true" />
                        Draw Next Pair ({revealedCount + 1} / {totalPairs})
                      </>
                    )}
                  </button>

                  <div className="secondary-actions-row">
                    {!isRoundComplete && (
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={handleRevealRemaining}
                        disabled={isSpinning || participants.length < 2}
                      >
                        <Eye size={16} aria-hidden="true" />
                        Reveal Remaining
                      </button>
                    )}

                    {revealedPairs.length > 0 && (
                      <>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => handleCopyResults(revealedPairs)}
                        >
                          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                          {copied ? 'Copied!' : 'Copy Results'}
                        </button>
                        <button
                          type="button"
                          className="btn-danger-ghost"
                          onClick={() => setConfirmResetOpen(true)}
                        >
                          <RotateCcw size={16} aria-hidden="true" />
                          Reset Round
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </section>

              {revealedPairs.length > 0 && (
                <section className="revealed-section" aria-labelledby="revealed-heading">
                  <div className="section-heading-row">
                    <h2 id="revealed-heading" className="section-heading">
                      <Gift size={20} aria-hidden="true" />
                      Revealed Pairs
                    </h2>
                  </div>

                  <ol className="pair-tags-grid">
                    {revealedPairs.map((pair, idx) => (
                      <li key={`${pair.from}-${pair.to}-${idx}`} className="pair-tag-card">
                        <div className="pair-tag-index">
                          <span>Draw #{idx + 1}</span>
                          <Sparkles size={12} aria-hidden="true" />
                        </div>
                        <div className="pair-tag-body">
                          <span>{fmt(pair.from)}</span>
                          <span className="pair-tag-arrow" aria-hidden="true">
                            {config.pairingStyle === 'gift-exchange' ? '→' : '↔'}
                          </span>
                          <span>{fmt(pair.to)}</span>
                        </div>
                        {pair.third && (
                          <span className="pair-tag-trio-note">
                            + {fmt(pair.third)} (Trio)
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          ) : (
            <section className="stage-panel" aria-label="All pairs grid">
              <div className="all-grid-toolbar">
                <button
                  type="button"
                  className="btn-primary-festive"
                  onClick={handleGenerateAll}
                  disabled={participants.length < 2}
                >
                  <Shuffle size={18} aria-hidden="true" />
                  {allPairs.length > 0 ? 'Reshuffle All Pairs' : 'Generate All Pairs'}
                </button>

                {allPairs.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn-gold"
                      onClick={() => setUnwrappedSet(new Set(allPairs.map((_, i) => i)))}
                    >
                      <Eye size={16} aria-hidden="true" />
                      Unwrap All
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setUnwrappedSet(new Set())}
                    >
                      <EyeOff size={16} aria-hidden="true" />
                      Hide All
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => handleCopyResults(allPairs)}
                    >
                      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                      {copied ? 'Copied!' : 'Copy List'}
                    </button>
                  </>
                )}
              </div>

              {allPairs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 16px', position: 'relative', zIndex: 1 }}>
                  <div className="gift-medallion" style={{ margin: '0 auto 18px', width: '132px' }}>
                    <img
                      src="./art/gift-box-hero.webp"
                      alt="Wrapped Christmas gift box ready to reveal pairs"
                      width={264}
                      height={264}
                    />
                  </div>
                  <p style={{ color: 'var(--text-soft)', margin: 0, fontSize: '1.02rem' }}>
                    Tap <strong>Generate All Pairs</strong> to wrap {participants.length} festive mystery cards. Click any card to unwrap!
                  </p>
                </div>
              ) : (
                <ul className="flip-grid">
                  {allPairs.map((pair, idx) => {
                    const unwrapped = unwrappedSet.has(idx);
                    return (
                      <li key={`${pair.from}-${pair.to}-${idx}`}>
                        <button
                          type="button"
                          className={`flip-card-btn ${unwrapped ? 'unwrapped' : 'wrapped'}`}
                          onClick={() => toggleCardUnwrap(idx)}
                          aria-expanded={unwrapped}
                        >
                          {unwrapped ? (
                            <>
                              <span className="reveal-card-label">
                                Gift Tag #{idx + 1}
                              </span>
                              <span
                                className="pair-tag-body"
                                style={{ justifyContent: 'center', fontSize: '1.28rem' }}
                              >
                                <span>{fmt(pair.from)}</span>
                                <span className="pair-tag-arrow" aria-hidden="true">
                                  {config.pairingStyle === 'gift-exchange' ? '→' : '↔'}
                                </span>
                                <span>{fmt(pair.to)}</span>
                              </span>
                              {pair.third && (
                                <span className="pair-tag-trio-note" style={{ alignSelf: 'center' }}>
                                  + {fmt(pair.third)} (Trio)
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <Gift size={26} aria-hidden="true" />
                              <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                                Gift #{idx + 1}
                              </span>
                              <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>
                                Tap to unwrap
                              </span>
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </main>

        <footer className="site-footer">
          <span>Cornerstone Student Centre · Christmas Celebration</span>
          <div className="footer-controls">
            <button type="button" className="utility-btn" onClick={onToggleSound}>
              {config.soundEnabled ? (
                <>
                  <Volume2 size={15} aria-hidden="true" />
                  Sound On
                </>
              ) : (
                <>
                  <VolumeX size={15} aria-hidden="true" />
                  Sound Off
                </>
              )}
            </button>
            <button type="button" className="utility-btn" onClick={onToggleSnow}>
              {snowPaused ? (
                <>
                  <Play size={15} aria-hidden="true" />
                  Play Snow
                </>
              ) : (
                <>
                  <Pause size={15} aria-hidden="true" />
                  Pause Snow
                </>
              )}
            </button>
          </div>
        </footer>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset current round?"
        message="This will clear all revealed pairs on screen so you can start a fresh holiday draw."
        confirmLabel="Reset Round"
        onConfirm={handleResetRound}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
}
