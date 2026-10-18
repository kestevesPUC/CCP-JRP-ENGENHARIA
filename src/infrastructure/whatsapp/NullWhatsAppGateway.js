'use strict';
const ConflictError = require('../../domain/errors/ConflictError');

/** Gateway usado quando o WhatsApp não está disponível (desenvolvimento e testes): nada é enviado. */
class NullWhatsAppGateway {
  status() {
    return { estado: 'indisponivel', mensagem: 'O WhatsApp só funciona no aplicativo instalado.', qr: null, numero: null, nome: null };
  }

  async restore() {}

  async stop() {}

  async connect() {
    throw new ConflictError('O WhatsApp só funciona no aplicativo instalado.');
  }

  async disconnect() {}

  async sendText() {
    throw new ConflictError('O WhatsApp só funciona no aplicativo instalado.');
  }
}

module.exports = NullWhatsAppGateway;
