// A stand-in for Gemini's generateContent endpoint, for LOCAL testing of the coach function
// without a real key. It records what the function sent, so privacy can be checked, and
// answers with a fixed reply. Never used in production: the function only talks to this
// address when GEMINI_API_BASE is set in your local, git-ignored function env file.
//
//   node scripts/mock-gemini.mjs                       (port 9911)
//   GET  /__log    -> every request received so far
//   POST /__reset  -> clears the log
//   a message containing FAIL_MODEL makes the mock answer 500

import http from 'node:http';

const port = Number(process.env.MOCK_GEMINI_PORT ?? 9911);
let log = [];

http
  .createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      if (req.url === '/__log') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(log));
        return;
      }
      if (req.url === '/__reset') {
        log = [];
        res.writeHead(204);
        res.end();
        return;
      }
      const body = raw ? JSON.parse(raw) : {};
      log.push({
        url: req.url,
        key: req.headers['x-goog-api-key'] ?? null,
        system: body.systemInstruction?.parts?.[0]?.text ?? null,
        contents: body.contents ?? null,
      });
      const last = body.contents?.at(-1)?.parts?.[0]?.text ?? '';
      if (/FAIL_MODEL/.test(last)) {
        res.writeHead(500);
        res.end('boom');
        return;
      }
      const answer = {
        reply: 'A short walk could help you feel lighter. Want to try ten minutes?',
        suggested_steps: [
          { title: 'Walk for ten minutes', minutes: 10, effort: 1, goal: 1 },
          { title: 'x'.repeat(200), minutes: 10, effort: 1, goal: null },
          { title: 'Drink a glass of water', minutes: 5, effort: 1, goal: null },
        ],
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }],
        }),
      );
    });
  })
  .listen(port, '0.0.0.0', () => console.log(`mock gemini listening on ${port}`));
