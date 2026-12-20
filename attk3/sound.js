// ATTK III · original eight-pulse score, procedural instruments and court voices.
(() => {
  'use strict';
  const key = 'attk3.mixer.v1';
  const Audio = window.AudioContext || window.webkitAudioContext;
  let speech;
  try { speech = window.speechSynthesis; } catch {}
  const canSpeak = !!(speech && window.SpeechSynthesisUtterance);
  const prefs = { music: .5, sfx: .8, voice: .85, muted: false, advisor: '', marshal: '' };
  const clamp = n => Math.max(0, Math.min(1, n));
  const random = (lo, hi) => lo + (hi - lo) * Math.random();
  function apply(values) {
    for (const k of Object.keys(prefs)) {
      if (typeof values?.[k] !== typeof prefs[k]) continue;
      if (typeof prefs[k] !== 'number') prefs[k] = values[k];
      else if (Number.isFinite(values[k])) prefs[k] = clamp(values[k]);
    }
  }
  try { apply(JSON.parse(localStorage.getItem(key))); } catch {}

  let ctx, master, music, fx, noise, activeVoice, watchdog, clock;
  let paused = false, unlocked = false, tension = false, duck = false;
  let bar = 0, beat = 0, heat = 0, next = 0, speechAt = -Infinity;
  const bank = {}, instruments = {}, sounding = new Map();
  const level = (node, value, seconds = .04) => {
    const param = node.gain;
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(value, ctx.currentTime, seconds);
  };
  function mix() {
    if (!ctx) return;
    level(master, document.hidden || prefs.muted ? 0 : .87, .016);
    level(music, paused ? 0 : prefs.music * (duck ? .21 : .95), duck ? .06 : .18);
    level(fx, prefs.sfx * (duck ? .65 : 1));
  }
  function gain(dest, value = 1) {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(dest);
    return g;
  }
  function stage(bus, pan) {
    if (!pan || !ctx.createStereoPanner) return bus;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(bus);
    return p;
  }
  // Each non-looping source has a scheduled end. Track even future notes so
  // backgrounding, muting or a campaign reset cannot leave an old cue playing.
  function run(source, bus, t, length) {
    sounding.set(source, bus);
    source.onended = () => { sounding.delete(source); source.disconnect(); };
    source.start(t);
    source.stop(t + length);
  }
  function cut(bus, tail = 0) {
    if (!ctx) return;
    for (const [source, channel] of sounding) {
      if (!bus || bus === channel) {
        try { source.stop(ctx.currentTime + tail); } catch {}
      }
    }
  }
  function buffer(duration, rate, gen) {
    const b = ctx.createBuffer(1, Math.ceil(duration * rate), rate);
    const data = b.getChannelData(0);
    for (let n = 0; n < data.length; n++) data[n] = gen(n / rate, n);
    return b;
  }
  // A small bank of struck / plucked strings. Overtones decay at different
  // rates, with slightly stretched partials and a beating second string.
  function string(f, brightness, length) {
    const rate = 24000;
    const sample = buffer(length, rate, t => t < .08 ? .1 * random(-1, 1) * Math.exp(-t * 126) : 0);
    const data = sample.getChannelData(0);
    // Damped second-order oscillators keep the first touch inexpensive.
    for (let n = 0; n <= 12; n++) {
      const freq = n ? f * n * Math.sqrt(1 + .00013 * n * n) : f + 1.35;
      const w = 2 * Math.PI * freq / rate;
      const a = n ? Math.sin(n * .61) * Math.pow(n, -1.16 + brightness) : .145;
      const decay = Math.exp(-(n ? 2 + n ** 1.3 : 3.1) / length / rate);
      const c = 2 * decay * Math.cos(w), d = decay * decay;
      let prev = 0, v = a * decay * Math.sin(w);
      for (let i = 1; i < data.length; i++) {
        data[i] += v;
        const next = c * v - d * prev;
        prev = v;
        v = next;
      }
    }
    for (let i = 0; i < data.length; i++) data[i] *= Math.min(1, i * 270 / rate) * .49;
    return sample;
  }
  function setup() {
    ctx = new Audio({ latencyHint: 'interactive' });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 15;
    limiter.ratio.value = 5;
    limiter.attack.value = .006;
    limiter.release.value = .22;
    limiter.connect(ctx.destination);
    master = gain(limiter, 0);
    music = gain(master, 0);
    fx = gain(master, 0);
    // An asymmetric chamber with a short set of wall reflections.
    const hall = ctx.createConvolver();
    const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.74), ctx.sampleRate);
    for (let side = 0; side < 2; side++) {
      const data = impulse.getChannelData(side);
      for (let n = 0; n < data.length; n++) {
        const t = n / ctx.sampleRate;
        if (t > .027) data[n] = random(-1, 1) * .15 * Math.exp(-3.2 * t);
      }
      for (const d of [.049, .086, .152]) data[Math.floor((d + side * .008) * ctx.sampleRate)] += .7;
    }
    hall.buffer = impulse;
    hall.connect(master);
    music.connect(gain(hall, .42));
    fx.connect(gain(hall, .24));
    noise = buffer(2.3, 24000, () => random(-1, 1));
    for (const [name, partials] of Object.entries({
      dizi: [0, 1, .32, .105, .06, .07, .02, .015],
      erhu: [0, 1, .56, .42, .3, .17, .1, .082, .02, .051, .025],
      horn: [0, 1, .7, .32, .14, .13, .086, .05]
    })) {
      instruments[name] = ctx.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials));
    }
    bank.qin = [220, string(220, 0, 3.8)];
    bank.pipa = [370, string(370, .24, 2.25)];
    ctx.onstatechange = schedule;
    mix();
  }
  function envelope(bus, pan, t, peak, attack, length, shape = .001) {
    const node = gain(stage(bus, pan), 0);
    node.gain.setValueAtTime(0, t);
    node.gain.linearRampToValueAtTime(peak, t + attack);
    node.gain.exponentialRampToValueAtTime(Math.max(.000001, peak * shape), t + length);
    node.gain.linearRampToValueAtTime(0, t + length + .015);
    return node;
  }
  function pluck(bus, t, hz, volume, pan = 0, instrument = 'qin', length = 3) {
    const [base, sample] = bank[instrument];
    const src = ctx.createBufferSource();
    src.buffer = sample;
    src.playbackRate.value = hz / base;
    const duration = Math.min(length, sample.duration * base / hz);
    src.connect(envelope(bus, pan, t, volume, .004, duration, .16));
    run(src, bus, t, duration + .02);
  }
  function air(bus, t, filter, hz, endHz, volume, pan, length, attack = .006, q = 1) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(hz, t);
    f.frequency.exponentialRampToValueAtTime(endHz, t + length);
    f.Q.value = q;
    source.connect(f);
    f.connect(envelope(bus, pan, t, volume, attack, length, .018));
    run(source, bus, t, length + .02);
  }
  function tone(bus, t, hz, endHz, volume, pan, length, attack = .005, type = 'sine') {
    const src = ctx.createOscillator();
    if (instruments[type]) src.setPeriodicWave(instruments[type]);
    else src.type = type;
    src.frequency.setValueAtTime(hz, t);
    src.frequency.exponentialRampToValueAtTime(endHz, t + length * .55);
    src.connect(envelope(bus, pan, t, volume, attack, length));
    run(src, bus, t, length + .02);
  }
  function bell(bus, t, hz, volume, pan) {
    for (const [k, a, life] of [[1, .66, 2.5], [2.02, .35, 1.85], [2.76, .18, 1.34], [4.09, .14, .9], [5.45, .06, .51]]) {
      tone(bus, t, hz * k * 1.008, hz * k, volume * a, pan, life, .009);
    }
  }
  function drum(bus, t, volume, pan = 0, pitch = 1) {
    tone(bus, t, 119 * pitch, 64 * pitch, volume, pan, .6);
    tone(bus, t, 183 * pitch, 99 * pitch, volume * .53, pan, .33, .003, 'triangle');
    air(bus, t, 'lowpass', 2200, 240, volume * .7, pan, .17);
  }
  // Breath, bow pressure, pitch scoop and a vibrato that rolls in after attack.
  function windNote(bus, t, type, hz, volume, pan, duration) {
    const src = ctx.createOscillator(), vibrato = ctx.createOscillator();
    src.setPeriodicWave(instruments[type]);
    src.frequency.value = hz;
    src.detune.setValueAtTime(type === 'erhu' ? -115 : -41, t);
    src.detune.linearRampToValueAtTime(-12, t + .066);
    src.detune.linearRampToValueAtTime(0, t + .15);
    const depth = gain(src.detune, 0);
    vibrato.frequency.value = random(4.35, 5.55);
    depth.gain.setValueAtTime(0, t + .13);
    depth.gain.linearRampToValueAtTime(type === 'dizi' ? 8 : 14, t + Math.min(.7, duration * .85));
    vibrato.connect(depth);
    const env = gain(stage(bus, pan), 0);
    const attack = Math.min(duration * .3, type === 'dizi' ? .091 : .24);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + attack);
    env.gain.linearRampToValueAtTime(volume * .74, t + duration * .72);
    env.gain.linearRampToValueAtTime(0, t + duration + .05);
    src.connect(env);
    run(vibrato, bus, t, duration + .07);
    run(src, bus, t, duration + .07);
    if (type === 'dizi') air(bus, t, 'bandpass', 2950, 1900, volume * .37, pan, duration, .084);
  }

  // Eight eighth-notes per bar. Digits are scale degrees, / holds a note,
  // a and b dip below the tonic. Each voice has its own call and response.
  const calm = [
    '2//3.5/.', '4///.32.', '1/2/4/3/', '3///..10',
    '0//13/2/', 'b//023/.', '1/2/3/1/', '0/////..',
    '4//.65/4', '3//2.10.', '1/4/3/1/', '2////...',
    '3/5//64/', '4//.2/1/', '1/0/b/a/', '0////...',
    '...023/5', '4/6/.54/', '5//763/.', '6///..54',
    '3/2/.01/', '2////.10', 'b/1/3//1', '0/////..',
    '...02/31', '4////32.', '1/3/5//6', '3////...',
    '5/7/6/5/', '4//313/2', '1/0/.ba/', '0/////..'
  ];
  const march = [
    'b//b2/10', 'a//b.13/', '1/114/3/', '2//10/b.',
    'b/24.542', '3//.10a/', '1/33.12/', 'b////...',
    '42.45/64', '3//1310.', '1/4/.64/', '2///..10',
    'b//2.421', 'a/1/3/4/', '16/435/3', '4////...'
  ];
  const roots = {
    calm: [0,-1,-4,-2,0,-1,-2,0,-1,-2,-4,0,0,-1,-2,0,0,-1,0,-2,0,-1,-2,0,0,-1,-4,-2,0,-1,-2,0],
    march: [-1,-2,-4,-1,-1,-2,-4,-1,-1,-2,-4,-1,-1,-2,-4,-1]
  };
  const degree = n => 293.665 * 2 ** (Math.floor(n / 5) + [0, 2, 4, 7, 9][(n % 5 + 5) % 5] / 12);
  let martial = false;
  function pulse(t) {
    heat += Math.sign(Number(tension) - heat) * Math.min(.052, Math.abs(Number(tension) - heat));
    if (!beat) martial = tension;
    const eighth = 30 / (68 + 24 * heat);
    const idx = bar % (martial ? march.length : calm.length);
    const phrase = (martial ? march : calm)[idx];
    const root = (martial ? roots.march : roots.calm)[idx] - 5;
    const bow = martial ? idx % 8 < 4 : idx % 16 >= 8;
    const part = phrase[beat];
    const touch = random(.87, 1.07);
    const lilt = beat % 2 ? eighth * .034 : 0;
    if (beat === 0) {
      pluck(music, t, degree(root), .31, -.22);
      if (idx % 8 === 0) bell(music, t, degree(root) * (martial ? .5 : 2), .096, .4);
      if (idx % 4 === 0 && !martial) air(music, t, 'lowpass', 670, 290, .058, -.32, eighth * 22, eighth * 5);
      if (idx % 4 === 2 || martial) {
        windNote(music, t, 'erhu', degree(root + 3), .038, -.35, eighth * 7.5);
      }
    }
    if (beat === 3 || beat === 6 || (martial && (beat === 2 || beat === 5))) {
      pluck(music, t + lilt, degree(root + (beat === 3 ? 3 : beat === 5 ? 8 : 5)), touch * .14, -.36, 'pipa', eighth * 4.1);
    }
    if (part !== '.' && part !== '/') {
      const n = part === 'b' ? -1 : part === 'a' ? -2 : +part;
      let span = 1;
      while (phrase[beat + span] === '/') span++;
      const start = t + lilt + random(0, .02);
      if (idx < 4 && !martial) {
        pluck(music, start, degree(n), touch * .34, .21, 'pipa');
      } else {
        const grace = span >= 3 && idx % 2 && beat === 0;
        if (grace) pluck(music, t, degree(n - 1), .15, .14, 'pipa', .14);
        windNote(music, start + (grace ? .08 : 0), bow ? 'erhu' : 'dizi',
          degree(n) * (bow ? 1 : 2), touch * (bow ? .112 : .084), .18, eighth * (span - .12));
      }
    }
    if (heat > .04) {
      if (beat === 0 || beat === 4 || (beat === 7 && idx % 2) || (beat === 3 && idx % 4 === 3)) {
        drum(music, t + lilt, heat * (beat === 0 ? .245 : .148), beat % 2 ? .29 : -.13, beat % 2 ? 1.33 : .95);
      }
      if (beat === 2 || beat === 6) tone(music, t, 625, 545, .071 * heat, .5, .087, .003, 'triangle');
    }
    if (++beat === 8) { beat = 0; bar++; }
    return eighth;
  }
  function schedule() {
    if (clock) { clearTimeout(clock); clock = null; }
    if (!ctx || !unlocked || paused || prefs.muted || !prefs.music ||
        document.hidden || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (next < now) next = now + .026;
    while (next < now + .18) next += pulse(next);
    clock = setTimeout(schedule, 94);
  }

  const played = new Map();
  function play(name, pan = 0) {
    if (!ctx || !unlocked || document.hidden || prefs.muted || !prefs.sfx) return;
    const t = ctx.currentTime + .01;
    const delay = /^(tap|open|close|select|seal)$/.test(name) ? .055 : .7;
    if (t - (played.get(name) ?? -Infinity) < delay) return;
    played.set(name, t);
    const p = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0;
    function wood(when, pitch, vol, pos = p) {
      air(fx, when, 'bandpass', 1800, 780, vol, pos, .06);
      tone(fx, when, 630 * pitch, 525 * pitch, vol * .67, pos, .081, .002);
      tone(fx, when, 928 * pitch, 912 * pitch, vol * .32, pos, .049, .002);
    }
    function chord(indices, spacing = .1, volume = .28) {
      indices.forEach((n, i) => pluck(fx, t + spacing * i, degree(n), volume, p + i * .05, 'pipa'));
    }
    switch (name) {
      case 'tap': wood(t, random(.89, 1.06), .107); break;
      case 'select': wood(t, 1.2, .091); chord([2, 5], .065, .205); break;
      case 'open':
      case 'close': {
        const open = name === 'open';
        air(fx, t, 'bandpass', open ? 650 : 2700, open ? 2700 : 650, .067, p, .265, .078);
        wood(t + (open ? .009 : .108), open ? .95 : .72, .126);
        chord(open ? [0, 3] : [1, -2], .068, .145);
        break;
      }
      case 'seal':
        drum(fx, t, .238, p, 1.64);
        wood(t + .014, .76, .18);
        air(fx, t, 'lowpass', 3500, 430, .19, p, .21);
        bell(fx, t + .12, degree(3), .092, p);
        break;
      case 'march':
        // Alternating pairs of hoof beats with a slow pan across the field.
        for (let n = 0; n < 10; n++) {
          const when = t + .28 * Math.floor(n / 2) + (n % 2) * .085 + random(0, .018);
          const vol = .069 + .062 * Math.sin(n / 10 * Math.PI);
          const pos = p + (n - 5) * .064;
          wood(when, random(.34, .44), vol, pos);
          tone(fx, when, 151, 105, vol, pos, .14);
          air(fx, when, 'lowpass', 1550, 375, vol * .81, pos, .18);
        }
        break;
      case 'battle':
        drum(fx, t, .27, p);
        for (const [offset, pos, pitch] of [[0, p - .16, 1], [.35, p + .19, 1.12], [.49, p, .93]]) {
          const hit = t + offset;
          air(fx, hit, 'bandpass', 900, 4200, .158, pos, .202, .118);
          air(fx, hit + .11, 'highpass', 2100, 6000, .095, pos, .176);
          for (const h of [1120, 1837, 2701, 3760]) {
            tone(fx, hit + .11, h * pitch * 1.034, h * pitch, .043, pos, .41, .002);
          }
        }
        break;
      case 'danger':
        [0, .24].forEach((dt, i) => {
          drum(fx, t + dt, .24, p);
          windNote(fx, t + dt, 'horn', degree(i ? -2 : -4), .145, p, i ? .68 : .19);
        });
        break;
      case 'rain':
      case 'wind':
        for (let i = 0; i < 3; i++) {
          const pitch = (name === 'rain' ? 2600 : 525) * random(.72, 1.2);
          air(fx, t + i * .71, 'bandpass', pitch, pitch * .44, .079, p + (i - 1) * .61, 3.3, 1.19);
        }
        break;
      case 'start':
        drum(fx, t, .18, p);
        chord([-5, -2, 0, 1, 3, 5], .106, .24);
        bell(fx, t + .44, degree(0), .171, p);
        break;
      case 'gain':
      case 'treaty':
      case 'quest':
        chord(name === 'quest' ? [0, 3, 4, 5, 8] : name === 'gain' ? [-2, 0, 3] : [2, 1, 3, 5]);
        bell(fx, t + .2, degree(name === 'quest' ? 5 : 3), .12, p);
        break;
      case 'loss':
        bell(fx, t, degree(-5), .18, p);
        chord([0, -2, -5], .146);
        break;
      case 'victory':
      case 'defeat': {
        const won = name === 'victory';
        const notes = won ? [-2, 0, 3, 4, 5] : [0, -1, -2, -4, -5];
        drum(fx, t, .3, p);
        bell(fx, t, degree(won ? 0 : -5), .19, p);
        notes.forEach((n, i) => {
          const when = t + .2 + i * (won ? .24 : .4);
          pluck(fx, when, degree(n - 5), .35, -.23);
          windNote(fx, when, won ? 'horn' : 'erhu', degree(n), .12, .21, i === 4 ? 1.5 : won ? .21 : .38);
        });
        break;
      }
    }
  }

  // Narration follows the selected speaker. A short message costs less
  // attention than reading an entire dispatch over the next event.
  const lines = {
    preview: [
      ['My lord, your council awaits.', '主公，诸臣已在堂前等候。'],
      ['The army stands ready.', '三军听令，整装待发。']
    ],
    start: [
      ['The court is assembled. Your orders, my lord?', '群臣已至，请主公定策。'],
      ['The roads are open. Our banners fly.', '道路已通，旌旗已展。']
    ],
    peace: [
      ['Our borders are quiet again.', '边境已安。'],
      ['The envoys have secured a truce.', '使者已议定停战。']
    ],
    danger: [
      ['Riders report an enemy advance!', '急报！敌军来袭！'],
      ['The frontier signals are lit!', '边关烽火已起！']
    ],
    march: [
      ['Our columns are on the road.', '大军已经开拔。'],
      ['The vanguard has set out.', '先锋已经出发。'],
      ['The army marches at your command.', '奉主公之命，出征！']
    ],
    battle: [
      ['The lines have met!', '两军交锋！'],
      ['The battle is joined!', '战鼓已响，诸军奋战！'],
      ['Our troops are engaged!', '我军已与敌接战！']
    ],
    gain: [
      ['Our banner flies over the gates.', '城上已换我军旗帜。'],
      ['The city is ours!', '此城已归我军！']
    ],
    loss: [
      ['The city has fallen.', '城池失守。'],
      ['The enemy holds the gates.', '城门已落入敌手。']
    ],
    treaty: [
      ['The envoys have reached an accord.', '双方使者已经达成盟约。'],
      ['The pact is sealed.', '盟书已定。']
    ],
    council: [
      ['A dispatch has arrived at court.', '殿前有新的奏报。'],
      ['My lord, news from the provinces.', '主公，郡县有报。']
    ],
    crisis: [
      ['A district needs relief. The council has been informed.', '郡县告急，已报请赈济。'],
      ['Our stewards report losses.', '地方官吏报来损失。']
    ],
    retreat: [
      ['Our soldiers are pulling back.', '我军正撤离战场。'],
      ['The commander has ordered a withdrawal.', '将军已下令撤军。']
    ],
    defended: [
      ['The enemy has withdrawn.', '敌军已退。'],
      ['Our garrison held the line.', '守军守住了防线。']
    ],
    development: [
      ['The work commissioned by the council is complete.', '朝廷督办的工程已成。'],
      ['Our officers report a new advance.', '主公，诸臣奏报新法已成。']
    ],
    conflict: [
      ['The courts have gone to war.', '双方已经交战。'],
      ['The envoys bring word of war.', '使节带来了开战的消息。']
    ],
    outcome: [['A court has claimed the mandate of Heaven.', '天命已有归属。']],
    seal: [
      ['Your will shall be carried out.', '谨遵主公之命。'],
      ['I shall inform the council.', '臣这就传令。']
    ],
    quest: [
      ['Word from the frontier. We have succeeded.', '边地传来捷报，所托之事已成。'],
      ['Our expedition has borne fruit.', '此番远行，终有所获。']
    ],
    victory: [['The realm bows to your authority.', '天下归心，大业已成。']],
    defeat: [['Our banners fall. Our campaign is over.', '旌旗已落，大势已去。']]
  };
  const used = new Map();
  function voiceList() {
    if (!canSpeak) return [];
    try {
      return speech.getVoices().filter(v => /^(en|zh|cmn|yue)([-_]|$)/i.test(v.lang));
    } catch { return []; }
  }
  const voiceID = v => v.voiceURI || v.name + '/' + v.lang;
  function voices() {
    return voiceList().map(v => ({ id: voiceID(v), name: v.name, lang: v.lang }));
  }
  function choose(role, builtin) {
    const list = voiceList();
    const allowed = builtin ? list : list.filter(v => /^en/i.test(v.lang));
    const explicit = allowed.find(v => prefs[role] === voiceID(v));
    if (explicit) return explicit;
    const english = list.filter(v => /^en/i.test(v.lang));
    const priority = v => 6 * Number(v.localService) +
      4 * Number(/enhanced|premium|natural|siri/i.test(v.name)) +
      2 * Number(/^en[-_](US|GB)/i.test(v.lang)) + Number(v.default);
    english.sort((a, b) => priority(b) - priority(a));
    if (role === 'marshal') {
      const advisor = prefs.advisor || (english[0] && voiceID(english[0]));
      return english.find(v => voiceID(v) !== advisor) || english[0];
    }
    return english[0];
  }
  function finishSpeech(utterance) {
    if (activeVoice !== utterance) return;
    clearTimeout(watchdog);
    activeVoice = null;
    duck = false;
    mix();
  }
  function stopSpeech() {
    if (!activeVoice) return;
    finishSpeech(activeVoice);
    try { speech.cancel(); } catch {}
  }
  function say(cue, role = 'advisor', force = false) {
    if (!canSpeak || !unlocked || !prefs.voice || prefs.muted || document.hidden ||
        !cue || typeof cue !== 'string') return false;
    const now = performance.now();
    if (!force && (paused || activeVoice || now - speechAt < 7300)) return false;
    if (activeVoice) stopSpeech();
    if (role !== 'marshal') role = 'advisor';
    const group = Object.hasOwn(lines, cue) ? lines[cue] : null;
    const voice = choose(role, !!group);
    let text = cue;
    if (group) {
      const index = cue === 'preview' ? Number(role === 'marshal') :
        ((used.get(cue) ?? -1) + 1) % group.length;
      used.set(cue, index);
      text = group[index][/^(zh|cmn|yue)/i.test(voice?.lang) ? 1 : 0];
    }
    const utterance = new SpeechSynthesisUtterance(text);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-US';
    utterance.volume = prefs.voice;
    utterance.rate = role === 'marshal' ? 1.02 : .94;
    utterance.pitch = role === 'marshal' ? .84 : .97;
    activeVoice = utterance;
    speechAt = now;
    duck = true;
    mix();
    utterance.onend = utterance.onerror = () => finishSpeech(utterance);
    watchdog = setTimeout(stopSpeech, Math.min(30000, 5400 + text.length * 142));
    try {
      speech.speak(utterance);
      return true;
    } catch {
      finishSpeech(utterance);
      return false;
    }
  }
  function set(values) {
    const previous = { ...prefs };
    apply(values);
    if (previous.voice !== prefs.voice || prefs.muted ||
        previous.advisor !== prefs.advisor || previous.marshal !== prefs.marshal) stopSpeech();
    if (!prefs.music || prefs.muted) cut(music, .06);
    if (!prefs.sfx || prefs.muted) cut(fx, .06);
    mix();
    schedule();
    try { localStorage.setItem(key, JSON.stringify(prefs)); } catch {}
    return { ...prefs };
  }
  function pause(value = true) {
    paused = !!value;
    if (paused) {
      stopSpeech();
      cut(music, .1);
    }
    mix();
    schedule();
  }
  function resumeAudio() {
    if (!ctx || document.hidden || ctx.state === 'running' || ctx.state === 'closed') return;
    try { ctx.resume()?.catch(() => {}); } catch {}
  }
  function unlock() {
    unlocked = true;
    if (!ctx && Audio) {
      try { setup(); } catch {
        try { ctx?.close()?.catch(() => {}); } catch {}
        ctx = null;
        return;
      }
    }
    resumeAudio();
    schedule();
  }
  function visibility() {
    if (document.hidden) {
      stopSpeech();
      cut();
      if (ctx?.state === 'running') {
        try { ctx.suspend()?.catch(() => {}); } catch {}
      }
    } else if (unlocked) resumeAudio();
    mix();
    schedule();
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => {
    stopSpeech();
    cut();
    clearTimeout(clock);
  });
  window.addEventListener('pageshow', visibility);
  window.HanSound = Object.freeze({
    unlock, pause, set, get: () => ({ ...prefs }), war(value) { tension = !!value; },
    play, say, voices, available: () => ({ sound: !!Audio, voice: canSpeak })
  });
})();
