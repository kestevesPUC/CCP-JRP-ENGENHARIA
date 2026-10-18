'use strict';

/**
 * Número de telefone brasileiro → formato internacional só com dígitos (DDI 55 + DDD + número).
 * Aceita "(31) 99999-9999", "31 3333-4444", "+55 31 99999-9999". Retorna null se não for um telefone válido.
 * Celulares têm 9 dígitos (começam com 9); fixos, 8.
 */
function normalizeBrazilianPhone(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2);
  if (digits.length !== 10 && digits.length !== 11) return null;
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  const number = digits.slice(2);
  if (number.length === 9 && number[0] !== '9') return null;
  return `55${digits}`;
}

module.exports = { normalizeBrazilianPhone };
