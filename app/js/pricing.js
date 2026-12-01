// Pricing rules: suggested selling price = higher market price + markup %, rounded up to whole baht.
import { fmt } from './money.js';

export const NO_MARKUP = 'ค่าแรง';

export function marketBase(c) {
  const tw = Number(c?.twPrice) || 0;
  const hp = Number(c?.hpPrice) || 0;
  if (tw <= 0 && hp <= 0) return null;
  return hp > tw ? { base: hp, shop: 'โฮมโปร' } : { base: tw, shop: 'ไทวัสดุ' };
}

export function markupFor(category, pricing) {
  if (category === NO_MARKUP) return null;
  const v = pricing?.byCategory?.[category];
  return Number.isFinite(v) ? v : (pricing?.markupPct ?? 13);
}

export function suggestedPrice(c, pricing) {
  const pct = markupFor(c?.category || '', pricing);
  const m = marketBase(c);
  if (pct === null || !m) return null;
  const raw = (m.base * (100 + pct)) / 100;
  const price = Math.ceil(raw / 100 - 1e-9) * 100;
  return { base: m.base, shop: m.shop, pct, price };
}

export function ageDays(isoDate, todayIso) {
  if (!isoDate || !todayIso) return null;
  const a = Date.parse(isoDate.slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(todayIso.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

export function isStale(c, pricing, todayIso) {
  if (!marketBase(c)) return true;
  const age = ageDays(c.refUpdated, todayIso);
  return age === null || age > (pricing?.staleDays ?? 60);
}

export function suggestionText(s) {
  if (!s) return 'ยังไม่มีราคาแนะนำ';
  return `ราคาแนะนำ ฿${fmt(s.price)} (ตลาด ฿${fmt(s.base)} ${s.shop} + ${s.pct}%)`;
}

/** Why a material's market price needs updating, or null when it is fine (labor never warns). */
export function staleLabel(c, pricing, todayIso) {
  if (markupFor(c?.category || '', pricing) === null) return null;
  if (!marketBase(c)) return '⚠ ยังไม่มีราคาตลาด';
  const age = ageDays(c.refUpdated, todayIso);
  if (age === null) return '⚠ ไม่ทราบวันที่อัปเดตราคา';
  return age > (pricing?.staleDays ?? 60) ? `⚠ ราคาเก่า ${age} วัน` : null;
}
