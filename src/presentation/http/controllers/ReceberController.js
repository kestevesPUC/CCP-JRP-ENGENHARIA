'use strict';

class ReceberController {
  /** @param {import('../../../application/ReceberService')} service */
  constructor(service) {
    this.service = service;
  }

  register(router) {
    router.add('GET', '/api/receber', (ctx) => this.service.list(ctx.query));
    router.add('POST', '/api/receber', (ctx) => this.service.create(ctx.user, ctx.body));
    router.add('PUT', '/api/receber/:id', (ctx) => this.service.update(ctx.user, ctx.params.id, ctx.body));
    router.add('DELETE', '/api/receber/:id', (ctx) => this.service.remove(ctx.user, ctx.params.id));
    router.add('POST', '/api/receber/:id/recebimento', (ctx) => this.service.receberTitulo(ctx.user, ctx.params.id, ctx.body));
    router.add('POST', '/api/receber/:id/estorno', (ctx) => this.service.estornar(ctx.user, ctx.params.id));
  }
}

module.exports = ReceberController;
