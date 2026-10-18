'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createTestApp } = require('./helpers/createTestApp');
const { normalizeBrazilianPhone } = require('../src/domain/phone');
const WhatsAppWebGateway = require('../src/infrastructure/whatsapp/WhatsAppWebGateway');
const { EventEmitter } = require('node:events');

test('normalizeBrazilianPhone aceita formatos comuns e rejeita números inválidos', () => {
  assert.strictEqual(normalizeBrazilianPhone('(31) 99999-8888'), '5531999998888');
  assert.strictEqual(normalizeBrazilianPhone('31 3333-4444'), '553133334444');
  assert.strictEqual(normalizeBrazilianPhone('+55 (31) 99999-8888'), '5531999998888');
  assert.strictEqual(normalizeBrazilianPhone('5531999998888'), '5531999998888');
  assert.strictEqual(normalizeBrazilianPhone('99999-8888'), null);
  assert.strictEqual(normalizeBrazilianPhone('(31) 89999-8888'), null);
  assert.strictEqual(normalizeBrazilianPhone('(05) 99999-8888'), null);
  assert.strictEqual(normalizeBrazilianPhone(''), null);
});

/** Gateway falso: simula conexão e guarda o que seria enviado. */
class FakeGateway {
  constructor() { this.estado = 'desconectado'; this.sent = []; }

  status() { return { estado: this.estado, mensagem: this.estado, qr: this.estado === 'aguardando_qr' ? 'data:image/png;base64,QR' : null, numero: null, nome: null }; }

  async connect() { this.estado = 'aguardando_qr'; }

  async disconnect() { this.estado = 'desconectado'; }

  async sendText(phone, text) { this.sent.push({ phone, text }); }
}

test('WhatsApp: só o administrador vincula; QR oculto para outros; envio exige vínculo, valida e limita o ritmo', async () => {
  const gateway = new FakeGateway();
  const { client, close, app } = await createTestApp({ whatsappGateway: gateway });
  const admin = await client('ADM', 'segredo1');
  const oper = await client('OPER', 'segredo2');

  assert.strictEqual((await admin('GET', '/api/whatsapp/status')).body.estado, 'desconectado');
  assert.strictEqual((await admin('POST', '/api/whatsapp/enviar', { telefone: '(31) 99999-8888', mensagem: 'Oi' })).status, 409); // não vinculado

  assert.strictEqual((await oper('POST', '/api/whatsapp/conectar')).status, 403);
  const conectando = await admin('POST', '/api/whatsapp/conectar');
  assert.strictEqual(conectando.body.estado, 'aguardando_qr');
  assert.ok((await admin('GET', '/api/whatsapp/status')).body.qr);
  assert.strictEqual((await oper('GET', '/api/whatsapp/status')).body.qr, null);

  gateway.estado = 'conectado';
  assert.strictEqual((await admin('POST', '/api/whatsapp/enviar', { telefone: '123', mensagem: 'Oi' })).status, 400);
  assert.strictEqual((await admin('POST', '/api/whatsapp/enviar', { telefone: '(31) 99999-8888', mensagem: '  ' })).status, 400);
  assert.strictEqual((await admin('POST', '/api/whatsapp/enviar', { telefone: '(31) 99999-8888', mensagem: 'x'.repeat(1001) })).status, 400);

  const ok = await admin('POST', '/api/whatsapp/enviar', { telefone: '(31) 99999-8888', mensagem: 'Olá, tudo bem?', contexto: 'Cobrança do título REC001' });
  assert.strictEqual(ok.status, 200);
  assert.deepStrictEqual(gateway.sent, [{ phone: '5531999998888', text: 'Olá, tudo bem?' }]);
  // Segundo envio imediato é barrado pelo espaçamento mínimo
  assert.strictEqual((await admin('POST', '/api/whatsapp/enviar', { telefone: '(31) 99999-8888', mensagem: 'De novo' })).status, 409);
  // Nível C (Consulta) não envia
  assert.strictEqual((await oper('POST', '/api/whatsapp/enviar', { telefone: '(31) 99999-8888', mensagem: 'Oi' })).status, 403);

  // Auditoria: registra o envio sem guardar o número completo nem o texto
  const log = (await admin('GET', '/api/auditoria')).body;
  const entry = log.find((e) => e.acao === 'whatsapp' && /enviada/.test(e.descricao));
  assert.ok(entry);
  assert.ok(!entry.descricao.includes('999998888'));
  assert.match(entry.descricao, /\*{5}-8888/);
  assert.ok(!JSON.stringify(log).includes('Olá, tudo bem?'));

  assert.strictEqual((await admin('POST', '/api/whatsapp/desconectar')).body.estado, 'desconectado');
  assert.ok(app.whatsapp);
  await close();
});

