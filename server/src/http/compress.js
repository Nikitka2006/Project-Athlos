// Сжатие ответов: gzip и brotli из встроенного модуля zlib.
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const COMPRESSIBLE = /^(text\/|application\/(json|javascript|xml)|image\/svg\+xml)/;
export const isCompressible = type => COMPRESSIBLE.test(type);

// Какой способ сжатия понимает браузер (заголовок Accept-Encoding)
export function pickEncoding(req) {
  const h = String(req.headers['accept-encoding'] || '');
  if (/\bbr\b/.test(h)) return 'br';
  if (/\bgzip\b/.test(h)) return 'gzip';
  return null;
}

// quality: для ответов «на лету» нужен быстрый режим, для файлов, которые сжимаются один раз, — максимальный
export function compress(buffer, encoding, { best = false } = {}) {
  if (encoding === 'br') return brotliCompressSync(buffer, { params: { [constants.BROTLI_PARAM_QUALITY]: best ? 9 : 4 } });
  return gzipSync(buffer, { level: best ? 9 : 6 });
}
