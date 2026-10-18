import { api } from '../api.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { view, notify, fail, confirmDialog } from '../ui.js';

const POLL_MS = 2000;
let timer;

const stateTag = (estado) => ({
  conectado: `<span class="tag pago">${icon('check')}Vinculado</span>`,
  aguardando_qr: `<span class="tag hoje">${icon('clock')}Aguardando leitura do QR Code</span>`,
  iniciando: `<span class="tag aberto">${icon('clock')}Iniciando…</span>`,
  erro: `<span class="tag venc">${icon('alert')}Erro</span>`,
  indisponivel: '<span class="tag">Indisponível</span>',
}[estado] || '<span class="tag">Não vinculado</span>');

function renderWhatsApp(host, s) {
  const linked = s.estado === 'conectado';
  const busy = s.estado === 'iniciando' || s.estado === 'aguardando_qr';
  host.innerHTML = `<div class="wa-head"><h2>WhatsApp</h2>${stateTag(s.estado)}</div>
    <p class="chart-sub">Vincule o WhatsApp da empresa para enviar avisos a fornecedores e cobranças a clientes direto do sistema.</p>
    ${s.estado === 'aguardando_qr' && s.qr ? `<div class="wa-qr"><img src="${esc(s.qr)}" width="260" height="260" alt="QR Code para vincular o WhatsApp">
      <ol><li>Abra o WhatsApp no celular.</li><li>Toque em <b>Aparelhos conectados</b> e em <b>Conectar um aparelho</b>.</li><li>Aponte a câmera para este QR Code.</li></ol></div>` : ''}
    ${linked ? `<p>${icon('check')} Conta vinculada: <b>${esc(s.nome || 'WhatsApp')}</b>${s.numero ? ` · +${esc(s.numero)}` : ''}</p>` : `<p>${esc(s.mensagem)}</p>`}
    <div class="row">
      ${linked || busy || s.estado === 'indisponivel' ? '' : '<button type="button" class="btn" id="waConnect">Vincular WhatsApp</button>'}
      ${linked || busy ? '<button type="button" class="btn alt danger-text" id="waDisconnect">Desvincular</button>' : ''}
    </div>
    <div class="wa-warning" role="note">${icon('alert')}<div><b>Use um número exclusivo da empresa.</b> Esta integração usa o WhatsApp Web (não oficial): envios em excesso ou
      para quem não espera a mensagem podem levar o WhatsApp a bloquear o número. O sistema envia uma mensagem por vez, só depois de você conferir o texto, com limite de ritmo.</div></div>`;
}

/** Área de Administração (nível A): integrações do sistema. Por ora, vinculação do WhatsApp por QR Code. */
export async function viewAdministracao() {
  view().innerHTML = '<section class="card" id="waCard"><p class="chart-empty">Carregando…</p></section>';
  const host = document.getElementById('waCard');
  clearTimeout(timer);

  const refresh = async () => {
    if (!document.body.contains(host)) return; // saiu da tela
    try {
      const status = await api('GET', '/api/whatsapp/status');
      renderWhatsApp(host, status);
      wire(status);
      if (['iniciando', 'aguardando_qr'].includes(status.estado)) timer = setTimeout(refresh, POLL_MS);
    } catch (error) { fail(error); }
  };

  function wire() {
    const connect = document.getElementById('waConnect');
    if (connect) {
      connect.onclick = async () => {
        connect.disabled = true;
        try { await api('POST', '/api/whatsapp/conectar'); } catch (error) { fail(error); }
        refresh();
      };
    }
    const disconnect = document.getElementById('waDisconnect');
    if (disconnect) {
      disconnect.onclick = async () => {
        if (!await confirmDialog({ title: 'Desvincular WhatsApp', message: 'Desvincular o WhatsApp deste computador? Será preciso ler o QR Code de novo para voltar a enviar.', confirmLabel: 'Desvincular', danger: true })) return;
        try { await api('POST', '/api/whatsapp/desconectar'); notify('WhatsApp desvinculado'); } catch (error) { fail(error); }
        refresh();
      };
    }
  }
  await refresh();
}
