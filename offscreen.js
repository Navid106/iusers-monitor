chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action !== "playAlarm") return;
  const ctx = new AudioContext();
  const times = [0, 0.35, 1.2, 1.55, 2.4, 2.75];

  times.forEach((t, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = i % 2 === 0 ? 880 : 1174;
    gain.gain.setValueAtTime(0.001, ctx.currentTime + t);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + t);
    osc.stop(ctx.currentTime + t + 0.3);
  });

  setTimeout(() => ctx.close(), 3800);
});