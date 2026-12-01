export function formatLKR(amount) {
  const numeric = Number(amount || 0);
  return `LKR ${numeric.toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getCurrentMonth() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(isoString) {
  if (!isoString) return '—';
  const dt = new Date(`${isoString}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleDateString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function getApiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  return (
    err?.response?.data?.error ||
    err?.response?.data?.msg ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

/**
 * Play crisp Web Audio API tones on QR attendance scan.
 * - success: clean rising two-note chime
 * - warning: distinct double-beep alert for unpaid fees
 * - error: low buzz tone
 */
export function playScanBeep(type = 'success') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const playTone = (freq, startOffset, duration, wave = 'sine', gainVal = 0.16) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(gainVal, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    };

    if (type === 'warning') {
      playTone(660, 0, 0.14, 'triangle', 0.2);
      playTone(440, 0.16, 0.22, 'triangle', 0.22);
    } else if (type === 'error') {
      playTone(220, 0, 0.25, 'sawtooth', 0.12);
    } else {
      playTone(587.33, 0, 0.1, 'sine', 0.15);
      playTone(880, 0.1, 0.16, 'sine', 0.18);
    }

    setTimeout(() => {
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }, 650);
  } catch {
    // Web Audio API unavailable or blocked by browser autoplay policy
  }
}
