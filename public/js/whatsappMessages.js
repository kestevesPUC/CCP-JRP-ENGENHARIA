import { brl, dt } from './format.js';

const COMPANY = 'JRP Engenharia';

const DAY_MS = 86_400_000;
const daysBetween = (fromIso, toIso) => Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS);

const LOWERCASE_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const UPPERCASE_WORDS = new Set(['ltda', 'me', 'epp', 'eireli', 'mei', 'cia', 's/a', 's.a.', 'sa']);
const COMPANY_NAME = /\b(ltda|s\/a|s\.a\.|eireli|epp|me|mei|cia|comercio|comércio|construtora|engenharia|servicos|serviços|transportes|materiais|sistemas|empresa)\b/i;

/** "RIO DE AREIA E BRITA LTDA" → "Rio de Areia e Brita LTDA". */
const properName = (text) => String(text || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  .map((word, i) => {
    if (UPPERCASE_WORDS.has(word)) return word.toUpperCase();
    if (i > 0 && LOWERCASE_WORDS.has(word)) return word;
    return word.charAt(0).toUpperCase() + word.slice(1);
  }).join(' ');

const sentence = (text) => {
  const t = String(text || '').trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** WhatsApp coloca em negrito o texto entre asteriscos. */
const bold = (text) => `*${text}*`;

/** "Bom dia" até 11h59, "Boa tarde" até 17h59 e "Boa noite" no restante, pelo relógio do computador. */
export function saudacaoDoDia(agora = new Date()) {
  const hour = agora.getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Empresas são saudadas pelo nome em negrito ("equipe da *Empresa X*"); pessoas, pelo primeiro nome. */
function greeting(name, agora) {
  const clean = String(name || '').trim();
  const salutation = saudacaoDoDia(agora);
  if (!clean) return `${salutation}!`;
  return COMPANY_NAME.test(clean) ? `${salutation}, equipe da ${bold(properName(clean))}!` : `${salutation}, ${properName(clean.split(/\s+/)[0])}!`;
}

const lines = (...parts) => parts.join('\n');
const detail = (label, value) => `• ${label}: ${value}`;

/** Mensagem ao FORNECEDOR sobre um título a pagar: pagamento programado, em regularização ou já efetuado. */
export function mensagemFornecedor(titulo, hoje, agora = new Date()) {
  const abertura = lines(greeting(titulo.fornecedor, agora), '', `Aqui é da ${bold(COMPANY)}.`, '');
  const dados = [detail('Documento', titulo.docum), detail('Descrição', sentence(titulo.histo)), detail('Valor', brl(titulo.valor))];
  const fecho = ['', 'Qualquer dúvida, estamos à disposição.'];

  if (titulo.baixa) {
    return lines(abertura, 'Informamos que o pagamento abaixo foi efetuado:', '', ...dados, detail('Pago em', dt(titulo.baixa.dtpag)), ...fecho);
  }
  const venc = titulo.dtrep || titulo.dtvec;
  if (venc < hoje) {
    return lines(abertura, 'Sobre o título abaixo, estamos providenciando a regularização e retornaremos com a data do pagamento:', '', ...dados, detail('Vencimento', dt(venc)), ...fecho);
  }
  return lines(abertura, 'Informamos que o pagamento abaixo está programado:', '', ...dados, detail('Vencimento', dt(venc)), ...fecho);
}

/** Mensagem de COBRANÇA ao devedor (cliente) por um título a receber em aberto. */
export function mensagemCobranca(titulo, hoje, agora = new Date()) {
  const abertura = lines(greeting(titulo.clienteNome, agora), '', `Aqui é da ${bold(COMPANY)}.`, '');
  const atraso = daysBetween(titulo.dtvec, hoje);
  const situacao = atraso > 0 ? `Vencido há ${atraso} ${atraso === 1 ? 'dia' : 'dias'}` : atraso === 0 ? 'Vence hoje' : 'A vencer';
  const intro = atraso > 0
    ? 'Identificamos que o título abaixo está em aberto e pedimos a gentileza de regularizar o pagamento:'
    : 'Lembramos que o título abaixo está com o pagamento próximo do vencimento:';
  return lines(
    abertura, intro, '',
    detail('Título', titulo.docum), detail('Descrição', sentence(titulo.histo)), detail('Valor', brl(titulo.valor)),
    detail('Vencimento', dt(titulo.dtvec)), detail('Situação', situacao),
    '', 'Se você já efetuou o pagamento, por favor desconsidere esta mensagem.', 'Obrigado!',
  );
}
