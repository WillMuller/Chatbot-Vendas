// bot.js — o "cérebro" do chatbot de vendas.
// Tudo aqui é regra simples e explicável: o bot lê a mensagem da cliente,
// descobre a intenção por palavras-chave e responde seguindo as etapas
// do roteiro (prompt.txt): apresentação → dúvida → objeção → prova →
// fechamento → follow-up. Não há nenhuma chamada a IA externa: a lógica
// é 100% deste arquivo, para estudo.
'use strict';

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// CATÁLOGO — loja fictícia "Bela Essência" (produtos inventados para estudo)
// ---------------------------------------------------------------------------
const PRODUCTS = [
  {
    id: 'serum',
    name: 'Sérum Vitamina C',
    price: 89.9,
    description: 'Clareia manchas e deixa a pele mais luminosa.',
    forWhom: 'pele com manchas ou sem viço',
    keywords: ['serum', 'sérum', 'vitamina', 'mancha', 'rosto', 'pele', 'clarear'],
  },
  {
    id: 'shampoo',
    name: 'Shampoo Nutrição Profunda',
    price: 42.9,
    description: 'Hidrata e recupera cabelos ressecados.',
    forWhom: 'cabelo ressecado ou danificado',
    keywords: ['shampoo', 'cabelo', 'ressecado', 'danificado', 'hidratar cabelo'],
  },
  {
    id: 'batom',
    name: 'Batom Matte Vermelho',
    price: 39.9,
    description: 'Cor intensa, longa duração e não resseca os lábios.',
    forWhom: 'quem quer um batom marcante para o dia a dia',
    keywords: ['batom', 'lábio', 'labio', 'vermelho', 'matte'],
  },
  {
    id: 'creme',
    name: 'Creme Hidratante Corporal',
    price: 54.9,
    description: 'Hidratação por 48h com toque seco e cheiro suave.',
    forWhom: 'pele seca do corpo',
    keywords: ['creme', 'hidratante', 'corpo', 'corporal', 'seca'],
  },
  {
    id: 'mascara',
    name: 'Máscara Capilar Reconstrução',
    price: 64.9,
    description: 'Reconstrói o fio em 3 minutos, ideal pós-química.',
    forWhom: 'cabelo com química ou quebradiço',
    keywords: ['máscara', 'mascara', 'reconstrução', 'reconstrucao', 'química', 'quimica'],
  },
  {
    id: 'protetor',
    name: 'Protetor Solar Facial FPS 50',
    price: 59.9,
    description: 'Proteção alta sem deixar a pele oleosa ou branca.',
    forWhom: 'uso diário no rosto',
    keywords: ['protetor', 'solar', 'fps', 'sol', 'proteção', 'protecao'],
  },
];

// ---------------------------------------------------------------------------
// CUPOM — regra simples e explicável: BELA10 dá 10% de desconto em compras
// a partir de R$ 50,00. Abaixo disso o cupom não vale (e o bot explica).
// ---------------------------------------------------------------------------
const COUPON = { code: 'BELA10', percent: 10, minPurchase: 50 };

function applyCoupon(price) {
  const eligible = price >= COUPON.minPurchase;
  const discount = eligible ? Math.round(price * COUPON.percent) / 100 : 0;
  return { eligible, discount, total: Math.round((price - discount) * 100) / 100 };
}

function mentionsCoupon(text) {
  return /(bela10|cupom)/i.test(text);
}

// Preço formatado em reais (ex: 89.9 -> "R$ 89,90").
function formatPrice(value) {
  return 'R$ ' + value.toFixed(2).replace('.', ',');
}

// ---------------------------------------------------------------------------
// INTENÇÕES — o bot descobre o que a cliente quer por palavras-chave.
// ---------------------------------------------------------------------------
function detectIntent(text) {
  const t = text.toLowerCase();
  if (/(quero comprar|vou querer|pode fechar|fechar|quero esse|pode reservar|vou levar)/.test(t)) return 'buy';
  if (/(bela10|cupom)/.test(t)) return 'coupon';
  if (/(caro|caríssimo|carissimo|muito dinheiro|desconto|barato|preço alto|preco alto)/.test(t)) return 'objection';
  if (/(obrigad|valeu|brigada)/.test(t)) return 'thanks';
  if (/(tchau|adeus|até mais|ate mais|fui)/.test(t)) return 'goodbye';
  if (/(oi|olá|ola|bom dia|boa tarde|boa noite|hey)/.test(t)) return 'greeting';
  if (/(preço|preco|quanto custa|valor|custa quanto)/.test(t)) return 'price';
  if (/(funciona|resultado|vale a pena|prova|depoimento|alguém usou|alguem usou)/.test(t)) return 'proof';
  if (/(vou pensar|depois eu vejo|mais tarde|não sei|nao sei)/.test(t)) return 'think';
  return 'unknown';
}

