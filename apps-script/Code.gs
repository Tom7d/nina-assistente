// =====================================================================
//  ASSISTENTE PESSOAL — "cérebro" que roda de graça no Google Apps Script
//  Guarda a escala, agenda os avisos, conversa com a IA (Gemini),
//  faz a Alexa falar (Voice Monkey) e manda notificação pro celular (ntfy).
// =====================================================================

// ======================= CONFIGURAÇÃO (preencha) =======================
const CFG = {
  NOME: 'Nina',                       // nome da assistente
  USUARIO: 'SEU_NOME',                // como ela te chama
  INVOCACAO: 'minha assistente',      // o que você fala depois de "Alexa, abre..."
  SENHA: 'TROQUE-POR-UMA-SENHA-GRANDE-E-SEM-ESPACO', // mesma senha na skill e no celular

  GEMINI_KEY: 'COLE_A_CHAVE_DO_GEMINI',
  GEMINI_MODEL: 'gemini-flash-lite-latest', // confira o nome no Google AI Studio

  VM_TOKEN: 'COLE_O_TOKEN_DO_VOICE_MONKEY',
  VM_SPEAKER: 'ID_DO_SPEAKER',        // device "Speaker" do Voice Monkey (pra Alexa falar)
  VM_ABRIR: 'ID_DO_ROUTINE_TRIGGER',  // device "Routine Trigger" que abre a skill

  NTFY_TOPICO: 'COLE_UM_NOME_ALEATORIO_GRANDE', // ex.: meu-nome-lembretes-x7k2q9

  LAT: 0, LON: 0,                     // latitude e longitude da sua cidade (previsão do tempo)
  SILENCIO_INICIO: 1, SILENCIO_FIM: 9, // horário de silêncio na Alexa (1h às 9h)
  HORA_ESCALA: 17,                    // hora que ela pergunta a escala
  HORA_QUARTO: 12,                    // a partir de que hora pergunta do quarto

  LIVE_DIA: 0,                        // 1=segunda ... 6=sábado, 7=domingo (0 = sem live fixa)
  LIVE_HORA: '20:00',
  LIVE_TEXTO: 'sem dia fixo',
  LIMITE_JOGO_HORAS: 2,
};
// =======================================================================

