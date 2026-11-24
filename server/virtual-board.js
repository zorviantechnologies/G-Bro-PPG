// G-Bro PPG Virtual Board Simulator & GVM Runtime
// Fully emulates the G-Bro S3 ESP32-S3 microcontroller, sensors, lights, buzzer, and G-Script bytecode execution.
'use strict';

const OP = {
  PUSHN: 0x01, PUSHS: 0x02, LOADG: 0x03, STOREG: 0x04, LOADL: 0x05, STOREL: 0x06, POP: 0x07,
  ADD: 0x10, SUB: 0x11, MUL: 0x12, DIV: 0x13, MOD: 0x14, NEG: 0x15,
  EQ: 0x18, NE: 0x19, LT: 0x1A, LE: 0x1B, GT: 0x1C, GE: 0x1D, NOT: 0x1E,
  JMP: 0x20, JZ: 0x21, JNZ: 0x22, DUP: 0x23,
  CALL: 0x28, ENTER: 0x29, RET: 0x2A, RETV: 0x2B,
  BI: 0x30, YIELD: 0x31, END: 0x3F,
};

const EV = { start: 0, touch: 1, release: 2, message: 3, every: 4 };

class VirtualBoard {
  constructor(id = 'GPPG-7A4F', label = 'G-Bro S3 (Virtual)') {
    this.id = id;
    this.label = label;
    this.fw = '1.1';
    this.ap = id;
    this.sta_ip = '127.0.0.1';
    this.safe_boot = false;
    this.program = { running: false, name: '' };

    // Hardware State
    this.lights = [0, 0, 0]; // 0..100 % (pins 10, 11, 12)
    this.rgb = [0, 0, 0];    // 0..255
    this.buzzerOn = false;
    this.toneFreq = 0;
    this.touchPads = [false, false, false];
    this.rawTouch = [220, 220, 220];
    this.baseTouch = [210, 210, 210];
    this.ldrValue = 65; // percentage 0..100
    this.ldrRaw = 2600; // raw 0..4095
    this.headerPins = {};
    for (const p of [4, 5, 6, 7, 15, 16, 17, 18, 21, 38, 39, 40, 41, 42]) {
      this.headerPins[p] = 0;
    }
    this.oledLines = ['', '', '', ''];
    this.oledScreen = 'G-Bro PPG';
    this.m2mGroup = 1;
    this.lastMessage = '';

    // GVM Runner State
    this.gvm = null;
    this.listeners = new Set();
    this.startTime = Date.now();

    // Start background sensor simulation
    this.sensorTimer = setInterval(() => this.tickSensors(), 250);
  }

  addListener(fn) {
    this.listeners.add(fn);
  }

  removeListener(fn) {
    this.listeners.delete(fn);
  }

  emit(ev) {
    const msg = Object.assign({ type: 'gppg', board: this.id }, ev);
    for (const fn of this.listeners) {
      try { fn(msg); } catch (e) { console.error('Listener error:', e); }
    }
  }

  getInfo() {
    return {
      id: this.id,
      label: this.label,
      fw: this.fw,
      ap: this.ap,
      ip: this.sta_ip,
      sta_ip: this.sta_ip,
      safe_boot: this.safe_boot,
      program: this.program
    };
  }

  tickSensors() {
    // Generate realistic fluctuating ambient light
    const elapsed = (Date.now() - this.startTime) / 1000;
    const wave = Math.sin(elapsed * 0.15) * 20 + 55;
    const noise = (Math.random() - 0.5) * 3;
    this.ldrValue = Math.min(100, Math.max(0, Math.round(wave + noise)));
    this.ldrRaw = Math.round(this.ldrValue * 40.95);

    // Touch pad values
    for (let i = 0; i < 3; i++) {
      if (this.touchPads[i]) {
        this.rawTouch[i] = 420;
      } else {
        this.rawTouch[i] = Math.round(210 + (Math.random() - 0.5) * 4);
      }
    }

    this.emit({
      ev: 'sensors',
      ldr: this.ldrValue,
      ldr_raw: this.ldrRaw,
      touch: [...this.touchPads],
      raw: [...this.rawTouch],
      base: [...this.baseTouch]
    });
  }

