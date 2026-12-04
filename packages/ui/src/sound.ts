/**
 * Zero-dependency Web Audio tactile micro-SFX inspired by Tone.js envelope shaping.
 * Opt-in (muted by default) and safely no-ops in headless / jsdom / restricted audio environments.
 */

export type SoundCue = 'tap' | 'switch' | 'add' | 'send' | 'discard';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    if (sharedCtx === null) sharedCtx = new Ctor();
    if (sharedCtx.state === 'suspended') void sharedCtx.resume().catch(() => undefined);
    return sharedCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  opts: {
    startFreq: number;
    endFreq: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
    delay?: number;
  },
): void {
  const now = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), now + opts.duration);

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(opts.gain, now + 0.005);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.01);
}

/** Plays a subtle UI feedback cue when `enabled` is true. */
export function playUiSound(cue: SoundCue, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (ctx === null) return;
  try {
    if (cue === 'tap') {
      playTone(ctx, { startFreq: 540, endFreq: 360, duration: 0.022, gain: 0.035, type: 'triangle' });
    } else if (cue === 'switch') {
      playTone(ctx, { startFreq: 460, endFreq: 620, duration: 0.032, gain: 0.04, type: 'sine' });
    } else if (cue === 'add') {
      playTone(ctx, { startFreq: 587, endFreq: 740, duration: 0.045, gain: 0.045, type: 'sine' });
      playTone(ctx, { startFreq: 784, endFreq: 880, duration: 0.055, gain: 0.035, type: 'sine', delay: 0.035 });
    } else if (cue === 'send') {
      playTone(ctx, { startFreq: 523.25, endFreq: 523.25, duration: 0.07, gain: 0.045, type: 'sine' });
      playTone(ctx, { startFreq: 659.25, endFreq: 783.99, duration: 0.09, gain: 0.04, type: 'sine', delay: 0.045 });
    } else if (cue === 'discard') {
      playTone(ctx, { startFreq: 280, endFreq: 170, duration: 0.045, gain: 0.04, type: 'triangle' });
    }
  } catch {
    // Ignore Web Audio errors on restricted hosts.
  }
}