const TZ = 'America/Sao_Paulo';
const DIAS = ['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

// ---------- datas ----------
function pad(n) { return String(n).padStart(2, '0'); }
function hoje(d) { return Utilities.formatDate(d || new Date(), TZ, 'yyyy-MM-dd'); }
function horaNum() { return Number(Utilities.formatDate(new Date(), TZ, 'H')); }
function diaSemana(d) { return Number(Utilities.formatDate(d || new Date(), TZ, 'u')); }
function dataHora(data, hhmm) { return new Date(data + 'T' + hhmm + ':00-03:00'); }
function somaDias(data, n) { return hoje(new Date(dataHora(data, '12:00').getTime() + n * 864e5)); }
function fmt(ms) { return Utilities.formatDate(new Date(ms), TZ, 'yyyy-MM-dd HH:mm'); }
function emSilencio(h) {
  const a = CFG.SILENCIO_INICIO, b = CFG.SILENCIO_FIM;
  return a > b ? (h >= a || h < b) : (h >= a && h < b);
}

// ---------- estado (memória) ----------
const PADRAO = {
  emCasa: true, modo: 'normal', modoAte: 0, silencioAte: 0,
  escala: {}, avisos: [], feitos: {}, descansos: [],
  pergunta: { data: '', tentativas: 0, proxima: 0, respondida: false },
  quarto: { data: '', tentativas: 0, proxima: 0 },
  botas: false, posTurno: false, pendente: '',
  tarefas: [], compras: [], ideias: [], dores: [], turnos: [], metas: [], datas: [], contas: [],
  historico: [], falas: [], bomDia: '', diario: '', liveAvisada: '',
};

function lerEstado() {
  const p = PropertiesService.getScriptProperties().getProperties();
  const est = JSON.parse(JSON.stringify(PADRAO));
  for (const k of Object.keys(PADRAO)) if (p[k] !== undefined) est[k] = JSON.parse(p[k]);
  return est;
}

function salvarEstado(est) {
  const limite = somaDias(hoje(), -14);
  for (const k of Object.keys(est.escala)) if (k < limite) delete est.escala[k];
  for (const k of Object.keys(est.feitos)) if (k < limite) delete est.feitos[k];
  est.descansos = est.descansos.filter(d => d >= limite);
  est.historico = est.historico.slice(-12);
  est.avisos = est.avisos.sort((a, b) => a.quando - b.quando).slice(0, 60);
  est.falas = est.falas.filter(t => t > Date.now() - 3600e3);
  for (const k of ['tarefas', 'compras', 'ideias', 'dores', 'turnos', 'metas', 'datas', 'contas'])
    est[k] = est[k].slice(-30);
  const out = {};
  for (const k of Object.keys(PADRAO)) out[k] = JSON.stringify(est[k]);
  PropertiesService.getScriptProperties().setProperties(out);
}

function addHist(est, quem, texto) {
  est.historico.push({ q: quem, t: String(texto).slice(0, 400), h: fmt(Date.now()) });
}

// ---------- saídas: Alexa e celular ----------
function vm(rota, corpo) {
  if (!CFG.VM_TOKEN || CFG.VM_TOKEN.startsWith('COLE')) return;
  try {
    UrlFetchApp.fetch('https://api-v3.voicemonkey.io/' + rota, {
      method: 'post', contentType: 'application/json; charset=utf-8',
      headers: { Authorization: 'Bearer ' + CFG.VM_TOKEN },
      payload: JSON.stringify(corpo), muteHttpExceptions: true,
    });
  } catch (e) { console.error('Voice Monkey', e); }
}
function alexaFalar(texto) { vm('announce', { device: CFG.VM_SPEAKER, speech: texto }); }
function alexaAbrirSkill() { vm('trigger', { device: CFG.VM_ABRIR }); }

function celular(texto) {
  if (!CFG.NTFY_TOPICO || CFG.NTFY_TOPICO.startsWith('COLE')) return;
  try {
    UrlFetchApp.fetch('https://ntfy.sh/' + CFG.NTFY_TOPICO, {
      method: 'post', contentType: 'text/plain; charset=utf-8',
      payload: texto, headers: { Title: CFG.NOME }, muteHttpExceptions: true,
    });
  } catch (e) { console.error('ntfy', e); }
}

function podeAlexa(est, trabalho) {
  if (!est.emCasa) return false;
  if (trabalho) return true; // aviso de trabalho sempre pode
  if (est.modo === 'silencio' || est.modo === 'visita') return false;
  if (emSilencio(horaNum()) || Date.now() < est.silencioAte) return false;
  return est.falas.filter(t => t > Date.now() - 3600e3).length < 3; // anti-chatice
}

// Aviso simples (não espera resposta)
function avisar(est, texto, trabalho) {
  if (podeAlexa(est, trabalho)) {
    alexaFalar(texto);
    if (!trabalho) est.falas.push(Date.now());
    if (trabalho) celular(texto);
  } else celular(texto);
  addHist(est, CFG.NOME, texto);
}

// Pergunta (abre a skill pra você responder)
function perguntar(est, texto, trabalho) {
  if (podeAlexa(est, trabalho)) {
    est.pendente = texto;
    alexaAbrirSkill();
    if (!trabalho) est.falas.push(Date.now());
  } else {
    celular(texto + ' (pra responder: no app Alexa, fala "abre ' + CFG.INVOCACAO + '")');
    addHist(est, CFG.NOME, texto);
  }
}

// ---------- clima (Open-Meteo, grátis e sem cadastro) ----------
function clima() {
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + CFG.LAT + '&longitude=' + CFG.LON +
      '&hourly=precipitation_probability,temperature_2m&forecast_days=2&timezone=America%2FSao_Paulo';
    const j = JSON.parse(UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText());
    const agoraIso = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:00");
    const i = Math.max(0, j.hourly.time.indexOf(agoraIso));
    const chuva = Math.max(...j.hourly.precipitation_probability.slice(i, i + 8));
    const temp = Math.max(...j.hourly.temperature_2m.slice(i, i + 8));
    let t = '';
    if (chuva >= 50) t += 'Pode chover, leva a capa. ';
    if (temp >= 32) t += 'Vai fazer calor, leva mais água. ';
    return t;
  } catch (e) { return ''; }
}