  // Handle incoming commands
  async handleCommand(cmd, reqId) {
    const action = cmd.cmd;
    let res = { ok: true, req: reqId };

    switch (action) {
      case 'light': {
        const n = cmd.n || 1;
        const lvl = cmd.level != null ? cmd.level : 100;
        if (n >= 1 && n <= 3) this.lights[n - 1] = lvl;
        break;
      }
      case 'lights': {
        if (cmd.levels && Array.isArray(cmd.levels)) {
          this.lights = cmd.levels.slice(0, 3).map(v => Number(v) || 0);
        }
        break;
      }
      case 'rgb': {
        this.rgb = [cmd.r || 0, cmd.g || 0, cmd.b || 0];
        this.lights = [
          Math.round((cmd.r || 0) * 100 / 255),
          Math.round((cmd.g || 0) * 100 / 255),
          Math.round((cmd.b || 0) * 100 / 255)
        ];
        break;
      }
      case 'lights_off': {
        this.lights = [0, 0, 0];
        this.rgb = [0, 0, 0];
        break;
      }
      case 'effect': {
        this.emit({ ev: 'effect', fx: cmd.fx, ms: cmd.ms || 1000 });
        break;
      }
      case 'beep': {
        this.emit({ ev: 'tone', hz: 2000, ms: 80 });
        break;
      }
      case 'tone': {
        this.toneFreq = cmd.hz || 0;
        this.emit({ ev: 'tone', hz: cmd.hz || 440, ms: cmd.ms || 200 });
        break;
      }
      case 'buzzer': {
        this.buzzerOn = !!cmd.on;
        this.emit({ ev: 'buzzer', on: this.buzzerOn });
        break;
      }
      case 'stop_sound': {
        this.buzzerOn = false;
        this.toneFreq = 0;
        this.emit({ ev: 'buzzer', on: false });
        break;
      }
      case 'vtouch': {
        const p = (cmd.pad || 1) - 1;
        const down = !!cmd.down;
        if (p >= 0 && p < 3) {
          const changed = this.touchPads[p] !== down;
          this.touchPads[p] = down;
          if (changed) {
            this.emit({ ev: 'touch', pad: p + 1, down });
            if (this.gvm && this.gvm.running) {
              this.gvm.triggerEvent(down ? EV.touch : EV.release, p + 1);
            }
          }
        }
        break;
      }
      case 'm2m': {
        this.lastMessage = String(cmd.value || '');
        this.emit({
          ev: 'm2m',
          from: this.id,
          name: cmd.name,
          value: cmd.value,
          rssi: -45
        });
        if (this.gvm && this.gvm.running) {
          this.gvm.triggerEvent(EV.message, cmd.name, cmd.value);
        }
        break;
      }
      case 'i2c_scan': {
        res.found = [0x3C]; // SSD1306 OLED detected!
        res.sda = 4;
        res.scl = 5;
        break;
      }
      case 'oled_text': {
        const line = Math.max(0, Math.min(3, (cmd.line || 1) - 1));
        this.oledLines[line] = String(cmd.text || '');
        this.emit({ ev: 'oled', lines: [...this.oledLines] });
        break;
      }
      case 'oled_clear': {
        this.oledLines = ['', '', '', ''];
        this.emit({ ev: 'oled', lines: [...this.oledLines] });
        break;
      }
      case 'pin': {
        const p = cmd.pin;
        if (p != null) {
          if (cmd.mode === 'out') this.headerPins[p] = cmd.val ? 1 : 0;
          else if (cmd.mode === 'pwm') this.headerPins[p] = cmd.val || 0;
        }
        break;
      }
      case 'run': {
        this.stopProgram('new program');
        try {
          const raw = Buffer.from(cmd.bytes, 'base64');
          this.startProgram(raw);
          this.program = { running: true, name: cmd.name || 'running' };
          res.ok = true;
        } catch (e) {
          res.ok = false;
          res.error = e.message;
        }
        break;
      }
      case 'stop': {
        this.stopProgram('user requested');
        break;
      }
      case 'reboot': {
        this.stopProgram('rebooting');
        this.lights = [0, 0, 0];
        this.emit({ ev: 'print', text: 'Board restarted' });
        break;
      }
      case 'identify': {
        this.emit({ ev: 'tone', hz: 1500, ms: 300 });
        this.emit({ ev: 'effect', fx: 'blink', ms: 1000 });
        break;
      }
      case 'ota_begin': {
        this.otaTotal = cmd.size || 1;
        this.otaReceived = 0;
        break;
      }
      case 'ota_chunk': {
        const chunk = Buffer.from(cmd.data, 'base64');
        this.otaReceived = (this.otaReceived || 0) + chunk.length;
        const pct = Math.min(100, Math.round((this.otaReceived / (this.otaTotal || 1)) * 100));
        this.emit({ ev: 'ota_progress', pct });
        break;
      }
      case 'ota_end': {
        this.emit({ ev: 'ota_done', ok: true });
        break;
      }
      default:
        res.ok = true;
    }

    return res;
  }

