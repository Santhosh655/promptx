/**
 * Google Gemini REST API Client (generateContent)
 * Uses Node.js built-in fetch with AbortController timeout and automatic retry.
 */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generate({ system, history, temperature = 0.7, maxOutputTokens = 2048, retries = 1 }) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key.startsWith('your_')) {
    const e = new Error('GEMINI_API_KEY missing');
    e.code = 'NO_KEY';
    throw e;
  }

  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    })),
    generationConfig: { temperature, maxOutputTokens }
  };

  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        body: JSON.stringify(body),
        signal: ctrl.signal
      });
      clearTimeout(timer);

      if (!r.ok) {
        const txt = await r.text();
        if ([429, 500, 503].includes(r.status) && attempt < retries) {
          await sleep(1200 * (attempt + 1));
          continue;
        }
        const e = new Error(`Gemini ${r.status}: ${txt.slice(0, 200)}`);
        e.status = r.status;
        throw e;
      }

      const data = await r.json();
      const text = (data.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('')
        .trim();

      if (!text) {
        const e = new Error('Empty response (possibly blocked by safety filters).');
        e.code = 'EMPTY';
        throw e;
      }
      return text;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        if (attempt < retries) continue;
        const e = new Error('Request timed out.');
        e.code = 'TIMEOUT';
        throw e;
      }
      if (attempt < retries && !err.status && !err.code) {
        await sleep(800);
        continue;
      }
      throw err;
    }
  }
}

module.exports = { generate };
