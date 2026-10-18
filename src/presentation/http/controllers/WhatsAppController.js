'use strict';

/**
 * WhatsApp: vincular/desvincular é restrito ao administrador (nível A); o status e o envio ficam disponíveis a quem lança e cobra
 * (nível B). O nível C (Consulta) é bloqueado de enviar pelo próprio servidor por ser uma ação de escrita.
 */
class WhatsAppController {
  /** @param {import('../../../application/WhatsAppService')} service */
  constructor(service) {
    this.service = service;
  }

  register(router) {
    const admin = { nivel: 'A' };
    router.add('GET', '/api/whatsapp/status', (ctx) => this.#publicStatus(ctx.user));
    router.add('POST', '/api/whatsapp/conectar', (ctx) => this.service.connect(ctx.user), admin);
    router.add('POST', '/api/whatsapp/desconectar', (ctx) => this.service.disconnect(ctx.user), admin);
    router.add('POST', '/api/whatsapp/enviar', (ctx) => this.service.enviar(ctx.user, ctx.body));
  }

  /** O QR Code (que vincula a conta) só é entregue ao administrador. */
  #publicStatus(user) {
    const status = this.service.status();
    return user.nivel === 'A' ? status : { ...status, qr: null };
  }
}

module.exports = WhatsAppController;