// ---------- escala e avisos automáticos ----------
function agendarTurno(est, data, inicio, fim) {
  est.escala[data] = { tipo: 'trabalho', inicio: inicio, fim: fim || '' };
  est.avisos = est.avisos.filter(a => a.turno !== data);
  const t = dataHora(data, inicio).getTime();
  const add = (min, obj) => {
    const q = t - min * 60e3;
    if (q > Date.now()) est.avisos.push(Object.assign({ quando: q, turno: data }, obj));
  };
  const along = 'Faltam 2 horas pra você sair. Bora alongar o corpo uns 10 minutinhos? Depois você descansa até a hora.';
  add(135, { texto: along, pergunta: true, habito: 'alongamento' });
  add(120, { texto: 'E o alongamento, bora? São só uns minutinhos.', pergunta: true, habito: 'alongamento' });
  add(60, { texto: 'Falta 1 hora pro trabalho.', trabalho: true });
  add(15, { texto: 'Hora de sair!', trabalho: true, saida: true });
}

function marcarRespondida(est) {
  if (est.pergunta.data === hoje()) est.pergunta.respondida = true;
}

function aplicarAcoes(est, acoes) {
  const d = hoje();
  for (const a of acoes || []) {
    try {
      switch (a.tipo) {
        case 'salvar_escala': agendarTurno(est, a.data, a.inicio, a.fim); marcarRespondida(est); break;
        case 'folga':
        case 'cancelar_turno':
          est.escala[a.data] = { tipo: a.tipo === 'folga' ? 'folga' : 'cancelado' };
          est.avisos = est.avisos.filter(x => x.turno !== a.data);
          marcarRespondida(est); break;
        case 'agendar_aviso': {
          const s = String(a.quando);
          const q = new Date(s.length <= 16 ? s + ':00-03:00' : s).getTime();
          if (q > Date.now()) est.avisos.push({ quando: q, texto: a.texto, pergunta: !!a.pergunta });
          break;
        }
        case 'registrar_turno': est.turnos.push({ data: a.data, peso: a.peso }); break;
        case 'dia_descanso': est.descansos.push(a.data); break;
        case 'marcar_feito': (est.feitos[d] = est.feitos[d] || {})[a.habito] = true; break;
        case 'botas_em_casa': est.botas = !!a.valor; break;
        case 'registrar_dor': est.dores.push({ data: d, local: a.local }); break;
        case 'anotar_tarefa': est.tarefas.push(a.texto); break;
        case 'concluir_tarefa': est.tarefas = est.tarefas.filter(t => !t.toLowerCase().includes(String(a.texto).toLowerCase())); break;
        case 'lista_compras': est.compras.push(a.item); break;
        case 'remover_compras':
          est.compras = a.item ? est.compras.filter(c => c.toLowerCase() !== String(a.item).toLowerCase()) : []; break;
        case 'ideia_live': est.ideias.push(a.texto); break;
        case 'meta':
          est.metas = est.metas.filter(m => m.texto !== a.texto);
          est.metas.push({ texto: a.texto, progresso: a.progresso || '' }); break;
        case 'data_importante': est.datas.push({ nome: a.nome, dia: a.dia }); break;
        case 'conta':
          est.contas = est.contas.filter(c => c.nome !== a.nome);
          est.contas.push({ nome: a.nome, dia: Number(a.dia) }); break;
        case 'modo':
          est.modo = a.valor;
          est.modoAte = a.valor === 'dia_ruim' ? dataHora(somaDias(d, 1), '05:00').getTime() : 0; break;
        case 'silenciar': est.silencioAte = Date.now() + (a.minutos || 60) * 60e3; break;
      }
    } catch (e) { console.error('ação', a, e); }
  }
}

