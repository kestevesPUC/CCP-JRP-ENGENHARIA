import { api } from '../api.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { state } from '../state.js';
import { notify, openDialog } from '../ui.js';
import { maskAttrs, maskPhone } from '../masks.js';

/** Diálogo informativo (só "Fechar"), reaproveitando o modal padrão. */
function infoDialog(title, html) {
  openDialog(`<h2>${esc(title)}</h2>${html}`, async () => {}, () => {}, { confirmLabel: 'Fechar' });
  document.getElementById('dc')?.remove();
}

/**
 * Abre o modal de envio por WhatsApp: telefone e mensagem editáveis; a pessoa confere e confirma o envio (nunca é automático).
 * @param {{title:string, phone?:string, message:string, context:string}} options `context` vai para a auditoria
 */
export async function openWhatsAppDialog({ title, phone = '', message, context }) {
  let status;
  try { status = await api('GET', '/api/whatsapp/status'); } catch (error) { return notify(error.message, 'err'); }

  if (status.estado !== 'conectado') {
    const admin = state.me?.nivel === 'A';
    return infoDialog(title, `<div class="msg err" role="alert">${icon('alert')}<span>O WhatsApp não está vinculado neste computador.</span></div>
      <p>${admin ? 'Abra <b>Administração</b> no menu e leia o QR Code com o WhatsApp do celular para vincular.' : 'Peça a um administrador para vincular o WhatsApp em <b>Administração</b>.'}</p>`);
  }

  openDialog(`<h2>${esc(title)}</h2>
    <div class="form-grid"><label>Telefone (WhatsApp)<input name="telefone" ${maskAttrs('phone')} required value="${esc(maskPhone(phone))}"></label></div>
    <label style="margin-top:12px">Mensagem<textarea name="mensagem" rows="7" maxlength="1000" required>${esc(message)}</textarea></label>
    <p><small>Revise antes de enviar. A mensagem sai do WhatsApp vinculado${status.numero ? ` (${esc(status.nome || '')} +${esc(status.numero)})` : ''}.</small></p>`,
  (data) => api('POST', '/api/whatsapp/enviar', { ...data, contexto: context }),
  () => notify('Mensagem enviada pelo WhatsApp'), { confirmLabel: 'Enviar pelo WhatsApp' });
  return undefined;
}
