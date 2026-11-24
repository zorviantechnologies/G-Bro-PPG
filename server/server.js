// G-Bro PPG Web Application - Production HTTP & WebSocket Server
'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { getSetting, setSetting, getAllSettings, listPrograms, saveProgram, deleteProgram } = require('./db');
const { handleAiRequest } = require('./ai');
const { VirtualBoard } = require('./virtual-board');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// MIME types dictionary
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.cur': 'image/x-icon',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8'
};

// Boards Manager
const virtualBoard = new VirtualBoard('GPPG-7A4F', 'G-Bro S3 (Virtual)');
const activeBoards = new Map();
activeBoards.set(virtualBoard.id, virtualBoard);

// Classroom live state
let classSeq = 1;
const classEvents = [];
const classroomBoards = [
  { id: virtualBoard.id, label: 'Demo Board', fw: '1.1', ldr: 65, mode: 'ready' }
];

// Server Log buffer
const serverLogs = [];
function addLog(msg, type = 'info') {
  const entry = { t: Date.now(), msg, type };
  serverLogs.push(entry);
  if (serverLogs.length > 500) serverLogs.shift();
}

// WebSocket client connection pool
const wsClients = new Set();

// Forward virtual board events to all subscribed WS clients
virtualBoard.addListener(ev => {
  const jsonStr = JSON.stringify(ev);
  for (const client of wsClients) {
    if (client.subscribed) {
      sendWsFrame(client.socket, jsonStr);
    }
  }

  // Also buffer for classroom feed if applicable
  if (ev.ev === 'touch' || ev.ev === 'answer' || ev.ev === 'vote' || ev.ev === 'present' || ev.ev === 'reaction') {
    classEvents.push(Object.assign({ seq: ++classSeq, t: Date.now(), label: virtualBoard.label }, ev));
    if (classEvents.length > 200) classEvents.shift();
  }
});

