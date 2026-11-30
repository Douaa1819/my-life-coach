// A stand-in for Gemini's generateContent endpoint, for LOCAL testing of the coach function
// without a real key. It records what the function sent, so privacy can be checked, and
// answers with a fixed reply. Never used in production: the function only talks to this
// address when GEMINI_API_BASE is set in your local, git-ignored function env file.
//
//   node scripts/mock-gemini.mjs                       (port 9911)
//   GET  /__log    -> every request received so far
//   POST /__reset  -> clears the log
//   a message containing FAIL_MODEL makes the mock answer 500
//
// It also stands in for the guided goal conversation (the system prompt says which). Markers in the
// person's last message: QUOTA_429 (Google free-tier quota), BAD_JSON, PRESSURE (a reply the tone
// screen must reject), INVENT (a slot value the person never said), FAIL_MODEL.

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

      const system = body.systemInstruction?.parts?.[0]?.text ?? '';
      if (
        /This is the goal conversation/.test(system) ||
        /finished the goal conversation/.test(system)
      ) {
        const slots = JSON.parse((system.match(/Slots \(JSON\): (\{.*\})/) ?? [])[1] ?? '{}');
        const reply = (answer) => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: answer }] } }] }));
        };
        if (/QUOTA_429/.test(last)) {
          res.writeHead(429, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED' } }));
          return;
        }
        if (/BAD_JSON/.test(last)) return reply('this is not json');
        if (/finished the goal conversation/.test(system)) {
          const horizon = slots.horizon ?? '6_months';
          return reply(
            JSON.stringify({
              title: `${slots.wish ?? 'My goal'} (a first draft)`.slice(0, 120),
              smart_summary: 'A specific, measurable, time-bound first draft.',
              five_year_vision: null,
              category: 'personal',
              horizon,
              roadmap: {
                objective_1y: { title: 'Build a steady habit', detail: null },
                milestone_6m: { title: 'Reach a first milestone', detail: null },
                monthly: { title: 'Practise a little each week' },
                weekly: { title: 'Two short sessions', detail: 'Daily: 10 minutes' },
              },
              first_step: { title: 'Write down why this matters', minutes: 5 },
            }),
          );
        }
        const focus = (system.match(/Latest message answers: (\w+)/) ?? [])[1] ?? 'none';
        const asking = (system.match(/Current focus: (\w+)/) ?? [])[1] ?? 'none';
        if (/PRESSURE/.test(last)) {
          return reply(JSON.stringify({ reply: 'You should work much harder.', slot_updates: {} }));
        }
        const updates = {};
        const text = last.trim().slice(0, 120);
        if (/INVENT/.test(last)) updates.why = 'because of my divorce and my debts';
        else if (focus === 'wish' || (!slots.wish && focus !== 'none')) updates.wish = text;
        else if (['why', 'starting', 'obstacles', 'measure'].includes(focus))
          updates[focus] = last.trim().slice(0, 200);
        else if (focus === 'daily_minutes') {
          const m = last.match(/\d+/);
          if (m) updates.daily_minutes = Number(m[0]);
        } else if (focus === 'horizon') {
          if (/3 months?/i.test(last)) updates.horizon = '3_months';
          else if (/6 months?/i.test(last)) updates.horizon = '6_months';
          else if (/year/i.test(last)) updates.horizon = '1_year';
        } else if (focus === 'first_step') {
          updates.first_step = text;
          updates.first_step_minutes = 5;
        }
        return reply(
          JSON.stringify({
            reply: `Thank you for sharing that. Tell me a little about ${asking === 'none' ? 'anything else' : asking.replace('_', ' ')}?`,
            slot_updates: updates,
            quick_replies: ['Not sure', 'Skip'],
            intent: 'ask',
          }),
        );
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
