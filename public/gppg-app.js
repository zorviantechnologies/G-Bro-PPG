// G-Bro PPG app: board link, screens and tools. Built by Link X Team at Link X Lab.
'use strict';
const $ = id => document.getElementById(id);
const NATIVE = window.LinkXApp || null;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('gppg.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gppg.' + k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } },
};
function toast(t, ms) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('on'), ms || 2600);
}
async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = {};
  try { j = await r.json(); } catch (e) { /* empty */ }
  if (!r.ok && !j.error) j.error = j.detail || ('HTTP ' + r.status);
  if (!r.ok) j.ok = false;
  return j;
}
function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// =====================================================================================================  App core
const App = {
  boards: [], board: '', info: null, ws: null, req: 0, waits: {}, last: { name: '', bytes: null },
  TITLES: { home: '<b>G-Bro</b> PPG', connect: 'Connect', blocks: 'Block coding', code: 'Code', run: 'Run', ai: 'AI prompt', led1: 'LED screen',
    led3: 'Three LED screen', buzzer: 'Buzzer', sensors: 'Sensor interface', i2c: 'I2C working', m2m: 'M2M', aiface: 'AI interface',
    chat: 'API interface', games: 'Gaming portal', camera: 'Webcam colour', programs: 'My programs', settings: 'Settings' },
  EX: n => GScript.EXAMPLES[n],
  CAMEX: '// The camera sends the colour it sees\nwhen message "color" {\n  var c = msg()\n  screen(c)\n  if c == "red" {\n    note("C5", 150)\n  } else if c == "green" {\n    note("E5", 150)\n  } else if c == "blue" {\n    note("G5", 150)\n  }\n}\n',

  init() {
    if (NATIVE && NATIVE.version) $('ver').textContent = 'v' + NATIVE.version();
    window.addEventListener('hashchange', () => this.show(location.hash.slice(1) || 'home'));
    this.show(location.hash.slice(1) || 'home');
    this.connectWs();
    this.refreshStatus();
    setInterval(() => this.refreshStatus(), 5000);
    $('asAwake').checked = store.get('awake', false);
    if ($('asAwake').checked) this.awake(true);
    Code.init(); AI.init(); Led.init(); Buzz.init(); Sens.init(); M2M.init(); AIF.init(); Chat.init(); Progs.render();
    $('cCode').value = store.get('code', '');
    $('cPass').value = store.get('pass', '');
  },
  go(name) { if (location.hash.slice(1) !== name) location.hash = name; else this.show(name); },
  back() { if (history.length > 1) history.back(); else this.go('home'); },
  show(name) {
    if (!this.TITLES[name]) name = 'home';
    const prev = this.cur;
    if (prev === name) return;
    document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === 's-' + name));
    $('title').innerHTML = this.TITLES[name];
    $('back').style.display = name === 'home' ? 'none' : 'block';
    this.cur = name;
    window.scrollTo(0, 0);
    // leave hooks
    if (prev === 'sensors') this.cmd({ cmd: 'stream', on: false }, true);
    if (prev === 'games') Games.quit();
    if (prev === 'camera') Cam.stop();
    // enter hooks
    if (name === 'sensors') { this.cmd({ cmd: 'stream', on: true, ms: 120 }, true); Touch.load(); }
    if ((name === 'led1' || name === 'led3') && this.board) Touch.load();
    if (name === 'blocks') Blocks.open();
    if (name === 'settings') Cfg.load();
    if (name === 'programs') { Progs.render(); this.renderOnBoard(); }
    if (name === 'chat') Chat.open();
    if (name === 'games') Games.menu();
    if (name === 'i2c' && this.info) $('i2cPins').textContent = '';
  },
  awake(on) { store.set('awake', on); if (NATIVE && NATIVE.keepScreenOn) NATIVE.keepScreenOn(on); },

  // ------------------------------------------------------------------- live link to the app server
  connectWs() {
    const id = 'web-gppg-' + Math.random().toString(36).slice(2, 8);
    const ws = new WebSocket(`ws://${location.host}/ws/${id}`);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ type: 'gppg_sub' }));
    ws.onclose = () => { this.ws = null; setTimeout(() => this.connectWs(), 1500); };
    ws.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.type === 'gppg_boards') this.setBoards(m.boards || [], m.joined, m.left);
      else if (m.type === 'gppg') this.onEvent(m);
    };
  },
  setBoards(list, joined, left) {
    this.boards = list;
    if (joined) {
      this.board = joined;
      const b = list.find(x => x.id === joined);
      toast('🎉 Board connected: ' + (b && b.label ? b.label : joined));
      if (NATIVE && NATIVE.vibrate) NATIVE.vibrate(60);
    } else if (left && left === this.board) {
      toast('Board disconnected');
    }
    if (!list.find(b => b.id === this.board)) this.board = list.length ? list[list.length - 1].id : '';
    this.info = list.find(b => b.id === this.board) || null;
    this.renderBoards();
  },
  renderBoards() {
    const b = this.info;
    $('dot').classList.toggle('on', !!b);
    $('chipText').textContent = b ? (b.label || b.id) : 'No board';
    $('homeConnect').classList.toggle('hidden', !!b);
    $('boardList').innerHTML = this.boards.length ? this.boards.map(x => `<div class="board"><i class="dot on"></i><div class="grow"><b>${esc(x.label || x.id)}</b>
      <div class="mut">${esc(x.id)} · ${esc(x.ap)} · ${esc(x.fw)}${x.program && x.program.name ? ' · ' + esc(x.program.name) + (x.program.running ? ' ▶' : '') : ''}</div></div>
      ${x.id === this.board ? '<span class="mut">using</span>' : `<button class="nf" onclick="App.use('${esc(x.id)}')">Use</button>`}
      <button class="nf" onclick="App.cmd({cmd:'identify'},false,'${esc(x.id)}')">Find</button></div>`).join('')
      : '<div class="mut">No board yet. Join its Wi-Fi below.</div>';
    this.renderOnBoard();
  },
  use(id) { this.board = id; this.info = this.boards.find(b => b.id === id) || null; this.renderBoards(); },
  renderOnBoard() {
    const p = this.info && this.info.program;
    $('onBoard').innerHTML = !this.info ? 'No board connected.' : p && p.loaded ? `<b>${esc(p.name)}</b> · ${p.size} bytes · ${p.running ? 'running' : 'stopped'}` : 'No program on the board yet.';
    $('runState').textContent = p ? (p.running ? '▶ running' : '■ stopped') : '';
  },
  async refreshStatus() {
    try {
      const s = await api('/api/gppg/status');
      this.status = s;
      if (!this.ws || this.ws.readyState !== 1) this.setBoards(s.boards || []);
      const w = s.wifi || {};
      const words = { joining: 'Joining the board Wi-Fi… choose your board in the list.', connected: 'Phone joined the board Wi-Fi. Waiting for the board…', failed: 'Could not join: ' + (w.error || ''), lost: (w.error || 'Wi-Fi lost'), manual: 'Join GPPG-XXXX in Wi-Fi settings.', none: '' };
      $('wifiState').textContent = (w.state === 'connected' && this.info) ? '✅ Linked to ' + (this.info.label || this.info.id) : (words[w.state] || '');
    } catch (e) { /* server restarting */ }
  },

  // send a command to the board; resolves with the board's answer when expect is set
  cmd(c, quiet, to) {
    if (!this.ws || this.ws.readyState !== 1 || !(to || this.board)) {
      if (!quiet) toast('Connect your board first');
      return Promise.resolve({ ok: false, error: 'no board' });
    }
    const req = ++this.req;
    const msg = Object.assign({ type: 'gppg_cmd', to: to || this.board, req }, c);
    if (c.cmd === 'tone' && window.playLocalTone) window.playLocalTone(c.hz, c.ms);
    else if (c.cmd === 'beep' && window.playLocalTone) window.playLocalTone(2000, 80);
    else if (c.cmd === 'buzzer' && c.on && window.playLocalTone) window.playLocalTone(1000, 300);
    this.ws.send(JSON.stringify(msg));
    return new Promise(res => {
      this.waits[req] = res;
      setTimeout(() => { if (this.waits[req]) { delete this.waits[req]; res({ ok: true, noReply: true }); } }, 6000);
    });
  },
  async boardSet(set) {
    const r = await this.cmd({ cmd: 'settings', set });
    if (r.ok && r.ev === 'settings') toast(r.restart ? 'Saved. The board restarts - join it again.' : 'Saved on the board');
    return r;
  },
  vtouch(pad, down) { this.cmd({ cmd: 'vtouch', pad, down: !!down }, true); },
  sendMsg() { const n = $('msgName').value.trim(); if (!n) return toast('Type a message name'); this.cmd({ cmd: 'message', name: n, value: $('msgVal').value }); this.log('→ message ' + n + ' = ' + $('msgVal').value, 'm'); },
  fx(c) { if (this.board) this.cmd(c, true); },        // quiet feedback (games, camera)

  // ------------------------------------------------------------------- programs
  async upload(bytes, name) {
    if (!this.board) { toast('Connect your board first'); this.go('connect'); return false; }
    this.last = { name, bytes };
    toast('Sending "' + name + '" to the board…');
    const r = await this.cmd({ cmd: 'program', name, data: b64(bytes), run: true, save: true });
    if (r.ok && !r.noReply) {
      toast('✅ Running on the board');
      this.clearConsole();
      this.log('▶ ' + name + ' (' + bytes.length + ' bytes)', 's');
      if (r.program && this.info) this.info.program = r.program;
      this.renderOnBoard();
      return true;
    }
    toast('❌ ' + (r.error || 'the board did not answer'), 4000);
    return false;
  },
  runSaved() { this.cmd({ cmd: 'run' }).then(r => { if (r.ok) { toast('▶ Running'); this.log('▶ run', 's'); } else toast(r.error || 'no program'); }); },
  stop() { this.cmd({ cmd: 'stop' }).then(r => { if (r.ok) this.log('■ stopped', 'm'); }); },
  delBoardProg() { if (confirm('Delete the program on the board?')) this.cmd({ cmd: 'delete' }).then(() => toast('Deleted')); },

  // ------------------------------------------------------------------- board events
  onEvent(m) {
    if (m.req && this.waits[m.req]) { const f = this.waits[m.req]; delete this.waits[m.req]; f(m); }
    if (m.board && m.board !== this.board && m.ev !== 'ota_progress' && m.ev !== 'ota_done') return;
    switch (m.ev) {
      case 'print': this.log(m.text); break;
      case 'screen': Matrix.show(m.text); this.log('🖥 ' + m.text, 'a'); break;
      case 'say': this.log('🔊 ' + m.text, 'a'); break;
      case 'ask': this.log('❓ ask: ' + m.text, 'a'); AIF.log('❓ ' + m.text); break;
      case 'answer': this.log('🤖 ' + (m.text || '(no answer)'), 'a'); AIF.log('🤖 ' + (m.text || '(no answer - check the AI key)')); break;
      case 'ai_error': this.log('AI: ' + m.error, 'e'); AIF.log('⚠ ' + m.error); break;
      case 'send': this.log('📡 send ' + m.name + ' = ' + m.value, 'm'); M2M.log('→ ' + m.name + ' = ' + m.value, 'me'); break;
      case 'm2m': this.log('📡 ' + m.from + ': ' + m.name + ' = ' + m.value, 'm'); M2M.log(m.name + ' = ' + m.value + '  (from ' + m.from + ', ' + m.rssi + ' dBm)'); break;
      case 'touch': Sens.touch(m.pad, m.down); Games.pad(m.pad, m.down, true); break;
      case 'sensors': Sens.update(m); break;
      case 'stopped':
        this.log((m.error ? '⚠ ' : '■ ') + m.why, m.error ? 'e' : 'm');
        if (this.info && this.info.program) this.info.program.running = false;
        if (m.error) toast('Program stopped: ' + m.why, 4000);
        this.renderOnBoard();
        break;
      case 'program': if (m.program && this.info) { this.info.program = m.program; this.renderOnBoard(); } break;
      case 'score': $('score').textContent = 'Score: ' + m.value; Matrix.show(String(m.value)); break;
      case 'vibrate': if (NATIVE && NATIVE.vibrate) NATIVE.vibrate(m.ms || 100); break;
      case 'ota_progress': Cfg.progress(m.pct); break;
      case 'touch_find': Touch.found(m); break;
      case 'ota_done': Cfg.done(m); break;
      case 'error': if (m.error) toast(m.error); break;
    }
  },
  log(t, cls) {
    const c = $('console');
    const d = document.createElement('div');
    if (cls) d.className = cls;
    d.textContent = t;
    c.appendChild(d);
    while (c.childNodes.length > 400) c.removeChild(c.firstChild);
    c.scrollTop = c.scrollHeight;
  },
  clearConsole() { $('console').innerHTML = ''; },

  // ------------------------------------------------------------------- connecting
  async join() {
    const code = $('cCode').value.trim().toUpperCase(), pass = $('cPass').value.trim() || 'gppg1234';
    store.set('code', code); store.set('pass', $('cPass').value.trim());
    if (pass.length < 8) return toast('The password has at least 8 letters');
    const r = await api('/api/gppg/wifi', code ? { action: 'join', ssid: 'GPPG-' + code, pass } : { action: 'join', ssid: 'GPPG-', prefix: true, pass });
    if (r.supported === false) toast('Join GPPG-' + (code || 'XXXX') + ' in the Wi-Fi settings, then come back', 5000);
    else toast('Pick your board in the list Android shows', 3500);
    this.refreshStatus();
  },
  async wifi(action) { await api('/api/gppg/wifi', { action }); this.refreshStatus(); },
  async linkHost() {
    const host = $('cHost').value.trim();
    if (!host) return toast('Type the board address');
    const r = await api('/api/gppg/link', { host });
    toast(r.ok ? 'The board is dialling the app…' : (r.error || 'not reachable'), 3500);
  },
};