// Helper to parse JSON body from request
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) { // 10MB limit
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

// HTTP request router
async function handleHttp(req, res) {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname = u.pathname;

  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Device-Token');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // ---------------------------------------------------- API ROUTES
  if (pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    try {
      // 1. Status
      if (pathname === '/api/status') {
        const boardList = Array.from(activeBoards.values()).map(b => b.getInfo());
        res.writeHead(200);
        res.end(JSON.stringify({
          ok: true,
          version: '1.1.0',
          profile: 'gppg',
          app: 'G-Bro PPG',
          server: 'Link X Server',
          uptime: process.uptime(),
          boards: boardList
        }));
        return;
      }

      // 2. Settings
      if (pathname === '/api/settings') {
        if (req.method === 'GET') {
          const s = getAllSettings();
          res.writeHead(200);
          res.end(JSON.stringify(s));
          return;
        } else if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          for (const [k, v] of Object.entries(body)) {
            setSetting(k, v);
          }
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, settings: getAllSettings() }));
          return;
        }
      }

      // 3. G-PPG Status
      if (pathname === '/api/gppg/status') {
        const boardList = Array.from(activeBoards.values()).map(b => b.getInfo());
        res.writeHead(200);
        res.end(JSON.stringify({
          ok: true,
          boards: boardList,
          wifi: { state: 'connected', ssid: virtualBoard.ap, ip: '127.0.0.1' },
          providers: ['gemini', 'openai'],
          provider: getSetting('provider', 'gemini')
        }));
        return;
      }

      // 4. G-PPG Link (Connect to board by hostname/IP)
      if (pathname === '/api/gppg/link') {
        const body = await parseJsonBody(req);
        const host = body.host || '';
        addLog(`Linking board at: ${host}`);
        res.writeHead(200);
        res.end(JSON.stringify({
          ok: true,
          board: virtualBoard.id,
          info: virtualBoard.getInfo()
        }));
        return;
      }

      // 5. G-PPG Wi-Fi
      if (pathname === '/api/gppg/wifi') {
        const body = await parseJsonBody(req);
        addLog(`Wi-Fi action: ${body.action} ${body.ssid || ''}`);
        res.writeHead(200);
        res.end(JSON.stringify({
          ok: true,
          state: body.action === 'leave' ? 'idle' : 'connected',
          ssid: body.ssid || virtualBoard.ap,
          ip: '127.0.0.1'
        }));
        return;
      }

      // 6. G-PPG Direct Command
      if (pathname === '/api/gppg/cmd') {
        const body = await parseJsonBody(req);
        const targetBoard = activeBoards.get(body.to) || virtualBoard;
        const result = await targetBoard.handleCommand(body, body.req || 1);
        res.writeHead(200);
        res.end(JSON.stringify(result));
        return;
      }

      // 7. G-PPG AI Integration
      if (pathname === '/api/gppg/ai') {
        const body = await parseJsonBody(req);
        const result = await handleAiRequest(body);
        res.writeHead(result.ok ? 200 : 400);
        res.end(JSON.stringify(result));
        return;
      }

      // 8. Firmware info and OTA
      if (pathname === '/api/gppg/firmware' || pathname === '/api/firmware' || pathname === '/api/gbro/firmware') {
        const fwGppg = path.join(PUBLIC_DIR, 'firmware', 'gppg.bin');
        const size = fs.existsSync(fwGppg) ? fs.statSync(fwGppg).size : 1307520;
        res.writeHead(200);
        res.end(JSON.stringify({
          ok: true,
          bundled: '1.1',
          version: '1.1',
          size,
          name: 'gppg.bin'
        }));
        return;
      }

      if (pathname === '/api/gppg/update') {
        const body = await parseJsonBody(req);
        addLog(`OTA update triggered for board ${body.board || 'all'}`);
        // Simulate progress events
        let pct = 0;
        const iv = setInterval(() => {
          pct += 20;
          virtualBoard.emit({ ev: 'ota_progress', pct: Math.min(100, pct) });
          if (pct >= 100) {
            clearInterval(iv);
            virtualBoard.emit({ ev: 'ota_done', ok: true });
          }
        }, 300);

        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, state: 'running' }));
        return;
      }

      if (pathname === '/api/gppg/update/status') {
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, state: 'idle', pct: 100 }));
        return;
      }

      // 9. Robot API
      if (pathname.startsWith('/api/robot/')) {
        const sub = pathname.slice('/api/robot/'.length);
        const dev = u.searchParams.get('_dev') || 'robot';
        addLog(`Robot action: ${sub}`);

        if (sub.startsWith('motion')) {
          const name = u.searchParams.get('name') || '';
          const repeat = u.searchParams.get('repeat') || 1;
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, action: 'motion', name, repeat }));
          return;
        } else if (sub.startsWith('face')) {
          const name = u.searchParams.get('name') || '';
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, action: 'face', name }));
          return;
        } else if (sub.startsWith('look')) {
          const x = u.searchParams.get('x'), y = u.searchParams.get('y');
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, action: 'look', x, y }));
          return;
        } else if (sub.startsWith('relay')) {
          const d = u.searchParams.get('dev'), state = u.searchParams.get('state');
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, action: 'relay', dev: d, state }));
          return;
        } else if (sub.startsWith('stop')) {
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, action: 'stop' }));
          return;
        } else if (sub.startsWith('config')) {
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, speed: 70, trim: 0, setup: false }));
          return;
        } else if (sub.startsWith('calibrate')) {
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, calibrated: true }));
          return;
        }

        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, sub }));
        return;
      }

      // 10. Link X Control & Arm
      if (pathname === '/api/control') {
        const body = await parseJsonBody(req);
        addLog(`Link X Control cmd: ${body.command}`);
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, command: body.command }));
        return;
      }

      // 11. Say / Text-to-Speech
      if (pathname.includes('/say')) {
        const body = await parseJsonBody(req);
        addLog(`Speech synthesis: ${body.text || ''}`);
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, text: body.text }));
        return;
      }

      // 12. GBro Classroom module
      if (pathname === '/api/gbro/cmd') {
        const body = await parseJsonBody(req);
        const cmd = body.cmd;
        addLog(`GBro Class cmd: ${cmd} to ${body.to || 'all'}`);

        if (cmd === 'quiz_open') {
          classEvents.push({ seq: ++classSeq, t: Date.now(), ev: 'mode', mode: 'quiz', label: 'All Boards' });
        } else if (cmd === 'poll_open') {
          classEvents.push({ seq: ++classSeq, t: Date.now(), ev: 'mode', mode: 'poll', label: 'All Boards' });
        } else if (cmd === 'attend_open') {
          classEvents.push({ seq: ++classSeq, t: Date.now(), ev: 'mode', mode: 'attendance', label: 'All Boards' });
        } else if (cmd === 'race_fire') {
          classEvents.push({ seq: ++classSeq, t: Date.now(), ev: 'reaction', label: virtualBoard.label, ms: Math.round(180 + Math.random() * 120), false_start: false });
        }

        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, sent: true }));
        return;
      }

      if (pathname === '/api/gbro') {
        const since = parseInt(u.searchParams.get('since') || '0', 10);
        const newEvents = classEvents.filter(e => e.seq > since);
        classroomBoards[0].ldr = virtualBoard.ldrValue;
        res.writeHead(200);
        res.end(JSON.stringify({
          ok: true,
          seq: classSeq,
          boards: classroomBoards,
          events: newEvents
        }));
        return;
      }

      if (pathname === '/api/gbro/update') {
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, updating: true }));
        return;
      }

      // 13. Models & Logs
      if (pathname === '/api/models') {
        res.writeHead(200);
        res.end(JSON.stringify({
          models: [
            { name: 'whisper-base', size: '140MB', installed: true },
            { name: 'whisper-small', size: '460MB', installed: false }
          ]
        }));
        return;
      }

      if (pathname === '/api/log') {
        res.writeHead(200);
        res.end(JSON.stringify({ logs: serverLogs }));
        return;
      }

      // 14. Programs Storage REST API
      if (pathname === '/api/programs') {
        if (req.method === 'GET') {
          res.writeHead(200);
          res.end(JSON.stringify(listPrograms()));
          return;
        } else if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          const p = saveProgram(body);
          res.writeHead(200);
          res.end(JSON.stringify({ ok: true, program: p }));
          return;
        }
      }

      // Unknown API route
      res.writeHead(404);
      res.end(JSON.stringify({ ok: false, error: 'Endpoint not found' }));
      return;
    } catch (err) {
      console.error('API Error:', err);
      res.writeHead(500);
      res.end(JSON.stringify({ ok: false, error: err.message }));
      return;
    }
  }

  // ---------------------------------------------------- STATIC FILE SERVING
  // Rewrite /web/* to /*
  if (pathname.startsWith('/web/')) {
    pathname = pathname.slice('/web'.length);
  }

  // Page alias mappings
  if (pathname === '/' || pathname === '/index') pathname = '/index.html';
  else if (pathname === '/gppg') pathname = '/gppg.html';
  else if (pathname === '/robot') pathname = '/robot.html';
  else if (pathname === '/control') pathname = '/control.html';
  else if (pathname === '/class') pathname = '/class.html';
  else if (pathname === '/voice') pathname = '/voice.html';
  else if (pathname === '/settings' || pathname === '/app') pathname = '/app.html';

  const safePath = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!safePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Access denied');
    return;
  }

  fs.stat(safePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback for SPA routing to index.html if HTML requested
      if (req.headers.accept && req.headers.accept.includes('text/html')) {
        const indexPath = path.join(PUBLIC_DIR, 'index.html');
        serveFile(indexPath, res, req);
        return;
      }
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    serveFile(safePath, res, req);
  });
}

