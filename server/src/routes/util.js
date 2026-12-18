import { HttpError } from '../http/errors.js';

// :id из адреса -> целое число или 404
export function idParam(ctx) {
  if (!/^\d+$/.test(ctx.params.id)) throw new HttpError(404, 'Не найдено');
  const id = Number(ctx.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(404, 'Не найдено');
  return id;
}

export const bodyOf = ctx => ctx.body || {};
