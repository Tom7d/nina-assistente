// =====================================================================
//  SKILL DA ALEXA — só repassa o que você fala pro "cérebro" (Apps Script)
//  e fala a resposta. Cole no arquivo lambda/index.js da skill Alexa-hosted.
// =====================================================================
const Alexa = require('ask-sdk-core');
const https = require('https');

// ======== PREENCHA ========
const URL_CEREBRO = 'COLE_A_URL_DO_APP_DA_WEB'; // termina em /exec
const SENHA = 'COLE_SUA_SENHA'; // a mesma do Code.gs
// ==========================

function pedir(url, metodo, corpo, saltos = 0) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const dados = corpo ? JSON.stringify(corpo) : null;
    const req = https.request({
      hostname: u.hostname, path: u.pathname + u.search, method: metodo,
      headers: dados ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(dados) } : {},
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && saltos < 5) {
        res.resume();
        return pedir(res.headers.location, 'GET', null, saltos + 1).then(resolve, reject);
      }
      let txt = '';
      res.on('data', c => (txt += c));
      res.on('end', () => { try { resolve(JSON.parse(txt)); } catch (e) { reject(new Error('resposta inválida')); } });
    });
    req.on('error', reject);
    req.setTimeout(7000, () => req.destroy(new Error('demorou')));
    if (dados) req.write(dados);
    req.end();
  });
}

const cerebro = corpo => pedir(URL_CEREBRO, 'POST', Object.assign({ senha: SENHA }, corpo));

function limpar(t) {
  return String(t || '').replace(/&/g, ' e ').replace(/[<>*#_]/g, '').trim();
}

function responder(h, fala, encerrar) {
  const r = h.responseBuilder.speak(limpar(fala));
  if (encerrar) return r.withShouldEndSession(true).getResponse();
  return r.reprompt('Pode falar.').getResponse();
}

const AbrirHandler = {
  canHandle: h => Alexa.getRequestType(h.requestEnvelope) === 'LaunchRequest',
  async handle(h) {
    try {
      const r = await cerebro({ tipo: 'abrir' });
      return responder(h, r.fala || 'Oi! Pode falar.', false);
    } catch (e) {
      return responder(h, 'Oi! Tô com problema pra conectar agora, mas pode falar.', false);
    }
  },
};

const ConversarHandler = {
  canHandle: h => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' &&
    ['ConversarIntent', 'AMAZON.HelpIntent'].includes(Alexa.getIntentName(h.requestEnvelope)),
  async handle(h) {
    const nome = Alexa.getIntentName(h.requestEnvelope);
    const texto = nome === 'AMAZON.HelpIntent' ? 'o que você sabe fazer?'
      : Alexa.getSlotValue(h.requestEnvelope, 'texto');
    if (!texto) return responder(h, 'Não entendi, fala de novo?', false);
    try {
      const r = await cerebro({ tipo: 'fala', texto });
      return responder(h, r.fala || 'Beleza.', r.encerrar);
    } catch (e) {
      return responder(h, 'Demorei pra pensar. Fala de novo?', false);
    }
  },
};

const SairHandler = {
  canHandle: h => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' &&
    ['AMAZON.StopIntent', 'AMAZON.CancelIntent', 'AMAZON.NavigateHomeIntent'].includes(Alexa.getIntentName(h.requestEnvelope)),
  handle: h => responder(h, 'Falou! Tô por aqui.', true),
};

const NaoEntendiHandler = {
  canHandle: h => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' &&
    Alexa.getIntentName(h.requestEnvelope) === 'AMAZON.FallbackIntent',
  handle: h => responder(h, 'Não entendi, fala de novo?', false),
};

const FimHandler = {
  canHandle: h => Alexa.getRequestType(h.requestEnvelope) === 'SessionEndedRequest',
  handle: h => h.responseBuilder.getResponse(),
};

const ErroHandler = {
  canHandle: () => true,
  handle: (h, erro) => { console.error(erro); return responder(h, 'Deu um probleminha. Tenta de novo?', false); },
};

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(AbrirHandler, ConversarHandler, SairHandler, NaoEntendiHandler, FimHandler)
  .addErrorHandlers(ErroHandler)
  .lambda();