test('WhatsAppService respeita o limite por hora e libera após o intervalo', async () => {
  const gateway = new FakeGateway();
  gateway.estado = 'conectado';
  let now = 1_000_000;
  const WhatsAppService = require('../src/application/WhatsAppService');
  const service = new WhatsAppService({ gateway, audit: { record() {} }, now: () => now });
  for (let i = 0; i < 40; i += 1) {
    await service.enviar({ id: 1, usuario: 'X' }, { telefone: '(31) 99999-8888', mensagem: `m${i}` });
    now += 6_000;
  }
  await assert.rejects(() => service.enviar({ id: 1, usuario: 'X' }, { telefone: '(31) 99999-8888', mensagem: 'extra' }), /Limite de 40 mensagens/);
  now += 60 * 60 * 1000;
  await service.enviar({ id: 1, usuario: 'X' }, { telefone: '(31) 99999-8888', mensagem: 'depois' });
  assert.strictEqual(gateway.sent.length, 41);
});

test('WhatsAppWebGateway: QR Code, conexão, envio com checagem de número, desvinculação e erro sem navegador', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-test-'));
  const fakeBrowser = path.join(dataDir, 'browser.exe');
  fs.writeFileSync(fakeBrowser, '');
  const instances = [];
  class FakeClient extends EventEmitter {
    constructor(options) { super(); this.options = options; this.sent = []; this.info = { wid: { user: '5531988887777' }, pushname: 'Empresa' }; instances.push(this); }

    async initialize() {}

    async getNumberId(phone) { return phone.endsWith('0000') ? null : { _serialized: `${phone}@c.us` }; }

    async sendMessage(id, text) { this.sent.push([id, text]); }

    async logout() { this.loggedOut = true; }

    async destroy() { this.destroyed = true; }
  }
  const gateway = new WhatsAppWebGateway({ dataDir, browserPath: fakeBrowser, logger: { warn() {} }, library: () => ({ Client: FakeClient, LocalAuth: class { constructor(o) { this.o = o; } } }) });

  assert.strictEqual(gateway.status().estado, 'desconectado');
  await gateway.connect();
  assert.strictEqual(gateway.status().estado, 'iniciando');
  assert.strictEqual(instances[0].options.puppeteer.executablePath, fakeBrowser);
  instances[0].emit('qr', 'codigo-qr-do-whatsapp');
  await new Promise((r) => setTimeout(r, 50));
  assert.match(gateway.status().qr, /^data:image\/png;base64,/);
  assert.strictEqual(gateway.status().estado, 'aguardando_qr');

  await assert.rejects(() => gateway.sendText('5531999998888', 'oi'), /não está conectado/);
  instances[0].emit('ready');
  assert.deepStrictEqual([gateway.status().estado, gateway.status().numero, gateway.status().nome], ['conectado', '5531988887777', 'Empresa']);
  await gateway.sendText('5531999998888', 'oi');
  assert.deepStrictEqual(instances[0].sent, [['5531999998888@c.us', 'oi']]);
  await assert.rejects(() => gateway.sendText('553199990000', 'oi'), /não tem WhatsApp/);

  await gateway.disconnect();
  assert.ok(instances[0].loggedOut && instances[0].destroyed);
  assert.strictEqual(gateway.status().estado, 'desconectado');
  assert.ok(!fs.existsSync(dataDir)); // sessão apagada

  const semNavegador = new WhatsAppWebGateway({ dataDir: path.join(os.tmpdir(), 'wa-none'), browserPath: undefined, logger: { warn() {} }, library: () => ({}) });
  semNavegador.browserPath = undefined;
  const originalExists = fs.existsSync;
  fs.existsSync = (p) => (String(p).toLowerCase().endsWith('.exe') ? false : originalExists(p));
  try {
    await assert.rejects(() => semNavegador.connect(), /Edge ou o Google Chrome/);
    assert.strictEqual(semNavegador.status().estado, 'erro');
  } finally { fs.existsSync = originalExists; }
});
