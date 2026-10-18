import { api, queryString } from '../api.js';
import { esc, brl, dt, today } from '../format.js';
import { icon } from '../icons.js';
import { state, loadLists, options } from '../state.js';
import { view, notify, fail, openDialog, confirmDialog } from '../ui.js';
import { podeEditar } from '../niveis.js';
import { createGrid } from '../components/grid.js';
import { openFilterDialog } from '../components/filterDialog.js';
import { openWhatsAppDialog } from '../components/whatsappDialog.js';
import { maskAttrs, formatMoneyInput } from '../masks.js';
import { mensagemCobranca } from '../whatsappMessages.js';

const DEFAULT_FILTERS = { status: 'abertos' };
const STATUS_LABEL = { abertos: 'Em aberto', recebidos: 'Recebidos', '': 'Todos' };

// Pesquisa e filtros persistem enquanto o usuário navega entre telas.
const current = { q: '', filters: { ...DEFAULT_FILTERS } };

const statusTag = (t, hoje) => {
  if (t.recebimento) return `<span class="tag pago">${icon('check')}Recebido ${dt(t.recebimento.dtrec)}</span>`;
  if (t.dtvec < hoje) return `<span class="tag venc">${icon('alert')}Vencido</span>`;
  if (t.dtvec === hoje) return `<span class="tag hoje">${icon('calendar')}Vence hoje</span>`;
  return `<span class="tag aberto">${icon('clock')}Em aberto</span>`;
};

/** Ações da linha: a primeira fica visível, as demais vão para o menu "⋯" do grid. */
const rowActions = (t, nivel) => {
  const actions = [];
  if (!t.recebimento) actions.push({ a: 'rec', label: 'Receber', title: 'Receber título (registrar recebimento)' }, { a: 'cobrar', label: 'Cobrar', title: 'Cobrar devedor por WhatsApp' }, { a: 'edit', label: 'Alterar', title: 'Alterar título' });
  if (t.recebimento && nivel === 'A') actions.push({ a: 'est', label: 'Estornar', title: 'Estornar recebimento (volta para Em aberto)' });
  if (!t.recebimento || nivel === 'A') actions.push({ a: 'del', label: 'Excluir', title: 'Excluir título', danger: true });
  return actions;
};

const nameOf = (list, id) => list.find((x) => String(x.id) === String(id))?.nome || id;
const activeCount = () => Object.entries(current.filters).filter(([k, v]) => v && !(k === 'status' && v === 'abertos')).length;

function summary(clientes) {
  const f = current.filters;
  const parts = [`Situação: ${STATUS_LABEL[f.status ?? ''] ?? 'Todos'}`];
  if (f.cliente) parts.push(`Cliente: ${nameOf(clientes, f.cliente)}`);
  if (f.de) parts.push(`Venc. de ${dt(f.de)}`);
  if (f.ate) parts.push(`Venc. até ${dt(f.ate)}`);
  return parts.join(' · ');
}

const filterFields = (clientes) => [
  { name: 'status', label: 'Situação', type: 'select', options: [{ value: 'abertos', label: 'Em aberto' }, { value: 'recebidos', label: 'Recebidos' }, { value: '', label: 'Todos' }] },
  { name: 'cliente', label: 'Cliente', type: 'select', options: [{ value: '', label: 'Todos' }, ...clientes.map((x) => ({ value: x.id, label: `${x.id} - ${x.nome}` }))] },
  { name: 'de', label: 'Vencimento de', type: 'date' },
  { name: 'ate', label: 'Vencimento até', type: 'date' },
];

/** Contas a receber no padrão de grid: pesquisa, filtros em modal, inclusão/edição/recebimento em modais e cobrança por WhatsApp. */
export async function viewReceber() {
  await loadLists();
  const { me } = state;
  const clientes = state.lists.clientes;
  const editable = podeEditar(me.nivel);
  const hoje = today();
  const query = () => queryString({ ...current.filters, q: current.q });

  const grid = createGrid(view(), {
    search: current.q,
    searchPlaceholder: 'Pesquisar por documento, cliente, histórico ou forma…',
    debounceMs: 300,
    columns: [
      { label: 'Venc.', sort: (t) => t.dtvec, cell: (t) => dt(t.dtvec) },
      { label: 'Doc.', sort: (t) => t.docum, cell: (t) => esc(t.docum) },
      { label: 'Cliente', sort: (t) => t.clienteNome, cell: (t) => esc(t.clienteNome) },
      { label: 'Histórico', sort: (t) => t.histo, cell: (t) => esc(t.histo) },
      { label: 'Valor', align: 'right', sort: (t) => t.valor, cell: (t) => brl(t.valor) },
      { label: 'Situação', sort: (t) => (t.recebimento ? 2 : t.dtvec < hoje ? 0 : 1), cell: (t) => statusTag(t, hoje) },
    ],
    rowActions: editable ? (t) => rowActions(t, me.nivel) : undefined,
    newLabel: 'Incluir título',
    onNew: editable ? () => formTitulo(null, refresh) : undefined,
    onExport: () => { location.href = `/api/exportar/receber?${query()}`; },
    onSearch: (q) => { current.q = q; refresh(); },
    onFilters: () => openFilterDialog({
      title: 'Filtros — contas a receber',
      fields: filterFields(clientes),
      values: current.filters,
      defaults: DEFAULT_FILTERS,
      onApply: (values) => { current.filters = { status: '', ...values }; refresh(); },
    }),
    onAction: (action, titulo) => runAction(action, titulo, refresh, hoje),
    emptyText: 'Nenhum título a receber com esses critérios.',
  });

  async function refresh() {
    try {
      const rows = await api('GET', `/api/receber?${query()}`);
      const total = rows.reduce((sum, t) => sum + Math.round(t.valor * 100), 0) / 100;
      grid.setRows(rows, `Total: ${brl(total)} · ${summary(clientes)}`);
      grid.setFilterCount(activeCount());
    } catch (error) { fail(error); }
  }
  grid.setLoading();
  await refresh();
}

