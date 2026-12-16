# Chatbot de Vendas — Bela Essência 💄

![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat&logo=express&logoColor=white)
![Testes](https://img.shields.io/badge/testes-15%20passando-brightgreen?style=flat)

Chatbot de atendimento e vendas para WhatsApp, feito do zero como projeto
de estudo. Ele simula a atendente virtual de uma loja fictícia de beleza
e conduz a cliente da saudação até o fechamento da venda.

> **Projeto original de estudo.** Não usa código, prompts, dados ou
> conversas de nenhuma empresa: o catálogo, o roteiro e a lógica foram
> criados do zero para este projeto.

## Como funciona (o fluxo de uma mensagem)

```
Cliente digita no WhatsApp
        │
        ▼
POST /api/chat  (server.js)
        │
        ▼
bot.js — descobre a intenção e o estágio da conversa
        │
        ▼
Resposta seguindo o roteiro (prompt.txt)
        │
        ▼
Cliente recebe a resposta
```

1. **Cliente** manda a mensagem no painel (que imita o WhatsApp).
2. **API** (`server.js`) recebe em `POST /api/chat` e salva no histórico.
3. **Bot** (`bot.js`) descobre a intenção por palavras-chave (saudação,
   preço, objeção, compra...) e vê em que estágio a conversa está.
4. O bot responde seguindo o **roteiro** (`prompt.txt`): apresentação,
   dúvida, objeção de preço, prova, fechamento e follow-up.
5. A resposta volta para a cliente, e as **estatísticas** são atualizadas.

## O que o bot sabe fazer

- **Roteiro de vendas em etapas** — apresentação, necessidade, recomendação,
  objeção de preço, prova, fechamento e follow-up.
- **Objeção de preço** — responde com custo-benefício (preço por dia de uso)
  e parcelamento, em vez de discutir.
- **Batching (agrupar mensagens)** — quando a cliente manda várias mensagens
  seguidas, o bot espera um pouco antes de responder. Se chegar outra
  mensagem nesse tempo, o relógio recomeça. Só quando ela para de digitar
  o bot responde uma única vez, com o contexto completo. É o mesmo tipo
  de correção de delay usada em IAs de vendas reais.
- **Roteiro em texto simples** (`prompt.txt`) — instrução, contexto, regras
  e exemplos do certo e do errado, para ler e explicar facilmente.
- **Cupom de desconto com regra** — o cupom `BELA10` dá 10% em compras a
  partir de R$ 50,00: o bot calcula o preço com desconto, aplica no
  fechamento e, abaixo do mínimo, explica a regra em vez de fechar no susto.
- **Estatísticas de conversão** — conversas, mensagens, vendas fechadas,
  taxa de conversão e cupons usados.

## Arquivos

| Arquivo | O que faz |
| --- | --- |
| `server.js` | API em Node.js + Express e persistência em `data.json` |
| `bot.js` | Lógica do bot: catálogo, intenções, estágios e batching |
| `prompt.txt` | Roteiro de vendas em texto simples |
| `public/` | Painel estilo WhatsApp (chat, catálogo e estatísticas) |
| `server.test.js` | Testes automatizados |
| `package.json` | Dependências e scripts |

## API

| Rota | O que faz |
| --- | --- |
| `GET /api/health` | Verificação de saúde da API (para monitoramento) |
| `POST /api/chat` | Envia `{ "message": "..." }` e recebe a resposta do bot |
| `GET /api/products` | Lista o catálogo da loja fictícia |
| `GET /api/stats` | Conversas, mensagens, vendas fechadas, conversão e cupons usados |
| `GET /api/history` | Histórico da conversa atual |
| `POST /api/reset` | Zera conversas, estatísticas e histórico |

## Como rodar

```bash
npm install
npm start
# abra http://localhost:3000
```

Testes:

```bash
npm test
```

São 15 testes automatizados com o test runner do próprio Node: catálogo, intenções, roteiro de vendas, batching, cupom `BELA10`, API completa e health check.

## Tecnologias

- Node.js + Express
- JavaScript puro (sem frameworks no front-end)
- Dados salvos em `data.json` (não vai para o Git)

## Autor

Willian Muller — [@WillMuller](https://github.com/WillMuller)
