// app.js — painel do chatbot (roda no navegador).
// Envia a mensagem para POST /api/chat e mostra a resposta como balão.
'use strict';

const messagesEl = document.getElementById('messages');
const inputEl = document.getElementById('input');

function addBubble(text, who) {
  const div = document.createElement('div');
  div.className = 'bubble ' + who;
  div.textContent = text;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function loadStats() {
  const res = await fetch('/api/stats');
  const s = await res.json();
  document.getElementById('stat-conv').textContent = s.conversations;
  document.getElementById('stat-msg').textContent = s.messages;
  document.getElementById('stat-sales').textContent = s.closedSales;
  document.getElementById('stat-conv-rate').textContent = s.conversion + '%';
  document.getElementById('stat-coupons').textContent = s.couponsUsed ?? 0;
}

async function loadProducts() {
  const res = await fetch('/api/products');
  const products = await res.json();
  document.getElementById('products').innerHTML = products.map((p) => `
    <div class="product">
      <strong>${p.name}</strong>
      <span class="price">R$ ${p.price.toFixed(2).replace('.', ',')}</span>
      <small>${p.description}</small>
    </div>`).join('');
}

async function loadHistory() {
  const res = await fetch('/api/history');
  const history = await res.json();
  history.forEach((m) => addBubble(m.text, m.from === 'bot' ? 'bot' : 'customer'));
}

async function sendMessage(text) {
  addBubble(text, 'customer');
  document.getElementById('status').textContent = 'digitando...';
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: text }),
  });
  const data = await res.json();
  document.getElementById('status').textContent = 'online · responde em instantes';
  if (data.reply) addBubble(data.reply, 'bot');
  loadStats();
}

document.getElementById('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = inputEl.value.trim();
  if (!text) return;
  inputEl.value = '';
  sendMessage(text);
});

document.getElementById('suggestions').addEventListener('click', (e) => {
  if (e.target.tagName === 'BUTTON') sendMessage(e.target.textContent);
});

document.getElementById('reset').addEventListener('click', async () => {
  await fetch('/api/reset', { method: 'POST' });
  messagesEl.innerHTML = '';
  loadStats();
});

loadProducts();
loadHistory();
loadStats();
