'use strict';
const { toCents, fromCents } = require('../../domain/money');

const SELECT = `
  SELECT r.*, c.nome AS cliente_nome, c.fone AS cliente_fone
  FROM receber r JOIN clientes c ON c.id = r.cliente_id`;

const toEntity = (row) => ({
  id: row.id,
  cliente: row.cliente_id,
  docum: row.docum,
  histo: row.histo,
  dtvec: row.dt_venc,
  dtemi: row.dt_emi,
  valor: fromCents(row.valor_cents),
  forma: row.forma,
  recebimento: row.dt_rec
    ? { dtrec: row.dt_rec, receb: fromCents(row.rec_cents), juros: fromCents(row.juros_cents), desco: fromCents(row.desco_cents) }
    : null,
  clienteNome: row.cliente_nome,
  clienteFone: row.cliente_fone,
});

const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const SEARCH_COLUMNS = ['r.docum', 'r.histo', 'c.nome', 'r.forma'];

/** Persistência dos títulos a receber (somente SQL; as regras ficam no serviço e nos validadores). */
class ReceberRepository {
  /** @param {import('../database/SqliteDatabase')} db */
  constructor(db) {
    this.db = db;
  }

  /** Filtros: q (documento, histórico, cliente ou forma), cliente, status ('abertos'|'recebidos'), de/ate (vencimento), limit. */
  search(filters = {}) {
    const where = [];
    const params = [];
    const add = (clause, ...values) => { where.push(clause); params.push(...values); };
    const q = String(filters.q || '').trim();
    if (q) {
      const like = `%${escapeLike(q.toUpperCase())}%`;
      add(`(${SEARCH_COLUMNS.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(' OR ')})`, ...SEARCH_COLUMNS.map(() => like));
    }
    if (filters.cliente) add('r.cliente_id = ?', Number(filters.cliente));
    if (filters.status === 'abertos') where.push('r.dt_rec IS NULL');
    if (filters.status === 'recebidos') where.push('r.dt_rec IS NOT NULL');
    if (filters.de) add('r.dt_venc >= ?', filters.de);
    if (filters.ate) add('r.dt_venc <= ?', filters.ate);
    const limit = filters.limit ? ` LIMIT ${Math.max(1, Math.floor(Number(filters.limit)))}` : '';
    const sql = `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY r.dt_venc, r.id${limit}`;
    return this.db.prepare(sql).all(...params).map(toEntity);
  }

  findById(id) {
    const row = this.db.prepare(`${SELECT} WHERE r.id = ?`).get(Number(id));
    return row ? toEntity(row) : null;
  }

  create(t) {
    const { lastInsertRowid } = this.db.prepare(`INSERT INTO receber (cliente_id, docum, histo, dt_venc, dt_emi, valor_cents, forma) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(t.cliente, t.docum, t.histo, t.dtvec, t.dtemi, toCents(t.valor), t.forma);
    return this.findById(Number(lastInsertRowid));
  }

  update(id, t) {
    this.db.prepare('UPDATE receber SET cliente_id = ?, docum = ?, histo = ?, dt_venc = ?, dt_emi = ?, valor_cents = ?, forma = ? WHERE id = ?')
      .run(t.cliente, t.docum, t.histo, t.dtvec, t.dtemi, toCents(t.valor), t.forma, Number(id));
    return this.findById(id);
  }

  delete(id) {
    this.db.prepare('DELETE FROM receber WHERE id = ?').run(Number(id));
  }

  saveRecebimento(id, r) {
    this.db.prepare('UPDATE receber SET dt_rec = ?, rec_cents = ?, juros_cents = ?, desco_cents = ? WHERE id = ?')
      .run(r.dtrec, toCents(r.receb), toCents(r.juros), toCents(r.desco), Number(id));
    return this.findById(id);
  }

  clearRecebimento(id) {
    this.db.prepare('UPDATE receber SET dt_rec = NULL, rec_cents = NULL, juros_cents = NULL, desco_cents = NULL WHERE id = ?').run(Number(id));
    return this.findById(id);
  }

  countByCliente(id) {
    return this.db.prepare('SELECT COUNT(*) AS n FROM receber WHERE cliente_id = ?').get(Number(id)).n;
  }
}

module.exports = ReceberRepository;