  startProgram(bytecode) {
    this.stopProgram();
    this.gvm = new GvmRunner(bytecode, this);
    this.gvm.start();
  }

  stopProgram(reason = 'stopped') {
    if (this.gvm) {
      this.gvm.stop(reason);
      this.gvm = null;
    }
    this.program.running = false;
  }
}

// Bytecode Virtual Machine for G-Script
class GvmRunner {
  constructor(bytes, board) {
    this.bytes = bytes;
    this.board = board;
    this.running = false;
    this.globals = [];
    this.strings = [];
    this.events = [];
    this.code = null;
    this.timers = [];

    this.parseHeader();
  }

  parseHeader() {
    const b = this.bytes;
    if (b[0] !== 0x47 || b[1] !== 0x50) throw new Error('Not a valid G-PPG program binary');
    const nG = b[3], nS = b[4], nE = b[5], len = b[6] | (b[7] << 8);
    this.globals = new Array(nG).fill(0);
    let p = 8;
    this.strings = [];
    for (let i = 0; i < nS; i++) {
      const l = b[p++];
      this.strings.push(new TextDecoder().decode(b.slice(p, p + l)));
      p += l;
    }
    this.events = [];
    for (let i = 0; i < nE; i++) {
      const t = b[p];
      const prm = b[p + 1] | (b[p + 2] << 8);
      const addr = b[p + 3] | (b[p + 4] << 8);
      p += 5;
      this.events.push({ type: t, prm, addr });
    }
    this.code = b.slice(p);
  }

  start() {
    this.running = true;
    this.board.emit({ ev: 'program', program: { running: true } });

    // Run main entry point (address 0)
    this.runFiber(0);

    // Register event hooks
    for (const ev of this.events) {
      if (ev.type === EV.every && ev.prm > 0) {
        const t = setInterval(() => {
          if (this.running) this.runFiber(ev.addr);
        }, Math.max(20, ev.prm));
        this.timers.push(t);
      }
    }
  }

  triggerEvent(type, param, extra) {
    if (!this.running) return;
    for (const ev of this.events) {
      if (ev.type === type) {
        if (type === EV.touch || type === EV.release) {
          if (ev.prm === param) this.runFiber(ev.addr);
        } else if (type === EV.message) {
          const msgName = this.strings[ev.prm];
          if (msgName === param) this.runFiber(ev.addr);
        }
      }
    }
  }

  stop(why = 'normal') {
    this.running = false;
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    this.board.emit({ ev: 'stopped', why, error: why.includes('error') });
  }

