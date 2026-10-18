'use strict';
const ValidationError = require('../domain/errors/ValidationError');
const ConflictError = require('../domain/errors/ConflictError');
const { normalizeBrazilianPhone } = require('../domain/phone');

const MAX_MESSAGE_LENGTH = 1000;
const MIN_INTERVAL_MS = 5_000; // espaçamento mínimo entre envios (evita parecer disparo em massa)
const MAX_PER_HOUR = 40;
const HOUR_MS = 60 * 60 * 1000;

/** "5531999998888" → "55 31 *****-8888" (a auditoria não guarda o número completo). */
const maskPhone = (phone) => `${phone.slice(0, 2)} ${phone.slice(2, 4)} *****-${phone.slice(-4)}`;

/**
 * Envio de mensagens pelo WhatsApp (conta vinculada pelo administrador via QR Code).
 * Só envia mensagens pedidas pelo usuário, uma a uma, com limite de ritmo; cada envio é auditado.
 */
class WhatsAppService {
  /**
   * @param {object} deps
   * @param {{status(): object, connect(): Promise<void>, disconnect(): Promise<void>, sendText(phone:string, text:string): Promise<void>}} deps.gateway
   * @param {import('./AuditTrail')} deps.audit
   * @param {() => number} [deps.now] relógio em ms (injetável em testes)
   */
  constructor({ gateway, audit, now = Date.now }) {
    this.gateway = gateway;
    this.audit = audit;
    this.now = now;
    this.sent = []; // instantes dos envios na última hora
  }

  status() {
    return this.gateway.status();
  }

  async connect(actor) {
    await this.gateway.connect();
    this.audit.record({ actor, acao: 'whatsapp', entidade: 'sistema', descricao: 'Vinculação do WhatsApp iniciada' });
    return this.status();
  }

  async disconnect(actor) {
    await this.gateway.disconnect();
    this.audit.record({ actor, acao: 'whatsapp', entidade: 'sistema', descricao: 'WhatsApp desvinculado' });
    return this.status();
  }

  /**
   * @param {object} actor usuário logado
   * @param {{telefone:string, mensagem:string, contexto?:string}} body contexto: texto curto para a auditoria (ex.: "Cobrança do título NF123")
   */
  async enviar(actor, body) {
    const phone = normalizeBrazilianPhone(body.telefone);
    if (!phone) throw new ValidationError('Telefone inválido: informe DDD e número (ex.: (31) 99999-9999)');
    const text = String(body.mensagem ?? '').trim();
    if (!text) throw new ValidationError('Escreva a mensagem');
    if (text.length > MAX_MESSAGE_LENGTH) throw new ValidationError(`A mensagem pode ter até ${MAX_MESSAGE_LENGTH} caracteres`);
    if (this.status().estado !== 'conectado') throw new ConflictError('O WhatsApp não está vinculado. Peça a um administrador para vincular em Administração.');
    this.#throttle();

    await this.gateway.sendText(phone, text);
    this.sent.push(this.now());
    this.audit.record({
      actor, acao: 'whatsapp', entidade: 'sistema',
      descricao: `Mensagem de WhatsApp enviada para ${maskPhone(phone)}${body.contexto ? ` — ${String(body.contexto).slice(0, 80)}` : ''}`,
    });
    return { ok: true };
  }

  #throttle() {
    const now = this.now();
    this.sent = this.sent.filter((t) => now - t < HOUR_MS);
    const last = this.sent.at(-1);
    if (last !== undefined && now - last < MIN_INTERVAL_MS) {
      throw new ConflictError(`Aguarde ${Math.ceil((MIN_INTERVAL_MS - (now - last)) / 1000)}s antes de enviar outra mensagem.`);
    }
    if (this.sent.length >= MAX_PER_HOUR) throw new ConflictError(`Limite de ${MAX_PER_HOUR} mensagens por hora atingido. Tente mais tarde.`);
  }
}

module.exports = WhatsAppService;
