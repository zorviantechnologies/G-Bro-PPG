// G-Bro PPG AI Integration Module
// Supports Google Gemini and OpenAI ChatGPT using native node:https
const https = require('node:https');
const { getSetting } = require('./db');

const PROMPT_ASK = "You answer questions asked by a student's program running on a small classroom board. Reply in one short plain sentence (under 25 words), no markdown, no emojis. If asked for a number or a yes/no, answer with just that.";

const PROMPT_CODE_PREFIX = "You write programs in G-Script for the GBro S3 classroom board. Reply with ONLY the program inside one ```gscript code block, then one short line (under 25 words) that explains it for a school student. Use only the blocks listed in the reference; never invent blocks. Prefer 'when touch N' blocks for buttons, 'forever' with wait() for repeating things, and 'every MS' for sensors. Keep programs short, with a few // comments.\n\nREFERENCE:\n";

const PROMPT_CHAT = "You are G-Bro, a friendly STEM tutor inside the G-Bro PPG app made by Link X Team at Link X Lab. You help school and college students with electronics, coding (G-Script, Arduino, Python), science and maths, and the GBro S3 board (ESP32-S3; lights on pins 10/11/12, light sensor pin 13, buzzer pin 14, touch pads 1/2/3). Explain simply with short paragraphs; use small code blocks when useful. Reply in the student's language (English or Tamil).";

function postJson(urlStr, data, headers = {}) {
  return new Promise((resolve, reject) => {
    try {
      const u = new URL(urlStr);
      const postData = JSON.stringify(data);
      const req = https.request({
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: 'POST',
        headers: Object.assign({
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }, headers),
        timeout: 25000
      }, res => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const j = JSON.parse(body);
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(j);
            } else {
              reject(new Error(j.error?.message || j.error || `HTTP ${res.statusCode}: ${body.slice(0, 200)}`));
            }
          } catch (e) {
            reject(new Error(`Invalid JSON: ${body.slice(0, 200)}`));
          }
        });
      });
      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('the AI took too long - try again'));
      });
      req.write(postData);
      req.end();
    } catch (e) {
      reject(e);
    }
  });
}

function extractCode(text) {
  if (!text) return { code: '', explain: '' };
  const m = /```(?:gscript|javascript)?\s*([\s\S]*?)```/.exec(text);
  if (m) {
    const code = m[1].trim();
    const after = text.slice(m.index + m[0].length).trim();
    const before = text.slice(0, m.index).trim();
    const explain = after || before || 'Program generated.';
    return { code, explain };
  }
  return { code: text.trim(), explain: '' };
}

async function callGemini(apiKey, model, systemPrompt, userPrompt, history = []) {
  if (!apiKey) throw new Error('Gemini API key is not set. Please add it in Settings.');
  const mdl = model || getSetting('gemini_model', 'gemini-1.5-flash');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [];
  if (history && history.length > 0) {
    for (const h of history) {
      contents.push({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text || h.content || '' }]
      });
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: userPrompt }]
  });

  const payload = {
    contents,
    systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 1024
    }
  };

  const res = await postJson(url, payload);
  const candidate = res.candidates?.[0];
  const text = candidate?.content?.parts?.[0]?.text || '';
  return text;
}

async function callOpenAI(apiKey, model, systemPrompt, userPrompt, history = []) {
  if (!apiKey) throw new Error('OpenAI API key is not set. Please add it in Settings.');
  const mdl = model || getSetting('openai_model', 'gpt-4o-mini');
  const url = 'https://api.openai.com/v1/chat/completions';

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  if (history && history.length > 0) {
    for (const h of history) {
      messages.push({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: h.text || h.content || ''
      });
    }
  }
  messages.push({ role: 'user', content: userPrompt });

  const payload = {
    model: mdl,
    messages,
    temperature: 0.7,
    max_tokens: 1024
  };

  const res = await postJson(url, payload, {
    Authorization: `Bearer ${apiKey}`
  });
  const text = res.choices?.[0]?.message?.content || '';
  return text;
}

