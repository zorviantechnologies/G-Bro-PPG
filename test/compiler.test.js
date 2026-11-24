// Test GScript Compiler and Examples
const GScript = require('../public/gscript.js');
const assert = require('node:assert');

console.log('Testing G-Script compiler version:', GScript.VERSION);

// 1. Verify 47 built-in functions
const builtins = Object.keys(GScript.BUILTINS);
console.log(`Total built-in functions: ${builtins.length}`);
assert.strictEqual(builtins.length, 47, 'Must have exactly 47 built-in functions');

const expectedFuncs = [
  'wait', 'light', 'rgb', 'lightsOff', 'beep', 'tone', 'buzzer', 'touch', 'ldr',
  'random', 'millis', 'print', 'say', 'ask', 'send', 'msg', 'digitalWrite',
  'digitalRead', 'analogRead', 'pwm', 'i2cScan', 'i2cWrite', 'i2cRead', 'oledText',
  'oledClear', 'abs', 'min', 'max', 'round', 'map', 'touchValue', 'color', 'floor',
  'sqrt', 'screen', 'note', 'effect', 'len', 'pinMode', 'stopSound', 'timer',
  'resetTimer', 'num', 'sin', 'cos', 'score', 'vibrate'
];

for (const fn of expectedFuncs) {
  assert.ok(GScript.BUILTINS[fn], `Missing expected built-in: ${fn}`);
}
console.log('✓ All 47 built-in functions verified!');

// 2. Test compiling each of the built-in examples
for (const [name, src] of Object.entries(GScript.EXAMPLES)) {
  const res = GScript.compile(src);
  assert.ok(res.ok, `Compilation failed for example "${name}": ${res.error}`);
  assert.ok(res.bytes instanceof Uint8Array, `Bytecode not generated for "${name}"`);
  assert.strictEqual(res.bytes[0], 0x47, 'Magic byte 0 must be 0x47');
  assert.strictEqual(res.bytes[1], 0x50, 'Magic byte 1 must be 0x50');
  const dis = GScript.disasm(res.bytes);
  console.log(`✓ Example "${name}" compiled successfully (${res.bytes.length} bytes bytecode)`);
}

// 3. Test syntax error handling with line and column reporting
const badCode = 'var x = \nif > 10 { light(1, 100) }';
const errRes = GScript.compile(badCode);
assert.strictEqual(errRes.ok, false, 'Bad syntax must fail compilation');
assert.ok(errRes.errors.length > 0, 'Must report syntax errors');
console.log(`✓ Syntax error correctly caught at line ${errRes.errors[0].line}, col ${errRes.errors[0].col}: ${errRes.errors[0].message}`);

console.log('\nAll compiler tests passed successfully!');
