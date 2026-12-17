/* Analizador de entrenamientos de gimnasio (texto del entrenador). */
(function (root) {
  'use strict';

  function norm(t) {
    return String(t || '').replace(/\r/g, '').replace(/[’´`‘]/g, "'").replace(/[”“″]/g, '"')
      .replace(/[–—]/g, '-').replace(/×/g, 'x').replace(/[\u2060\u200b\u200c\u200d\u00ad]/g, '').replace(/ /g, ' ');
  }
  function clean(t) { return t.replace(/[*_~]/g, '').replace(/[ \t]+/g, ' ').trim(); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  const GYM_WORDS = /\bgym\b|gimnasio|\brm\b|sentadilla|press banca|peso muerto|cargada|clean and jerk|arrancada|hip thrust|\bhip\b|jal[oó]n|remo sentado|gemelos|rompepal|\bcoso\b/i;
  // Ejercicio base -> [nombre corto, RM que se usa por defecto]
  const BASES = [
    [/clean\s*(?:and|&|y)\s*jerk/i, 'Clean and jerk', 'Clean and jerk'], [/arrancada/i, 'Arrancada', 'Arrancada'], [/cargada/i, 'Cargada', 'Cargada'],
    [/rompepal/i, 'Rompepalés', null], [/\bcoso\b/i, 'Coso', 'Coso'], [/peso muerto/i, 'Peso muerto', 'Peso muerto'],
    [/sentadilla\s+b[uú]lgara/i, 'Búlgara', null], [/sentadilla/i, 'Sentadilla', 'Sentadilla 90'], [/\bhip\b/i, 'Hip', 'Hip thrust'],
    [/press\s*(?:de\s*)?banca/i, 'Press banca', 'Press banca'], [/gemelos/i, 'Gemelos', 'Gemelos barra'], [/jal[oó]n/i, 'Jalón', 'Jalón'],
    [/\bremo\b/i, 'Remo', 'Remo sentado'], [/zancada/i, 'Zancadas', null], [/dominada/i, 'Dominadas', null], [/\bstep\b/i, 'Step', null]
  ];
  function baseOf(txt) { for (const b of BASES) if (b[0].test(txt)) return b; return null; }
  // Nombre corto: ejercicio base + un calificativo ("Cargada split", "Hip unipodal", "Sentadilla 1 pierna")
  function shortLift(full) {
    const b = baseOf(full); if (!b) return shortName(full);
    const t = full.toLowerCase(); let q = '';
    if (/unipodal/.test(t)) q = 'unipodal';
    else if (/\bsplit\b/.test(t) || (b[1] === 'Cargada' && /pie\s+(?:un poco\s+)?adelantad/.test(t))) q = 'split';
    else if (/una pierna|1 pierna|un solo pie/.test(t)) q = '1 pierna';
    else if (/un pie|1 pie/.test(t)) q = '1 pie';
    else if (/completa/.test(t)) q = 'completa';
    else if (/abierto/.test(t)) q = 'abierto';
    else if (/thrust/.test(t)) q = 'thrust';
    else if (/sentado/.test(t)) q = 'sentado';
    else if (/\b90\b/.test(t)) q = '90';
    else if (/\bbarra\b/.test(t) && b[1] === 'Gemelos') q = 'barra';
    return b[1] + (q ? ' ' + q : '');
  }
  function isGym(text) {
    const t = norm(text);
    const hits = (t.match(new RegExp(GYM_WORDS.source, 'gi')) || []).length;
    return hits >= 2 || /%\s*del\s*rm/i.test(t);
  }

  // "3 x (8+6)" -> [[8,6],[8,6],[8,6]] ; "12 + 10 + 8" / "12-10-8" -> [[12],[10],[8]] ; "4 x 6" -> [[6]x4]
  function parseScheme(t) {
    let m = t.match(/(\d+)\s*x\s*\(\s*(\d+(?:\s*\+\s*\d+)+)\s*\)/i);
    if (m) { const tand = m[2].split('+').map(s => +s.trim()); return Array.from({ length: +m[1] }, () => tand.slice()); }
    m = t.match(/(\d{1,2}(?:\s*[+\-]\s*\d{1,2})+)\s*[*_]*\s*(?:repes?\s*)?[*_]*\s*al\s*\d/i);
    if (m) return m[1].split(/[+\-]/).map(s => [+s.trim()]);
    m = t.match(/(\d+)\s*x\s*(\d+)\s*[*_]*\s*al\s*\d/i);
    if (m) return Array.from({ length: +m[1] }, () => [+m[2]]);
    // "3 x 8. Todos los movimientos…" al principio de la línea
    m = t.match(/^\s*[-•*]*\s*(\d+)\s*x\s*(\d+)(?:\s*\+\s*(\d+))?(?=[\s.,]|$)/i);
    if (m && +m[2] < 30) { const tand = [+m[2]].concat(m[3] ? [+m[3]] : []); return Array.from({ length: +m[1] }, () => tand.slice()); }
    return null;
  }

  function shortName(n) {
    n = n.replace(/[.:]+$/, '').trim();
    if (n.length > 26) {
      const m = n.match(/^(.{3,}?)\s+(?:con|en|de forma|desde|sin)\s+/i);
      if (m) n = m[1];
    }
    return cap(n);
  }

  function parseGym(input) {
    const t = norm(input);
    const lines = t.split('\n');
    const firstIdx = lines.findIndex(l => l.trim());
    let title = firstIdx >= 0 ? clean(lines[firstIdx]).replace(/[:.]$/, '') : 'Gimnasio';
    const out = { title, scheme: null, pct: null, pctMax: null, lifts: [], applied: [], drags: null, notes: [], dragLines: [] };
    // título que en realidad es el esquema: "3 x 8. Todos los movimientos…"
    const ts = firstIdx >= 0 ? parseScheme(clean(lines[firstIdx])) : null;
    if (ts && /^\s*[-•*]*\s*\d+\s*x\s*\d/.test(clean(lines[firstIdx]))) {
      out.scheme = ts; const rest = clean(lines[firstIdx]).replace(/^\s*\d+\s*x\s*\d+(?:\s*\+\s*\d+)?\.?\s*/, '');
      out.title = 'Gym · ' + ts.length + '×' + ts[0].join('+'); if (rest) out.notes.push(rest);
    }

    const pctM = t.match(/al\s*(\d{2,3})(?:\s*-\s*(\d{2,3}))?\s*%/i);
    out.pct = pctM ? +pctM[1] : null; out.pctMax = pctM && pctM[2] ? +pctM[2] : null;

    let mode = 'lifts', group = null;
    lines.forEach((raw, idx) => {
      if (idx === firstIdx || !raw.trim()) return;
      const c = clean(raw);
      if (!out.scheme && /%/.test(c)) { const sc = parseScheme(c); if (sc) out.scheme = sc; }

      if (/ejercicios aplicados/i.test(c)) { mode = 'applied'; return; }
      if (/ejercicios a realizar/i.test(c)) { mode = 'lifts'; if (c.length > 60) out.notes.push(c.replace(/^-\s*/, '')); return; }
      if (/arrastre|\bfuera\b/i.test(c) && !(mode === 'lifts' && /^\s*\*/.test(raw) && !/fuera/i.test(c))) {
        mode = 'drags';
        if (!out.drags) out.drags = { blocks: 0, reps: 0, dist: 30, optional: false, blockNotes: [], loads: null };
        if (/si (te|os) da tiempo|si da tiempo|opcional/i.test(c)) out.drags.optional = true;
        dragLine(c);
        out.dragLines.push(c);
        return;
      }
      if (/^\s*repes?\b/i.test(c)) return;

      if (mode === 'lifts') {
        // T. 10 … = transición: 10 repeticiones de otro ejercicio después de cada serie
        const tm = c.match(/^T\s*\.\s*(\d+)?\s*(.*)$/i);
        if (tm && out.lifts.length) {
          const txt = tm[2].replace(/^[.\s]+/, ''); const rm = tm[1] || (txt.match(/(\d+)\s*(?:rebotes|repes|repeticiones|saltos|lanzamientos)/i) || [])[1] || '';
          let nm = txt.split(/\.\s|\(|,/)[0].replace(/^\d+\s*/, '').trim(); if (nm.length > 44) nm = nm.slice(0, 42).replace(/\s+\S*$/, '') + '…';
          out.lifts[out.lifts.length - 1].trans = { reps: rm, name: cap(nm), detail: txt };
          return;
        }
        const bold = raw.match(/^\s*[-•]?\s*\*([^*]+)\*\s*\.?\s*(.*)$/);
        let name, detail = '';
        if (bold) { name = bold[1]; detail = clean(bold[2]); }
        else if (baseOf(c) && /^[-•\s]*[a-záéíóúñ]/i.test(c) && !/^(la idea|cerramos|fuera|nota|todos|hoy)/i.test(c)) { const sp = c.match(/^([^.(]+)[.(]?\s*(.*)$/); name = sp[1]; detail = sp[2]; }
        else if (c.length <= 45 && /[a-záéíóúñ]/i.test(c) && !/%|^(la idea|cerramos|fuera|nota)/i.test(c) && !/^\d+\./.test(c)) name = c;
        if (!name) { out.notes.push(c); return; }
        const whole = name + ' ' + detail;
        // ejercicio con su propio esquema (refuerzos con goma…): va con los aplicados
        const own = name.match(/(\d+)\s*x\s*(\d+(?:\s*\+\s*\d+)?)/i);
        if (own) {
          const nm = clean(name.replace(own[0], '').replace(/\bde cada\b/i, '').replace(/[.\s]+$/, ''));
          const parts = nm.replace(/^refuerzos?\s+(?:de\s+)?/i, '').split(/\s+y\s+|,\s*/).map(x => cap(x.trim())).filter(Boolean);
          const variants = (/de cada/i.test(name) && parts.length > 1 ? parts : [cap(nm)]).map((v, k) => ({ code: '', name: v, detail: k === 0 ? detail : '' }));
          out.applied.push({ num: '', name: cap(nm), schemes: [{ sets: +own[1], reps: own[2].replace(/\s/g, '') }], variants, detail: clean(whole) });
          return;
        }
        let note = '';
        name = name.replace(/\(([^)]*)\)/g, (m0, g) => { note = g; return ''; }).trim();
        const pm = whole.match(/(\d{2,3})(?:\s*-\s*(\d{2,3}))?\s*%/);
        const iso = whole.match(/(\d+)\s*["”]\s*iso/i);
        const fx = whole.match(/barra\s+de\s+(\d+(?:[.,]\d+)?)\s*k(?:g|ilos)?\b(?:\s*\+?-\s*(\d+)\s*k)?/i);
        const refM = whole.match(/\brm\s+(?:nuevo\s+)?(?:de la\s+|del?\s+)?([a-záéíóúñ][a-záéíóúñ0-9 ]*?)\s*(?:\(|\.|,|\*|$)/i);
        const refB = refM ? baseOf(refM[1]) : null;
        const nameClean = clean(name.replace(/(\d{2,3})(?:\s*-\s*(\d{2,3}))?\s*%\s*(?:rm)?(?:\s+[a-záéíóúñ ]+\d*)?/i, '').replace(/\d+\s*["”]\s*iso/i, '').replace(/[.:]+$/, ''));
        const full = nameClean || clean(name);
        full.split(/\s*\/\s*/).forEach(n => {
          if (!n) return;
          const b = baseOf(n);
          const ref = refB ? (refM[1].trim().toLowerCase() === 'sentadilla 90' ? 'Sentadilla 90' : refB[2] || cap(refM[1].trim())) : (b ? b[2] : null);
          out.lifts.push({ name: shortLift(n), full: n, detail: [shortLift(n) !== cap(n) ? cap(n) : '', detail, note].filter(Boolean).join(' · '), ref: ref || null,
            pct: pm ? +pm[1] : null, pctMax: pm && pm[2] ? +pm[2] : null, iso: iso ? iso[1] + '" iso' : '', fixed: fx ? fx[1].replace(',', '.') : null, tol: fx && fx[2] ? fx[2] : null });
        });
        return;
      }

      if (mode === 'applied') {
        const v = c.match(/^(\d+)\.\s?(\d+)\.?\s+(.+)$/);
        if (v) {
          if (!group) { group = { num: v[1], name: 'Ejercicio ' + v[1], schemes: [], variants: [] }; out.applied.push(group); }
          const txt = v[3];
          const nm = txt.split(/,|\.\s|\s-\s/)[0];
          group.variants.push({ code: v[1] + '.' + v[2], name: nm.length > 70 ? nm.slice(0, 68) + '…' : nm, detail: txt });
          return;
        }
        const g = c.match(/^(\d+)\.\s+(.+)$/);
        if (g) {
          const txt = g[2];
          const schemes = [];
          let m; const re = /(\d+)\s*x\s*(\d+(?:\s*\+\s*\d+)?)\s*(segundos|seg|s\b|metros|m\b)?/gi;
          while ((m = re.exec(txt))) schemes.push({ sets: +m[1], reps: m[2].replace(/\s/g, '') + (m[3] ? (/^s/i.test(m[3]) ? ' s' : ' m') : '') });
          group = { num: g[1], name: cap(txt.split(/[(:]/)[0].replace(/[.\s]+$/, '').trim()), schemes, variants: [], detail: txt };
          out.applied.push(group);
          return;
        }
        if (group && group.variants.length) group.variants[group.variants.length - 1].detail += ' ' + c;
        else out.notes.push(c);
        return;
      }

      if (mode === 'drags') {
        // "Medio fondo y fondo - 3 x 150, soltamos paracas…": una opción por grupo
        const og = c.match(/^[-•\s]*((?:medio\s*fondo|fondo|velocidad|vallas|lanzador|saltador|velocistas|fondistas)[^:]*?)(?:\s+-\s+|\s*:\s*)(.+)$/i);
        const ox = og && og[2].match(/(\d+)\s*x\s*(\d{2,4})/i);
        if (og && ox) { (out.outside = out.outside || []).push({ g: cap(og[1].trim()), text: og[2], count: +ox[1], dist: +ox[2] }); return; }
        dragLine(c); out.dragLines.push(c);
      }
    });

    function dragLine(c) {
      const d = out.drags; let used = false;
      const sc = c.match(/(\d+)\s*x\s*\(?\s*(\d+)\s*x\s*(\d+)\s*\)?/i);
      if (sc && !d.blocks) { d.blocks = +sc[1]; d.reps = +sc[2]; d.dist = +sc[3]; used = true; }
      const bn = c.match(/^\s*(\d)\s*(?:er|do|ro|to|º|o)?\s*bloque[^-:]*[-:]\s*(.+)$/i);
      if (bn) { d.blockNotes[+bn[1] - 1] = clean(bn[2]); used = true; }
      const ld = c.match(/(\d+(?:,\d+)?)\s*k\w*\s*-\s*(\d+(?:,\d+)?)\s*k\w*\s*-\s*(\d+(?:,\d+)?)\s*k/i);
      if (ld && !d.loads) d.loads = [ld[1], ld[2], ld[3]];
      return used;
    }

    // asignar series a cada variante
    out.applied.forEach(g => {
      if (!g.variants.length) g.variants.push({ code: g.num, name: g.name, detail: '' });
      g.variants.forEach((v, i) => {
        const s = g.schemes.length === g.variants.length ? g.schemes[i] : (g.schemes[0] || { sets: 1, reps: '' });
        v.sets = s.sets; v.reps = s.reps;
      });
    });
    if (out.drags && !out.drags.blocks) out.drags = null;
    const rt = t.match(/nuevo\s+rm\s+con\s+la\s+(?:serie\s+)?de\s+(\d+)\s*rep/i); out.rmTest = rt ? +rt[1] : null;
    if (!out.scheme) out.scheme = [[10], [10], [10]];
    return out;
  }

  const api = { parseGym, isGym, parseScheme };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GymParser = api;
})(this);