// =====================================================================================================  phone LED screen (dot matrix)
const Matrix = {
  text: 'G-Bro', x: 0, t: 0,
  show(t) { this.text = String(t == null ? '' : t); this.x = 0; this.draw(); },
  draw() {
    const cv = $('matrix'), ctx = cv.getContext('2d');
    const COLS = 64, ROWS = 20, dot = cv.width / COLS;
    const off = this.off || (this.off = document.createElement('canvas'));
    const oc = off.getContext('2d');
    oc.font = 'bold 16px system-ui, sans-serif';
    const w = Math.ceil(oc.measureText(this.text).width) + 4;
    off.width = Math.max(COLS, w); off.height = ROWS;
    oc.font = 'bold 16px system-ui, sans-serif';
    oc.fillStyle = '#000'; oc.fillRect(0, 0, off.width, ROWS);
    oc.fillStyle = '#fff'; oc.textBaseline = 'middle';
    oc.fillText(this.text, w <= COLS ? (COLS - w) / 2 + 2 : 2, ROWS / 2 + 1);
    const scroll = w > COLS;
    const px = oc.getImageData(0, 0, off.width, ROWS).data;
    ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, cv.width, cv.height);
    const sx = scroll ? Math.floor(this.x) % (off.width + COLS) - COLS : 0;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const X = x + sx;
      const on = X >= 0 && X < off.width && px[(y * off.width + X) * 4] > 110;
      ctx.fillStyle = on ? '#ff3b2f' : '#1d0b0a';
      if (on) { ctx.shadowColor = '#ff3b2f'; ctx.shadowBlur = 6; } else ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(x * dot + dot / 2, y * dot + dot / 2, dot * 0.38, 0, 7); ctx.fill();
    }
    ctx.shadowBlur = 0;
    this.scroll = scroll;
  },
  tick() { if (Matrix.scroll && App.cur === 'run') { Matrix.x += 0.6; Matrix.draw(); } requestAnimationFrame(Matrix.tick); },
};

