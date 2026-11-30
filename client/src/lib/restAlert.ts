// Rest-over alert: a short chime and a buzz. Browsers only play sound after a tap, so logging a set primes the audio.
let ctx: AudioContext | null = null;

export function primeAudio() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch { /* no audio */ }
}

function chime() {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  [0, 0.22].forEach((d, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = "sine"; o.frequency.value = i ? 1175 : 880;
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
    o.connect(g).connect(ctx!.destination);
    o.start(t0 + d); o.stop(t0 + d + 0.2);
  });
}

export type RestAlertMode = "both" | "buzz" | "off";

export async function restAlert(mode: RestAlertMode, next?: string) {
  if (mode === "off") return;
  if (mode === "both") chime();
  try { navigator.vibrate?.([220, 90, 220]); } catch { /* not supported (iPhone) */ }
  // App in the background on Android/desktop: a local notification (needs notifications allowed; no server involved).
  if (document.hidden && "Notification" in window && Notification.permission === "granted") {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const body = next ? `Next: ${next}` : "Time for your next set.";
      if (reg) await reg.showNotification("Rest's up", { body, tag: "rest-timer" });
      else new Notification("Rest's up", { body, tag: "rest-timer" });
    } catch { /* ignore */ }
  }
}
