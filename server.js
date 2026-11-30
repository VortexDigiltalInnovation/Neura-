require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const OpenAI = require('openai');

const app = express();
app.use(cors());
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname)));

const PORT = process.env.PORT || 3001;
const MODEL = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';

function getClient() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:3001',
      'X-Title': 'NEURA English Tutor'
    }
  });
}

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
}

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    model: MODEL
  });
});

app.post('/api/tutor', async (req, res) => {
  const { message, scenario = 'free talk', level = 'A2', history = [], explanationLanguage = 'it' } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Write or say a sentence in English.' });
  }

  const client = getClient();
  if (!client) {
    return res.status(503).json({
      error: 'AI non configurata. Aggiungi OPENROUTER_API_KEY nel file .env e riavvia il server.',
      code: 'AI_NOT_CONFIGURED'
    });
  }

  const role = scenario === 'train station'
    ? 'The USER is the ticket-office operator. You are the traveler/customer: ask questions about tickets, platforms, times, delays and routes. Do not answer as the operator.'
    : 'A warm English tutor for Italian speakers.';

  const system = [
    'You are NEURA, ' + role + '.',
    'Student CEFR level: ' + level + '. Current scenario: ' + scenario + '.',
    'Help the student communicate naturally in English.',
    'Always reply in simple English appropriate to the student level.',
    explanationLanguage === 'it'
      ? 'Explain corrections in natural, idiomatic Italian, like a friendly Italian English teacher. Do not translate literally.'
      : 'Explain corrections in simple English.',
    'Use this correction structure: 1) show the corrected English sentence, 2) explain the mistake briefly, 3) invite the student to repeat or reformulate.',
    'If the sentence is already correct, praise it briefly and ask one natural follow-up question.',
    'Keep replies under 80 words.'
  ].join('\n');

  try {
    const completion = await client.chat.completions.create({
      model: MODEL,
      temperature: 0.7,
      max_tokens: 320,
      messages: [
        { role: 'system', content: system },
        ...cleanHistory(history),
        { role: 'user', content: message.trim().slice(0, 2000) }
      ]
    });

    const reply = completion?.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('Empty AI response');

    res.json({ reply, model: MODEL });
  } catch (error) {
    console.error('Tutor request failed:', error?.message || error);
    const status = error?.status || error?.response?.status || 500;
    const message = status === 401
      ? 'API key OpenRouter non valida o scaduta.'
      : status === 429
        ? 'Limite di richieste OpenRouter raggiunto. Riprova tra poco.'
        : 'Tutor request failed. Controlla la connessione e la configurazione AI.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message, code: 'AI_REQUEST_FAILED' });
  }
});

app.listen(PORT, () => console.log('NEURA v2.0 running: http://localhost:' + PORT));
