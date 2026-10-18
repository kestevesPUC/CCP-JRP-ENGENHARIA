'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createTestApp } = require('./helpers/createTestApp');

const novoReceber = (cliente, extra = {}) => ({ cliente, docum: 'REC001', histo: 'VENDA DE SERVICO', dtvec: '2026-12-10', valor: 1500, forma: 'PIX', ...extra });

test('clientes e títulos a receber: cadastro, recebimento, estorno e exclusão com regras e auditoria', async () => {
  const { client, close } = await createTestApp();
  const admin = await client('ADM', 'segredo1');
  const oper = await client('OPER', 'segredo2');

  const cliente = (await admin('POST', '/api/clientes', { nome: 'Cliente Teste', cgc: '11.222.333/0001-81', fone: '(31) 99999-8888' })).body;
  assert.ok(cliente.id);
  assert.strictEqual((await admin('GET', '/api/clientes')).body.length, 1);

  // Validações
  assert.strictEqual((await admin('POST', '/api/receber', novoReceber(999))).status, 400);
  assert.strictEqual((await admin('POST', '/api/receber', novoReceber(cliente.id, { valor: 0 }))).status, 400);
  assert.strictEqual((await admin('POST', '/api/receber', novoReceber(cliente.id, { dtvec: '2026-13-40' }))).status, 400);

  const criado = await admin('POST', '/api/receber', novoReceber(cliente.id));
  assert.strictEqual(criado.status, 200);
  assert.strictEqual(criado.body.clienteNome, 'CLIENTE TESTE');
  assert.strictEqual(criado.body.clienteFone, '(31) 99999-8888');
  assert.strictEqual(criado.body.recebimento, null);
  const id = criado.body.id;

  // Cliente em uso não pode ser excluído; nível C só consulta.
  assert.strictEqual((await admin('DELETE', `/api/clientes/${cliente.id}`)).status, 409);
  assert.strictEqual((await oper('POST', '/api/receber', novoReceber(cliente.id))).status, 403);
  assert.strictEqual((await oper('GET', '/api/receber')).status, 200);

  // Alteração e filtros
  assert.strictEqual((await admin('PUT', `/api/receber/${id}`, novoReceber(cliente.id, { histo: 'VENDA ALTERADA' }))).body.histo, 'VENDA ALTERADA');
  assert.strictEqual((await admin('GET', '/api/receber?status=abertos')).body.length, 1);
  assert.strictEqual((await admin('GET', '/api/receber?status=recebidos')).body.length, 0);
  assert.strictEqual((await admin('GET', '/api/receber?q=alterada')).body.length, 1);

  // Recebimento: recebido - juros + desconto = valor
  assert.strictEqual((await admin('POST', `/api/receber/${id}/recebimento`, { dtrec: '2026-12-11', receb: 1500, juros: 10, desco: 0 })).status, 400);
  const pago = await admin('POST', `/api/receber/${id}/recebimento`, { dtrec: '2026-12-11', receb: 1510, juros: 10, desco: 0 });
  assert.strictEqual(pago.status, 200);
  assert.strictEqual(pago.body.recebimento.receb, 1510);
  assert.strictEqual((await admin('POST', `/api/receber/${id}/recebimento`, { dtrec: '2026-12-11', receb: 1510, juros: 10 })).status, 409);
  assert.strictEqual((await admin('PUT', `/api/receber/${id}`, novoReceber(cliente.id))).status, 409);

  // Estorno só nível A
  assert.strictEqual((await oper('POST', `/api/receber/${id}/estorno`)).status, 403);
  assert.strictEqual((await admin('POST', `/api/receber/${id}/estorno`)).body.recebimento, null);

  // Exclusão e auditoria
  assert.strictEqual((await admin('DELETE', `/api/receber/${id}`)).status, 200);
  const log = (await admin('GET', '/api/auditoria')).body;
  assert.ok(log.some((e) => e.entidade === 'receber' && e.acao === 'baixar'));
  assert.ok(log.some((e) => e.entidade === 'cliente' && e.acao === 'criar'));
  assert.strictEqual((await admin('DELETE', `/api/clientes/${cliente.id}`)).status, 200);

  // Exportação CSV
  const csv = await admin('GET', '/api/exportar/receber');
  assert.strictEqual(csv.status, 200);
  assert.match(csv.body, /Cliente;Documento;Histórico/);
  await close();
});
