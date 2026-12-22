// Pure text helpers for narration ids (Phase 4 extraction from game.js).
export const stripTags = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/["\u201c\u201d]/g, '').replace(/\s+/g, ' ').trim();
export function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
export function narrId(who, text, verse) { const slug = stripTags(who).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32); return slug + '_' + fnv(stripTags(text) + '|' + stripTags(verse)).toString(36).slice(0, 5); }
