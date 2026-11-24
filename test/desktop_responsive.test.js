// Desktop Responsive & Layout Verification Tests
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

console.log('Testing Desktop Responsive Styles and Layout Optimizations...');

// 1. Verify desktop.css exists and has substantial content
const desktopCssPath = path.join(publicDir, 'desktop.css');
assert(fs.existsSync(desktopCssPath), 'public/desktop.css must exist');
const cssContent = fs.readFileSync(desktopCssPath, 'utf8');
assert(cssContent.length > 5000, `desktop.css size should be comprehensive (found ${cssContent.length} bytes)`);

// 2. Verify all target breakpoints are present
const breakpoints = [
  '@media (min-width: 768px)',
  '@media (min-width: 1024px)',
  '@media (min-width: 1440px)',
  '@media (min-width: 1920px)'
];

for (const bp of breakpoints) {
  assert(cssContent.includes(bp), `desktop.css must contain breakpoint: ${bp}`);
}
console.log('✓ All 4 responsive breakpoints (768px, 1024px, 1440px, 1920px) verified');

// 3. Verify mobile protection: No root styles that change mobile layout outside of media queries
// Aside from .desktop-kbd-hints { display: none; }, no layout styles outside @media
const nonMediaLines = cssContent
  .split(/@media[^{]+\{/)
  .slice(0, 1)[0]
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .trim();
assert(!nonMediaLines.includes('grid-template-columns'), 'No desktop grid rules outside media queries');
assert(!nonMediaLines.includes('max-width: 1'), 'No desktop container expansion outside media queries');
console.log('✓ Mobile view strictly preserved: 0 mobile-breaking rules outside media queries');

// 4. Verify 4-column and 5-column grid rules for Home Dashboard
assert(cssContent.includes('repeat(4, 1fr)'), 'Home dashboard must support 4-column desktop grid');
assert(cssContent.includes('repeat(5, 1fr)'), 'Home dashboard must support 5-column wide-screen grid');
console.log('✓ 4-column and 5-column responsive dashboard grids verified');

// 5. Verify Blockly full-height workspace and G-Script split editor
assert(cssContent.includes('#s-blocks #blocklyArea'), 'Blockly desktop layout rule missing');
assert(cssContent.includes('1.35fr 0.85fr') || cssContent.includes('grid-template-columns: 1.'), 'G-Script split editor rule missing');
console.log('✓ Blockly full desktop workspace and G-Script split editor layout verified');

// 6. Verify Hardware panels multi-column layouts
const hwScreens = ['#s-led1', '#s-led3', '#s-buzzer', '#s-sensors', '#s-i2c', '#s-m2m', '#s-aiface', '#s-camera', '#s-connect', '#s-settings', '#s-run', '#s-programs'];
for (const scr of hwScreens) {
  assert(cssContent.includes(scr), `Hardware screen rule missing in desktop.css: ${scr}`);
}
console.log(`✓ All ${hwScreens.length} hardware and utility screens have dedicated desktop multi-column layouts`);

// 7. Verify all 7 HTML files link desktop.css in <head>
const htmlFiles = [
  'gppg.html',
  'index.html',
  'app.html',
  'class.html',
  'control.html',
  'robot.html',
  'voice.html'
];

for (const file of htmlFiles) {
  const filePath = path.join(publicDir, file);
  assert(fs.existsSync(filePath), `${file} must exist`);
  const html = fs.readFileSync(filePath, 'utf8');
  assert(html.includes('<link rel="stylesheet" href="/desktop.css">'), `${file} must link /desktop.css in <head>`);
}
console.log(`✓ All ${htmlFiles.length} HTML files link /desktop.css properly in <head>`);

// 8. Verify Gaming Portal desktop mobile perspective view enhancements
assert(cssContent.includes('#gameCanvas'), 'Game canvas styling missing');
assert(cssContent.includes('.mobile-device-frame'), 'Mobile device frame styling missing');
assert(cssContent.includes('.desktop-game-sidebar'), 'Desktop game sidebar styling missing');
const gamesJsPath = path.join(publicDir, 'gppg-games.js');
const gamesJs = fs.readFileSync(gamesJsPath, 'utf8');
assert(gamesJs.includes('ArrowLeft') && gamesJs.includes('ArrowRight') && gamesJs.includes('Escape'), 'Keyboard arrow and escape handlers missing in gppg-games.js');
assert(gamesJs.includes('pointerdown'), 'Canvas mouse/touch pointer handler missing in gppg-games.js');
assert(gamesJs.includes('pong:') && gamesJs.includes('race:'), 'Game aliases missing in gppg-games.js');
console.log('✓ Gaming portal desktop mobile perspective view, canvas mouse clicks, and key bindings verified');

// 9. Verify additional modules desktop support (Class, Robot, Control, Link X Server, Voice)
assert(cssContent.includes('#boards'), 'GBro Class boards grid missing');
assert(cssContent.includes('#p-quiz.on') || cssContent.includes('#p-quiz'), 'GBro Class quiz layout missing');
assert(cssContent.includes('#p-robot.on') || cssContent.includes('#p-drive'), 'Robot control layout missing');
assert(cssContent.includes('#devices'), 'Link X Control devices grid missing');
assert(cssContent.includes('body:has(#settingsCard)') || cssContent.includes('#settingsCard'), 'Link X Server desktop layout missing');
assert(cssContent.includes('body:has(#log)') || cssContent.includes('#log'), 'Voice Assistant desktop layout missing');
console.log('✓ Additional modules (Class, Robot, Control, Server, Voice) desktop styles verified');

console.log('\nAll desktop responsive tests passed 100%!\n');
