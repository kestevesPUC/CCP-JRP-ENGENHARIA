'use strict';
const ValidationError = require('../errors/ValidationError');
const { isPlausibleDate } = require('../dates');
const { toCents, fromCents } = require('../money');

/** Regra do recebimento: recebido − juros + desconto = valor do título (mesma lógica da baixa de contas a pagar). */
class RecebimentoValidator {
  validate(body, titulo) {
    const recebimento = {
      dtrec: body.dtrec,
      receb: fromCents(toCents(body.receb)),
      juros: fromCents(toCents(body.juros)),
      desco: fromCents(toCents(body.desco)),
    };
    if (!isPlausibleDate(recebimento.dtrec)) throw new ValidationError('Data de recebimento inválida');
    const liquido = toCents(recebimento.receb) - toCents(recebimento.juros) + toCents(recebimento.desco);
    if (liquido !== toCents(titulo.valor)) throw new ValidationError('Recebido - juros + desconto deve ser igual ao valor do título');
    return recebimento;
  }
}

module.exports = RecebimentoValidator;
