// G-Script: the G-Bro PPG coding language and its compiler (blocks, typed code and AI code all end up here).
// Compiles to compact bytecode that the G-PPG firmware runs on the GBro S3 board.
// Built by Link X Team at Link X Lab.  Works in the app (window.GScript) and in node (require).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GScript = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION = 1;
  const OP = {
    PUSHN: 0x01, PUSHS: 0x02, LOADG: 0x03, STOREG: 0x04, LOADL: 0x05, STOREL: 0x06, POP: 0x07,
    ADD: 0x10, SUB: 0x11, MUL: 0x12, DIV: 0x13, MOD: 0x14, NEG: 0x15,
    EQ: 0x18, NE: 0x19, LT: 0x1A, LE: 0x1B, GT: 0x1C, GE: 0x1D, NOT: 0x1E,
    JMP: 0x20, JZ: 0x21, JNZ: 0x22, DUP: 0x23,
    CALL: 0x28, ENTER: 0x29, RET: 0x2A, RETV: 0x2B,
    BI: 0x30, YIELD: 0x31, END: 0x3F,
  };
  const EV = { start: 0, touch: 1, release: 2, message: 3, every: 4 };

  // Built-in blocks: name -> [id, minArgs, maxArgs, help]. Keep in sync with GVM.h (the firmware).
  const BUILTINS = {
    wait: [0, 1, 1, 'wait(ms) - pause this part of the program'],
    light: [1, 2, 2, 'light(n, level) - light 1, 2 or 3 (pins 10/11/12) to 0..100 %'],
    rgb: [2, 3, 3, 'rgb(r, g, b) - mix the three lights, each 0..255'],
    lightsOff: [3, 0, 0, 'lightsOff() - all lights off'],
    beep: [4, 0, 0, 'beep() - short beep'],
    tone: [5, 2, 2, 'tone(hz, ms) - play a note (waits until it ends)'],
    buzzer: [6, 1, 1, 'buzzer(on) - 1 = buzzer on, 0 = off'],
    touch: [7, 1, 1, 'touch(n) - 1 while pad n (1..3) is touched, else 0'],
    ldr: [8, 0, 0, 'ldr() - light level 0 (dark) .. 100 (bright)'],
    random: [9, 2, 2, 'random(a, b) - whole number from a to b'],
    millis: [10, 0, 0, 'millis() - milliseconds since start'],
    print: [11, 0, 8, 'print(a, b, ...) - show in the app console'],
    say: [12, 1, 1, 'say(text) - the phone speaks'],
    ask: [13, 1, 1, 'ask(question) - ask the AI on the phone, gives its answer'],
    send: [14, 1, 2, 'send(name, value) - message to other boards and the app'],
    msg: [15, 0, 0, 'msg() - value of the last message'],
    digitalWrite: [16, 2, 2, 'digitalWrite(pin, 0/1) - header pin output'],
    digitalRead: [17, 1, 1, 'digitalRead(pin) - header pin input (0/1)'],
    analogRead: [18, 1, 1, 'analogRead(pin) - header pin 0..4095'],
    pwm: [19, 2, 2, 'pwm(pin, 0..100) - dim a header pin'],
    i2cScan: [20, 0, 0, 'i2cScan() - how many I2C devices are connected'],
    i2cWrite: [21, 3, 3, 'i2cWrite(addr, reg, value)'],
    i2cRead: [22, 2, 2, 'i2cRead(addr, reg) - one byte'],
    oledText: [23, 2, 2, 'oledText(line, text) - OLED line 1..4'],
    oledClear: [24, 0, 0, 'oledClear()'],
    abs: [25, 1, 1, 'abs(x)'],
    min: [26, 2, 2, 'min(a, b)'],
    max: [27, 2, 2, 'max(a, b)'],
    round: [28, 1, 1, 'round(x)'],
    map: [29, 5, 5, 'map(x, inLow, inHigh, outLow, outHigh)'],
    touchValue: [30, 1, 1, 'touchValue(n) - raw touch reading'],
    color: [31, 1, 1, 'color("red") - set the lights by colour name or "#ff8800"'],
    floor: [32, 1, 1, 'floor(x)'],
    sqrt: [33, 1, 1, 'sqrt(x)'],
    screen: [34, 1, 1, 'screen(text) - show big text on the phone LED screen'],
    note: [35, 2, 2, 'note("C4", ms) - play a named note (C D E F G A B, 3..6)'],
    effect: [36, 1, 2, 'effect("rainbow"|"pulse"|"blink"|"off", ms)'],
    len: [37, 1, 1, 'len(text) - number of letters'],
    pinMode: [38, 2, 2, 'pinMode(pin, 1 = input pull-up / 0 = output)'],
    stopSound: [39, 0, 0, 'stopSound()'],
    timer: [40, 0, 0, 'timer() - seconds since the program started'],
    resetTimer: [41, 0, 0, 'resetTimer()'],
    num: [42, 1, 1, 'num(text) - text to number'],
    sin: [43, 1, 1, 'sin(degrees)'],
    cos: [44, 1, 1, 'cos(degrees)'],
    score: [45, 1, 1, 'score(n) - show a score on the phone'],
    vibrate: [46, 1, 1, 'vibrate(ms) - the phone vibrates'],
  };
  const ALIASES = { sleep: 'wait', delay: 'wait', log: 'print', show: 'screen', speak: 'say', led: 'light' };
  const CONSTS = { true: 1, false: 0, HIGH: 1, LOW: 0, PI: Math.PI, ON: 1, OFF: 0 };
  const KEYWORDS = new Set(['var', 'let', 'const', 'if', 'else', 'while', 'repeat', 'forever', 'break', 'continue',
    'function', 'return', 'when', 'on', 'every', 'for', 'and', 'or', 'not', 'to', 'times']);

  class GErr extends Error { constructor(msg, line, col) { super(msg); this.line = line; this.col = col; } }

  // ------------------------------------------------------------ tokenizer
  function tokenize(src) {
    const t = [];
    let i = 0, line = 1, col = 1;
    const peek = (k = 0) => src[i + k];
    const adv = () => { const c = src[i++]; if (c === '\n') { line++; col = 1; } else col++; return c; };
    while (i < src.length) {
      const c = peek();
      if (c === '\n') { adv(); t.push({ k: 'nl', line, col }); continue; }
      if (/\s/.test(c)) { adv(); continue; }
      if (c === '/' && peek(1) === '/') { while (i < src.length && peek() !== '\n') adv(); continue; }
      if (c === '#') { while (i < src.length && peek() !== '\n') adv(); continue; }
      if (c === '/' && peek(1) === '*') {
        adv(); adv();
        while (i < src.length && !(peek() === '*' && peek(1) === '/')) adv();
        adv(); adv(); continue;
      }
      const l = line, cc = col;
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(peek(1) || ''))) {
        let s = '';
        if (c === '0' && /[xX]/.test(peek(1) || '')) {
          s = adv() + adv();
          while (/[0-9a-fA-F]/.test(peek() || '')) s += adv();
          t.push({ k: 'num', v: parseInt(s, 16), line: l, col: cc }); continue;
        }
        while (/[0-9.]/.test(peek() || '')) s += adv();
        const v = Number(s);
        if (isNaN(v)) throw new GErr(`"${s}" is not a number`, l, cc);
        t.push({ k: 'num', v, line: l, col: cc }); continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        const q = adv(); let s = '';
        while (i < src.length && peek() !== q) {
          if (peek() === '\n') throw new GErr('this text is missing its closing ' + q, l, cc);
          let ch = adv();
          if (ch === '\\') { const e = adv(); ch = e === 'n' ? '\n' : e === 't' ? '\t' : e; }
          s += ch;
        }
        if (i >= src.length) throw new GErr('this text is missing its closing ' + q, l, cc);
        adv();
        if (s.length > 200) throw new GErr('text is too long (200 letters max)', l, cc);
        t.push({ k: 'str', v: s, line: l, col: cc }); continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let s = '';
        while (/[A-Za-z0-9_]/.test(peek() || '')) s += adv();
        t.push({ k: KEYWORDS.has(s) ? 'kw' : 'id', v: s, line: l, col: cc }); continue;
      }
      const two = c + (peek(1) || '');
      if (['==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '++', '--', '%='].includes(two)) {
        adv(); adv();
        if ((two === '==' || two === '!=') && peek() === '=') adv();   // === and !== work too
        t.push({ k: 'op', v: two, line: l, col: cc }); continue;
      }
      if ('+-*/%<>=!(){},;[]:'.includes(c)) { adv(); t.push({ k: 'op', v: c, line: l, col: cc }); continue; }
      throw new GErr(`I don't understand the symbol "${c}"`, l, cc);
    }
    t.push({ k: 'eof', line, col });
    return t;
  }

  // ------------------------------------------------------------ parser -> AST
  function parse(tokens) {
    let p = 0;
    const cur = () => tokens[p];
    const skipNl = () => { while (cur().k === 'nl') p++; };
    const is = (v, k) => { skipNl(); const t = cur(); return t.v === v && (!k || t.k === k) && (t.k === 'op' || t.k === 'kw' || t.k === k); };
    const isOpRaw = v => cur().k === 'op' && cur().v === v;          // no newline skipping
    const accept = v => { if (is(v)) { p++; return true; } return false; };
    const where = () => { skipNl(); return { line: cur().line, col: cur().col }; };
    const show = t => t.k === 'eof' ? 'the end of the program' : t.k === 'nl' ? 'a new line' : t.k === 'str' ? `"${t.v}"` : `"${t.v}"`;
    const expect = (v, what) => {
      if (accept(v)) return;
      const t = cur();
      throw new GErr(`expected ${what || '"' + v + '"'} but found ${show(t)}`, t.line, t.col);
    };
    const ident = what => {
      skipNl(); const t = cur();
      if (t.k !== 'id') throw new GErr(`expected ${what || 'a name'} but found ${show(t)}`, t.line, t.col);
      p++; return t;
    };
    const endStmt = () => {          // ; or a new line or } ends a statement
      if (isOpRaw(';')) { p++; return; }
      if (cur().k === 'nl' || cur().k === 'eof' || isOpRaw('}')) return;
      const t = cur();
      throw new GErr(`expected the end of the line but found ${show(t)}`, t.line, t.col);
    };

    function block() {
      expect('{', '"{" to start the block');
      const body = [];
      while (!is('}')) {
        if (cur().k === 'eof') { const t = cur(); throw new GErr('a "}" is missing at the end of a block', t.line, t.col); }
        if (accept(';')) continue;
        body.push(statement(false));
      }
      p++;
      return body;
    }
    function body() { return is('{') ? block() : [statement(false)]; }

    function statement(top) {
      skipNl();
      const t = cur(), at = { line: t.line, col: t.col };
      if (t.k === 'kw') {
        switch (t.v) {
          case 'var': case 'let': case 'const': {
            p++;
            const decls = [];
            do {
              const n = ident('a variable name');
              let init = null;
              if (accept('=')) init = expr();
              decls.push({ name: n.v, init, line: n.line, col: n.col });
            } while (isOpRaw(',') && ++p);
            endStmt();
            return { t: 'var', decls, ...at };
          }
          case 'if': {
            p++;
            const cond = expr(); const then = body(); let els = null;
            const save = p;
            if (accept('else')) els = is('if') ? [statement(false)] : body();
            else p = save;
            return { t: 'if', cond, then, els, ...at };
          }
          case 'while': { p++; const cond = expr(); return { t: 'while', cond, body: body(), ...at }; }
          case 'repeat': {
            p++; const count = expr(); accept('times');
            return { t: 'repeat', count, body: body(), ...at };
          }
          case 'forever': { p++; return { t: 'forever', body: body(), ...at }; }
          case 'for': return forStmt(at);
          case 'break': p++; endStmt(); return { t: 'break', ...at };
          case 'continue': p++; endStmt(); return { t: 'continue', ...at };
          case 'return': {
            p++;
            let value = null;
            if (!(isOpRaw(';') || cur().k === 'nl' || cur().k === 'eof' || isOpRaw('}'))) value = expr();
            endStmt();
            return { t: 'return', value, ...at };
          }
          case 'function': {
            if (!top) throw new GErr('make functions outside other blocks (at the top of the program)', t.line, t.col);
            p++;
            const n = ident('the function name');
            expect('(');
            const params = [];
            if (!accept(')')) {
              do { params.push(ident('a parameter name').v); } while (accept(','));
              expect(')');
            }
            return { t: 'func', name: n.v, params, body: block(), ...at };
          }
          case 'when': case 'on': {
            if (!top) throw new GErr('"when" blocks go at the top of the program, not inside other blocks', t.line, t.col);
            p++;
            return eventDecl(at);
          }
          case 'every': {
            if (!top) throw new GErr('"every" blocks go at the top of the program', t.line, t.col);
            p++;
            return everyDecl(at);
          }
        }
      }
      // assignment or call
      if (t.k === 'id') {
        const nt = tokens[p + 1];
        if (nt && nt.k === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].includes(nt.v)) {
          p += 2;
          const value = expr(); endStmt();
          return { t: 'assign', name: t.v, op: nt.v, value, ...at };
        }
        if (nt && nt.k === 'op' && (nt.v === '++' || nt.v === '--')) {
          p += 2; endStmt();
          return { t: 'assign', name: t.v, op: nt.v === '++' ? '+=' : '-=', value: { t: 'num', v: 1, ...at }, ...at };
        }
      }
      const e = expr();
      if (e.t !== 'call') throw new GErr('this line does nothing - did you mean to use "=" or call a block?', at.line, at.col);
      endStmt();
      return { t: 'expr', e, ...at };
    }

    function forStmt(at) {
      p++;
      // for i = 1 to 10 { }    or    for (var i = 0; i < 10; i++) { }
      if (accept('(')) {
        let init = null, cond = null, step = null;
        if (!is(';')) init = simple();
        expect(';');
        if (!is(';')) cond = expr();
        expect(';');
        if (!is(')')) step = simple();
        expect(')');
        return { t: 'for', init, cond, step, body: body(), ...at };
      }
      const n = ident('the counter name');
      expect('=');
      const from = expr();
      expect('to', '"to"');
      const to = expr();
      return { t: 'forto', name: n.v, from, to, body: body(), ...at };
    }
    function simple() {               // init/step part of a JS for: var/assign/++
      skipNl();
      const t = cur(), at = { line: t.line, col: t.col };
      if (t.k === 'kw' && (t.v === 'var' || t.v === 'let')) {
        p++;
        const n = ident('a variable name'); expect('=');
        return { t: 'var', decls: [{ name: n.v, init: expr(), line: n.line, col: n.col }], ...at };
      }
      const n = ident('a variable name');
      const op = cur();
      if (op.k === 'op' && (op.v === '++' || op.v === '--')) { p++; return { t: 'assign', name: n.v, op: op.v === '++' ? '+=' : '-=', value: { t: 'num', v: 1 }, ...at }; }
      if (op.k === 'op' && ['=', '+=', '-=', '*=', '/='].includes(op.v)) { p++; return { t: 'assign', name: n.v, op: op.v, value: expr(), ...at }; }
      throw new GErr('expected something like i++ or i = i + 1', op.line, op.col);
    }

    function eventDecl(at) {
      skipNl();
      const t = cur();
      const kind = t.v;
      if (t.k === 'kw' && kind === 'every') { p++; return everyDecl(at); }
      if (t.k !== 'id' || !['start', 'touch', 'touched', 'release', 'released', 'message', 'msg'].includes(kind)) {
        throw new GErr('after "when" write start, touch 1, release 1, message "name" or every 500', t.line, t.col);
      }
      p++;
      const paren = accept('(');
      let param = 0;
      if (kind === 'touch' || kind === 'touched' || kind === 'release' || kind === 'released') {
        skipNl();
        const n = cur();
        if (n.k !== 'num' || ![1, 2, 3].includes(n.v)) throw new GErr('touch pads are 1, 2 or 3', n.line, n.col);
        p++; param = n.v;
      } else if (kind === 'message' || kind === 'msg') {
        skipNl();
        const n = cur();
        if (n.k !== 'str') throw new GErr('write the message name in quotes, like when message "go"', n.line, n.col);
        p++; param = n.v;
      }
      if (paren) expect(')');
      const type = kind.startsWith('touch') ? 'touch' : kind.startsWith('release') ? 'release' : kind.startsWith('m') ? 'message' : 'start';
      return { t: 'event', type, param, body: block(), ...at };
    }
    function everyDecl(at) {
      skipNl();
      const n = cur();
      if (n.k !== 'num' || n.v < 10 || n.v > 3600000) throw new GErr('every needs a time in milliseconds (10 .. 3600000), like every 500', n.line, n.col);
      p++;
      if (is('ms', 'id')) p++;
      return { t: 'event', type: 'every', param: Math.round(n.v), body: block(), ...at };
    }

    // expressions
    function expr() { return orExpr(); }
    function bin(next, ops) {
      return function () {
        let l = next();
        for (;;) {
          skipNl();
          const t = cur();
          if ((t.k === 'op' || t.k === 'kw') && ops.includes(t.v)) {
            p++;
            const r = next();
            l = { t: 'bin', op: t.v, l, r, line: t.line, col: t.col };
          } else return l;
        }
      };
    }
    // newline skipping inside binary chains would break "x = 1 \n -y()", so binary ops only continue on the same
    // line or if the operator ends the previous line. Keep it simple: operators must be on the same line.
    function binSame(next, ops) {
      return function () {
        let l = next();
        for (;;) {
          const t = cur();
          if ((t.k === 'op' || t.k === 'kw') && ops.includes(t.v)) {
            p++;
            const r = next();
            l = { t: 'bin', op: t.v, l, r, line: t.line, col: t.col };
          } else return l;
        }
      };
    }
    const unary = () => {
      skipNl();
      const t = cur();
      if (t.k === 'op' && t.v === '-') { p++; return { t: 'neg', e: unary(), line: t.line, col: t.col }; }
      if (t.k === 'op' && t.v === '+') { p++; return unary(); }
      if ((t.k === 'op' && t.v === '!') || (t.k === 'kw' && t.v === 'not')) { p++; return { t: 'not', e: unary(), line: t.line, col: t.col }; }
      return primary();
    };
    const mul = binSame(unary, ['*', '/', '%']);
    const add = binSame(mul, ['+', '-']);
    const cmp = binSame(add, ['==', '!=', '<', '<=', '>', '>=']);
    const andE = binSame(cmp, ['&&', 'and']);
    const orExpr = binSame(andE, ['||', 'or']);
    void bin;

    function primary() {
      skipNl();
      const t = cur();
      const at = { line: t.line, col: t.col };
      if (t.k === 'num') { p++; return { t: 'num', v: t.v, ...at }; }
      if (t.k === 'str') { p++; return { t: 'str', v: t.v, ...at }; }
      if (t.k === 'op' && t.v === '(') { p++; const e = expr(); expect(')'); return e; }
      if (t.k === 'id') {
        p++;
        if (isOpRaw('(')) {
          p++;
          const args = [];
          if (!accept(')')) {
            do { args.push(expr()); } while (accept(','));
            expect(')', '")" to close the block\'s brackets');
          }
          return { t: 'call', name: t.v, args, ...at };
        }
        return { t: 'name', name: t.v, ...at };
      }
      throw new GErr(`expected a value but found ${show(t)}`, t.line, t.col);
    }

    const prog = [];
    for (;;) {
      skipNl();
      if (cur().k === 'eof') break;
      if (accept(';')) continue;
      prog.push(statement(true));
    }
    return prog;
  }

  // ------------------------------------------------------------ helpers
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1));
    }
    return d[a.length][b.length];
  }
  function suggest(name, list) {
    let best = null, bd = 99;
    for (const n of list) { const d = lev(name, n); if (d < bd) { bd = d; best = n; } }
    return best && bd <= Math.max(2, Math.floor(name.length / 3)) ? best : null;
  }

  // ------------------------------------------------------------ code generator
  function generate(prog) {
    const code = [];
    const strings = [];
    const strIdx = new Map();
    const globals = new Map();
    const funcs = new Map();
    const events = [];
    const fixCalls = [];

    const str = s => {
      if (!strIdx.has(s)) {
        if (strings.length >= 255) throw new GErr('too many different texts (255 max)', 0, 0);
        const bytes = utf8(s);
        if (bytes.length > 255) throw new GErr('text is too long', 0, 0);
        strIdx.set(s, strings.length); strings.push(s);
      }
      return strIdx.get(s);
    };
    const global = (n, at) => {
      if (!globals.has(n)) {
        if (globals.size >= 128) throw new GErr('too many variables (128 max)', at.line, at.col);
        globals.set(n, globals.size);
      }
      return globals.get(n);
    };
    const emit = (...b) => { for (const x of b) code.push(x & 255); };
    const emit16 = v => { emit(v & 255, (v >> 8) & 255); };
    const here = () => code.length;
    const patch = (at, v) => { code[at] = v & 255; code[at + 1] = (v >> 8) & 255; };
    const jump = op => { emit(op); const a = here(); emit16(0); return a; };
    const pushNum = v => {
      const f = new Float32Array([v]);
      const b = new Uint8Array(f.buffer);
      emit(OP.PUSHN, b[0], b[1], b[2], b[3]);
    };

    // collect functions + globals (top-level var and names assigned outside any function scope)
    for (const s of prog) {
      if (s.t === 'func') {
        if (funcs.has(s.name)) throw new GErr(`there are two functions called "${s.name}"`, s.line, s.col);
        if (BUILTINS[s.name] || ALIASES[s.name]) throw new GErr(`"${s.name}" is already a block name, pick another name`, s.line, s.col);
        funcs.set(s.name, { params: s.params, addr: -1, node: s });
      }
      if (s.t === 'var') s.decls.forEach(d => checkName(d.name, d) || global(d.name, d));
    }
    function checkName(n, at) {
      if (CONSTS[n] !== undefined) throw new GErr(`"${n}" is a fixed value, it can't be a variable`, at.line, at.col);
      if (BUILTINS[n]) throw new GErr(`"${n}" is a block name, pick another variable name`, at.line, at.col);
      return false;
    }
    // names assigned anywhere without var (and not a local of a function) become globals
    function scanAssign(list, locals) {
      for (const s of list || []) {
        if (!s) continue;
        if (s.t === 'var' && locals) s.decls.forEach(d => locals.add(d.name));
        if ((s.t === 'assign') && !(locals && locals.has(s.name)) && !globals.has(s.name)) { checkName(s.name, s); global(s.name, s); }
        if (s.t === 'forto' && !(locals && locals.has(s.name))) { if (locals) locals.add(s.name); else global(s.name, s); }
        if (s.t === 'for') { scanAssign([s.init], locals); scanAssign([s.step], locals); }
        ['then', 'els', 'body'].forEach(k => s[k] && scanAssign(s[k], locals));
      }
    }
    for (const s of prog) {
      if (s.t === 'func') scanAssign(s.body, new Set(s.params));
      else if (s.t === 'event') scanAssign(s.body, new Set());
      else scanAssign([s], null);
    }

    // a scope = one function or one event handler; locals live on the thread stack
    function makeScope(params, isFunc, topStart) {
      return { locals: new Map(params.map((p, i) => [p, i])), n: params.length, isFunc, topStart, loops: [] };
    }
    let sc = null;
    const local = (n) => {
      if (sc.locals.size >= 40) throw new GErr('too many variables in one block (40 max)', 0, 0);
      sc.locals.set(n, sc.n); return sc.n++;
    };
    const hidden = () => local('$' + sc.n);

    function load(n, at) {
      if (sc.locals.has(n)) { emit(OP.LOADL, sc.locals.get(n)); return; }
      if (globals.has(n)) { emit(OP.LOADG, globals.get(n)); return; }
      if (CONSTS[n] !== undefined) { pushNum(CONSTS[n]); return; }
      if (BUILTINS[n] || funcs.has(n)) throw new GErr(`"${n}" is a block - add brackets: ${n}()`, at.line, at.col);
      const s = suggest(n, [...sc.locals.keys(), ...globals.keys()].filter(x => x[0] !== '$'));
      throw new GErr(`I don't know "${n}" yet - give it a value first (var ${n} = 0)` + (s ? `. Did you mean "${s}"?` : ''), at.line, at.col);
    }
    function store(n, at) {
      if (sc.locals.has(n)) { emit(OP.STOREL, sc.locals.get(n)); return; }
      if (globals.has(n)) { emit(OP.STOREG, globals.get(n)); return; }
      throw new GErr(`can't change "${n}"`, at.line, at.col);
    }

    function expr(e) {
      switch (e.t) {
        case 'num': pushNum(e.v); return;
        case 'str': emit(OP.PUSHS, str(e.v)); return;
        case 'name': load(e.name, e); return;
        case 'neg': expr(e.e); emit(OP.NEG); return;
        case 'not': expr(e.e); emit(OP.NOT); return;
        case 'bin': {
          if (e.op === '&&' || e.op === 'and' || e.op === '||' || e.op === 'or') {
            expr(e.l); emit(OP.DUP);
            const j = jump(e.op === '&&' || e.op === 'and' ? OP.JZ : OP.JNZ);
            emit(OP.POP); expr(e.r); patch(j, here()); return;
          }
          expr(e.l); expr(e.r);
          emit({ '+': OP.ADD, '-': OP.SUB, '*': OP.MUL, '/': OP.DIV, '%': OP.MOD, '==': OP.EQ, '!=': OP.NE, '<': OP.LT, '<=': OP.LE, '>': OP.GT, '>=': OP.GE }[e.op]);
          return;
        }
        case 'call': return call(e);
      }
      throw new GErr('unknown expression', e.line, e.col);
    }
    function call(e) {
      let name = e.name;
      if (funcs.has(name)) {
        const f = funcs.get(name);
        if (e.args.length !== f.params.length) throw new GErr(`"${name}" needs ${f.params.length} value(s), you gave ${e.args.length}`, e.line, e.col);
        e.args.forEach(expr);
        emit(OP.CALL); fixCalls.push({ at: here(), name }); emit16(0); emit(e.args.length);
        return;
      }
      if (!BUILTINS[name] && ALIASES[name]) name = ALIASES[name];
      const b = BUILTINS[name];
      if (!b) {
        const s = suggest(name, [...Object.keys(BUILTINS), ...funcs.keys()]);
        throw new GErr(`I don't know the block "${e.name}"` + (s ? `. Did you mean "${s}"?` : ''), e.line, e.col);
      }
      if (e.args.length < b[1] || e.args.length > b[2]) {
        const need = b[1] === b[2] ? `${b[1]}` : `${b[1]} to ${b[2]}`;
        throw new GErr(`"${name}" needs ${need} value(s), you gave ${e.args.length}.  ${b[3]}`, e.line, e.col);
      }
      e.args.forEach(expr);
      emit(OP.BI, b[0], e.args.length);
    }

    function stmts(list) { list.forEach(stmt); }
    function loop(fnBody, contTarget) {
      const L = { breaks: [], conts: [] };
      sc.loops.push(L);
      fnBody();
      sc.loops.pop();
      return L;
    }
    function stmt(s) {
      switch (s.t) {
        case 'var':
          for (const d of s.decls) {
            const top = sc.topStart && !sc.inBlock;
            if (!top && !sc.locals.has(d.name)) { checkName(d.name, d); local(d.name); }
            if (d.init) { expr(d.init); store(d.name, d); }
            else if (!top) { pushNum(0); store(d.name, d); }
          }
          return;
        case 'assign': {
          if (s.op === '=') expr(s.value);
          else { load(s.name, s); expr(s.value); emit({ '+=': OP.ADD, '-=': OP.SUB, '*=': OP.MUL, '/=': OP.DIV, '%=': OP.MOD }[s.op]); }
          store(s.name, s); return;
        }
        case 'expr': expr(s.e); emit(OP.POP); return;
        case 'if': {
          expr(s.cond);
          const jz = jump(OP.JZ);
          inner(s.then);
          if (s.els) { const j = jump(OP.JMP); patch(jz, here()); inner(s.els); patch(j, here()); }
          else patch(jz, here());
          return;
        }
        case 'while': {
          const top = here();
          expr(s.cond);
          const jz = jump(OP.JZ);
          const L = loop(() => inner(s.body));
          emit(OP.YIELD);
          emit(OP.JMP); emit16(top);
          patch(jz, here());
          L.breaks.forEach(a => patch(a, here())); L.conts.forEach(a => patch(a, top));
          return;
        }
        case 'forever': {
          const top = here();
          const L = loop(() => inner(s.body));
          emit(OP.YIELD);
          emit(OP.JMP); emit16(top);
          L.breaks.forEach(a => patch(a, here())); L.conts.forEach(a => patch(a, top));
          return;
        }
        case 'repeat': {
          const c = hidden();
          expr(s.count); emit(OP.STOREL, c);
          const top = here();
          emit(OP.LOADL, c); pushNum(0); emit(OP.GT);
          const jz = jump(OP.JZ);
          const L = loop(() => inner(s.body));
          const cont = here();
          emit(OP.LOADL, c); pushNum(1); emit(OP.SUB); emit(OP.STOREL, c);
          emit(OP.YIELD);
          emit(OP.JMP); emit16(top);
          patch(jz, here());
          L.breaks.forEach(a => patch(a, here())); L.conts.forEach(a => patch(a, cont));
          return;
        }
        case 'forto': {      // for i = a to b  (counts up, or down if b < a)
          if (!sc.locals.has(s.name) && !globals.has(s.name)) local(s.name);
          const end = hidden(), stp = hidden();
          expr(s.from); store(s.name, s);
          expr(s.to); emit(OP.STOREL, end);
          // step = 1 if to >= from else -1
          load(s.name, s); emit(OP.LOADL, end); emit(OP.LE);
          pushNum(2); emit(OP.MUL); pushNum(1); emit(OP.SUB); emit(OP.STOREL, stp);
          const top = here();
          // keep going while (i - end) * step <= 0
          load(s.name, s); emit(OP.LOADL, end); emit(OP.SUB); emit(OP.LOADL, stp); emit(OP.MUL); pushNum(0); emit(OP.LE);
          const jz = jump(OP.JZ);
          const L = loop(() => inner(s.body));
          const cont = here();
          load(s.name, s); emit(OP.LOADL, stp); emit(OP.ADD); store(s.name, s);
          emit(OP.YIELD);
          emit(OP.JMP); emit16(top);
          patch(jz, here());
          L.breaks.forEach(a => patch(a, here())); L.conts.forEach(a => patch(a, cont));
          return;
        }
        case 'for': {
          const was = sc.inBlock; sc.inBlock = true;
          if (s.init) stmt(s.init);
          const top = here();
          let jz = -1;
          if (s.cond) { expr(s.cond); jz = jump(OP.JZ); }
          const L = loop(() => inner(s.body));
          const cont = here();
          if (s.step) stmt(s.step);
          emit(OP.YIELD);
          emit(OP.JMP); emit16(top);
          if (jz >= 0) patch(jz, here());
          L.breaks.forEach(a => patch(a, here())); L.conts.forEach(a => patch(a, cont));
          sc.inBlock = was;
          return;
        }
        case 'break': case 'continue': {
          const L = sc.loops[sc.loops.length - 1];
          if (!L) throw new GErr(`"${s.t}" only works inside a loop`, s.line, s.col);
          (s.t === 'break' ? L.breaks : L.conts).push(jump(OP.JMP));
          return;
        }
        case 'return':
          if (sc.isFunc) { if (s.value) { expr(s.value); emit(OP.RETV); } else emit(OP.RET); }
          else { if (s.value) throw new GErr('only functions can return a value', s.line, s.col); emit(OP.END); }
          return;
        case 'func': case 'event':
          throw new GErr('functions and "when" blocks must be at the top of the program', s.line, s.col);
      }
      throw new GErr('unknown statement', s.line, s.col);
    }
    function inner(list) { const was = sc.inBlock; sc.inBlock = true; stmts(list); sc.inBlock = was; }

    // emit one handler/function body; ENTER reserves its locals (patched once the count is known)
    function emitBody(list, scope, endOp) {
      sc = scope;
      emit(OP.ENTER); const enterAt = here(); emit(0);
      stmts(list);
      emit(endOp);
      code[enterAt] = sc.n - (scope.isFunc ? scope.nParams : 0);
    }

    // start handler = all top-level statements (in order) + every "when start"
    const topStmts = prog.filter(s => s.t !== 'func' && s.t !== 'event');
    const startEvents = prog.filter(s => s.t === 'event' && s.type === 'start');
    if (topStmts.length || startEvents.length) {
      const addr = here();
      const scope = makeScope([], false, true);
      sc = scope;
      emit(OP.ENTER); const enterAt = here(); emit(0);
      stmts(topStmts);
      for (const ev of startEvents) inner(ev.body);
      emit(OP.END);
      code[enterAt] = sc.n;
      events.push({ type: EV.start, param: 0, addr });
    }
    const seen = new Set();
    for (const ev of prog.filter(s => s.t === 'event' && s.type !== 'start')) {
      const key = ev.type + ':' + ev.param;
      if (seen.has(key) && ev.type !== 'every') throw new GErr(`there are two "when ${ev.type} ${JSON.stringify(ev.param)}" blocks - put them together in one`, ev.line, ev.col);
      seen.add(key);
      const addr = here();
      emitBody(ev.body, makeScope([], false, false), OP.END);
      events.push({ type: EV[ev.type], param: ev.type === 'message' ? str(ev.param) : ev.param, addr });
    }
    for (const [name, f] of funcs) {
      f.addr = here();
      const scope = makeScope(f.node.params, true, false);
      scope.nParams = f.node.params.length;
      emitBody(f.node.body, scope, OP.RET);
    }
    for (const fc of fixCalls) patch(fc.at, funcs.get(fc.name).addr);
    if (events.length > 32) throw new GErr('too many "when" blocks (32 max)', 0, 0);
    if (code.length > 9000) throw new GErr('the program is too big for the board (make it shorter, or use functions)', 0, 0);
    if (!events.length) throw new GErr('the program has nothing to run - add some blocks or a "when" block', 1, 1);

    // ---- pack
    const out = [0x47, 0x50, VERSION, globals.size, strings.length, events.length, code.length & 255, code.length >> 8];
    for (const s of strings) { const b = utf8(s); out.push(b.length, ...b); }
    for (const e of events) out.push(e.type, e.param & 255, (e.param >> 8) & 255, e.addr & 255, e.addr >> 8);
    out.push(...code);
    if (out.length > 10000) throw new GErr('the program is too big for the board (too much text?)', 0, 0);
    return {
      bytes: new Uint8Array(out),
      info: { size: out.length, code: code.length, globals: [...globals.keys()], strings: strings.length, events: events.length, functions: [...funcs.keys()] },
      strings, events,
    };
  }

  function utf8(s) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(s));
    return Array.from(Buffer.from(s, 'utf8'));
  }

  function compile(src) {
    try {
      const ast = parse(tokenize(String(src || '')));
      const r = generate(ast);
      return { ok: true, bytes: r.bytes, info: r.info, errors: [] };
    } catch (e) {
      if (e instanceof GErr) {
        const line = e.line || 1;
        return { ok: false, errors: [{ line, col: e.col || 1, message: e.message }], error: `Line ${line}: ${e.message}` };
      }
      return { ok: false, errors: [{ line: 1, col: 1, message: 'compiler error: ' + e.message }], error: 'compiler error: ' + e.message };
    }
  }

  // ------------------------------------------------------------ disassembler (for tests / the app's "show bytecode")
  function disasm(bytes) {
    const b = bytes;
    if (b[0] !== 0x47 || b[1] !== 0x50) return 'not a G-PPG program';
    const nG = b[3], nS = b[4], nE = b[5], len = b[6] | (b[7] << 8);
    let p = 8;
    const strs = [];
    for (let i = 0; i < nS; i++) { const l = b[p++]; strs.push(new TextDecoder().decode(b.slice(p, p + l))); p += l; }
    const lines = [`globals ${nG}, strings ${nS}, events ${nE}, code ${len}`];
    for (let i = 0; i < nE; i++) {
      const t = b[p], prm = b[p + 1] | (b[p + 2] << 8), a = b[p + 3] | (b[p + 4] << 8); p += 5;
      lines.push(`event ${Object.keys(EV)[t]} ${t === 3 ? JSON.stringify(strs[prm]) : prm} -> ${a}`);
    }
    const names = Object.fromEntries(Object.entries(OP).map(([k, v]) => [v, k]));
    const bnames = Object.fromEntries(Object.entries(BUILTINS).map(([k, v]) => [v[0], k]));
    const c = b.slice(p);
    let i = 0;
    while (i < c.length) {
      const op = c[i], at = i++;
      let arg = '';
      switch (op) {
        case OP.PUSHN: arg = new Float32Array(new Uint8Array(c.slice(i, i + 4)).buffer)[0]; i += 4; break;
        case OP.PUSHS: arg = JSON.stringify(strs[c[i++]]); break;
        case OP.LOADG: case OP.STOREG: case OP.LOADL: case OP.STOREL: case OP.ENTER: arg = c[i++]; break;
        case OP.JMP: case OP.JZ: case OP.JNZ: arg = c[i] | (c[i + 1] << 8); i += 2; break;
        case OP.CALL: arg = (c[i] | (c[i + 1] << 8)) + ' n=' + c[i + 2]; i += 3; break;
        case OP.BI: arg = bnames[c[i]] + ' n=' + c[i + 1]; i += 2; break;
      }
      lines.push(`${String(at).padStart(4)}  ${names[op] || '??' + op}${arg !== '' ? ' ' + arg : ''}`);
    }
    return lines.join('\n');
  }

  // ------------------------------------------------------------ language guide (also given to the AI coder)
  const REFERENCE = [
    'G-Script (for the GBro S3 board). JavaScript-like. One statement per line.',
    'Board: lights 1,2,3 (pins 10,11,12), buzzer (pin 14), light sensor LDR (pin 13), touch pads 1,2,3 (pins 1,2,3).',
    'Variables: var x = 5   x = x + 1   x += 2   x++    Text in quotes: "hello". + joins text: "Score " + s',
    'Decisions: if x > 5 { ... } else if x == 2 { ... } else { ... }   (and / or / not, or && || !)',
    'Loops: repeat 10 { }   forever { }   while x < 10 { }   for i = 1 to 10 { }   for (var i = 0; i < 5; i++) { }   break  continue',
    'Functions (top level): function blink(n) { repeat n { light(1, 100) wait(200) light(1, 0) wait(200) } }   return value',
    'Events (top level): when start { }   when touch 1 { }   when release 2 { }   when message "go" { }   every 1000 { }',
    'Top-level lines run at start. Each event runs in parallel with the others; wait() only pauses that one.',
    'Blocks:',
    ...Object.entries(BUILTINS).map(([, v]) => '  ' + v[3]),
    'Constants: true false HIGH LOW ON OFF PI.   Comments: // like this',
    'Header pins you may use: 4 5 6 7 15 16 17 18 21 38 39 40 41 42.',
  ].join('\n');

  const EXAMPLES = {
    'Blink': 'forever {\n  light(1, 100)\n  wait(500)\n  light(1, 0)\n  wait(500)\n}\n',
    'Touch lights': 'when touch 1 {\n  color("red")\n  beep()\n}\nwhen touch 2 {\n  color("green")\n  beep()\n}\nwhen touch 3 {\n  color("blue")\n  beep()\n}\n',
    'Night lamp': 'every 300 {\n  if ldr() < 30 {\n    rgb(255, 200, 120)\n  } else {\n    lightsOff()\n  }\n}\n',
    'Counter': 'var count = 0\nscreen("Touch pad 1")\nwhen touch 1 {\n  count++\n  screen(count)\n  tone(400 + count * 20, 80)\n}\nwhen touch 3 {\n  count = 0\n  screen("reset")\n}\n',
    'Traffic light': 'forever {\n  color("red")\n  wait(3000)\n  color("yellow")\n  wait(1000)\n  color("green")\n  wait(3000)\n}\n',
    'Music': 'function play(n, ms) {\n  note(n, ms)\n  wait(40)\n}\nwhen touch 1 {\n  play("C4", 300)\n  play("E4", 300)\n  play("G4", 300)\n  play("C5", 600)\n}\n',
    'Light meter': 'every 500 {\n  var level = ldr()\n  print("light", level)\n  light(1, level)\n  light(2, 100 - level)\n}\n',
    'Reaction game': 'var start = 0\nwhen start {\n  screen("Wait for green...")\n  wait(random(1500, 4000))\n  color("green")\n  start = millis()\n}\nwhen touch 1 {\n  if start > 0 {\n    var t = millis() - start\n    screen(t + " ms")\n    say("Your time is " + t + " milliseconds")\n    start = 0\n    lightsOff()\n  }\n}\n',
    'Talk to AI': 'when touch 1 {\n  color("purple")\n  var a = ask("Tell me a fun science fact in one sentence")\n  screen(a)\n  say(a)\n  lightsOff()\n}\n',
    'Board to board': '// Run this on two boards in the same group\nwhen touch 1 {\n  send("hello", 1)\n}\nwhen message "hello" {\n  color("cyan")\n  beep()\n  wait(500)\n  lightsOff()\n}\n',
  };

  return { compile, disasm, tokenize, parse, REFERENCE, EXAMPLES, BUILTINS, OP, EV, VERSION };
});