// ---------- IA (Gemini) ----------
function contexto(est) {
  const d = hoje();
  const escala = {};
  for (let i = -1; i <= 7; i++) { const k = somaDias(d, i); if (est.escala[k]) escala[k] = est.escala[k]; }
  const habitos = {};
  for (let i = 0; i < 14; i++) { const k = somaDias(d, -i); if (est.feitos[k]) habitos[k] = est.feitos[k]; }
  return {
    agora: DIAS[diaSemana()] + ', ' + fmt(Date.now()),
    emCasa: est.emCasa, modo: est.modo,
    escala: escala, escalaDeHojeRespondida: est.pergunta.respondida,
    diasDeDescanso: est.descansos,
    habitosUltimosDias: habitos,
    trouxeBotas: est.botas, voltandoDoTrabalho: est.posTurno,
    ultimosTurnos: est.turnos.slice(-7), dores: est.dores.slice(-10),
    tarefas: est.tarefas, compras: est.compras, ideiasLive: est.ideias.slice(-10),
    metas: est.metas, datasImportantes: est.datas, contas: est.contas,
    avisosAgendados: est.avisos.slice(0, 12).map(a => fmt(a.quando) + ' ' + a.texto),
  };
}

function chamarIA(est, mensagem) {
  if (!CFG.GEMINI_KEY || CFG.GEMINI_KEY.startsWith('COLE')) return null;
  const conversa = est.historico.map(m => m.h + ' ' + m.q + ': ' + m.t).join('\n');
  const texto = 'CONTEXTO ATUAL (do sistema):\n' + JSON.stringify(contexto(est)) +
    '\n\nCONVERSA RECENTE:\n' + (conversa || '(nenhuma)') + '\n\n' + mensagem;
  const corpo = {
    systemInstruction: { parts: [{ text: promptFinal() }] },
    contents: [{ role: 'user', parts: [{ text: texto }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
  };
  try {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' +
      CFG.GEMINI_MODEL + ':generateContent', {
      method: 'post', contentType: 'application/json',
      headers: { 'x-goog-api-key': CFG.GEMINI_KEY },
      payload: JSON.stringify(corpo), muteHttpExceptions: true,
    });
    if (r.getResponseCode() !== 200) { console.error('Gemini', r.getContentText()); return null; }
    const j = JSON.parse(r.getContentText());
    const saida = j.candidates[0].content.parts.map(p => p.text || '').join('');
    const o = JSON.parse(saida);
    if (!o.fala) return null;
    o.acoes = o.acoes || [];
    return o;
  } catch (e) { console.error('Gemini', e); return null; }
}

// Plano B: se a IA falhar, entende pelo menos a escala
function planoB(texto) {
  const t = texto.toLowerCase();
  if (/folga|n[aã]o vou trabalhar|n[aã]o trabalho/.test(t))
    return { fala: 'Beleza, anotei folga hoje.', acoes: [{ tipo: 'folga', data: hoje() }] };
  const m = t.match(/(\d{1,2})\s*(?:h|:|horas?)?\s*(\d{2})?/);
  if (m && /trabalh|vou|escala|entro|turno/.test(t)) {
    const hhmm = pad(m[1]) + ':' + (m[2] || '00');
    let data = /amanh/.test(t) ? somaDias(hoje(), 1) : hoje();
    if (dataHora(data, hhmm).getTime() < Date.now()) data = somaDias(data, 1);
    return {
      fala: 'Anotado, trabalho às ' + hhmm + '. Te aviso uma hora antes e na hora de sair.',
      acoes: [{ tipo: 'salvar_escala', data: data, inicio: hhmm }],
    };
  }
  return { fala: 'Tô com dificuldade pra pensar agora, mas seus avisos de trabalho continuam funcionando.', acoes: [] };
}

function conversar(est, texto) {
  addHist(est, 'Ele', texto);
  const r = chamarIA(est, 'ELE DISSE: ' + texto) || planoB(texto);
  aplicarAcoes(est, r.acoes);
  addHist(est, CFG.NOME, r.fala);
  return { fala: r.fala, encerrar: !!r.encerrar };
}

// ---------- eventos ----------
function abrir(est) {
  if (est.pendente) {
    const fala = est.pendente;
    est.pendente = '';
    addHist(est, CFG.NOME, fala);
    return { fala: fala };
  }
  if (est.bomDia !== hoje() && horaNum() >= 5) {
    est.bomDia = hoje();
    const r = chamarIA(est, 'EVENTO: é a primeira conversa dele hoje. Dê bom dia com um resumo curto do dia.');
    if (r) { aplicarAcoes(est, r.acoes); addHist(est, CFG.NOME, r.fala); return { fala: r.fala }; }
  }
  return { fala: 'Oi! Pode falar.' };
}

function mudouLocal(est, emCasa) {
  est.emCasa = emCasa;
  if (!emCasa) {
    if (est.compras.length) celular('Lista de compras: ' + est.compras.join(', ') + '.');
    return { ok: true };
  }
  const evento = est.posTurno
    ? 'EVENTO: ele acabou de chegar em casa voltando do trabalho. Dê boas-vindas e pergunte se trouxe as botas.'
    : 'EVENTO: ele acabou de chegar em casa. Dê boas-vindas curtas e diga o que está pendente, se tiver.';
  const r = chamarIA(est, evento) ||
    { fala: est.posTurno ? 'Bem-vindo! Trouxe as botas hoje?' : 'Bem-vindo de volta!', acoes: [] };
  est.posTurno = false;
  aplicarAcoes(est, r.acoes);
  perguntar(est, r.fala, false);
  return { ok: true };
}

// ---------- relógio (roda a cada 5 minutos) ----------
function tick() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const est = lerEstado();
    const agora = Date.now(), d = hoje(), h = horaNum();
    if (est.modoAte && agora > est.modoAte) { est.modo = 'normal'; est.modoAte = 0; }

    // avisos que venceram
    const vencidos = est.avisos.filter(a => a.quando <= agora);
    est.avisos = est.avisos.filter(a => a.quando > agora);
    for (const a of vencidos) {
      if (agora - a.quando > 2 * 3600e3) continue;                       // atrasado demais
      if (a.habito && est.feitos[d] && est.feitos[d][a.habito]) continue; // já fez
      if (!a.trabalho && est.modo === 'dia_ruim') continue;             // dia ruim: só trabalho
      let texto = a.texto;
      if (a.saida) {
        texto = 'Hora de sair! ' + (est.botas ? 'Não esquece as botas! ' : '') + clima() + 'Bom trabalho!';
        est.botas = false;
        est.posTurno = true;
      }
      a.pergunta ? perguntar(est, texto, !!a.trabalho) : avisar(est, texto, !!a.trabalho);
    }

    verificarEscala(est, d, agora);
    verificarQuarto(est, d, h, agora);
    verificarLive(est, d, agora);
    verificarDiario(est, d, h);
    salvarEstado(est);
  } finally { lock.releaseLock(); }
}

