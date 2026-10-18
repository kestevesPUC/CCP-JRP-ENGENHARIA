'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ValidationError = require('../../domain/errors/ValidationError');
const ConflictError = require('../../domain/errors/ConflictError');

const BROWSER_CANDIDATES = [
  process.env.PROGRAMFILES && `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
  process.env['PROGRAMFILES(X86)'] && `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  process.env.PROGRAMFILES && `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
  process.env['PROGRAMFILES(X86)'] && `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
  process.env.LOCALAPPDATA && `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
].filter(Boolean);

const STATES = {
  desconectado: 'WhatsApp não vinculado.',
  iniciando: 'Iniciando o WhatsApp… isso pode levar alguns segundos.',
  aguardando_qr: 'Leia o QR Code com o WhatsApp do celular: Aparelhos conectados → Conectar um aparelho.',
  conectado: 'WhatsApp vinculado e pronto para enviar mensagens.',
  erro: 'Não foi possível conectar ao WhatsApp.',
};

/**
 * Conexão real com o WhatsApp Web, usando a biblioteca whatsapp-web.js (não oficial) e o Edge/Chrome já instalado no computador.
 * A sessão fica salva em `dataDir` (a pessoa lê o QR Code uma única vez).
 */
class WhatsAppWebGateway {
  /**
   * @param {object} options
   * @param {string} options.dataDir pasta onde a sessão do WhatsApp é guardada
   * @param {Pick<Console,'warn'|'error'>} [options.logger]
   * @param {() => object} [options.library] carrega o whatsapp-web.js (injetável em testes)
   * @param {string} [options.browserPath] navegador a usar; por padrão, procura Edge ou Chrome
   */
  constructor({ dataDir, logger = console, library = () => require('whatsapp-web.js'), browserPath }) {
    this.dataDir = dataDir;
    this.logger = logger;
    this.library = library;
    this.browserPath = browserPath;
    this.client = null;
    this.state = { estado: 'desconectado', qr: null, numero: null, nome: null, detalhe: null };
  }

  status() {
    const { estado, qr, numero, nome, detalhe } = this.state;
    return { estado, mensagem: detalhe || STATES[estado], qr, numero, nome };
  }

  /** Reconecta sozinho, sem QR, se já existe uma sessão salva (chamado ao abrir o programa). */
  async restore() {
    if (fs.existsSync(path.join(this.dataDir, 'session'))) await this.connect();
  }

  async connect() {
    if (this.client) return;
    const executablePath = this.browserPath || BROWSER_CANDIDATES.find((p) => fs.existsSync(p));
    if (!executablePath) {
      this.#set('erro', { detalhe: 'Instale o Microsoft Edge ou o Google Chrome para usar o WhatsApp.' });
      throw new ConflictError(this.state.detalhe);
    }
    const { Client, LocalAuth } = this.library();
    this.#set('iniciando');
    const client = new Client({
      authStrategy: new LocalAuth({ dataPath: this.dataDir }),
      puppeteer: { executablePath, headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'] },
    });
    this.client = client;
    client.on('qr', async (qr) => {
      const QRCode = require('qrcode'); // eslint-disable-line global-require
      this.#set('aguardando_qr', { qr: await QRCode.toDataURL(qr, { margin: 1, width: 260 }) });
    });
    client.on('ready', () => this.#set('conectado', { numero: client.info?.wid?.user || null, nome: client.info?.pushname || null }));
    client.on('auth_failure', (message) => this.#fail(`Falha na autenticação: ${message}`));
    client.on('disconnected', (reason) => { this.client = null; this.#set('desconectado', { detalhe: `Desconectado (${reason}).` }); });
    client.initialize().catch((error) => { this.client = null; this.#fail(error.message); });
  }

  /** Encerra a conexão mantendo a sessão salva (usado ao fechar o programa). */
  async stop() {
    const { client } = this;
    this.client = null;
    if (client) await client.destroy().catch(() => {});
    this.#set('desconectado');
  }

  /** Desvincula o aparelho: apaga a sessão, e será preciso ler o QR Code de novo. */
  async disconnect() {
    const { client } = this;
    this.client = null;
    if (client) {
      await client.logout().catch(() => {});
      await client.destroy().catch(() => {});
    }
    fs.rmSync(this.dataDir, { recursive: true, force: true });
    this.#set('desconectado');
  }

  async sendText(phone, text) {
    if (!this.client || this.state.estado !== 'conectado') throw new ConflictError('O WhatsApp não está conectado.');
    const id = await this.client.getNumberId(phone);
    if (!id) throw new ValidationError('Este número não tem WhatsApp.');
    await this.client.sendMessage(id._serialized, text);
  }

  #set(estado, extra = {}) {
    this.state = { estado, qr: null, numero: null, nome: null, detalhe: null, ...extra };
  }

  #fail(message) {
    this.logger.warn?.(`[whatsapp] ${message}`);
    this.#set('erro', { detalhe: `Não foi possível conectar ao WhatsApp: ${message}` });
  }
}

module.exports = WhatsAppWebGateway;
