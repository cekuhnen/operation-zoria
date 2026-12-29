/* Runs before the game, only on the page that tools/speed/server.mjs serves. It plays the largest battle by itself and measures it. */
(() => {
  // Nothing of this is saved in the browser. A pilot on Veteran gets the most aircraft.
  const kept = new Map([['intro', 'seen'], ['trained', 'yes'], ['meridian-pilots', JSON.stringify({ version: 1, current: 'speed', pilots: [{ id: 'speed', name: 'Speed', level: 'veteran', created: new Date().toISOString(), results: [] }] })]]);
  Object.defineProperty(window, 'localStorage', { value: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: k => void kept.delete(k) } });

  const real = requestAnimationFrame.bind(window), pixel = new Uint8Array(4);
  /** What happens around each picture. `finish`: wait until the picture is really done, to see all the work it takes. */
  let before = null, after = null, finish = false, gaps = null, work = null, script = null, lastAt = 0;
  // The game's own loop is the one that asks again and again.
  const asked = new Map();
  window.requestAnimationFrame = f => real(now => {
    const n = (asked.get(f) ?? 0) + 1; asked.set(f, n);
    if (n < 20) { f(now); return; }
    if (gaps && lastAt) gaps.push(now - lastAt);
    lastAt = now;
    before?.();
    const t = performance.now();
    f(now);
    const t1 = performance.now();
    if (finish) { const gl = game.world.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }
    if (work) { script.push(t1 - t); work.push(performance.now() - t); }
    after?.();
  });
  const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (test, what, ms = 60000) => { const t = Date.now(); while (!test()) { if (Date.now() - t > ms) throw new Error(`waited too long for ${what}`); await wait(100); } };
  const shown = e => e && e.offsetParent !== null, press = async (text, box) => { const find = () => [...document.querySelectorAll(`${box} button`)].find(b => b.textContent.includes(text) && shown(b)); await until(find, text); await wait(500); find().click(); };
  const at = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1) : null; };

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:9999;left:50%;top:8px;transform:translateX(-50%);background:#0b1a18;color:#8ff0c4;font:16px monospace;padding:8px 14px;border:1px solid #8ff0c4;pointer-events:none;white-space:pre';
  const tell = t => { box.textContent = t; if (!box.isConnected) document.body?.append(box); };

  let job = { id: 0, label: '' };
  const device = matchMedia('(pointer: coarse)').matches ? 'tablet' : 'computer';
  const send = r => fetch('/speed/report', { method: 'POST', body: JSON.stringify({ job: job.id, label: job.label, device, ...r }) }).catch(() => {});

  /** Puts everything in its place again before each picture. */
  let place = null;
  function scene(o) {
    const g = window.game, m = g.mission, f = g.flight, q = Math.SQRT1_2, c = m.course;
    const a = Math.atan2(-c.x, c.z) / 2, att = { w: Math.cos(a), x: 0, y: -Math.sin(a), z: 0 }, out = { x: -c.x, z: -c.z }, side = { x: c.z, z: -c.x };
    // Over the sea looking out, or low over the coast looking back at mountains, town and airfield.
    const pos = o.coast ? { x: out.x * 9000, y: 900, z: out.z * 9000 } : { x: out.x * 30000, y: 4500, z: out.z * 30000 }, turn = o.coast ? -1 : 1;
    const look = o.coast ? { w: Math.cos(a + Math.PI / 2), x: 0, y: -Math.sin(a + Math.PI / 2), z: 0 } : att;
    m.step = () => {}; m.shows = () => true; m.clock = 200; if (g.sortie) g.sortie.step = () => {};
    const all = [...m.covers.flatMap(p => p.jets), ...g.sortie.wings, ...m.fighters, ...m.bears];
    for (const j of m.covers.flatMap(p => p.jets)) { j.away = !o.jets; j.lost = false; }
    for (const b of m.fighters) { b.gone = o.jets ? '' : 'left'; b.throttle = 1; }
    for (const b of m.bears) b.gone = o.jets ? '' : 'left';
    m.flyers.length = 0;
    if (o.jets) for (let i = 0; i < 8; i++) m.flyers.push({ id: i, what: 'cruise', bank: 0, gone: '', place: 0, from: 0, credit: 'gun', known: true, unit: { route: [] }, pos: { x: 0, y: 0, z: 0 }, vel: { x: c.x * 200, y: 0, z: c.z * 200 } });
    const spots = [...all, ...m.flyers].map((t, i, l) => {
      const n = l.length, d = o.jets === 'near' ? 250 + 1500 * (i / n) : 5500 + 9000 * (i / n), s = ((i * 7) % n / (n - 1) - 0.5) * 0.75 * d, h = (((i * 5) % n) / (n - 1) - 0.35) * 0.32 * d;
      return { t, p: { x: pos.x + turn * out.x * d + side.x * s, y: Math.max(300, pos.y + h), z: pos.z + turn * out.z * d + side.z * s } };
    });
    place = () => {
      Object.assign(f, { flown: true, onGround: false, power: 1, burning: false, crashed: false, fuel: 2000, pos: { ...pos }, att: { ...look }, vel: { x: turn * out.x * 230, y: 0, z: turn * out.z * 230 }, rates: { x: 0, y: 0, z: 0 } });
      for (const { t, p } of spots) { const e = t.body?.pos && t.frame?.engines !== undefined ? t.body : null; Object.assign(t.pos, p); if (e) Object.assign(e.pos, p); }
    };
    place();
  }
  const mark = () => { const g = window.game, r = g.world.renderer; return { lines: r.domElement.height, shadows: g.world.near.on, mirrors: g.world.glass.leisure.full }; };
  let sum = null;
  /** Counts what one picture sends to the graphics chip, over all its passes. */
  function count() { const i = window.game.world.renderer.info; i.autoReset = false; i.reset(); return new Promise(done => { let n = 0; after = () => { if (n++ === 0) { i.reset(); return; } sum = { triangles: i.render.triangles, calls: i.render.calls }; i.autoReset = true; after = null; done(sum); }; }); }
  function picture() { return new Promise(done => { after = () => { after = null; const from = window.game.world.renderer.domElement, c = document.createElement('canvas'); c.width = 960; c.height = 540; c.getContext('2d').drawImage(from, 0, 0, 960, 540); done(c.toDataURL('image/jpeg', 0.7)); }; }); }

  async function measure(name, o) {
    const w = window.game.world;
    scene(o); before = () => { place(); if (o.each) o.each(); };
    // Each scene starts with everything switched on, and the first pictures do not count.
    w.finest = 1080; w.setPixelated(false, 2160);
    for (const l of [w.near.leisure, w.glass.leisure]) Object.assign(l, { full: true, late: 0, calm: 0, held: 10 });
    tell(`Speed test: ${name}\nPlease keep the screen on`);
    await wait(1500);
    // First as you would play it: the game may switch off shadows, mirrors and lines.
    gaps = []; lastAt = 0; await wait(4000); const g = gaps, played = mark(); gaps = null;
    // Then all the work of one picture with everything on.
    const all = [w.near.leisure, w.glass.leisure], step = all.map(l => l.step);
    // With `finest` at its lowest the game does not reduce the lines again.
    w.finest = 1080; w.setPixelated(false, 2160); w.finest = 720;
    for (const l of all) { l.full = true; l.step = () => {}; }
    await wait(500); work = []; script = []; finish = true; await wait(2000); finish = false; const [ms, js] = [work, script]; work = script = null;
    const full = mark(), n = await count(), shot = await picture();
    all.forEach((l, i) => { l.step = step[i]; }); w.finest = 1080;
    await send({ name, rate: +(1000 * g.length / g.reduce((a, b) => a + b, 0)).toFixed(1), gap: { half: at(g, 0.5), worst5: at(g, 0.95), worst: at(g, 1) }, late: +(g.filter(x => x > 25).length / g.length).toFixed(3), played, work: { half: at(ms, 0.5), worst5: at(ms, 0.95) }, script: { half: at(js, 0.5), worst5: at(js, 0.95) }, full, ...n, picture: shot });
  }
  /** The real battle with its rules, trails and missiles. The jet flies straight on and cannot be hurt. */
  async function battle() {
    await start(); const g = window.game, m = g.mission, f = g.flight, w = g.world, c = m.course, a = Math.atan2(-c.x, c.z) / 2;
    f.flown = true; f.onGround = false; f.pos = { x: -c.x * 24000, y: 5000, z: -c.z * 24000 };
    for (const p of m.holders) { p.stage = 'attack'; p.merged = true; for (const j of p.jets) j.pos = { ...m.arena(p.side) }; }
    for (const b of m.bears) if (b.wave === 0) { const k = 70000 / Math.hypot(b.pos.x, b.pos.z); b.pos.x *= k; b.pos.z *= k; Object.assign(b.body.pos, b.pos); }
    const along = { x: -c.x * 230, y: 0, z: -c.z * 230 };
    before = () => { f.att = { w: Math.cos(a), x: 0, y: -Math.sin(a), z: 0 }; f.vel = { ...along }; f.pos.y = 5000; f.rates = { x: 0, y: 0, z: 0 }; f.crashed = false; f.fuel = 2000; f.power = 0.9; f.burning = false; if (Math.hypot(f.pos.x, f.pos.z) > 45000) { along.x *= -1; along.z *= -1; } };
    m.damage && (m.wound0 = m.damage.hit, m.damage.hit = () => null);
    w.finest = 1080; w.setPixelated(false, 2160); for (const l of [w.near.leisure, w.glass.leisure]) Object.assign(l, { full: true, late: 0, calm: 0, held: 10 });
    tell('Speed test: half a minute of the real battle\nPlease keep the screen on');
    await wait(1500); gaps = []; lastAt = 0; work = []; script = []; await wait(30000); const g1 = gaps, js = script, end = mark(); gaps = work = script = null;
    const n = await count(), shot = await picture();
    await send({ name: 'battle', rate: +(1000 * g1.length / g1.reduce((x, y) => x + y, 0)).toFixed(1), gap: { half: at(g1, 0.5), worst5: at(g1, 0.95), worst: at(g1, 1) }, late: +(g1.filter(x => x > 25).length / g1.length).toFixed(3), played: end, script: { half: at(js, 0.5), worst5: at(js, 0.95) }, mode: g.mode, phase: g.mission?.phase, ...n, picture: shot });
  }
  async function start() {
    before = null;
    if (window.game.mode !== 'europe') { location.hash = ''; }
    await press('Northwester', '#europe'); await press('Choose the load', '#brief'); await press('runway', '#arming');
    await until(() => { if (window.game.mode === 'boarding') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })), window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true })); return window.game.mode === 'flying' && window.game.mission; }, 'the runway');
    await wait(1500); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter', key: 'Enter', bubbles: true }));
  }

  async function run() {
    job = await fetch('/speed/job').then(r => r.json());
    const lock = async () => { try { await navigator.wakeLock?.request('screen'); } catch { /* the owner keeps it awake */ } };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void lock(); }); void lock();
    tell('Speed test: loading');
    try {
      await until(() => window.game, 'the game'); await wait(2500);
      const gl = game.world.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
      await send({ name: 'device', agent: navigator.userAgent, chip: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '', screen: [screen.width, screen.height, devicePixelRatio], window: [innerWidth, innerHeight], points: navigator.maxTouchPoints, depth: game.world.depthMode });
      for (let i = 0; i < 40 && window.game.mode !== 'europe'; i++) { const o = [...document.querySelectorAll('#lobby button')].find(b => b.textContent.includes('Operations') && shown(b)); if (o && window.game.mode === 'lobby') o.click(); else if (window.game.mode === 'intro') document.getElementById('intro').click(); await wait(900); }
      await battle();
      location.hash = 'still';
      const m = window.game.mission; if (m && m.phase !== 'failed') {
        await measure('sea, no other aircraft', { jets: '' });
        await measure('sea, all far', { jets: 'far' });
        await measure('sea, all near', { jets: 'near' });
        await measure('coast, no other aircraft', { jets: '', coast: true });
        await measure('coast, all far', { jets: 'far', coast: true });
        await measure('coast, all near', { jets: 'near', coast: true });
      }
      await send({ name: 'done' });
      tell('Speed test done. Please leave this page open:\nit starts again by itself if I need another run');
    } catch (e) { await send({ name: 'error', text: String(e), mode: window.game?.mode }); tell(`Speed test stopped: ${e}`); }
    before = null;
    for (;;) { await wait(4000); const next = await fetch('/speed/job').then(r => r.json()).catch(() => job); if (next.id !== job.id) location.reload(); }
  }
  addEventListener('error', e => void send({ name: 'page error', text: e.message }));
  addEventListener('load', () => void run());
})();
