(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  /* ---------- Storage (never throws) ---------- */

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem('breathe:' + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('breathe:' + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    },
  };

  /* ---------- Patterns ---------- */

  const PATTERNS = {
    box: {
      name: 'Box breathing',
      tag: 'Focus',
      phases: [['in', 4], ['hold', 4], ['out', 4], ['rest', 4]],
      about: 'Four equal sides: in, hold, out, hold. Used by pilots, athletes and first responders to steady attention under pressure. The even count gives a busy mind just enough to do, so racing thoughts settle.',
      how: 'Breathe in through your nose for 4, hold softly for 4, breathe out for 4, then rest empty for 4. Good before a meeting, an exam, or a difficult conversation.',
    },
    relax: {
      name: '4-7-8 Relax',
      tag: 'Sleep',
      phases: [['in', 4], ['hold', 7], ['out', 8]],
      about: 'A slow rhythm built around a long exhale, which nudges the body toward rest. Many people use it in bed with the lights off, or to come down after a stressful moment.',
      how: 'Breathe in quietly through your nose for 4, hold for 7, then breathe out through your mouth for 8 with a soft whoosh. If the hold feels long, start with a 1 minute session; it gets easier with practice.',
    },
    coherent: {
      name: 'Coherent breathing',
      tag: 'Balance',
      phases: [['in', 5.5], ['out', 5.5]],
      about: 'About five and a half breaths per minute, the pace at which heart rate variability tends to peak. No holds, just a smooth, even wave. A good everyday practice for balance and winding down after work.',
      how: 'Breathe in through your nose for 5.5 seconds and out for 5.5, letting each breath turn over without a pause. Keep it light and quiet rather than deep and forced.',
    },
    energize: {
      name: 'Energize',
      tag: 'Reset',
      phases: [['in', 2], ['top', 1], ['out', 4]],
      about: 'Based on the physiological sigh: a full inhale, a short second sip of air, then a long exhale. It reopens the lungs and clears stale air, a quick reset when you feel flat, foggy, or tense.',
      how: 'Breathe in through your nose, then sip in a little more on top, then let it all go slowly through your mouth. A minute or two is usually enough.',
    },
    custom: {
      name: 'Custom',
      tag: 'Your counts',
      phases: null,
      about: 'Set your own counts. As a rule of thumb, an exhale longer than the inhale tends to calm you down, and equal counts tend to steady focus.',
      how: 'Use the steppers to choose seconds for breathing in, holding, breathing out, and holding empty. Either hold can be 0 to skip it.',
    },
  };
  const ORDER = ['box', 'relax', 'coherent', 'energize', 'custom'];
  const LENGTHS = [1, 3, 5, 10, 0]; // 0 = until stopped
  const CUSTOM_FIELDS = [
    { key: 'in', label: 'In', min: 1 },
    { key: 'hold', label: 'Hold', min: 0 },
    { key: 'out', label: 'Out', min: 1 },
    { key: 'rest', label: 'Hold', min: 0 },
  ];
  const CUSTOM_MAX = 20;
  const STEP = 0.5;

  const LABEL = { in: 'Breathe in', top: 'A little more', hold: 'Hold', rest: 'Hold', out: 'Breathe out' };
  const RHYTHM_WORD = { in: 'In', top: 'top up', hold: 'hold', rest: 'hold', out: 'out' };

  const numFmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
  const intFmt = new Intl.NumberFormat();

  /* ---------- State ---------- */

  const state = {
    pattern: store.get('pattern', 'box'),
    minutes: store.get('minutes', 3),
    sound: !!store.get('sound', false),
    vibrate: !!store.get('vibrate', false),
    custom: store.get('custom', { in: 4, hold: 2, out: 6, rest: 0 }),
  };
  if (!PATTERNS[state.pattern]) state.pattern = 'box';
  if (!LENGTHS.includes(state.minutes)) state.minutes = 3;
  {
    const c = state.custom && typeof state.custom === 'object' ? state.custom : {};
    const clean = {};
    CUSTOM_FIELDS.forEach((f) => {
      const v = Number(c[f.key]);
      clean[f.key] = Number.isFinite(v) ? Math.min(CUSTOM_MAX, Math.max(f.min, Math.round(v / STEP) * STEP)) : (f.min ? 4 : 0);
    });
    state.custom = clean;
  }

  const canVibrate = typeof navigator.vibrate === 'function';
  if (!canVibrate) state.vibrate = false;

  const reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reducedMotion = () => !!(reduceMQ && reduceMQ.matches);

  function phasesFor(key) {
    if (key === 'custom') {
      const c = state.custom;
      return [['in', c.in], ['hold', c.hold], ['out', c.out], ['rest', c.rest]];
    }
    return PATTERNS[key].phases;
  }

  function rhythmText(key) {
    return phasesFor(key)
      .filter(([, s]) => s > 0)
      .map(([t, s]) => `${RHYTHM_WORD[t]} ${numFmt.format(s)}s`)
      .join(', ');
  }

  /* ---------- Elements ---------- */

  const app = $('app');
  const stage = $('stage');
  const phaseEl = $('phase');
  const countEl = $('count');
  const ringBar = $('ringBar');
  const hudTime = $('hudTime');
  const hudCycle = $('hudCycle');
  const picker = $('picker');
  const lengths = $('lengths');
  const customBox = $('custom');
  const customGrid = $('customGrid');
  const soundBtn = $('soundBtn');
  const vibeBtn = $('vibeBtn');
  const beginBtn = $('beginBtn');
  const pauseBtn = $('pauseBtn');
  const pauseLabel = $('pauseLabel');
  const stopBtn = $('stopBtn');
  const infoSheet = $('infoSheet');
  const doneSheet = $('doneSheet');

  /* ---------- Roving radio groups ---------- */

  function radioGroup(container, items, onPick) {
    container.addEventListener('keydown', (e) => {
      const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
      if (!keys.includes(e.key)) return;
      const btns = [...container.querySelectorAll('[role="radio"]')];
      let i = btns.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = btns.length - 1;
      else i = (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length;
      btns[i].focus();
      onPick(items[i]);
    });
  }

  function syncRadios(container, isChecked) {
    container.querySelectorAll('[role="radio"]').forEach((b) => {
      const on = isChecked(b.dataset.value);
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }

  /* ---------- Build setup UI ---------- */

  ORDER.forEach((key) => {
    const p = PATTERNS[key];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pick';
    b.setAttribute('role', 'radio');
    b.dataset.value = key;
    b.innerHTML = `<b></b><small></small>`;
    b.querySelector('b').textContent = key === 'relax' ? '4-7-8' : key === 'box' ? 'Box' : key === 'coherent' ? 'Coherent' : p.name;
    b.querySelector('small').textContent = p.tag;
    b.setAttribute('aria-label', `${p.name}, ${p.tag}`);
    b.addEventListener('click', () => choosePattern(key));
    picker.appendChild(b);
  });
  radioGroup(picker, ORDER, choosePattern);

  LENGTHS.forEach((m) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.value = String(m);
    b.textContent = m ? intFmt.format(m) : 'No limit';
    b.setAttribute('aria-label', m ? `${m} minute${m === 1 ? '' : 's'}` : 'No limit, until I stop');
    b.addEventListener('click', () => chooseLength(m));
    lengths.appendChild(b);
  });
  radioGroup(lengths, LENGTHS, chooseLength);

  CUSTOM_FIELDS.forEach((f, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'step';
    const label = idx === 1 ? 'Hold' : idx === 3 ? 'Hold empty' : f.label;
    wrap.innerHTML = `
      <span class="step__label"></span>
      <output class="step__val" aria-live="polite"></output>
      <span class="step__btns">
        <button type="button" class="step__btn" data-d="-1">&minus;</button>
        <button type="button" class="step__btn" data-d="1">+</button>
      </span>`;
    wrap.querySelector('.step__label').textContent = idx === 3 ? 'Hold' : f.label;
    const [minus, plus] = wrap.querySelectorAll('.step__btn');
    minus.setAttribute('aria-label', `Shorter ${label.toLowerCase()}`);
    plus.setAttribute('aria-label', `Longer ${label.toLowerCase()}`);
    wrap.querySelector('output').setAttribute('aria-label', `${label} seconds`);
    const bump = (d) => {
      const v = state.custom[f.key] + d * STEP;
      state.custom[f.key] = Math.min(CUSTOM_MAX, Math.max(f.min, v));
      store.set('custom', state.custom);
      render();
    };
    minus.addEventListener('click', () => bump(-1));
    plus.addEventListener('click', () => bump(1));
    wrap.dataset.key = f.key;
    customGrid.appendChild(wrap);
  });

  if (!canVibrate) {
    vibeBtn.disabled = true;
    vibeBtn.title = 'Vibration is not available on this device';
    $('vibeLabel').textContent = 'No vibration';
  }

  /* ---------- Render ---------- */

  function render() {
    syncRadios(picker, (v) => v === state.pattern);
    syncRadios(lengths, (v) => Number(v) === state.minutes);

    const p = PATTERNS[state.pattern];
    $('introName').textContent = p.name;
    $('introRhythm').textContent = rhythmText(state.pattern);

    customBox.hidden = state.pattern !== 'custom';
    customGrid.querySelectorAll('.step').forEach((w) => {
      const f = CUSTOM_FIELDS.find((x) => x.key === w.dataset.key);
      const v = state.custom[f.key];
      w.querySelector('output').textContent = numFmt.format(v);
      const [minus, plus] = w.querySelectorAll('.step__btn');
      minus.disabled = v <= f.min;
      plus.disabled = v >= CUSTOM_MAX;
    });

    soundBtn.setAttribute('aria-pressed', String(state.sound));
    vibeBtn.setAttribute('aria-pressed', String(state.vibrate));
  }

  function choosePattern(key) {
    state.pattern = key;
    store.set('pattern', key);
    render();
  }

  function chooseLength(m) {
    state.minutes = m;
    store.set('minutes', m);
    render();
  }

  /* ---------- Stats ---------- */

  function dayKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadStats() {
    const s = store.get('stats', null);
    return {
      sessions: s && Number.isFinite(s.sessions) ? s.sessions : 0,
      ms: s && Number.isFinite(s.ms) ? s.ms : 0,
      days: s && Array.isArray(s.days) ? s.days.filter((d) => typeof d === 'string') : [],
    };
  }

  function streakOf(days) {
    const set = new Set(days);
    const d = new Date();
    if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (set.has(dayKey(d))) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  function recordSession(ms) {
    const s = loadStats();
    s.sessions += 1;
    s.ms += ms;
    const today = dayKey(new Date());
    if (!s.days.includes(today)) s.days.push(today);
    s.days = s.days.sort().slice(-400);
    store.set('stats', s);
    return s;
  }

  function renderStats() {
    const s = loadStats();
    const el = $('stats');
    if (!s.sessions) {
      el.textContent = 'No sessions yet';
      return;
    }
    const mins = Math.round(s.ms / 60000);
    const streak = streakOf(s.days);
    const parts = [
      `<b>${intFmt.format(s.sessions)}</b> session${s.sessions === 1 ? '' : 's'}`,
      `<b>${intFmt.format(mins)}</b> min`,
    ];
    if (streak) parts.push(`<b>${intFmt.format(streak)}</b>-day streak`);
    el.innerHTML = parts.join(', ');
  }

  /* ---------- Audio cues (Web Audio, no files) ---------- */

  let audioCtx = null;
  function ensureAudio() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (e) { return null; }
  }

  const NOTES = {
    in: [261.63, 392.0],     // C4 + G4, rising
    top: [329.63, 493.88],   // E4 + B4
    hold: [349.23, 523.25],  // F4 + C5
    rest: [293.66, 440.0],   // D4 + A4
    out: [196.0, 293.66],    // G3 + D4, falling
    done: [261.63, 329.63, 392.0, 523.25],
  };

  function tone(type) {
    const c = ensureAudio();
    if (!c) return;
    try {
      const t0 = c.currentTime + 0.03;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1500;
      filter.connect(c.destination);
      const notes = NOTES[type] || NOTES.hold;
      const arpeggio = type === 'done';
      notes.forEach((freq, i) => {
        const start = t0 + (arpeggio ? i * 0.22 : 0);
        const peak = arpeggio ? 0.05 : (i === 0 ? 0.075 : 0.03);
        const len = arpeggio ? 2.8 : 2.2;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(peak, start + (type === 'in' ? 0.35 : 0.1));
        g.gain.exponentialRampToValueAtTime(0.0001, start + len);
        g.connect(filter);
        const o = c.createOscillator();
        o.type = 'sine';
        const bend = type === 'in' || type === 'top' ? 0.985 : type === 'out' ? 1.015 : 1;
        o.frequency.setValueAtTime(freq * bend, start);
        o.frequency.linearRampToValueAtTime(freq, start + 0.7);
        o.connect(g);
        o.start(start);
        o.stop(start + len + 0.05);
      });
    } catch (e) { /* audio is optional */ }
  }

  const VIBES = { in: 35, top: 15, hold: 12, rest: 12, out: [20, 70, 20], done: [40, 90, 40, 90, 60] };

  function cue(type) {
    if (state.vibrate && canVibrate) {
      try { navigator.vibrate(VIBES[type] || 15); } catch (e) { /* ignore */ }
    }
    if (state.sound) tone(type);
  }

  soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    store.set('sound', state.sound);
    render();
    if (state.sound) tone('in');
  });

  vibeBtn.addEventListener('click', () => {
    if (!canVibrate) return;
    state.vibrate = !state.vibrate;
    store.set('vibrate', state.vibrate);
    render();
    if (state.vibrate) { try { navigator.vibrate(30); } catch (e) { /* ignore */ } }
  });

  /* ---------- Screen Wake Lock ---------- */

  let wakeLock = null;
  async function holdScreen() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch (e) { wakeLock = null; }
  }
  function releaseScreen() {
    try { if (wakeLock) wakeLock.release(); } catch (e) { /* ignore */ }
    wakeLock = null;
  }

  /* ---------- Breathing engine ---------- */

  const ease = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
  let session = null;

  function buildTimeline(phases, reduce) {
    const MIN = reduce ? 0.86 : 0.55;
    const MAX = 1;
    const list = phases.filter(([, s]) => s > 0);
    let s = MIN;
    let t = 0;
    const out = list.map(([type, secs], i) => {
      let to = s;
      if (type === 'in') to = list[i + 1] && list[i + 1][0] === 'top' ? MIN + (MAX - MIN) * 0.78 : MAX;
      else if (type === 'top') to = MAX;
      else if (type === 'out') to = MIN;
      const ph = { type, ms: secs * 1000, start: t, from: s, to };
      s = to;
      t += ph.ms;
      return ph;
    });
    return { phases: out, cycleMs: t, min: MIN, max: MAX };
  }

  function setOrb(s, tl) {
    stage.style.setProperty('--s', s.toFixed(4));
    if (tl && reducedMotion()) {
      const k = (s - tl.min) / (tl.max - tl.min);
      stage.style.setProperty('--o', (0.5 + 0.5 * k).toFixed(3));
    } else {
      stage.style.setProperty('--o', '1');
    }
  }

  function fmtClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function setMode(mode) {
    app.dataset.mode = mode;
    document.body.classList.toggle('in-session', mode !== 'idle');
    pauseLabel.textContent = mode === 'paused' ? 'Resume' : 'Pause';
  }

  function begin() {
    if (session) return;
    const reduce = reducedMotion();
    const tl = buildTimeline(phasesFor(state.pattern), reduce);
    if (!tl.cycleMs) return;
    const totalMs = state.minutes
      ? Math.max(1, Math.round((state.minutes * 60000) / tl.cycleMs)) * tl.cycleMs
      : 0;
    if (state.sound) ensureAudio();
    session = {
      ...tl,
      totalMs,
      elapsed: 0,
      last: performance.now(),
      running: true,
      key: -1,
      cycle: 0,
      countText: '',
      hudText: '',
      cycleText: '',
      phase: null,
    };
    setMode('running');
    ringBar.style.strokeDashoffset = '100';
    holdScreen();
    pauseBtn.focus({ preventScroll: true });
  }

  function pause() {
    if (!session || !session.running) return;
    session.running = false;
    setMode('paused');
    phaseEl.textContent = 'Paused';
    countEl.textContent = '';
    session.countText = '';
    releaseScreen();
  }

  function resume() {
    if (!session || session.running) return;
    if (state.sound) ensureAudio();
    session.running = true;
    session.last = performance.now();
    setMode('running');
    if (session.phase) phaseEl.textContent = LABEL[session.phase.type];
    holdScreen();
  }

  function finish(completed) {
    if (!session) return;
    const ms = completed ? session.totalMs : session.elapsed;
    const breaths = completed
      ? Math.round(session.totalMs / session.cycleMs)
      : Math.floor(session.elapsed / session.cycleMs);
    session = null;
    releaseScreen();
    setMode('idle');
    phaseEl.textContent = '';
    countEl.textContent = '';
    stage.dataset.phase = 'in';
    if (completed) cue('done');

    if (completed || ms >= 30000) {
      const s = recordSession(ms);
      renderStats();
      showDone(completed, ms, breaths, streakOf(s.days));
    } else {
      beginBtn.focus({ preventScroll: true });
    }
  }

  function showDone(completed, ms, breaths, streak) {
    $('doneTitle').textContent = completed ? 'Session complete' : 'Session saved';
    let dur;
    try {
      dur = ms < 60000
        ? new Intl.NumberFormat(undefined, { style: 'unit', unit: 'second', unitDisplay: 'long' }).format(Math.round(ms / 1000))
        : new Intl.NumberFormat(undefined, { style: 'unit', unit: 'minute', unitDisplay: 'long', maximumFractionDigits: 1 }).format(ms / 60000);
    } catch (e) {
      dur = ms < 60000 ? `${Math.round(ms / 1000)} seconds` : `${numFmt.format(ms / 60000)} minutes`;
    }
    $('doneBody').textContent = `You breathed for ${dur}: ${intFmt.format(breaths)} full breath${breaths === 1 ? '' : 's'}.`;
    $('doneStreak').textContent = streak > 1
      ? `That makes ${intFmt.format(streak)} days in a row.`
      : 'Come back tomorrow to start a streak.';
    openSheet(doneSheet);
  }

  function step(now) {
    const s = session;
    const dt = Math.min(Math.max(now - s.last, 0), 1000);
    s.last = now;
    if (!s.running) return;
    s.elapsed += dt;
    const e = s.elapsed;
    if (s.totalMs && e >= s.totalMs) {
      finish(true);
      return;
    }
    const cycle = Math.floor(e / s.cycleMs);
    const within = e - cycle * s.cycleMs;
    let i = s.phases.findIndex((p) => within < p.start + p.ms);
    if (i < 0) i = s.phases.length - 1;
    const p = s.phases[i];
    const t = Math.min(1, Math.max(0, (within - p.start) / p.ms));
    setOrb(p.from + (p.to - p.from) * ease(t), s);

    const key = cycle * 100 + i;
    if (key !== s.key) {
      s.key = key;
      s.cycle = cycle;
      s.phase = p;
      phaseEl.textContent = LABEL[p.type];
      stage.dataset.phase = p.type === 'top' ? 'in' : p.type === 'rest' ? 'hold' : p.type;
      cue(p.type);
    }

    const left = String(Math.max(1, Math.ceil((p.ms - (within - p.start)) / 1000)));
    if (left !== s.countText) { s.countText = left; countEl.textContent = left; }

    const progress = s.totalMs ? e / s.totalMs : within / s.cycleMs;
    ringBar.style.strokeDashoffset = (100 - progress * 100).toFixed(2);

    const hud = s.totalMs ? `${fmtClock(s.totalMs - e)} left` : `${fmtClock(e)} elapsed`;
    if (hud !== s.hudText) { s.hudText = hud; hudTime.textContent = hud; }
    const cyc = s.totalMs
      ? `Breath ${intFmt.format(cycle + 1)} of ${intFmt.format(Math.round(s.totalMs / s.cycleMs))}`
      : `Breath ${intFmt.format(cycle + 1)}`;
    if (cyc !== s.cycleText) { s.cycleText = cyc; hudCycle.textContent = cyc; }
  }

  function idle(now) {
    if (reducedMotion()) { setOrb(0.9); return; }
    // slow, gentle resting breath while choosing
    setOrb(0.74 + 0.06 * Math.sin((now / 9000) * Math.PI * 2));
  }

  function frame(now) {
    if (session) step(now);
    else idle(now);
    requestAnimationFrame(frame);
  }

  /* ---------- Sheets ---------- */

  function openSheet(d) {
    if (typeof d.showModal === 'function') {
      if (!d.open) d.showModal();
    } else {
      d.setAttribute('open', '');
    }
  }
  [infoSheet, doneSheet].forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  });
  doneSheet.addEventListener('close', () => beginBtn.focus({ preventScroll: true }));

  $('infoBtn').addEventListener('click', () => {
    const p = PATTERNS[state.pattern];
    $('infoTitle').textContent = p.name;
    $('infoRhythm').textContent = rhythmText(state.pattern);
    $('infoAbout').textContent = p.about;
    $('infoHow').textContent = p.how;
    openSheet(infoSheet);
  });

  /* ---------- Controls ---------- */

  beginBtn.addEventListener('click', begin);
  pauseBtn.addEventListener('click', () => (session && session.running ? pause() : resume()));
  stopBtn.addEventListener('click', () => finish(false));

  document.addEventListener('keydown', (e) => {
    if (infoSheet.open || doneSheet.open) return;
    const tag = (e.target && e.target.tagName) || '';
    if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') {
      e.preventDefault();
      if (!session) begin();
      else if (session.running) pause();
      else resume();
    } else if (e.key === 'Escape' && session) {
      finish(false);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (session && session.running) pause();
    } else if (session && session.running) {
      holdScreen();
    }
  });

  /* ---------- Boot ---------- */

  render();
  renderStats();
  requestAnimationFrame(frame);

  // Shortcut support: ./?start=box (from the app's install shortcuts)
  try {
    const params = new URLSearchParams(location.search);
    const start = params.get('start');
    if (start && PATTERNS[start]) {
      choosePattern(start);
      history.replaceState(null, '', location.pathname);
      requestAnimationFrame(() => begin());
    }
  } catch (e) { /* ignore */ }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
