/* Snowstorm figure strings – parse, write, validate and resolve.
 * Works in the browser (window.SAVFIG) and in Node (module.exports) so the server can run the same checks.
 *
 *   figure string:  <category>-<set id>-<colour id>[-<colour id 2>] joined with "."
 *   example:        hd-100-1.hr-101-2.hat-200-3.ch-300-1.lg-400-2.sh-500-1.gl-600-2
 *
 * validate(figure, figureData, { owned, ltdSerials, isAdmin }) checks: syntax, known category, known set, set belongs to
 * the category, one set per category, mandatory categories, colour exists in the part's palette (and rare colours are
 * owned), compatibility rules (excludes / requires), selectable, and ownership (free sets are always owned; shop, event,
 * achievement, admin and LTD sets must be in `owned`; LTD also needs a serial).
 */
(function (root) {
  'use strict';
  const RE = /^[a-z]{2,4}-\d{1,6}(-\d{1,4}){0,2}$/;

  function parse(figure) {
    const out = [], errors = [];
    if (typeof figure !== 'string' || !figure.trim()) return { parts: out, errors: ['empty figure'] };
    if (figure.length > 512) return { parts: out, errors: ['figure too long'] };
    for (const tok of figure.trim().split('.')) {
      if (!RE.test(tok)) { errors.push(`bad token "${tok}"`); continue; }
      const [cat, id, c1, c2] = tok.split('-');
      out.push({ category: cat, set: `${cat}-${+id}`, id: +id, colors: [c1 ? +c1 : null, c2 ? +c2 : null].filter(v => v != null) });
    }
    return { parts: out, errors };
  }
  function stringify(parts) {
    return parts.map(p => [p.category, p.id].concat(p.colors && p.colors.length ? p.colors : []).join('-')).join('.');
  }
  function paletteColor(fd, paletteId, colorId) {
    const pal = fd.palettes[paletteId]; if (!pal) return null;
    return pal.colors.find(c => c.id === colorId) || null;
  }
  /** returns { ok, errors[], warnings[], normalized } – normalized has categories in a stable order and default colours */
  function validate(figure, fd, opts = {}) {
    const owned = new Set(opts.owned || []), errors = [], warnings = [];
    const { parts, errors: perr } = parse(figure); errors.push(...perr);
    const byCat = {};
    for (const p of parts) {
      const cat = fd.categories[p.category];
      if (!cat) { errors.push(`unknown category "${p.category}"`); continue; }
      if (byCat[p.category]) { errors.push(`category "${p.category}" used twice`); continue; }
      const set = fd.sets[p.set];
      if (!set) { errors.push(`unknown set ${p.set}`); continue; }
      if (set.category !== p.category) { errors.push(`${p.set} is not in category ${p.category}`); continue; }
      if (set.selectable === false && !opts.isAdmin) errors.push(`${p.set} cannot be selected`);
      // colours: one per colourable part (missing → the set's default colour)
      // colour slots: one per colourable part, or one per colour region of a part (primary, secondary)
      const cps = [];
      for (const x of (set.parts || []).filter(q => q.colorable)) { if (x.regions && x.regions.length) for (const r of x.regions) cps.push(Object.assign({ palette: x.palette }, r)); else cps.push(x); }
      if (p.colors.length > cps.length) errors.push(`${p.set}: ${p.colors.length} colours given, the set takes ${cps.length}`);
      p.colors = cps.map((cp, i) => {
        const cid = p.colors[i] != null ? p.colors[i] : ((set.defaultColors || [])[i] || set.defaultColor || 1);
        const col = paletteColor(fd, cp.palette || cat.palette, cid);
        if (!col) { errors.push(`${p.set}: colour ${cid} not in palette "${cp.palette || cat.palette}"`); return cid; }
        if (col.rarity && col.rarity !== 'common' && !opts.isAdmin && !owned.has(`color:${cp.palette || cat.palette}:${cid}`)) errors.push(`${p.set}: colour ${cid} (${col.rarity}) not owned`);
        return cid;
      });
      // keep old strings as they were: a trailing extra colour that is the default is left out (ch-300-1, not ch-300-1-1)
      while (p.colors.length > 1 && p.colors[p.colors.length - 1] === (((set.defaultColors || [])[p.colors.length - 1]) || 1)) p.colors.pop();
      // ownership
      const u = set.unlock || { type: 'free' };
      if (u.type !== 'free' && !opts.isAdmin && !owned.has(p.set)) errors.push(`${p.set} not owned (${u.type})`);
      if (set.rarity === 'ltd' && !opts.isAdmin && owned.has(p.set) && !(opts.ltdSerials && opts.ltdSerials[p.set])) errors.push(`${p.set}: limited item without a serial number`);
      byCat[p.category] = p;
    }
    for (const c in fd.categories) if (fd.categories[c].mandatory && !byCat[c]) errors.push(`mandatory category "${c}" missing`);
    // compatibility
    for (const c in byCat) {
      const set = fd.sets[byCat[c].set], cp = set.compat || {};
      for (const x of cp.excludes || []) if (byCat[x] || Object.values(byCat).some(p => p.set === x)) errors.push(`${byCat[c].set} cannot be worn with ${x}`);
      for (const x of cp.requires || []) if (!(byCat[x] || Object.values(byCat).some(p => p.set === x))) errors.push(`${byCat[c].set} needs ${x}`);
    }
    const order = Object.keys(fd.categories);
    const normalized = stringify(order.filter(c => byCat[c]).map(c => byCat[c]));
    return { ok: errors.length === 0, errors, warnings, normalized, parts: byCat };
  }
  /** figure → render parts: [{ category, slot, set, lib, partType, color: palette entry, region, palette }], plus skin + hidden body regions */
  function resolve(figure, fd) {
    const { parts } = parse(figure), out = { skin: 'base', parts: [], hides: [], unknown: [] };
    for (const p of parts) {
      const set = fd.sets[p.set], cat = fd.categories[p.category];
      if (!set || !cat || set.category !== p.category) { out.unknown.push(p.set); continue; }
      let ci = 0;
      for (const part of set.parts || []) {
        const palId = part.palette || cat.palette;
        const nreg = part.colorable && part.regions && part.regions.length ? part.regions.length : (part.colorable ? 1 : 0);
        const cols = [];
        for (let r = 0; r < nreg; r++) { const cid = p.colors[ci] ?? (set.defaultColors || [])[ci] ?? set.defaultColor ?? 1; ci++; cols.push(paletteColor(fd, (part.regions && part.regions[r] && part.regions[r].palette) || palId, cid)); }
        const col = cols[0] || null;
        if (p.category === 'hd') { out.skin = (col && col.value) || 'base'; continue; }
        out.parts.push({ category: p.category, slot: part.slot || cat.slot, set: p.set, lib: part.lib, partType: part.type, palette: palId,
          color: col, colors: cols, regions: part.regions || null, region: part.region || null, anchor: part.anchor || null, offset: part.offset || null,
          template: set.template || null, pattern: part.pattern || set.pattern || null, logo: part.logo || set.logo || null });
      }
      out.hides.push(...(set.hides || []));
    }
    return out;
  }
  /** next free set id in a category (ids are unique across the whole catalogue) */
  function nextId(fd, category) {
    const base = { hd: 100, hr: 101, hat: 200, ch: 300, lg: 400, sh: 500, gl: 600, sc: 700, ac: 800 }[category] || 900;
    const used = new Set(Object.values(fd.sets).map(s => s.id)); let id = base;
    while (used.has(id)) id++;
    return id;
  }
  const api = { parse, stringify, validate, resolve, nextId, paletteColor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SAVFIG = api;
})(typeof window !== 'undefined' ? window : globalThis);