// =====================================================================================================  code editor
const Code = {
  init() {
    const sel = $('examples');
    Object.keys(GScript.EXAMPLES).forEach(n => { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); });
    $('ref').textContent = GScript.REFERENCE;
    const ta = $('src');
    ta.value = store.get('draft', GScript.EXAMPLES['Touch lights']);
    ta.addEventListener('input', () => { this.lines(); store.set('draft', ta.value); $('cErr').textContent = ''; });
    ta.addEventListener('scroll', () => { $('lines').scrollTop = ta.scrollTop; });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); }
      if (e.key === 'Enter') {                                  // keep the indent
        const s = ta.value.slice(0, ta.selectionStart), line = s.slice(s.lastIndexOf('\n') + 1);
        let ind = (line.match(/^\s*/) || [''])[0];
        if (/\{\s*$/.test(line)) ind += '  ';
        e.preventDefault(); document.execCommand('insertText', false, '\n' + ind);
      }
    });
    this.lines();
  },
  lines() { const n = $('src').value.split('\n').length; $('lines').textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); },
  example(n) { if (n) this.load(GScript.EXAMPLES[n], n); },
  load(src, name) {
    $('src').value = src; $('pName').value = name || 'My program'; store.set('draft', src); this.lines(); $('cErr').textContent = '';
    App.go('code');
  },
  compile() {
    const r = GScript.compile($('src').value);
    if (!r.ok) {
      const e = r.errors[0];
      $('cErr').textContent = '❌ ' + r.error;
      const ta = $('src'), lines = ta.value.split('\n');
      let at = 0;
      for (let i = 0; i < e.line - 1 && i < lines.length; i++) at += lines[i].length + 1;
      ta.focus(); ta.setSelectionRange(at, at + (lines[e.line - 1] || '').length);
    } else $('cErr').textContent = '';
    return r;
  },
  check() { const r = this.compile(); if (r.ok) toast('✅ Looks good: ' + r.info.size + ' bytes'); },
  async run() { const r = this.compile(); if (r.ok && await App.upload(r.bytes, $('pName').value || 'My program')) App.go('run'); },
  save() { Progs.save({ name: $('pName').value || 'My program', kind: 'code', src: $('src').value }); },
};

// =====================================================================================================  AI coder
const AI = {
  hist: [], code: '',
  IDEAS: ['Blink light 1 every half second', 'Touch pad 1 plays a happy song with rainbow lights', 'Night lamp: lights on when it is dark',
    'Count my touches and show the count on the phone screen', 'A reaction game with a random wait', 'Play Sa Re Ga Ma on the pads', 'Ask the AI a riddle when I touch pad 3'],
  init() {
    $('aiIdeas').innerHTML = this.IDEAS.map(t => `<button onclick="AI.idea(this.textContent)">${esc(t)}</button>`).join('');
    autoGrow($('aiIn'));
    $('aiIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.send(); } });
  },
  idea(t) { $('aiIn').value = t; this.send(); },
  bubble(cls, html) { const d = document.createElement('div'); d.className = 'msg ' + cls; d.innerHTML = html; $('aiMsgs').appendChild(d); d.scrollIntoView({ block: 'end' }); return d; },
  async send() {
    const prompt = $('aiIn').value.trim();
    if (!prompt) return;
    $('aiIn').value = '';
    this.bubble('u', esc(prompt));
    const b = this.bubble('b', '✨ Writing your program…');
    let r = await api('/api/gppg/ai', { mode: 'code', prompt, current: this.code, reference: GScript.REFERENCE, history: this.hist.slice(-6) });
    let comp = r.ok ? GScript.compile(r.code) : null;
    if (r.ok && !comp.ok) {                                             // let the AI fix its own mistake once
      b.innerHTML = '🔧 Fixing a small mistake…';
      r = await api('/api/gppg/ai', { mode: 'code', prompt, current: r.code, error: comp.error, reference: GScript.REFERENCE });
      comp = r.ok ? GScript.compile(r.code) : null;
    }
    if (!r.ok) { b.innerHTML = '⚠ ' + esc(r.error) + (/key/i.test(r.error || '') ? '<div class="acts"><button onclick="App.go(\'settings\')">Add AI key</button></div>' : ''); return; }
    this.hist.push({ role: 'user', text: prompt }, { role: 'assistant', text: r.code });
    this.code = r.code;
    const id = 'ai' + Date.now();
    b.innerHTML = `${esc(r.explain || 'Here is your program.')}<pre>${esc(r.code)}</pre>
      ${comp.ok ? `<div class="mut">✅ ${comp.info.size} bytes</div>` : `<div class="err">❌ ${esc(comp.error)}</div>`}
      <div class="acts"><button class="ok" id="${id}r" ${comp.ok ? '' : 'disabled'}>▶ Run on board</button><button id="${id}e">Edit in Code</button><button id="${id}s">Save</button></div>`;
    const name = prompt.slice(0, 28);
    $(id + 'r').onclick = async () => { if (await App.upload(GScript.compile(r.code).bytes, name)) App.go('run'); };
    $(id + 'e').onclick = () => Code.load(r.code, name);
    $(id + 's').onclick = () => Progs.save({ name, kind: 'code', src: r.code });
    if (comp.ok && App.board) App.upload(comp.bytes, name);
  },
};

function autoGrow(ta) { ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }); }