// Acha o produto do catálogo mencionado na mensagem (ou null).
function findProduct(text) {
  const t = text.toLowerCase();
  for (const p of PRODUCTS) {
    if (p.keywords.some((k) => t.includes(k))) return p;
  }
  return null;
}

// ---------------------------------------------------------------------------
// BOT — uma conversa tem um "estágio" que avança conforme a cliente fala.
// ---------------------------------------------------------------------------
const STAGES = ['greeting', 'need', 'recommend', 'objection', 'proof', 'closing', 'closed', 'followup'];

function createConversation() {
  return { stage: 'greeting', product: null, messages: 0, closed: false, couponApplied: false };
}

// Gera a resposta do bot para uma mensagem, dado o estado da conversa.
// Retorna { reply, stage, product, closed }.
function respond(conversation, text) {
  const intent = detectIntent(text);
  const product = findProduct(text) || conversation.product;
  conversation.messages += 1;
  if (product) conversation.product = product;

  let reply;
  let stage = conversation.stage;

  if (intent === 'goodbye') {
    reply = 'Obrigada por falar com a Bela Essência! Qualquer coisa, é só chamar. 💛';
  } else if (intent === 'thanks') {
    reply = 'Por nada! Fico à disposição. Quer que eu te ajude com mais alguma coisa?';
  } else if (intent === 'buy') {
    // Fechamento: confirma produto, preço e pagamento (com cupom, se houver).
    const p = conversation.product;
    const wantsCoupon = conversation.couponApplied || mentionsCoupon(text);
    if (p && wantsCoupon && !applyCoupon(p.price).eligible) {
      // Cupom abaixo do mínimo: não fecha no susto, explica e pede confirmação.
      reply = `O cupom ${COUPON.code} vale em compras a partir de ${formatPrice(COUPON.minPurchase)}, ` +
        `e o ${p.name} custa ${formatPrice(p.price)}. Quer fechar por ${formatPrice(p.price)} mesmo, ` +
        `ou prefere adicionar mais um item pra usar os ${COUPON.percent}%?`;
      stage = 'closing';
    } else if (p) {
      const { discount, total } = wantsCoupon ? applyCoupon(p.price) : { discount: 0, total: p.price };
      if (wantsCoupon) conversation.couponApplied = true;
      reply = `Perfeito! Vou fechar seu pedido: ${p.name} ` +
        (discount > 0
          ? `de ${formatPrice(p.price)} por ${formatPrice(total)} com o cupom ${COUPON.code} (-${formatPrice(discount)}). `
          : `por ${formatPrice(p.price)}. `) +
        `Você pode pagar no Pix, no cartão em até 3x sem juros ou no dinheiro. ` +
        `Me confirma o pagamento que já deixo tudo separado pra você! 🎉`;
      stage = 'closed';
      conversation.closed = true;
    } else {
      reply = 'Que ótimo! Me diz qual produto você quer levar que eu já fecho seu pedido.';
      stage = 'closing';
    }
  } else if (intent === 'coupon') {
    // Cupom: explica a regra e, se já há produto, aplica na hora.
    const p = conversation.product;
    if (!p) {
      reply = `Temos sim! O cupom ${COUPON.code} dá ${COUPON.percent}% de desconto em compras a partir de ` +
        `${formatPrice(COUPON.minPurchase)}. Me diz qual produto você quer que eu já calculo o preço com desconto.`;
      stage = 'need';
    } else if (applyCoupon(p.price).eligible) {
      const { discount, total } = applyCoupon(p.price);
      conversation.couponApplied = true;
      reply = `Cupom aplicado! 🎉 O ${p.name} sai de ${formatPrice(p.price)} por ${formatPrice(total)} ` +
        `(${COUPON.percent}% off = ${formatPrice(discount)} de desconto). Quer que eu feche o pedido assim?`;
      stage = 'closing';
    } else {
      reply = `O cupom ${COUPON.code} dá ${COUPON.percent}% em compras a partir de ${formatPrice(COUPON.minPurchase)}, ` +
        `e o ${p.name} custa ${formatPrice(p.price)} — ainda não atinge o mínimo. ` +
        `Se adicionar mais um item e passar de ${formatPrice(COUPON.minPurchase)}, o desconto entra na hora!`;
      stage = 'recommend';
    }
  } else if (intent === 'objection') {
    // Objeção de preço: custo-benefício + parcelamento (regra 4 do prompt).
    const p = conversation.product;
    if (p) {
      const perDay = (p.price / 60).toFixed(2).replace('.', ',');
      reply = `Entendo! O ${p.name} custa ${formatPrice(p.price)}, mas dura cerca de 2 meses usando todo dia — ` +
        `sai menos de R$ ${perDay} por dia. E dá pra parcelar em até 3x sem juros no cartão. ` +
        `Quer que eu reserve um pra você?`;
    } else {
      reply = 'Entendo! Me diz qual produto você estava olhando que eu te mostro o custo-benefício dele e as formas de pagamento.';
    }
    stage = 'objection';
  } else if (intent === 'price') {
    const p = conversation.product;
    if (p) {
      reply = `O ${p.name} custa ${formatPrice(p.price)}. ${p.description} Quer que eu te explique como usar?`;
      stage = 'recommend';
    } else {
      reply = 'Claro! Me diz qual produto você quer saber o preço — sérum, shampoo, batom, creme, máscara ou protetor solar?';
    }
  } else if (intent === 'proof') {
    // Prova: depoimento de outras clientes (fictício, da loja fictícia).
    const p = conversation.product;
    if (p) {
      reply = `Quem usa o ${p.name} adora! A maioria das clientes conta que viu resultado já nas primeiras semanas. ` +
        `Ele é um dos mais vendidos da loja justamente por isso. Quer garantir o seu?`;
    } else {
      reply = 'Nossos produtos são os mais vendidos da loja e as clientes sempre voltam pra comprar de novo. Me diz qual você quer conhecer que eu te mostro os detalhes!';
    }
    stage = 'proof';
  } else if (intent === 'think') {
    reply = 'Sem pressa! Fica à vontade pra pensar. Se ficar qualquer dúvida, é só me chamar — e se quiser, te aviso quando tiver uma promoção. 😊';
    stage = 'followup';
  } else if (product) {
    // A cliente mencionou um produto: recomenda e explica o benefício.
    // (Vem ANTES da saudação: "Oi, quanto custa o sérum?" deve responder
    // o preço, e não só devolver o "oi".)
    reply = `Ótima escolha! O ${product.name} custa ${formatPrice(product.price)} e é ideal para ${product.forWhom}. ` +
      `${product.description} Quer saber mais ou já quer garantir o seu?`;
    stage = 'recommend';
  } else if (intent === 'greeting' || conversation.stage === 'greeting') {
    reply = 'Olá! Seja bem-vinda à Bela Essência! 💛 Me conta: o que você está procurando hoje — cuidado com a pele, com o cabelo ou maquiagem?';
    stage = 'need';
  } else {
    reply = 'Pode me contar um pouquinho mais? Por exemplo: você procura algo para a pele, para o cabelo ou maquiagem? Assim eu te indico o produto certinho. 😊';
  }

  conversation.stage = stage;
  return { reply, stage, product: conversation.product, closed: conversation.closed, couponApplied: conversation.couponApplied };
}

