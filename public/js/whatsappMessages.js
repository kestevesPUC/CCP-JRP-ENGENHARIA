import { brl, dt } from './format.js';

const COMPANY = 'JRP Engenharia';

const DAY_MS = 86_400_000;
const daysBetween = (fromIso, toIso) => Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS);
const titleCase = (text) => String(text || '').trim().toLowerCase().replace(/(^|\s)(\S)/g, (_, space, letter) => space + letter.toUpperCase());
const COMPANY_NAME = /\b(ltda|s\/a|s\.a\.|eireli|epp|me|mei|cia|comercio|comércio|construtora|engenharia|servicos|serviços|transportes|materiais|sistemas|empresa)\b/i;

/** Saudação: "Olá, equipe da Empresa X!" para empresas; "Olá, Maria!" para pessoas (primeiro nome). */
const greeting = (name) => {
  const clean = String(name || '').trim();
  if (!clean) return 'Olá!';
  return COMPANY_NAME.test(clean) ? `Olá, equipe da ${titleCase(clean)}!` : `Olá, ${titleCase(clean.split(/\s+/)[0])}!`;
};

/** Mensagem ao FORNECEDOR sobre um título a pagar: pagamento programado, vencendo ou já efetuado. */
export function mensagemFornecedor(titulo, hoje) {
  const base = `${greeting(titulo.fornecedor)} Aqui é da ${COMPANY}.`;
  const doc = `documento ${titulo.docum} (${titulo.histo.toLowerCase()}), no valor de ${brl(titulo.valor)}`;
  if (titulo.baixa) return `${base} Informamos que o pagamento do ${doc}, foi efetuado em ${dt(titulo.baixa.dtpag)}. Qualquer dúvida, estamos à disposição.`;
  const venc = titulo.dtrep || titulo.dtvec;
  if (venc < hoje) return `${base} Sobre o ${doc}, com vencimento em ${dt(venc)}: estamos providenciando a regularização e retornaremos com a data do pagamento.`;
  return `${base} Informamos que o pagamento do ${doc}, está programado para ${dt(venc)}. Qualquer dúvida, estamos à disposição.`;
}

/** Mensagem de COBRANÇA ao devedor (cliente) por um título a receber em aberto. */
export function mensagemCobranca(titulo, hoje) {
  const base = `${greeting(titulo.clienteNome)} Aqui é da ${COMPANY}.`;
  const doc = `título ${titulo.docum} (${titulo.histo.toLowerCase()}), no valor de ${brl(titulo.valor)}`;
  const atraso = daysBetween(titulo.dtvec, hoje);
  const situacao = atraso > 0
    ? `venceu em ${dt(titulo.dtvec)} (${atraso} ${atraso === 1 ? 'dia' : 'dias'} de atraso) e continua em aberto`
    : atraso === 0 ? 'vence hoje' : `vence em ${dt(titulo.dtvec)}`;
  const pedido = atraso > 0 ? 'Pedimos a gentileza de regularizar o pagamento.' : 'Lembramos para que o pagamento seja feito em dia.';
  return `${base} Identificamos que o ${doc}, ${situacao}. ${pedido} Se já pagou, desconsidere esta mensagem. Obrigado!`;
}
