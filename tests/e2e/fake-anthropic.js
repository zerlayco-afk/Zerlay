// Test double for the Anthropic Messages API, used only by the e2e suite (never in the app).
// It answers with fixed, well-formed JSON for each study feature and records every request, so the
// tests can check what the server sent (model, schema, language, key header) without a real key.
const http = require('http');

function reply(system, messages) {
  const sys = system.map((s) => s.text).join('\n');
  const last = String(messages.at(-1)?.content ?? '');
  if (last.includes('REFUSE')) return { refusal: true };
  if (sys.includes('ZERLAY AI Tutor')) {
    return { reply: `Step 1: subtract 5 from both sides. Step 2: divide by 2. So x = 6. (mode seen: ${/Mode: ([\w ]+?)\./.exec(sys)?.[1]}; level seen: ${/Student level: (\w+)/.exec(sys)?.[1]}; weak seen: ${/Weak topics[^:]*: ([^\n]*)/.exec(sys)?.[1] ?? 'none'})`, check_question: 'What is x if 2x + 5 = 21?' };
  }
  if (sys.includes('write practice tests')) {
    return {
      title: 'Photosynthesis quiz',
      questions: [
        { type: 'mcq', topic: 'Cell parts', prompt: 'Where does photosynthesis happen?', options: ['Chloroplast', 'Nucleus', 'Ribosome', 'Cell wall'], answer_index: 0, answer: 'Chloroplast', explanation: 'Chloroplasts hold chlorophyll.' },
        { type: 'mcq', topic: 'Gases', prompt: 'Which gas do plants take in?', options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Helium'], answer_index: 1, answer: 'Carbon dioxide', explanation: 'CO2 is used to make sugar.' },
        { type: 'mcq', topic: 'Broken', prompt: 'Broken question with three options', options: ['A', 'B', 'C'], answer_index: 0, answer: 'A', explanation: '' },
        { type: 'short', topic: 'Products', prompt: 'What does photosynthesis produce besides oxygen?', options: [], answer_index: -1, answer: 'Glucose (sugar)', explanation: 'Plants store energy as glucose.' },
        ...(last.includes('Plant cells') ? [{ type: 'mcq', topic: 'Cells', prompt: 'What gives plant cells their shape?', options: ['Cell wall', 'Ribosome', 'Nucleus', 'Vacuole'], answer_index: 0, answer: 'Cell wall', explanation: 'The wall is rigid.' }] : []),
        ...(last.includes('true/false') ? [{ type: 'tf', topic: 'Gases', prompt: 'Plants release oxygen.', options: [], answer_index: 1, answer: 'True', explanation: 'Oxygen is a by-product.' }] : []),
        ...(last.includes('written answer') ? [{ type: 'written', topic: 'Products', prompt: 'Explain why photosynthesis matters for animals.', options: [], answer_index: -1, answer: 'It makes oxygen and food (glucose) that animals depend on. Key points: oxygen; food chain.', explanation: 'Animals breathe oxygen and eat plants.' }] : []),
      ],
    };
  }
  if (sys.includes('grade students')) {
    const idx = [...last.matchAll(/#(\d+)\nQuestion: [^\n]*\nModel answer: [^\n]*\nStudent answer: ([^\n]*)/g)].map((m) => ({ index: Number(m[1]), given: m[2] }));
    return { results: idx.map((i) => ({ index: i.index, correct: /sugar|glucose/i.test(i.given), feedback: /sugar|glucose/i.test(i.given) ? 'Right: sugar is glucose.' : 'Think about what plants store.' })) };
  }
  if (sys.includes('mark students\' written answers')) {
    const idx = [...last.matchAll(/#(\d+)\nQuestion: [^\n]*\nModel answer and rubric: [^\n]*\nStudent answer: ([^\n]*)/g)].map((m) => ({ index: Number(m[1]), given: m[2] }));
    return { results: idx.map((i) => ({ index: i.index, correct: /oxygen/i.test(i.given) && /food|glucose/i.test(i.given), feedback: /oxygen/i.test(i.given) ? 'Good: you named oxygen. WRITTEN FEEDBACK MARKER.' : 'Mention oxygen and food. WRITTEN FEEDBACK MARKER.' })) };
  }
  if (sys.includes('revision notes') && !sys.includes('ZERLAY Accountability Coach')) {
    return { title: 'The cell (AI notes)', summary: 'Cells are the basic unit of life. AI SUMMARY MARKER.', key_points: ['Cells have membranes', 'The nucleus holds DNA'], terms: [{ term: 'Nucleus', definition: 'Holds DNA' }, { term: 'Membrane', definition: 'Controls what enters' }] };
  }
  if (sys.includes('make flashcards')) {
    return { cards: [{ front: 'What holds DNA?', back: 'The nucleus' }, { front: 'What makes energy?', back: 'Mitochondria' }] };
  }
  if (sys.includes('ZERLAY Accountability Coach')) {
    if (last.includes('BADKEY_MARKER')) return { badKey: true };
    if (last.includes('BUSY_MARKER')) return { busy: true };
    if (last.includes('TIMING_MARKER')) {
      return { reply: 'TIMING COACH MARKER: here is your plan.', plan_title: 'Timing plan', actions: [], tasks: [
        { title: 'Read chapter 3', steps: ['Skim headings', 'Read pages 30-40', 'Write 3 key points'], estimate_min: 15, priority: 'high', difficulty: 'medium', when: 'today', depends_on: [] },
        { title: 'Write essay draft', steps: ['Outline', 'Write intro'], estimate_min: 50, priority: 'low', difficulty: 'difficult', when: 'tomorrow', depends_on: [0] },
        { title: 'Revise formulas', steps: [], estimate_min: 35, priority: 'medium', difficulty: 'easy', when: 'this_week', depends_on: [] },
        { title: 'Tidy desk', steps: [], estimate_min: 0, priority: 'low', difficulty: 'easy', when: 'later', depends_on: [] },
      ] };
    }
    if (last.includes('MINUTES_MARKER')) {
      return { reply: 'MINUTES COACH MARKER: three steps, each with its own time.', plan_title: 'Essay plan', actions: [], tasks: [
        { title: 'Essay with steps', steps: [{ title: 'Outline', minutes: 10 }, { title: 'Draft', minutes: 40 }, { title: 'Edit', minutes: 15 }], estimate_min: 25, priority: 'high', difficulty: 'medium', when: 'today', depends_on: [] },
      ] };
    }
    const every = last.match(/EVERY_MARKER_(\w)/)?.[1];
    if (every) {
      // Labels come from the "Things you can point at" list the server added to the conversation.
      const all = sys + '\n' + messages.map((m) => m.content).join('\n');
      const L = (word) => all.match(new RegExp(`(\\w+\\d+) = "[^"]*${word}`))?.[1] || '';
      const base = { theme: '', topic: '', count: 0, difficulty: '', class_id: '', kind: '', title: '', instructions: '', due_date: '', estimate_min: 0, body: '' };
      const A = (type, ref, params) => ({ ...base, type, ref, params: JSON.stringify(params) });
      const sets = {
        A: [A('complete_task', 'T99', {}), A('move_task', L('Essay [0-9]'), { date: '2030-02-01' }), A('update_task', L('Lab'), { minutes: 45, priority: 'high' }), A('add_step', L('Essay [0-9]'), { title: 'Find sources', minutes: 20 }), A('create_task', '', { title: 'Coach new task', minutes: 30, project: L('School') }), A('complete_task', L('Lab'), {})],
        B: [A('set_focus_timer', '', { focus: 40, short: 7 }), A('set_goals', '', { daily: 4, weekly: 18 }), A('set_privacy', '', { public: true }), A('shield_sites', '', { add: ['https://www.youtube.com/watch?v=1'] }), A('set_notifications', '', { on: false })],
        C: [A('create_deck', '', { title: 'Coach deck', cards: [{ front: 'H2O?', back: 'Water' }, { front: 'NaCl?', back: 'Salt' }] }), A('create_exam', '', { title: 'Coach exam', date: '2027-06-01', topics: ['Cells', 'Genes'] }), A('create_notes', '', { title: 'Coach notes', text: 'Cells are the basic unit of life. The nucleus holds DNA and the membrane controls what enters.' }), A('start_focus', L('Essay [0-9]'), { minutes: 30 }), A('buy_streak_freeze', '', {})],
        D: [A('delete_task', L('Essay [0-9]'), {}), A('delete_deck', L('Bio'), {}), A('complete_project', L('School'), {}), A('join_challenge', 'CH1', {}), A('create_class', '', { name: 'Coach class' })],
        E: [A('set_language', '', { locale: 'ru' })],
      };
      return { reply: `EVERY COACH MARKER ${every}: press Apply.`, plan_title: '', tasks: [], actions: sets[every] || [] };
    }
    if (last.includes('ACTIONS_MARKER')) {
      const cls = sys.match(/- ([0-9a-f-]{36}): /)?.[1] || '';
      const base = { theme: '', topic: '', count: 10, difficulty: '', class_id: '', kind: '', title: '', instructions: '', due_date: '', estimate_min: 0, body: '' };
      return { reply: 'ACTIONS COACH MARKER: I have prepared it, press Apply.', plan_title: '', tasks: [], actions: [
        { ...base, type: 'set_theme', theme: 'light' },
        { ...base, type: 'create_test', topic: 'Plant cells', count: 5, difficulty: 'easy', class_id: cls, title: 'Photosynthesis quiz', due_date: '2030-01-15' },
        { ...base, type: 'class_assignment', class_id: cls, kind: 'homework', title: 'Read chapter 4', instructions: 'Pages 40-52', due_date: '2030-01-16', estimate_min: 30 },
        { ...base, type: 'class_announcement', class_id: '00000000-0000-0000-0000-000000000000', body: 'FOREIGN CLASS NOTE' },
        { ...base, type: 'class_announcement', class_id: cls, body: 'Test on Friday, bring a pencil.' },
      ] };
    }
    return { reply: `GEMINI COACH MARKER: start with the first small step.`, plan_title: 'Test plan', tasks: [{ title: 'Coach test task', steps: ['Open the notes', 'Do one page'], estimate_min: 25, priority: 'medium', difficulty: 'easy', when: 'today', depends_on: [] }] };
  }
  return { error: 'unknown prompt' };
}

function start(port) {
  const requests = [];
  const failed = new Set(); // RETRY_ONCE_MARKER: the first request with it gets a 529 "overloaded", like a busy API

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      let json = {};
      try { json = JSON.parse(body || '{}'); } catch { /* ignore */ }
      requests.push({ path: req.url, headers: req.headers, body: json });
      // Google Gemini generateContent (same canned answers, Gemini's JSON shape).
      const gm = req.url.match(/^\/v1beta\/models\/([^:/]+):generateContent/);
      if (gm) {
        const sys = (json.systemInstruction?.parts || []).map((p) => ({ text: p.text }));
        const msgs = (json.contents || []).map((c) => ({ role: c.role === 'model' ? 'assistant' : 'user', content: (c.parts || []).map((p) => p.text || '').join('') }));
        const raw = JSON.stringify(msgs);
        const mark = raw.match(/RETRY_ONCE_MARKER_\w+/)?.[0];
        if (mark && !failed.has(mark)) { failed.add(mark); res.writeHead(503, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 503, message: 'The model is overloaded.' } })); return; }
        const out = reply(sys, msgs);
        if (out.badKey) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 400, message: 'API key not valid.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } })); return; }
        if (out.busy) { res.writeHead(429, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 429, message: 'Resource exhausted.', status: 'RESOURCE_EXHAUSTED' } })); return; }
        const body = out.refusal
          ? { candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }], usageMetadata: { promptTokenCount: 50 } }
          : { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'thinking...', thought: true }, { text: JSON.stringify(out) }] } }], usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 80 }, modelVersion: decodeURIComponent(gm[1]) };
        res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); return;
      }
      if (!req.url.startsWith('/v1/messages')) { res.writeHead(404).end('{}'); return; }
      const raw = JSON.stringify(json.messages || []);
      const mark = raw.match(/RETRY_ONCE_MARKER_\w+/)?.[0];
      if (mark && !failed.has(mark)) {
        failed.add(mark);
        res.writeHead(529, { 'content-type': 'application/json', 'retry-after-ms': '50' });
        res.end(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }));
        return;
      }
      const out = reply(json.system || [], json.messages || []);
      const msg = {
        id: 'msg_test', type: 'message', role: 'assistant', model: json.model,
        content: out.refusal ? [] : [{ type: 'text', text: JSON.stringify(out) }],
        stop_reason: out.refusal ? 'refusal' : 'end_turn', stop_sequence: null,
        usage: { input_tokens: 120, output_tokens: 80, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      };
      res.writeHead(200, { 'content-type': 'application/json', 'request-id': 'req_test' });
      res.end(JSON.stringify(msg));
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, requests })));
}

module.exports = { start };
