/**
 * Dica flutuante para qualquer elemento com `data-tip="texto"`: aparece ao passar o mouse ou ao focar com o teclado.
 * É desenhada fora da tabela (posição fixa), então não é cortada pelas bordas de tabelas com rolagem.
 */
export function initTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  let target = null;

  const hide = () => { tip.hidden = true; target = null; };
  const show = (el) => {
    if (target === el) return;
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const anchor = el.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    let top = anchor.top - box.height - 8; // acima do botão; se não couber, abaixo
    if (top < 4) top = anchor.bottom + 8;
    const left = Math.min(Math.max(4, anchor.left + anchor.width / 2 - box.width / 2), window.innerWidth - box.width - 4);
    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
    target = el;
  };

  const onEnter = (event) => {
    const el = event.target.closest?.('[data-tip]');
    if (el) show(el); else if (target) hide();
  };
  document.addEventListener('mouseover', onEnter);
  document.addEventListener('focusin', onEnter);
  document.addEventListener('focusout', hide);
  document.addEventListener('mousedown', hide);
  document.addEventListener('keydown', hide);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
}