  // Execute a fiber at bytecode offset
  async runFiber(startPc) {
    const code = this.code;
    let pc = startPc;
    const stack = [];
    const frames = [{ retPc: -1, locals: [] }];
    let curFrame = frames[0];

    const push = v => stack.push(v);
    const pop = () => (stack.length > 0 ? stack.pop() : 0);

    while (this.running && pc < code.length) {
      const op = code[pc++];
      switch (op) {
        case OP.PUSHN: {
          const buf = new Uint8Array(code.slice(pc, pc + 4)).buffer;
          const val = new Float32Array(buf)[0];
          pc += 4;
          push(val);
          break;
        }
        case OP.PUSHS: {
          const idx = code[pc++];
          push(this.strings[idx] || '');
          break;
        }
        case OP.LOADG: {
          const idx = code[pc++];
          push(this.globals[idx] ?? 0);
          break;
        }
        case OP.STOREG: {
          const idx = code[pc++];
          this.globals[idx] = pop();
          break;
        }
        case OP.LOADL: {
          const idx = code[pc++];
          push(curFrame.locals[idx] ?? 0);
          break;
        }
        case OP.STOREL: {
          const idx = code[pc++];
          curFrame.locals[idx] = pop();
          break;
        }
        case OP.POP: pop(); break;
        case OP.DUP: {
          const v = pop();
          push(v); push(v);
          break;
        }
        case OP.ADD: {
          const b = pop(), a = pop();
          push(typeof a === 'string' || typeof b === 'string' ? String(a) + String(b) : a + b);
          break;
        }
        case OP.SUB: { const b = pop(), a = pop(); push(a - b); break; }
        case OP.MUL: { const b = pop(), a = pop(); push(a * b); break; }
        case OP.DIV: { const b = pop(), a = pop(); push(b !== 0 ? a / b : 0); break; }
        case OP.MOD: { const b = pop(), a = pop(); push(b !== 0 ? a % b : 0); break; }
        case OP.NEG: { push(-pop()); break; }
        case OP.EQ: { const b = pop(), a = pop(); push(a == b ? 1 : 0); break; }
        case OP.NE: { const b = pop(), a = pop(); push(a != b ? 1 : 0); break; }
        case OP.LT: { const b = pop(), a = pop(); push(a < b ? 1 : 0); break; }
        case OP.LE: { const b = pop(), a = pop(); push(a <= b ? 1 : 0); break; }
        case OP.GT: { const b = pop(), a = pop(); push(a > b ? 1 : 0); break; }
        case OP.GE: { const b = pop(), a = pop(); push(a >= b ? 1 : 0); break; }
        case OP.NOT: { push(pop() ? 0 : 1); break; }
        case OP.JMP: {
          const target = code[pc] | (code[pc + 1] << 8);
          pc = target;
          break;
        }
        case OP.JZ: {
          const target = code[pc] | (code[pc + 1] << 8);
          pc += 2;
          if (!pop()) pc = target;
          break;
        }
        case OP.JNZ: {
          const target = code[pc] | (code[pc + 1] << 8);
          pc += 2;
          if (pop()) pc = target;
          break;
        }
        case OP.CALL: {
          const target = code[pc] | (code[pc + 1] << 8);
          const nArgs = code[pc + 2];
          pc += 3;
          const args = [];
          for (let i = 0; i < nArgs; i++) args.unshift(pop());
          const newFrame = { retPc: pc, locals: args };
          frames.push(newFrame);
          curFrame = newFrame;
          pc = target;
          break;
        }
        case OP.ENTER: {
          const nLocals = code[pc++];
          while (curFrame.locals.length < nLocals) curFrame.locals.push(0);
          break;
        }
        case OP.RET: {
          const top = frames.pop();
          if (!top || top.retPc < 0) return;
          curFrame = frames[frames.length - 1];
          pc = top.retPc;
          break;
        }
        case OP.RETV: {
          const res = pop();
          const top = frames.pop();
          if (!top || top.retPc < 0) return;
          curFrame = frames[frames.length - 1];
          pc = top.retPc;
          push(res);
          break;
        }
        case OP.BI: {
          const biId = code[pc++];
          const nArgs = code[pc++];
          const args = [];
          for (let i = 0; i < nArgs; i++) args.unshift(pop());
          const res = await this.callBuiltin(biId, args);
          if (res !== undefined) push(res);
          break;
        }
        case OP.YIELD: {
          await new Promise(r => setTimeout(r, 0));
          break;
        }
        case OP.END:
          return;
        default:
          return;
      }
    }
  }

