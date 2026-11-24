// Test Virtual Board & GVM Runtime
const { VirtualBoard } = require('../server/virtual-board');
const GScript = require('../public/gscript.js');
const assert = require('node:assert');

console.log('Testing VirtualBoard and GVM execution...');

const board = new VirtualBoard('TEST-001', 'Test Board');

// 1. Verify board info
const info = board.getInfo();
assert.strictEqual(info.id, 'TEST-001');
assert.strictEqual(info.fw, '1.1');
console.log('✓ Virtual board initialized with ID:', info.id);

// 2. Test hardware commands
(async () => {
  // Light command
  await board.handleCommand({ cmd: 'light', n: 1, level: 85 }, 1);
  assert.strictEqual(board.lights[0], 85, 'Light 1 level should be 85%');
  console.log('✓ Light command tested');

  // RGB command
  await board.handleCommand({ cmd: 'rgb', r: 255, g: 128, b: 64 }, 2);
  assert.deepStrictEqual(board.rgb, [255, 128, 64], 'RGB levels mismatch');
  console.log('✓ RGB command tested');

  // I2C Scan
  const i2cRes = await board.handleCommand({ cmd: 'i2c_scan' }, 3);
  assert.ok(i2cRes.found.includes(0x3C), 'I2C scan should detect OLED at 0x3C');
  console.log('✓ I2C scan tested');

  // OLED text
  await board.handleCommand({ cmd: 'oled_text', line: 1, text: 'Hello G-Bro' }, 4);
  assert.strictEqual(board.oledLines[0], 'Hello G-Bro');
  console.log('✓ OLED text command tested');

  // Touch pad simulation
  await board.handleCommand({ cmd: 'vtouch', pad: 2, down: true }, 5);
  assert.strictEqual(board.touchPads[1], true);
  await board.handleCommand({ cmd: 'vtouch', pad: 2, down: false }, 6);
  assert.strictEqual(board.touchPads[1], false);
  console.log('✓ Virtual touch tested');

  // 3. Test running G-Script bytecode
  const script = `
    var count = 0
    print("Program started")
    screen("G-Bro Ready")
    count = count + 5
    print("Count is", count)
  `;
  const comp = GScript.compile(script);
  assert.ok(comp.ok, 'Compile must succeed');

  let printEvents = [];
  board.addListener(ev => {
    if (ev.ev === 'print') printEvents.push(ev.text);
    if (ev.ev === 'screen') assert.strictEqual(ev.text, 'G-Bro Ready');
  });

  const b64 = Buffer.from(comp.bytes).toString('base64');
  await board.handleCommand({ cmd: 'run', bytes: b64, name: 'test_prog' }, 7);

  // Give GVM runner a short slice
  await new Promise(r => setTimeout(r, 100));

  assert.ok(printEvents.some(t => t.includes('Program started')), 'Print event missing');
  assert.ok(printEvents.some(t => t.includes('Count is 5')), 'Calculation event missing');
  console.log('✓ G-Script bytecode executed in GVM with prints:', printEvents);

  // Stop program
  await board.handleCommand({ cmd: 'stop' }, 8);
  assert.strictEqual(board.program.running, false);
  console.log('✓ Stop program tested');

  clearInterval(board.sensorTimer);
  console.log('\nAll virtual board tests passed successfully!');
})();
