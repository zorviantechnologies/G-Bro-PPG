// Test Database & AI Module
const { db, getSetting, setSetting, saveProgram, listPrograms, deleteProgram, saveScore, getScores } = require('../server/db');
const { handleAiRequest, extractCode } = require('../server/ai');
const assert = require('node:assert');

console.log('Testing Database and AI Features...');

// 1. Settings
setSetting('test_key', 'test_value');
assert.strictEqual(getSetting('test_key'), 'test_value', 'Setting value mismatch');
console.log('✓ Settings get/set verified');

// 2. Programs
const p = saveProgram({ name: 'My Blinker', kind: 'code', src: 'light(1, 100)' });
assert.ok(p.id, 'Program should have an ID');
const progs = listPrograms();
assert.ok(progs.some(x => x.name === 'My Blinker'), 'Saved program not found in list');
console.log('✓ Program save/list verified');

deleteProgram(p.id);
const progsAfter = listPrograms();
assert.ok(!progsAfter.some(x => x.name === 'My Blinker'), 'Deleted program still in list');
console.log('✓ Program deletion verified');

// 3. Game scores (clean test game first)
const testGame = 'flappy_test_' + Date.now();
saveScore(testGame, 45);
assert.strictEqual(getScores()[testGame], 45, 'Score should be 45');
saveScore(testGame, 30); // Lower score should not overwrite
assert.strictEqual(getScores()[testGame], 45, 'Lower score should not overwrite');
saveScore(testGame, 50); // Higher score should overwrite
assert.strictEqual(getScores()[testGame], 50, 'Higher score should overwrite');
db.exec(`DELETE FROM game_scores WHERE game = '${testGame}'`);
console.log('✓ High scores persistence verified');

// 4. AI Request Simulation Fallback
(async () => {
  const askRes = await handleAiRequest({ mode: 'ask', prompt: 'Is the sky blue?' });
  assert.ok(askRes.ok, 'Ask request failed');
  assert.ok(askRes.text, 'Ask response empty');
  console.log('✓ AI ask mode response:', askRes.text);

  const codeRes = await handleAiRequest({ mode: 'code', prompt: 'Make a program that blinks the light' });
  assert.ok(codeRes.ok, 'Code request failed');
  assert.ok(codeRes.code.includes('light'), 'Generated code should contain light()');
  console.log('✓ AI code mode generated:\n', codeRes.code);

  const chatRes = await handleAiRequest({ mode: 'chat', prompt: 'How does a transistor work?' });
  assert.ok(chatRes.ok, 'Chat request failed');
  assert.ok(chatRes.text.length > 10, 'Chat response too short');
  console.log('✓ AI chat mode response preview:', chatRes.text.slice(0, 80) + '...');

  console.log('\nAll Database and AI tests passed successfully!');
})();