  async callBuiltin(id, args) {
    const b = this.board;
    switch (id) {
      case 0: // wait(ms)
        await new Promise(r => setTimeout(r, Math.max(1, args[0])));
        return 0;
      case 1: // light(n, level)
        b.handleCommand({ cmd: 'light', n: args[0], level: args[1] });
        return 0;
      case 2: // rgb(r, g, b)
        b.handleCommand({ cmd: 'rgb', r: args[0], g: args[1], b: args[2] });
        return 0;
      case 3: // lightsOff()
        b.handleCommand({ cmd: 'lights_off' });
        return 0;
      case 4: // beep()
        b.emit({ ev: 'tone', hz: 2000, ms: 80 });
        return 0;
      case 5: // tone(hz, ms)
        b.emit({ ev: 'tone', hz: args[0], ms: args[1] });
        await new Promise(r => setTimeout(r, Math.max(1, args[1])));
        return 0;
      case 6: // buzzer(on)
        b.handleCommand({ cmd: 'buzzer', on: !!args[0] });
        return 0;
      case 7: // touch(n)
        return b.touchPads[(args[0] || 1) - 1] ? 1 : 0;
      case 8: // ldr()
        return b.ldrValue;
      case 9: // random(a, b)
        return Math.floor(Math.random() * (args[1] - args[0] + 1)) + args[0];
      case 10: // millis()
        return Date.now() - b.startTime;
      case 11: // print(...)
        b.emit({ ev: 'print', text: args.join(' ') });
        return 0;
      case 12: // say(text)
        b.emit({ ev: 'say', text: String(args[0]) });
        return 0;
      case 13: // ask(q)
        b.emit({ ev: 'ask', text: String(args[0]) });
        return "Simulated answer";
      case 14: // send(name, value)
        b.handleCommand({ cmd: 'm2m', name: args[0], value: args[1] });
        return 0;
      case 15: // msg()
        return b.lastMessage;
      case 16: // digitalWrite
        b.headerPins[args[0]] = args[1] ? 1 : 0;
        return 0;
      case 17: // digitalRead
        return b.headerPins[args[0]] ? 1 : 0;
      case 18: // analogRead
        return Math.round(b.ldrRaw * (args[0] === 13 ? 1 : 0.5));
      case 19: // pwm
        b.headerPins[args[0]] = args[1];
        return 0;
      case 20: // i2cScan
        return 1;
      case 23: // oledText(line, text)
        b.handleCommand({ cmd: 'oled_text', line: args[0], text: args[1] });
        return 0;
      case 24: // oledClear
        b.handleCommand({ cmd: 'oled_clear' });
        return 0;
      case 25: return Math.abs(args[0]);
      case 26: return Math.min(args[0], args[1]);
      case 27: return Math.max(args[0], args[1]);
      case 28: return Math.round(args[0]);
      case 29: { // map(v, inMin, inMax, outMin, outMax)
        const [v, inMin, inMax, outMin, outMax] = args;
        return (v - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
      }
      case 31: { // color(name)
        const c = String(args[0]).toLowerCase();
        const hex = { red: '#ff0000', green: '#00ff00', blue: '#0000ff', yellow: '#ffff00', orange: '#ff8800', purple: '#8800ff', white: '#ffffff', off: '#000000' }[c];
        if (hex) {
          const n = parseInt(hex.slice(1), 16);
          b.handleCommand({ cmd: 'rgb', r: n >> 16, g: (n >> 8) & 255, b: n & 255 });
        }
        return 0;
      }
      case 34: // screen(text)
        b.oledScreen = String(args[0]);
        b.emit({ ev: 'screen', text: b.oledScreen });
        return 0;
      case 35: // note(name, ms)
        b.emit({ ev: 'tone', hz: 440, ms: args[1] || 200, note: args[0] });
        await new Promise(r => setTimeout(r, Math.max(1, args[1] || 200)));
        return 0;
      case 36: // effect(name, ms)
        b.emit({ ev: 'effect', fx: args[0], ms: args[1] || 1000 });
        return 0;
      case 39: // stopSound
        b.handleCommand({ cmd: 'stop_sound' });
        return 0;
      case 46: // vibrate
        b.emit({ ev: 'vibrate', ms: args[0] || 100 });
        return 0;
      default:
        return 0;
    }
  }
}

module.exports = {
  VirtualBoard,
  GvmRunner
};
