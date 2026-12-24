let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {
      // Ignore autoplay restrictions gracefully
    });
  }
  return sharedCtx;
}

/**
 * Delicate metallic sleigh-bell / glockenspiel tick during the spin animation.
 */
export function playTick(pitchStep = 0): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  const scale = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(scale[pitchStep % scale.length], now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

/**
 * Warm Christmas celesta / harp major-9th arpeggio when a pair is revealed.
 */
export function playRevealChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 987.77, 1174.66]; // C5 E5 G5 B5 D6

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.058;
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, start);

    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.18, start);

    gain.gain.setValueAtTime(0.0008, start);
    gain.gain.exponentialRampToValueAtTime(0.075, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0006, start + 0.85);

    osc.connect(gain);
    harmonic.connect(hGain);
    hGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    harmonic.start(start);
    osc.stop(start + 0.9);
    harmonic.stop(start + 0.9);
  });
}

/**
 * Festive finale bell chord when the final pair is revealed.
 */
export function playFanfare(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];

  chord.forEach((freq, idx) => {
    const start = now + idx * 0.065;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0008, start);
    gain.gain.exponentialRampToValueAtTime(0.06, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + 1.5);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 1.55);
  });
}