// =====================================================================================================  lights
const Led = {
  sel: 1, levels: [0, 0, 0], blinkT: null, trafficT: null,
  COLORS: { red: '#ff0000', orange: '#ff6000', yellow: '#ffc000', green: '#00ff00', cyan: '#00ffff', blue: '#0000ff', purple: '#a000ff', pink: '#ff3080', white: '#ffffff', warm: '#ffb060', mint: '#40ffa0', off: '#000000' },
  init() {
    $('swatches').innerHTML = Object.entries(this.COLORS).map(([n, c]) => `<button title="${n}" style="background:${c === '#000000' ? '#222' : c}" onclick="Led.hex('${c}')">${n === 'off' ? '⏻' : ''}</button>`).join('');
    this.paint();
  },
  pick(n) { this.sel = n; [1, 2, 3].forEach(i => $('l1b' + i).classList.toggle('pri', i === n)); $('oneLvl').value = this.levels[n - 1]; this.paint(); },
  one(v) { this.stopAnim(); this.setOne(v); },
  setOne(v) {
    this.levels[this.sel - 1] = v; $('oneLvl').value = v; $('oneVal').textContent = v;
    App.cmd({ cmd: 'light', n: this.sel, level: v }, true);
    this.paint();
  },
  blink() {
    this.stopAnim();
    let on = false;
    this.blinkT = setInterval(() => { on = !on; this.setOne(on ? 100 : 0); }, 500);
  },
  three() {
    this.stopAnim();
    this.levels = [+$('lv1').value, +$('lv2').value, +$('lv3').value];
    App.cmd({ cmd: 'lights', levels: this.levels }, true);
    this.paint();
  },
  all(v) { [1, 2, 3].forEach(i => { $('lv' + i).value = v; }); this.three(); },
  hex(c) {
    this.stopAnim();
    const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    App.cmd({ cmd: 'rgb', r, g, b }, true);
    const comp = { R: r, G: g, B: b };
    this.levels = [0, 1, 2].map(i => Math.round((comp[(this.order[i] || 'GRB'[i]).toUpperCase()] || 0) / 2.55));
    [1, 2, 3].forEach(i => { $('lv' + i).value = this.levels[i - 1]; });
    $('pick').value = c;
    this.paint();
  },
  fx(name) { this.stopAnim(); App.cmd({ cmd: 'effect', name, ms: +$('fxMs').value }); },
  traffic() {
    this.stopAnim();
    const seq = [['#ff0000', 2500], ['#ffc000', 900], ['#00ff00', 2500]];
    let i = 0;
    const step = () => {
      const [c, ms] = seq[i++ % 3];
      this.hex(c);
      this.trafficT = setTimeout(step, ms);
    };
    step();
  },
  stopAnim() { clearInterval(this.blinkT); clearTimeout(this.trafficT); this.blinkT = this.trafficT = null; },
  // colour of each pin (10, 11, 12) from the board's colour order setting (default GRB = green, red, blue)
  order: 'GRB',
  pinColors() {
    const rgb = { R: '255,77,77', G: '56,224,123', B: '77,141,255' };
    return [0, 1, 2].map(i => rgb[(this.order[i] || 'GRB'[i]).toUpperCase()] || rgb.R);
  },
  setOrder(o) {
    this.order = (o || 'GRB').toUpperCase();
    const name = { R: 'red', G: 'green', B: 'blue' };
    [1, 2, 3].forEach(i => { const n = name[this.order[i - 1]] || ''; if ($('cn' + i)) $('cn' + i).textContent = n; if ($('cl' + i)) $('cl' + i).textContent = n; });
    this.paint();
  },
  paint() {
    const col = this.pinColors();
    for (let i = 1; i <= 3; i++) {
      const a = this.levels[i - 1] / 100;
      $('led' + i).style.background = `rgba(${col[i - 1]},${0.08 + a * 0.92})`;
      $('led' + i).style.boxShadow = a > 0 ? `0 0 ${10 + a * 40}px rgba(${col[i - 1]},${a})` : 'none';
    }
    const a = this.levels[this.sel - 1] / 100, c = col[this.sel - 1];
    $('oneLed').style.background = `rgba(${c},${0.08 + a * 0.92})`;
    $('oneLed').style.boxShadow = a > 0 ? `0 0 ${20 + a * 60}px rgba(${c},${a})` : 'none';
  },
};

// =====================================================================================================  buzzer
const Buzz = {
  octave: 4, slideT: 0,
  NAMES: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  SARGAM: ['Sa', 'Re', 'Ga', 'Ma', 'Pa', 'Dha', 'Ni'],
  TUNES: {
    'Happy birthday': 'G4:200 G4:200 A4:400 G4:400 C5:400 B4:800 G4:200 G4:200 A4:400 G4:400 D5:400 C5:800',
    'Twinkle': 'C4:300 C4:300 G4:300 G4:300 A4:300 A4:300 G4:600 F4:300 F4:300 E4:300 E4:300 D4:300 D4:300 C4:600',
    'Jana Gana (start)': 'C4:300 D4:300 E4:300 E4:300 E4:300 E4:300 E4:300 E4:300 E4:300 D4:300 E4:300 F4:600',
    'Level up': 'C5:100 E5:100 G5:100 C6:300',
    'Siren': 'A4:300 E5:300 A4:300 E5:300 A4:300 E5:300',
    'Game over': 'G4:200 F#4:200 F4:200 E4:600',
  },
  hz(name) {
    const m = /^([A-G])(#?)(\d)$/.exec(name);
    if (!m) return 0;
    const n = this.NAMES.indexOf(m[1] + m[2]);
    return 440 * Math.pow(2, ((+m[3] - 4) * 12 + n - 9) / 12);
  },
  init() {
    this.keys();
    $('tunes').innerHTML = Object.keys(this.TUNES).map(t => `<button onclick="Buzz.tune('${t}')">${t}</button>`).join('');
  },
  keys() {
    const sargam = $('scale').value === 's';
    const keys = sargam ? [0, 2, 4, 5, 7, 9, 11, 12].map((n, i) => ({ n, label: i < 7 ? this.SARGAM[i] : 'Sa\'' }))
      : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ n, label: this.NAMES[n % 12] + (n === 12 ? '\'' : '') }));
    $('piano').innerHTML = keys.map(k => `<button class="${k.label.includes('#') ? 'sharp' : ''}" onpointerdown="Buzz.key(${k.n})">${k.label}</button>`).join('');
    $('octVal').textContent = 'Octave ' + this.octave;
  },
  oct(d) { this.octave = Math.max(3, Math.min(6, this.octave + d)); this.keys(); },
  key(n) { const hz = 440 * Math.pow(2, ((this.octave - 4) * 12 + n - 9) / 12); App.cmd({ cmd: 'tone', hz: Math.round(hz), ms: 260 }, true); },
  on(v) { App.cmd({ cmd: 'buzzer', on: !!v }); },
  slide() {
    $('hzVal').textContent = $('hz').value;
    const now = Date.now();
    if (now - this.slideT > 80) { this.slideT = now; App.cmd({ cmd: 'tone', hz: +$('hz').value, ms: 300 }, true); }
  },
  async tune(name) {
    const notes = this.TUNES[name].split(' ');
    for (const n of notes) {
      const [nm, ms] = n.split(':');
      App.cmd({ cmd: 'tone', hz: Math.round(this.hz(nm)), ms: +ms * 0.9 }, true);
      await new Promise(r => setTimeout(r, +ms));
    }
  },
};

