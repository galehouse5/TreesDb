import * as cheerio from "cheerio";

/**
 * React sends a large page in pieces: a `<template id="P:7">` marks a gap, the
 * missing part follows later as the children of `id="S:7"`, and a small script
 * moves it into place. This does the same move, so the extractors read the page
 * a visitor's browser ends up with.
 */
export function joinStreamedHtml(html: string): string {
  if (!html.includes('<template id="P:')) return html;
  const $ = cheerio.load(html);
  $('template[id^="P:"]').each((_, gap) => {
    const piece = $(`[id="S:${gap.attribs.id!.slice(2)}"]`).first();
    if (piece.length === 0) return;
    $(gap).replaceWith(piece.contents());
    piece.remove();
  });
  return $.html();
}
