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
  if (sys.includes('revision notes')) {
    return { title: 'The cell (AI notes)', summary: 'Cells are the basic unit of life. AI SUMMARY MARKER.', key_points: ['Cells have membranes', 'The nucleus holds DNA'], terms: [{ term: 'Nucleus', definition: 'Holds DNA' }, { term: 'Membrane', definition: 'Controls what enters' }] };
  }
  if (sys.includes('make flashcards')) {
    return { cards: [{ front: 'What holds DNA?', back: 'The nucleus' }, { front: 'What makes energy?', back: 'Mitochondria' }] };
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
