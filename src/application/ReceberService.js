'use strict';
const NotFoundError = require('../domain/errors/NotFoundError');
const ConflictError = require('../domain/errors/ConflictError');
const ForbiddenError = require('../domain/errors/ForbiddenError');
const { NIVEL_ADMIN } = require('../domain/niveis');
const { formatMoney } = require('../domain/money');

const LIST_LIMIT = 1000;

/** Casos de uso de contas a receber: inclusão, alteração, exclusão, recebimento e estorno (todos auditados). */
class ReceberService {
  /**
   * @param {object} deps
   * @param {import('../infrastructure/repositories/ReceberRepository')} deps.receber
   * @param {import('../domain/validation/ReceberValidator')} deps.validator
   * @param {import('../domain/validation/RecebimentoValidator')} deps.recebimentoValidator
   * @param {import('./AuditTrail')} deps.audit
   */
  constructor({ receber, validator, recebimentoValidator, audit }) {
    this.receber = receber;
    this.validator = validator;
    this.recebimentoValidator = recebimentoValidator;
    this.audit = audit;
  }

  list(filters) {
    return this.receber.search({ ...filters, limit: LIST_LIMIT });
  }

  create(actor, body) {
    const criado = this.receber.create(this.validator.validate(body));
    this.#log(actor, 'criar', criado, `Título a receber ${criado.docum} incluído`, null, criado);
    return criado;
  }

  update(actor, id, body) {
    const antes = this.#require(id);
    if (antes.recebimento) throw new ConflictError('O título já foi recebido, não poderá ser alterado');
    const depois = this.receber.update(id, this.validator.validate(body));
    this.#log(actor, 'alterar', depois, `Título a receber ${depois.docum} alterado`, antes, depois);
    return depois;
  }

  remove(user, id) {
    const titulo = this.#require(id);
    if (titulo.recebimento && user.nivel !== NIVEL_ADMIN) throw new ForbiddenError('Somente usuários nível A excluem títulos já recebidos');
    this.receber.delete(id);
    this.#log(user, 'excluir', titulo, `Título a receber ${titulo.docum} excluído`, titulo, null);
    return { ok: true };
  }

  receberTitulo(actor, id, body) {
    const antes = this.#require(id);
    if (antes.recebimento) throw new ConflictError('O título já foi recebido');
    const depois = this.receber.saveRecebimento(id, this.recebimentoValidator.validate(body, antes));
    this.#log(actor, 'baixar', depois, `Título a receber ${depois.docum} recebido (${formatMoney(depois.recebimento.receb)})`, antes, depois);
    return depois;
  }

  estornar(user, id) {
    if (user.nivel !== NIVEL_ADMIN) throw new ForbiddenError('Somente usuários nível A estornam recebimentos');
    const antes = this.#require(id);
    const depois = this.receber.clearRecebimento(id);
    this.#log(user, 'estornar', depois, `Recebimento do título ${depois.docum} estornado`, antes, depois);
    return depois;
  }

  #log(actor, acao, titulo, descricao, antes, depois) {
    this.audit.record({
      actor, acao, entidade: 'receber', entidadeId: titulo.id, descricao: `${descricao} — ${titulo.clienteNome}, ${formatMoney(titulo.valor)}`, antes, depois,
    });
  }

  #require(id) {
    const titulo = this.receber.findById(id);
    if (!titulo) throw new NotFoundError('Título a receber não encontrado');
    return titulo;
  }
}

module.exports = ReceberService;