// =====================================================================================================  sensors
const PINS = [4, 5, 6, 7, 15, 16, 17, 18, 21, 38, 39, 40, 41, 42];
const Sens = {
  hist: [], csvRows: [],
  init() {
    $('pin').innerHTML = PINS.map(p => `<option value="${p}">IO${p}</option>`).join('');
    $('pinMode').onchange = () => $('pinPwm').classList.toggle('hidden', $('pinMode').value !== 'pwm');
  },
  update(m) {
    const v = m.ldr;
    $('ldrVal').textContent = Math.round(v) + '%';
    $('ldrRaw').textContent = 'raw ' + m.ldr_raw;
    $('ldrWord').textContent = v < 15 ? '🌑 Dark' : v < 40 ? '🌥 Dim' : v < 75 ? '⛅ Bright' : '☀️ Very bright';
    this.hist.push(v); if (this.hist.length > 300) this.hist.shift();
    this.csvRows.push([new Date().toISOString(), v, m.ldr_raw]); if (this.csvRows.length > 5000) this.csvRows.shift();
    for (let i = 0; i < 3; i++) {
      const raw = m.raw[i], base = m.base[i] || 1;
      $('tr' + (i + 1)).textContent = raw + ' / ' + base;
      $('tm' + (i + 1)).style.width = Math.min(100, Math.max(0, (raw / base - 1) * 400)) + '%';
      $('tp' + (i + 1)).classList.toggle('on', !!m.touch[i]);
    }
    this.graph();
  },
  touch(pad, down) { const el = $('tp' + pad); if (el) el.classList.toggle('on', !!down); },
  graph() {
    const cv = $('ldrGraph'), c = cv.getContext('2d'), W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    c.strokeStyle = '#ffffff14'; c.lineWidth = 1;
    for (let y = 0; y <= 4; y++) { c.beginPath(); c.moveTo(0, y * H / 4); c.lineTo(W, y * H / 4); c.stroke(); }
    c.strokeStyle = '#ffb020'; c.lineWidth = 3; c.beginPath();
    this.hist.forEach((v, i) => { const x = W - (this.hist.length - 1 - i) * (W / 299), y = H - 6 - v / 100 * (H - 12); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.stroke();
  },
  reset() { this.hist = []; this.csvRows = []; this.graph(); },
  csv() {
    const t = 'time,light_percent,raw\n' + this.csvRows.map(r => r.join(',')).join('\n');
    if (NATIVE && NATIVE.share) NATIVE.share(t); else navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast('Copied'));
  },
  async pinGo() {
    const pin = +$('pin').value, mode = $('pinMode').value;
    let r;
    if (mode === 'read' || mode === 'pullup') r = await App.cmd({ cmd: 'pin_read', pin, pullup: mode === 'pullup' });
    else if (mode === 'pwm') r = await App.cmd({ cmd: 'pin_pwm', pin, value: +$('pinPwm').value }, true);
    else r = await App.cmd({ cmd: 'pin_write', pin, value: mode === 'high' ? 1 : 0 });
    if (!r.ok) return $('pinOut').textContent = r.error || '';
    $('pinOut').textContent = r.digital !== undefined ? `IO${pin}: digital ${r.digital}, analog ${r.analog} / 4095` : `IO${pin} set`;
  },
};

// =====================================================================================================  I2C
const I2C = {
  KNOWN: { 0x3C: 'OLED SSD1306', 0x3D: 'OLED SSD1306', 0x68: 'MPU6050 / DS3231 RTC', 0x69: 'MPU6050', 0x76: 'BMP280 / BME280', 0x77: 'BMP280 / BME280 / BMP180',
    0x27: 'LCD (PCF8574)', 0x3F: 'LCD (PCF8574)', 0x48: 'ADS1115 / TMP102', 0x40: 'INA219 / PCA9685 / HTU21D', 0x23: 'BH1750 light', 0x29: 'VL53L0X distance',
    0x5A: 'MLX90614 / CCS811', 0x57: 'MAX30102 / EEPROM', 0x53: 'ADXL345', 0x1E: 'HMC5883L compass', 0x0D: 'QMC5883L compass', 0x44: 'SHT30/SHT31',
    0x38: 'AHT10/AHT20', 0x70: 'TCA9548A mux', 0x50: 'EEPROM 24Cxx', 0x20: 'PCF8574 / MCP23017', 0x60: 'MCP4725 / Si5351', 0x43: 'INA226' },
  hex: v => '0x' + Number(v).toString(16).toUpperCase().padStart(2, '0'),
  async scan() {
    $('i2cList').innerHTML = '<tr><td class="mut">Scanning…</td></tr>';
    const r = await App.cmd({ cmd: 'i2c_scan' });
    if (!r.found) { $('i2cList').innerHTML = `<tr><td class="mut">${esc(r.error || 'no answer')}</td></tr>`; return; }
    $('i2cPins').textContent = `SDA ${r.sda} · SCL ${r.scl}`;
    $('i2cList').innerHTML = r.found.length ? r.found.map(a => `<tr><td><b>${this.hex(a)}</b></td><td>${esc(this.KNOWN[a] || 'unknown device')}</td><td><button class="nf" style="min-height:32px" onclick="$('iAddr').value='${a.toString(16)}'">use</button></td></tr>`).join('')
      : '<tr><td class="mut">No devices. Check SDA/SCL wires, 3.3 V and GND.</td></tr>';
  },
  num(id) { return parseInt($(id).value, 16) || 0; },
  async read() {
    const r = await App.cmd({ cmd: 'i2c_read', addr: this.num('iAddr'), reg: this.num('iReg'), n: Math.min(16, parseInt($('iVal').value, 10) || 1) });
    $('i2cOut').textContent = r.data ? `${this.hex(r.addr)} reg ${this.hex(r.reg)}: ` + r.data.map(v => v < 0 ? '--' : this.hex(v) + ' (' + v + ')').join('  ') : (r.error || 'no answer');
  },
  async write() {
    const v = parseInt($('iVal').value, 16) || 0;
    const r = await App.cmd({ cmd: 'i2c_write', addr: this.num('iAddr'), reg: this.num('iReg'), value: v });
    $('i2cOut').textContent = r.ok ? `wrote ${this.hex(v)} to ${this.hex(this.num('iAddr'))} reg ${this.hex(this.num('iReg'))}` : (r.error || 'failed');
  },
  oled() { App.cmd({ cmd: 'oled', line: +$('oLine').value, text: $('oText').value }); },
};

// =====================================================================================================  M2M
const M2M = {
  n: 0,
  init() { $('mExample').textContent = GScript.EXAMPLES['Board to board']; },
  send() { const n = $('mName').value.trim(); if (!n) return toast('Type a name'); App.cmd({ cmd: 'm2m', name: n, value: $('mVal').value }).then(r => { if (r.ok) this.log('→ ' + n + ' = ' + $('mVal').value, 'me'); }); },
  quick(n, v) { $('mName').value = n; $('mVal').value = v; this.send(); },
  log(t, me) {
    const c = $('mLog'), d = document.createElement('div');
    d.className = me ? 'm' : 's';
    d.textContent = new Date().toLocaleTimeString() + '  ' + t;
    c.appendChild(d); c.scrollTop = c.scrollHeight;
    if (!me) $('mCount').textContent = ++this.n + ' received';
  },
};

// =====================================================================================================  AI interface
const AIF = {
  PROGS: {
    'Talk to AI': GScript.EXAMPLES['Talk to AI'],
    'Quiz master': '// Pad 1 = new question, pad 2 = hear the answer\nvar q = ""\nwhen touch 1 {\n  color("blue")\n  q = ask("Give one short general knowledge quiz question for a school student. Only the question.")\n  screen(q)\n  say(q)\n  lightsOff()\n}\nwhen touch 2 {\n  if q != "" {\n    color("green")\n    var a = ask("Answer in a few words: " + q)\n    screen(a)\n    say("The answer is " + a)\n    lightsOff()\n  }\n}\n',
    'Light poet': '// Touch pad 1: the AI writes about the light level\nwhen touch 1 {\n  var l = ldr()\n  effect("pulse", 800)\n  var p = ask("The light level is " + l + " percent. Say one funny line about it.")\n  screen(p)\n  say(p)\n  lightsOff()\n}\n',
    'Yes or no': '// Ask a yes/no question: green = yes, red = no\nwhen touch 1 {\n  var a = ask("Is the Sun a star? Answer only yes or no.")\n  print("AI says", a)\n  if a == "yes" or a == "Yes" or a == "Yes." {\n    color("green")\n  } else {\n    color("red")\n  }\n  wait(1500)\n  lightsOff()\n}\n',
  },
  init() { $('aiProgs').innerHTML = Object.keys(this.PROGS).map(n => `<button class="tile" style="--c:#a26bff" onclick="AIF.open('${n}')"><span class="ic">🤖</span><b>${n}</b><small>Open, then Run</small></button>`).join(''); },
  open(n) { Code.load(this.PROGS[n], n); },
  log(t) { const c = $('askLog'), d = document.createElement('div'); d.textContent = new Date().toLocaleTimeString() + '  ' + t; c.appendChild(d); c.scrollTop = c.scrollHeight; },
  async test() {
    const q = $('askIn').value.trim();
    if (!q) return;
    $('askOut').textContent = '…';
    const r = await api('/api/gppg/ai', { mode: 'ask', prompt: q });
    $('askOut').textContent = r.ok ? '🤖 ' + r.text : '⚠ ' + r.error;
  },
};

// =====================================================================================================  chat (ChatGPT / Gemini)
const Chat = {
  hist: store.get('chat', []),
  init() {
    autoGrow($('chatIn'));
    $('chatIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.send(); } });
    this.hist.forEach(h => this.bubble(h.role === 'user' ? 'u' : 'b', h.role === 'user' ? esc(h.text) : this.md(h.text)));
  },
  async open() {
    const s = App.status || await api('/api/gppg/status');
    const sel = $('chatProv'), have = s.providers || [];
    const names = { gemini: 'Gemini', openai: 'ChatGPT' };
    sel.innerHTML = (have.length ? have : [s.provider || 'gemini']).map(p => `<option value="${p}">${names[p] || p}</option>`).join('');
    sel.value = store.get('chatProv', s.provider) || sel.value;
    $('chatProblem').innerHTML = have.length ? '' : '⚠ No AI key yet. <a href="#settings" style="color:var(--accent)">Add one in Settings</a>.';
    if (!this.hist.length && !$('chatMsgs').childNodes.length) this.bubble('b', 'Hi! I am G-Bro, your STEM tutor. Ask me about electronics, coding, science or your board. 🤖');
  },
  md(t) {
    const inline = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<span class="kbd">$1</span>');
    const re = /```(\w*)\n?([\s\S]*?)(```|$)/g;
    let html = '', last = 0, m;
    while ((m = re.exec(String(t))) !== null) {
      html += inline(String(t).slice(last, m.index));
      const lang = m[1], code = m[2];
      const gs = /gscript|^$/.test(lang) && GScript.compile(code).ok;
      const id = 'cc' + Math.random().toString(36).slice(2);
      Chat.codes = Chat.codes || {}; Chat.codes[id] = code;
      html += `<pre>${esc(code)}</pre>` + (gs ? `<div class="acts"><button onclick="Code.load(Chat.codes['${id}'],'From chat')">Open in Code</button></div>` : '');
      last = re.lastIndex;
      if (m[0].length === 0) break;
    }
    return html + inline(String(t).slice(last));
  },
  bubble(cls, html) { const d = document.createElement('div'); d.className = 'msg ' + cls; d.innerHTML = html; $('chatMsgs').appendChild(d); d.scrollIntoView({ block: 'end' }); return d; },
  async send() {
    const t = $('chatIn').value.trim();
    if (!t) return;
    $('chatIn').value = ''; $('chatIn').style.height = 'auto';
    this.bubble('u', esc(t));
    const b = this.bubble('b', '…');
    const prov = $('chatProv').value;
    store.set('chatProv', prov);
    const r = await api('/api/gppg/ai', { mode: 'chat', prompt: t, provider: prov, history: this.hist.slice(-12) });
    if (!r.ok) { b.innerHTML = '⚠ ' + esc(r.error); return; }
    b.innerHTML = this.md(r.text);
    this.hist.push({ role: 'user', text: t }, { role: 'assistant', text: r.text });
    this.hist = this.hist.slice(-30);
    store.set('chat', this.hist);
    b.scrollIntoView({ block: 'end' });
  },
  clear() { this.hist = []; store.set('chat', []); $('chatMsgs').innerHTML = ''; this.open(); },
};

// =====================================================================================================  camera colour
const Cam = {
  stream: null, facing: 'environment', last: '', lastSent: 0, target: '', holdSince: 0,
  async toggle() { if (this.stream) this.stop(); else this.start(); },
  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facing, width: { ideal: 640 } }, audio: false });
    } catch (e) {
      toast('Camera not allowed: ' + e.message, 4000);
      return;
    }
    const v = $('cam');
    v.srcObject = this.stream;
    await v.play().catch(() => {});
    $('camBtn').textContent = 'Stop camera';
    this.loop();
  },
  stop() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
    $('camBtn').textContent = 'Start camera';
  },
  flip() { this.facing = this.facing === 'environment' ? 'user' : 'environment'; if (this.stream) { this.stop(); this.start(); } },
  name(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, v = mx / 255, s = mx ? d / mx : 0;
    let h = 0;
    if (d) h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
    if (v < 0.18) return 'black';
    if (s < 0.2) return v > 0.75 ? 'white' : 'gray';
    if (h < 15 || h >= 340) return 'red';
    if (h < 40) return 'orange';
    if (h < 70) return 'yellow';
    if (h < 160) return 'green';
    if (h < 195) return 'cyan';
    if (h < 255) return 'blue';
    if (h < 290) return 'purple';
    return 'pink';
  },
  loop() {
    if (!this.stream) return;
    const v = $('cam');
    if (v.videoWidth) {
      const c = this.c || (this.c = document.createElement('canvas'));
      c.width = 24; c.height = 24;
      const x = c.getContext('2d', { willReadFrequently: true });
      // the aim box: 22 % of the shown width, centred (video is object-fit: cover)
      const vw = v.videoWidth, vh = v.videoHeight, box = Math.min(vw, vh) * 0.22;
      x.drawImage(v, vw / 2 - box / 2, vh / 2 - box / 2, box, box, 0, 0, 24, 24);
      const d = x.getImageData(0, 0, 24, 24).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
      const name = this.name(r, g, b);
      $('camSw').style.background = `rgb(${r},${g},${b})`;
      $('camName').textContent = name;
      $('camRgb').textContent = `R ${r} · G ${g} · B ${b}`;
      const now = Date.now();
      if (now - this.lastSent > 300 && (name !== this.last || now - this.lastSent > 1500)) {
        this.lastSent = now;
        if ($('camMirror').checked) {           // stronger colour on the LED
          const mx = Math.max(r, g, b, 1), k = name === 'white' ? 1 : 255 / mx;
          App.fx(name === 'black' || name === 'gray' ? { cmd: 'off' } : { cmd: 'rgb', r: Math.round(r * k), g: Math.round(g * k), b: Math.round(b * k) });
        }
        if ($('camMsg').checked && name !== this.last) App.fx({ cmd: 'message', name: 'color', value: name });
        this.last = name;
      }
      if (this.target) {
        if (name === this.target) {
          if (!this.holdSince) this.holdSince = now;
          if (now - this.holdSince > 900) {
            toast('🎉 You found ' + this.target + '!');
            App.fx({ cmd: 'effect', name: 'rainbow', ms: 800 });
            App.fx({ cmd: 'tone', hz: 1568, ms: 200 });
            this.hunt();
          }
        } else this.holdSince = 0;
      }
    }
    setTimeout(() => this.loop(), 120);
  },
  hunt() {
    const list = ['red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink', 'white'].filter(c => c !== this.target);
    this.target = list[Math.floor(Math.random() * list.length)];
    this.holdSince = 0;
    $('huntTxt').innerHTML = `Find something <b style="color:${Led.COLORS[this.target] || '#fff'}">${this.target.toUpperCase()}</b> and hold it in the box.`;
    if (!this.stream) this.start();
  },
};

