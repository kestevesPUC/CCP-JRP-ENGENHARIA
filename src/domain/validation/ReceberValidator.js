'use strict';
const ValidationError = require('../errors/ValidationError');
const { isPlausibleDate } = require('../dates');
const { toCents, fromCents } = require('../money');

/** Valida e normaliza um título a receber: cliente cadastrado, documento, histórico, valor e datas. */
class ReceberValidator {
  /** @param {{clientes: {exists(id:number): boolean}}} lookups */
  constructor({ clientes }) {
    this.clientes = clientes;
  }

  validate(body) {
    const titulo = {
      cliente: Number(body.cliente),
      docum: String(body.docum || '').trim().toUpperCase().slice(0, 8),
      histo: String(body.histo || '').trim().toUpperCase().slice(0, 52),
      dtvec: body.dtvec,
      dtemi: body.dtemi || body.dtvec,
      valor: fromCents(toCents(body.valor)),
      forma: String(body.forma || '').trim().toUpperCase().slice(0, 20),
    };
    if (!this.clientes.exists(titulo.cliente)) throw new ValidationError('Cliente não cadastrado');
    if (!titulo.docum) throw new ValidationError('Informe o nº do documento');
    if (!titulo.histo) throw new ValidationError('Informe o histórico');
    if (!(titulo.valor > 0)) throw new ValidationError('Informe o valor do título');
    if (!isPlausibleDate(titulo.dtvec)) throw new ValidationError('Data de vencimento inválida');
    if (!isPlausibleDate(titulo.dtemi)) throw new ValidationError('Data de emissão inválida');
    return titulo;
  }
}

module.exports = ReceberValidator;