// ---------------------------------------------------------------------------
// BATCHING — agrupa mensagens seguidas da cliente numa só resposta.
// Ideia (igual ao fix de delay do trabalho): quando a cliente manda várias
// mensagens em seguida, o bot ESPERA um pouco antes de responder. Se chegar
// outra mensagem nesse tempo, o relógio recomeça. Só quando ela para de
// digitar é que o bot responde — uma única vez, com o contexto completo.
// ---------------------------------------------------------------------------
function createBatcher({ delayMs = 1500, onReply }) {
  let pending = [];       // mensagens esperando
  let timer = null;       // relógio do delay
  let conversation = createConversation();

  function flush() {
    timer = null;
    const combined = pending.join(' ');
    pending = [];
    const result = respond(conversation, combined);
    onReply(result.reply, result);
  }

  return {
    // Recebe uma mensagem da cliente (não responde na hora: agenda o flush).
    receive(text) {
      pending.push(text);
      if (timer) clearTimeout(timer); // chegou mais uma: recomeça o relógio
      timer = setTimeout(flush, delayMs);
    },
    // Para testes: responde imediatamente com tudo que está pendente.
    flushNow() {
      if (timer) { clearTimeout(timer); flush(); }
    },
    getConversation() { return conversation; },
    reset() {
      if (timer) clearTimeout(timer);
      pending = [];
      conversation = createConversation();
    },
  };
}

// Lê o roteiro (prompt.txt) — o bot "estuda" o roteiro antes de atender.
function loadPrompt() {
  return fs.readFileSync(path.join(__dirname, 'prompt.txt'), 'utf8');
}

module.exports = {
  PRODUCTS, COUPON, applyCoupon, mentionsCoupon, formatPrice, detectIntent, findProduct,
  createConversation, respond, createBatcher, loadPrompt, STAGES,
};
