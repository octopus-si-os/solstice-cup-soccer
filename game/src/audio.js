export function createMatchAudio() {
  let ctx = null, master = null, ambGain = null, ambFilter = null, muted = false, unlocked = false;
  const ready = () => !muted && unlocked && ctx;

  function noiseBuf(sec) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.08 * (Math.random() * 2 - 1)) / 1.08; d[i] = last * 2.6; }
    return buf;
  }

  function burstNoise(sec, type, f0, f1, peak, dur) {
    const now = ctx.currentTime, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf(sec); flt.type = type; flt.frequency.setValueAtTime(f0, now);
    if (f1) flt.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(peak, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt); flt.connect(g); g.connect(master); src.start(now);
  }

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.72; master.connect(ctx.destination);
      const src = ctx.createBufferSource(); src.buffer = noiseBuf(2.5); src.loop = true;
      ambFilter = ctx.createBiquadFilter(); ambFilter.type = 'bandpass'; ambFilter.frequency.value = 540; ambFilter.Q.value = 0.75;
      ambGain = ctx.createGain(); ambGain.gain.value = 0.045;
      src.connect(ambFilter); ambFilter.connect(ambGain); ambGain.connect(master); src.start();
      unlocked = true;
    } catch { ctx = null; }
    return ctx;
  }

  const unlock = () => { const a = ensure(); if (a && a.state === 'suspended') a.resume().catch(() => {}); };
  const toggleMute = () => { muted = !muted; if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.03); return muted; };

  function playKickSound(power = 0.5) {
    if (!ready()) return;
    const now = ctx.currentTime, c = Math.max(0.15, Math.min(1, power));
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(145 + c * 55, now); osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.32 * c, now + 0.008); g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g); g.connect(master); osc.start(now); osc.stop(now + 0.14);
    burstNoise(0.08, 'bandpass', 900 + c * 600, null, 0.16 * c, 0.065);
  }

  function playTackleThump(clean = true) {
    if (!ready()) return;
    const now = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(clean ? 115 : 88, now); osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
    g.gain.setValueAtTime(0.28, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g); g.connect(master); osc.start(now); osc.stop(now + 0.16);
    burstNoise(0.18, 'bandpass', 620, 240, 0.22, 0.17);
  }

  function blast(t0, dur) {
    const a = ctx.createOscillator(), b = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
    a.frequency.setValueAtTime(2680, t0); b.frequency.setValueAtTime(2795, t0); lfo.frequency.value = 34; lg.gain.value = 0.055;
    lfo.connect(lg); lg.connect(g.gain);
    g.gain.setValueAtTime(0.001, t0); g.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
    g.gain.setValueAtTime(0.13, t0 + Math.max(0.03, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    a.connect(g); b.connect(g); g.connect(master);
    a.start(t0); b.start(t0); lfo.start(t0); a.stop(t0 + dur + 0.02); b.stop(t0 + dur + 0.02); lfo.stop(t0 + dur + 0.02);
  }

  function playWhistle(kind = 'kickoff') {
    if (!ready()) return;
    const t = ctx.currentTime + 0.01;
    if (kind === 'fulltime') { blast(t, 0.19); blast(t + 0.25, 0.19); blast(t + 0.52, 0.56); }
    else if (kind === 'foul') { blast(t, 0.15); blast(t + 0.2, 0.34); }
    else blast(t, kind === 'goal' ? 0.44 : kind === 'short' ? 0.16 : 0.26);
  }

  function playPostClang(intensity = 0.7) {
    if (!ready()) return;
    const now = ctx.currentTime;
    for (const f of [430, 920, 1610, 2240]) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.105 * intensity, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g); g.connect(master); osc.start(now); osc.stop(now + 0.38);
    }
  }

  const playNetSwish = (i = 0.8) => { if (ready()) burstNoise(0.24, 'highpass', 1600, 620, 0.18 * i, 0.22); };

  function playCrowdReaction(kind = 'goal') {
    if (!ready() || !ambGain || !ambFilter) return;
    const now = ctx.currentTime, hold = kind === 'goal' ? 2.2 : kind === 'foul' ? 0.9 : 1.7;
    ambGain.gain.cancelScheduledValues(now); ambGain.gain.setValueAtTime(ambGain.gain.value, now);
    ambGain.gain.linearRampToValueAtTime(kind === 'goal' ? 0.34 : kind === 'foul' ? 0.18 : 0.26, now + 0.22);
    ambGain.gain.setTargetAtTime(0.05, now + hold, 0.7);
    ambFilter.frequency.cancelScheduledValues(now); ambFilter.frequency.setValueAtTime(ambFilter.frequency.value, now);
    ambFilter.frequency.linearRampToValueAtTime(kind === 'foul' ? 420 : 1180, now + 0.28);
    ambFilter.frequency.setTargetAtTime(540, now + hold, 0.65);
  }

  function handleMatchEvents(events) {
    for (const ev of events || []) {
      if (ev.type === 'kick') playKickSound(ev.power);
      else if (ev.type === 'bounce') playKickSound(ev.intensity * 0.35);
      else if (ev.type === 'tackle') playTackleThump(ev.clean !== false);
      else if (ev.type === 'whistle') playWhistle(ev.kind);
      else if (ev.type === 'post') playPostClang(ev.intensity);
      else if (ev.type === 'net') playNetSwish(ev.intensity);
      else if (ev.type === 'crowd') playCrowdReaction(ev.kind);
    }
  }

  return { unlock, toggleMute, isMuted: () => muted, playKickSound, playTackleThump, playWhistle, playPostClang, playNetSwish, playCrowdReaction, handleMatchEvents };
}
