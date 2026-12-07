export function createMatchAudio() {
  let ctx = null;
  let masterGain = null;
  let ambientGain = null;
  let ambientFilter = null;
  let muted = false;
  let unlocked = false;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.72;
      masterGain.connect(ctx.destination);
      startAmbientBed();
      unlocked = true;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function createNoiseBuffer(durationSec) {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      data[i] = last * 2.6;
    }
    return buffer;
  }

  function startAmbientBed() {
    if (!ctx || !masterGain) return;
    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(2.5);
    source.loop = true;

    ambientFilter = ctx.createBiquadFilter();
    ambientFilter.type = 'bandpass';
    ambientFilter.frequency.value = 540;
    ambientFilter.Q.value = 0.75;

    ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.045;

    source.connect(ambientFilter);
    ambientFilter.connect(ambientGain);
    ambientGain.connect(masterGain);
    source.start();
  }

  function unlock() {
    const audio = ensureContext();
    if (audio && audio.state === 'suspended') {
      audio.resume().catch(() => {});
    }
  }

  function toggleMute() {
    muted = !muted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.03);
    }
    return muted;
  }

  function playKickSound(power = 0.5) {
    if (muted || !unlocked || !ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, power));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + clamped * 55, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32 * clamped, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.14);

    // Crisp leather boot slap burst
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(0.08);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900 + clamped * 600;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16 * clamped, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(masterGain);
    noise.start(now);
  }

  function playWhistleBlast(startTime, duration) {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(2680, startTime);
    oscB.frequency.setValueAtTime(2795, startTime);

    lfo.frequency.value = 34;
    lfoGain.gain.value = 0.055;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.14, startTime + 0.02);
    gain.gain.setValueAtTime(0.13, startTime + Math.max(0.03, duration - 0.04));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(masterGain);

    oscA.start(startTime);
    oscB.start(startTime);
    lfo.start(startTime);
    oscA.stop(startTime + duration + 0.02);
    oscB.stop(startTime + duration + 0.02);
    lfo.stop(startTime + duration + 0.02);
  }

  function playWhistle(kind = 'kickoff') {
    if (muted || !unlocked || !ctx) return;
    const now = ctx.currentTime + 0.01;
    if (kind === 'fulltime') {
      playWhistleBlast(now, 0.19);
      playWhistleBlast(now + 0.25, 0.19);
      playWhistleBlast(now + 0.52, 0.56);
    } else if (kind === 'goal') {
      playWhistleBlast(now, 0.44);
    } else if (kind === 'short') {
      playWhistleBlast(now, 0.16);
    } else {
      playWhistleBlast(now, 0.26);
    }
  }

  function playPostClang(intensity = 0.7) {
    if (muted || !unlocked || !ctx) return;
    const now = ctx.currentTime;
    for (const freq of [430, 920, 1610]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.11 * intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.34);
    }
  }

  function playNetSwish(intensity = 0.8) {
    if (muted || !unlocked || !ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(0.24);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1600, now);
    hp.frequency.exponentialRampToValueAtTime(620, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(masterGain);
    src.start(now);
  }

  function playCrowdReaction(kind = 'goal') {
    if (muted || !unlocked || !ctx || !ambientGain || !ambientFilter) return;
    const now = ctx.currentTime;
    const peak = kind === 'goal' ? 0.34 : 0.26;
    const hold = kind === 'goal' ? 2.2 : 1.7;
    ambientGain.gain.cancelScheduledValues(now);
    ambientGain.gain.setValueAtTime(ambientGain.gain.value, now);
    ambientGain.gain.linearRampToValueAtTime(peak, now + 0.22);
    ambientGain.gain.setTargetAtTime(0.05, now + hold, 0.7);

    ambientFilter.frequency.cancelScheduledValues(now);
    ambientFilter.frequency.setValueAtTime(ambientFilter.frequency.value, now);
    ambientFilter.frequency.linearRampToValueAtTime(1180, now + 0.28);
    ambientFilter.frequency.setTargetAtTime(540, now + hold, 0.65);
  }

  function handleMatchEvents(events) {
    if (!events || events.length === 0) return;
    for (const ev of events) {
      if (ev.type === 'kick') playKickSound(ev.power);
      else if (ev.type === 'bounce') playKickSound(ev.intensity * 0.35);
      else if (ev.type === 'whistle') playWhistle(ev.kind);
      else if (ev.type === 'post') playPostClang(ev.intensity);
      else if (ev.type === 'net') playNetSwish(ev.intensity);
      else if (ev.type === 'crowd') playCrowdReaction(ev.kind);
    }
  }

  return {
    unlock,
    toggleMute,
    isMuted: () => muted,
    playKickSound,
    playWhistle,
    playPostClang,
    playNetSwish,
    playCrowdReaction,
    handleMatchEvents,
  };
}
