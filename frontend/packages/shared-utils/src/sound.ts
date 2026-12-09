const MUTE_KEY = 'sombill.sound.muted';

export type NotificationSoundKind = 'alert' | 'ready' | 'order' | 'payment';

let sharedCtx: AudioContext | null = null;
let unlockRegistered = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}

/**
 * Unlocks Web Audio on the user's first tap/keypress so async Realtime
 * notifications can play chimes without being blocked by browser autoplay rules.
 */
export function ensureAudioUnlocked(): void {
  if (typeof window === 'undefined' || unlockRegistered) return;
  unlockRegistered = true;
  const unlock = () => {
    try {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      /* ignore */
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

if (typeof window !== 'undefined') {
  ensureAudioUnlocked();
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function soundKindForType(type?: string | null): NotificationSoundKind {
  if (type === 'order_ready') return 'ready';
  if (type === 'payment_completed') return 'payment';
  if (type === 'qr_order' || type === 'order_accepted') return 'order';
  return 'alert';
}

const NOTES: Record<NotificationSoundKind, number[]> = {
  alert: [523.25, 659.25],
  ready: [587.33, 739.99, 880],
  order: [523.25, 659.25, 783.99],
  payment: [659.25, 987.77],
};

/**
 * Plays a clear, pleasant chime via Web Audio API when a live order, ready ticket,
 * bill request, payment, or team notification arrives. Safe no-op in SSR/tests.
 */
export function playNotificationChime(kind: NotificationSoundKind = 'alert'): void {
  if (typeof window === 'undefined' || isSoundMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const play = () => {
      const now = ctx.currentTime;
      const notes = NOTES[kind] ?? NOTES.alert;
      notes.forEach((freq, i) => {
        const start = now + i * 0.11;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        const overtoneGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.22, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);

        overtoneGain.gain.setValueAtTime(0.001, start);
        overtoneGain.gain.exponentialRampToValueAtTime(0.05, start + 0.018);
        overtoneGain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

        osc.connect(gain);
        overtone.connect(overtoneGain);
        gain.connect(ctx.destination);
        overtoneGain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 0.32);
        overtone.stop(start + 0.24);
      });
    };
    if (ctx.state === 'suspended') {
      void ctx.resume().then(play).catch(() => undefined);
    } else {
      play();
    }
  } catch {
    /* audio blocked before user gesture */
  }
}