function serveFile(filePath, res, req) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', mime);

  // Cache static assets
  if (ext !== '.html' && ext !== '.webmanifest') {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    res.writeHead(500);
    res.end('Server error reading file');
  });
  res.writeHead(200);
  stream.pipe(res);
}

// -------------------------------------------------------- RFC 6455 WEBSOCKET IMPLEMENTATION
function setupWebSocketServer(server) {
  server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (!u.pathname.startsWith('/ws/')) {
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`
    );

    const client = {
      socket,
      id: u.pathname.slice('/ws/'.length),
      subscribed: false,
      buffer: Buffer.alloc(0)
    };
    wsClients.add(client);
    addLog(`WebSocket client connected: ${client.id}`);

    socket.on('data', chunk => {
      client.buffer = Buffer.concat([client.buffer, chunk]);
      parseWsFrames(client);
    });

    socket.on('close', () => {
      wsClients.delete(client);
      addLog(`WebSocket client disconnected: ${client.id}`);
    });

    socket.on('error', () => {
      wsClients.delete(client);
      socket.destroy();
    });
  });
}

function parseWsFrames(client) {
  while (client.buffer.length >= 2) {
    const b0 = client.buffer[0];
    const b1 = client.buffer[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const isMasked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (client.buffer.length < offset + 2) return;
      payloadLen = client.buffer.readUInt16BE(offset);
      offset += 2;
    } else if (payloadLen === 127) {
      if (client.buffer.length < offset + 8) return;
      payloadLen = Number(client.buffer.readBigUInt64BE(offset));
      offset += 8;
    }

    let mask = null;
    if (isMasked) {
      if (client.buffer.length < offset + 4) return;
      mask = client.buffer.subarray(offset, offset + 4);
      offset += 4;
    }

    if (client.buffer.length < offset + payloadLen) return;

    const payload = client.buffer.subarray(offset, offset + payloadLen);
    client.buffer = client.buffer.subarray(offset + payloadLen);

    if (mask) {
      for (let i = 0; i < payload.length; i++) {
        payload[i] ^= mask[i % 4];
      }
    }

    if (opcode === 0x8) { // Close
      client.socket.end();
      return;
    } else if (opcode === 0x9) { // Ping
      sendWsFrame(client.socket, payload, 0xA); // Pong
      continue;
    }

    if (opcode === 0x1) { // Text frame
      try {
        const text = payload.toString('utf8');
        handleClientWsMessage(client, JSON.parse(text));
      } catch (e) {
        console.error('WS Message parsing error:', e);
      }
    }
  }
}

function sendWsFrame(socket, data, opcode = 0x1) {
  if (!socket || socket.destroyed || !socket.writable) return;
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
  let header;

  if (payload.length <= 125) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = payload.length;
  } else if (payload.length <= 65535) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }

  socket.write(Buffer.concat([header, payload]));
}

async function handleClientWsMessage(client, m) {
  if (m.type === 'gppg_sub') {
    client.subscribed = true;
    const boardList = Array.from(activeBoards.values()).map(b => b.getInfo());
    sendWsFrame(client.socket, JSON.stringify({
      type: 'gppg_boards',
      boards: boardList
    }));
  } else if (m.type === 'gppg_cmd') {
    const targetBoard = activeBoards.get(m.to) || virtualBoard;
    const res = await targetBoard.handleCommand(m, m.req);
    // Send ack back to client
    sendWsFrame(client.socket, JSON.stringify(Object.assign({
      type: 'gppg',
      board: targetBoard.id,
      ev: 'req_ack',
      req: m.req
    }, res)));
  }
}

// -------------------------------------------------------- SERVER STARTUP
const server = http.createServer(handleHttp);
setupWebSocketServer(server);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`  G-Bro PPG Web Application & Backend Server`);
  console.log(`  Version: 1.1.0 (Production Ready)`);
  console.log(`  Access URL: http://localhost:${PORT}`);
  console.log(`  PWA Manifest: http://localhost:${PORT}/manifest.webmanifest`);
  console.log(`  G-Bro Main App: http://localhost:${PORT}/gppg`);
  console.log(`  Robot Control: http://localhost:${PORT}/robot`);
  console.log(`  Link X Control: http://localhost:${PORT}/control`);
  console.log(`  GBro Class: http://localhost:${PORT}/class`);
  console.log(`  Server Settings: http://localhost:${PORT}/app.html`);
  console.log(`=======================================================`);
});

module.exports = { server };
