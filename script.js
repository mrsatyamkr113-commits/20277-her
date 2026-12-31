/* ==========================================================
   For You, Always — interactions
   Vanilla JS, no dependencies. Works when index.html is opened directly.
   ========================================================== */
(() => {
  'use strict';

  /* ---------- Helpers ---------- */
  const TAU = Math.PI * 2;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TOTAL = 6;
  const body = document.body;
  const pages = $$('.page');
  const pageIndex = $('#pageIndex');
  const progressBar = $('#progressBar');
  const backBtn = $('#backBtn');
  const veil = $('#veil');

  let current = 1;
  let busy = false;

  /* ---------- Shared heart drawing ---------- */
  function heartPath(c, cx, cy, s) {
    c.beginPath();
    c.moveTo(cx, cy + s * 0.5);
    c.bezierCurveTo(cx - s * 0.62, cy + s * 0.05, cx - s * 0.52, cy - s * 0.55, cx, cy - s * 0.18);
    c.bezierCurveTo(cx + s * 0.52, cy - s * 0.55, cx + s * 0.62, cy + s * 0.05, cx, cy + s * 0.5);
    c.closePath();
  }

  function makeHeartSprite(fill, glow, blur, size = 128) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.shadowColor = glow;
    g.shadowBlur = blur;
    g.fillStyle = fill;
    heartPath(g, size / 2, size / 2, size * 0.55);
    g.fill();
    return c;
  }

  function makePixelHeart() {
    const rows = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
    const cell = 12;
    const c = document.createElement('canvas');
    c.width = 7 * cell;
    c.height = 6 * cell;
    const g = c.getContext('2d');
    g.fillStyle = '#F3DCE1';
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '#') g.fillRect(x * cell, y * cell, cell - 2, cell - 2);
      });
    });
    return c;
  }

  /* ---------- Page chrome & navigation ---------- */
  function setChrome(n) {
    pageIndex.textContent = `0${n} / 0${TOTAL}`;
    progressBar.style.width = `${(n / TOTAL) * 100}%`;
    body.dataset.tone = String(n);
    backBtn.classList.toggle('is-hidden', n === 1);
    backBtn.disabled = n === 1;
  }

  function leavePage(n) {
    if (n === 4) game.stop();
    if (n === 3) rain.deactivate();
    if (n === 5) letter.reset();
    if (n === 6) book.reset();
  }

  function enterPage(n) {
    if (n === 3) rain.activate();
    if (n === 5) letter.play();
  }

  function swap(n) {
    const prev = current;
    leavePage(prev);
    pages.forEach((p) => p.classList.toggle('is-active', Number(p.dataset.page) === n));
    current = n;
    setChrome(n);
    enterPage(n);
  }

  function goTo(n) {
    if (n < 1 || n > TOTAL || n === current || busy) return;
    busy = true;
    if (reduceMotion) {
      swap(n);
      busy = false;
      return;
    }
    veil.classList.add('is-on');
    setTimeout(() => {
      swap(n);
      setTimeout(() => veil.classList.remove('is-on'), 240);
      setTimeout(() => { busy = false; }, 950);
    }, 520);
  }

  /* ---------- Background music (never restarts between pages) ---------- */
  const bgm = $('#bgm');
  const musicBtn = $('#musicBtn');
  let musicWanted = false;
  let musicFade = 0;

  function fadeVolume(to, ms, done) {
    cancelAnimationFrame(musicFade);
    const from = bgm.volume;
    const start = performance.now();
    const step = (now) => {
      const t = clamp((now - start) / ms, 0, 1);
      bgm.volume = clamp(lerp(from, to, t), 0, 1);
      if (t < 1) musicFade = requestAnimationFrame(step);
      else if (done) done();
    };
    musicFade = requestAnimationFrame(step);
  }

  function setMusicUI(on) {
    musicBtn.setAttribute('aria-pressed', String(on));
    musicBtn.setAttribute('aria-label', on ? 'Pause background music' : 'Play background music');
  }

  function playMusic() {
    musicWanted = true;
    if (!bgm.paused) {
      fadeVolume(0.42, 1200);
      setMusicUI(true);
      return;
    }
    bgm.volume = 0;
    const p = bgm.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        setMusicUI(true);
        fadeVolume(0.42, 4800);
      }).catch(() => {
        musicWanted = false;
        setMusicUI(false);
      });
    }
  }

  function pauseMusic() {
    musicWanted = false;
    setMusicUI(false);
    fadeVolume(0, 900, () => {
      if (!musicWanted) bgm.pause();
    });
  }

  function toggleMusic() {
    if (musicWanted) pauseMusic();
    else playMusic();
  }

  /* ---------- Sound effects for the game (WebAudio, optional mute) ---------- */
  let audioCtx = null;
  let sfxMuted = false;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  }

  function tone(freq, dur = 0.25, type = 'sine', vol = 0.12, when = 0, slideTo = null) {
    if (!audioCtx || sfxMuted || audioCtx.state !== 'running') return;
    const t = audioCtx.currentTime + when;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  const sfx = {
    catch() { tone(880, 0.2, 'sine', 0.1, 0, 1320); },
    gold() { tone(1175, 0.22, 'triangle', 0.1, 0, 1568); tone(1760, 0.3, 'sine', 0.06, 0.09); },
    end() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.7, 'sine', 0.09, i * 0.13)); },
  };

  /* ---------- Ambient golden particles (whole experience) ---------- */
  const ambient = (() => {
    const canvas = $('#ambient');
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, parts = [], last = performance.now();
    const glow = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,244,233,1)');
      gr.addColorStop(0.25, 'rgba(241,217,166,0.75)');
      gr.addColorStop(1, 'rgba(214,180,119,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      return c;
    })();

    function makeParticle(init) {
      const z = Math.random();
      return {
        x: rand(0, w),
        y: init ? rand(0, h) : h + rand(0, 40),
        z,
        r: lerp(0.7, 2.6, z) * rand(0.8, 1.2),
        vy: lerp(6, 22, z) * rand(0.7, 1.3) * (reduceMotion ? 0.3 : 1),
        vx: rand(-4, 4) * z * (reduceMotion ? 0 : 1),
        ph: rand(0, TAU),
        tw: rand(0.6, 1.6),
        a: lerp(0.25, 0.9, z),
      };
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = clamp(Math.round((w * h) / 26000), 24, 70);
      parts = Array.from({ length: count }, () => makeParticle(true));
    }

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.y -= p.vy * dt;
        p.x += (p.vx + Math.sin(now / 1000 * 0.6 + p.ph) * 6 * p.z) * dt;
        if (p.y < -10) Object.assign(p, makeParticle(false));
        const tw = 0.55 + 0.45 * Math.sin(now / 1000 * p.tw + p.ph);
        const s = p.r * 6;
        ctx.globalAlpha = p.a * tw;
        ctx.drawImage(glow, p.x - s / 2, p.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }

    resize();
    requestAnimationFrame(frame);
    return { resize };
  })();

  /* ---------- Gallery: sparkles + 3D tilt ---------- */
  (function initGallery() {
    const sparkBox = $('#gallerySparks');
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('span');
      s.className = 'spark';
      s.style.left = `${rand(0, 100)}%`;
      s.style.top = `${rand(0, 100)}%`;
      s.style.setProperty('--s', `${rand(3, 8).toFixed(1)}px`);
      s.style.setProperty('--t', `${rand(4, 9).toFixed(1)}s`);
      s.style.setProperty('--d', `${(-rand(0, 8)).toFixed(1)}s`);
      s.style.setProperty('--dx', `${rand(-16, 16).toFixed(0)}px`);
      s.style.setProperty('--dy', `${rand(-40, -14).toFixed(0)}px`);
      sparkBox.appendChild(s);
    }

    $$('.polaroid').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        card.style.setProperty('--ty', `${((px - 0.5) * 14).toFixed(2)}deg`);
        card.style.setProperty('--tx', `${((0.5 - py) * 12).toFixed(2)}deg`);
        card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--tx', '0deg');
        card.style.setProperty('--ty', '0deg');
      });
    });
  })();

  /* ---------- Lightbox for photos ---------- */
  const lightbox = (() => {
    const box = $('#lightbox');
    const img = $('#lbImg');
    const cap = $('#lbCaption');
    const items = $$('.polaroid');
    let idx = 0;
    let lastFocus = null;

    function show(i) {
      idx = (i + items.length) % items.length;
      const src = items[idx].querySelector('img');
      img.setAttribute('src', src.getAttribute('src'));
      img.alt = src.alt;
      cap.textContent = items[idx].querySelector('figcaption').textContent;
    }

    function open(i) {
      lastFocus = document.activeElement;
      show(i);
      box.classList.add('is-open');
      $('#lbClose').focus({ preventScroll: true });
    }

    function close() {
      box.classList.remove('is-open');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    }

    items.forEach((item, i) => {
      item.addEventListener('click', () => open(i));
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open(i);
        }
      });
    });

    $('#lbClose').addEventListener('click', close);
    $('#lbPrev').addEventListener('click', (e) => { e.stopPropagation(); show(idx - 1); });
    $('#lbNext').addEventListener('click', (e) => { e.stopPropagation(); show(idx + 1); });
    box.addEventListener('click', (e) => { if (e.target === box) close(); });

    document.addEventListener('keydown', (e) => {
      if (!box.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });

    return { close };
  })();

  /* ---------- Page 03: heart rain ---------- */
  const rain = (() => {
    const canvas = $('#rainCanvas');
    const page = $('.page-3');
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1;
    let hearts = [];
    let sprites = null;
    let active = false;
    let raf = 0;
    let lastT = 0;
    let px = 0.5, py = 0.5, tpx = 0.5, tpy = 0.5;

    function buildSprites() {
      sprites = {
        soft: makeHeartSprite('#F6DDE2', 'rgba(216,154,169,0.95)', 14),
        rose: makeHeartSprite('#D89AA9', 'rgba(216,154,169,0.55)', 4),
        gold: makeHeartSprite('#F1D9A6', 'rgba(214,180,119,0.95)', 16),
        blur: makeHeartSprite('#E9B9C3', 'rgba(216,154,169,0.85)', 34),
        pixel: makePixelHeart(),
      };
    }

    function scale() {
      return clamp(Math.min(w, 1000) / 1000, 0.6, 1);
    }

    function makeHeart(initial) {
      const z = Math.random();
      let kind;
      if (Math.random() < 0.1) kind = 'pixel';
      else if (z > 0.72) kind = 'blur';
      else if (z > 0.38) kind = Math.random() < 0.5 ? 'soft' : 'gold';
      else kind = 'rose';
      return {
        x: rand(-20, w + 20),
        y: initial ? rand(-h * 0.1, h) : rand(-h * 0.25, -20),
        z,
        kind,
        size: (lerp(8, 34, z * z)) * scale(),
        vy: lerp(22, 120, z) * rand(0.8, 1.2) * (reduceMotion ? 0.3 : 1),
        vr: rand(-0.5, 0.5),
        rot: rand(-0.6, 0.6),
        sway: rand(0.4, 1.1),
        amp: rand(6, 26) * (reduceMotion ? 0 : 1),
        phase: rand(0, TAU),
        a: lerp(0.18, 0.88, z) * rand(0.7, 1),
      };
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = page.clientWidth;
      h = page.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = clamp(Math.round((w * h) / 3400), 90, 300);
      hearts = Array.from({ length: count }, () => makeHeart(true)).sort((a, b) => a.z - b.z);
    }

    function frame(now) {
      if (!active) return;
      const t = now / 1000;
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      px += (tpx - px) * (1 - Math.exp(-dt * 3));
      py += (tpy - py) * (1 - Math.exp(-dt * 3));
      ctx.clearRect(0, 0, w, h);

      for (const hr of hearts) {
        hr.y += hr.vy * dt;
        hr.rot += hr.vr * dt;
        if (hr.y > h + 60) {
          Object.assign(hr, makeHeart(false));
        }
        const parX = (px - 0.5) * hr.z * -70;
        const parY = (py - 0.5) * hr.z * -36;
        const sx = hr.x + Math.sin(t * hr.sway + hr.phase) * hr.amp + parX;
        const sy = hr.y + parY;
        const s = hr.size;

        ctx.globalAlpha = hr.a;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(hr.rot);
        if (hr.kind === 'pixel') {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(sprites.pixel, -s * 0.5, -s * 0.43, s, s * 6 / 7);
        } else {
          const d = s * 1.7;
          ctx.drawImage(sprites[hr.kind], -d / 2, -d / 2, d, d);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }

    function activate() {
      if (!sprites) buildSprites();
      resize();
      active = true;
      lastT = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function deactivate() {
      active = false;
      cancelAnimationFrame(raf);
    }

    window.addEventListener('pointermove', (e) => {
      if (!active) return;
      tpx = clamp(e.clientX / window.innerWidth, 0, 1);
      tpy = clamp(e.clientY / window.innerHeight, 0, 1);
    }, { passive: true });

    window.addEventListener('deviceorientation', (e) => {
      if (!active || e.gamma == null) return;
      tpx = clamp(0.5 + e.gamma / 60, 0, 1);
      tpy = clamp(0.5 + (e.beta - 45) / 90, 0, 1);
    });

    return { activate, deactivate, resize };
  })();

  /* ---------- Page 04: catch the hearts ---------- */
  const game = (() => {
    const arena = $('#arena');
    const canvas = $('#gameCanvas');
    const ctx = canvas.getContext('2d');
    const scoreEl = $('#scoreVal');
    const timeEl = $('#timeVal');
    const finalEl = $('#finalScore');
    const startOv = $('#startOverlay');
    const endOv = $('#endOverlay');
    const muteBtn = $('#muteBtn');
    const DURATION = 30;

    let W = 0, H = 0, dpr = 1;
    let state = 'idle'; // idle | playing | over
    let score = 0;
    let elapsed = 0;
    let spawnTimer = 0;
    let goldCount = 0;
    let hearts = [];
    let parts = [];
    let rings = [];
    let raf = 0;
    let lastT = 0;
    let bgCanvas = null;
    let sprites = null;
    const keys = { left: false, right: false };
    const player = { x: 0, targetX: 0, w: 96, h: 30, y: 0, dragging: false };

    function buildSprites() {
      sprites = {
        rose: makeHeartSprite('#E7AFBB', 'rgba(216,154,169,0.85)', 16, 96),
        gold: makeHeartSprite('#F4DCA6', 'rgba(241,217,166,0.95)', 18, 96),
      };
    }

    function buildBackground() {
      bgCanvas = document.createElement('canvas');
      bgCanvas.width = Math.max(1, Math.round(W * dpr));
      bgCanvas.height = Math.max(1, Math.round(H * dpr));
      const g = bgCanvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(43,7,20,0.15)');
      grad.addColorStop(1, 'rgba(100,23,46,0.55)');
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      const glow = g.createRadialGradient(W / 2, H + 40, 10, W / 2, H + 40, H * 0.7);
      glow.addColorStop(0, 'rgba(214,180,119,0.28)');
      glow.addColorStop(1, 'rgba(214,180,119,0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, W, H);
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      W = rect.width || 320;
      H = rect.height || 480;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      player.w = clamp(W * 0.26, 72, 118);
      player.y = H - 46;
      player.x = clamp(player.x || W / 2, player.w / 2, W - player.w / 2);
      player.targetX = clamp(player.targetX || W / 2, player.w / 2, W - player.w / 2);
      buildBackground();
      if (state !== 'playing') drawFrame();
    }

    function resetState() {
      score = 0;
      elapsed = 0;
      spawnTimer = 0.6;
      goldCount = 0;
      hearts = [];
      parts = [];
      rings = [];
      player.x = W / 2;
      player.targetX = W / 2;
      scoreEl.textContent = '0';
      timeEl.textContent = String(DURATION);
    }

    function spawnHeart(d) {
      const gold = ++goldCount % 11 === 0;
      const r = gold ? 15 : clamp(W * 0.05, 14, 20) * rand(0.9, 1.15);
      hearts.push({
        x: rand(r, W - r),
        y: -r * 2,
        r,
        gold,
        vy: H * lerp(0.23, 0.44, d) * rand(0.85, 1.18),
        vx: rand(-1, 1) * lerp(0, 26, d),
        rot: rand(-0.4, 0.4),
        vr: rand(-1, 1) * 0.9,
      });
    }

    function burst(x, y, gold) {
      const n = gold ? 26 : 14;
      for (let i = 0; i < n; i++) {
        const a = rand(-Math.PI * 0.9, -Math.PI * 0.1);
        const sp = rand(60, gold ? 300 : 230);
        parts.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: rand(0.5, 0.9),
          max: 0.9,
          size: rand(1.4, gold ? 3.4 : 2.6),
          col: Math.random() < 0.5 ? '#F1D9A6' : '#D89AA9',
        });
      }
      rings.push({ x, y, life: 0.5, max: 0.5, gold });
    }

    function updateHud() {
      scoreEl.textContent = String(score);
      scoreEl.classList.remove('bump');
      void scoreEl.offsetWidth;
      scoreEl.classList.add('bump');
    }

    function update(dt) {
      elapsed += dt;
      const left = Math.max(0, DURATION - elapsed);
      const tShown = String(Math.ceil(left));
      if (timeEl.textContent !== tShown) timeEl.textContent = tShown;

      const d = clamp(elapsed / DURATION, 0, 1);

      // Player movement: keys move at a steady speed, pointer drag eases toward the finger
      const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dir !== 0) {
        player.x += dir * W * (0.95 + 0.3 * d) * dt;
        player.targetX = player.x;
      } else if (player.dragging) {
        player.x += (player.targetX - player.x) * (1 - Math.exp(-dt * 18));
      }
      player.x = clamp(player.x, player.w / 2, W - player.w / 2);

      // Spawning, faster as time goes on
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnHeart(d);
        if (d > 0.45 && Math.random() < 0.3 + 0.3 * d) spawnHeart(d);
        spawnTimer = lerp(0.95, 0.36, d) * rand(0.75, 1.15);
      }

      // Hearts: move, catch or drop
      for (let i = hearts.length - 1; i >= 0; i--) {
        const hr = hearts[i];
        hr.y += hr.vy * dt;
        hr.x += hr.vx * dt;
        hr.rot += hr.vr * dt;
        hr.x = clamp(hr.x, hr.r, W - hr.r);

        const hitX = Math.abs(hr.x - player.x) <= player.w / 2 + hr.r * 0.4;
        const hitY = hr.y + hr.r >= player.y && hr.y - hr.r <= player.y + player.h;
        if (hitX && hitY) {
          score += hr.gold ? 3 : 1;
          burst(hr.x, player.y + 4, hr.gold);
          if (hr.gold) sfx.gold();
          else sfx.catch();
          updateHud();
          hearts.splice(i, 1);
        } else if (hr.y - hr.r > H + 10) {
          hearts.splice(i, 1);
        }
      }

      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 520 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) parts.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].life -= dt;
        if (rings[i].life <= 0) rings.splice(i, 1);
      }

      if (elapsed >= DURATION) endGame();
    }

    function drawBasket() {
      const x = player.x;
      const y = player.y;
      const hw = player.w / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(214,180,119,0.85)';
      ctx.shadowBlur = 22;
      const grad = ctx.createLinearGradient(0, y, 0, y + 30);
      grad.addColorStop(0, 'rgba(255,244,233,0.95)');
      grad.addColorStop(0.4, 'rgba(241,217,166,0.85)');
      grad.addColorStop(1, 'rgba(100,23,46,0.9)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - hw, y);
      ctx.lineTo(x + hw, y);
      ctx.quadraticCurveTo(x + hw * 0.5, y + 32, x, y + 32);
      ctx.quadraticCurveTo(x - hw * 0.5, y + 32, x - hw, y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(241,217,166,0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - hw, y);
      ctx.lineTo(x + hw, y);
      ctx.stroke();
      ctx.restore();
    }

    function drawScene() {
      ctx.clearRect(0, 0, W, H);
      if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);

      for (const hr of hearts) {
        const s = hr.r * 2.5;
        ctx.save();
        ctx.translate(hr.x, hr.y);
        ctx.rotate(hr.rot);
        ctx.drawImage(sprites[hr.gold ? 'gold' : 'rose'], -s / 2, -s / 2, s, s);
        ctx.restore();
      }

      for (const p of parts) {
        ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      }
      for (const rg of rings) {
        const k = 1 - rg.life / rg.max;
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.strokeStyle = rg.gold ? '#F1D9A6' : '#D89AA9';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, 6 + k * 26, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      drawBasket();
    }

    function drawFrame() {
      if (!sprites) buildSprites();
      drawScene();
    }

    function frame(now) {
      if (state !== 'playing') return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      update(dt);
      if (state === 'playing') {
        drawScene();
        raf = requestAnimationFrame(frame);
      }
    }

    function showOverlay(which) {
      startOv.classList.toggle('is-on', which === 'start');
      endOv.classList.toggle('is-on', which === 'end');
    }

    function start() {
      ensureAudio();
      if (!sprites) buildSprites();
      resize();
      resetState();
      state = 'playing';
      showOverlay(null);
      cancelAnimationFrame(raf);
      lastT = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function endGame() {
      state = 'over';
      cancelAnimationFrame(raf);
      player.dragging = false;
      keys.left = false;
      keys.right = false;
      finalEl.textContent = String(score);
      timeEl.textContent = '0';
      showOverlay('end');
      sfx.end();
      drawScene();
    }

    function stop() {
      state = 'idle';
      cancelAnimationFrame(raf);
      player.dragging = false;
      keys.left = false;
      keys.right = false;
      showOverlay('start');
      if (sprites) {
        resetState();
        resize();
      }
    }

    /* Input: keyboard */
    window.addEventListener('keydown', (e) => {
      if (current !== 4) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keys.left = true;
        if (e.key.startsWith('Arrow')) e.preventDefault();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keys.right = true;
        if (e.key.startsWith('Arrow')) e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    });
    window.addEventListener('blur', () => { keys.left = false; keys.right = false; });

    /* Input: pointer / touch drag */
    function setTargetFromEvent(e) {
      const rect = canvas.getBoundingClientRect();
      player.targetX = clamp(e.clientX - rect.left, player.w / 2, W - player.w / 2);
    }

    arena.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.overlay')) return;
      player.dragging = true;
      setTargetFromEvent(e);
      try { arena.setPointerCapture(e.pointerId); } catch (_) { /* not needed */ }
      e.preventDefault();
    });
    arena.addEventListener('pointermove', (e) => {
      if (!player.dragging) return;
      setTargetFromEvent(e);
    });
    const endDrag = () => { player.dragging = false; };
    arena.addEventListener('pointerup', endDrag);
    arena.addEventListener('pointercancel', endDrag);
    arena.addEventListener('lostpointercapture', endDrag);

    /* Buttons */
    $('#startBtn').addEventListener('click', start);
    $('#restartBtn').addEventListener('click', start);
    $('#againBtn').addEventListener('click', start);
    $('#surpriseBtn').addEventListener('click', () => goTo(5));
    muteBtn.addEventListener('click', () => {
      sfxMuted = !sfxMuted;
      muteBtn.textContent = sfxMuted ? 'Sound off' : 'Sound on';
      muteBtn.setAttribute('aria-pressed', String(sfxMuted));
    });

    resize();
    return { start, stop, resize };
  })();

  /* ---------- Page 05: the love letter (typewriter) ---------- */
  const letter = (() => {
    const lines = $$('.l-line');
    const letterEl = $('#letter');
    const madeWith = $('#madeWith');
    const nextWrap = $('#letterNextWrap');
    const wrap = $('#letterWrap');
    let token = 0;
    let timers = [];

    lines.forEach((el) => { el.dataset.html = el.innerHTML; });

    const wait = (ms) => new Promise((resolve) => {
      const id = setTimeout(resolve, ms);
      timers.push(id);
    });

    function clearTimers() {
      timers.forEach(clearTimeout);
      timers = [];
    }

    function keepInView() {
      if (letterEl.scrollHeight > letterEl.clientHeight) {
        letterEl.scrollTop = letterEl.scrollHeight;
      }
    }

    async function typeInto(el, html, my) {
      const caret = document.createElement('span');
      caret.className = 'caret';
      el.textContent = '';
      el.appendChild(caret);
      const parts = html.split(/(<br\s*\/?>)/i);
      for (const part of parts) {
        if (my !== token) return;
        if (/^<br/i.test(part)) {
          el.insertBefore(document.createElement('br'), caret);
          await wait(180);
          continue;
        }
        for (const ch of part) {
          if (my !== token) return;
          el.insertBefore(document.createTextNode(ch), caret);
          keepInView();
          const delay = /[.,]/.test(ch) ? 150 : ch === ' ' ? 16 : 20 + Math.random() * 20;
          await wait(delay);
        }
      }
      caret.remove();
    }

    function showAll() {
      lines.forEach((el) => { el.innerHTML = el.dataset.html; });
      madeWith.classList.add('is-ready');
      nextWrap.classList.remove('is-waiting');
    }

    async function play() {
      token++;
      const my = token;
      clearTimers();
      lines.forEach((el) => { el.textContent = ''; });
      madeWith.classList.remove('is-ready');
      nextWrap.classList.add('is-waiting');

      if (reduceMotion) {
        showAll();
        return;
      }

      await wait(1500);
      for (const el of lines) {
        if (my !== token) return;
        await typeInto(el, el.dataset.html, my);
        if (my !== token) return;
        await wait(el.classList.contains('sign') ? 260 : 360);
      }
      if (my !== token) return;
      madeWith.classList.add('is-ready');
      nextWrap.classList.remove('is-waiting');
    }

    function reset() {
      token++;
      clearTimers();
      lines.forEach((el) => { el.textContent = ''; });
      madeWith.classList.remove('is-ready');
      nextWrap.classList.add('is-waiting');
    }

    // Tap anywhere on the letter (outside the button) to show the whole letter at once
    wrap.addEventListener('click', (e) => {
      if (current !== 5) return;
      if (e.target.closest('button')) return;
      if (nextWrap.classList.contains('is-waiting')) showAll();
    });

    return { play, reset, showAll };
  })();

  /* ---------- Page 06: the book of lilies ---------- */
  const book = (() => {
    const bookEl = $('#book');
    const finale = $('.finale');
    const hint = $('#bookHint');
    let timers = [];
    let opened = false;
    hint.classList.add('pulse');

    function open() {
      if (opened) return;
      opened = true;
      bookEl.classList.add('is-moved');
      hint.classList.add('is-hidden');
      hint.classList.remove('pulse');
      bookEl.setAttribute('aria-label', 'Book opened');
      timers.push(setTimeout(() => bookEl.classList.add('is-open'), 900));
      timers.push(setTimeout(() => finale.classList.add('is-opened'), 8000));
    }

    function reset() {
      timers.forEach(clearTimeout);
      timers = [];
      opened = false;
      bookEl.classList.remove('is-moved', 'is-open');
      finale.classList.remove('is-opened');
      hint.classList.remove('is-hidden');
      hint.classList.add('pulse');
      bookEl.setAttribute('aria-label', 'Open the book');
    }

    bookEl.addEventListener('click', open);
    bookEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });

    // Sparkles drifting around the book
    const sparkBox = $('#bookSparks');
    for (let i = 0; i < 26; i++) {
      const s = document.createElement('span');
      s.style.left = `${rand(4, 96)}%`;
      s.style.top = `${rand(6, 94)}%`;
      s.style.setProperty('--t', `${rand(4, 8).toFixed(1)}s`);
      s.style.setProperty('--d', `${(-rand(0, 8)).toFixed(1)}s`);
      s.style.setProperty('--dx', `${rand(-14, 14).toFixed(0)}px`);
      s.style.setProperty('--dy', `${rand(-40, -16).toFixed(0)}px`);
      s.style.width = s.style.height = `${rand(2, 4.5).toFixed(1)}px`;
      sparkBox.appendChild(s);
    }

    return { reset };
  })();

  /* ---------- Opening page controls ---------- */
  $('#openBtn').addEventListener('click', () => {
    playMusic();
    goTo(2);
  });

  document.addEventListener('click', (e) => {
    const next = e.target.closest('[data-next]');
    if (next) goTo(current + 1);
  });

  backBtn.addEventListener('click', () => goTo(current - 1));
  $('#againFinale').addEventListener('click', () => goTo(1));
  musicBtn.addEventListener('click', toggleMusic);

  setMusicUI(false);
  setChrome(1);

  // Soft intro: the screen starts almost fully dark and lifts into the opening
  setTimeout(() => {
    veil.classList.add('intro');
    veil.classList.remove('is-on');
    setTimeout(() => veil.classList.remove('intro'), 3400);
  }, 250);

  // Keep canvases sized correctly
  let resizeRaf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      ambient.resize();
      rain.resize();
      game.resize();
    });
  });
})();