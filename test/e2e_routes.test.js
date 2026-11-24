// End-to-end server route and static file testing
const http = require('node:http');
const assert = require('node:assert');
const { server } = require('../server/server');

const testPort = 3987;

server.listen(testPort, '127.0.0.1', async () => {
  console.log(`Test server running on port ${testPort}`);

  function get(urlPath) {
    return new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${testPort}${urlPath}`, res => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      }).on('error', reject);
    });
  }

  function post(urlPath, data) {
    return new Promise((resolve, reject) => {
      const postData = JSON.stringify(data);
      const req = http.request({
        hostname: '127.0.0.1',
        port: testPort,
        path: urlPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      }, res => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => resolve({ status: res.statusCode, body }));
      });
      req.on('error', reject);
      req.write(postData);
      req.end();
    });
  }

  try {
    // 1. Test Home page
    const home = await get('/');
    assert.strictEqual(home.status, 200);
    assert.ok(home.body.includes('G-Bro'), 'Home page missing G-Bro title');
    assert.ok(home.body.includes('manifest.webmanifest'), 'Manifest not referenced in home');
    console.log('✓ Home page (/) served with 200 OK');

    // 2. Test PWA manifest
    const manifest = await get('/manifest.webmanifest');
    assert.strictEqual(manifest.status, 200);
    const mJson = JSON.parse(manifest.body);
    assert.strictEqual(mJson.short_name, 'G-Bro PPG');
    assert.strictEqual(mJson.display, 'standalone');
    console.log('✓ PWA manifest served valid JSON');

    // 3. Test Service Worker
    const sw = await get('/sw.js');
    assert.strictEqual(sw.status, 200);
    assert.ok(sw.body.includes('CACHE_NAME'), 'Service worker missing cache name');
    console.log('✓ Service Worker served with 200 OK');

    // 4. Test Robot Control module
    const robot = await get('/robot');
    assert.strictEqual(robot.status, 200);
    assert.ok(robot.body.includes('Drive'), 'Robot module missing Drive tab');
    console.log('✓ Robot control module (/robot) served with 200 OK');

    // 5. Test Link X Control module
    const control = await get('/control');
    assert.strictEqual(control.status, 200);
    assert.ok(control.body.includes('Link X Control'), 'Control module missing title');
    console.log('✓ Link X Control module (/control) served with 200 OK');

    // 6. Test GBro Class module
    const cls = await get('/class');
    assert.strictEqual(cls.status, 200);
    assert.ok(cls.body.includes('GBro Class'), 'Class module missing title');
    console.log('✓ GBro Class module (/class) served with 200 OK');

    // 7. Test Server Settings module
    const settings = await get('/app.html');
    assert.strictEqual(settings.status, 200);
    assert.ok(settings.body.includes('Link X Server'), 'Settings module missing title');
    console.log('✓ Server Settings module (/app.html) served with 200 OK');

    // 8. Test API Status
    const status = await get('/api/status');
    assert.strictEqual(status.status, 200);
    const stJson = JSON.parse(status.body);
    assert.strictEqual(stJson.ok, true);
    assert.strictEqual(stJson.profile, 'gppg');
    console.log('✓ /api/status returned valid JSON');

    // 9. Test API G-PPG Status
    const gppgStatus = await get('/api/gppg/status');
    assert.strictEqual(gppgStatus.status, 200);
    const gsJson = JSON.parse(gppgStatus.body);
    assert.ok(gsJson.boards.length > 0, 'No boards in status');
    console.log('✓ /api/gppg/status returned active board:', gsJson.boards[0].id);

    // 10. Test API Firmware info
    const fw = await get('/api/gppg/firmware');
    assert.strictEqual(fw.status, 200);
    const fwJson = JSON.parse(fw.body);
    assert.strictEqual(fwJson.bundled, '1.1');
    console.log('✓ /api/gppg/firmware verified');

    // 11. Test GBro Class API
    const gbro = await get('/api/gbro');
    assert.strictEqual(gbro.status, 200);
    const gbroJson = JSON.parse(gbro.body);
    assert.ok(gbroJson.boards.length > 0, 'No classroom boards');
    console.log('✓ /api/gbro classroom API verified');

    // 12. Test Hardware Command via API
    const cmdRes = await post('/api/gppg/cmd', { cmd: 'light', n: 1, level: 75 });
    assert.strictEqual(cmdRes.status, 200);
    const cJson = JSON.parse(cmdRes.body);
    assert.strictEqual(cJson.ok, true);
    console.log('✓ /api/gppg/cmd hardware command executed');

    console.log('\n=============================================');
    console.log('  ALL END-TO-END ROUTE CHECKS PASSED 100%!');
    console.log('=============================================');
  } catch (err) {
    console.error('Test failed:', err);
    process.exit(1);
  } finally {
    server.close();
  }
});
