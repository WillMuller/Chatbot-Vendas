// server.js — API do chatbot de vendas (Node.js + Express).
// Fluxo de uma mensagem: cliente -> POST /api/chat -> bot.js (regras) ->
// resposta -> cliente. O histórico fica salvo em data.json.
'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const { PRODUCTS, createBatcher, loadPrompt } = require('./bot');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const BATCH_DELAY_MS = Number(process.env.BATCH_DELAY_MS || 1500);

// O roteiro é lido na inicialização (o bot "estuda" antes de atender).
const prompt = loadPrompt();
console.log(`Roteiro carregado (${prompt.length} caracteres).`);

// ---------------------------------------------------------------------------
// Persistência simples em JSON (mesma ideia do MercadoGest: data.json)
// ---------------------------------------------------------------------------
function loadState() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return { conversations: 0, messages: 0, closedSales: 0, couponsUsed: 0, history: [] };
  }
}

function saveState(state) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}

let state = loadState();
if (state.couponsUsed === undefined) state.couponsUsed = 0; // dados antigos

// Fila de respostas aguardando o batching: cada envio de /api/chat empilha
// a mensagem e só responde depois do delay (ver bot.js -> createBatcher).
let pendingReplies = [];
const batcher = createBatcher({
  delayMs: BATCH_DELAY_MS,
  onReply: (reply, result) => {
    state.messages += 1;
    if (result.closed) {
      state.closedSales += 1;
      if (result.couponApplied) state.couponsUsed += 1;
    }
    state.history.push({ from: 'bot', text: reply, at: new Date().toISOString() });
    saveState(state);
    pendingReplies.push({ reply, stage: result.stage, product: result.product, couponApplied: result.couponApplied });
  },
});

// ---------------------------------------------------------------------------
// ROTAS
// ---------------------------------------------------------------------------

// Verificação rápida de que a API está no ar (para monitoramento e Docker).
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'chatbot-vendas' });
});

// Catálogo de produtos.
app.get('/api/products', (req, res) => {
  res.json(PRODUCTS);
});

// Estatísticas: conversas, mensagens, vendas fechadas e conversão.
app.get('/api/stats', (req, res) => {
  const conversion = state.conversations === 0
    ? 0
    : Math.round((state.closedSales / state.conversations) * 1000) / 10;
  res.json({
    conversations: state.conversations,
    messages: state.messages,
    closedSales: state.closedSales,
    conversion, // em % (ex: 50 = metade das conversas virou venda)
    couponsUsed: state.couponsUsed,
  });
});

// Recebe a mensagem da cliente e devolve a resposta do bot.
// Por causa do batching, a resposta pode demorar até BATCH_DELAY_MS:
// o servidor espera o bot juntar as mensagens seguidas e responde de uma vez.
app.post('/api/chat', async (req, res) => {
  if (req.body && req.body.message !== undefined && typeof req.body.message !== 'string') {
    return res.status(400).json({ error: 'A mensagem precisa ser um texto.' });
  }
  const text = (req.body && req.body.message || '').trim();
  if (!text) return res.status(400).json({ error: 'Envie uma mensagem.' });
  if (text.length > 1000) return res.status(400).json({ error: 'Mensagem muito longa (máximo de 1000 caracteres).' });

  if (state.history.length === 0) state.conversations += 1; // nova conversa
  state.messages += 1;
  state.history.push({ from: 'customer', text, at: new Date().toISOString() });
  saveState(state);

  pendingReplies = [];
  batcher.receive(text);

  // Espera o batcher responder (delay + folga) e devolve a resposta.
  const started = Date.now();
  while (pendingReplies.length === 0 && Date.now() - started < BATCH_DELAY_MS + 2000) {
    await new Promise((r) => setTimeout(r, 50));
  }
  if (pendingReplies.length === 0) {
    return res.status(500).json({ error: 'O bot não respondeu a tempo.' });
  }
  res.json(pendingReplies[0]);
});

// Histórico da conversa atual.
app.get('/api/history', (req, res) => {
  res.json(state.history);
});

// Zera tudo (para testar do zero).
app.post('/api/reset', (req, res) => {
  state = { conversations: 0, messages: 0, closedSales: 0, couponsUsed: 0, history: [] };
  batcher.reset();
  saveState(state);
  res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Chatbot de vendas rodando em http://localhost:${PORT}`));
}

module.exports = app;
