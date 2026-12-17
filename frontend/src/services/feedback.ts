// =====================================================
// feedback.ts — haptics + tiny synthesized sound effects.
//
// No audio files: every sound is generated with WebAudio.
// One "sound" toggle (persisted in localStorage) mutes both sound and vibration.
// iOS only allows audio after a user gesture, so the AudioContext is created /
// resumed on the first pointerdown or keydown.
// Vibration works on Android browsers; iPhone browsers ignore it.
// =====================================================

import { useSyncExternalStore } from 'react';

export type FeedbackKind =
  | 'play'     // you or someone played a card
  | 'draw'     // a card was drawn
  | 'turn'     // it's now your turn
  | 'uno'      // someone called UNO
  | 'wild'     // a wild colour was chosen
  | 'win'      // you won
  | 'lose'     // someone else won
  | 'tap';     // small UI confirmation

const MUTE_KEY = 'uno_muted';

/* ---------- Mute state (external store for React) ---------- */

let muted = readMuted();
const listeners = new Set<() => void>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Private mode etc. — keep the in-memory value.
  }
  listeners.forEach((l) => l());
}

export function toggleMuted() {
  setMuted(!muted);
  if (!muted) feedback('tap');
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: current mute state, re-renders on change. */
export function useMuted() {
  return useSyncExternalStore(subscribe, isMuted, isMuted);
}

/* ---------- Audio ---------- */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
  }
  return ctx;
}

/** Create/resume the AudioContext inside a user gesture (required on iOS). */
export function unlockAudio() {
  const ac = audio();
  if (ac && ac.state === 'suspended') void ac.resume();
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    unlockAudio();
    if (ctx?.state === 'running') {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    }
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

function tone(freq: number, start: number, dur: number, opts: { type?: OscillatorType; gain?: number; glideTo?: number } = {}) {
  const ac = ctx!;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, start);
  if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, start + dur);
  const peak = opts.gain ?? 0.6;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(master!);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

let noiseBuffer: AudioBuffer | null = null;

function noise(start: number, dur: number, opts: { freq?: number; freqTo?: number; q?: number; gain?: number } = {}) {
  const ac = ctx!;
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = opts.q ?? 1.2;
  filter.frequency.setValueAtTime(opts.freq ?? 2400, start);
  if (opts.freqTo) filter.frequency.exponentialRampToValueAtTime(opts.freqTo, start + dur);
  const g = ac.createGain();
  const peak = opts.gain ?? 0.9;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter).connect(g).connect(master!);
  src.start(start);
  src.stop(start + dur + 0.02);
}

function playSound(kind: FeedbackKind) {
  const ac = audio();
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + 0.005;
  switch (kind) {
    case 'play': // card slapped on the table
      noise(t, 0.09, { freq: 2600, q: 0.9, gain: 1 });
      tone(180, t, 0.07, { type: 'triangle', gain: 0.35 });
      break;
    case 'draw': // swish off the deck
      noise(t, 0.2, { freq: 700, freqTo: 2600, q: 0.8, gain: 0.7 });
      break;
    case 'turn': // friendly two-note chime
      tone(660, t, 0.16, { type: 'sine', gain: 0.5 });
      tone(990, t + 0.11, 0.22, { type: 'sine', gain: 0.45 });
      break;
    case 'uno': // rising arpeggio
      [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.07, 0.18, { type: 'triangle', gain: 0.5 }));
      break;
    case 'wild': // whoosh + rising sweep
      noise(t, 0.35, { freq: 400, freqTo: 3500, q: 0.7, gain: 0.5 });
      tone(300, t, 0.35, { type: 'sine', gain: 0.3, glideTo: 900 });
      break;
    case 'win': // little fanfare
      [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.12, 0.16, { type: 'triangle', gain: 0.5 }));
      tone(1047, t + 0.36, 0.6, { type: 'triangle', gain: 0.55 });
      break;
    case 'lose': // soft descending
      [392, 330, 262].forEach((f, i) => tone(f, t + i * 0.16, 0.24, { type: 'sine', gain: 0.4 }));
      break;
    case 'tap':
      tone(880, t, 0.05, { type: 'sine', gain: 0.25 });
      break;
  }
}

/* ---------- Haptics ---------- */

const VIBRATION: Partial<Record<FeedbackKind, number | number[]>> = {
  play: 12,
  draw: 8,
  turn: [25, 40, 25],
  uno: [40, 50, 40, 50, 80],
  wild: 20,
  win: [60, 60, 120],
  lose: 80,
  tap: 6,
};

function vibrate(kind: FeedbackKind) {
  const pattern = VIBRATION[kind];
  if (pattern === undefined) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Some browsers throw if called without user activation — ignore.
  }
}

/* ---------- Public API ---------- */

/** Play the sound + vibration for an event (no-op when muted). */
export function feedback(kind: FeedbackKind, opts: { haptic?: boolean } = {}) {
  if (muted) return;
  playSound(kind);
  if (opts.haptic !== false) vibrate(kind);
}
