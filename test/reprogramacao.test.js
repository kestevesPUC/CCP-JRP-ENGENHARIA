'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createTestApp, novoTitulo } = require('./helpers/createTestApp');

const HOJE = '2026-10-15';

test('o vencimento reprogramado vale no dashboard, nos filtros, na ordenação e no resumo', async () => {
  const { client, close } = await createTestApp({ clock: () => HOJE });
  const admin = await client('ADM', 'segredo1');
  const add = async (o) => (await admin('POST', '/api/titulos', novoTitulo({ dtemi: '2026-01-01', ...o }))).body;

  const hoje = await add({ docum: 'H1', dtvec: HOJE, valor: 1000, rateio: [{ cc: 1, valor: 1000 }] });
  const atrasado = await add({ docum: 'A1', dtvec: '2026-09-01', valor: 400, rateio: [{ cc: 1, valor: 400 }] });
  await add({ docum: 'L1', dtvec: '2026-10-18', valor: 50, rateio: [{ cc: 1, valor: 50 }] });

  let d = (await admin('GET', '/api/dashboard?meses=3')).body;
  assert.deepStrictEqual(d.indicadores.hoje, { qtd: 1, valor: 1000 });
  assert.deepStrictEqual(d.indicadores.vencidos, { qtd: 1, valor: 400 });

  // Reprograma o título que vencia hoje para dali a 30 dias e o atrasado para amanhã.
  assert.strictEqual((await admin('POST', `/api/titulos/${hoje.id}/reprogramar`, { dtrep: '2026-11-14' })).status, 200);
  assert.strictEqual((await admin('POST', `/api/titulos/${atrasado.id}/reprogramar`, { dtrep: '2026-10-16' })).status, 200);

  d = (await admin('GET', '/api/dashboard?meses=3')).body;
  assert.deepStrictEqual(d.indicadores.hoje, { qtd: 0, valor: 0 }, 'não vence mais hoje');
  assert.deepStrictEqual(d.indicadores.vencidos, { qtd: 0, valor: 0 }, 'o atrasado foi reprogramado para o futuro');
  assert.deepStrictEqual(d.indicadores.semana, { qtd: 2, valor: 450 }, 'amanhã (400) e dia 18 (50)');
  assert.deepStrictEqual(d.vencidosPorFaixa.map((f) => f.qtd), [0, 0, 0, 0]);
  const porMes = Object.fromEntries(d.aVencerPorMes.map((m) => [m.mes, m.valor]));
  assert.strictEqual(porMes['2026-11'], 1000, 'o valor reprogramado cai em novembro');
  assert.strictEqual(porMes['2026-10'], 450);
  assert.deepStrictEqual(d.proximosVencimentos.map((t) => t.docum), ['A1', 'L1', 'H1'], 'ordenados pelo vencimento efetivo');

  // Filtros de vencimento da lista usam a data efetiva
  const noMes = (await admin('GET', '/api/titulos?status=abertos&de=2026-11-01&ate=2026-11-30')).body;
  assert.deepStrictEqual(noMes.map((t) => t.docum), ['H1']);
  assert.strictEqual((await admin('GET', '/api/titulos?status=abertos&de=2026-10-15&ate=2026-10-15')).body.length, 0);

  // Alterar o vencimento original cancela a reprogramação anterior
  const editado = await admin('PUT', `/api/titulos/${hoje.id}`, novoTitulo({ docum: 'H1', dtemi: '2026-01-01', dtvec: '2026-10-20', valor: 1000, rateio: [{ cc: 1, valor: 1000 }] }));
  assert.strictEqual(editado.body.dtrep, '');
  d = (await admin('GET', '/api/dashboard?meses=3')).body;
  assert.strictEqual(d.indicadores.semana.qtd, 3);
  await close();
});