// =====================================================================================================  saved programs (on this phone)
const Progs = {
  list() { return store.get('progs', []); },
  save(p) {
    const l = this.list();
    const i = l.findIndex(x => x.name === p.name && x.kind === p.kind);
    p.t = Date.now();
    if (i >= 0) l[i] = p; else l.unshift(p);
    store.set('progs', l.slice(0, 200));
    toast('💾 Saved "' + p.name + '"');
    this.render();
  },
  render() {
    const l = this.list();
    $('progList').innerHTML = l.length ? l.map((p, i) => `<div class="prog"><span>${p.kind === 'blocks' ? '🧩' : '⌨️'}</span><div class="grow"><b>${esc(p.name)}</b><span class="mut">${new Date(p.t).toLocaleString()}</span></div>
      <button class="nf" onclick="Progs.open(${i})">Open</button><button class="nf" onclick="Progs.run(${i})">▶</button><button class="nf bad" onclick="Progs.del(${i})">✕</button></div>`).join('')
      : '<div class="mut">Nothing saved yet. Use Save in Blocks or Code.</div>';
  },
  open(i) { const p = this.list()[i]; if (p.kind === 'blocks') { Blocks.pending = p; App.go('blocks'); } else Code.load(p.src, p.name); },
  async run(i) {
    const p = this.list()[i];
    const src = p.kind === 'blocks' ? p.src : p.src;
    const r = GScript.compile(src);
    if (!r.ok) return toast('❌ ' + r.error, 4000);
    if (await App.upload(r.bytes, p.name)) App.go('run');
  },
  del(i) { const l = this.list(); if (!confirm('Delete "' + l[i].name + '"?')) return; l.splice(i, 1); store.set('progs', l); this.render(); },
  export() {
    const t = JSON.stringify({ gppg: 1, programs: this.list() });
    if (NATIVE && NATIVE.share) NATIVE.share(t); else navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast('Copied'));
  },
  import(inp) {
    const f = inp.files[0];
    if (!f) return;
    f.text().then(t => {
      let added = 0;
      try {
        const j = JSON.parse(t);
        (j.programs || []).forEach(p => { if (p.name && p.src) { this.save(p); added++; } });
      } catch (e) {
        this.save({ name: f.name.replace(/\.\w+$/, ''), kind: 'code', src: t }); added = 1;
      }
      toast('Imported ' + added);
      inp.value = '';
    });
  },
};

