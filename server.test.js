// server.test.js — testes do chatbot com o test runner do próprio Node.
// Roda com: npm test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');

const { PRODUCTS, COUPON, applyCoupon, detectIntent, findProduct, createConversation, respond, createBatcher } = require('./bot');

// Limpa o arquivo de dados de teste antes e depois.
const TEST_DATA = '/tmp/chatbot-test-data.json';
process.env.DATA_FILE = TEST_DATA;
process.env.BATCH_DELAY_MS = '50';

test('catálogo tem 6 produtos fictícios com preço', () => {
  assert.equal(PRODUCTS.length, 6);
  for (const p of PRODUCTS) {
    assert.ok(p.name && p.price > 0 && p.description);
  }
});

test('saudação abre a conversa e pergunta a necessidade', () => {
  const conv = createConversation();
  const r = respond(conv, 'Oi, bom dia!');
  assert.match(r.reply, /Bela Essência/);
  assert.equal(r.stage, 'need');
});

test('pergunta de preço responde o preço do produto', () => {
  const conv = createConversation();
  respond(conv, 'Oi');
  const r = respond(conv, 'Quanto custa o sérum?');
  assert.match(r.reply, /89,90/);
  assert.equal(r.product.id, 'serum');
});

test('objeção de preço responde com custo-benefício e parcelamento', () => {
  const conv = createConversation();
  respond(conv, 'Oi');
  respond(conv, 'Quanto custa o sérum?');
  const r = respond(conv, 'Tá caro...');
  assert.match(r.reply, /por dia/);
  assert.match(r.reply, /3x sem juros/);
  assert.equal(r.stage, 'objection');
});

test('intenção de compra fecha a venda', () => {
  const conv = createConversation();
  respond(conv, 'Oi');
  respond(conv, 'Quero o batom');
  const r = respond(conv, 'Vou querer, pode fechar!');
  assert.equal(r.closed, true);
  assert.equal(r.stage, 'closed');
  assert.match(r.reply, /Pix/);
});

test('cliente que vai pensar recebe follow-up educado', () => {
  const conv = createConversation();
  respond(conv, 'Oi');
  const r = respond(conv, 'Vou pensar um pouco');
  assert.equal(r.stage, 'followup');
});

test('detecção de intenção e de produto', () => {
  assert.equal(detectIntent('quanto custa?'), 'price');
  assert.equal(detectIntent('tá muito caro'), 'objection');
  assert.equal(detectIntent('vou levar, pode fechar'), 'buy');
  assert.equal(findProduct('preciso de um shampoo bom').id, 'shampoo');
  assert.equal(findProduct('olá'), null);
});

test('batching: mensagens seguidas viram uma só resposta', async () => {
  const replies = [];
  const batcher = createBatcher({
    delayMs: 30,
    onReply: (reply) => replies.push(reply),
  });
  batcher.receive('Oi');
  batcher.receive('Quanto custa o sérum?');
  batcher.receive('Ele clareia manchas?');
  // Espera o delay passar: deve haver UMA resposta, não três.
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(replies.length, 1);
  assert.match(replies[0], /Sérum Vitamina C/);
});

test('API via servidor real: chat, stats e reset', async () => {
  if (fs.existsSync(TEST_DATA)) fs.unlinkSync(TEST_DATA);
  const app = require('./server');
  const server = app.listen(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    // Saudação
    let r = await fetch(base + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Oi!' }),
    });
    let data = await r.json();
    assert.match(data.reply, /Bela Essência/);

    // Fechar uma venda
    await fetch(base + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Quero o batom' }),
    });
    r = await fetch(base + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Vou querer, pode fechar!' }),
    });
    data = await r.json();
    assert.match(data.reply, /Pix/);

    // Stats: 1 conversa, 1 venda fechada = 100% de conversão
    r = await fetch(base + '/api/stats');
    const stats = await r.json();
    assert.equal(stats.conversations, 1);
    assert.equal(stats.closedSales, 1);
    assert.equal(stats.conversion, 100);

    // Produtos
    r = await fetch(base + '/api/products');
    const products = await r.json();
    assert.equal(products.length, 6);

    // Painel abre
    r = await fetch(base + '/');
    assert.equal(r.status, 200);

    // Reset zera tudo
    r = await fetch(base + '/api/reset', { method: 'POST' });
    assert.equal((await r.json()).ok, true);
    r = await fetch(base + '/api/stats');
    assert.equal((await r.json()).conversations, 0);
  } finally {
    server.close();
    if (fs.existsSync(TEST_DATA)) fs.unlinkSync(TEST_DATA);
  }
});

test('cupom BELA10: 10% a partir de R$ 50, sem desconto abaixo do mínimo', () => {
  assert.equal(COUPON.code, 'BELA10');
  assert.deepEqual(applyCoupon(89.9), { eligible: true, discount: 8.99, total: 80.91 });
  assert.deepEqual(applyCoupon(39.9), { eligible: false, discount: 0, total: 39.9 });
  assert.equal(detectIntent('tenho o cupom BELA10'), 'coupon');
});

test('cupom aplicado na conversa entra no fechamento com desconto', () => {
  const conv = createConversation();
  respond(conv, 'Oi');
  respond(conv, 'Quanto custa o sérum?');
  const applied = respond(conv, 'Tenho o cupom BELA10');
  assert.match(applied.reply, /Cupom aplicado/);
  assert.match(applied.reply, /80,91/);
  assert.equal(applied.couponApplied, true);

  const closed = respond(conv, 'Vou querer, pode fechar!');
  assert.equal(closed.closed, true);
  assert.match(closed.reply, /de R\$ 89,90 por R\$ 80,91/);
});

test('cupom abaixo do mínimo explica a regra e não fecha no susto', () => {
  const conv = createConversation();
  respond(conv, 'Oi');
  respond(conv, 'Quero o batom');
  const r = respond(conv, 'Tenho o cupom BELA10, pode fechar!');
  assert.equal(r.closed, false);
  assert.equal(r.stage, 'closing');
  assert.match(r.reply, /a partir de R\$ 50,00/);
});

test('health check responde ok', async () => {
  const app = require('./server');
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok', service: 'chatbot-vendas' });
  } finally {
    server.close();
  }
});

test('mensagem acima de 1000 caracteres é recusada', async () => {
  const app = require('./server');
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'a'.repeat(1001) }),
    });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /1000/);
  } finally {
    server.close();
  }
});

test('mensagem que não é texto é recusada com 400', async () => {
  const app = require('./server');
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 123 }),
    });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /texto/);
  } finally {
    server.close();
  }
});
