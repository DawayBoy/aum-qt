import { h } from '../dom.js';

export async function render(ctx) {
  ctx.body.append(h('p', { class: 'empty' }, 'กำลังพัฒนา'));
}
