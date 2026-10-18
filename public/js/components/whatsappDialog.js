import { api } from '../api.js';
import { esc } from '../format.js';
import { icon } from '../icons.js';
import { state } from '../state.js';
import { notify, openDialog } from '../ui.js';
import { maskAttrs, maskPhone } from '../masks.js';

/**
 * Abre o modal de envio por WhatsApp: telefone e mensagem editáveis; a pessoa confere e confirma o envio (nunca é automático).
 * @param {{title:string, phone?:string, message:string, context:string}} options `context` vai para a auditoria
 */
export async function openWhatsAppDialog({ title, phone = '', message, context }) {
  let status;
  try { status = await api('GET', '/api/whatsapp/status'); } catch (error) { return notify(error.message, 'err'); }

  const linked = status.estado === 'conectado';
  const admin = state.me?.nivel === 'A';
  const warning = linked ? '' : `<div class="msg err" role="alert">${icon('alert')}<span>O WhatsApp não está vinculado neste computador. ${admin ? 'Abra <b>Administração</b> no menu e leia o QR Code com o celular para vincular.' : 'Peça a um administrador para vincular em <b>Administração</b>.'} Enquanto isso, você pode copiar o texto abaixo.</span></div>`;

  openDialog(`<h2>${esc(title)}</h2>${warning}
    <div class="form-grid"><label>Telefone (WhatsApp)<input name="telefone" ${maskAttrs('phone')} required value="${esc(maskPhone(phone))}"></label></div>
    <label style="margin-top:12px">Mensagem<textarea name="mensagem" rows="15" maxlength="1000" required>${esc(message)}</textarea></label>
    <p><small>Revise antes de enviar. Texto entre *asteriscos* aparece em <b>negrito</b> no WhatsApp.${linked && status.numero ? ` A mensagem sai do WhatsApp vinculado (${esc(status.nome || '')} +${esc(status.numero)}).` : ''}</small></p>`,
  (data) => api('POST', '/api/whatsapp/enviar', { ...data, contexto: context }),
  () => notify('Mensagem enviada pelo WhatsApp'),
  { confirmLabel: 'Enviar pelo WhatsApp', extraButtons: '<button type="button" class="btn alt" id="waCopy">Copiar mensagem</button>' });

  const form = document.getElementById('df');
  if (!linked) form.querySelector('button.btn:not(.alt)').disabled = true;
  document.getElementById('waCopy').onclick = async () => {
    const text = form.elements.mensagem.value;
    try { await navigator.clipboard.writeText(text); } catch { form.elements.mensagem.select(); document.execCommand('copy'); }
    notify('Mensagem copiada');
  };
  return undefined;
}
