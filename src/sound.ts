import { hapticise } from "./fx";
import { store } from "./store";

// Small synthesised blips. Nothing plays until the player has tapped once.
let ac: AudioContext | null = null;
let muted = store.get("muted", false);

export function unlockAudio() {
  if (ac) { if (ac.state === "suspended") void ac.resume(); return; }
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ac = new Ctor();
  } catch { ac = null; }
}
export const isMuted = () => muted;
export function setMuted(m: boolean) { muted = m; store.set("muted", m); }

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.08, delay = 0, slide?: number) {
  if (!ac || muted) return;
  const t = ac.currentTime + Math.max(0, delay);
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  slide() { tone(900, 0.25, "sine", 0.03, 0, 500); },
  bump() { tone(140, 0.12, "triangle", 0.09, 0, 90); },
  push() { tone(300, 0.2, "triangle", 0.06, 0, 180); },
  crack() { tone(1800, 0.05, "square", 0.02); tone(1200, 0.06, "square", 0.02, 0.04); },
  splash() { tone(500, 0.35, "sine", 0.07, 0, 120); },
  fill() { tone(220, 0.2, "sine", 0.06, 0, 330); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, "triangle", 0.06, i * 0.09)); },
  undo() { tone(600, 0.07, "sine", 0.04, 0, 400); },
};
hapticise(sfx as unknown as Record<string, unknown>);
