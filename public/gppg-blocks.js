// G-Bro PPG block coding: Blockly blocks for the GBro S3 board + a generator that writes G-Script.
// Blockly (Apache-2.0, Google) is loaded only when the Blocks screen opens. Built by Link X Team at Link X Lab.
'use strict';
const PIN_OPTS = [4, 5, 6, 7, 15, 16, 17, 18, 21, 38, 39, 40, 41, 42].map(p => ['IO' + p, String(p)]);
const PAD_OPTS = [['1', '1'], ['2', '2'], ['3', '3']];
const LIGHT_OPTS = [['1 (IO10)', '1'], ['2 (IO11)', '2'], ['3 (IO12)', '3']];
const COLOR_OPTS = ['red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink', 'cyan', 'white'].map(c => [c, c]);
const NOTE_OPTS = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6', 'Sa', 'Re', 'Ga', 'Ma', 'Pa', 'Dha', 'Ni', 'Sa5'].map(n => [n, n]);
const HUE = { ev: '#e8a317', light: '#e5484d', sound: '#d97706', sense: '#0ea5b7', ctrl: '#f59e0b', logic: '#5b8def', math: '#22a06b', text: '#8b5cf6', msg: '#db2777', pin: '#64748b', i2c: '#4f46e5' };

const BLOCKS = [
  // events
  { type: 'g_when_start', message0: 'when program starts %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: HUE.ev, tooltip: 'Runs once when the program starts' },
  { type: 'g_when_touch', message0: 'when pad %1 is touched %2 %3', args0: [{ type: 'field_dropdown', name: 'PAD', options: PAD_OPTS }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: HUE.ev },
  { type: 'g_when_release', message0: 'when pad %1 is let go %2 %3', args0: [{ type: 'field_dropdown', name: 'PAD', options: PAD_OPTS }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: HUE.ev },
  { type: 'g_when_message', message0: 'when message %1 arrives %2 %3', args0: [{ type: 'field_input', name: 'NAME', text: 'go' }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: HUE.ev, tooltip: 'From the app, the camera or other boards (M2M)' },
  { type: 'g_every', message0: 'every %1 ms %2 %3', args0: [{ type: 'field_number', name: 'MS', value: 1000, min: 10, max: 3600000 }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: HUE.ev },
  // lights
  { type: 'g_light', message0: 'light %1 to %2 %%', args0: [{ type: 'field_dropdown', name: 'N', options: LIGHT_OPTS }, { type: 'input_value', name: 'LEVEL', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.light },
  { type: 'g_light_onoff', message0: 'light %1 %2', args0: [{ type: 'field_dropdown', name: 'N', options: LIGHT_OPTS }, { type: 'field_dropdown', name: 'S', options: [['on', '100'], ['off', '0']] }], previousStatement: null, nextStatement: null, colour: HUE.light },
  { type: 'g_color', message0: 'set colour %1', args0: [{ type: 'field_dropdown', name: 'C', options: COLOR_OPTS }], previousStatement: null, nextStatement: null, colour: HUE.light },
  { type: 'g_rgb', message0: 'mix red %1 green %2 blue %3', args0: [{ type: 'input_value', name: 'R', check: 'Number' }, { type: 'input_value', name: 'G', check: 'Number' }, { type: 'input_value', name: 'B', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.light, tooltip: 'Each 0 to 255' },
  { type: 'g_lights_off', message0: 'all lights off', previousStatement: null, nextStatement: null, colour: HUE.light },
  { type: 'g_effect', message0: 'light effect %1 speed %2 ms', args0: [{ type: 'field_dropdown', name: 'FX', options: [['rainbow', 'rainbow'], ['pulse', 'pulse'], ['blink', 'blink'], ['off', 'off']] }, { type: 'field_number', name: 'MS', value: 1000, min: 100, max: 20000 }], previousStatement: null, nextStatement: null, colour: HUE.light },
  // sound
  { type: 'g_beep', message0: 'beep', previousStatement: null, nextStatement: null, colour: HUE.sound },
  { type: 'g_tone', message0: 'play %1 Hz for %2 ms', args0: [{ type: 'input_value', name: 'HZ', check: 'Number' }, { type: 'input_value', name: 'MS', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.sound },
  { type: 'g_note', message0: 'play note %1 for %2 ms', args0: [{ type: 'field_dropdown', name: 'NOTE', options: NOTE_OPTS }, { type: 'field_number', name: 'MS', value: 300, min: 10, max: 10000 }], previousStatement: null, nextStatement: null, colour: HUE.sound },
  { type: 'g_buzzer', message0: 'buzzer %1', args0: [{ type: 'field_dropdown', name: 'S', options: [['on', '1'], ['off', '0']] }], previousStatement: null, nextStatement: null, colour: HUE.sound },
  { type: 'g_stop_sound', message0: 'stop sound', previousStatement: null, nextStatement: null, colour: HUE.sound },
  // sensors
  { type: 'g_ldr', message0: 'light level', output: 'Number', colour: HUE.sense, tooltip: '0 = dark, 100 = bright (pin 13)' },
  { type: 'g_touched', message0: 'pad %1 touched?', args0: [{ type: 'field_dropdown', name: 'PAD', options: PAD_OPTS }], output: 'Boolean', colour: HUE.sense },
  { type: 'g_touch_value', message0: 'pad %1 raw value', args0: [{ type: 'field_dropdown', name: 'PAD', options: PAD_OPTS }], output: 'Number', colour: HUE.sense },
  { type: 'g_timer', message0: 'timer (seconds)', output: 'Number', colour: HUE.sense },
  { type: 'g_reset_timer', message0: 'reset timer', previousStatement: null, nextStatement: null, colour: HUE.sense },
  { type: 'g_millis', message0: 'milliseconds since start', output: 'Number', colour: HUE.sense },
  // control
  { type: 'g_wait', message0: 'wait %1 ms', args0: [{ type: 'input_value', name: 'MS', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.ctrl },
  { type: 'g_forever', message0: 'forever %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], previousStatement: null, colour: HUE.ctrl },
  // math
  { type: 'g_arith', message0: '%1 %2 %3', args0: [{ type: 'input_value', name: 'A' }, { type: 'field_dropdown', name: 'OP', options: [['+', '+'], ['−', '-'], ['×', '*'], ['÷', '/'], ['mod', '%']] }, { type: 'input_value', name: 'B' }], inputsInline: true, output: 'Number', colour: HUE.math },
  { type: 'g_random', message0: 'random %1 to %2', args0: [{ type: 'input_value', name: 'A', check: 'Number' }, { type: 'input_value', name: 'B', check: 'Number' }], inputsInline: true, output: 'Number', colour: HUE.math },
  { type: 'g_mathfn', message0: '%1 of %2', args0: [{ type: 'field_dropdown', name: 'F', options: [['round', 'round'], ['abs', 'abs'], ['square root', 'sqrt'], ['floor', 'floor'], ['sin', 'sin'], ['cos', 'cos']] }, { type: 'input_value', name: 'X', check: 'Number' }], inputsInline: true, output: 'Number', colour: HUE.math },
  { type: 'g_minmax', message0: '%1 of %2 and %3', args0: [{ type: 'field_dropdown', name: 'F', options: [['min', 'min'], ['max', 'max']] }, { type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }], inputsInline: true, output: 'Number', colour: HUE.math },
  { type: 'g_map', message0: 'map %1 from %2 – %3 to %4 – %5', args0: [{ type: 'input_value', name: 'X' }, { type: 'input_value', name: 'A' }, { type: 'input_value', name: 'B' }, { type: 'input_value', name: 'C' }, { type: 'input_value', name: 'D' }], inputsInline: true, output: 'Number', colour: HUE.math },
  // text + phone
  { type: 'g_print', message0: 'print %1', args0: [{ type: 'input_value', name: 'V' }], previousStatement: null, nextStatement: null, colour: HUE.text },
  { type: 'g_screen', message0: 'show on phone screen %1', args0: [{ type: 'input_value', name: 'V' }], previousStatement: null, nextStatement: null, colour: HUE.text },
  { type: 'g_say', message0: 'phone says %1', args0: [{ type: 'input_value', name: 'V' }], previousStatement: null, nextStatement: null, colour: HUE.text },
  { type: 'g_ask', message0: 'ask AI %1', args0: [{ type: 'input_value', name: 'V' }], output: null, colour: HUE.text, tooltip: 'The phone asks the AI and gives back the answer' },
  { type: 'g_score', message0: 'show score %1', args0: [{ type: 'input_value', name: 'V', check: 'Number' }], previousStatement: null, nextStatement: null, colour: HUE.text },
  { type: 'g_vibrate', message0: 'phone vibrates %1 ms', args0: [{ type: 'field_number', name: 'MS', value: 200, min: 10, max: 2000 }], previousStatement: null, nextStatement: null, colour: HUE.text },
  // messages (M2M)
  { type: 'g_send', message0: 'send message %1 value %2', args0: [{ type: 'field_input', name: 'NAME', text: 'hello' }, { type: 'input_value', name: 'V' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.msg, tooltip: 'To other boards in my group, and the app' },
  { type: 'g_msg', message0: 'message value', output: null, colour: HUE.msg },
  // pins
  { type: 'g_dwrite', message0: 'pin %1 set %2', args0: [{ type: 'field_dropdown', name: 'P', options: PIN_OPTS }, { type: 'field_dropdown', name: 'S', options: [['HIGH', '1'], ['LOW', '0']] }], previousStatement: null, nextStatement: null, colour: HUE.pin },
  { type: 'g_pwm', message0: 'pin %1 power %2 %%', args0: [{ type: 'field_dropdown', name: 'P', options: PIN_OPTS }, { type: 'input_value', name: 'V', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.pin },
  { type: 'g_dread', message0: 'pin %1 is HIGH?', args0: [{ type: 'field_dropdown', name: 'P', options: PIN_OPTS }], output: 'Boolean', colour: HUE.pin },
  { type: 'g_aread', message0: 'analog pin %1', args0: [{ type: 'field_dropdown', name: 'P', options: PIN_OPTS }], output: 'Number', colour: HUE.pin },
  // I2C + OLED
  { type: 'g_oled', message0: 'OLED line %1 show %2', args0: [{ type: 'field_dropdown', name: 'L', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']] }, { type: 'input_value', name: 'V' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.i2c },
  { type: 'g_oled_clear', message0: 'OLED clear', previousStatement: null, nextStatement: null, colour: HUE.i2c },
  { type: 'g_i2c_write', message0: 'I2C write address %1 register %2 value %3', args0: [{ type: 'field_number', name: 'A', value: 104 }, { type: 'field_number', name: 'R', value: 107 }, { type: 'input_value', name: 'V', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.i2c, tooltip: 'Address and register in decimal (0x68 = 104)' },
  { type: 'g_i2c_read', message0: 'I2C read address %1 register %2', args0: [{ type: 'field_number', name: 'A', value: 104 }, { type: 'field_number', name: 'R', value: 117 }], output: 'Number', colour: HUE.i2c },
];

const num = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
const txtS = v => ({ shadow: { type: 'text', fields: { TEXT: v } } });
const TOOLBOX = {
  kind: 'categoryToolbox',
  contents: [
    { kind: 'category', name: 'Events', colour: HUE.ev, contents: ['g_when_start', 'g_when_touch', 'g_when_release', 'g_when_message', 'g_every'].map(t => ({ kind: 'block', type: t })) },
    { kind: 'category', name: 'Lights', colour: HUE.light, contents: [
      { kind: 'block', type: 'g_light_onoff' }, { kind: 'block', type: 'g_light', inputs: { LEVEL: num(100) } }, { kind: 'block', type: 'g_color' },
      { kind: 'block', type: 'g_rgb', inputs: { R: num(255), G: num(100), B: num(0) } }, { kind: 'block', type: 'g_effect' }, { kind: 'block', type: 'g_lights_off' }] },
    { kind: 'category', name: 'Sound', colour: HUE.sound, contents: [
      { kind: 'block', type: 'g_beep' }, { kind: 'block', type: 'g_note' }, { kind: 'block', type: 'g_tone', inputs: { HZ: num(440), MS: num(300) } },
      { kind: 'block', type: 'g_buzzer' }, { kind: 'block', type: 'g_stop_sound' }] },
    { kind: 'category', name: 'Sensors', colour: HUE.sense, contents: ['g_ldr', 'g_touched', 'g_touch_value', 'g_timer', 'g_reset_timer', 'g_millis'].map(t => ({ kind: 'block', type: t })) },
    { kind: 'category', name: 'Control', colour: HUE.ctrl, contents: [
      { kind: 'block', type: 'g_wait', inputs: { MS: num(500) } }, { kind: 'block', type: 'g_forever' },
      { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: num(10) } }, { kind: 'block', type: 'controls_if' },
      { kind: 'block', type: 'controls_if', extraState: { hasElse: true } }, { kind: 'block', type: 'controls_whileUntil' },
      { kind: 'block', type: 'controls_for', inputs: { FROM: num(1), TO: num(10), BY: num(1) } }, { kind: 'block', type: 'controls_flow_statements' }] },
    { kind: 'category', name: 'Logic', colour: HUE.logic, contents: ['logic_compare', 'logic_operation', 'logic_negate', 'logic_boolean'].map(t => ({ kind: 'block', type: t })) },
    { kind: 'category', name: 'Maths', colour: HUE.math, contents: [
      { kind: 'block', type: 'math_number' }, { kind: 'block', type: 'g_arith', inputs: { A: num(1), B: num(1) } }, { kind: 'block', type: 'g_random', inputs: { A: num(1), B: num(6) } },
      { kind: 'block', type: 'g_mathfn', inputs: { X: num(2.5) } }, { kind: 'block', type: 'g_minmax', inputs: { A: num(3), B: num(7) } },
      { kind: 'block', type: 'g_map', inputs: { A: num(0), B: num(100), C: num(0), D: num(255) } }] },
    { kind: 'category', name: 'Text & phone', colour: HUE.text, contents: [
      { kind: 'block', type: 'text' }, { kind: 'block', type: 'text_join' }, { kind: 'block', type: 'text_length', inputs: { VALUE: txtS('abc') } },
      { kind: 'block', type: 'g_print', inputs: { V: txtS('hello') } }, { kind: 'block', type: 'g_screen', inputs: { V: txtS('Hi!') } },
      { kind: 'block', type: 'g_say', inputs: { V: txtS('Hello, I am G-Bro') } }, { kind: 'block', type: 'g_ask', inputs: { V: txtS('Tell me a fun fact') } },
      { kind: 'block', type: 'g_score', inputs: { V: num(10) } }, { kind: 'block', type: 'g_vibrate' }] },
    { kind: 'category', name: 'Messages', colour: HUE.msg, contents: [{ kind: 'block', type: 'g_send', inputs: { V: num(1) } }, { kind: 'block', type: 'g_msg' }, { kind: 'block', type: 'g_when_message' }] },
    { kind: 'category', name: 'Pins', colour: HUE.pin, contents: [{ kind: 'block', type: 'g_dwrite' }, { kind: 'block', type: 'g_pwm', inputs: { V: num(50) } }, { kind: 'block', type: 'g_dread' }, { kind: 'block', type: 'g_aread' }] },
    { kind: 'category', name: 'I2C / OLED', colour: HUE.i2c, contents: [{ kind: 'block', type: 'g_oled', inputs: { V: txtS('Hello') } }, { kind: 'block', type: 'g_oled_clear' }, { kind: 'block', type: 'g_i2c_write', inputs: { V: num(0) } }, { kind: 'block', type: 'g_i2c_read' }] },
    { kind: 'sep' },
    { kind: 'category', name: 'Variables', colour: '#a0522d', custom: 'VARIABLE' },
    { kind: 'category', name: 'Functions', colour: '#9b59b6', custom: 'PROCEDURE' },
  ],
};

const STARTER = {
  blocks: { languageVersion: 0, blocks: [
    { type: 'g_when_start', x: 20, y: 20, inputs: { DO: { block: { type: 'g_screen', inputs: { V: txtS('Touch a pad!') } } } } },
    { type: 'g_when_touch', x: 20, y: 140, fields: { PAD: '1' }, inputs: { DO: { block: { type: 'g_color', fields: { C: 'red' }, next: { block: { type: 'g_beep' } } } } } },
    { type: 'g_when_touch', x: 20, y: 280, fields: { PAD: '2' }, inputs: { DO: { block: { type: 'g_color', fields: { C: 'green' }, next: { block: { type: 'g_note', fields: { NOTE: 'E5', MS: 200 } } } } } } },
  ] },
};

// ----------------------------------------------------------------------------- generator: blocks -> G-Script
const Gen = {
  RESERVED: new Set(['var', 'let', 'const', 'if', 'else', 'while', 'repeat', 'forever', 'break', 'continue', 'function', 'return', 'when', 'on', 'every', 'for', 'and', 'or', 'not', 'to', 'times', 'true', 'false', 'HIGH', 'LOW', 'PI', 'ON', 'OFF', 'start', 'touch', 'release', 'message']),
  id(n) {
    let s = String(n || 'x').replace(/[^A-Za-z0-9_]/g, '_');
    if (/^[0-9]/.test(s)) s = '_' + s;
    if (this.RESERVED.has(s) || (window.GScript && GScript.BUILTINS[s])) s += '_v';
    return s;
  },
  varName(b, f) { const fld = b.getField(f || 'VAR'); return this.id(fld ? fld.getText() : 'x'); },
  workspace(ws) {
    const out = [], events = [], funcs = [], start = [];
    const vars = ws.getAllVariables().map(v => this.id(v.name));
    [...new Set(vars)].forEach(v => out.push(`var ${v} = 0`));
    const tops = ws.getTopBlocks(true).filter(b => b.isEnabled());
    for (const b of tops) {
      switch (b.type) {
        case 'g_when_start': start.push(...this.body(b, 'DO', 0)); break;
        case 'g_when_touch': events.push(`when touch ${b.getFieldValue('PAD')} {`, ...this.body(b, 'DO', 1), '}'); break;
        case 'g_when_release': events.push(`when release ${b.getFieldValue('PAD')} {`, ...this.body(b, 'DO', 1), '}'); break;
        case 'g_when_message': events.push(`when message ${JSON.stringify(String(b.getFieldValue('NAME') || 'go'))} {`, ...this.body(b, 'DO', 1), '}'); break;
        case 'g_every': events.push(`every ${Math.max(10, Math.round(b.getFieldValue('MS')))} {`, ...this.body(b, 'DO', 1), '}'); break;
        case 'procedures_defnoreturn':
        case 'procedures_defreturn': {
          const params = (b.getVars ? b.getVars() : []).map(p => this.id(p));
          funcs.push(`function ${this.id(b.getFieldValue('NAME'))}(${params.join(', ')}) {`, ...this.body(b, 'STACK', 1));
          if (b.type === 'procedures_defreturn') funcs.push(`  return ${this.val(b, 'RETURN', '0')}`);
          funcs.push('}');
          break;
        }
        default:
          if (b.previousConnection || b.nextConnection) start.push(...this.chain(b, 0));     // loose stack: runs at start
      }
    }
    // events with the same pad/name are merged by the user; the compiler reports duplicates
    return [...out, ...start, '', ...events, '', ...funcs].join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  },
  body(b, input, ind) { const t = b.getInputTargetBlock(input); return t ? this.chain(t, ind) : []; },
  chain(b, ind) {
    const lines = [];
    for (; b; b = b.getNextBlock()) if (b.isEnabled()) lines.push(...this.stmt(b, ind));
    return lines;
  },
  val(b, input, def) { const t = b.getInputTargetBlock(input); return t ? this.expr(t) : def; },
  stmt(b, ind) {
    const p = '  '.repeat(ind), L = s => [p + s];
    const v = (n, d) => this.val(b, n, d), f = n => b.getFieldValue(n);
    switch (b.type) {
      case 'g_light': return L(`light(${f('N')}, ${v('LEVEL', '100')})`);
      case 'g_light_onoff': return L(`light(${f('N')}, ${f('S')})`);
      case 'g_color': return L(`color("${f('C')}")`);
      case 'g_rgb': return L(`rgb(${v('R', '0')}, ${v('G', '0')}, ${v('B', '0')})`);
      case 'g_lights_off': return L('lightsOff()');
      case 'g_effect': return L(`effect("${f('FX')}", ${f('MS')})`);
      case 'g_beep': return L('beep()');
      case 'g_tone': return L(`tone(${v('HZ', '440')}, ${v('MS', '300')})`);
      case 'g_note': return L(`note("${f('NOTE')}", ${f('MS')})`);
      case 'g_buzzer': return L(`buzzer(${f('S')})`);
      case 'g_stop_sound': return L('stopSound()');
      case 'g_reset_timer': return L('resetTimer()');
      case 'g_wait': return L(`wait(${v('MS', '500')})`);
      case 'g_forever': return [p + 'forever {', ...this.body(b, 'DO', ind + 1), p + '}'];
      case 'g_print': return L(`print(${v('V', '""')})`);
      case 'g_screen': return L(`screen(${v('V', '""')})`);
      case 'g_say': return L(`say(${v('V', '""')})`);
      case 'g_score': return L(`score(${v('V', '0')})`);
      case 'g_vibrate': return L(`vibrate(${f('MS')})`);
      case 'g_send': return L(`send(${JSON.stringify(String(f('NAME') || 'msg'))}, ${v('V', '1')})`);
      case 'g_dwrite': return L(`digitalWrite(${f('P')}, ${f('S')})`);
      case 'g_pwm': return L(`pwm(${f('P')}, ${v('V', '50')})`);
      case 'g_oled': return L(`oledText(${f('L')}, ${v('V', '""')})`);
      case 'g_oled_clear': return L('oledClear()');
      case 'g_i2c_write': return L(`i2cWrite(${f('A')}, ${f('R')}, ${v('V', '0')})`);
      case 'variables_set': return L(`${this.varName(b)} = ${v('VALUE', '0')}`);
      case 'math_change': return L(`${this.varName(b)} += ${v('DELTA', '1')}`);
      case 'controls_repeat_ext': return [p + `repeat ${v('TIMES', '0')} {`, ...this.body(b, 'DO', ind + 1), p + '}'];
      case 'controls_repeat': return [p + `repeat ${f('TIMES')} {`, ...this.body(b, 'DO', ind + 1), p + '}'];
      case 'controls_whileUntil': {
        const c = v('BOOL', 'false');
        return [p + `while ${f('MODE') === 'UNTIL' ? 'not (' + c + ')' : c} {`, ...this.body(b, 'DO', ind + 1), p + '}'];
      }
      case 'controls_for': {
        const i = this.varName(b), by = v('BY', '1');
        const head = by === '1' ? `for ${i} = ${v('FROM', '1')} to ${v('TO', '10')} {` : `for (${i} = ${v('FROM', '1')}; ${i} <= ${v('TO', '10')}; ${i} += ${by}) {`;
        return [p + head, ...this.body(b, 'DO', ind + 1), p + '}'];
      }
      case 'controls_flow_statements': return L(f('FLOW') === 'CONTINUE' ? 'continue' : 'break');
      case 'controls_if': {
        const out = [];
        for (let n = 0; b.getInput('IF' + n); n++) {
          out.push(p + (n ? '} else if ' : 'if ') + this.val(b, 'IF' + n, 'false') + ' {', ...this.body(b, 'DO' + n, ind + 1));
        }
        if (b.getInput('ELSE')) out.push(p + '} else {', ...this.body(b, 'ELSE', ind + 1));
        out.push(p + '}');
        return out;
      }
      case 'procedures_callnoreturn': return L(this.call(b));
      case 'procedures_ifreturn': {
        const r = b.hasReturnValue_ ? 'return ' + v('VALUE', '0') : 'return';
        return [p + `if ${v('CONDITION', 'false')} {`, p + '  ' + r, p + '}'];
      }
      default:
        if (b.outputConnection) return L(`print(${this.expr(b)})`);
        return L(`// (block "${b.type}" is not supported)`);
    }
  },
  call(b) {
    const n = (b.getVars ? b.getVars() : b.arguments_ || []).length;
    const args = [];
    for (let i = 0; i < n; i++) args.push(this.val(b, 'ARG' + i, '0'));
    return `${this.id(b.getFieldValue('NAME'))}(${args.join(', ')})`;
  },
  expr(b) {
    const v = (n, d) => this.val(b, n, d), f = n => b.getFieldValue(n);
    switch (b.type) {
      case 'math_number': return String(Number(f('NUM')) || 0);
      case 'text': return JSON.stringify(String(f('TEXT') || ''));
      case 'logic_boolean': return f('BOOL') === 'TRUE' ? 'true' : 'false';
      case 'logic_negate': return `not (${v('BOOL', 'false')})`;
      case 'logic_compare': return `(${v('A', '0')} ${{ EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' }[f('OP')]} ${v('B', '0')})`;
      case 'logic_operation': return `(${v('A', 'false')} ${f('OP') === 'AND' ? 'and' : 'or'} ${v('B', 'false')})`;
      case 'g_arith': return `(${v('A', '0')} ${f('OP')} ${v('B', '0')})`;
      case 'g_random': return `random(${v('A', '1')}, ${v('B', '6')})`;
      case 'g_mathfn': return `${f('F')}(${v('X', '0')})`;
      case 'g_minmax': return `${f('F')}(${v('A', '0')}, ${v('B', '0')})`;
      case 'g_map': return `map(${v('X', '0')}, ${v('A', '0')}, ${v('B', '100')}, ${v('C', '0')}, ${v('D', '255')})`;
      case 'g_ldr': return 'ldr()';
      case 'g_touched': return `touch(${f('PAD')})`;
      case 'g_touch_value': return `touchValue(${f('PAD')})`;
      case 'g_timer': return 'timer()';
      case 'g_millis': return 'millis()';
      case 'g_ask': return `ask(${v('V', '""')})`;
      case 'g_msg': return 'msg()';
      case 'g_dread': return `digitalRead(${f('P')})`;
      case 'g_aread': return `analogRead(${f('P')})`;
      case 'g_i2c_read': return `i2cRead(${f('A')}, ${f('R')})`;
      case 'variables_get': return this.varName(b);
      case 'text_join': {
        const parts = [];
        for (let i = 0; b.getInput('ADD' + i); i++) parts.push(v('ADD' + i, '""'));
        return parts.length ? '("" + ' + parts.join(' + ') + ')' : '""';
      }
      case 'text_length': return `len(${v('VALUE', '""')})`;
      case 'procedures_callreturn': return this.call(b);
      default: return '0';
    }
  },
};

// ----------------------------------------------------------------------------- the Blocks screen
const Blocks = {
  ws: null, loading: null, pending: null, saveT: 0,
  load() {
    if (window.Blockly) return Promise.resolve();
    if (this.loading) return this.loading;
    $('bErr').textContent = 'Loading blocks…';
    this.loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = window.location.origin ? '/blockly/blockly.js' : 'blockly/blockly.js';
      s.onload = () => { $('bErr').textContent = ''; res(); };
      s.onerror = () => { $('bErr').textContent = 'Could not load the blocks.'; this.loading = null; rej(new Error('blockly')); };
      document.head.appendChild(s);
    });
    return this.loading;
  },
  async open() {
    try { await this.load(); } catch (e) { return; }
    if (!this.ws) this.inject();
    else Blockly.svgResize(this.ws);
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      this.ws.clear();
      try { Blockly.serialization.workspaces.load(p.blocks, this.ws); } catch (e) { toast('Could not open these blocks'); }
      $('bName').value = p.name;
    }
  },
  inject() {
    Blockly.common.defineBlocksWithJsonArray(BLOCKS);
    const theme = Blockly.Theme.defineTheme('gppg', {
      base: Blockly.Themes.Classic,
      componentStyles: { workspaceBackgroundColour: '#0d1117', toolboxBackgroundColour: '#141a24', toolboxForegroundColour: '#eef2f8', flyoutBackgroundColour: '#1b2230',
        flyoutForegroundColour: '#dde3ee', flyoutOpacity: 0.96, scrollbarColour: '#3a4558', insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.3, cursorColour: '#ffb020' },
      fontStyle: { family: 'system-ui, sans-serif', weight: '600', size: 12 },
    });
    this.ws = Blockly.inject($('blocklyArea'), {
      toolbox: TOOLBOX, renderer: 'zelos', theme, media: '/web/blockly/media/', trashcan: true, sounds: false,
      zoom: { controls: true, wheel: true, startScale: 0.75, maxScale: 2, minScale: 0.35, pinch: true },
      move: { scrollbars: true, drag: true, wheel: false }, grid: { spacing: 24, length: 2, colour: '#1e2633', snap: true },
    });
    const draft = store.get('blocksDraft', null);
    try { Blockly.serialization.workspaces.load(draft || STARTER, this.ws); } catch (e) { Blockly.serialization.workspaces.load(STARTER, this.ws); }
    $('bName').value = store.get('blocksName', 'My blocks');
    this.ws.addChangeListener(e => {
      if (e.isUiEvent) return;
      clearTimeout(this.saveT);
      this.saveT = setTimeout(() => { store.set('blocksDraft', Blockly.serialization.workspaces.save(this.ws)); store.set('blocksName', $('bName').value); }, 400);
      $('bErr').textContent = '';
    });
    window.addEventListener('resize', () => this.ws && Blockly.svgResize(this.ws));
  },
  code() { return Gen.workspace(this.ws); },
  async run() {
    if (!this.ws) return;
    const src = this.code(), r = GScript.compile(src);
    if (!r.ok) { $('bErr').textContent = '❌ ' + r.error.replace(/^Line \d+: /, ''); return; }
    if (await App.upload(r.bytes, $('bName').value || 'My blocks')) App.go('run');
  },
  showCode() { if (this.ws) Code.load(this.code(), ($('bName').value || 'My blocks') + ' (code)'); },
  save() { if (this.ws) Progs.save({ name: $('bName').value || 'My blocks', kind: 'blocks', src: this.code(), blocks: Blockly.serialization.workspaces.save(this.ws) }); },
};
