// G-Bro PPG gaming portal: games played with the board's three touch pads (or the buttons on screen).
// The board beeps and lights up as you play. Built by Link X Team at Link X Lab.
'use strict';
const Games = {
  cur: null, raf: 0, pads: [false, false, false, false], W: 480, H: 640,
  LIST: {
    flappy: { name: 'Flappy G-Bro', hint: 'Pad 1 = flap' },
    dino: { name: 'Dino Dash', hint: 'Pad 1 jump · Pad 2 duck' },
    bricks: { name: 'Brick Breaker', hint: 'Pad 1 ← · Pad 2 launch · Pad 3 →' },
    simon: { name: 'Simon Says', hint: 'Repeat with pads 1 2 3' },
    pong: { name: 'Retro Pong', hint: 'Pad 1 left · Pad 3 right' },
    race: { name: 'Touch Racer', hint: 'Tap the lit pad fast' },
  },
  best(k, v) {
    const b = store.get('best', {});
    if (v !== undefined && v > (b[k] || 0)) { b[k] = v; store.set('best', b); return true; }
    return b[k] || 0;
  },
  menu() {
    const b = store.get('best', {});
    $('best').innerHTML = Object.entries(this.LIST).map(([k, g]) => `<tr><td>${g.name}</td><td style="text-align:right"><b>${b[k] || 0}</b></td></tr>`).join('');
    $('gameMenu').classList.remove('hidden');
    $('gamePlay').classList.add('hidden');
  },
  start(k) {
    this.quit(true);
    App.fx({ cmd: 'stop' });                      // the board's own program would also react to the pads
    if (!this.LIST[k]) k = 'flappy';
    $('gameMenu').classList.add('hidden');
    $('gamePlay').classList.remove('hidden');
    $('gameName').textContent = this.LIST[k].name;
    $('gameHint').textContent = this.LIST[k].hint;
    if ($('dtGameName')) $('dtGameName').textContent = this.LIST[k].name;
    if ($('dtGameHint')) $('dtGameHint').textContent = this.LIST[k].hint;
    const cv = $('gameCanvas');
    if (!this._hasCvListener) {
      this._hasCvListener = true;
      cv.addEventListener('pointerdown', e => {
        if (!this.cur) return;
        const rect = cv.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        if (this.key === 'flappy') {
          this.pad(1, true);
          setTimeout(() => this.pad(1, false), 120);
        } else if (this.key === 'dino') {
          if (y > 0.65) {
            this.pad(2, true);
            setTimeout(() => this.pad(2, false), 180);
          } else {
            this.pad(1, true);
            setTimeout(() => this.pad(1, false), 120);
          }
        } else if (this.key === 'bricks' || this.key === 'pong') {
          if (y < 0.45 || (x >= 0.35 && x <= 0.65)) {
            this.pad(2, true);
            setTimeout(() => this.pad(2, false), 120);
          } else if (x < 0.35) {
            this.pad(1, true);
            setTimeout(() => this.pad(1, false), 150);
          } else {
            this.pad(3, true);
            setTimeout(() => this.pad(3, false), 150);
          }
        } else if (this.key === 'simon' || this.key === 'race') {
          if (x < 0.33) {
            this.pad(1, true);
            setTimeout(() => this.pad(1, false), 150);
          } else if (x < 0.66) {
            this.pad(2, true);
            setTimeout(() => this.pad(2, false), 150);
          } else {
            this.pad(3, true);
            setTimeout(() => this.pad(3, false), 150);
          }
        }
      });
    }
    this.ctx = cv.getContext('2d');
    this.cur = (GAME[k] || GAME.flappy)();
    this.key = k;
    this.t = performance.now();
    if (NATIVE && NATIVE.keepScreenOn) NATIVE.keepScreenOn(true);
    const loop = now => {
      const dt = Math.min(3, (now - this.t) / 16.667);
      this.t = now;
      if (this.cur) { this.cur.step(dt); this.cur.draw(this.ctx); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  quit(keepView) {
    cancelAnimationFrame(this.raf);
    if (this.cur) { App.fx({ cmd: 'off' }); App.fx({ cmd: 'quiet' }); }
    this.cur = null;
    this.pads = [false, false, false, false];
    if (NATIVE && NATIVE.keepScreenOn) NATIVE.keepScreenOn(store.get('awake', false));
    if (!keepView) this.menu();
  },
  pad(n, down, fromBoard) {
    down = !!down;
    if (this.pads[n] === down) return;
    this.pads[n] = down;
    const b = $('gp' + n);
    if (b) b.classList.toggle('pri', down);
    if (this.cur && this.cur.input) this.cur.input(n, down);
    void fromBoard;
  },
  // feedback on the board (and a little vibration)
  beep(hz, ms) { App.fx({ cmd: 'tone', hz, ms }); },
  rgb(r, g, b) { App.fx({ cmd: 'rgb', r, g, b }); },
  buzz(ms) { if (window.playLocalTone) window.playLocalTone(800, ms || 100); if (NATIVE && NATIVE.vibrate) NATIVE.vibrate(ms); },
  over(k, score) {
    const rec = this.best(k, score);
    this.beep(196, 450); this.rgb(255, 0, 0); this.buzz(200);
    setTimeout(() => App.fx({ cmd: 'off' }), 700);
    return rec === true;
  },
};

// shared drawing helpers
function txt(c, s, x, y, size, col, align) {
  c.fillStyle = col || '#fff';
  c.font = `800 ${size || 28}px system-ui, sans-serif`;
  c.textAlign = align || 'center';
  c.textBaseline = 'middle';
  c.fillText(s, x, y);
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill(); }
function hit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

const GAME = {
  // ------------------------------------------------------------------ Flappy G-Bro
  flappy() {
    const W = 480, H = 640, GAP = 175;
    let s;
    const reset = () => { s = { y: 300, vy: 0, pipes: [], t: 0, score: 0, state: 'ready', rec: false, cloud: 0 }; };
    reset();
    return {
      input(n, down) {
        if (n !== 1 || !down) return;
        if (s.state === 'over') { if (s.t > 40) reset(); return; }
        s.state = 'play';
        s.vy = -7.6;
        Games.beep(880, 50);
      },
      step(dt) {
        s.cloud += dt;
        if (s.state !== 'play') { s.t += dt; return; }
        s.t += dt;
        s.vy += 0.42 * dt;
        s.y += s.vy * dt;
        if (!s.pipes.length || s.pipes[s.pipes.length - 1].x < W - 230) s.pipes.push({ x: W + 20, top: 90 + Math.random() * (H - 260 - GAP), done: false });
        const bird = { x: 110, y: s.y - 16, w: 36, h: 30 };
        for (const p of s.pipes) {
          p.x -= 2.8 * dt;
          if (!p.done && p.x + 70 < 110) {
            p.done = true;
            s.score++;
            Games.beep(1568, 60);
            Games.rgb(0, 255, 60);
            setTimeout(() => App.fx({ cmd: 'off' }), 120);
          }
          if (hit(bird, { x: p.x, y: 0, w: 70, h: p.top }) || hit(bird, { x: p.x, y: p.top + GAP, w: 70, h: H })) this.die();
        }
        s.pipes = s.pipes.filter(p => p.x > -80);
        if (s.y > H - 60 || s.y < 0) this.die();
      },
      die() { if (s.state === 'over') return; s.state = 'over'; s.t = 0; s.rec = Games.over('flappy', s.score); },
      draw(c) {
        const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b3a6b'); g.addColorStop(1, '#3b78c2');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = '#ffffff22';
        for (let i = 0; i < 4; i++) { const x = (i * 160 - s.cloud * 0.6) % 640; rrect(c, (x + 640) % 640 - 80, 80 + i * 70, 120, 34, 17); }
        for (const p of s.pipes) {
          c.fillStyle = '#2fbf5a'; rrect(c, p.x, -10, 70, p.top + 10, 10); rrect(c, p.x, p.top + GAP, 70, H, 10);
          c.fillStyle = '#239048'; rrect(c, p.x - 6, p.top - 24, 82, 24, 8); rrect(c, p.x - 6, p.top + GAP, 82, 24, 8);
        }
        c.fillStyle = '#c98a3a'; c.fillRect(0, H - 44, W, 44);
        c.fillStyle = '#7ed957'; c.fillRect(0, H - 52, W, 10);
        // G-Bro bird
        c.save(); c.translate(128, s.y); c.rotate(Math.max(-0.5, Math.min(1.1, s.vy / 10)));
        c.fillStyle = '#ffb020'; c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(7, -6, 7, 0, 7); c.fill();
        c.fillStyle = '#111'; c.beginPath(); c.arc(9, -6, 3, 0, 7); c.fill();
        c.fillStyle = '#ff6a00'; c.beginPath(); c.moveTo(14, 2); c.lineTo(28, 6); c.lineTo(14, 10); c.fill();
        c.fillStyle = '#e09000'; c.beginPath(); c.ellipse(-6, 4, 10, 6, -0.4 + Math.sin(s.cloud * 0.5) * 0.4, 0, 7); c.fill();
        c.restore();
        txt(c, s.score, W / 2, 60, 52);
        if (s.state === 'ready') { txt(c, 'Touch pad 1 to fly', W / 2, H / 2 + 80, 28); txt(c, 'Best ' + Games.best('flappy'), W / 2, H / 2 + 120, 20, '#fff9'); }
        if (s.state === 'over') { c.fillStyle = '#0008'; c.fillRect(0, 0, W, H); txt(c, 'Game over', W / 2, H / 2 - 40, 44); txt(c, 'Score ' + s.score + (s.rec ? '  ★ new best!' : ''), W / 2, H / 2 + 10, 26, '#ffb020'); txt(c, 'Pad 1 = play again', W / 2, H / 2 + 60, 22, '#fffc'); }
      },
    };
  },

  // ------------------------------------------------------------------ Dino Dash
  dino() {
    const W = 480, H = 640, GROUND = 470;
    let s;
    const reset = () => { s = { y: GROUND, vy: 0, obs: [], speed: 5, dist: 0, next: 60, state: 'ready', t: 0, rec: false, duck: false, leg: 0 }; };
    reset();
    return {
      input(n, down) {
        if (s.state === 'over') { if (down && n === 1 && s.t > 40) reset(); return; }
        if (n === 1 && down) {
          if (s.state === 'ready') s.state = 'play';
          if (s.y >= GROUND) { s.vy = -12.5; Games.beep(988, 60); }
        }
        if (n === 2) s.duck = down;
      },
      step(dt) {
        s.t += dt;
        if (s.state !== 'play') return;
        s.leg += dt * s.speed * 0.04;
        s.vy += (s.duck ? 1.4 : 0.65) * dt;
        s.y = Math.min(GROUND, s.y + s.vy * dt);
        if (s.y >= GROUND) s.vy = 0;
        s.dist += s.speed * dt;
        s.speed = Math.min(13, 5 + s.dist / 2500);
        s.next -= s.speed * dt;
        if (s.next <= 0) {
          const bird = s.dist > 1200 && Math.random() < 0.35;
          s.obs.push(bird ? { x: W + 20, y: GROUND - 92, w: 46, h: 26, bird: true } : { x: W + 20, y: GROUND - 54, w: 26 + Math.random() * 22, h: 54, bird: false });
          s.next = 260 + Math.random() * 320;
        }
        const me = s.duck && s.y >= GROUND ? { x: 70, y: s.y - 34, w: 54, h: 34 } : { x: 74, y: s.y - 62, w: 40, h: 62 };
        for (const o of s.obs) { o.x -= s.speed * dt; if (hit(me, { x: o.x + 4, y: o.y + 4, w: o.w - 8, h: o.h - 8 })) this.die(); }
        s.obs = s.obs.filter(o => o.x > -60);
        const sc = Math.floor(s.dist / 50);
        if (sc && sc % 100 === 0 && sc !== s.lastBeep) { s.lastBeep = sc; Games.beep(1760, 80); Games.rgb(0, 200, 255); setTimeout(() => App.fx({ cmd: 'off' }), 150); }
      },
      die() { if (s.state === 'over') return; s.state = 'over'; s.t = 0; s.rec = Games.over('dino', Math.floor(s.dist / 50)); },
      draw(c) {
        c.fillStyle = '#f2efe6'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#d7d1c0';
        for (let i = 0; i < 12; i++) c.fillRect(((i * 70 - s.dist) % 840 + 840) % 840 - 40, GROUND + 14 + (i % 3) * 9, 18, 3);
        c.fillStyle = '#555'; c.fillRect(0, GROUND, W, 3);
        for (const o of s.obs) {
          c.fillStyle = o.bird ? '#7a4cff' : '#2f8f3a';
          if (o.bird) { rrect(c, o.x, o.y, o.w, o.h, 10); c.fillStyle = '#5a2fd6'; c.fillRect(o.x + 8, o.y + (Math.sin(s.t * 0.3) > 0 ? -10 : 18), 26, 8); }
          else { rrect(c, o.x, o.y, o.w, o.h, 6); c.fillRect(o.x - 8, o.y + 16, 8, 16); c.fillRect(o.x + o.w, o.y + 10, 8, 16); }
        }
        // dino
        c.fillStyle = '#3a3a3a';
        const ducking = s.duck && s.y >= GROUND;
        if (ducking) { rrect(c, 70, s.y - 34, 58, 30, 8); rrect(c, 112, s.y - 40, 26, 20, 6); }
        else { rrect(c, 74, s.y - 62, 34, 44, 8); rrect(c, 92, s.y - 78, 34, 26, 7); c.fillRect(66, s.y - 46, 10, 12); }
        c.fillStyle = '#f2efe6'; c.fillRect(ducking ? 128 : 114, s.y - (ducking ? 34 : 72), 5, 5);
        c.fillStyle = '#3a3a3a';
        const l = Math.sin(s.leg * 6) > 0 ? 0 : 6;
        c.fillRect(80, s.y - 18, 8, 18 - l); c.fillRect(96, s.y - 18, 8, 12 + l);
        txt(c, String(Math.floor(s.dist / 50)).padStart(5, '0'), W - 20, 40, 26, '#555', 'right');
        txt(c, 'Best ' + Games.best('dino'), 20, 40, 18, '#999', 'left');
        if (s.state === 'ready') { txt(c, 'Pad 1 = jump', W / 2, 220, 30, '#333'); txt(c, 'Hold pad 2 = duck', W / 2, 262, 22, '#666'); }
        if (s.state === 'over') { txt(c, 'G A M E   O V E R', W / 2, 220, 32, '#333'); txt(c, (s.rec ? '★ New best! ' : '') + 'Pad 1 = again', W / 2, 266, 22, '#666'); }
      },
    };
  },

  // ------------------------------------------------------------------ Brick Breaker
  bricks() {
    const W = 480, H = 640, COLS = 8, ROWS = 6, BW = 52, BH = 22, TOP = 80;
    const COLORS = [[255, 77, 77], [255, 150, 40], [255, 210, 40], [60, 220, 120], [60, 160, 255], [170, 100, 255]];
    let s;
    const build = () => { const b = []; for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) b.push({ x: 12 + k * (BW + 6), y: TOP + r * (BH + 8), r, alive: true }); return b; };
    const reset = lvl => { s = { px: W / 2 - 50, pw: 100, bx: W / 2, by: H - 90, vx: 0, vy: 0, stuck: true, bricks: build(), lives: 3, score: s && lvl ? s.score : 0, level: lvl || 1, state: 'play', t: 0, rec: false }; };
    reset();
    return {
      input(n, down) {
        if (s.state === 'over') { if (down && s.t > 40) reset(); return; }
        if (n === 2 && down && s.stuck) { s.stuck = false; const sp = 5 + s.level; s.vx = (Math.random() < 0.5 ? -1 : 1) * sp * 0.6; s.vy = -sp; Games.beep(1200, 40); }
      },
      step(dt) {
        s.t += dt;
        if (s.state !== 'play') return;
        const mv = (Games.pads[3] ? 1 : 0) - (Games.pads[1] ? 1 : 0);
        s.px = Math.max(0, Math.min(W - s.pw, s.px + mv * 8 * dt));
        if (s.stuck) { s.bx = s.px + s.pw / 2; s.by = H - 72; return; }
        const steps = 3;
        for (let i = 0; i < steps; i++) {
          s.bx += s.vx * dt / steps; s.by += s.vy * dt / steps;
          if (s.bx < 8) { s.bx = 8; s.vx = Math.abs(s.vx); }
          if (s.bx > W - 8) { s.bx = W - 8; s.vx = -Math.abs(s.vx); }
          if (s.by < 8) { s.by = 8; s.vy = Math.abs(s.vy); }
          if (s.vy > 0 && s.by > H - 72 && s.by < H - 52 && s.bx > s.px - 6 && s.bx < s.px + s.pw + 6) {
            const k = (s.bx - (s.px + s.pw / 2)) / (s.pw / 2), sp = Math.hypot(s.vx, s.vy);
            s.vx = sp * k * 0.85; s.vy = -Math.sqrt(Math.max(1, sp * sp - s.vx * s.vx));
            Games.beep(660, 30);
          }
          for (const b of s.bricks) {
            if (!b.alive || s.bx < b.x - 7 || s.bx > b.x + BW + 7 || s.by < b.y - 7 || s.by > b.y + BH + 7) continue;
            b.alive = false;
            s.score += (ROWS - b.r) * 10;
            const ox = Math.min(Math.abs(s.bx - b.x), Math.abs(s.bx - b.x - BW)), oy = Math.min(Math.abs(s.by - b.y), Math.abs(s.by - b.y - BH));
            if (ox < oy) s.vx = -s.vx; else s.vy = -s.vy;
            const col = COLORS[b.r];
            Games.beep(500 + (ROWS - b.r) * 140, 40);
            Games.rgb(col[0], col[1], col[2]);
            break;
          }
        }
        if (s.by > H + 10) {
          s.lives--;
          Games.beep(220, 300); Games.buzz(120);
          if (s.lives <= 0) { s.state = 'over'; s.t = 0; s.rec = Games.over('bricks', s.score); } else s.stuck = true;
        }
        if (s.bricks.every(b => !b.alive)) { Games.beep(1568, 300); App.fx({ cmd: 'effect', name: 'rainbow', ms: 800 }); reset(s.level + 1); }
      },
      draw(c) {
        c.fillStyle = '#0b1020'; c.fillRect(0, 0, W, H);
        for (const b of s.bricks) {
          if (!b.alive) continue;
          const col = COLORS[b.r];
          c.fillStyle = `rgb(${col})`; rrect(c, b.x, b.y, BW, BH, 6);
          c.fillStyle = '#ffffff30'; c.fillRect(b.x + 4, b.y + 3, BW - 8, 4);
        }
        c.fillStyle = '#ffb020'; rrect(c, s.px, H - 60, s.pw, 14, 7);
        c.fillStyle = '#fff'; c.beginPath(); c.arc(s.bx, s.by, 8, 0, 7); c.fill();
        txt(c, 'Score ' + s.score, 16, 34, 20, '#fff', 'left');
        txt(c, 'Level ' + s.level, W / 2, 34, 20, '#8d99ab');
        txt(c, '♥'.repeat(Math.max(0, s.lives)), W - 16, 34, 22, '#ff5d5d', 'right');
        if (s.stuck && s.state === 'play') txt(c, 'Pad 2 = launch', W / 2, H / 2 + 60, 24, '#fffa');
        if (s.state === 'over') { c.fillStyle = '#000a'; c.fillRect(0, 0, W, H); txt(c, 'Game over', W / 2, H / 2 - 30, 44); txt(c, 'Score ' + s.score + (s.rec ? '  ★ best!' : ''), W / 2, H / 2 + 16, 26, '#ffb020'); txt(c, 'Any pad = again', W / 2, H / 2 + 60, 22, '#fffc'); }
      },
    };
  },

  // ------------------------------------------------------------------ Simon Says (lights + notes on the board)
  simon() {
    const W = 480, H = 640;
    const PADS = [null, { col: [255, 60, 60], hz: 523, x: 100 }, { col: [60, 220, 100], hz: 659, x: 240 }, { col: [70, 140, 255], hz: 784, x: 380 }];
    let s;
    const reset = () => { s = { seq: [], pos: 0, state: 'ready', lit: 0, litUntil: 0, t: 0, msg: 'Pad 1 = start', rec: false }; };
    reset();
    const now = () => performance.now();
    const light = n => {
      s.lit = n; s.litUntil = now() + 380;
      const p = PADS[n];
      Games.rgb(p.col[0], p.col[1], p.col[2]); Games.beep(p.hz, 330);
      setTimeout(() => { if (s.lit === n && now() >= s.litUntil - 5) App.fx({ cmd: 'off' }); }, 400);
    };
    const play = async () => {
      s.state = 'show'; s.msg = 'Watch…';
      await new Promise(r => setTimeout(r, 700));
      for (const n of s.seq) { if (!Games.cur) return; light(n); await new Promise(r => setTimeout(r, 620)); }
      s.state = 'you'; s.pos = 0; s.msg = 'Your turn!';
    };
    const next = () => { s.seq.push(1 + Math.floor(Math.random() * 3)); play(); };
    return {
      input(n, down) {
        if (!down) return;
        if (s.state === 'ready' || s.state === 'over') { if (s.state === 'over' && s.t < 40) return; reset(); next(); return; }
        if (s.state !== 'you') return;
        light(n);
        if (n !== s.seq[s.pos]) { s.state = 'over'; s.t = 0; s.msg = 'Oops! Score ' + (s.seq.length - 1); s.rec = Games.over('simon', s.seq.length - 1); return; }
        s.pos++;
        if (s.pos >= s.seq.length) { s.state = 'show'; s.msg = '✓ ' + s.seq.length; setTimeout(next, 500); }
      },
      step(dt) { s.t += dt; if (s.lit && now() > s.litUntil) s.lit = 0; },
      draw(c) {
        c.fillStyle = '#10131c'; c.fillRect(0, 0, W, H);
        txt(c, 'Level ' + Math.max(1, s.seq.length), W / 2, 70, 34);
        txt(c, 'Best ' + Games.best('simon'), W / 2, 110, 18, '#8d99ab');
        for (let n = 1; n <= 3; n++) {
          const p = PADS[n], on = s.lit === n;
          c.fillStyle = `rgba(${p.col},${on ? 1 : 0.22})`;
          if (on) { c.shadowColor = `rgb(${p.col})`; c.shadowBlur = 40; }
          c.beginPath(); c.arc(p.x, 320, 62, 0, 7); c.fill();
          c.shadowBlur = 0;
          txt(c, n, p.x, 320, 40, on ? '#111' : '#fff8');
        }
        txt(c, s.msg + (s.rec ? '  ★ best!' : ''), W / 2, 480, 28, s.state === 'over' ? '#ff8080' : '#ffb020');
        if (s.state === 'over') txt(c, 'Any pad = again', W / 2, 525, 20, '#fff9');
      },
    };
  },
};

GAME.pong = GAME.bricks;
GAME.race = GAME.simon;

// keyboard (desktop testing, Bluetooth keyboards): 1 2 3, or ← space →
window.addEventListener('keydown', e => {
  if (!Games.cur) return;
  if (e.key === 'Escape') { Games.quit(); return; }
  if (e.repeat) return;
  let p = null;
  const k = e.key;
  if (k === '1' || k === 'ArrowLeft') p = 1;
  else if (k === '2' || k === 'ArrowDown') p = 2;
  else if (k === '3' || k === 'ArrowRight') p = 3;
  else if (k === 'ArrowUp') p = 1;
  else if (k === ' ' || e.code === 'Space') {
    if (Games.key === 'flappy' || Games.key === 'dino') p = 1;
    else p = 2;
  }
  if (p) {
    e.preventDefault();
    Games.pad(p, true);
  }
});
window.addEventListener('keyup', e => {
  if (!Games.cur) return;
  let p = null;
  const k = e.key;
  if (k === '1' || k === 'ArrowLeft') p = 1;
  else if (k === '2' || k === 'ArrowDown') p = 2;
  else if (k === '3' || k === 'ArrowRight') p = 3;
  else if (k === 'ArrowUp') p = 1;
  else if (k === ' ' || e.code === 'Space') {
    if (Games.key === 'flappy' || Games.key === 'dino') p = 1;
    else p = 2;
  }
  if (p) Games.pad(p, false);
});