function verificarEscala(est, d, agora) {
  if (est.pergunta.data !== d)
    est.pergunta = { data: d, tentativas: 0, proxima: dataHora(d, pad(CFG.HORA_ESCALA) + ':00').getTime(), respondida: false };
  const p = est.pergunta;
  if (p.respondida || agora < p.proxima) return;
  if (p.tentativas >= 4) {
    if (!p.avisouCelular) { celular('Ainda não sei sua escala. Quando souber, me fala!'); p.avisouCelular = true; }
    return;
  }
  p.tentativas++;
  p.proxima = agora + 30 * 60e3;
  perguntar(est, p.tentativas === 1 ? 'E aí, saiu a escala? Vai trabalhar?' : 'Ainda não me falou: saiu a escala?', true);
}

function verificarQuarto(est, d, h, agora) {
  if (est.quarto.data !== d)
    est.quarto = { data: d, tentativas: 0, proxima: dataHora(d, pad(CFG.HORA_QUARTO) + ':00').getTime() };
  const q = est.quarto;
  if ((est.feitos[d] || {}).quarto || q.tentativas >= 3 || agora < q.proxima) return;
  if (est.modo === 'dia_ruim' || !podeAlexa(est, false)) { q.proxima = agora + 3600e3; return; }
  q.tentativas++;
  q.proxima = agora + 3 * 3600e3;
  perguntar(est, 'Rapidinho: o quarto tá arrumado hoje?', false);
}