// =====================================================================================================  settings + firmware
const Cfg = {
  async load() {
    // board
    const r = App.board ? await App.cmd({ cmd: 'settings_get' }, true) : {};
    const s = r.settings;
    $('bs').classList.toggle('hidden', !s); $('bsNone').classList.toggle('hidden', !!s);
    if (s) {
      $('bsInfo').textContent = `${r.id} · hotspot ${r.ap} · firmware ${r.fw}`;
      $('bsName').value = s.name; $('bsAp').value = s.ap_pass; $('bsCh').value = String(s.ap_channel);
      $('bsSsid').value = s.ssid; $('bsPass').value = '';
      $('bsTouch').value = [s.touch1, s.touch2, s.touch3].join(','); $('bsSens').value = s.touch_sens;
      $('bsOrder').value = s.rgb_order; $('bsI2c').value = s.sda + ',' + s.scl;
      $('bsLow').checked = s.lights_low; $('bsPassive').checked = s.buzzer_passive; $('bsInv').checked = s.ldr_invert; $('bsAuto').checked = s.autorun;
      $('vol').value = s.volume; $('mGroup').value = s.group;
      $('bsTfb').checked = s.touch_feedback !== false;
      Led.setOrder(s.rgb_order);
      Touch.show(s);
      this.boardFw = r.fw;
    }
    // firmware
    const fw = await api('/api/gppg/firmware');
    this.fw = fw;
    $('fwInfo').textContent = fw.bundled ? `In this app: G-PPG v${fw.bundled}` + (s ? ` · on the board: v${r.fw}` + (r.fw === fw.bundled ? ' (up to date)' : '') : '') : 'This app build has no firmware inside.';
    $('fwBtn').disabled = !fw.bundled || !s;
    // AI
    const a = await api('/api/settings');
    $('asProv').value = a.llm_provider || 'gemini';
    $('asGem').value = a.gemini_api_key || ''; $('asGemM').value = a.gemini_model || '';
    $('asOai').value = a.openai_api_key || ''; $('asOaiM').value = a.openai_model || '';
  },
  saveBoard() {
    const t = $('bsTouch').value.split(',').map(x => parseInt(x, 10)), i2 = $('bsI2c').value.split(',').map(x => parseInt(x, 10));
    const set = { name: $('bsName').value.trim(), ap_channel: +$('bsCh').value, ssid: $('bsSsid').value.trim(), touch_sens: +$('bsSens').value,
      rgb_order: $('bsOrder').value, lights_low: $('bsLow').checked, buzzer_passive: $('bsPassive').checked, ldr_invert: $('bsInv').checked, autorun: $('bsAuto').checked, touch_feedback: $('bsTfb').checked };
    if ($('bsAp').value.trim().length >= 8) set.ap_pass = $('bsAp').value.trim(); else if ($('bsAp').value.trim()) return toast('Hotspot password: 8 letters or more');
    if ($('bsPass').value) set.pass = $('bsPass').value;
    if (t.length === 3 && t.every(x => x >= 1 && x <= 14)) { set.touch1 = t[0]; set.touch2 = t[1]; set.touch3 = t[2]; }
    if (i2.length === 2 && i2.every(x => x >= 0 && x <= 48)) { set.sda = i2[0]; set.scl = i2[1]; }
    if (set.ap_pass && set.ap_pass !== $('bsAp').defaultValue) store.set('pass', set.ap_pass);
    App.boardSet(set).then(() => { if (set.name && App.info) { App.info.label = set.name; App.renderBoards(); } Led.setOrder(set.rgb_order); });
  },
  async saveAi() {
    const body = { llm_provider: $('asProv').value, gemini_model: $('asGemM').value.trim(), openai_model: $('asOaiM').value.trim() };
    if ($('asGem').value.trim()) body.gemini_api_key = $('asGem').value.trim();
    if ($('asOai').value.trim()) body.openai_api_key = $('asOai').value.trim();
    Object.keys(body).forEach(k => { if (body[k] === '') delete body[k]; });
    const r = await api('/api/settings', body);
    toast(r.ok ? 'AI settings saved' : (r.error || 'not saved'));
    App.status = null; App.refreshStatus();
  },
  async update() {
    if (!confirm('Update the board firmware now? Keep the board powered and close to the phone (about 1 minute).')) return;
    const r = await api('/api/gppg/update', { board: App.board });
    if (!r.ok) return toast(r.error || 'could not start');
    $('fwBtn').disabled = true; $('fwBtn').textContent = 'Updating… 0%';
  },
  progress(p) { $('fwBar').style.width = p + '%'; $('fwBtn').textContent = 'Updating… ' + p + '%'; },
  done(m) {
    $('fwBtn').disabled = false; $('fwBtn').textContent = 'Update the board over Wi-Fi';
    if (m.ok) { this.progress(100); $('fwBtn').textContent = '✅ Done - the board restarts'; toast('✅ Board updated. It restarts and reconnects.', 4000); }
    else { $('fwBar').style.width = '0'; toast('❌ Update failed: ' + m.error, 5000); }
  },
};

