export function playAlertSound(
  type: 'chime' | 'beep' | 'sonar' | 'bell' = 'chime',
  volumePct = 65
): void {
  if (typeof window === 'undefined') return;
  const vol = Math.max(0, Math.min(1, volumePct / 100)) * 0.25;
  if (vol <= 0) return;

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (freq: number, start: number, dur: number, wave: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.05);
    };

    if (type === 'chime') {
      tone(587.33, 0, 0.22, 'sine');
      tone(880, 0.12, 0.32, 'sine');
    } else if (type === 'beep') {
      tone(980, 0, 0.1, 'triangle');
      tone(980, 0.14, 0.12, 'triangle');
    } else if (type === 'sonar') {
      tone(520, 0, 0.45, 'sine');
    } else if (type === 'bell') {
      tone(1046.5, 0, 0.45, 'sine');
      tone(1567.98, 0, 0.3, 'triangle');
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // ignore autoplay restriction
  }
}