async function handleAiRequest(body) {
  const mode = body.mode;
  const prompt = body.prompt || '';
  if (!prompt && mode !== 'status') {
    return { ok: false, error: 'type a question first' };
  }

  const prov = body.provider || getSetting('provider', 'gemini');
  const geminiKey = body.gemini_api_key || getSetting('gemini_api_key', process.env.GEMINI_API_KEY || '');
  const openaiKey = body.openai_api_key || getSetting('openai_api_key', process.env.OPENAI_API_KEY || '');

  let apiKey = prov === 'openai' ? openaiKey : geminiKey;
  let caller = prov === 'openai' ? callOpenAI : callGemini;
  let model = prov === 'openai' ? (body.openai_model || getSetting('openai_model')) : (body.gemini_model || getSetting('gemini_model'));

  // If selected provider has no key but the other does, fall back gracefully
  if (!apiKey) {
    if (prov === 'gemini' && openaiKey) {
      caller = callOpenAI;
      apiKey = openaiKey;
      model = body.openai_model || getSetting('openai_model');
    } else if (prov === 'openai' && geminiKey) {
      caller = callGemini;
      apiKey = geminiKey;
      model = body.gemini_model || getSetting('gemini_model');
    }
  }

  // If still no API key, provide smart simulated answers so user can test immediately!
  if (!apiKey) {
    if (mode === 'ask') {
      const lower = prompt.toLowerCase();
      let ans = "Yes.";
      if (lower.includes('light') || lower.includes('percent')) ans = "Light is energy that lets us see.";
      else if (lower.includes('fact')) ans = "A day on Venus is longer than its year.";
      else if (lower.includes('number') || lower.includes('count')) ans = "42";
      else if (lower.includes('colour') || lower.includes('color')) ans = "Blue.";
      else ans = "Curiosity is the key to science.";
      return { ok: true, text: ans, simulated: true };
    }
    if (mode === 'code') {
      let code = 'when touch 1 {\n  color("blue")\n  beep()\n}\nwhen touch 2 {\n  color("green")\n  beep()\n}\n';
      const pLow = prompt.toLowerCase();
      if (pLow.includes('blink')) {
        code = 'forever {\n  light(1, 100)\n  wait(300)\n  light(1, 0)\n  wait(300)\n}\n';
      } else if (pLow.includes('rainbow') || pLow.includes('effect')) {
        code = 'when start {\n  effect("rainbow", 1000)\n}\n';
      } else if (pLow.includes('night') || pLow.includes('dark')) {
        code = 'every 300 {\n  if ldr() < 30 {\n    color("warm")\n  } else {\n    lightsOff()\n  }\n}\n';
      } else if (pLow.includes('piano') || pLow.includes('sound') || pLow.includes('music')) {
        code = 'when touch 1 { note("C4", 200) }\nwhen touch 2 { note("E4", 200) }\nwhen touch 3 { note("G4", 300) }\n';
      }
      return {
        ok: true,
        text: "```gscript\n" + code + "```\nProgram ready to run on your G-Bro board.",
        code,
        explain: "Generated program for " + prompt,
        simulated: true
      };
    }
    if (mode === 'chat') {
      let reply = `Hello! I am G-Bro, your STEM tutor. You asked: "${prompt}".\n\nTo enable full AI intelligence with Gemini or ChatGPT, enter your API key in **Settings**. (Free Gemini keys available at aistudio.google.com).`;
      return { ok: true, text: reply, provider: 'simulated' };
    }
  }

  try {
    let systemPrompt = '';
    let userPrompt = prompt;

    if (mode === 'ask') {
      systemPrompt = PROMPT_ASK;
    } else if (mode === 'code') {
      systemPrompt = PROMPT_CODE_PREFIX + (body.reference || '');
      if (body.current) {
        userPrompt = `My current program:\n\`\`\`gscript\n${body.current}\n\`\`\`\n\n` + userPrompt;
      }
      if (body.error) {
        userPrompt += `\n\nYour last program did not compile: ${body.error}\nFix it and send the whole program again.`;
      }
    } else if (mode === 'chat') {
      systemPrompt = PROMPT_CHAT;
    }

    const raw = await caller(apiKey, model, systemPrompt, userPrompt, body.history || []);
    if (mode === 'code') {
      const { code, explain } = extractCode(raw);
      return { ok: true, text: raw, code, explain, provider: prov };
    }
    return { ok: true, text: raw.trim(), provider: prov };
  } catch (err) {
    return { ok: false, error: err.message || 'AI request failed' };
  }
}

module.exports = {
  handleAiRequest,
  extractCode
};