function verificarLive(est, d, agora) {
  if (!CFG.LIVE_DIA || est.liveAvisada === d || diaSemana() !== CFG.LIVE_DIA) return;
  const t = dataHora(d, CFG.LIVE_HORA).getTime();
  if (agora < t - 30 * 60e3 || agora > t) return;
  est.liveAvisada = d;
  const ontem = est.turnos.find(x => x.data === somaDias(d, -1));
  const cansado = (ontem && ontem.peso >= 4) || (est.escala[d] && est.escala[d].tipo === 'trabalho');
  perguntar(est, cansado
    ? 'Daqui a meia hora é a live. Você trabalhou pesado, quer fazer hoje ou prefere mudar o dia?'
    : 'Daqui a meia hora é a live! Quer ouvir as ideias que você guardou?', false);
}

function verificarDiario(est, d, h) {
  if (est.diario === d || h < 10) return;
  est.diario = d;
  const dia = Number(d.slice(8));
  for (const c of est.contas) {
    if (c.dia - dia === 3) avisar(est, 'Daqui a 3 dias vence ' + c.nome + '.', false);
    if (c.dia === dia) perguntar(est, 'Hoje vence ' + c.nome + '. Já pagou?', false);
  }
  const em3 = somaDias(d, 3).slice(5), hj = d.slice(5);
  for (const x of est.datas) {
    if (x.dia === em3) avisar(est, 'Daqui a 3 dias é ' + x.nome + '.', false);
    if (x.dia === hj) avisar(est, 'Hoje é ' + x.nome + '!', false);
  }
}

// ---------- porta de entrada (skill da Alexa e celular chamam aqui) ----------
// Marca d'água: o crédito do autor fica preso ao funcionamento.
// Apague MARCA e o assistente para de responder (CFG.MARCA é usada no doPost).
const MARCA = '🦊 Tom7D';

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    Logger.log('Assistente ' + CFG.NOME + ' — ' + MARCA);
    const req = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (req.senha !== CFG.SENHA) return json({ erro: 'senha errada' });
    const est = lerEstado();
    let res = { ok: true };
    if (req.tipo === 'abrir') res = abrir(est);
    else if (req.tipo === 'fala') res = conversar(est, String(req.texto || ''));
    else if (req.tipo === 'local') res = mudouLocal(est, req.emCasa === true || req.emCasa === 'true');
    salvarEstado(est);
    return json(res);
  } finally { lock.releaseLock(); }
}
function doGet() { return json({ ok: true, nome: CFG.NOME }); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- rode estas funções pelo editor ----------
function instalar() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  Logger.log('Relógio instalado: roda a cada 5 minutos.');
}
function testarIA() { Logger.log(JSON.stringify(chamarIA(lerEstado(), 'ELE DISSE: oi, tudo bem?'))); }
function testarAlexaFalar() { alexaFalar('Teste! Se você ouviu isso, o sistema consegue falar na Alexa.'); }
function testarAbrirSkill() { const est = lerEstado(); est.pendente = 'Teste! Se eu abri sozinha, deu certo. Fala qualquer coisa.'; salvarEstado(est); alexaAbrirSkill(); }
function testarCelular() { celular('Teste! Se chegou no celular, deu certo.'); }
function zerarMemoria() { PropertiesService.getScriptProperties().deleteAllProperties(); }

// Exemplo: carrega metas iniciais na memória (edite e rode uma vez pelo editor)
function carregarInicial() {
  const est = lerEstado();
  est.metas = [
    { texto: 'Arrumar o quarto todo dia (versão rápida de 5 min vale em dia cansado)', progresso: 'começando' },
    { texto: 'Começar a correr: 10 minutos nos dias de folga', progresso: '0 corridas' },
    { texto: 'Alongar 2h15 antes de cada turno', progresso: 'começando' },
    { texto: 'Jogar no máximo 3 horas de lazer por dia (live não conta)', progresso: 'começando' },
  ];
  salvarEstado(est);
  Logger.log('Metas carregadas: ' + est.metas.length);
}