// =====================================================================================================  touch pads: find, sensitivity, raw values
const Touch = {
  async load() {
    const r = await App.cmd({ cmd: 'settings_get' }, true);
    if (r.settings) { this.show(r.settings); Led.setOrder(r.settings.rgb_order); }
  },
  show(s) {
    $('tfPins').textContent = [s.touch1, s.touch2, s.touch3].join(', ');
    $('tSens').value = s.touch_sens; $('tSensV').textContent = s.touch_sens + ' %';
  },
  recal() { App.cmd({ cmd: 'touch_recal' }); toast("Learning the pads... don't touch them for a second"); },
  find(pad) {
    App.cmd({ cmd: 'touch_find', pad }).then(r => {
      if (!r.ok) return;
      $('tfOut').innerHTML = `<b>Now touch and HOLD pad ${pad}</b> on the board (12 seconds)...`;
      toast('Touch and hold pad ' + pad + ' now', 4000);
    });
  },
  found(m) {
    if (m.ok) { $('tfOut').innerHTML = `✅ Pad ${m.pad} is on <b>GPIO ${m.pin}</b> (saved)`; toast('Pad ' + m.pad + ' found on GPIO ' + m.pin); this.load(); }
    else { $('tfOut').innerHTML = `❌ Pad ${m.pad} not found. Touch it firmly with a fingertip and try again.`; }
  },
  sens(v) { $('tSensV').textContent = v + ' %'; App.boardSet({ touch_sens: v }); },
  async scan() {
    const r = await App.cmd({ cmd: 'touch_scan' });
    if (!r.pins) return;
    const el = $('tScan');
    el.classList.remove('hidden');
    el.textContent = 'Raw touch values (touch a pad, tap again, see which GPIO changes):\n' + Object.entries(r.pins).map(([p, v]) => 'GPIO ' + p + ': ' + v).join('\n');
  },
};

window.addEventListener('DOMContentLoaded', () => { App.init(); Matrix.draw(); Matrix.tick(); });
