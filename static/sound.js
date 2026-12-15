(() => {
  let enabled = false;
  try {
    enabled = localStorage.getItem("planet-war-audio") === "on";
  } catch {}
  const toggle = document.querySelector("[data-sound]");
  let context;
  function refresh() {
    if (!toggle) return;
    toggle.textContent = enabled ? "Sound on" : "Sound off";
    toggle.setAttribute("aria-pressed", String(enabled));
  }
  function unlock() {
    if (!enabled) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    context ||= new Audio();
    if (context.state === "suspended") context.resume().catch(() => {});
  }
  function cue(type) {
    if (!enabled || context?.state !== "running") return;
    const time = context.currentTime;
    const tone = context.createOscillator();
    const gain = context.createGain();
    const frequencies = {
      select: [330, 440],
      launch: [65, 118],
      impact: [140, 44],
    };
    const [start, end] = frequencies[type] || frequencies.select;
    const duration = type === "select" ? 0.12 : 0.41;
    tone.type = type === "impact" ? "triangle" : "sine";
    tone.frequency.setValueAtTime(start, time);
    tone.frequency.exponentialRampToValueAtTime(end, time + duration);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.exponentialRampToValueAtTime(0.095, time + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    tone.connect(gain).connect(context.destination);
    tone.start(time);
    tone.stop(time + duration);
  }
  document.addEventListener("pointerdown", unlock);
  document.addEventListener("keydown", unlock);
  toggle?.addEventListener("click", () => {
    enabled = !enabled;
    try {
      localStorage.setItem("planet-war-audio", enabled ? "on" : "off");
    } catch {}
    unlock();
    refresh();
    cue("select");
  });
  document
    .querySelectorAll(".menu-action")
    .forEach((action) => action.addEventListener("focus", () => cue("select")));
  window.addEventListener("planetwar:cue", (event) => cue(event.detail));
  refresh();
})();