async function runAction(action, titulo, reload, hoje) {
  try {
    if (action === 'edit') return formTitulo(titulo, reload);
    if (action === 'rec') return formRecebimento(titulo, reload);
    if (action === 'cobrar') {
      return openWhatsAppDialog({
        title: `Cobrar ${titulo.clienteNome}`, phone: titulo.clienteFone, message: mensagemCobranca(titulo, hoje), context: `Cobrança do título ${titulo.docum}`,
      });
    }
    if (action === 'del' && await confirmDialog({ title: 'Excluir título', message: `Excluir o título ${titulo.docum} de ${titulo.clienteNome}? Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true })) {
      await api('DELETE', `/api/receber/${titulo.id}`);
      await reload();
      notify('Título excluído');
    }
    if (action === 'est' && await confirmDialog({ title: 'Estornar recebimento', message: `Estornar o recebimento do título ${titulo.docum}? Ele volta para "Em aberto".`, confirmLabel: 'Estornar', danger: true })) {
      await api('POST', `/api/receber/${titulo.id}/estorno`, {});
      await reload();
      notify('Recebimento estornado');
    }
  } catch (error) { fail(error); }
  return undefined;
}

function formTitulo(t, reload) {
  const { clientes } = state.lists;
  openDialog(`<h2>${t ? 'Alterar' : 'Incluir'} título a receber</h2><div class="row">
    <label>Cliente<select name="cliente" required>${options(clientes, t?.cliente, 'Selecione')}</select></label>
    <label>Nº documento<input name="docum" maxlength="8" required value="${esc(t?.docum)}"></label>
    <label>Vencimento<input type="date" name="dtvec" required value="${t?.dtvec || today()}"></label>
    <label>Emissão<input type="date" name="dtemi" value="${t?.dtemi || today()}"></label>
    <label>Valor (R$)<input name="valor" ${maskAttrs('money')} required value="${formatMoneyInput(t?.valor)}"></label></div>
    <div class="row"><label style="flex:1">Histórico<input name="histo" maxlength="52" required value="${esc(t?.histo)}"></label>
    <label>Forma de recebimento<input name="forma" maxlength="20" placeholder="PIX, BOLETO…" value="${esc(t?.forma)}"></label></div>`,
  (b) => api(t ? 'PUT' : 'POST', `/api/receber${t ? `/${t.id}` : ''}`, b),
  async () => { await reload(); notify(t ? 'Título alterado' : 'Título incluído'); });
  if (!clientes.length) {
    document.getElementById('dmsg').innerHTML = `<div class="msg err" role="alert">${icon('alert')}<span>Cadastre ao menos um cliente antes de incluir títulos a receber.</span></div>`;
  }
}

function formRecebimento(t, reload) {
  openDialog(`<h2>Receber título ${esc(t.docum)} — ${esc(t.clienteNome)}</h2><p>Valor do título: <b>${brl(t.valor)}</b> (recebido − juros + desconto deve igualar o valor)</p><div class="row">
    <label>Data do recebimento<input type="date" name="dtrec" required value="${today()}"></label>
    <label>Valor recebido (R$)<input name="receb" ${maskAttrs('money')} required value="${formatMoneyInput(t.valor)}"></label>
    <label>Juros (R$)<input name="juros" ${maskAttrs('money')} value="0,00"></label>
    <label>Desconto (R$)<input name="desco" ${maskAttrs('money')} value="0,00"></label></div>`,
  (b) => api('POST', `/api/receber/${t.id}/recebimento`, b),
  async () => { await reload(); notify('Título recebido'); });
}
