/* Motion for the hero: the bottle sways on its own, turns under the finger,
   and the liquid inside answers with its own physics. Only the bottle moves with the drag. */
(() => {
  const TAU = Math.PI * 2, $ = id => document.getElementById(id);
  const V = 'dev';                                    // site.mjs stamps each upload with its own value, so no cache serves old pictures
  const file = p => (window.FILES || {})[p] || `${p}?v=${V}`;   // the one-file build carries its pictures inside the page
  const hero = $('hero'), stage = $('stage'), grab = $('grab'), hint = $('hint'); let cv = $('glass');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, mem = navigator.deviceMemory || 8;

  /* ---- the worlds: sides [x,y,w] and stones {x,y,w} as fractions of scene height, d depth, r = bottle radius under the finger ---- */
  const WORLDS = {
    amber: { r: .135, sides: { 'side-l': [-0.3955, 0.4405, 0.294], 'side-r': [0.1285, 0.414, 0.2365], 'front-l': [-0.2641, 0.6047, 0.1606], 'front-r': [0.1312, 0.6523, 0.1171] },
       stones: [{ x: -0.2186, y: 0.1745, w: 0.081, d: 0.3 }, { x: 0.148, y: 0.2195, w: 0.0815, d: -0.2 }, { x: 0.1107, y: 0.0661, w: 0.0526, d: 0.9 }, { x: -0.1719, y: 0.0595, w: 0.0528, d: -0.6 }, { x: -0.2465, y: 0.3618, w: 0.055, d: -0.3 }, { x: 0.1778, y: 0.4059, w: 0.0462, d: 0.4 }] },
    salt: { r: .159, sides: { 'side-l': [-0.3955, 0.383, 0.288], 'side-r': [0.122, 0.414, 0.244], 'front-l': [-0.2676, 0.6053, 0.1577], 'front-r': [0.1241, 0.6459, 0.1206] },
       stones: [{ x: -0.213, y: 0.176, w: 0.0785, d: 0.3 }, { x: 0.155, y: 0.2365, w: 0.0699, d: -0.2 }, { x: 0.1131, y: 0.0707, w: 0.0504, d: 0.9 }, { x: -0.1686, y: 0.0686, w: 0.0458, d: -0.6 }, { x: -0.2454, y: 0.3635, w: 0.054, d: -0.3 }, { x: 0.1807, y: 0.4077, w: 0.0419, d: 0.4 }] },
    rose: { r: .112, sides: { 'side-l': [-0.327, 0.239, 0.249], 'side-r': [0.1205, 0.307, 0.214], 'front-l': [-0.2765, 0.5971, 0.1976], 'front-r': [0.1323, 0.5806, 0.14] },
       stones: [{ x: -0.211, y: 0.184, w: 0.0672, d: 0.3 }, { x: 0.1521, y: 0.2264, w: 0.0846, d: -0.2 }, { x: 0.1129, y: 0.0738, w: 0.053, d: 0.9 }, { x: -0.1692, y: 0.0647, w: 0.0469, d: -0.6 }, { x: -0.2471, y: 0.3666, w: 0.0539, d: -0.3 }, { x: 0.1812, y: 0.4024, w: 0.0429, d: 0.4 }] } };
  const ORDER = Object.keys(WORLDS); let world = 'amber', still = false, layers = [];
  const el = (tag, cls, at = {}) => Object.assign(document.createElement(tag), { className: cls }, at);
  function dress(name) {                              // pictures that float in front of and around the bottle
    const W = WORLDS[name]; if (W.over) return; const dir = `img/${name}/`;
    if (!stage.querySelector(`.plate[data-w=${name}]`)) {
      const p = el('picture', 'plate'); p.dataset.w = name; const s = el('source', '', { srcset: file(dir + (still ? 'still-d.webp' : 'plate-d.webp')) }); s.media = '(min-aspect-ratio: 59/100)';
      p.append(s, el('img', '', { alt: '', src: file(dir + (still ? 'still-m.webp' : 'plate-m.webp')) })); (stage.querySelector('.under') || cv).before(p); }
    const o = W.over = el('div', 'over' + (name === world ? ' on' : '')), f = el('div', 'floats'); o.dataset.w = name; o.setAttribute('aria-hidden', 'true');
    o.append(el('img', 'smoke', { alt: '', decoding: 'async', src: file(dir + 'smoke.webp') }));
    if (!still) { // what stands on the floor, left and right: once behind the bottle, and its nearest pieces again in front of it
      const u = el('div', 'under' + (name === world ? ' on' : '')); u.dataset.w = name; u.setAttribute('aria-hidden', 'true'); cv.before(u);
      for (const [k, [x, y, w]] of Object.entries(W.sides)) { const i = el('img', 'side ' + (k.endsWith('l') ? 'l' : 'r'), { alt: '', decoding: 'async', src: file(`${dir}${k}.webp`) });
        i.style.cssText = `left:calc(var(--H)*${x});top:calc(var(--H)*${y});width:calc(var(--H)*${w})`; (k[0] === 's' ? u : o).append(i);
        if (name === world && !calm) { i.style.visibility = 'hidden'; i.decode().catch(() => {}).then(() => { i.style.visibility = ''; i.animate({ translate: [`${k.endsWith('l') ? -60 : 60}vw 0`, '0 0'] }, { duration: 1500, easing: 'cubic-bezier(.14,.85,.25,1)' }); }); } } }
    W.stones.forEach((s, k) => { const d = el('div', ''); d.style.cssText = `left:calc(var(--H)*${s.x});top:calc(var(--H)*${s.y});width:calc(var(--H)*${s.w});--t:${(3.1 + k * .37).toFixed(2)}s;--d:${-k * 1.7}s`;
      d.append(el('img', '', { alt: '', decoding: 'async', src: file(`${dir}f${k}.webp`) })); f.append(d); layers.push({ d, depth: .5 - s.d * .5 }); });
    o.append(f, motes()); if (grab.isConnected) grab.before(o); else stage.append(o);
  }
  function motes() {                                  // specks of light; each world has its own, so they never change colour in mid-air
    const box = el('div', 'dust'), r = Math.random;
    for (let k = 0, N = mem <= 3 ? 8 : 14; k < N; k++) { const i = el('i', ''), s = 2 + r() ** 3 * 7;
      i.style.cssText = `left:calc(var(--H)*${(r() * .5 - .25).toFixed(3)});top:calc(var(--H)*${(.12 + r() * .6).toFixed(3)});width:${s}px;height:${s}px;--t:${8 + r() * 9}s;--d:${-r() * 17}s`; box.append(i); }
    return box;
  }

  /* ---- quality. Steps 0-2 trace the glass live, finer or coarser (scale: the glass, crisp: outline and lettering).
     Step 3 shows pictures of the bottle made in advance: no live glass at all, so any phone runs it smoothly.
     Live glass only where the graphics chip is known to be strong, or on a computer; then one timing while the page
     fades in, and a watch on the frame rate, either of which can still move it to the pictures.
     A choice is remembered for two weeks. ?q=full | mid | lite | still fixes a step for testing;
     ?info, or five quick taps on the perfume's name, shows the choice and the frame rate ---- */
  const STEPS = [[2, 3], [1.5, 2.25], [1.15, 2]], LIVE = 2, FRAMES = 3, NAME = ['full', 'full', 'mid', 'lite', 'still'];
  const TURN = {"amber":{"n":32,"cw":360,"ch":801,"parts":[[48,0,264,481,264,481,12,0],[0,481,360,52,360,52,9,1443],[0,533,360,268,180,134,18,1651]]},"salt":{"n":32,"cw":360,"ch":801,"parts":[[30,0,300,481,300,481,10,0],[6,481,348,52,348,52,9,1924],[4,533,352,268,176,134,17,2132]]},"rose":{"n":32,"cw":360,"ch":801,"parts":[[73,0,214,481,214,481,16,0],[0,481,360,52,360,52,10,962],[0,533,360,268,180,134,20,1170]]}};
  const dpr = devicePixelRatio || 1, query = new URLSearchParams(location.search), FORCE = { full: 0, mid: 2, lite: 3, still: 4 }[query.get('q')];
  const STORE = 'sillage-quality-3', DAY = 864e5;
  const remembered = () => { try { const q = JSON.parse(localStorage.getItem(STORE)); if (q && Date.now() - q.t < 14 * DAY && q.v >= 0 && q.v <= FRAMES) return q.v; } catch {} return null; };
  const remember = v => { if (FORCE == null) try { localStorage.setItem(STORE, JSON.stringify({ v, t: Date.now() })); } catch {} };
  let chipName = null;                                // the name of the graphics chip, read once ('' if there is no WebGL)
  const chipOf = () => { if (chipName == null) { chipName = ''; try { const c = document.createElement('canvas').getContext('webgl'); if (c) { const d = c.getExtension('WEBGL_debug_renderer_info');
    chipName = String(c.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : c.RENDERER)); c.getExtension('WEBGL_lose_context')?.loseContext(); } } catch {} } return chipName; };
  /* graphics chips known to be too weak for live glass go straight to the pictures; every other phone or computer
     starts with the full live glass, as it was before, and only a clearly slow timing moves it */
  let why = '';
  function guess() {                                  // a few milliseconds
    const chip = chipOf();
    if (!chip) { why = 'no WebGL'; return FRAMES; }
    if (/SwiftShader|llvmpipe|Software|Basic Render|PowerVR|Vivante|VideoCore|Mali-(T\d|4\d\d|G3\d|G5\d|G6[0-9](?!\d)|G7[1-2](?!\d))|Adreno[^\d]*([1-5]\d\d|6[0-3]\d)(?!\d)/i.test(chip)) { why = 'weak chip'; return FRAMES; }
    why = 'chip ok'; return 0;
  }
  const saved = remembered(); if (FORCE != null) why = 'fixed'; else if (saved != null) why = 'remembered';
  let level = FORCE ?? saved ?? guess(), crisp = 2, scale = 1.5, timed = '';
  const tell = () => { if (info) info.firstChild.textContent = `${level === FRAMES ? 'pictures' : NAME[level]} (step ${level}, ${why})${timed}${info.dataset.fps || ''}\n${chipOf() || "chip unknown"} · ${innerWidth}×${innerHeight} @${+dpr.toFixed(2)} · ${navigator.deviceMemory || '?'} GB${info.dataset.res ? '\n' + info.dataset.res : ''}`; };
  function apply() {
    if (level <= LIVE) { const [s, c] = STEPS[level]; scale = dpr < 1.5 ? Math.min(s, 1.6) : s; crisp = Math.min(c, Math.max(dpr, 1)); }
    document.body.dataset.q = NAME[level]; tell(); fit();
  }
  let info = null, taps = [];
  function inform() {                                  // the choice, and frames per second with the slowest frame of each second
    if (info) return; info = document.body.appendChild(el('div', 'info')); info.append(el('span', ''), el('br', ''), el('button', '', { type: 'button', textContent: 'Speed test' }));
    info.lastChild.addEventListener('click', e => { e.target.disabled = true; bench().then(() => { e.target.disabled = false; }); });
    let n = 0, t0 = performance.now(), l = t0, worst = 0;
    const f = t => { n++; worst = Math.max(worst, t - l); l = t; if (t - t0 >= 1000) { info.dataset.fps = ` · ${Math.round(n * 1000 / (t - t0))} fps, slowest ${Math.round(worst)} ms`; n = 0; worst = 0; t0 = t; tell(); } requestAnimationFrame(f); };
    requestAnimationFrame(f); tell();
  }
  if (query.has('info')) inform();
  /* the speed test: frames per second with the scene as it is, while the bottle turns, and with one part taken
     away at a time, so a phone that still stutters shows which part it cannot afford */
  async function bench() {
    const B = document.body, out = [], nap = ms => new Promise(ok => setTimeout(ok, ms)), keep = stopped; stopped = true; check(); if (timer) timer.pause();
    const rate = ms => new Promise(ok => { let n = 0, worst = 0, l = performance.now(); const t0 = l;
      const f = t => { n++; worst = Math.max(worst, t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else ok(`${Math.round(n * 1000 / (t - t0))} fps, slowest ${Math.round(worst)} ms`); }; requestAnimationFrame(f); });
    const spin = () => { if (!bottle || slide) return; held = false; free = true; rest = 0; v = 5; run(); };
    B.classList.add('testing');
    for (const [label, off, turn] of [['still', ''], ['turning', '', 1], ['no smoke', 'smoke'], ['no floats', 'floats'], ['no shade', 'shade'], ['no floor props', 'sides'],
      ['no background', 'plate'], ['no bottle', 'bottle'], ['text only', 'smoke floats shade sides plate bottle']]) {
      B.dataset.off = off; await nap(500); let k = 0; if (turn) { spin(); k = setInterval(spin, 700); }
      out.push(`${label}: ${await rate(2500)}`); clearInterval(k); info.dataset.res = out.join('\n'); tell(); }
    B.classList.remove('testing'); B.dataset.off = ''; stopped = keep; arm();
  }
  $('names').addEventListener('click', e => { taps = [...taps.filter(t => e.timeStamp - t < 1500), e.timeStamp]; if (taps.length >= 5) inform(); });
  let bottle = null;
  function fit() {
    if (level > LIVE) return;
    const H = stage.offsetHeight, w = Math.round(H * .40 * crisp), h = Math.round(H * .89 * crisp);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (bottle) bottle.size(Math.round(H * .40 * scale), Math.round(H * .89 * scale));
  }
  function down() {                                   // one step coarser; the pictures only from the coarsest live step
    if (level >= FRAMES) return; level++; why = 'slow frames'; seen = 0; avg = 0; if (level === FRAMES) { remember(FRAMES); return toFrames(); } apply();
  }
  /* the timing: a frame drawn a few times while the page fades in. Cost follows the number of pixels, so one measurement
     says which live step fits. Generous, since reading the result back costs time a normal frame does not:
     a step fits up to 14 ms, and only a phone that needs over 30 ms even at the coarsest step gets the pictures */
  const cost = l => STEPS[l][0] ** 2 + .45 * Math.min(STEPS[l][1], Math.max(dpr, 1)) ** 2 + .35, FIT = 14, TOO_SLOW = 30;
  function measure() {
    if (FORCE != null || !bottle || bottle.frames || saved != null) return;
    let ms = bottle.time(1, a, L, true); if (ms < 40) ms = Math.min(ms, bottle.time(3, a, L, false));
    timed = ` · ${ms.toFixed(1)} ms`; const at = l => ms * cost(l) / cost(0);
    if (at(LIVE) > TOO_SLOW) { why = 'timed slow'; remember(FRAMES); return toFrames(); }
    level = 0; while (level < LIVE && at(level) > FIT) level++; why = 'timed'; apply(); remember(level);
  }
  /* and the watch: only frames that keep coming late for seconds, never the first seconds or the moments around a slide */
  let seen = 0, avg = 0, calmSince = performance.now() + 4000;
  function pace(ms, t) {
    if (ms > 400 || FORCE != null || level > LIVE || t < calmSince) { seen = 0; return; } avg = seen ? avg * .97 + ms * .03 : ms;
    if (++seen > 120 && avg > (level < LIVE ? 28 : 36)) down();
  }
  /* ---- bottle ---- */
  const SWAY = .30, PERIOD = 11;                      // 17 degrees each way, 11 s there and back
  let a = 0, v = 0, held = false, free = false, rest = 0, pull = 0, clock = 0;   // angle, speed, states
  /* ---- liquid: a damped pendulum in each direction, plus ripples fed by how hard it is shaken ---- */
  const L = { x: 0, y: 0, vx: 0, vy: 0, amp: 0, p1: 0, p2: 0 }; let ws = 0;
  const clamp = (n, m) => Math.max(-m, Math.min(m, n));
  function step(dt) {
    clock += dt;
    if (slide) { /* the slide itself steers angle and speed */ }
    else if (held) { rest = 0; pull = 0; }
    else if (free) {
      a += v * dt; v *= Math.exp(-dt / .55);
      if (Math.abs(v) < .12) { rest += dt; if (rest > 1.1) { free = false; arm(); pull = 0; clock = 0; a -= Math.round(a / TAU) * TAU; } }
    } else {                                          // drift back to the front and keep swaying
      pull = Math.min(1, pull + dt / 1.8);
      const goal = (bottle?.frames ? 0 : SWAY) * Math.sin(clock * TAU / PERIOD);        // the pictures rest at the front
      v += (pull * 2.4 * (goal - a) - 2.6 * v) * dt; v = clamp(v, 1.5); a += v * dt;
    }
    const w0 = ws; ws += (v - ws) * Math.min(1, dt / .07);
    const acc = clamp((ws - w0) / dt, 60), lean = clamp(-.17 * ws, .05);
    L.vx += (-52 * (L.x - lean) - 1.7 * L.vx - .12 * acc) * dt; L.x += L.vx * dt;
    L.vy += (-70 * L.y - 2.2 * L.vy + .05 * acc) * dt; L.y += L.vy * dt;
    L.x = clamp(L.x, .17); L.y = clamp(L.y, .09);
    const stir = Math.min(.011, Math.abs(L.vx) * .011 + Math.abs(ws) * .0012) + .0011;
    L.amp += (stir - L.amp) * Math.min(1, dt * (stir > L.amp ? 6 : 1.1));
    L.p1 = (L.p1 + dt * 5.2) % TAU; L.p2 = (L.p2 + dt * 7.1) % TAU;
  }

  /* ---- slide: out one side, in from the other. Runs in the same loop as the liquid, so braking makes it surge ---- */
  const OUT = .46, IN = 1.15; let slide = null;
  function glide(dt) {
    const s = slide, H = stage.offsetHeight, far = innerWidth / 2 / H + .2; s.t += dt; let x, n;
    if (s.t < OUT) { const p = s.t / OUT; x = -s.dir * far * p * p * p; n = s.a0 - s.dir * 1.5 * p * p; }
    else {
      if (!s.swapped) { s.swapped = true; bottle.use(s.to); world = s.to; s.x = s.dir * far; s.v = -s.dir * far * 4 / IN; a = s.dir * 2.5; }
      const q = 1 - Math.min(1, (s.t - OUT) / IN); x = s.dir * far * q ** 4; n = s.dir * 2.5 * q ** 3;
    }
    if (dt > 0) { const sp = (x - s.x) / dt; L.vx -= clamp((sp - s.v) * 8.3 * .11, .35); s.v = sp; v = clamp((n - a) / dt, 12); }
    s.x = x; a = n; cv.style.transform = `translate3d(${(x * H).toFixed(2)}px,0,0)`;
    if (s.t >= OUT + IN) { cv.style.transform = ''; slide = null; seen = 0; avg = 0; calmSince = performance.now() + 1200; a = 0; v = 0; free = false; pull = 0; clock = 0; say(); const w = wish; wish = null; if (w) go(...w); else arm(); }
  }

  let raf = 0, last = 0, left = 0, inView = true;
  function tick(t) {
    raf = 0;
    const ms = t - last; last = t; let dt = Math.min(.05, Math.max(0, ms / 1000)) + left;
    if (ms > 0 && !slide) pace(ms, t); if (!bottle) return;              // the watch may just have switched to still pictures
    if (slide) glide(Math.min(.04, Math.max(0, ms / 1000)));
    if (calm) { if (!held) v = 0; } else { for (; dt >= 1 / 240; dt -= 1 / 240) step(1 / 240); left = dt; }
    if (bottle.frames && !held && !free && !slide && Math.abs(a) < 4e-4 && Math.abs(v) < 4e-4) { a = 0; v = 0; bottle.draw(0, L); return; }   // at rest: no more frames
    bottle.draw(a, L); if (!calm) run();
  }
  const run = () => { if (bottle && !raf && inView && !document.hidden) raf = requestAnimationFrame(tick); };
  const say = () => { const g = Math.round(((a % TAU) + TAU) % TAU * 360 / TAU) % 360;
    grab.setAttribute('aria-valuenow', g); grab.setAttribute('aria-valuetext', g < 45 || g > 315 ? 'Front' : g < 135 ? 'Right side' : g < 225 ? 'Back' : 'Left side'); };

  /* ---- finger: the glass surface stays under it ---- */
  let x0 = 0, t0 = 0;
  grab.addEventListener('pointerdown', e => { if (e.button || slide) return; grab.setPointerCapture(e.pointerId); held = true; free = false; v = 0; x0 = e.clientX; t0 = e.timeStamp; grab.classList.add('held'); hint.classList.remove('on'); check(); run(); });
  grab.addEventListener('pointermove', e => {
    if (!held) return;
    const da = (e.clientX - x0) / (WORLDS[world].r * stage.offsetHeight), dt = Math.max(.004, (e.timeStamp - t0) / 1000);
    a += da; v += (clamp(da / dt, 14) - v) * Math.min(1, dt / .035); x0 = e.clientX; t0 = e.timeStamp; if (calm) run();
  });
  const drop = e => { if (!held) return; held = false; free = true; rest = 0; if (e.timeStamp - t0 > 70) v = 0; v = clamp(v, 9); grab.classList.remove('held'); say(); run(); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => grab.addEventListener(n, drop));
  grab.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d || slide) return;
    e.preventDefault(); free = true; rest = 0; if (calm) a += d * .2; else v = d * 1.1; say(); check(); run();
  });

  /* ---- start ---- */
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = file(src); });
  const bitmap = async (src, pre) => {                // decoded off the main thread where the browser can
    try { return await createImageBitmap(await (await fetch(file(src))).blob(), { premultiplyAlpha: pre ? 'premultiply' : 'none', colorSpaceConversion: 'none' }); } catch { return load(src); } };
  const fetchWorld = name => WORLDS[name].got ||= (async () => {
    const B = bottle;                                 // the renderer may be swapped meanwhile: then this result is not for it
    if (B?.frames) { const sheet = await bitmap(`img/${name}/turn.webp`, true); if (bottle !== B) return; await B.add(name, sheet);
      if (name !== world) { B.use(name); B.draw(a, L); B.use(world); B.draw(a, L); } }
    else if (B) { const [back, label, soft, cap] = await Promise.all(['behind', 'label', 'soft', 'cap'].map(k => bitmap(`img/${name}/${k}.webp`, k === 'cap')));
      if (bottle !== B) return; await B.add(name, { back, label, soft, cap });
      if (bottle === B && name !== world) { B.use(name); B.draw(a, L); B.use(world); B.draw(a, L); } }      // warm up, so the first slide has nothing left to prepare
    dress(name); await Promise.all([...stage.querySelectorAll(`[data-w=${name}] img`)].map(i => i.decode().catch(() => {})));
    if (name !== world) warm(name);
  })();
  /* a picture decoded is not yet a picture on the graphics chip: show the next world's layers, all but invisibly, for
     a few frames while nothing else happens, so the slide does not have to hand them over in its busiest moment */
  function warm(name) {
    const els = [...stage.querySelectorAll(`[data-w=${name}]`)].filter(e => !e.classList.contains('on'));
    els.forEach(e => e.classList.add('warm')); let n = 0; const f = () => ++n < 4 ? requestAnimationFrame(f) : els.forEach(e => e.classList.remove('warm')); requestAnimationFrame(f);
  }
  let begun = false;
  function start() {
    const make = level >= FRAMES ? Promise.resolve(window.Frames(cv, TURN))
      : load('img/lut.webp').then(lut => { fit(); return window.Bottle(cv, lut); });
    return make.then(b => { if (still || !b) throw 0; bottle = b; fit(); return fetchWorld(world); }).then(() => {
      if (still || !bottle) return; const b = bottle; b.use(world); measure(); if (still || bottle !== b) return;
      b.draw(a, L); last = performance.now(); run(); if (begun) return; begun = true;
      new ResizeObserver(() => { fit(); bottle && (calm ? bottle.draw(a, L) : run()); }).observe(stage);
      if (!calm) { setTimeout(() => { if (!held && !free) hint.classList.add('on'); }, 1800); setTimeout(() => hint.classList.remove('on'), 7000); }
      arm();
      if (!(navigator.connection || {}).saveData) setTimeout(() => (window.requestIdleCallback || setTimeout)(() => ahead()), 2000);
    }).catch(() => level < FRAMES ? toFrames() : flat());
  }
  function toFrames() {                               // from live glass to the pictures: on a fresh canvas, since the old one belongs to WebGL
    if (still) return; cancelAnimationFrame(raf); raf = 0; level = FRAMES; bottle = null;
    const n = cv.cloneNode(false); cv.replaceWith(n); cv = n; for (const w of ORDER) WORLDS[w].got = null; apply(); return start();
  }
  dress('amber'); $('flash').dataset.to = 'amber'; paint($('flash'));          // first painting at load, not in the first slide
  if (level > FRAMES) Promise.resolve().then(flat); else { apply(); start(); }
  function flat() {                                   // no WebGL: show the finished renders instead
    if (still) return; still = true; bottle = null; cv.style.display = 'none'; grab.remove(); hint.remove();
    for (const p of stage.querySelectorAll('.plate')) { const d = `img/${p.dataset.w}/`; p.querySelector('source').srcset = file(d + 'still-d.webp'); p.querySelector('img').src = file(d + 'still-m.webp'); }
    stage.querySelectorAll('.side').forEach(f => f.remove()); arm();
  }

  /* ---- change perfume ---- */
  let wish = null, waiting = null;
  const beside = (name, d) => ORDER[(ORDER.indexOf(name) + d + ORDER.length) % ORDER.length];
  const ahead = () => { const n = beside(world, 1); fetchWorld(n).catch(() => { WORLDS[n].got = null; }); };
  const shift = (d, auto) => go(beside(wish ? wish[0] : slide ? slide.to : world, d), d, auto);
  const show = (sel, name) => hero.querySelectorAll(sel).forEach(e => e.classList.toggle('on', e.dataset.w === name));
  async function go(name, dir, auto) {
    if (slide) { wish = name === slide.to ? null : [name, dir]; return; }
    waiting = name; if (name === world) return;
    try { await fetchWorld(name); } catch { WORLDS[name].got = null; waiting = null; arm(); return; }
    if (waiting !== name || slide || name === world) return;
    if (auto && blocked()) { waiting = null; return; }           // the visitor took hold of the bottle while it was loading
    const from = world; fade(); $('names').setAttribute('aria-live', auto ? 'off' : 'polite');
    document.body.dataset.world = name; show('.names p', name); hint.classList.remove('on');
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--ground').trim();
    if (calm || !bottle) { world = name; show('.plate,.over,.under', name); if (bottle) { bottle.use(name); bottle.draw(a, L); } arm(); return; }

    held = false; free = false; a -= Math.round(a / TAU) * TAU; slide = { t: 0, dir, to: name, a0: a, x: 0, v: 0 }; last = performance.now(); run();
    const set = w => [...stage.querySelectorAll(`.over[data-w=${w}],.under[data-w=${w}]`)], each = (s, q, f) => s.flatMap(e => [...e.querySelectorAll(q)]).forEach(f);
    const old = set(from), neu = set(name), fl = $('flash'), trash = [], gone = innerWidth / 2 + 24;
    // stones and crystals leave upwards, the new ones follow from below
    each(old, '.floats>div', (e, k) => trash.push(e.animate({ translate: ['0 0', '0 -85vh'], rotate: ['0deg', `${k % 2 ? 50 : -50}deg`] }, { duration: 560, delay: k * 28, easing: 'cubic-bezier(.55,0,.85,.35)', fill: 'forwards' })));
    // smoke starts from and settles into whatever its own slow drift is showing, so it never jumps
    each(old, '.smoke', e => trash.push(e.animate([{}, { translate: '0 -8%', opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' })));
    // what stands on the floor slides out to its own side, and the next set slides in from there
    each(old, '.side', e => trash.push(e.animate({ translate: ['0 0', `${e.classList.contains('l') ? -gone : gone}px 0`] }, { duration: 620, easing: 'cubic-bezier(.6,0,.85,.45)', fill: 'forwards' })));
    // the specks of light sink away, and the next world's rise from below in their own colour
    each(old, '.dust i', (e, k) => trash.push(e.animate({ translate: ['0 0', '0 110vh'] }, { duration: 580, delay: k % 7 * 20, easing: 'cubic-bezier(.5,0,.85,.4)', fill: 'forwards' })));
    // a browser needs a few frames to get animations going and shows everything at its resting place meanwhile,
    // so the new set stays clear until they are certainly holding it at their starting point (the first one moves at 430 ms)
    neu.forEach(e => e.classList.add('cut', 'on', 'clear')); setTimeout(() => neu.forEach(e => e.classList.remove('clear')), 380);
    each(neu, '.dust i', (e, k) => e.animate({ translate: ['0 110vh', '0 0'] }, { duration: 1500, delay: 430 + k % 7 * 90, easing: 'cubic-bezier(.15,.8,.25,1)', fill: 'backwards' }));
    each(neu, '.floats>div', (e, k) => e.animate({ translate: ['0 95vh', '0 0'], rotate: [`${k % 2 ? -90 : 90}deg`, '0deg'] }, { duration: 1250, delay: 430 + k * 70, easing: 'cubic-bezier(.12,.9,.25,1)', fill: 'backwards' }));
    each(neu, '.smoke', e => e.animate([{ translate: '0 6%', opacity: 0 }, {}], { duration: 1300, delay: 620, easing: 'ease-out', fill: 'backwards' }));
    each(neu, '.side', e => e.animate({ translate: [`${e.classList.contains('l') ? -gone : gone}px 0`, '0 0'] }, { duration: 1150, delay: 460, easing: 'cubic-bezier(.14,.85,.25,1)', fill: 'backwards' }));
    // the flash: a bloom that opens on the entering side while a beam crosses the stage
    fl.dataset.to = name; paint(fl); fl.classList.add('on');
    fl.children[0].animate([{ transform: `translate3d(${dir * 45}%,0,0) scale(.35)`, opacity: 0 }, { opacity: .95, offset: .42 }, { transform: `translate3d(${-dir * 6}%,0,0) scale(1.35)`, opacity: 0 }], { duration: 1000, delay: 130, easing: 'cubic-bezier(.3,.1,.3,1)' });
    fl.children[1].animate([{ transform: `translate3d(${dir * 190}%,0,0) skewX(-14deg)`, opacity: 0 }, { opacity: .9, offset: .35 }, { opacity: .7, offset: .6 }, { transform: `translate3d(${-dir * 190}%,0,0) skewX(-14deg)`, opacity: 0 }], { duration: 820, delay: 230, easing: 'cubic-bezier(.35,0,.3,1)' }).onfinish = () => fl.classList.remove('on');
    setTimeout(() => show('.plate', name), 300);       // the scene changes under the brightest moment
    // by now the old set has left: hide it in one step, and only then put its pieces back in place for next time
    setTimeout(() => { old.forEach(e => { e.classList.add('cut'); e.classList.remove('on'); }); requestAnimationFrame(() => requestAnimationFrame(() => { trash.forEach(t => t.cancel()); [...old, ...neu].forEach(e => e.classList.remove('cut')); })); }, 800);
  }
  /* the flash's colours, painted small: the graphics chip stretches them for free, where a full-screen gradient would
     have to be drawn pixel by pixel at the very moment the slide needs every frame */
  function paint(fl) {
    const cs = getComputedStyle(fl), v = k => cs.getPropertyValue(k).trim(), [c1, c2] = fl.children, stops = (g, s) => { s.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
    let g = c1.getContext('2d'); if (!g) return; g.clearRect(0, 0, 256, 256); g.fillStyle = stops(g.createRadialGradient(128, 128, 0, 128, 128, 128), [[0, v('--f0')], [.28, v('--f1')], [.55, v('--f2')], [1, '#0000']]); g.fillRect(0, 0, 256, 256);
    g = c2.getContext('2d'); g.clearRect(0, 0, 128, 2); g.fillStyle = stops(g.createLinearGradient(0, 0, 128, 0), [[0, '#0000'], [.35, v('--f1')], [.5, v('--f0')], [.65, v('--f1')], [1, '#0000']]); g.fillRect(0, 0, 128, 2);
  }
  $('prev').addEventListener('click', () => shift(-1)); $('next').addEventListener('click', () => shift(1));

  /* ---- the perfumes change by themselves; the hairline shows the time left. It waits while someone is turning
     the bottle, about to press a button, or not looking ---- */
  const WAIT = 6000, lines = ORDER.map(() => $('line').appendChild(el('i', '')).appendChild(el('b', '')));
  const thrifty = (navigator.connection || {}).saveData; let timer = null, stopped = calm || thrifty, hovering = false;
  if (stopped) { $('line').style.display = 'none'; $('pause').remove(); }
  const blocked = () => stopped || held || free || !!slide || hovering || document.hidden || !inView || !!document.activeElement?.matches('.hero :focus-visible');
  function arm() {
    if (timer) timer.cancel(); timer = null; if (stopped) return; if (bottle || still) ahead();
    const t = timer = lines[ORDER.indexOf(world)].animate({ transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: WAIT, fill: 'forwards' });
    t.onfinish = () => { if (t === timer) shift(1, true); }; check();
  }
  function check() { if (!timer) return; const b = blocked();
    if (timer.playState === 'finished') { if (!b && !slide) arm(); } else if (b) timer.pause(); else if (timer.playState === 'paused') timer.play(); }
  function fade() { const t = timer; timer = null; if (!t) return; t.pause(); t.effect.target.animate({ opacity: [.6, 0] }, { duration: 450, fill: 'forwards' }).onfinish = e => { t.cancel(); e.target.cancel(); }; }
  const act = hero.querySelector('.act');
  act.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hovering = true; check(); } }); act.addEventListener('pointerleave', () => { hovering = false; check(); });
  hero.addEventListener('focusin', check); hero.addEventListener('focusout', () => setTimeout(check));
  $('pause')?.addEventListener('click', e => { stopped = !stopped; e.target.textContent = (stopped ? 'Resume' : 'Pause') + ' automatic slides'; if (stopped) check(); else arm(); });
  let sx = 0, sy = 0, sw = false;                     // swipe anywhere beside the bottle
  hero.addEventListener('pointerdown', e => { sw = !e.target.closest('#grab,a,button'); sx = e.clientX; sy = e.clientY; });
  hero.addEventListener('pointerup', e => { if (!sw) return; sw = false; const dx = e.clientX - sx; if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(e.clientY - sy)) shift(dx < 0 ? 1 : -1); });
  hero.addEventListener('pointercancel', () => { sw = false; });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); toFrames(); });

  /* ---- depth on scroll and mouse; everything stops off screen ---- */
  let mx = 0, my = 0, queued = false;
  const place = () => { queued = false; for (const l of layers) l.d.style.transform = `translate3d(${(mx * l.depth * 16).toFixed(1)}px,${(my * l.depth * 10 - scrollY * l.depth * .22).toFixed(1)}px,0)`; };
  const ask = () => { if (!queued && inView && !calm) { queued = true; requestAnimationFrame(place); } };
  addEventListener('scroll', ask, { passive: true });
  if (matchMedia('(hover: hover)').matches) hero.addEventListener('pointermove', e => { if (held) return; mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; ask(); });
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; hero.classList.toggle('away', !inView); last = performance.now(); check(); run(); }).observe(hero);
  document.addEventListener('visibilitychange', () => { last = performance.now(); check(); run(); });
})();
