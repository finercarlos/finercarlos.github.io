/* Entrenos — app de registro de entrenamientos (PWA, datos en el propio móvil) */
(function () {
  'use strict';
  const VERSION = '22';
  const LS_W = 'entrenos.workouts.v1', LS_D = 'entrenos.draft.v1', LS_RM = 'entrenos.rms.v1', LS_SET = 'entrenos.settings.v1', LS_CALC = 'entrenos.calc.v1';
  const SEED_EX = ['Clean and jerk', 'Arrancada', 'Cargada', 'Coso', 'Peso muerto', 'Sentadilla 90', 'Hip thrust', 'Press banca', 'Gemelos barra', 'Jalón', 'Remo sentado'];
  const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const SERIES_DAYS = [1, 4]; // lunes y jueves

  const $app = document.getElementById('app');
  const $hdr = document.getElementById('hdr');
  const $title = document.getElementById('title');

  // ---------- almacenamiento ----------
  function load(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('No se pudo guardar en el móvil'); } }
  let workouts = load(LS_W, []);
  let draft = load(LS_D, null) || newDraft();
  const S = { skipCompMode: (() => { try { return localStorage.getItem('entrenos.cmskip') === todayISO(); } catch (e) { return false; } })(), view: 'input', detailId: null, edit: false, prog: null, calcTab: 'pace', ocr: null };
  let rms = load(LS_RM, null) || { round: 2.5, list: SEED_EX.map(n => ({ id: uid(), name: n, rm: null, date: null, history: [] })) };
  let settings = load(LS_SET, { apiKey: '' });
  if (!settings.v15) { settings.theme = 'auto'; settings.v15 = true; save(LS_SET, settings); }
  let calc = load(LS_CALC, { mode: 't2p', dist: '300', time: '45', pace: '15', unit: '100', ex: '', w: '', r: '' });
  function persistRM() { save(LS_RM, rms); }
  const LS_WKA = 'entrenos.weeksauto.v1';
  let weeksAuto = load(LS_WKA, {});
  // "semana 1 carga" · "segunda semana de carga" · "semana de descarga" -> etiqueta de la semana
  function weekTagFromText(t) {
    const s = String(t || '').toLowerCase();
    if (/\bdescarga\b/.test(s)) return 'D';
    const ORDS = { primera: 1, segunda: 2, tercera: 3, cuarta: 4 };
    let m = s.match(/semana\s*(\d)\s*(?:de\s*)?carga\b/); if (m && +m[1] >= 1 && +m[1] <= 4) return 'C' + m[1];
    m = s.match(/(primera|segunda|tercera|cuarta)\s+semana\s+(?:de\s+)?carga\b/); if (m) return 'C' + ORDS[m[1]];
    m = s.match(/\bcarga\s*(\d)\b/); if (m && +m[1] >= 1 && +m[1] <= 4) return 'C' + m[1];
    return null;
  }
  function autoWeekTag(w) {
    const tag = weekTagFromText((w.raw || '') + ' ' + (w.group || '')); if (!tag) return null;
    const k = weekStart(w.date);
    if (weekTags[k] && !weeksAuto[k]) return null; // la marcaste tú: no se toca
    if (weekTags[k] === tag) return null;
    weekTags[k] = tag; weeksAuto[k] = true; save(LS_WK, weekTags); save(LS_WKA, weeksAuto); return tag;
  }
  const LS_WK = 'entrenos.weeks.v1', LS_PB = 'entrenos.pbs.v1';
  let pbs = load(LS_PB, []);
  const LS_COMP = 'entrenos.comps.v1';
  let comps = load(LS_COMP, []);
  let weekTags = load(LS_WK, null);
  if (!weekTags) { weekTags = {}; weekTags[weekStart(todayISO())] = 'C1'; save(LS_WK, weekTags); weeksAuto[weekStart(todayISO())] = true; save(LS_WKA, weeksAuto); }

  function newDraft() { return { stage: 'paste', raw: '', date: todayISO(), parsed: null, includeCommon: true, workout: null, editingId: null }; }
  function persistDraft() { save(LS_D, draft); }
  function persistW() { save(LS_W, workouts); }

  // ---------- fechas ----------
  function todayISO() { const d = new Date(); return iso(d); }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function weekStart(s) { const d = parseISO(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); }
  function isoWeekNum(s) {
    const d = parseISO(s); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const w1 = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7);
  }
  function fmtDate(s, long) { const d = parseISO(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + (long ? ' ' + d.getFullYear() : ''); }
  function dayInfo(s) {
    const d = parseISO(s).getDay();
    return SERIES_DAYS.includes(d) ? '<span class="pill acc">' + cap(DAYS[d]) + ' · día de series</span>' : '<span class="pill">' + cap(DAYS[d]) + '</span>';
  }

  // ---------- tiempos ----------
  // Admite: 52.4 · 52,4 · 1:02.5 · 1'02.5 · 1,02,5 · 2,45 (en 900 = 2:45)
  function parseTime(str, dist) {
    let s = String(str || '').trim().replace(/\s/g, '').replace(/,/g, '.').replace(/["s]$/, '');
    if (!s) return null;
    let m;
    if ((m = s.match(/^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/))) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    if ((m = s.match(/^(\d+)[:'](\d{1,2}(?:\.\d+)?)$/))) return +m[1] * 60 + +m[2];
    if ((m = s.match(/^(\d+)\.(\d{2})\.(\d+)$/))) return +m[1] * 60 + +m[2] + +('0.' + m[3]);
    if ((m = s.match(/^(\d+)\.(\d{2})$/)) && dist >= 200 && +m[1] < 10) return +m[1] * 60 + +m[2];
    if ((m = s.match(/^\d+(?:\.\d+)?$/))) return +s;
    return null;
  }
  function fmtT(sec) {
    if (sec == null || isNaN(sec)) return '—';
    const r = Math.round(sec * 100) / 100;
    if (r < 60) return trimZ(r.toFixed(2));
    const h = Math.floor(r / 3600), mi = Math.floor((r % 3600) / 60), se = r - h * 3600 - mi * 60;
    let ss = trimZ(se.toFixed(2)); if (se < 10) ss = '0' + ss;
    return (h ? h + ':' + String(mi).padStart(2, '0') : mi) + ':' + ss;
  }
  function trimZ(s) { return s.replace(/\.?0+$/, '') || '0'; }
  function per100(sec, dist) { return fmtT(Math.round(sec / dist * 1000) / 10).replace('.', ',') + (sec / dist * 100 < 60 ? ' s' : '') + '/100m'; }
  function paceStr(sec, dist) {
    if (!sec || !dist) return '';
    const p100 = per100(sec, dist);
    if (dist >= 200) { const p = sec / dist * 1000; return fmtT(Math.round(p)).replace(/\.\d+$/, '') + '/km · ' + p100; }
    return (dist / sec).toFixed(2) + ' m/s · ' + p100;
  }
  function repSec(r) { return r.unit === 'm' ? null : parseTime(r.value, r.dist); }
  function repNum(r) { const v = parseFloat(String(r.value).replace(',', '.')); return isNaN(v) ? null : v; }

  // ---------- utilidades ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  const ICONS = {
    dumbbell: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    cloud: '<path d="M7 18a4 4 0 01-.5-8A6 6 0 0118 9a4.5 4.5 0 01-.5 9z"/>',
    wind: '<path d="M3 9h12a3 3 0 10-3-3M3 15h16a3 3 0 11-3 3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 01-4 4H4"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
    auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16" /><path d="M12 4a8 8 0 010 16z" fill="currentColor"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    square: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    band: '<rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-35 12 12)"/><path d="M10.5 11.5h.01M13.5 12.5h.01"/>'
  };
  function ic(n) { return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }
  // Títulos cortos: "Gym aplicado 1 primera semana: Refuerzo…" -> "Gym 1 · Semana 1"
  const ORD = { primera: 1, primer: 1, segunda: 2, segundo: 2, tercera: 3, tercer: 3, cuarta: 4, cuarto: 4, quinta: 5, sexta: 6 };
  function shortTitle(t) {
    let s = String(t || '').split(':')[0].replace(/\([^)]*\)/g, ' ').replace(/[*_]/g, ' ');
    s = s.replace(/\b(primera|primer|segunda|segundo|tercera|tercer|cuarta|cuarto|quinta|sexta)\s+semana\b/gi, (m, o) => 'semana ' + ORD[o.toLowerCase()]);
    s = s.replace(/\bsemana\s+(\d+)/gi, '· Semana $1');
    s = s.replace(/\b(aplicado|aplicada|entrenamiento de|entrenamiento|series de|sesión de|sesion de)\b/gi, ' ');
    s = s.replace(/medio\s*fondo\s*[-\/]\s*fondo/gi, 'Medio fondo').replace(/\s*-\s*/g, ' · ').replace(/\s+/g, ' ').trim();
    s = s.replace(/^·\s*|\s*·$/g, '').replace(/·\s*·/g, '·');
    if (!s) s = String(t || 'Entreno').slice(0, 24);
    s = s.toLowerCase().replace(/(^|·\s)(\S)/g, (a, b, c) => b + c.toUpperCase()).replace(/\bgym\b/i, 'Gym');
    if (s.length > 32) { const w = s.split(' '); let o = ''; for (const x of w) { if ((o + ' ' + x).trim().length > 30) break; o = (o + ' ' + x).trim(); } s = o.replace(/[·\s]+$/, '') + '…'; }
    return s;
  }
  function prettyTitle(t) { return t.toLowerCase().replace(/(^|[\s\-\/])(\S)/g, (a, b, c) => b + c.toUpperCase()); }
  let tt;
  function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  const ICON = {
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>',
    unlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 017.5-2"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>'
  };

  // ---------- construir el entreno a partir de lo elegido ----------
  function buildWorkout(secIdx, varIdx) {
    const p = draft.parsed; const sec = p.sections[secIdx];
    const variant = varIdx != null && sec.variants ? sec.variants[varIdx] : null;
    const parts = [];
    let notes = sec.notes.slice();
    if (p.common && draft.includeCommon) {
      parts.push(...JSON.parse(JSON.stringify(p.common.parts)));
      notes = p.common.notes.concat(notes);
    }
    parts.push(...JSON.parse(JSON.stringify(sec.parts)));
    if (variant) parts.forEach(pt => pt.blocks.forEach(b => b.reps.forEach(r => {
      if (r.dist != null && variant.map[r.dist] != null) { const nd = variant.map[r.dist]; r.label = r.label.replace(/^\d+/, String(nd)); r.dist = nd; }
      if (r.dist != null && variant.notes && variant.notes[r.dist]) r.note = variant.notes[r.dist];
    })));
    if (!parts.some(x => x.blocks.length)) parts.push({ title: 'Series', text: '', blocks: [{ optional: false, restAfter: '', reps: [] }] });
    return { id: null, date: draft.date, group: sec.title + (variant ? ' · ' + variant.name : ''), raw: draft.raw, notes, parts, comment: '', rpe: null };
  }

  // ---------- vistas ----------
  function render() {
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.nav === ({ detail: 'history', report: 'history', settings: 'input', comp: 'progress', cm: 'progress' }[S.view] || S.view)));
    $hdr.innerHTML = '';
    if (S.view !== S.lastView) { S.lastView = S.view; $app.classList.remove('enter'); void $app.offsetWidth; $app.classList.add('enter'); }
    if (S.view === 'cm') { const c = comps.find(x => x.id === S.cmId); if (c) renderCompMode(c); else { S.view = 'progress'; render(); } }
    else if (S.view === 'comp') renderComp();
    else if (S.view === 'report') renderReport();
    else if (S.view === 'calc') renderCalc();
    else if (S.view === 'settings') renderSettings();
    else if (S.view === 'input') renderInput();
    else if (S.view === 'history') renderHistory();
    else if (S.view === 'detail') renderDetail();
    else if (S.view === 'progress') renderProgress();
  }

  function renderInput() {
    if (draft.stage === 'paste' && !S.skipCompMode && todaysComp()) { renderCompMode(todaysComp()); return; }
    if (draft.stage === 'paste') {
      $title.innerHTML = 'Nuevo entreno<small>Pega el mensaje o sube una foto</small>';
      $hdr.innerHTML = '<button class="hdrbtn" data-act="settings">Ajustes</button>';
      $app.innerHTML = `
        ${compCountdownHtml(true)}
        <div class="datebox"><input type="date" id="date" value="${esc(draft.date)}"> ${dayInfo(draft.date)}</div>
        <textarea id="raw" placeholder="Pega aquí el entrenamiento (carrera o gimnasio) tal cual te lo manda tu entrenador. Puedes juntar fotos y mensajes: el texto de cada foto se añade aquí y debajo pegas las aclaraciones…">${esc(draft.raw)}</textarea>
        <div id="ocrstatus">${ocrStatusHtml()}</div>
        <div class="row" style="margin-top:10px">
          <button class="btn" data-act="paste">Pegar</button>
          <button class="btn" data-act="photo">${ic('camera')} Foto</button>
          <button class="btn pri grow" data-act="analyze">Analizar</button>
        </div>
        <div class="card small" style="margin-top:10px"><b>¿Foto de pizarra o libreta?</b> Pásala por la app de Claude (tu plan, sin coste extra): compártela a Claude, pega las instrucciones, copia la respuesta y pégala aquí arriba.
          <button class="btn block" data-act="copyclaude" style="margin-top:8px">${ic('copy')} Copiar instrucciones para Claude</button></div>
        <div class="card" style="margin-top:16px"><b>${ic('pen')} ¿Entrenaste sin mensaje del entrenador?</b>
          <p class="small muted" style="margin:4px 0 8px">Cuéntamelo en una frase y lo apunto. Ej: <i>"Rodaje 30 min y 6x200 a 31"</i> o <i>"Gym: sentadilla y press banca, piernas cargadas"</i>.</p>
          <div style="position:relative"><textarea class="field" id="quick" style="min-height:64px;padding-right:56px" placeholder="Qué hiciste… (o pulsa el micro y dímelo)">${esc(draft.quick || '')}</textarea>
          <button class="ib mic ${S.listening ? 'on' : ''}" data-act="mic" aria-label="Dictar" style="position:absolute;right:6px;top:6px">${S.listening ? '■' : ic('mic')}</button></div>
          ${S.listening ? '<div class="tiny" style="color:var(--bad);margin-top:4px">● Escuchando… habla y pulsa ■ al terminar</div>' : ''}
          <div class="rpe" style="margin:8px 0">${[...Array(10)].map((_, i) => `<button data-act="quickrpe" data-v="${i + 1}" class="${draft.quickRpe === i + 1 ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
          <button class="btn block" data-act="quicksave">Apuntar (fecha de arriba)</button></div>
        <p class="muted small" style="margin-top:14px">Consejo: copia el mensaje entero de WhatsApp. Las secciones en mayúsculas (<b>_*VELOCIDAD-VALLAS*_</b>) se convierten en opciones y cada <b>*Dinámica*</b> en bloques para rellenar.</p>`;
      return;
    }
    if (draft.stage === 'choose') {
      $title.innerHTML = '¿Qué grupo haces hoy?<small>' + fmtDate(draft.date) + '</small>';
      $hdr.innerHTML = '<button class="hdrbtn" data-act="back-paste">Texto</button>';
      const p = draft.parsed;
      let h = '';
      if (p.gym) {
        const g = p.gym;
        h += `<button class="opt" data-act="choose-gym"><b>${ic('dumbbell')} ${esc(g.title)}</b><span class="small muted">${esc(g.lifts.map(l => l.name).join(' · '))}${g.applied.length ? ' · ' + g.applied.length + ' ejercicios aplicados' : ''}${g.drags ? ' · arrastres' : ''}</span><br><span class="pill" style="margin-top:8px">${esc(schemeStr(g.scheme))}${g.pct ? ' al ' + g.pct + '%' : ''}</span></button>`;
        $app.innerHTML = h + '<button class="addrep" data-act="as-run">No es de gimnasio → tratarlo como entreno de carrera</button>';
        return;
      }
      if (p.common && (p.common.parts.length || p.common.notes.length)) {
        h += `<label class="check"><input type="checkbox" id="inclCommon" ${draft.includeCommon ? 'checked' : ''}>
          <span><b>Incluir parte común</b><br><span class="small muted">${esc(p.common.parts.map(x => x.title).concat(p.common.notes.map(n => n.split(/[.(]/)[0])).slice(0, 4).join(' · '))}</span></span></label>`;
      }
      const mine = settings.lastGroup || '';
      const order = p.sections.map((s, i) => i).sort((a, b) => (nk(shortTitle(p.sections[b].title)) === mine) - (nk(shortTitle(p.sections[a].title)) === mine));
      order.forEach(i => { const s = p.sections[i];
        const nReps = s.parts.reduce((a, x) => a + x.blocks.reduce((b, bl) => b + bl.reps.filter(r => !r.optional && !bl.optional).length, 0), 0);
        const desc = s.parts.map(x => x.title + (x.blocks.length ? ': ' + summarizeStructure(x) : '')).join(' · ');
        const opts = [{ v: '', name: s.variants && s.variants.length ? 'General' : '' }].concat((s.variants || []).map((vv, k) => ({ v: k, name: vv.name, map: vv.map })));
        opts.forEach(o => {
          const vv = o.v === '' ? null : s.variants[o.v];
          const sub = vv && vv.notes ? Object.keys(vv.notes).map(k => 'Los ' + k + ' ' + vv.notes[k]).join(', ') : o.map && Object.keys(o.map).length ? 'Cambia ' + Object.keys(o.map).map(k => k + '→' + o.map[k]).join(', ') : desc;
          h += `<button class="opt" data-act="choose" data-i="${i}" data-v="${o.v}"><b>${vv && vv.notes ? esc(vv.name) : esc(shortTitle(s.title)) + (o.name ? ' · ' + esc(o.name) : '')}${mine && nk(shortTitle(s.title)) === mine ? ' <span class="pill acc">tu grupo</span>' : ''}</b><span class="small muted">${esc(sub || 'Sin series detectadas — podrás añadirlas a mano')}</span><br><span class="pill" style="margin-top:8px">${nReps} series</span></button>`;
        });
      });
      $app.innerHTML = h + '<button class="addrep" data-act="as-gym">¿Es de gimnasio? → tratarlo como gimnasio</button>';
      return;
    }
    renderForm();
  }

  function summarizeStructure(part) {
    const one = bl => {
      const inner = bl.reps.filter(r => !r.optional);
      const optR = bl.reps.length - inner.length;
      const labs = inner.map(r => r.label);
      if (labs.length > 1 && labs.every(l => l === labs[0])) return labs.length + '×' + labs[0] + (optR ? '(+' + optR + ')' : '');
      return labs.join('-') + (optR ? '(+' + optR + ')' : '');
    };
    const bl = part.blocks.filter(b => !b.optional);
    const optB = part.blocks.length - bl.length;
    if (!bl.length) return '';
    const strs = bl.map(one);
    if (strs.every(x => x === strs[0])) return bl.length > 1 || optB ? bl.length + (optB ? '-' + (bl.length + optB) : '') + '×(' + strs[0] + ')' : strs[0];
    return strs.join(' / ');
  }

  function repRow(r, p, b, i) {
    if (r.unit === 'task') {
      const done = r.status === 'locked';
      return `<button class="grow-row cl ${done ? 'done' : ''} ${S.pop === `${p}-${b}-${i}` ? 'pop' : ''}" data-act="task" data-p="${p}" data-b="${b}" data-r="${i}"><span class="gchk">${done ? ic('check') : ''}</span><span class="greps" style="font-size:16px;font-weight:650">${esc(r.label)}</span></button>`;
    }
    const cls = ['rep', S.pop === `${p}-${b}-${i}` ? 'pop' : '', r.status === 'locked' ? 'locked' : '', r.status === 'skipped' ? 'skipped' : '', r.optional ? 'opt-rep' : ''].join(' ');
    const dis = r.status !== 'pending' && !S.edit ? 'disabled' : '';
    const unitLab = r.unit === 'm' ? 'metros' : (r.dist ? 'm' : '');
    const ph = r.status === 'skipped' ? (r.value ? 'Incompleta' : 'No hecha') : (r.unit === 'm' ? 'distancia (m)' : 'ej ' + exampleTime(r.dist));
    const lab = S.edit
      ? `<button class="editlab" data-act="editdist" data-p="${p}" data-b="${b}" data-r="${i}">${esc(r.label)}<small style="display:block;font-size:10px;color:var(--acc);font-weight:700">cambiar</small></button>`
      : `<div class="lab">${esc(r.dist ? r.dist : r.label.split(' ')[0])}<small>${esc(r.dist ? unitLab + ' ' + r.label.replace(/^[\d.,]+\s*/, '') : r.label.split(' ').slice(1).join(' '))}${r.optional ? ' · opc.' : ''}</small>${r.note ? `<em class="rnote" title="${esc(r.note)}">${esc(r.note)}</em>` : ''}</div>`;
    const btns = S.edit
      ? `<button class="ib del" data-act="delrep" data-p="${p}" data-b="${b}" data-r="${i}" aria-label="Borrar serie">${ICON.trash}</button>`
      : `<button class="ib lock" data-act="lock" data-p="${p}" data-b="${b}" data-r="${i}" aria-label="${r.status === 'locked' ? 'Desbloquear' : 'Bloquear'}">${r.status === 'locked' ? ICON.unlock : ICON.lock}</button>
         <button class="ib skip ${r.status === 'skipped' ? 'on' : ''}" data-act="skip" data-p="${p}" data-b="${b}" data-r="${i}" aria-label="No hecha">${ICON.x}</button>`;
    const load = r.load !== undefined ? `<input class="t kg" type="text" inputmode="decimal" autocomplete="off" data-act="load" data-p="${p}" data-b="${b}" data-r="${i}" value="${esc(r.load)}" placeholder="${esc(r.loadHint ? r.loadHint + ' kg' : 'kg')}" ${dis}>` : '';
    return `<div class="${cls}">${lab}${load}
      <input class="t" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" data-act="val" data-p="${p}" data-b="${b}" data-r="${i}" id="in-${p}-${b}-${i}" value="${esc(r.value)}" placeholder="${ph}" ${dis}>
      ${btns}</div><div class="${hintCls(r)}" id="pc-${p}-${b}-${i}">${esc(hint(r))}</div>`;
  }
  // Tiempo de ejemplo realista para cada distancia: tu media reciente si la hay, si no una referencia
  const REF_T = [[30, 4.6], [40, 5.7], [50, 6.9], [60, 8], [70, 9.2], [80, 10.4], [90, 11.6], [100, 13], [120, 16], [150, 20.5], [180, 25], [200, 28], [220, 31.5], [250, 36], [280, 41], [300, 45], [350, 54], [400, 68], [500, 88], [600, 108], [800, 150], [900, 172], [1000, 192], [1200, 234], [1500, 300], [2000, 410], [3000, 630]];
  function refTime(d) {
    if (!d) return null; if (d <= REF_T[0][0]) return REF_T[0][1] * d / REF_T[0][0];
    for (let k = 1; k < REF_T.length; k++) if (d <= REF_T[k][0]) { const [d0, t0] = REF_T[k - 1], [d1, t1] = REF_T[k]; return t0 + (t1 - t0) * (d - d0) / (d1 - d0); }
    const [dl, tl] = REF_T[REF_T.length - 1]; return tl * Math.pow(d / dl, 1.06);
  }
  function lastAvg(d) {
    const ws = workouts.slice().sort((a, b) => b.date.localeCompare(a.date));
    for (const w of ws) { const v = doneReps(w).filter(x => x.dist === d && x.unit !== 'm').map(repSec).filter(Boolean); if (v.length) return v.reduce((a, b) => a + b, 0) / v.length; }
    return null;
  }
  function exampleTime(d) {
    const t = lastAvg(d) || refTime(d); if (!t) return '52,4';
    if (t < 60) return (Math.round(t * 10) / 10).toFixed(1).replace('.', ',');
    const m = Math.floor(t / 60), sec = Math.round(t - m * 60); return d >= 200 ? m + ',' + String(sec).padStart(2, '0') : fmtT(Math.round(t));
  }
  function hint(r) {
    if (!r.value) return '';
    if (r.unit === 'm') { const v = repNum(r); return v == null ? '' : v.toFixed(2) + ' m'; }
    const s = repSec(r); if (s == null) return '¿formato?';
    let t = '= ' + fmtT(s) + (r.dist ? ' · ' + paceStr(s, r.dist) : '');
    if (r.target) { const d = s - r.target; t += ' · obj. ' + fmtT(Math.round(r.target * 10) / 10) + ' (' + (d > 0 ? '+' : '') + d.toFixed(1).replace('.', ',') + ')'; }
    return t;
  }

  function progress(w) {
    let tot = 0, done = 0;
    (w.lifts || []).forEach(l => l.sets.forEach(x => { tot++; if (x.status !== 'pending') done++; }));
    (w.applied || []).forEach(g => g.variants.forEach(v => v.done.forEach(d => { tot++; if (d) done++; })));
    (w.lifts || []).forEach(l => { if (l.trans) l.trans.done.forEach(d => { tot++; if (d) done++; }); });
    w.parts.forEach(p => p.blocks.forEach(b => b.reps.forEach(r => {
      if (!(b.optional || r.optional)) tot++;
      if (r.status !== 'pending' && !(b.optional || r.optional)) done++;
    })));
    return { tot, done };
  }

  function renderForm() {
    const w = draft.workout;
    if (w.type === 'gym') return renderGymForm();
    formHeader(w);
    let h = '';
    h += editBar();
    if (w.notes && w.notes.length) h += '<ul class="notes">' + w.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>';
    h += renderParts(w);
    h += formFooter(w);
    $app.innerHTML = h;
  }
  const HICON = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/></svg>'
  };
  function formHeader(w) {
    const pr = w.type === 'gym' ? (() => { let tot = 0, done = 0; (w.lifts || []).forEach(l => { const ns = [...new Set(l.sets.map(x => x.n))]; ns.forEach(n => { tot++; if (l.sets.filter(x => x.n === n).every(x => x.status !== 'pending')) done++; }); }); return { tot, done }; })() : progress(w);
    const f = pr.tot ? pr.done / pr.tot : 0;
    let ti = weekTagInfo(weekStart(w.date));
    const wk = weekStart(w.date), fromMsg = weekTagFromText((w.raw || '') + ' ' + (w.group || ''));
    if (fromMsg && (!weekTags[wk] || weeksAuto[wk])) ti = { tag: fromMsg, auto: false };
    const C = 2 * Math.PI * 18;
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    $title.innerHTML = `<span class="ttl">${w.type === 'gym' ? ic('dumbbell') + ' ' : ''}${esc(shortTitle(w.group))}</span><small class="hmeta"><label class="datepick">${cap(fmtDate(w.date))}<svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input type="date" id="fdate" value="${esc(w.date)}"></label>${ti ? '<span class="dotsep">·</span><span>' + TAGS[ti.tag] + '</span>' : ''}${draft.editingId ? '<span class="dotsep">·</span><span>editando</span>' : ''}</small>`;
    $hdr.innerHTML = `<div class="ring" title="${pr.done} de ${pr.tot} series"><svg viewBox="0 0 44 44"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5ac8fa"/><stop offset="1" stop-color="#0a6cff"/></linearGradient></defs><circle cx="22" cy="22" r="18" fill="none" stroke="var(--track)" stroke-width="4"/><circle cx="22" cy="22" r="18" fill="none" stroke="${f >= 1 ? 'var(--ok)' : 'url(#rg)'}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - f)}" style="transition:stroke-dashoffset .5s"/></svg><span class="rt">${f >= 1 ? '✓' : pr.done + '/' + pr.tot}</span></div>
      <button class="hbtn" data-act="qtheme" aria-label="Cambiar claro/oscuro">${light ? HICON.moon : HICON.sun}</button>
      <button class="hbtn ${S.edit ? 'on' : ''}" data-act="toggle-edit" aria-label="Editar">${HICON.edit}</button>`;
  }
  function editBar() {
    return S.edit
      ? `<div class="card small" style="border-color:var(--acc)"><b>Modo edición.</b> Puedes cambiar tiempos aunque estén bloqueados, distancias, descansos, borrar ${ic('trash')}, duplicar ⧉ o añadir series y bloques.<button class="btn pri block" data-act="toggle-edit" style="margin-top:10px">✓ Terminar edición</button></div>`
      : '';
  }
  function formFooter(w) {
    return `<div class="card"><div class="small muted" style="margin-bottom:6px">Esfuerzo percibido (RPE) <b style="color:var(--acc)">· obligatorio</b> <span class="tiny">1 muy suave · 5 moderado · 8 duro · 10 máximo</span></div><div class="rpe">${[...Array(10)].map((_, i) => `<button data-act="rpe" data-v="${i + 1}" class="${w.rpe === i + 1 ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
      ${footerExtras(w)}
      <div class="small muted" style="margin:12px 0 6px">Sensaciones / notas</div><textarea class="field" id="comment" style="min-height:70px" placeholder="Clavos, viento, molestias, cargas, ritmos que te dio el entrenador…">${esc(w.comment)}</textarea></div>
      <button class="btn pri block" data-act="savew">Guardar entrenamiento</button>
      <button class="btn ghost block" data-act="discard" style="margin-top:8px;color:var(--mut)">Descartar</button>`;
  }
  function renderParts(w) {
    let h = '';
    w.parts.forEach((part, p) => {
      h += `<div class="part">` + (S.edit ? `<input class="field" style="font-weight:700;color:var(--acc2);margin-bottom:6px" data-act="edittitle" data-p="${p}" value="${esc(part.title)}">` : `<h3>${esc(part.title)}${part.optional ? ' <span class="pill">opcional</span>' : ''}${part.important ? ' <span class="pill imp">obligatorio</span>' : ''}</h3>`) + (!S.edit && mainDist(part) ? `<button class="chip ${part.target ? 'on' : ''}" style="padding:5px 10px;font-size:12px;margin:2px 0 6px" data-act="ptarget" data-p="${p}">${ic('target')} ${part.target ? 'Objetivo: ' + esc(targetTxt(part)) : 'Poner ritmo objetivo'}</button>` : '');
      if (part.text) h += `<div class="parttxt clamp" data-act="expand">${esc(part.text)}</div>`;
      const multi = part.blocks.length > 1;
      part.blocks.forEach((bl, b) => {
        h += `<div class="blk ${bl.optional ? 'optional' : ''}">`;
        if (multi || bl.optional || S.edit) {
          h += `<div class="blkh"><span>Bloque ${b + 1}${bl.optional ? ' <span class="pill">opcional</span>' : ''}${bl.note ? ' <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--txt)">· ' + esc(bl.note) + '</span>' : ''}</span>`;
          if (S.edit) h += `<span class="row" style="gap:6px"><button class="ib" data-act="dupblk" data-p="${p}" data-b="${b}" aria-label="Duplicar">⧉</button><button class="ib del" data-act="delblk" data-p="${p}" data-b="${b}" aria-label="Borrar bloque">${ICON.trash}</button></span>`;
          h += `</div>`;
        }
        bl.reps.forEach((r, i) => {
          h += repRow(r, p, b, i);
          if (i < bl.reps.length - 1) {
            h += S.edit ? `<div class="rest"><button class="chip" style="padding:5px 10px;font-size:12px" data-act="editrest" data-p="${p}" data-b="${b}" data-r="${i}">${r.rest ? esc(r.rest) : '+ descanso'} ${ic('pen')}</button></div>`
              : (r.rest ? `<div class="rest">${esc(r.rest)}</div>` : '');
          }
        });
        if (S.edit) h += `<button class="addrep" data-act="addrep" data-p="${p}" data-b="${b}">+ Añadir serie</button>`;
        h += `</div>`;
        if (b < part.blocks.length - 1 && bl.restAfter) h += `<div class="rest big">${esc(bl.restAfter)} entre bloques</div>`;
      });
      if (S.edit) h += `<button class="addrep" data-act="addblk" data-p="${p}">+ Añadir bloque</button> &nbsp; <button class="addrep" style="color:var(--bad)" data-act="delpart" data-p="${p}">Quitar ${esc(part.title)}</button>`;
      h += `</div>`;
    });
    if (S.edit && w.type !== 'gym') h += `<button class="btn block" data-act="addpart" style="margin-bottom:16px">+ Añadir dinámica</button>`;
    return h;
  }

  // ---------- historial ----------
  function weekGroups() {
    const g = {};
    workouts.forEach(w => { const k = weekStart(w.date); (g[k] = g[k] || []).push(w); });
    return Object.keys(g).sort().reverse().map(k => ({ k, items: g[k].sort((a, b) => b.date.localeCompare(a.date) || (b.savedAt || 0) - (a.savedAt || 0)) }));
  }
  function doneReps(w) { const out = []; w.parts.forEach(p => p.blocks.forEach(b => b.reps.forEach(r => { if (r.status === 'locked') out.push(r); }))); return out; }
  function meters(w) { return doneReps(w).reduce((a, r) => a + (r.unit !== 'm' && r.dist ? r.dist : 0), 0); }
  function partSummary(part) {
    const reps = []; part.blocks.forEach(b => b.reps.forEach(r => { if (r.status === 'locked') reps.push(r); }));
    if (!reps.length) return null;
    const by = {}; reps.forEach(r => (by[r.label] = by[r.label] || []).push(r));
    return Object.keys(by).map(l => {
      const rs = by[l]; const vals = rs.map(r => r.unit === 'm' ? repNum(r) : repSec(r)).filter(v => v != null);
      if (rs[0].unit === 'm') return l + ': mejor ' + (vals.length ? Math.max(...vals).toFixed(2) + 'm' : '—');
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      return rs.length + '×' + l + (avg ? ' · x̄ ' + fmtT(avg) : '');
    }).join(', ');
  }
  function renderHistory() {
    $title.innerHTML = 'Historial<small>' + workouts.length + ' entrenamientos</small>';
    if (!workouts.length) { $app.innerHTML = '<div class="empty">Aún no hay entrenos guardados.<br><br>Pega el primero en <b>Entreno</b>.</div>' + backupHtml(); return; }
    $hdr.innerHTML = '<button class="hdrbtn" data-act="report">' + ic('doc') + ' Informe</button>';
    $app.innerHTML = `<input class="field" id="hsearch" type="search" placeholder="Buscar: 300, cuestas, gemelo, press…" value="${esc(S.q || '')}" style="margin-bottom:14px" autocomplete="off"><div id="hlist">${S.q ? searchResults(S.q) : weeksHtml()}</div>` + backupHtml();
  }
  function weeksHtml() {
    let h = '';
    weekGroups().forEach(({ k, items }) => {
      const end = parseISO(k); end.setDate(end.getDate() + 6);
      const start = parseISO(k);
      const km = items.reduce((a, w) => a + meters(w), 0);
      const days = new Set(items.map(w => parseISO(w.date).getDay()));
      const sd = SERIES_DAYS.map(d => `<span class="pill ${days.has(d) ? 'ok' : ''}">${DAYS[d].charAt(0).toUpperCase()} ${days.has(d) ? '✓' : '·'}</span>`).join(' ');
      h += `<div class="week"><div class="weekh"><b>Semana ${isoWeekNum(k)} · ${start.getDate()} ${MONTHS[start.getMonth()]} – ${end.getDate()} ${MONTHS[end.getMonth()]}</b><span>${sd}</span></div>
        <div style="margin:-2px 2px 8px">${(() => { const ti = weekTagInfo(k); return `<button class="pill ${ti && ti.tag !== 'D' ? 'acc' : ''}" data-act="wtag" data-k="${k}" style="${ti && ti.auto ? 'border-style:dashed;opacity:.75' : ''}">${ti ? TAGS[ti.tag] + (ti.auto ? ' ?' : '') : 'Marcar carga/descarga'}</button>`; })()}${S.tagWeek === k ? tagPicker(k) : ''}</div>
        <div class="small muted" style="margin:-4px 2px 8px">${items.length} sesión${items.length > 1 ? 'es' : ''}${km ? ' · ' + (km / 1000).toFixed(2).replace('.', ',') + ' km de series' : ''}</div>`;
      items.forEach(w => { h += woCard(w); });
      h += '</div>';
    });
    return h;
  }
  function backupHtml() {
    return `<div class="card" style="margin-top:24px"><b>Copia de seguridad</b><p class="small muted" style="margin:4px 0 10px">Los datos viven solo en este móvil. Exporta de vez en cuando: la copia lleva entrenos, RM, marcas, competiciones y ajustes (la clave de la API, no).</p>
      <div class="row"><button class="btn grow" data-act="export">Exportar</button><button class="btn grow" data-act="import">Importar</button></div>
      <p class="tiny muted" style="margin:10px 0 0">Versión de la app: ${VERSION}</p></div>`;
  }

  function renderDetail() {
    const w = workouts.find(x => x.id === S.detailId);
    if (!w) { S.view = 'history'; return render(); }
    $title.innerHTML = '<span class="ttl">' + (w.type === 'gym' ? ic('dumbbell') + ' ' : '') + esc(shortTitle(w.group)) + '</span><small>' + fmtDate(w.date, true) + (shortTitle(w.group) !== w.group.trim() ? ' · ' + esc(w.group.length > 60 ? w.group.slice(0, 58) + '…' : w.group) : '') + '</small>';
    $hdr.innerHTML = '<button class="hdrbtn" data-act="back-hist">‹ Volver</button>';
    let h = '';
    const reps = doneReps(w);
    if (w.type === 'gym') h += `<div class="stat"><div><b>${(w.lifts || []).reduce((a, l) => a + l.sets.filter(x => x.status === 'locked').length, 0)}</b><span>series de fuerza</span></div><div><b>${w.pct ? w.pct + '%' : '—'}</b><span>del RM</span></div><div><b>${w.rpe || '—'}</b><span>RPE</span></div></div>`;
    else h += `<div class="stat"><div><b>${reps.length}</b><span>series hechas</span></div><div><b>${(meters(w) / 1000).toFixed(2).replace('.', ',')} km</b><span>volumen</span></div><div><b>${w.rpe || '—'}</b><span>RPE</span></div></div>`;
    { const gd = guessDur(w); if (w.rpe) h += `<div class="small muted" style="margin:-2px 2px 10px">Duración ${gd.est ? '≈' : ''}${gd.v} min · carga ${sessionLoad(w)} (min × RPE)</div>`; }
    if (w.weather || w.windFeel) h += `<div class="small muted" style="margin:-4px 2px 10px">${w.weather ? weatherLine(w.weather) : ''}${w.windFeel ? (w.weather ? ' · ' : '') + 'viento ' + esc(w.windFeel) : ''}</div>`;
    else if (settings.loc) h += `<button class="addrep" data-act="addweather" style="margin:-6px 0 8px">${ic('cloud')} Añadir el clima de ese día</button>`;
    if ((w.pains || []).length) h += `<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px">${w.pains.map(z => `<span class="pill" style="color:var(--bad);border-color:var(--bad)">${ic('band')} ${esc(z)}</span>`).join('')}</div>`;
    sessionDrops(w).forEach(d => { h += `<div class="card small" style="border-color:var(--acc2)">${ic('alert')} ${esc(d.part)}: tus ${d.dist} m cayeron un ${d.ch.toFixed(1).replace('.', ',')}% (de ${fmtT(d.first)} a ${fmtT(d.last)}). Más de un 3% suele indicar fatiga o salida demasiado rápida.</div>`; });
    if (w.comment) h += `<ul class="notes"><li>${esc(w.comment)}</li></ul>`;
    if (w.type === 'gym') h += gymDetailHtml(w);
    if (w.type === 'free') h += `<div class="card"><div class="small muted">Lo que me contaste</div><div>${esc(w.raw)}</div></div>`;
    w.parts.forEach(part => {
      h += `<div class="card"><h3>${esc(part.title)}</h3>`;
      part.blocks.forEach((bl, b) => {
        if (part.blocks.length > 1) h += `<div class="small muted" style="margin-top:8px;font-weight:700">BLOQUE ${b + 1}</div>`;
        h += '<table class="tbl">';
        const vals = [];
        bl.reps.forEach(r => {
          let v, extra = '';
          if (r.unit === 'task') v = r.status === 'locked' ? '<span style="color:var(--ok)">Hecho</span>' : '<span class="muted">No hecho</span>';
          else if (r.status === 'skipped') v = '<span style="color:var(--bad)">' + (r.value ? 'Incompleta (' + esc(r.value) + ')' : 'No hecha') + '</span>';
          else if (r.unit === 'm') { const n = repNum(r); v = n != null ? n.toFixed(2) + ' m' : '—'; }
          else { const s = repSec(r); v = s != null ? '<b>' + fmtT(s) + '</b>' : '<span class="muted">sin dato</span>'; if (s != null) { vals.push(s); extra = paceStr(s, r.dist); } }
          h += `<tr><td>${esc(r.label)}${r.note ? ' <span class="muted small">· ' + esc(r.note) + '</span>' : ''}${r.load ? ' <span class="muted small">· ' + esc(r.load) + ' kg</span>' : ''}</td><td class="r">${v}</td><td class="r muted small">${extra}</td></tr>`;
        });
        if (vals.length > 1) { const avg = vals.reduce((a, c) => a + c, 0) / vals.length; h += `<tr><td class="muted small">media · mejor</td><td class="r small">${fmtT(avg)}</td><td class="r small" style="color:var(--ok)">${fmtT(Math.min(...vals))}</td></tr>`; }
        h += '</table>';
      });
      h += '</div>';
    });
    if (w.raw) h += `<details class="card"><summary>Mensaje original del entrenador</summary><div class="parttxt">${esc(w.raw)}</div></details>`;
    h += `<div class="row"><button class="btn grow" data-act="share">Enviar al entrenador</button><button class="btn grow" data-act="editw">Editar</button></div>
      <button class="btn block" data-act="shareimg" style="margin-top:8px">${ic('camera')} Compartir como imagen</button>
      <button class="btn block" data-act="repeatw" style="margin-top:8px">${ic('repeat')} Repetir este entreno hoy</button>
      <button class="btn ghost block" data-act="delw" style="margin-top:8px;color:var(--bad)">Borrar entreno</button>`;
    $app.innerHTML = h;
  }

  function shareText(w) {
    let t = shortTitle(w.group) + ' — ' + fmtDate(w.date, true) + '\n';
    if (w.type === 'gym') t += gymShareText(w);
    w.parts.forEach(part => {
      let pt = '';
      part.blocks.forEach((bl, b) => {
        const xs = bl.reps.map(r => r.status === 'skipped' ? r.label + ' ✗' : (r.status === 'locked' && r.value) || r.value ? r.label + ' ' + (r.unit === 'm' ? r.value + 'm' : fmtT(repSec(r))) : null).filter(Boolean);
        if (xs.length) pt += (part.blocks.length > 1 ? 'B' + (b + 1) + ': ' : '') + xs.join(' | ') + '\n';
      });
      if (pt) t += '\n' + part.title + '\n' + pt;
    });
    if (w.rpe) t += '\nRPE ' + w.rpe;
    if (w.comment) t += '\n' + w.comment;
    return t;
  }

  // ---------- imagen para compartir ----------
  // Solo lleva título, fecha, cifras y marcas: ni comentarios, ni molestias, ni el mensaje del entrenador.
  function imageData(w) {
    const rows = [], dec = x => String(x).replace('.', ',');
    if (w.type === 'gym') {
      (w.lifts || []).forEach(l => {
        const xs = l.sets.filter(x => x.status === 'locked' && num(x.value) != null); if (!xs.length) return;
        const top = xs.reduce((a, x) => num(x.value) > num(a.value) ? x : a);
        rows.push([l.name, fmtKg(num(top.value)) + ' kg', xs.length + (xs.length === 1 ? ' serie' : ' series') + ' · máx. × ' + (top.repsDone != null ? top.repsDone : top.reps)]);
      });
      (w.applied || []).forEach(g => g.variants.forEach(v => { const d = v.done.filter(Boolean).length; if (d) rows.push([v.name || v.code, d + ' × ' + v.reps, v.load ? v.load + ' kg' : '']); }));
    } else {
      const by = new Map();
      doneReps(w).forEach(r => {
        const v = r.unit === 'm' ? repNum(r) : repSec(r); if (v == null) return;
        const k = r.unit === 'm' ? r.label : /^\d+$/.test(String(r.label).trim()) ? r.label + ' m' : r.label;
        if (!by.has(k)) by.set(k, { m: r.unit === 'm', xs: [] }); by.get(k).xs.push(v);
      });
      by.forEach((o, k) => {
        const f = v => o.m ? dec(v.toFixed(2)) + ' m' : dec(fmtT(v)) + (v < 60 ? ' s' : '');
        const best = o.m ? Math.max(...o.xs) : Math.min(...o.xs);
        rows.push([k, f(best), o.xs.length > 1 ? o.xs.length + ' reps · media ' + f(o.xs.reduce((a, b) => a + b, 0) / o.xs.length) : '']);
      });
    }
    const sets = (w.lifts || []).reduce((a, l) => a + l.sets.filter(x => x.status === 'locked').length, 0);
    const stats = w.type === 'gym'
      ? [[String(sets), sets === 1 ? 'serie de fuerza' : 'series de fuerza'], w.pct ? [w.pct + '%', 'del RM'] : null]
      : [[String(doneReps(w).length), 'series'], meters(w) ? [dec((meters(w) / 1000).toFixed(2)), 'km'] : null];
    if (w.rpe) stats.push([String(w.rpe), 'esfuerzo (RPE)']);
    return { title: shortTitle(w.group), date: fmtDate(w.date, true), stats: stats.filter(Boolean), rows };
  }
  async function drawImage(w) {
    const W = 1080, H = 1350, P = 84, d = imageData(w);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const F = (wt, px) => wt + ' ' + px + 'px InterV, -apple-system, sans-serif';
    try { await Promise.all([400, 600, 800].map(x => document.fonts.load(F(x, 40)))); } catch (e) {}
    const fit = (t, max) => { t = String(t); if (c.measureText(t).width <= max) return t; while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trim() + '…'; };
    // Fondo: noche azul con las calles de una curva de la pista.
    let g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#04122e'); g.addColorStop(1, '#000308'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    g = c.createRadialGradient(W, 0, 0, W, 0, 1000); g.addColorStop(0, 'rgba(10,132,255,.6)'); g.addColorStop(1, 'rgba(10,132,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.lineWidth = 3; for (let i = 0; i < 8; i++) { c.strokeStyle = 'rgba(127,220,255,' + (.34 - i * .035) + ')'; c.beginPath(); c.arc(W + 70, -70, 250 + i * 62, 0, Math.PI * 2); c.stroke(); }
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#9ecbff'; c.font = F(600, 34); c.fillText(cap(d.date), P, 150);
    let px = 96; do { c.font = F(800, px); px -= 4; } while (px > 56 && c.measureText(d.title).width > W - 2 * P);
    c.fillStyle = '#fff'; c.fillText(fit(d.title, W - 2 * P), P, 262);
    const cw = (W - 2 * P) / Math.max(2, d.stats.length);
    d.stats.forEach((s, i) => { c.fillStyle = '#5cc4ff'; c.font = F(800, 104); c.fillText(s[0], P + i * cw, 446); c.fillStyle = '#a9bfde'; c.font = F(400, 30); c.fillText(s[1], P + i * cw, 494); });
    const MAX = 6, over = d.rows.length > MAX, rows = over ? d.rows.slice(0, MAX - 1) : d.rows;
    // Con pocas filas, crecen para llenar la imagen.
    const step = Math.min(176, Math.max(108, 640 / Math.max(1, rows.length))), k = step / 108; let y = 554 + 56 * k;
    rows.forEach(r => {
      c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(P, y - 56 * k, W - 2 * P, 2);
      c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = F(800, 46 * k); c.fillText(r[1], W - P, y + 14 * k); const vw = c.measureText(r[1]).width;
      c.textAlign = 'left'; c.font = F(600, 38 * Math.min(k, 1.35)); c.fillText(fit(r[0], W - 2 * P - vw - 40), P, y + (r[2] ? 0 : 14 * k));
      if (r[2]) { c.fillStyle = '#a9bfde'; c.font = F(400, 28 * Math.min(k, 1.25)); c.fillText(fit(r[2], W - 2 * P - vw - 40), P, y + 40 * k); }
      y += step;
    });
    if (over) { c.fillStyle = '#a9bfde'; c.font = F(600, 32); c.fillText('y ' + (d.rows.length - rows.length) + ' más', P, y); }
    c.fillStyle = '#a9bfde'; c.font = F(600, 28); c.fillText('Entrenos', P, H - 70);
    return cv;
  }
  async function shareImage(w) {
    if (!w) return;
    try {
      const cv = await drawImage(w), blob = await new Promise(ok => cv.toBlob(ok, 'image/png')); if (!blob) throw new Error('sin imagen');
      const name = 'entreno-' + w.date + '.png', file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
      toast('Imagen guardada');
    } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido crear la imagen'); }
  }

  // ---------- progresión ----------
  function renderProgress() {
    $title.innerHTML = 'Progreso<small>Forma, ciclos y marcas</small>';
    const top = warningsHtml() + formHtml() + chartsHtml() + compsHtml() + cyclesHtml() + painsHtml() + pbsHtml() + '<h2 style="margin-top:22px">Por distancia y ejercicio</h2>';
    const series = {}; // label -> [{date, vals}]
    workouts.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(w => {
      const per = {};
      doneReps(w).forEach(r => {
        const v = r.unit === 'm' ? repNum(r) : repSec(r); if (v == null) return;
        const key = r.unit === 'm' ? r.label : r.label + ' m';
        (per[key] = per[key] || { unit: r.unit, vals: [], dist: r.dist }).vals.push(v);
      });
      (w.lifts || []).forEach(l => l.sets.forEach(x => {
        const v = parseFloat(String(x.value).replace(',', '.')); if (x.status !== 'locked' || isNaN(v)) return;
        const key = 'Fuerza · ' + l.name; (per[key] = per[key] || { unit: 'kg', vals: [] }).vals.push(v);
      }));
      Object.keys(per).forEach(k => (series[k] = series[k] || []).push({ date: w.date, id: w.id, group: w.group, unit: per[k].unit, dist: per[k].dist, vals: per[k].vals }));
    });
    const keys = Object.keys(series).sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
    if (!keys.length) { $app.innerHTML = top + '<p class="small muted">Cuando guardes entrenos con tiempos verás aquí tu evolución por distancia.</p>'; return; }
    if (!S.prog || !series[S.prog]) S.prog = keys[0];
    let h = top + '<div class="chips">' + keys.map(k => `<button class="chip ${k === S.prog ? 'on' : ''}" data-act="prog" data-k="${esc(k)}">${esc(k)}</button>`).join('') + '</div>';
    const rows = series[S.prog]; const isM = rows[0].unit === 'm' || rows[0].unit === 'kg'; const U = rows[0].unit === 'kg' ? ' kg' : ' m';
    const pts = rows.map(r => ({ d: r.date, best: isM ? Math.max(...r.vals) : Math.min(...r.vals), avg: r.vals.reduce((a, b) => a + b, 0) / r.vals.length, n: r.vals.length, id: r.id, dist: r.dist }));
    const allBest = isM ? Math.max(...pts.map(p => p.best)) : Math.min(...pts.map(p => p.best));
    h += `<div class="card"><div class="stat"><div><b>${isM ? (Math.round(allBest * 100) / 100) + U : fmtT(allBest)}</b><span>mejor marca</span></div><div><b>${pts.length}</b><span>sesiones</span></div><div><b>${pts.reduce((a, p) => a + p.n, 0)}</b><span>repeticiones</span></div></div>`;
    if (pts.length > 1) h += spark(pts.map(p => p.avg), isM);
    h += '<table class="tbl">' + pts.slice().reverse().map(p => `<tr data-act="open" data-id="${p.id}"><td class="small">${fmtDate(p.d)}</td><td class="r small muted">${p.n}×</td><td class="r">x̄ ${isM ? p.avg.toFixed(2) : fmtT(p.avg)}</td><td class="r" style="color:var(--ok)">${isM ? p.best.toFixed(2) : fmtT(p.best)}</td></tr>`).join('') + '</table>';
    h += `<p class="tiny muted" style="margin-top:8px">${isM ? 'Más alto es mejor.' : 'Gráfica de la media por sesión: más abajo = más rápido.'}</p></div>`;
    $app.innerHTML = h;
  }
  function spark(vals, higherBetter) {
    const W = 300, H = 70, pad = 6;
    const mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
    const xy = vals.map((v, i) => [pad + i * (W - 2 * pad) / (vals.length - 1), higherBetter ? H - pad - (v - mn) / rg * (H - 2 * pad) : pad + (v - mn) / rg * (H - 2 * pad)]);
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" points="${xy.map(p => p.join(',')).join(' ')}"/>${xy.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--acc2)"/>`).join('')}</svg>`;
  }

  // ---------- gimnasio ----------
  function nk(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function rmFor(name) {
    const k = nk(name); if (!k) return null;
    return rms.list.find(x => nk(x.name) === k) || rms.list.find(x => { const a = nk(x.name); return a.startsWith(k + ' ') || k.startsWith(a + ' '); }) || null;
  }
  function ensureExercise(name) {
    if (!name || rmFor(name)) return;
    rms.list.push({ id: uid(), name: cap(name), rm: null, date: null, history: [] }); persistRM();
  }
  function roundKg(x) { const r = +rms.round || 2.5; return Math.round(x / r) * r; }
  function fmtKg(x) { return x == null || isNaN(x) ? '—' : String(Math.round(x * 100) / 100).replace('.', ','); }
  function num(v) { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? null : n; }
  function schemeStr(sc) {
    if (!sc || !sc.length) return '';
    const t = sc.map(x => x.join('+'));
    if (t.every(x => x === t[0])) return sc.length + '×' + (sc[0].length > 1 ? '(' + t[0] + ')' : t[0]);
    return t.join('-');
  }
  function liftPct(w, l) { const own = l.pct != null && l.pct !== ''; return own ? [+l.pct, l.pctMax ? +l.pctMax : +l.pct] : (w.pct ? [+w.pct, w.pctMax ? +w.pctMax : +w.pct] : null); }
  function liftRange(w, l) {
    if (l.fixed) return [num(l.fixed), num(l.fixed)];
    const pr = liftPct(w, l), e = rmFor(l.ref || l.name);
    return e && e.rm && pr ? [roundKg(e.rm * pr[0] / 100), roundKg(e.rm * pr[1] / 100)] : null;
  }
  function liftTarget(w, l) {
    if (l.fixed) return num(l.fixed);
    const pr = liftPct(w, l), e = rmFor(l.ref || l.name);
    return e && e.rm && pr ? roundKg(e.rm * (pr[0] + pr[1]) / 200) : null;
  }
  function pctTxt(pr) { return pr ? (pr[0] === pr[1] ? pr[0] : pr[0] + '-' + pr[1]) + '%' : '?%'; }
  function buildGymWorkout(g) {
    const scheme = g.scheme;
    const lifts = g.lifts.map(l => {
      ensureExercise(l.ref || l.name);
      return {
        name: l.name, ref: l.ref, detail: l.detail, pct: l.pct || null, pctMax: l.pctMax || null, iso: l.iso || '', fixed: l.fixed || null, tol: l.tol || null,
        trans: l.trans ? Object.assign({}, l.trans, { done: Array(scheme.length).fill(false) }) : null,
        sets: scheme.flatMap((tandas, si) => tandas.map((reps, ti) => ({ n: si + 1, t: tandas.length > 1 ? ti : null, reps, value: '', status: 'pending' })))
      };
    });
    const applied = g.applied.map(gr => {
      const names = gr.variants.map(v => v.name);
      return {
        num: gr.num, name: gr.name, variants: gr.variants.map(v => {
          let name = v.name;
          if (names.filter(n => n === name).length > 1) { const after = v.detail.split(',').slice(1).join(',').trim(); if (after) name = cap(after.length > 70 ? after.slice(0, 68) + '…' : after); }
          return { code: v.code, name, detail: v.detail, sets: v.sets, reps: v.reps, done: Array(v.sets || 1).fill(false), load: '' };
        })
      };
    });
    const parts = [];
    let outside = null;
    if (g.outside && g.outside.length) {
      const mine = settings.lastGroup || 'medio fondo';
      const ch = g.outside.findIndex(x => nk(x.g).includes(mine) || mine.includes(nk(x.g).split(' ')[0]));
      outside = { options: g.outside, chosen: ch >= 0 ? ch : null, done: [] };
    }
    return { type: 'gym', id: null, date: draft.date, group: g.title, raw: draft.raw, notes: g.notes, endNotes: g.dragLines || [], outside, rmTest: g.rmTest || null, pct: g.pct, pctMax: g.pctMax || null, scheme, lifts, applied, parts, comment: '', rpe: null };
  }

  function renderGymForm() {
    const w = draft.workout;
    formHeader(w);
    let h = '';
    h += editBar();
    if (w.notes && w.notes.length) h += '<details class="card"><summary>Notas del entrenador (' + w.notes.length + ')</summary><ul class="notes" style="margin:0">' + w.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul></details>';
    if (w.lifts.length) {
      h += `<div class="part"><h3>Fuerza · ${esc(schemeStr(w.scheme))}</h3>
        <div class="row small muted" style="margin-bottom:10px">al <input class="field" style="width:70px;padding:6px 8px" inputmode="decimal" data-act="gpct" value="${esc(w.pct == null ? '' : w.pct)}" placeholder="%"> % de tu RM</div>`;
      w.lifts.forEach((l, i) => {
        const ref = l.ref || l.name; const e = rmFor(ref); const tg = liftTarget(w, l);
        const pct = l.pct != null && l.pct !== '' ? l.pct : w.pct;
        h += `<div class="blk">`;
        const allDone = l.sets.length && l.sets.every(x => x.status !== 'pending');
        h += S.edit ? `<input class="field" style="font-weight:800;margin-bottom:6px" data-act="gname" data-i="${i}" value="${esc(l.name)}">` : `<div class="row" style="justify-content:space-between"><b style="font-size:18px;${allDone ? 'text-decoration:line-through;color:var(--ok)' : ''}">${esc(l.name)}</b><span class="row" style="gap:6px"><button class="chip ${allDone ? 'on' : ''}" style="padding:6px 10px;font-size:13px" data-act="gall" data-i="${i}">${allDone ? ic('check') + ' hecho' : ic('square') + ' todo'}</button><button class="chip ${S.gEdit === i ? 'on' : ''}" data-act="gedit" data-i="${i}" aria-label="Editar series" style="display:inline-flex;align-items:center;justify-content:center;width:38px;padding:6px 0"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/></svg></button></span></div>`;
        const rg = liftRange(w, l), pr = liftPct(w, l);
        const rgTxt = rg ? (rg[0] === rg[1] ? fmtKg(rg[0]) : fmtKg(rg[0]) + '–' + fmtKg(rg[1])) + ' kg' : '';
        h += `<div class="row" style="flex-wrap:wrap;gap:6px;margin:4px 0">${l.fixed ? `<span class="pill acc">Barra ${esc(fmtKg(num(l.fixed)))} kg${l.tol ? ' ±' + esc(l.tol) : ''}</span>` : `<span class="pill acc">${esc(pctTxt(pr))} RM</span>`}${l.iso ? `<span class="pill">${esc(l.iso)}</span>` : ''}${rgTxt ? `<span class="pill ok">${esc(rgTxt)}</span>` : ''}</div>`;
        if (!l.fixed) {
          if (e && e.rm) h += `<div class="small muted" style="margin:2px 0 4px">RM${nk(ref) !== nk(l.name) ? ' de ' + esc(e.name) : ''}: ${fmtKg(e.rm)} kg · ${esc(pctTxt(pr))} = <b style="color:var(--txt)">${esc(rgTxt || '—')}</b> <button class="addrep" style="padding:0 0 0 6px" data-act="grm" data-i="${i}">cambiar RM</button></div>`;
          else h += `<button class="addrep" data-act="grm" data-i="${i}">+ Poner mi RM de ${esc(e ? e.name : ref)}</button>`;
        }
        if (S.edit) {
          h += `<div class="row small muted" style="margin:6px 0;flex-wrap:wrap">RM de referencia <select class="field" style="width:auto;padding:6px" data-act="gref" data-i="${i}">${rms.list.map(x => `<option ${nk(x.name) === nk(e ? e.name : ref) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
            % propio <input class="field" style="width:64px;padding:6px" inputmode="decimal" data-act="glpct" data-i="${i}" value="${esc(l.pct == null ? '' : l.pct)}" placeholder="${esc(w.pct || '')}"></div>`;
        }
        if (l.detail) h += `<details class="desc"><summary>Ver descripción</summary><div class="parttxt">${esc(l.detail)}</div></details>`;
        if (S.gEdit === i) h += `<div class="tiny" style="color:var(--acc2);margin-top:6px">${ic('pen')} Toca una serie para cambiar el peso o las repeticiones, o marcarla como no hecha.</div>`;
        const groups = []; l.sets.forEach((x, j) => { const g = groups.find(q => q.n === x.n); if (g) g.js.push(j); else groups.push({ n: x.n, js: [j] }); });
        h += `<div class="glist">`;
        groups.forEach(g => {
          const xs = g.js.map(j => l.sets[j]);
          const st = xs.every(x => x.status === 'locked') ? 'done' : xs.every(x => x.status === 'skipped') ? 'skip' : xs.some(x => x.status !== 'pending') ? 'part' : '';
          const kgs = [...new Set(xs.map(x => x.value !== '' && x.value != null ? x.value : (tg != null ? fmtKg(tg) : '')))];
          const reps = xs.map(x => x.repsDone != null ? x.repsDone : x.reps).join(' + ');
          const chg = xs.some(x => (x.value !== '' && x.value != null && (tg == null || num(x.value) !== tg)) || x.repsDone != null);
          h += `<button class="grow-row ${st} ${chg ? 'chg' : ''} ${S.pop === 'g' + i + '-' + g.n ? 'pop' : ''}" data-act="gset" data-i="${i}" data-j="${g.js[0]}">
            <span class="gchk">${st === 'done' ? '✓' : st === 'skip' ? '✕' : ''}</span>
            <span class="gser">Serie ${g.n}</span>
            <span class="greps">${st === 'skip' ? 'No hecha' : esc(reps) + ' <small>reps</small>'}</span>
            <span class="gkg">${st === 'skip' ? '' : kgs.filter(Boolean).length ? esc(kgs.filter(Boolean).join(' / ')) + ' <small>kg</small>' : ''}</span></button>`;
        });
        h += `</div>`;
        if (w.rmTest && !l.fixed && !l.rmSaved) {
          const tj = l.sets.findIndex(x => +x.reps === +w.rmTest && x.status === 'locked');
          if (tj >= 0) h += `<button class="btn block" data-act="grmtest" data-i="${i}" data-j="${tj}" style="margin-top:8px">Calcular mi RM nuevo con la serie de ${w.rmTest}</button>`;
          else if (l.sets.some(x => +x.reps === +w.rmTest)) h += `<p class="tiny muted" style="margin:6px 0 0">El entrenador pide medir el RM nuevo con la serie de ${w.rmTest}: cuando la taches te ofrezco calcularlo.</p>`;
        }
        if (l.trans) {
          h += `<div class="trans"><div class="small"><span class="pill">T · ${esc(l.trans.reps || '')}</span> <b>${esc(l.trans.name)}</b></div>
            <details class="desc"><summary>Transición: después de cada serie</summary><div class="parttxt">${esc(l.trans.detail)}</div></details>
            <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">${l.trans.done.map((d, k) => `<button class="chip ${d ? 'on' : ''}" data-act="gtrans" data-i="${i}" data-k="${k}">${d ? ic('check') + ' ' : ''}${k + 1}ª · ${esc(l.trans.reps || '')}</button>`).join('')}</div></div>`;
        }
        if (S.edit) h += `<button class="addrep" data-act="gadd" data-i="${i}">+ Añadir serie</button> &nbsp; <button class="addrep" data-act="gdel" data-i="${i}">− Quitar serie</button> &nbsp; <button class="addrep" style="color:var(--bad)" data-act="gdellift" data-i="${i}">Quitar ejercicio</button>`;
        h += `</div>`;
      });
      if (S.edit) h += `<button class="addrep" data-act="gaddlift">+ Añadir ejercicio de fuerza</button>`;
      h += `<p class="tiny muted">Toca una serie para tacharla (✓). Si hiciste otro peso u otras repeticiones, pulsa ${ic('pen')} en el ejercicio y luego la serie.</p></div>`;
    }
    if (w.applied.length) {
      h += `<div class="part"><h3>Ejercicios aplicados</h3>`;
      w.applied.forEach((g, gi) => {
        h += `<div class="blk"><div style="font-weight:800;margin-bottom:6px">${g.num ? esc(g.num) + '. ' : ''}${esc(g.name)}</div>`;
        g.variants.forEach((v, vi) => {
          h += `<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="small"><b style="color:var(--acc2)">${esc(v.code)}</b> ${esc(v.name)}</div>`;
          if (v.detail && v.detail.length > v.name.length + 3) h += `<div class="parttxt clamp tiny" data-act="expand" style="margin:2px 0 6px">${esc(v.detail)}</div>`;
          h += `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">${v.done.map((d, k) => `<button class="chip ${d ? 'on' : ''}" data-act="achip" data-g="${gi}" data-v="${vi}" data-k="${k}">${d ? '✓ ' : ''}${k + 1}ª · ${esc(v.reps || 'serie')}</button>`).join('')}
            <input class="field" style="width:78px;padding:7px 8px" inputmode="decimal" data-act="aload" data-g="${gi}" data-v="${vi}" value="${esc(v.load)}" placeholder="kg"></div></div>`;
        });
        h += `</div>`;
      });
      h += `</div>`;
    }
    h += renderParts(w);
    h += endNotesHtml(w);
    h += formFooter(w);
    $app.innerHTML = h;
  }
  function endNotesHtml(w, ro) {
    let h = '';
    const o = w.outside;
    if (o && o.options.length && ro) { const c = o.options[o.chosen]; if (c) h += `<div class="card"><h3>Fuera · ${esc(c.g)}</h3><div class="small">${esc(c.text)}</div><div class="small muted" style="margin-top:4px">${o.done.filter(Boolean).length}/${c.count} hechas</div></div>`; }
    else if (o && o.options.length) {
      h += `<div class="part"><h3>Fuera</h3><div class="chips">${o.options.map((x, k) => `<button class="chip ${o.chosen === k ? 'on' : ''}" data-act="gout" data-k="${k}">${esc(x.g)}</button>`).join('')}</div>`;
      const c = o.options[o.chosen];
      if (c) h += `<div class="blk"><div class="small" style="margin-bottom:8px">${esc(c.text)}</div><div class="row" style="flex-wrap:wrap;gap:6px">${Array.from({ length: c.count }, (_, k) => `<button class="chip ${o.done[k] ? 'on' : ''}" data-act="goutrep" data-k="${k}">${o.done[k] ? ic('check') + ' ' : ''}${k + 1}ª · ${c.dist} m</button>`).join('')}</div></div>`;
      else h += `<p class="small muted">Elige tu grupo para ver lo tuyo.</p>`;
      h += `</div>`;
    }
    const en = (w.endNotes || []).filter(n => !(o && o.options.length && /^fuera\b.*:\s*$/i.test(n)));
    if (en.length) h += '<div class="part"><h3>' + (/arrastre/i.test(en.join(' ')) ? 'Arrastres' : 'Al final') + '</h3><ul class="notes">' + en.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul></div>';
    return h;
  }

  function askRM(name, cur) {
    const v = prompt('RM de ' + name + ' (kg):', cur ? fmtKg(cur) : '');
    if (v == null) return false;
    const n = num(v); if (n == null || n <= 0) { toast('Número no válido'); return false; }
    let e = rmFor(name); if (!e) { e = { id: uid(), name: cap(name), rm: null, date: null, history: [] }; rms.list.push(e); }
    e.rm = n; e.date = todayISO(); e.history = e.history || []; e.history.push({ date: e.date, rm: n, src: 'manual' });
    persistRM(); toast('RM de ' + e.name + ': ' + fmtKg(n) + ' kg'); return true;
  }

  function gymClick(a, el) {
    const w = draft.workout; const i = +el.dataset.i, j = +el.dataset.j;
    switch (a) {
      case 'gedit': S.gEdit = S.gEdit === i ? null : i; render(); return true;
      case 'gout': { const o = w.outside; const k = +el.dataset.k; if (o.chosen !== k) { o.chosen = k; o.done = []; } persistDraft(); render(); return true; }
      case 'goutrep': { const o = w.outside; const k = +el.dataset.k; o.done[k] = !o.done[k]; persistDraft(); render(); return true; }
      case 'grmtest': {
        const l = w.lifts[i], x = l.sets[j]; const kg = num(x.value) || liftTarget(w, l); const reps = x.repsDone != null ? x.repsDone : +x.reps;
        const est = est1RM(kg, reps); if (!est) { toast('Pon antes el peso de esa serie'); return true; }
        const ref = l.ref || l.name; const e = rmFor(ref); const v = Math.round(est * 10) / 10;
        if (confirm(`Con ${fmtKg(kg)} kg × ${reps} reps, tu RM estimado de ${e ? e.name : ref} es ${fmtKg(v)} kg${e && e.rm ? ' (ahora tienes ' + fmtKg(e.rm) + ' kg)' : ''}.\n\n¿Guardarlo como tu RM nuevo?`)) {
          let en = e; if (!en) { en = { id: uid(), name: cap(ref), rm: null, date: null, history: [] }; rms.list.push(en); }
          en.rm = v; en.date = todayISO(); (en.history = en.history || []).push({ date: en.date, rm: v, w: kg, r: reps, src: 'test' }); persistRM(); toast('RM de ' + en.name + ': ' + fmtKg(v) + ' kg');
        }
        l.rmSaved = true; persistDraft(); render(); return true;
      }
      case 'gtrans': { const t = w.lifts[i].trans; const k = +el.dataset.k; t.done[k] = !t.done[k]; persistDraft(); render(); if (t.done[k]) restAfterGym(); return true; }
      case 'gall': { const ss = w.lifts[i].sets; const all = ss.every(x => x.status !== 'pending'); ss.forEach(x => { if (all) { if (x.status === 'locked') x.status = 'pending'; } else if (x.status === 'pending') x.status = 'locked'; }); persistDraft(); render(); return true; }
      case 'gset': {
        const gpBefore = (() => { let d = 0; w.lifts.forEach(l2 => { [...new Set(l2.sets.map(x => x.n))].forEach(n2 => { if (l2.sets.filter(x => x.n === n2).every(x => x.status !== 'pending')) d++; }); }); return d; })();
        setTimeout(() => { let d = 0, t = 0; w.lifts.forEach(l2 => { [...new Set(l2.sets.map(x => x.n))].forEach(n2 => { t++; if (l2.sets.filter(x => x.n === n2).every(x => x.status !== 'pending')) d++; }); }); if (t && d === t && gpBefore < t) celebrate(); }, 150);
        const l = w.lifts[i], n = l.sets[j].n; const xs = l.sets.filter(x => x.n === n);
        if (S.gEdit === i) {
          const tg = liftTarget(w, l);
          const kg0 = xs[0].value !== '' && xs[0].value != null ? xs[0].value : (tg != null ? fmtKg(tg) : '');
          const cur = (kg0 ? kg0 + ' x ' : '') + xs.map(x => x.repsDone != null ? x.repsDone : x.reps).join('+');
          const ex = xs.length > 1 ? '"45 x 8+5"' : '"55 x 8"';
          const v = prompt('Serie ' + n + ' de ' + l.name + '. Escribe peso x repeticiones (ej. ' + ex + '), solo el peso ("55") o "no" si no la hiciste:', cur);
          if (v == null) return true;
          if (/^\s*no/i.test(v)) xs.forEach(x => { x.status = 'skipped'; });
          else {
            const m = v.replace(/,/g, '.').match(/^\s*(\d+(?:\.\d+)?)\s*(?:kg)?\s*(?:[x×*]\s*(\d+(?:\s*\+\s*\d+)*))?/i);
            if (!m) { toast('No lo entiendo. Ej: 55 x 8'); return true; }
            const rs = m[2] ? m[2].split('+').map(q => +q.trim()) : null;
            xs.forEach((x, t) => { x.value = fmtKg(+m[1]); const rd = rs ? rs[Math.min(t, rs.length - 1)] : null; x.repsDone = rd != null && rd !== +x.reps ? rd : null; x.status = 'locked'; });
          }
        } else { const all = xs.every(x => x.status === 'locked'); xs.forEach(x => { x.status = all ? 'pending' : 'locked'; }); if (!all) { popKey('g' + i + '-' + n); setTimeout(restAfterGym, 0); } }
        { const before = S._gb; persistDraft(); render(); } return true;
      }
      case 'gskip': { const x = w.lifts[i].sets[j]; x.status = x.status === 'skipped' ? 'pending' : 'skipped'; persistDraft(); render(); return true; }
      case 'gdel': w.lifts[i].sets.splice(isNaN(j) ? w.lifts[i].sets.length - 1 : j, 1); persistDraft(); render(); return true;
      case 'gadd': { const ss = w.lifts[i].sets; const last = ss[ss.length - 1] || { n: 0, reps: 10, t: null }; ss.push({ n: last.n + 1, t: null, reps: last.reps, value: '', status: 'pending' }); persistDraft(); render(); return true; }
      case 'gdellift': if (confirm('¿Quitar ' + w.lifts[i].name + '?')) { w.lifts.splice(i, 1); persistDraft(); render(); } return true;
      case 'gaddlift': {
        const n = prompt('Nombre del ejercicio:'); if (!n) return true;
        ensureExercise(n);
        w.lifts.push({ name: cap(n.trim()), ref: null, detail: '', pct: null, sets: (w.scheme || [[10]]).flatMap((t, si) => t.map((reps, ti) => ({ n: si + 1, t: t.length > 1 ? ti : null, reps, value: '', status: 'pending' }))) });
        persistDraft(); render(); return true;
      }
      case 'grm': { const l = w.lifts[i]; const e = rmFor(l.ref || l.name); if (askRM(e ? e.name : (l.ref || l.name), e && e.rm)) render(); return true; }
      case 'achip': { const v = w.applied[+el.dataset.g].variants[+el.dataset.v]; const k = +el.dataset.k; v.done[k] = !v.done[k]; persistDraft(); render(); if (v.done[k]) restAfterGym(); return true; }
    }
    return false;
  }
  function gymInput(a, el) {
    const w = draft.workout; if (!w) return false; const i = +el.dataset.i;
    switch (a) {
      case 'gname': w.lifts[i].name = el.value; persistDraft(); return true;
      case 'aload': w.applied[+el.dataset.g].variants[+el.dataset.v].load = el.value; persistDraft(); return true;
      case 'gpct': case 'glpct': return true; // se aplican al salir del campo (change)
    }
    return false;
  }
  function gymChange(el) {
    const w = draft.workout; const a = el.dataset.act; if (!w || !a) return;
    if (a === 'gpct') { w.pct = num(el.value); persistDraft(); render(); }
    if (a === 'glpct') { w.lifts[+el.dataset.i].pct = num(el.value); persistDraft(); render(); }
    if (a === 'gref') { w.lifts[+el.dataset.i].ref = el.value; persistDraft(); render(); }
  }

  function gymSummary(w) {
    if (w.type !== 'gym') return '';
    const lf = (w.lifts || []).map(l => { const vs = l.sets.filter(x => x.status === 'locked').map(x => num(x.value)).filter(v => v != null); return vs.length ? l.name + ' ' + fmtKg(Math.max(...vs)) : null; }).filter(Boolean);
    let ap = 0, at = 0; (w.applied || []).forEach(g => g.variants.forEach(v => v.done.forEach(d => { at++; if (d) ap++; })));
    return (lf.length ? '<div>Fuerza' + (w.pct ? ' al ' + w.pct + '%' : '') + ': ' + esc(lf.join(', ')) + ' kg</div>' : '') + (at ? '<div>Aplicados: ' + ap + '/' + at + ' series</div>' : '');
  }
  function gymDetailHtml(w) {
    let h = '';
    if ((w.lifts || []).length) {
      h += `<div class="card"><h3>Fuerza · ${esc(schemeStr(w.scheme))}${w.pct ? ' al ' + w.pct + '%' : ''}</h3><table class="tbl">`;
      w.lifts.forEach(l => {
        h += `<tr><td colspan="3" style="padding-top:10px"><b>${esc(l.name)}</b></td></tr>`;
        l.sets.forEach(x => {
          const v = x.status === 'skipped' ? '<span style="color:var(--bad)">No hecha</span>' : x.status === 'locked' ? '<b>' + esc(x.value) + ' kg</b>' : '<span class="muted">sin dato</span>';
          h += `<tr><td class="small">Serie ${x.n}${x.t != null ? '.' + (x.t + 1) : ''} · ${esc(x.repsDone != null ? x.repsDone + ' de ' + x.reps : x.reps)} reps</td><td class="r">${v}</td><td class="r muted small">${x.target != null ? 'obj. ' + fmtKg(x.target) : ''}</td></tr>`;
        });
      });
      h += '</table></div>';
    }
    if ((w.applied || []).length) {
      h += '<div class="card"><h3>Ejercicios aplicados</h3><table class="tbl">';
      w.applied.forEach(g => g.variants.forEach(v => {
        const d = v.done.filter(Boolean).length;
        h += `<tr><td class="small"><b>${esc(v.code)}</b> ${esc(v.name)}</td><td class="r small">${d}/${v.done.length} × ${esc(v.reps)}${v.load ? ' · ' + esc(v.load) + ' kg' : ''}</td></tr>`;
      }));
      h += '</table></div>';
    }
    return h + endNotesHtml(w, true);
  }
  function gymShareText(w) {
    let t = '';
    (w.lifts || []).forEach(l => { const xs = l.sets.map(x => x.status === 'locked' ? (x.repsDone != null ? x.repsDone : x.reps) + '×' + x.value : x.status === 'skipped' ? x.reps + '✗' : null).filter(Boolean); if (xs.length) t += l.name + ': ' + xs.join(' | ') + ' kg\n'; });
    (w.applied || []).forEach(g => g.variants.forEach(v => { const d = v.done.filter(Boolean).length; if (d) t += v.code + ' ' + d + '×' + v.reps + (v.load ? ' (' + v.load + ' kg)' : '') + '\n'; }));
    return t;
  }

  // ---------- calculadoras ----------
  function rmFactor(r) { if (r <= 1) return 1; return r <= 10 ? ((1 + r / 30) + 36 / (37 - r)) / 2 : 1 + r / 30; }
  function est1RM(wt, r) { if (!wt || !r || r < 1 || r > 30) return null; return wt * rmFactor(r); }
  function secTxt(s) { return s < 60 ? (Math.round(s * 10) / 10).toFixed(1).replace('.', ',') + ' s' : fmtT(Math.round(s * 10) / 10).replace('.', ','); }

  function renderCalc() {
    $title.innerHTML = 'Calculadora<small>Ritmos y gimnasio</small>';
    let h = `<div class="chips"><button class="chip ${S.calcTab === 'pace' ? 'on' : ''}" data-act="ctab" data-k="pace">${ic('clock')} Ritmos</button><button class="chip ${S.calcTab === 'rm' ? 'on' : ''}" data-act="ctab" data-k="rm">${ic('dumbbell')} Gimnasio (RM)</button></div>`;
    if (S.calcTab === 'pace') {
      h += `<div class="card">
        <div class="chips"><button class="chip ${calc.mode === 't2p' ? 'on' : ''}" data-act="cmode" data-k="t2p">Tengo el tiempo → ritmo</button><button class="chip ${calc.mode === 'p2t' ? 'on' : ''}" data-act="cmode" data-k="p2t">Tengo el ritmo → tiempo</button></div>
        <label class="small muted">Distancia (m)</label>
        <input class="field" id="c-dist" inputmode="numeric" value="${esc(calc.dist)}" placeholder="300" style="margin:4px 0 6px">
        <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:12px">${[60, 100, 200, 300, 400, 600, 800, 1000, 1500, 3000].map(d => `<button class="chip" style="padding:5px 10px;font-size:13px" data-act="cdist" data-k="${d}">${d}</button>`).join('')}</div>
        <label class="small muted">Ritmo</label>
        <select class="field" id="c-unit" style="margin:4px 0 12px"><option value="100" ${calc.unit === '100' ? 'selected' : ''}>Ritmo al 100 m</option><option value="km" ${calc.unit === 'km' ? 'selected' : ''}>Ritmo al km</option></select>
        ${calc.mode === 't2p'
          ? `<label class="small muted">Tiempo objetivo (segundos, o min,seg: 4,30 = 4:30)</label><input class="field" id="c-time" inputmode="decimal" value="${esc(calc.time)}" placeholder="45" style="margin-top:4px">`
          : `<label class="small muted">${calc.unit === '100' ? 'Segundos cada 100 m' : 'Minutos por km (3,20 = 3:20)'}</label><input class="field" id="c-pace" inputmode="decimal" value="${esc(calc.pace)}" placeholder="${calc.unit === '100' ? '15' : '3,20'}" style="margin-top:4px">`}
        </div><div id="c-res">${paceResult()}</div>`;
    } else {
      h += `<div class="card">
        <label class="small muted">Ejercicio</label>
        <input class="field" id="c-ex" list="exlist" value="${esc(calc.ex)}" placeholder="Press banca" style="margin:4px 0 10px" autocomplete="off">
        <datalist id="exlist">${rms.list.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
        <div class="row"><div class="grow"><label class="small muted">Peso (kg)</label><input class="field" id="c-w" inputmode="decimal" value="${esc(calc.w)}" placeholder="60" style="margin-top:4px"></div>
        <div class="grow"><label class="small muted">Repeticiones</label><input class="field" id="c-r" inputmode="numeric" value="${esc(calc.r)}" placeholder="5" style="margin-top:4px"></div></div>
        </div><div id="c-res">${rmResult()}</div>`;
      h += `<div class="card"><div class="row" style="justify-content:space-between"><b>Mis RMs</b><span class="small muted">Redondeo <select id="c-round" class="field" style="width:auto;padding:4px 6px">${[0.5, 1, 1.25, 2.5].map(r => `<option value="${r}" ${+rms.round === r ? 'selected' : ''}>${String(r).replace('.', ',')} kg</option>`).join('')}</select></span></div>
        <table class="tbl" style="margin-top:8px">${rms.list.map(e => `<tr><td>${esc(e.name)}<div class="tiny muted">${e.date ? fmtDate(e.date) : 'sin RM'}</div></td><td class="r"><b>${e.rm ? fmtKg(e.rm) + ' kg' : '—'}</b></td><td class="r" style="white-space:nowrap"><button class="ib" style="display:inline-flex;width:36px;height:36px" data-act="rmedit" data-id="${e.id}">${ic('pen')}</button> <button class="ib del" style="display:inline-flex;width:36px;height:36px" data-act="rmdel" data-id="${e.id}">${ICON.trash}</button></td></tr>`).join('')}</table>
        <button class="addrep" data-act="rmadd">+ Añadir ejercicio</button>
        <p class="tiny muted">Los entrenos de gimnasio usan estos RMs para calcular tu peso de cada serie según el % que pida el entrenador.</p></div>`;
    }
    $app.innerHTML = h;
  }

  function paceResult() {
    const dist = num(calc.dist); if (!dist || dist <= 0) return '';
    let total;
    if (calc.mode === 't2p') total = parseTime(calc.time, dist);
    else { const p = calc.unit === '100' ? parseTime(calc.pace, 100) : parseTime(calc.pace, 1000); total = p ? p * dist / (calc.unit === '100' ? 100 : 1000) : null; }
    if (!total) return '';
    const p100 = total / dist * 100, pkm = total / dist * 1000;
    let main, sub;
    if (calc.mode === 't2p') {
      main = calc.unit === '100' ? `<b style="font-size:34px">${secTxt(p100)}</b><div class="muted">cada 100 m para hacer ${dist} m en ${fmtT(total).replace('.', ',')}</div>` : `<b style="font-size:34px">${fmtT(Math.round(pkm)).replace(/\.\d+$/, '')} /km</b><div class="muted">para hacer ${dist} m en ${fmtT(total).replace('.', ',')}</div>`;
      sub = calc.unit === '100' ? fmtT(Math.round(pkm)) + ' /km' : secTxt(p100) + ' cada 100 m';
    } else {
      main = `<b style="font-size:34px">${fmtT(Math.round(total * 10) / 10).replace('.', ',')}</b><div class="muted">tiempo total en ${dist} m</div>`;
      sub = calc.unit === '100' ? fmtT(Math.round(pkm)) + ' /km' : secTxt(p100) + ' cada 100 m';
    }
    let h = `<div class="card" style="border-color:var(--acc);text-align:center">${main}<div class="small muted" style="margin-top:8px">${sub} · ${(dist / total * 3.6).toFixed(1).replace('.', ',')} km/h · ${(dist / total).toFixed(2).replace('.', ',')} m/s</div></div>`;
    if (dist > 100) {
      const step = dist >= 3000 ? 1000 : dist >= 1200 ? 200 : 100;
      const marks = []; for (let d = step; d < dist; d += step) marks.push(d); marks.push(dist);
      h += '<div class="card"><b>Parciales</b><table class="tbl" style="margin-top:6px">' + marks.slice(0, 40).map(d => `<tr><td>${d} m</td><td class="r"><b>${fmtT(Math.round(total * d / dist * 10) / 10).replace('.', ',')}</b></td></tr>`).join('') + '</table></div>';
    }
    return h;
  }

  function rmResult() {
    const wt = num(calc.w), r = parseInt(calc.r, 10);
    const rm = est1RM(wt, r);
    if (!rm) return '<p class="small muted" style="margin:0 4px 12px">Escribe el peso y las repeticiones que hiciste (hasta 10 reps es lo más fiable).</p>';
    const ex = (calc.ex || '').trim();
    const e = ex ? rmFor(ex) : null;
    let h = `<div class="card" style="border-color:var(--acc);text-align:center"><div class="muted small">Tu RM estimado${ex ? ' en ' + esc(ex) : ''}</div><b style="font-size:38px">${fmtKg(Math.round(rm * 10) / 10)} kg</b>
      ${e && e.rm ? `<div class="small muted">RM guardado ahora: ${fmtKg(e.rm)} kg</div>` : ''}
      ${ex ? `<button class="btn pri block" data-act="rmsave" style="margin-top:10px">Guardar como mi RM de ${esc(e ? e.name : cap(ex))}</button>` : '<div class="tiny muted" style="margin-top:6px">Escribe el ejercicio para poder guardarlo</div>'}</div>`;
    h += '<div class="card"><b>Porcentajes</b><table class="tbl" style="margin-top:6px">' + [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50].map(p => `<tr><td>${p}%</td><td class="r"><b>${fmtKg(roundKg(rm * p / 100))} kg</b></td><td class="r muted small">${fmtKg(Math.round(rm * p) / 100)}</td></tr>`).join('') + '</table></div>';
    h += '<div class="card"><b>Peso para X repeticiones</b><table class="tbl" style="margin-top:6px">' + [1, 2, 3, 4, 5, 6, 8, 10, 12].map(n => `<tr><td>${n} rep${n > 1 ? 's' : ''}</td><td class="r"><b>${fmtKg(roundKg(rm / rmFactor(n)))} kg</b></td></tr>`).join('') + '</table></div>';
    return h;
  }

  function calcClick(a, el) {
    switch (a) {
      case 'ctab': S.calcTab = el.dataset.k; render(); return true;
      case 'cmode': calc.mode = el.dataset.k; save(LS_CALC, calc); render(); return true;
      case 'cdist': calc.dist = el.dataset.k; save(LS_CALC, calc); render(); return true;
      case 'rmsave': {
        const rm = est1RM(num(calc.w), parseInt(calc.r, 10)); const ex = calc.ex.trim(); if (!rm || !ex) return true;
        let e = rmFor(ex); if (!e) { e = { id: uid(), name: cap(ex), rm: null, date: null, history: [] }; rms.list.push(e); }
        const v = Math.round(rm * 10) / 10; e.rm = v; e.date = todayISO(); (e.history = e.history || []).push({ date: e.date, rm: v, w: num(calc.w), r: parseInt(calc.r, 10) });
        persistRM(); toast('Guardado: RM de ' + e.name + ' = ' + fmtKg(v) + ' kg'); render(); return true;
      }
      case 'rmedit': { const e = rms.list.find(x => x.id === el.dataset.id); if (e && askRM(e.name, e.rm)) render(); return true; }
      case 'rmdel': { const e = rms.list.find(x => x.id === el.dataset.id); if (e && confirm('¿Borrar ' + e.name + ' de tu lista?')) { rms.list = rms.list.filter(x => x !== e); persistRM(); render(); } return true; }
      case 'rmadd': { const n = prompt('Nombre del ejercicio:'); if (n && n.trim()) { if (rmFor(n)) toast('Ya existe'); else { ensureExercise(n.trim()); const e = rmFor(n); askRM(e.name); } render(); } return true; }
      case 'back-input': S.view = 'input'; render(); return true;
      case 'setkey': { const v = (document.getElementById('set-key').value || '').trim(); settings.apiKey = v; save(LS_SET, settings); toast(v ? 'Clave guardada' : 'Clave borrada'); render(); return true; }
      case 'delkey': settings.apiKey = ''; save(LS_SET, settings); toast('Clave borrada'); render(); return true;
    }
    return false;
  }
  function calcInput(a, el) {
    const map = { 'c-dist': 'dist', 'c-time': 'time', 'c-pace': 'pace', 'c-ex': 'ex', 'c-w': 'w', 'c-r': 'r' };
    const k = map[el.id]; if (!k) return false;
    calc[k] = el.value; save(LS_CALC, calc);
    const res = document.getElementById('c-res'); if (res) res.innerHTML = S.calcTab === 'pace' ? paceResult() : rmResult();
    return true;
  }
  function calcChange(el) {
    if (el.id === 'c-unit') { calc.unit = el.value; save(LS_CALC, calc); render(); }
    if (el.id === 'c-round') { rms.round = +el.value; persistRM(); render(); }
  }

  // ---------- ajustes y lectura de fotos ----------
  function renderSettings() {
    $title.innerHTML = 'Ajustes';
    $hdr.innerHTML = '<button class="hdrbtn" data-act="back-input">‹ Volver</button>';
    const k = settings.apiKey;
    const th = settings.theme || 'dark';
    const loc = settings.loc;
    $app.innerHTML = `<div class="card"><b>Clima automático</b><p class="small muted" style="margin:4px 0 8px">Pon la ciudad donde entrenas y cada entreno guardará la temperatura y el viento de ese día (gratis, servicio Open-Meteo).</p>
      ${loc ? `<div class="small" style="margin-bottom:8px">${ic('pin')} <b>${esc(loc.name)}</b> <button class="addrep" style="color:var(--bad);padding:0 0 0 8px" data-act="delloc">quitar</button></div>` : ''}
      <div class="row"><input class="field grow" id="loc-q" placeholder="Ciudad (ej. Sevilla)" autocomplete="off"><button class="btn" data-act="setloc">Buscar</button></div>
      <button class="addrep" data-act="geoloc">${ic('pin')} Usar mi ubicación actual</button></div>
      <div class="card"><b>Apariencia</b><div class="chips" style="margin:8px 0 0">${[['auto', 'auto', 'Automático'], ['light', 'sun', 'Claro'], ['dark', 'moon', 'Oscuro']].map(([v, i, l]) => `<button class="chip ${th === v ? 'on' : ''}" data-act="theme" data-v="${v}">${ic(i)} ${l}</button>`).join('')}</div></div>
      <div class="card"><b>Temporizador de descanso</b><p class="small muted" style="margin:4px 0 8px">Solo en gimnasio. Al completar una serie arranca una cuenta atrás con aviso al terminar. Usa el descanso de las notas del entrenador; si no hay, este:</p><div class="chips">${[[false, 'Activado'], [true, 'Desactivado']].map(([v, l]) => `<button class="chip ${!!settings.noRest === v ? 'on' : ''}" data-act="restopt" data-v="${v ? 1 : 0}">${l}</button>`).join('')}</div>${settings.noRest ? '' : `<div class="chips" style="margin-top:8px">${[60, 90, 120, 180].map(v => `<button class="chip ${(settings.gymRest || 90) === v ? 'on' : ''}" data-act="restdur" data-v="${v}">${v < 120 ? v + ' s' : v / 60 + ' min'}</button>`).join('')}</div>`}</div>
      <div class="card"><b>Leer fotos con IA (Claude)</b>
      <p class="small muted">Para pasar a texto las fotos de la pizarra o la libreta, la app usa Claude, la IA de Anthropic. Necesitas una clave de API propia: créala en <b>console.anthropic.com</b> → API Keys y pégala aquí. Cada foto cuesta unos 2-4 céntimos y se cobra en tu cuenta de Anthropic. Te recomiendo ponerle un límite de gasto mensual en la consola.</p>
      <p class="small muted">La clave se guarda solo en este móvil y únicamente se envía a Anthropic al leer una foto.</p>
      <input class="field" id="set-key" type="password" autocomplete="off" placeholder="sk-ant-..." value="${esc(k)}">
      <div class="row" style="margin-top:10px"><button class="btn pri grow" data-act="setkey">Guardar clave</button>${k ? '<button class="btn" data-act="delkey">Borrar</button>' : ''}</div>
      <p class="small" style="margin:10px 0 0">${k ? '✓ Clave configurada' : 'Sin clave configurada'}</p></div>
      <div class="card"><b>Truco gratis sin clave</b><p class="small muted" style="margin-bottom:0">El iPhone ya sabe leer texto en fotos: abre la foto en <b>Fotos</b>, mantén pulsado sobre el texto → <b>Seleccionar todo</b> → <b>Copiar</b>, y pégalo en el cuadro de Entreno.</p></div>
      <p class="tiny muted">Versión de la app: ${VERSION}</p>`;
  }

  function ocrStatusHtml() {
    const o = S.ocr; if (!o) return '';
    if (o.state === 'nokey') return `<div class="card small" style="margin-top:10px;border-color:var(--acc)">Para leer fotos automáticamente dentro de la app hace falta una clave de API de pago (en <button class="addrep" style="padding:0" data-act="settings">Ajustes</button>).<br><br><b>Sin coste extra:</b> usa la app de Claude de tu plan con el botón "Copiar instrucciones para Claude" de abajo.<br><br><b>Truco del iPhone:</b> abre la foto en Fotos, mantén pulsado el texto → Seleccionar todo → Copiar, y pégalo aquí.</div>`;
    if (o.state === 'busy') return `<div class="card small" style="margin-top:10px">${ic('clock')} Leyendo foto ${o.i} de ${o.n}… (unos segundos)</div>`;
    if (o.state === 'done') return `<div class="card small" style="margin-top:10px;border-color:var(--ok)">✓ Texto de ${o.n} foto${o.n > 1 ? 's' : ''} añadido. Revísalo, pega debajo las aclaraciones del entrenador y pulsa <b>Analizar</b>.</div>`;
    if (o.state === 'error') return `<div class="card small" style="margin-top:10px;border-color:var(--bad)">${ic('alert')} ${esc(o.msg)}</div>`;
    return '';
  }
  function setOcr(o) { S.ocr = o; const el = document.getElementById('ocrstatus'); if (el) el.innerHTML = ocrStatusHtml(); }
  function photoClick() {
    if (!settings.apiKey) { setOcr({ state: 'nokey' }); return; }
    document.getElementById('photofile').click();
  }
  document.getElementById('photofile').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    for (let i = 0; i < files.length; i++) {
      setOcr({ state: 'busy', i: i + 1, n: files.length });
      try {
        const text = await readPhoto(files[i]);
        draft.raw = (draft.raw.trim() ? draft.raw.trim() + '\n\n' : '') + text;
        persistDraft();
        const ta = document.getElementById('raw'); if (ta) ta.value = draft.raw;
      } catch (err) { setOcr({ state: 'error', msg: ocrError(err) }); return; }
    }
    setOcr({ state: 'done', n: files.length });
  });
  function ocrError(err) {
    const st = err && err.status;
    if (st === 401) return 'La clave de API no es válida. Revísala en Ajustes.';
    if (st === 403) return 'Tu clave no tiene permiso para usar este modelo.';
    if (st === 429) return 'Demasiadas peticiones seguidas. Espera un poco y vuelve a intentarlo.';
    if (st === 400 && /credit|billing/i.test(err.message || '')) return 'Tu cuenta de Anthropic no tiene saldo. Añade crédito en console.anthropic.com.';
    if (st >= 500) return 'El servicio de Claude no responde ahora mismo. Inténtalo en un rato.';
    if (err && err.message === 'refusal') return 'Claude no ha podido leer esta foto. Prueba con otra o pega el texto a mano.';
    if (err && err.message === 'cortado') return 'La respuesta de Claude ha llegado a medias. Vuelve a intentarlo.';
    if (err && err.message === 'img') return 'No se pudo abrir la imagen.';
    if (!navigator.onLine) return 'Sin conexión a internet.';
    return 'No se pudo leer la foto (' + ((err && err.message) || 'error') + ').';
  }
  function toJpegB64(file, max) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
      img.src = url;
    });
  }
  const AI_MODEL = 'claude-opus-5-6';
  const OCR_PROMPT = 'Eres un transcriptor. Recibes la foto de un entrenamiento de atletismo o de gimnasio escrito por un entrenador en una pizarra, libreta, papel o captura de pantalla. Transcribe el texto exactamente como aparece, en español, conservando los saltos de línea, la numeración, los números, las series (por ejemplo 3 x 300, 12+10+8, (8+6)), los porcentajes, los símbolos (x, +, -, \', ", %, flechas) y el orden. No añadas explicaciones, títulos ni comentarios, no corrijas ni interpretes el contenido. Si una palabra o número es ilegible escribe [?]. Si hay tachones, ignóralos. Devuelve solo el texto transcrito.';
  async function readPhoto(file) {
    const b64 = await toJpegB64(file, 1600);
    const mod = await import('./vendor/anthropic-sdk-1.7.0.mjs');
    const Anthropic = mod.default;
    const client = new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
    const resp = await client.beta.messages.create({
      model: AI_MODEL,
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: OCR_PROMPT,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
        { type: 'text', text: 'Transcribe el entrenamiento de esta imagen.' }
      ] }]
    });
    if (resp.stop_reason === 'refusal') throw new Error('refusal');
    if (resp.stop_reason === 'max_tokens') throw new Error('cortado');
    const text = resp.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (!text) throw new Error('sin texto');
    return text;
  }

  // ---------- ciclos (carga / descarga) ----------
  const TAGS = { C1: 'Carga 1', C2: 'Carga 2', C3: 'Carga 3', C4: 'Carga 4', D: 'Descarga' };
  const NEXT_TAG = { C1: 'C2', C2: 'C3', C3: 'D', C4: 'D', D: 'C1' };
  function addDays(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); }
  // sigue el ciclo desde la última semana marcada (como mucho, dos años atrás)
  function weekTagInfo(k) {
    if (weekTags[k]) return { tag: weekTags[k], auto: false };
    let n = 1, p = addDays(k, -7);
    while (!weekTags[p] && n < 104) { p = addDays(p, -7); n++; }
    let tag = weekTags[p]; if (!tag) return null;
    while (n--) tag = NEXT_TAG[tag];
    return { tag, auto: true };
  }
  function weekLabel(k) { const s = parseISO(k), e = parseISO(addDays(k, 6)); return s.getDate() + ' ' + MONTHS[s.getMonth()] + ' – ' + e.getDate() + ' ' + MONTHS[e.getMonth()]; }
  function isGymW(w) { return w.type === 'gym' || w.kind === 'gym'; }

  // Riegel: convierte una serie a "tiempo equivalente en 800 m" para comparar distancias distintas
  function eq800(sec, dist) { return sec * Math.pow(800 / dist, 1.06); }
  function sessionEq(w) {
    let sw = 0, sv = 0;
    doneReps(w).forEach(r => {
      if (r.unit === 'm' || !r.dist || r.dist < 100 || r.dist > 2000 || r.load !== undefined) return;
      const s = repSec(r); if (!s) return;
      const wt = r.dist >= 200 && r.dist <= 1000 ? 1 : 0.5;
      sw += wt; sv += wt * eq800(s, r.dist);
    });
    return sw ? sv / sw : null;
  }
  function weekStats(k) {
    const ws = workouts.filter(w => weekStart(w.date) === k);
    const run = ws.filter(w => !isGymW(w));
    const eqs = run.map(sessionEq).filter(v => v != null);
    const rpes = ws.map(w => w.rpe).filter(Boolean);
    const by = {};
    run.forEach(w => doneReps(w).forEach(r => { if (r.unit !== 'm' && r.load === undefined) { const key = r.label.replace(/\s.*$/, ''); (by[key] = by[key] || []).push(r); } }));
    return {
      n: ws.length, gym: ws.filter(isGymW).length, meters: run.reduce((a, w) => a + meters(w), 0),
      reps: run.reduce((a, w) => a + doneReps(w).length, 0),
      rpe: rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null,
      eq: eqs.length ? eqs.reduce((a, b) => a + b, 0) / eqs.length : null, by,
      load: ws.reduce((a, w) => a + sessionLoad(w), 0)
    };
  }
  function cyclesList() {
    const keys = new Set(Object.keys(weekTags)); workouts.forEach(w => keys.add(weekStart(w.date)));
    const now = weekStart(todayISO()); keys.add(now);
    const sorted = [...keys].sort(); const out = []; let cur = null; let k = sorted[0]; let guard = 0;
    while (k <= now && guard++ < 260) {
      const info = weekTagInfo(k);
      if (info) {
        if (info.tag === 'C1' || !cur) { cur = { weeks: [] }; out.push(cur); }
        cur.weeks.push({ k, tag: info.tag, auto: info.auto, st: weekStats(k) });
      }
      k = addDays(k, 7);
    }
    return out.reverse();
  }
  function cyclesHtml() {
    const cs = cyclesList();
    if (!cs.length) return '';
    let h = '<h2 style="margin-top:22px">Ciclos</h2>';
    cs.slice(0, 6).forEach((c, ci) => {
      const prev = cs[ci + 1];
      h += `<div class="card"><div class="row" style="justify-content:space-between"><b>${ci === 0 ? 'Ciclo actual' : 'Ciclo'} · desde ${weekLabel(c.weeks[0].k).split(' – ')[0]}</b><span class="small muted">${c.weeks.length} semana${c.weeks.length > 1 ? 's' : ''}</span></div>
        <table class="tbl" style="margin-top:8px;font-size:13px"><tr class="muted tiny"><td>Semana</td><td class="r">Series</td><td class="r">km</td><td class="r">Carga</td><td class="r">RPE</td><td class="r">Eq. 800</td></tr>`;
      c.weeks.forEach(wk => {
        const st = wk.st;
        h += `<tr><td><button class="pill ${wk.tag === 'D' ? '' : 'acc'}" data-act="wtag" data-k="${wk.k}" style="${wk.auto ? 'border-style:dashed;opacity:.75' : ''}">${TAGS[wk.tag]}${wk.auto ? ' ?' : ''}</button><div class="tiny muted">${weekLabel(wk.k)}</div></td>
          <td class="r">${st.reps || '—'}</td><td class="r">${st.meters ? (st.meters / 1000).toFixed(1).replace('.', ',') : '—'}</td><td class="r">${st.load || '—'}</td><td class="r">${st.rpe ? st.rpe.toFixed(1).replace('.', ',') : '—'}</td><td class="r"><b>${st.eq ? fmtT(Math.round(st.eq * 10) / 10).replace('.', ',') : '—'}</b></td></tr>`;
        const ds = Object.keys(st.by).sort((a, b) => +a - +b).map(d => st.by[d].length + '×' + d); if (st.gym) ds.push(st.gym + ' gym');
        if (ds.length) h += `<tr><td colspan="6" class="tiny muted" style="border-bottom:1px solid var(--line);padding-top:0">${esc(ds.join(' · '))}</td></tr>`;
        if (S.tagWeek === wk.k) h += `<tr><td colspan="6">${tagPicker(wk.k)}</td></tr>`;
      });
      h += '</table>';
      // progresión dentro del ciclo: misma distancia en varias semanas
      const dists = {};
      c.weeks.forEach(wk => Object.keys(wk.st.by).forEach(d => { (dists[d] = dists[d] || []).push({ n: wk.st.by[d].length, secs: wk.st.by[d].map(repSec).filter(Boolean) }); }));
      const lines = Object.keys(dists).filter(d => dists[d].length > 1 && +d >= 60).map(d => {
        const arr = dists[d];
        const p = arr.map(a => a.secs.length ? per100(a.secs.reduce((x, y) => x + y, 0) / a.secs.length, +d).replace('/100m', '') : '—');
        return `<div class="small"><b>${d} m:</b> ${arr.map(a => a.n).join(' → ')} series · ${p.join(' → ')} /100m</div>`;
      });
      if (lines.length) h += `<div style="margin-top:10px"><div class="tiny muted" style="margin-bottom:4px">Mismas series a lo largo del ciclo (volumen → ritmo medio)</div>${lines.join('')}</div>`;
      if (prev) {
        const avg = (cy, f) => { const v = cy.weeks.map(x => x.st[f]).filter(x => x); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
        const e1 = avg(c, 'eq'), e0 = avg(prev, 'eq'), m1 = avg(c, 'meters'), m0 = avg(prev, 'meters');
        const bits = [];
        if (e1 && e0) { const ch = (e0 - e1) / e0 * 100; bits.push(`ritmo eq. 800 ${Math.abs(ch).toFixed(1).replace('.', ',')}% ${ch >= 0 ? 'más rápido' : 'más lento'}`); }
        if (m1 && m0) { const ch = (m1 - m0) / m0 * 100; bits.push(`volumen semanal ${ch >= 0 ? '+' : ''}${ch.toFixed(0)}%`); }
        if (bits.length) h += `<div class="small" style="margin-top:10px;color:var(--info)">Frente al ciclo anterior: ${bits.join(' · ')}</div>`;
      }
      h += '</div>';
    });
    h += `<p class="tiny muted">"Carga" = minutos × RPE de toda la semana (gimnasio incluido): la forma estándar de medir lo exigente que ha sido. "Eq. 800" convierte cada serie de 100 a 2000 m en el tiempo equivalente de un 800 (fórmula de Riegel), para poder comparar ciclos con series distintas. No es una predicción de carrera: sirve para ver la tendencia. Las semanas con "?" las he deducido yo; tócalas para marcarlas.</p>`;
    return h;
  }
  function tagPicker(k) {
    return `<div class="row" style="flex-wrap:wrap;gap:6px;margin:6px 0">${Object.keys(TAGS).map(t => `<button class="chip ${weekTags[k] === t ? 'on' : ''}" style="padding:6px 10px;font-size:13px" data-act="setwtag" data-k="${k}" data-t="${t}">${TAGS[t]}</button>`).join('')}<button class="chip" style="padding:6px 10px;font-size:13px" data-act="setwtag" data-k="${k}" data-t="">Sin marcar</button></div>`;
  }

  // ---------- estado de forma ----------
  function clamp(x) { return Math.max(0, Math.min(100, x)); }
  function formState(refISO) {
    const ref = parseISO(refISO);
    const daysAgo = w => Math.round((ref - parseISO(w.date)) / 864e5);
    const inWin = (w, a, b) => { const d = daysAgo(w); return d >= a && d <= b; };
    const run = workouts.filter(w => !isGymW(w));
    const recent = run.filter(w => inWin(w, 0, 20)), base = run.filter(w => inWin(w, 21, 62));
    const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const eqR = mean(recent.map(sessionEq).filter(v => v != null)), eqB = mean(base.map(sessionEq).filter(v => v != null));
    const parts = [];
    let ch = null;
    if (eqR && eqB) {
      ch = (eqB - eqR) / eqB * 100;
      parts.push({ name: 'Ritmo', w: 50, score: clamp(50 + ch * 10), txt: `Tus series (pasadas a equivalente de 800) van un ${Math.abs(ch).toFixed(1).replace('.', ',')}% ${ch >= 0 ? 'más rápidas' : 'más lentas'} que en las 6 semanas anteriores.` });
    } else parts.push({ name: 'Ritmo', w: 50, score: 50, txt: 'Aún no hay tiempos suficientes para comparar (hacen falta series de 100-2000 m en las últimas 3 semanas y en las 6 anteriores).', nodata: true });
    const rR = mean(workouts.filter(w => inWin(w, 0, 20) && w.rpe).map(w => w.rpe)), rB = mean(workouts.filter(w => inWin(w, 21, 62) && w.rpe).map(w => w.rpe));
    if (rR && rB) {
      const d = rB - rR;
      parts.push({ name: 'Esfuerzo', w: 20, score: clamp(50 + d * 12 + (ch || 0) * 4), txt: `RPE medio ${rR.toFixed(1).replace('.', ',')} frente a ${rB.toFixed(1).replace('.', ',')} antes${ch != null ? (d >= 0 && ch >= 0 ? ': más rápido con menos o igual esfuerzo' : d < 0 && ch > 0 ? ': más rápido pero costando más' : '') : ''}.` });
    } else parts.push({ name: 'Esfuerzo', w: 20, score: 50, txt: 'Apunta el RPE al guardar para que cuente.', nodata: true });
    let tot = 0, done = 0;
    workouts.filter(w => inWin(w, 0, 27)).forEach(w => {
      w.parts.forEach(p => p.blocks.forEach(b => b.reps.forEach(r => { if (b.optional || r.optional) return; tot++; if (r.status === 'locked') done++; })));
      (w.lifts || []).forEach(l => l.sets.forEach(x => { tot++; if (x.status === 'locked') done++; }));
      (w.applied || []).forEach(g => g.variants.forEach(v => v.done.forEach(d => { tot++; if (d) done++; })));
    });
    const sess = workouts.filter(w => inWin(w, 0, 27)).length;
    const cov = Math.min(1, sess / 8), ratio = tot ? done / tot : (sess ? 1 : 0);
    parts.push({ name: 'Constancia', w: 20, score: clamp(100 * (0.6 * ratio + 0.4 * cov)), txt: `${sess} entrenos en 4 semanas · ${tot ? Math.round(ratio * 100) + '% de las series hechas' : 'sin series registradas'}.` });
    const chs = [];
    rms.list.forEach(e => {
      const hs = (e.history || []).filter(x => x.rm); if (hs.length < 2) return;
      const last = hs[hs.length - 1]; if (Math.round((ref - parseISO(last.date)) / 864e5) > 62) return;
      const prevH = hs[hs.length - 2]; chs.push((last.rm - prevH.rm) / prevH.rm * 100);
    });
    if (chs.length) { const a = mean(chs); parts.push({ name: 'Fuerza', w: 10, score: clamp(50 + a * 5), txt: `Tus RMs han ${a >= 0 ? 'subido' : 'bajado'} de media un ${Math.abs(a).toFixed(1).replace('.', ',')}%.` }); }
    else parts.push({ name: 'Fuerza', w: 10, score: 50, txt: 'Sin cambios de RM recientes. Cuando hagas retest, guárdalo en la Calculadora.', nodata: true });
    const total = Math.round(parts.reduce((a, p) => a + p.score * p.w, 0) / 100);
    return { total, parts, ch, enough: run.length >= 3 };
  }
  function formHtml() {
    const f = formState(todayISO());
    if (!f.enough) return `<div class="card"><b>Estado de forma</b><p class="small muted" style="margin-bottom:0">Cuando tengas al menos 3 entrenos de carrera con tiempos te enseño aquí una nota de forma (0-100) y si vas mejorando.</p></div>`;
    const old = formState(addDays(todayISO(), -21));
    const diff = f.total - old.total;
    const arrow = diff > 3 ? ['↑', 'var(--ok)', 'mejorando'] : diff < -3 ? ['↓', 'var(--bad)', 'bajando'] : ['→', 'var(--acc2)', 'estable'];
    let h = `<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><b>Estado de forma</b><div class="small muted">Últimas 3 semanas frente a las 6 anteriores</div></div>
      <div style="text-align:right"><span style="font-size:40px;font-weight:800">${f.total}</span><span style="font-size:28px;color:${arrow[1]};font-weight:800"> ${arrow[0]}</span><div class="tiny" style="color:${arrow[1]}">${arrow[2]}${old.enough ? ' (' + (diff >= 0 ? '+' : '') + diff + ' en 3 sem.)' : ''}</div></div></div>`;
    f.parts.forEach(p => {
      h += `<div style="margin-top:10px"><div class="row small" style="justify-content:space-between"><b>${p.name} <span class="tiny muted">${p.w}%</span></b><span>${p.nodata ? '—' : Math.round(p.score)}</span></div>
        <div class="bar" style="margin:4px 0"><i style="width:${p.score}%;${p.nodata ? 'opacity:.3' : ''}"></i></div><div class="tiny muted">${esc(p.txt)}</div></div>`;
    });
    h += `<details style="margin-top:10px"><summary>¿Cómo se calcula?</summary><div class="tiny muted">50 = igual que antes. Ritmo (50%): cada 1% más rápido suma 10 puntos; cuentan el doble las series de 200 a 1000 m (lo más cercano a tu 400/800). Esfuerzo (20%): bajar el RPE con el mismo ritmo suma. Constancia (20%): series hechas y entrenos en las últimas 4 semanas (8 = completo). Fuerza (10%): cambios de tus RMs. Las descargas no restan por hacer menos volumen.</div></details></div>`;
    return h;
  }

  const CLAUDE_INSTR = 'Transcribe exactamente el entrenamiento de esta foto (atletismo o gimnasio). Mantén los saltos de línea, la numeración, los números, las series (por ejemplo 3 x 300, 12+10+8, (8+6)), los porcentajes, los descansos y los símbolos (x, +, -, \', ", %, flechas) en el mismo orden. No añadas títulos, comentarios ni explicaciones y no interpretes nada. Si algo es ilegible escribe [?]. Devuelve solo el texto.';
  function copyText(t, ok) {
    const done = () => toast(ok);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done).catch(() => fallbackCopy(t, done));
    else fallbackCopy(t, done);
  }
  function fallbackCopy(t, done) {
    const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
    try { document.execCommand('copy'); done(); } catch (e) { prompt('Copia este texto:', t); }
    document.body.removeChild(ta);
  }

  // ---------- dictado por voz ----------
  let rec = null;
  function toggleMic() {
    if (S.listening && rec) { rec.stop(); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { micFallback(); return; }
    try {
      rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = true; rec.continuous = true;
      const ta = document.getElementById('quick');
      const before = (ta.value.trim() ? ta.value.trim() + ' ' : '');
      rec.onresult = e => {
        let txt = ''; for (let k = 0; k < e.results.length; k++) txt += e.results[k][0].transcript;
        draft.quick = before + txt.trim(); persistDraft();
        const t = document.getElementById('quick'); if (t) t.value = draft.quick;
      };
      rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') micFallback(); else if (e.error !== 'aborted' && e.error !== 'no-speech') toast('No se pudo dictar (' + e.error + ')'); };
      rec.onend = () => { S.listening = false; rec = null; if (S.view === 'input' && draft.stage === 'paste') render(); };
      rec.start(); S.listening = true; render();
    } catch (err) { micFallback(); }
  }
  function micFallback() {
    S.listening = false;
    toast('Usa el micro del teclado: toca el cuadro y pulsa el micrófono abajo a la derecha del teclado');
    const t = document.getElementById('quick'); if (t) t.focus();
  }

  // ---------- entreno libre (sin mensaje) ----------
  function quickWorkout(text, rpe) {
    const t = TrainParser.norm(text);
    const toks = TrainParser.findTokens(t);
    const reps = [];
    toks.forEach((k, idx) => {
      const seg = t.slice(k.e, idx + 1 < toks.length ? toks[idx + 1].i : t.length);
      const tm = seg.match(/^\s*(?:a|en|de|=|:)?\s*(\d+(?:[.,:']\d+){0,2})\s*(?:s\b|seg|"|segundos|min)?/i);
      const n = Math.max(k.countMax, 1);
      for (let c = 0; c < n; c++) k.dists.forEach(d => reps.push({ dist: d, label: String(d), unit: 'time', rest: '', value: tm ? tm[1] : '', status: 'locked', optional: false }));
    });
    const gym = GymParser.isGym(t) || /\bgym\b|gimnasio|pesas|fuerza|sentadilla|press/i.test(t);
    return { type: 'free', kind: gym ? 'gym' : 'run', id: null, date: draft.date, group: gym ? 'Gimnasio (sin mensaje)' : 'Entreno sin mensaje', raw: text, notes: [text], parts: reps.length ? [{ title: 'Series', text: '', blocks: [{ optional: false, restAfter: '', reps }] }] : [], comment: '', rpe: rpe || null };
  }

  // ---------- ritmo objetivo ----------
  function mainDist(part) {
    const c = {}; part.blocks.forEach(b => b.reps.forEach(r => { if (r.dist && r.unit !== 'm') c[r.dist] = (c[r.dist] || 0) + 1; }));
    const ks = Object.keys(c); return ks.length ? +ks.sort((a, b) => c[b] - c[a])[0] : null;
  }
  function setPartTarget(part) {
    const d = mainDist(part);
    if (!d) { toast('Esta parte no tiene distancias'); return false; }
    const cur = part.target ? fmtT(part.target * d / 100).replace('.', ',') : '';
    const v = prompt(`Ritmo objetivo para "${part.title}".\nEscribe el tiempo de cada ${d} m (ej. ${d >= 400 ? '1,05 = 1:05' : '54'}), o el ritmo cada 100 m terminado en /100 (ej. 18/100), o por km terminado en /km (ej. 3,20/km). Vacío para quitarlo:`, cur);
    if (v == null) return false;
    const t = v.trim().toLowerCase();
    let p100 = null;
    if (!t) p100 = null;
    else if (/\/\s*100/.test(t)) { const s = parseTime(t.replace(/\/.*$/, ''), 100); p100 = s; }
    else if (/\/\s*km/.test(t)) { const s = parseTime(t.replace(/\/.*$/, ''), 1000); p100 = s ? s / 10 : null; }
    else { const s = parseTime(t, d); p100 = s ? s / d * 100 : null; }
    if (t && !p100) { toast('No lo entiendo. Ej: 54 · 18/100 · 3,20/km'); return false; }
    part.target = p100;
    part.blocks.forEach(b => b.reps.forEach(r => { if (r.dist && r.unit !== 'm') r.target = p100 ? p100 * r.dist / 100 : null; }));
    return true;
  }
  function targetTxt(part) { const d = mainDist(part); return part.target && d ? fmtT(Math.round(part.target * d) / 100).replace('.', ',') + ' en ' + d + ' (' + (Math.round(part.target * 10) / 10).toString().replace('.', ',') + '/100)' : ''; }
  function hintCls(r) {
    if (!r.target || !r.value || r.unit === 'm') return 'pace';
    const s = repSec(r); if (s == null) return 'pace';
    return 'pace ' + (s <= r.target * 1.005 ? 'ok' : 'bad');
  }

  // ---------- fatiga, molestias, carga ----------
  const PAIN_ZONES = ['Gemelo', 'Sóleo/Aquiles', 'Isquio', 'Cuádriceps', 'Aductor', 'Glúteo/Cadera', 'Rodilla', 'Tobillo', 'Pie', 'Espalda'];
  function sessionDrops(w) {
    const out = [];
    w.parts.forEach(p => {
      const by = {};
      p.blocks.forEach(b => b.reps.forEach(r => { if (r.status === 'locked' && r.unit !== 'm' && r.load === undefined) { const s = repSec(r); if (s) (by[r.dist] = by[r.dist] || []).push(s); } }));
      Object.keys(by).forEach(d => {
        const a = by[d]; if (a.length < 3) return;
        const ch = (a[a.length - 1] - a[0]) / a[0] * 100;
        if (ch > 3) out.push({ part: p.title, dist: d, ch, first: a[0], last: a[a.length - 1] });
      });
    });
    return out;
  }
  function guessDur(w) {
    if (w.dur) return { v: +w.dur, est: false };
    const m = String(w.raw || '').match(/(\d+)\s*(?:min|minutos)\b/i);
    if (w.type === 'free' && m) return { v: +m[1] + (doneReps(w).length ? 20 : 0), est: true };
    return { v: isGymW(w) ? 60 : 75, est: true };
  }
  function sessionLoad(w) { return w.rpe ? guessDur(w).v * w.rpe : 0; }
  function loadIn(days0, days1, refISO) {
    const ref = parseISO(refISO || todayISO());
    return workouts.filter(w => { const d = Math.round((ref - parseISO(w.date)) / 864e5); return d >= days0 && d <= days1; }).reduce((a, w) => a + sessionLoad(w), 0);
  }
  function warningsHtml() {
    const ws = [];
    // ratio carga aguda / crónica
    const acute = loadIn(0, 6), chronic = loadIn(0, 27) / 4;
    if (chronic > 0 && workouts.length >= 6) {
      const r = acute / chronic;
      if (r > 1.5) ws.push(`Carga de los últimos 7 días muy por encima de tu media (×${r.toFixed(1).replace('.', ',')}). Más de 1,5 aumenta el riesgo de lesión: vigila sensaciones.`);
    }
    // RPE subiendo 3 semanas
    const wk = [0, 1, 2].map(i => { const k = addDays(weekStart(todayISO()), -7 * i); const st = weekStats(k); return st.rpe; });
    if (wk.every(x => x) && wk[0] > wk[1] && wk[1] > wk[2] && wk[0] - wk[2] >= 1) ws.push(`Tu RPE medio lleva 3 semanas subiendo (${wk.slice().reverse().map(x => x.toFixed(1).replace('.', ',')).join(' → ')}). Si no es por más carga del ciclo, puede ser fatiga acumulada.`);
    // caída de ritmo en sesiones recientes
    const rec = workouts.filter(w => Math.round((parseISO(todayISO()) - parseISO(w.date)) / 864e5) <= 14);
    const drops = rec.map(sessionDrops).filter(d => d.length).length;
    if (drops >= 2) ws.push(`En ${drops} sesiones de las últimas 2 semanas tus tiempos cayeron más de un 3% de la primera a la última serie.`);
    // forma: más lento costando más
    const f = formState(todayISO());
    if (f.enough && f.parts[0].score < 40 && f.parts[1].score < 40 && !f.parts[0].nodata && !f.parts[1].nodata) ws.push('Vas más lento y te está costando más esfuerzo que antes. Buena idea comentarlo con el entrenador.');
    // molestias repetidas
    const pc = painCounts(28);
    Object.keys(pc).filter(z => pc[z] >= 3).forEach(z => ws.push(`Molestia en ${z.toLowerCase()} apuntada ${pc[z]} veces en 4 semanas. No lo dejes pasar.`));
    if (!ws.length) return '';
    return `<div class="card" style="border-color:var(--bad)"><b>${ic('alert')} Señales a vigilar</b>${ws.map(x => `<div class="small" style="margin-top:8px">${esc(x)}</div>`).join('')}</div>`;
  }
  function painCounts(days) {
    const ref = parseISO(todayISO()); const c = {};
    workouts.forEach(w => { if (Math.round((ref - parseISO(w.date)) / 864e5) > days) return; (w.pains || []).forEach(z => { c[z] = (c[z] || 0) + 1; }); });
    return c;
  }
  function painsHtml() {
    const c = painCounts(42); const ks = Object.keys(c).sort((a, b) => c[b] - c[a]);
    if (!ks.length) return '';
    return `<div class="card"><b>Molestias (últimas 6 semanas)</b><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px">${ks.map(z => `<span class="pill ${c[z] >= 3 ? 'acc' : ''}">${esc(z)} · ${c[z]}</span>`).join('')}</div></div>`;
  }
  function footerExtras(w) {
    const pains = w.pains || [];
    const zones = PAIN_ZONES.concat(pains.filter(z => !PAIN_ZONES.includes(z)));
    return `<div class="small muted" style="margin:12px 0 6px">Duración total (min) <span class="tiny">· para calcular tu carga (min × RPE)</span></div>
      <div class="row" style="flex-wrap:wrap;gap:6px"><input class="field" id="dur" inputmode="numeric" style="width:80px" value="${esc(w.dur || '')}" placeholder="min">${[45, 60, 75, 90, 120].map(m => `<button class="chip ${+w.dur === m ? 'on' : ''}" style="padding:6px 10px;font-size:13px" data-act="dur" data-v="${m}">${m}</button>`).join('')}</div>
      <div class="small muted" style="margin:12px 0 6px">Viento <span class="tiny">(el clima se apunta solo si pones tu ciudad en Ajustes)</span></div>
      <div class="row" style="flex-wrap:wrap;gap:6px">${['a favor en recta', 'en contra en recta', 'lateral / racheado', 'sin viento'].map(v => `<button class="chip ${w.windFeel === v ? 'on' : ''}" style="padding:6px 10px;font-size:13px" data-act="wind" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="small muted" style="margin:12px 0 6px">¿Alguna molestia?</div>
      <div class="row" style="flex-wrap:wrap;gap:6px">${zones.map(z => `<button class="chip ${pains.includes(z) ? 'on' : ''}" style="padding:6px 10px;font-size:13px;${pains.includes(z) ? 'background:var(--bad);border-color:var(--bad)' : ''}" data-act="pain" data-z="${esc(z)}">${esc(z)}</button>`).join('')}<button class="chip" style="padding:6px 10px;font-size:13px" data-act="pain" data-z="">+ Otra</button></div>`;
  }

  // ---------- marcas personales ----------
  function pbsHtml() {
    const list = pbs.slice().sort((a, b) => a.dist - b.dist);
    let h = `<h2 style="margin-top:22px">Mis marcas</h2><div class="card">`;
    if (!list.length) h += `<p class="small muted" style="margin-top:0">Apunta tus mejores marcas de competición (400, 800…). Con ellas te estimo cómo estarías ahora según tus series.</p>`;
    else {
      h += '<table class="tbl">' + list.map(p => {
        const est = pbEstimate(p);
        return `<tr><td><b>${p.dist} m</b><div class="tiny muted">${p.date ? fmtDate(p.date, true) : ''}</div></td><td class="r"><b style="font-size:17px">${fmtT(p.time).replace('.', ',')}</b>${est ? `<div class="tiny" style="color:var(--info)">ahora ≈ ${fmtT(Math.round(est * 10) / 10).replace('.', ',')}</div>` : ''}</td><td class="r" style="white-space:nowrap"><button class="ib" style="display:inline-flex;width:34px;height:34px" data-act="pbedit" data-id="${p.id}">${ic('pen')}</button> <button class="ib del" style="display:inline-flex;width:34px;height:34px" data-act="pbdel" data-id="${p.id}">${ICON.trash}</button></td></tr>`;
      }).join('') + '</table>';
      h += `<p class="tiny muted">"Ahora ≈" compara tu ritmo de series de las últimas 3 semanas con el que tenías en las 6 semanas antes de hacer esa marca. Es orientativo: depende del tipo de series de cada momento.</p>`;
    }
    h += `<button class="addrep" data-act="pbadd">+ Añadir marca</button></div>`;
    return h;
  }
  function pbEstimate(p) {
    if (!p.date || p.dist < 200 || p.dist > 1500) return null;
    const ref = parseISO(p.date), now = parseISO(todayISO());
    const run = workouts.filter(w => !isGymW(w));
    const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const before = mean(run.filter(w => { const d = Math.round((ref - parseISO(w.date)) / 864e5); return d >= 0 && d <= 42; }).map(sessionEq).filter(Boolean));
    const recent = mean(run.filter(w => { const d = Math.round((now - parseISO(w.date)) / 864e5); return d >= 0 && d <= 20; }).map(sessionEq).filter(Boolean));
    return before && recent ? p.time * recent / before : null;
  }
  function askPB(p) {
    const d = prompt('Distancia (m):', p ? p.dist : '800'); if (d == null) return false;
    const dist = parseInt(d, 10); if (!dist) { toast('Distancia no válida'); return false; }
    const t = prompt('Tiempo (ej. ' + (dist >= 400 ? '2,05,30 = 2:05.30 o 2:05.3' : '52,4') + '):', p ? fmtT(p.time).replace('.', ',') : ''); if (t == null) return false;
    const sec = parseTime(t.replace(/(\d+),(\d{2}),(\d+)/, '$1:$2.$3'), dist); if (!sec) { toast('Tiempo no válido'); return false; }
    const dt = prompt('Fecha (AAAA-MM-DD):', p ? p.date : todayISO()); if (dt == null) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dt.trim())) { toast('Fecha no válida'); return false; }
    if (p) Object.assign(p, { dist, time: sec, date: dt.trim() }); else pbs.push({ id: uid(), dist, time: sec, date: dt.trim() });
    save(LS_PB, pbs); return true;
  }

  // ---------- tema claro / oscuro ----------
  function applyTheme() {
    const t = S.themeOverride || settings.theme || 'auto';
    const dark = t === 'auto' ? !(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) : t === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', dark ? '#031634' : '#e8f6ff');
  }

  // ---------- repetir entreno ----------
  function resetWorkout(src) {
    const w = JSON.parse(JSON.stringify(src));
    w.id = null; w.date = todayISO(); w.rpe = null; w.comment = ''; w.dur = null; w.pains = []; w.weather = null; w.windFeel = ''; delete w.savedAt;
    (w.parts || []).forEach(p => p.blocks.forEach(b => b.reps.forEach(r => { r.value = ''; r.status = 'pending'; if (r.load !== undefined) r.load = ''; })));
    (w.lifts || []).forEach(l => { l.sets.forEach(x => { x.value = ''; x.status = 'pending'; x.repsDone = null; delete x.target; }); if (l.trans) l.trans.done = l.trans.done.map(() => false); delete l.rmSaved; });
    (w.applied || []).forEach(g => g.variants.forEach(v => { v.done = v.done.map(() => false); v.load = ''; }));
    if (w.outside) w.outside.done = [];
    return w;
  }

  // ---------- búsqueda en el historial ----------
  function wText(w) {
    const bits = [w.group, w.raw, w.comment, (w.pains || []).join(' '), (w.notes || []).join(' ')];
    (w.parts || []).forEach(p => { bits.push(p.title); p.blocks.forEach(b => b.reps.forEach(r => bits.push(r.label))); });
    (w.lifts || []).forEach(l => bits.push(l.name));
    (w.applied || []).forEach(g => { bits.push(g.name); g.variants.forEach(v => bits.push(v.name)); });
    bits.push(fmtDate(w.date, true));
    return nk(bits.join(' '));
  }
  function woCard(w) {
    const sums = (w.type === 'free' ? '<div>' + esc(w.raw.length > 110 ? w.raw.slice(0, 108) + '…' : w.raw) + '</div>' : '') + gymSummary(w) + w.parts.map(p => { const s = partSummary(p); return s ? '<div>' + esc(p.title) + ': ' + esc(s) + '</div>' : ''; }).join('');
    return `<button class="wo" data-act="open" data-id="${w.id}"><div class="d">${fmtDate(w.date)}${w.rpe ? ' · RPE ' + w.rpe : ''}${w.weather ? ' · ' + esc(weatherShort(w.weather)) : ''}</div><div class="g">${w.type === 'gym' ? ic('dumbbell') + ' ' : ''}${esc(shortTitle(w.group))}</div><div class="s">${sums || 'Sin tiempos'}</div></button>`;
  }
  function searchResults(q) {
    const terms = nk(q).split(' ').filter(Boolean);
    const res = workouts.filter(w => { const t = wText(w); return terms.every(x => t.includes(x)); }).sort((a, b) => b.date.localeCompare(a.date));
    if (!res.length) return `<div class="empty" style="padding:30px 10px">Nada con "${esc(q)}"</div>`;
    return `<div class="small muted" style="margin:0 2px 8px">${res.length} resultado${res.length > 1 ? 's' : ''}</div>` + res.map(woCard).join('');
  }

  // ---------- clima (Open-Meteo, gratis y sin clave) ----------
  const WCODE = c => c == null ? '' : c === 0 ? 'Despejado' : c <= 3 ? 'Nuboso' : c <= 48 ? 'Niebla' : c <= 57 ? 'Llovizna' : c <= 67 ? 'Lluvia' : c <= 77 ? 'Nieve' : c <= 82 ? 'Chubascos' : 'Tormenta';
  const COMPASS = d => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
  function weatherShort(x) { return x ? Math.round(x.t) + '° · viento ' + Math.round(x.wind) + ' km/h' : ''; }
  function weatherLine(x) {
    if (!x) return '';
    return `${ic('cloud')} ${WCODE(x.code)} · ${Math.round(x.t)}° · ${ic('wind')} ${Math.round(x.wind)} km/h ${x.dir != null ? COMPASS(x.dir) : ''}${x.gust ? ' (rachas ' + Math.round(x.gust) + ')' : ''}${x.rain ? ' · ' + x.rain.toFixed(1).replace('.', ',') + ' mm' : ''}${x.place ? ' · ' + esc(x.place) : ''}`;
  }
  async function fetchWeather(lat, lon, dateISO, hour) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation,weather_code&timezone=auto&start_date=${dateISO}&end_date=${dateISO}`;
    const r = await fetch(url); if (!r.ok) throw new Error('clima ' + r.status);
    const j = await r.json(); const H = j.hourly; if (!H || !H.time) throw new Error('sin datos');
    const i = Math.max(0, Math.min(H.time.length - 1, hour));
    return { t: H.temperature_2m[i], wind: H.wind_speed_10m[i], gust: H.wind_gusts_10m ? H.wind_gusts_10m[i] : null, dir: H.wind_direction_10m[i], rain: H.precipitation[i], code: H.weather_code[i], hour: i };
  }
  async function geocode(name) {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=' + encodeURIComponent(name));
    const j = await r.json(); const g = j.results && j.results[0];
    return g ? { lat: g.latitude, lon: g.longitude, name: g.name + (g.admin1 ? ', ' + g.admin1 : '') } : null;
  }
  function daysFromToday(dateISO) { return Math.round((parseISO(dateISO) - parseISO(todayISO())) / 864e5); }
  async function addWeatherToWorkout(id) {
    const loc = settings.loc; if (!loc) return;
    const w = workouts.find(x => x.id === id); if (!w) return;
    const dd = daysFromToday(w.date); if (dd < -90 || dd > 15) return;
    const hour = dd === 0 ? new Date().getHours() : 18;
    try {
      const x = await fetchWeather(loc.lat, loc.lon, w.date, hour); x.place = loc.name;
      const w2 = workouts.find(y => y.id === id); if (!w2) return; w2.weather = x; persistW();
      if (S.view === 'detail' && S.detailId === id) render();
    } catch (e) { /* sin conexión: se puede añadir luego */ }
  }
  async function addWeatherToComp(c) {
    if (!c.place) return; const dd = daysFromToday(c.date); if (dd < -90 || dd > 15) return;
    try {
      const g = await geocode(c.place); if (!g) return;
      const x = await fetchWeather(g.lat, g.lon, c.date, 18); x.place = g.name;
      const c2 = comps.find(y => y.id === c.id); if (!c2) return; c2.weather = x; save(LS_COMP, comps); render();
    } catch (e) { }
  }

  // ---------- competiciones ----------
  const PRIOS = { A: 'A · objetivo', B: 'B · importante', C: 'C · preparación' };
  function nextComp() { return comps.filter(c => daysFromToday(c.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0] || null; }
  function countdownTxt(c) {
    const d = daysFromToday(c.date);
    if (d === 0) return '¡Es hoy!';
    if (d === 1) return 'Mañana';
    return `Faltan ${d} días` + (d >= 7 ? ` (${Math.floor(d / 7)} sem${d % 7 ? ' y ' + (d % 7) + ' d' : ''})` : '');
  }
  function compCountdownHtml(compact) {
    const c = nextComp(); if (!c) return '';
    const d = daysFromToday(c.date); if (compact && d > 60) return '';
    const taper = d <= 14;
    return `<button class="opt" data-act="compopen" data-id="${c.id}" style="border-color:var(--acc)"><div class="row" style="justify-content:space-between"><b style="font-size:16px">${ic('flag')} ${esc(c.name || 'Competición')}</b><span class="pill acc">${esc(c.priority || 'B')}</span></div>
      <div class="small">${fmtDate(c.date, true)}${c.place ? ' · ' + esc(c.place) : ''}</div>
      <div style="font-weight:800;font-size:18px;margin-top:4px">${countdownTxt(c)}</div>
      ${taper ? `<div class="small" style="color:var(--acc2);margin-top:4px">Puesta a punto: menos volumen, mantener la intensidad, dormir bien.</div>` : ''}
      ${c.weather && d <= 15 ? `<div class="small muted" style="margin-top:4px">Previsión: ${weatherLine(c.weather)}</div>` : ''}</button>`;
  }
  function compsHtml() {
    const up = comps.filter(c => daysFromToday(c.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
    const past = comps.filter(c => daysFromToday(c.date) < 0).sort((a, b) => b.date.localeCompare(a.date));
    let h = `<h2 style="margin-top:22px">Competiciones</h2>`;
    if (up.length) h += compCountdownHtml(false);
    up.slice(1).forEach(c => { h += `<button class="wo" data-act="compopen" data-id="${c.id}"><div class="d">${fmtDate(c.date, true)} · ${countdownTxt(c)}</div><div class="g">${esc(c.name || 'Competición')} <span class="pill">${esc(c.priority || 'B')}</span></div><div class="s">${esc(c.place || '')}${(c.events || []).length ? ' · ' + esc(c.events.map(e => e.prueba).filter(Boolean).join(', ')) : ''}</div></button>`; });
    past.forEach(c => {
      const f = formState(c.date); const wk = weekTagInfo(weekStart(c.date)); const l7 = loadIn(1, 7, c.date);
      const res = (c.events || []).filter(e => e.prueba).map(e => `<div><b>${esc(e.prueba)}</b>: ${e.resultado ? '<b>' + esc(e.resultado) + '</b>' : '—'}${e.objetivo ? ' <span class="muted">(obj. ' + esc(e.objetivo) + ')</span>' : ''}${e.puesto ? ' · ' + esc(e.puesto) : ''}${e.viento ? ' · viento ' + esc(e.viento) : ''}</div>`).join('');
      h += `<button class="wo" data-act="compopen" data-id="${c.id}"><div class="d">${fmtDate(c.date, true)}${c.place ? ' · ' + esc(c.place) : ''}${c.venue === 'cubierta' ? ' · pista cubierta' : ''}</div><div class="g">${esc(c.name || 'Competición')} <span class="pill">${esc(c.priority || 'B')}</span></div><div class="s">${res || 'Sin resultados apuntados'}
        <div class="tiny" style="margin-top:6px;color:var(--info)">Llegabas: ${f.enough ? 'forma ' + f.total : 'forma sin datos'}${wk ? ' · semana ' + TAGS[wk.tag] : ''} · carga 7 días ${l7 || '—'}${c.weather ? ' · ' + esc(weatherShort(c.weather)) : ''}</div></div></button>`;
    });
    h += `<button class="btn block" data-act="compnew">+ Añadir competición</button>`;
    return h;
  }
  function renderComp() {
    const c = S.compDraft;
    $title.innerHTML = (c.id && comps.some(x => x.id === c.id) ? 'Competición' : 'Nueva competición') + '<small>' + (c.date ? fmtDate(c.date, true) : '') + '</small>';
    $hdr.innerHTML = '<button class="hdrbtn" data-act="compback">‹ Volver</button>';
    const past = c.date && daysFromToday(c.date) < 0;
    let h = `<div class="card"><b>Rellenar desde la web de la federación</b>
      <p class="small muted" style="margin:4px 0 8px">Pega el enlace oficial de la competición y, si quieres, tus pruebas para que solo apunte esas.</p>
      <input class="field" id="cf-link" type="url" inputmode="url" value="${esc(c.link || '')}" placeholder="https://… (RFEA, federación autonómica…)" style="margin-bottom:8px">
      <input class="field" id="cf-mine" value="${esc(c.mine || '')}" placeholder="Mis pruebas (ej. 800, 400) · opcional" style="margin-bottom:10px">
      ${settings.apiKey ? `<button class="btn pri block" data-act="cfauto" ${S.cfBusy ? 'disabled' : ''}>${S.cfBusy ? ic('clock') + ' Leyendo la página…' : 'Rellenar automáticamente'}</button><div class="tiny muted" style="margin-top:6px">Usa tu clave de Claude (unos céntimos por competición).</div>`
        : `<button class="btn block" data-act="cfcopy">${ic('copy')} Copiar petición para Claude</button>
      <p class="tiny muted" style="margin:6px 0 8px">Pégala en la app de Claude (tu plan, sin coste extra). Claude abre la página y te devuelve los datos: cópialos y pégalos aquí.</p>
      <textarea class="field" id="cf-paste" style="min-height:70px" placeholder="Pega aquí la respuesta de Claude">${esc(S.cfPaste || '')}</textarea>
      <button class="btn pri block" data-act="cfpaste" style="margin-top:8px">Rellenar con la respuesta</button>`}
    </div><div class="card">
      <label class="small muted">Nombre</label><input class="field" id="cf-name" value="${esc(c.name)}" placeholder="Campeonato de Andalucía Sub-23" style="margin:4px 0 10px">
      <label class="small muted">Lugar</label><input class="field" id="cf-place" value="${esc(c.place)}" placeholder="Estadio de la Cartuja, Sevilla" style="margin:4px 0 10px">
      <div class="row"><div class="grow"><label class="small muted">Fecha</label><input class="field" type="date" id="cf-date" value="${esc(c.date)}" style="margin-top:4px"></div>
      <div class="grow"><label class="small muted">Pista</label><select class="field" id="cf-venue" style="margin-top:4px"><option value="aire" ${c.venue !== 'cubierta' ? 'selected' : ''}>Aire libre</option><option value="cubierta" ${c.venue === 'cubierta' ? 'selected' : ''}>Cubierta</option></select></div></div>
      <label class="small muted" style="display:block;margin-top:10px">Prioridad</label><div class="chips" style="margin-top:4px">${Object.keys(PRIOS).map(p => `<button class="chip ${c.priority === p ? 'on' : ''}" data-act="cprio" data-v="${p}">${PRIOS[p]}</button>`).join('')}</div></div>`;
    h += `<div class="card"><b>Pruebas</b>`;
    (c.events || []).forEach((e, i) => {
      h += `<div style="border-top:1px solid var(--line);margin-top:10px;padding-top:10px">
        <div class="row"><div class="grow"><label class="tiny muted">Prueba</label><input class="field" data-cev="${i}" data-f="prueba" value="${esc(e.prueba)}" placeholder="800"></div>
        <div class="grow"><label class="tiny muted">Objetivo</label><input class="field" inputmode="decimal" data-cev="${i}" data-f="objetivo" value="${esc(e.objetivo)}" placeholder="2:05"></div>
        <div style="width:96px"><label class="tiny muted">Hora</label><input class="field" type="time" data-cev="${i}" data-f="hora" value="${esc(e.hora || '')}"></div></div>
        ${past || e.resultado ? `<div class="row" style="margin-top:6px"><div class="grow"><label class="tiny muted">Resultado</label><input class="field" inputmode="decimal" data-cev="${i}" data-f="resultado" value="${esc(e.resultado)}" placeholder="2:04.5"></div>
        <div class="grow"><label class="tiny muted">Puesto / ronda</label><input class="field" data-cev="${i}" data-f="puesto" value="${esc(e.puesto)}" placeholder="3º final"></div></div>
        <div class="row" style="margin-top:6px"><div class="grow"><label class="tiny muted">Viento (m/s, si aplica)</label><input class="field" inputmode="decimal" data-cev="${i}" data-f="viento" value="${esc(e.viento)}" placeholder="+1,2"></div>
        <button class="ib del" data-act="cevdel" data-i="${i}" style="margin-top:16px">${ICON.trash}</button></div>` : `<button class="addrep" style="color:var(--bad)" data-act="cevdel" data-i="${i}">Quitar prueba</button>`}</div>`;
    });
    h += `<button class="addrep" data-act="cevadd">+ Añadir prueba</button>${!past ? '<div class="tiny muted">Después de la competición vuelve aquí para apuntar resultado, puesto y viento.</div>' : ''}</div>`;
    h += `<div class="card"><label class="small muted">Notas / sensaciones / táctica</label><textarea class="field" id="cf-notes" style="min-height:80px;margin-top:4px" placeholder="Calentamiento, cómo fue la carrera, qué mejorar…">${esc(c.notes)}</textarea></div>`;
    if (c.weather) h += `<div class="card small">${weatherLine(c.weather)}</div>`;
    h += `<button class="btn pri block" data-act="compsave">Guardar competición</button>`;
    if (comps.some(x => x.id === c.id) && c.date && daysFromToday(c.date) >= 0) h += `<button class="btn block" data-act="cmopen" style="margin-top:8px">${ic('flag')} Ver modo competición</button>`;
    if (comps.some(x => x.id === c.id)) h += `<button class="btn ghost block" data-act="compdel" style="margin-top:8px;color:var(--bad)">Borrar competición</button>`;
    $app.innerHTML = h;
  }
  function saveComp() {
    const c = S.compDraft;
    if (!c.date) { toast('Pon la fecha'); return; }
    c.events = (c.events || []).filter(e => e.prueba || e.resultado);
    const old = comps.find(x => x.id === c.id); if (old && old.checklist && !c.checklist) c.checklist = old.checklist;
    const i = comps.findIndex(x => x.id === c.id);
    if (i >= 0) comps[i] = c; else comps.push(c);
    save(LS_COMP, comps);
    // ¿nueva marca personal?
    c.events.forEach(e => {
      const dist = parseInt(e.prueba, 10); if (!dist || !e.resultado) return;
      const sec = parseTime(String(e.resultado).replace(/(\d+),(\d{2}),(\d+)/, '$1:$2.$3'), dist); if (!sec) return;
      const pb = pbs.filter(p => p.dist === dist).sort((a, b) => a.time - b.time)[0];
      if (!pb || sec < pb.time) {
        if (confirm(`¡Enhorabuena! ${e.resultado} en ${dist} m ${pb ? 'mejora tu marca (' + fmtT(pb.time).replace('.', ',') + ')' : 'es tu primera marca apuntada en esa distancia'}. ¿Guardarla en Mis marcas?`)) {
          if (pb) Object.assign(pb, { time: sec, date: c.date }); else pbs.push({ id: uid(), dist, time: sec, date: c.date });
          save(LS_PB, pbs); setTimeout(celebrate, 300);
        }
      }
    });
    S.view = 'progress'; S.compDraft = null; render(); window.scrollTo(0, 0); toast('Competición guardada');
    addWeatherToComp(c);
  }

  // ---------- informe para el entrenador ----------
  function reportRange(kind) {
    const t = todayISO();
    if (kind === '4w') return [addDays(weekStart(t), -21), t, 'Últimas 4 semanas'];
    if (kind === 'month') { const d = parseISO(t); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), t, 'Este mes']; }
    if (kind === 'pmonth') { const d = parseISO(t); return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), iso(new Date(d.getFullYear(), d.getMonth(), 0)), 'Mes anterior']; }
    const cs = cyclesList(); const c = kind === 'pcycle' ? cs[1] : cs[0];
    if (!c) return [addDays(weekStart(t), -21), t, 'Últimas 4 semanas'];
    return [c.weeks[0].k, addDays(c.weeks[c.weeks.length - 1].k, 6), kind === 'pcycle' ? 'Ciclo anterior' : 'Ciclo actual'];
  }
  function renderReport() {
    const kind = S.repKind || 'cycle';
    const [a, b, label] = reportRange(kind);
    $title.innerHTML = 'Informe<small>' + label + '</small>';
    $hdr.innerHTML = '<button class="hdrbtn" data-act="back-hist">‹ Volver</button>';
    const ws = workouts.filter(w => w.date >= a && w.date <= b).sort((x, y) => x.date.localeCompare(y.date));
    let h = `<div class="chips noprint">${[['cycle', 'Ciclo actual'], ['pcycle', 'Ciclo anterior'], ['4w', '4 semanas'], ['month', 'Este mes'], ['pmonth', 'Mes anterior']].map(([k, l]) => `<button class="chip ${kind === k ? 'on' : ''}" data-act="repkind" data-k="${k}">${l}</button>`).join('')}</div>`;
    h += `<div class="card"><b style="font-size:18px">Informe de entrenamiento</b><div class="small muted">${label}: ${fmtDate(a, true)} – ${fmtDate(b, true)}</div>`;
    const runs = ws.filter(w => !isGymW(w)), gyms = ws.filter(isGymW);
    const km = runs.reduce((x, w) => x + meters(w), 0), load = ws.reduce((x, w) => x + sessionLoad(w), 0);
    const rp = ws.filter(w => w.rpe); const rpe = rp.length ? rp.reduce((x, w) => x + w.rpe, 0) / rp.length : null;
    h += `<div class="stat"><div><b>${ws.length}</b><span>sesiones (${gyms.length} gym)</span></div><div><b>${(km / 1000).toFixed(1).replace('.', ',')} km</b><span>de series</span></div><div><b>${load || '—'}</b><span>carga total</span></div><div><b>${rpe ? rpe.toFixed(1).replace('.', ',') : '—'}</b><span>RPE medio</span></div></div>`;
    const f = formState(b < todayISO() ? b : todayISO());
    if (f.enough) h += `<div class="small" style="margin-top:6px">Estado de forma: <b>${f.total}</b>/100 · ${esc(f.parts[0].txt)}</div>`;
    h += `</div>`;
    // semanas
    let wk = weekStart(a); h += `<div class="card"><b>Semanas</b><table class="tbl" style="margin-top:6px;font-size:13px"><tr class="muted tiny"><td>Semana</td><td class="r">Ses.</td><td class="r">km</td><td class="r">Carga</td><td class="r">RPE</td><td class="r">Eq. 800</td></tr>`;
    while (wk <= b) { const st = weekStats(wk); const ti = weekTagInfo(wk); h += `<tr><td>${weekLabel(wk)}${ti ? '<div class="tiny muted">' + TAGS[ti.tag] + '</div>' : ''}</td><td class="r">${st.n || '—'}</td><td class="r">${st.meters ? (st.meters / 1000).toFixed(1).replace('.', ',') : '—'}</td><td class="r">${st.load || '—'}</td><td class="r">${st.rpe ? st.rpe.toFixed(1).replace('.', ',') : '—'}</td><td class="r">${st.eq ? fmtT(Math.round(st.eq * 10) / 10).replace('.', ',') : '—'}</td></tr>`; wk = addDays(wk, 7); }
    h += `</table></div>`;
    // sesiones
    h += `<div class="card"><b>Sesiones</b>`;
    ws.forEach(w => {
      const s = shareText(w).split('\n').slice(1).join('\n').trim();
      h += `<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:8px;break-inside:avoid"><div class="small"><b>${fmtDate(w.date)}</b> · ${esc(shortTitle(w.group))}${w.rpe ? ' · RPE ' + w.rpe : ''}${(w.pains || []).length ? ' · ' + ic('band') + ' ' + esc(w.pains.join(', ')) : ''}${w.weather ? ' · ' + esc(weatherShort(w.weather)) : ''}</div><div class="tiny" style="white-space:pre-line">${esc(s || (w.type === 'free' ? w.raw : ''))}</div></div>`;
    });
    h += `</div>`;
    const cs = comps.filter(c => c.date >= a && c.date <= b);
    if (cs.length) h += `<div class="card"><b>Competiciones</b>${cs.map(c => `<div class="small" style="margin-top:6px"><b>${esc(c.name)}</b> (${fmtDate(c.date)}): ${esc((c.events || []).map(e => e.prueba + ' ' + (e.resultado || '')).join(', '))}</div>`).join('')}</div>`;
    if (pbs.length) h += `<div class="card"><b>Marcas personales</b><div class="small">${pbs.slice().sort((x, y) => x.dist - y.dist).map(p => p.dist + ' m: ' + fmtT(p.time).replace('.', ',')).join(' · ')}</div></div>`;
    const pc = {}; ws.forEach(w => (w.pains || []).forEach(z => { pc[z] = (pc[z] || 0) + 1; }));
    if (Object.keys(pc).length) h += `<div class="card"><b>Molestias</b><div class="small">${Object.keys(pc).map(z => z + ' (' + pc[z] + ')').join(' · ')}</div></div>`;
    h += `<div class="row noprint"><button class="btn pri grow" data-act="repprint">${ic('doc')} Guardar PDF</button><button class="btn grow" data-act="repshare">Compartir texto</button></div>
      <p class="tiny muted noprint">"Guardar PDF" abre la hoja de impresión del iPhone: pulsa Compartir (arriba) → Guardar en Archivos o envíalo por WhatsApp.</p>`;
    $app.innerHTML = h;
  }
  function reportText() {
    const [a, b, label] = reportRange(S.repKind || 'cycle');
    const ws = workouts.filter(w => w.date >= a && w.date <= b).sort((x, y) => x.date.localeCompare(y.date));
    let t = `INFORME · ${label} (${fmtDate(a)} – ${fmtDate(b)})\n`;
    ws.forEach(w => { t += '\n' + shareText(w).trim() + '\n'; });
    return t;
  }

  // ---------- gráficos (Progreso) ----------
  function chartsHtml() {
    const now = weekStart(todayISO());
    const weeks = []; for (let i = 11; i >= 0; i--) weeks.push(addDays(now, -7 * i));
    const data = weeks.map(k => ({ k, load: weekStats(k).load, tag: (weekTagInfo(k) || {}).tag }));
    if (!data.some(d => d.load)) return '';
    const W = 340, H = 150, pl = 28, pb = 22, pt = 14, bw = (W - pl - 6) / 12;
    const mx = Math.max(...data.map(d => d.load)) || 1;
    const nice = Math.ceil(mx / 500) * 500 || 500;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Carga semanal de las últimas 12 semanas">`;
    [0, .5, 1].forEach(f => { const y = pt + (H - pt - pb) * (1 - f); s += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" class="gl"/><text x="${pl - 4}" y="${y + 3}" class="ax" text-anchor="end">${Math.round(nice * f)}</text>`; });
    data.forEach((d, i) => {
      const h = (H - pt - pb) * d.load / nice; const x = pl + 4 + i * bw; const y = H - pb - h;
      const cls = d.tag === 'D' ? 'b-d' : d.tag ? 'b-c' : 'b-n';
      s += `<rect x="${x}" y="${y}" width="${bw - 6}" height="${Math.max(h, d.load ? 2 : 0)}" rx="5" class="${cls}${d.k === now ? ' b-now' : ''}"/>`;
      if (i % 2 === 1 || d.k === now) s += `<text x="${x + (bw - 6) / 2}" y="${H - 6}" class="ax" text-anchor="middle">${d.k === now ? 'hoy' : 'S' + isoWeekNum(d.k)}</text>`;
    });
    s += '</svg>';
    let h = `<h2 style="margin-top:22px">Gráficos</h2><div class="card"><div class="row" style="justify-content:space-between"><b>Carga semanal</b><span class="tiny muted">min × RPE</span></div>${s}
      <div class="legend"><span><i class="b-c"></i>Carga</span><span><i class="b-d"></i>Descarga</span><span><i class="b-n"></i>Sin marcar</span></div></div>`;
    // línea del estado de forma
    const pts = weeks.map(k => { const end = addDays(k, 6) < todayISO() ? addDays(k, 6) : todayISO(); const f = formState(end); return f.enough ? { k, v: f.total } : null; });
    const val = pts.filter(Boolean);
    if (val.length >= 2) {
      const y = v => pt + (H - pt - pb) * (1 - v / 100);
      const xs = i => pl + 4 + i * bw + (bw - 6) / 2;
      let l = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Estado de forma en las últimas 12 semanas">`;
      [0, 50, 100].forEach(v => { l += `<line x1="${pl}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="gl${v === 50 ? ' gl50' : ''}"/><text x="${pl - 4}" y="${y(v) + 3}" class="ax" text-anchor="end">${v}</text>`; });
      const path = pts.map((p, i) => p ? [xs(i), y(p.v)] : null).filter(Boolean);
      l += `<polyline points="${path.map(p => p.join(',')).join(' ')}" class="ln"/>`;
      path.forEach((p, i) => { l += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === path.length - 1 ? 4.5 : 3}" class="dt${i === path.length - 1 ? ' dt-last' : ''}"/>`; });
      const last = val[val.length - 1];
      l += `<text x="${path[path.length - 1][0]}" y="${path[path.length - 1][1] - 9}" class="ax lbl" text-anchor="middle">${last.v}</text>`;
      pts.forEach((p, i) => { if (i % 2 === 1) l += `<text x="${xs(i)}" y="${H - 6}" class="ax" text-anchor="middle">S${isoWeekNum(weeks[i])}</text>`; });
      l += '</svg>';
      h += `<div class="card"><div class="row" style="justify-content:space-between"><b>Estado de forma</b><span class="tiny muted">50 = igual que antes</span></div>${l}</div>`;
    }
    return h;
  }

  // ---------- modo competición ----------
  const DEFAULT_WARMUP = [[75, 'Llegar, confirmar inscripción y recoger dorsal'], [50, 'Trote suave 10-12 min'], [38, 'Movilidad y técnica de carrera'], [28, 'Progresivos 3-4 × 80 m'], [20, 'Cámara de llamadas (confirma la hora exacta)'], [10, 'Últimos cambios de ritmo y salidas cortas'], [0, '¡A competir!']];
  const DEFAULT_CHECK = ['Clavos y llave', 'Dorsal e imperdibles', 'Licencia / DNI', 'Zapatillas de calentar', 'Ropa de abrigo', 'Agua y algo de comer', 'Cinta o rodillo', 'Auriculares'];
  function warmupPlan() { return settings.warmup || DEFAULT_WARMUP; }
  function todaysComp() { return comps.find(c => c.date === todayISO()) || null; }
  function hm(d) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function eventDate(c, e) { if (!e.hora || !/^\d{1,2}:\d{2}$/.test(e.hora)) return null; const [h, m] = e.hora.split(':').map(Number); const d = parseISO(c.date); d.setHours(h, m, 0, 0); return d; }
  function untilTxt(ms) { const m = Math.round(ms / 60000); if (m <= 0) return 'ahora'; if (m < 60) return 'en ' + m + ' min'; return 'en ' + Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); }
  function renderCompMode(c) {
    const now = new Date();
    $title.innerHTML = `<span class="ttl">${esc(c.name || 'Competición')}</span><small>Modo competición${c.place ? ' · ' + esc(c.place) : ''}</small>`;
    $hdr.innerHTML = `<button class="hdrbtn" data-act="cmexit">Salir</button>`;
    const evs = (c.events || []).filter(e => e.prueba).map(e => ({ e, d: eventDate(c, e) }));
    const next = evs.filter(x => x.d && x.d > new Date(now.getTime() - 15 * 60000)).sort((a, b) => a.d - b.d)[0];
    let h = '';
    if (next) {
      h += `<div class="card cm-hero"><div class="tiny muted">Próxima prueba</div><div class="cm-ev">${esc(next.e.prueba)}</div>
        <div class="cm-time">${esc(next.e.hora)} <span>${untilTxt(next.d - now)}</span></div>${next.e.objetivo ? `<div class="small">Objetivo: <b>${esc(next.e.objetivo)}</b></div>` : ''}</div>`;
      const plan = warmupPlan();
      h += `<div class="card"><div class="row" style="justify-content:space-between"><b>Calentamiento</b><button class="addrep" data-act="cmwarm" style="padding:0">${ic('pen')} Editar</button></div><div class="tl">`;
      plan.forEach(([mins, txt], i) => {
        const t = new Date(next.d.getTime() - mins * 60000); const tNext = i + 1 < plan.length ? new Date(next.d.getTime() - plan[i + 1][0] * 60000) : new Date(next.d.getTime() + 10 * 60000);
        const st = now >= tNext ? 'past' : now >= t ? 'now' : '';
        h += `<div class="tl-row ${st}"><span class="tl-t">${hm(t)}</span><span class="tl-dot"></span><span class="tl-x">${esc(txt)}</span></div>`;
      });
      h += `</div><p class="tiny muted" style="margin:8px 0 0">Horas calculadas hacia atrás desde las ${esc(next.e.hora)}. Ajusta el plan a lo que te diga tu entrenador.</p></div>`;
    } else {
      h += `<div class="card"><b>Hoy compites</b><p class="small muted" style="margin:4px 0 8px">Pon la hora de tus pruebas para tener la cuenta atrás y el plan de calentamiento.</p><button class="btn block" data-act="compopen" data-id="${c.id}">Añadir horas</button></div>`;
    }
    if (evs.length > 1 || (evs.length && !next)) h += `<div class="card"><b>Pruebas de hoy</b>${evs.map(x => `<div class="row small" style="justify-content:space-between;margin-top:8px"><span><b>${esc(x.e.prueba)}</b>${x.e.objetivo ? ' · obj. ' + esc(x.e.objetivo) : ''}</span><span class="muted">${esc(x.e.hora || '—')}</span></div>`).join('')}</div>`;
    const cl = c.checklist || DEFAULT_CHECK.map(t => ({ t, done: false }));
    const dn = cl.filter(x => x.done).length;
    h += `<div class="card"><div class="row" style="justify-content:space-between"><b>En la mochila</b><span class="small muted">${dn}/${cl.length}</span></div><div class="glist">${cl.map((x, i) => `<button class="grow-row cl ${x.done ? 'done' : ''}" data-act="cmcheck" data-i="${i}"><span class="gchk">${x.done ? ic('check') : ''}</span><span class="greps" style="font-size:16px;font-weight:600">${esc(x.t)}</span></button>`).join('')}</div>
      <button class="addrep" data-act="cmadd">+ Añadir cosa</button></div>`;
    if (c.weather) h += `<div class="card small">${weatherLine(c.weather)}</div>`;
    if (c.notes) h += `<div class="card small"><div class="tiny muted">Notas</div>${esc(c.notes)}</div>`;
    h += `<button class="btn pri block" data-act="compopen" data-id="${c.id}">Apuntar resultados</button>`;
    $app.innerHTML = h;
  }
  setInterval(() => { if (S.view === 'input' && draft.stage === 'paste' && todaysComp() && !S.skipCompMode && !document.activeElement.matches('input,textarea')) render(); }, 30000);

  // ---------- rellenar competición desde un enlace ----------
  function compPrompt(link, mine) {
    return `Abre esta página oficial de una competición de atletismo: ${link}\n\nExtrae el nombre de la competición, la fecha, el lugar (instalación y ciudad), si es en pista cubierta o al aire libre, y las pruebas con su hora${mine ? `. Devuelve SOLO estas pruebas del atleta: ${mine}` : ''}.\n\nResponde ÚNICAMENTE con este formato, sin nada más:\nNOMBRE: ...\nFECHA: AAAA-MM-DD\nLUGAR: ...\nPISTA: cubierta o aire libre\nPRUEBA: <prueba> | <HH:MM> | <categoría o ronda>\n\nUna línea PRUEBA por cada prueba. Si un dato no aparece en la página, déjalo vacío.`;
  }
  function parseCompText(t) {
    const out = { events: [] };
    String(t || '').split('\n').forEach(line => {
      const m = line.replace(/[*_`]/g, '').match(/^\s*(?:[-•]\s*)?(NOMBRE|FECHA|LUGAR|PISTA|PRUEBA)\s*:\s*(.*)$/i); if (!m) return;
      const k = m[1].toUpperCase(), v = m[2].trim();
      if (!v) return;
      if (k === 'NOMBRE') out.name = v;
      if (k === 'LUGAR') out.place = v;
      if (k === 'PISTA') out.venue = /cubierta/i.test(v) ? 'cubierta' : 'aire';
      if (k === 'FECHA') { let d = v.match(/(\d{4})-(\d{2})-(\d{2})/); if (d) out.date = d[0]; else if ((d = v.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/))) out.date = d[3] + '-' + d[2].padStart(2, '0') + '-' + d[1].padStart(2, '0'); }
      if (k === 'PRUEBA') {
        const [p, hr, extra] = v.split('|').map(x => (x || '').trim());
        const hh = (hr || '').replace('.', ':').replace(/h$/i, '').match(/(\d{1,2}):(\d{2})/);
        out.events.push({ prueba: p + (extra ? ' (' + extra + ')' : ''), hora: hh ? hh[1].padStart(2, '0') + ':' + hh[2] : '', objetivo: '', resultado: '', puesto: '', viento: '' });
      }
    });
    return out;
  }
  function applyCompData(d) {
    const c = S.compDraft; let n = 0;
    ['name', 'place', 'date', 'venue'].forEach(k => { if (d[k]) { c[k] = d[k]; n++; } });
    if (d.events.length) {
      const keep = (c.events || []).filter(e => e.prueba || e.objetivo);
      d.events.forEach(e => { const ex = keep.find(x => x.prueba && parseInt(x.prueba, 10) === parseInt(e.prueba, 10)); if (ex) { if (!ex.hora) ex.hora = e.hora; } else keep.push(e); });
      c.events = keep; n += d.events.length;
    }
    return n;
  }
  async function autofillComp() {
    const c = S.compDraft; if (!c.link) { toast('Pega primero el enlace'); return; }
    S.cfBusy = true; render();
    try {
      const mod = await import('./vendor/anthropic-sdk-1.7.0.mjs');
      const client = new mod.default({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
      const messages = [{ role: 'user', content: compPrompt(c.link, c.mine) }];
      let resp;
      for (let i = 0; i < 4; i++) {
        resp = await client.beta.messages.create({
          model: AI_MODEL, max_tokens: 4000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
          output_config: { effort: 'low' }, tools: [{ type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 4 }], messages
        });
        if (resp.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: resp.content });
      }
      if (resp.stop_reason === 'refusal') throw new Error('refusal');
      if (resp.stop_reason === 'max_tokens') throw new Error('cortado');
      const text = resp.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
      const n = applyCompData(parseCompText(text));
      toast(n ? 'Datos rellenados: revísalos' : 'No encontré datos en esa página');
    } catch (err) { toast(ocrError(err)); }
    S.cfBusy = false; render();
  }

  // ---------- animaciones ----------
  const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function celebrate() {
    if (REDUCED) return;
    const cv = document.createElement('canvas'); cv.className = 'confetti'; const dpr = window.devicePixelRatio || 1;
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const cols = ['#5ac8fa', '#0a84ff', '#64d2ff', '#ffffff', '#30d158', '#bfe3ff'];
    const ps = Array.from({ length: 130 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .35, vx: (Math.random() - .5) * 11, vy: -Math.random() * 11 - 4, r: Math.random() * 6 + 3, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
    const t0 = performance.now();
    (function f(t) {
      const k = (t - t0) / 1800; ctx.clearRect(0, 0, innerWidth, innerHeight);
      ps.forEach(p => { p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
      if (k < 1) requestAnimationFrame(f); else cv.remove();
    })(t0);
    if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
  }
  function popKey(k) { S.pop = k; setTimeout(() => { if (S.pop === k) S.pop = null; }, 700); }

  // ---------- temporizador de descanso ----------
  // Lee el descanso que escribió el entrenador: 2' · 1'30" · 90" · 90 s · 3 min · 1:30. Si no hay tiempo («andando»), nada.
  function restSec(txt) {
    const t = String(txt || '').toLowerCase().replace(/,/g, '.');
    let m = t.match(/(\d+):(\d{1,2})/); if (m) return +m[1] * 60 + +m[2];
    m = t.match(/(\d+(?:\.\d+)?)\s*(?:'(?!')|’|min)\s*(?:(\d+)\s*(?:"|''|”|s\b|seg)?)?/); if (m) return Math.round(+m[1] * 60) + (m[2] ? +m[2] : 0);
    m = t.match(/(\d+)\s*(?:"|''|”|s\b|seg)/); if (m) return +m[1];
    return null;
  }
  const R = { el: null, end: 0, total: 0, tick: null, ac: null };
  // Mientras corre el descanso la pantalla no se apaga. El sistema suelta el bloqueo al cambiar de app: se pide otra vez al volver.
  let wake = null, wakeAsk = false;
  async function keepAwake() {
    if (!R.tick || wake || wakeAsk || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    wakeAsk = true;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (!R.tick) l.release(); // el descanso acabó mientras se pedía
      else { wake = l; l.addEventListener('release', () => { if (wake === l) wake = null; }); }
    } catch (e) {} finally { wakeAsk = false; }
  }
  function letSleep() { const l = wake; wake = null; if (l) l.release().catch(() => {}); }
  document.addEventListener('visibilitychange', keepAwake);
  function restUI() {
    if (R.el) return R.el;
    const el = document.createElement('div'); el.className = 'restpill'; el.setAttribute('role', 'timer'); el.setAttribute('aria-live', 'off');
    el.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="18"/><circle class="arc" cx="22" cy="22" r="18" pathLength="1"/></svg>
      <div class="rinfo"><small>Descanso</small><b class="rt">0:00</b></div>
      <button class="rbtn" data-r="+15" aria-label="Sumar 15 segundos">+15 s</button><button class="rbtn pri" data-r="skip">Saltar</button>`;
    el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; if (b.dataset.r === 'skip') stopRest(); else { R.end += 15000; R.total += 15; drawRest(); } });
    document.body.appendChild(el); R.el = el; return el;
  }
  function drawRest() {
    const left = Math.max(0, Math.ceil((R.end - Date.now()) / 1000));
    R.el.querySelector('.rt').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    R.el.querySelector('.arc').style.strokeDashoffset = String(1 - left / R.total);
    R.el.classList.toggle('last', left <= 5);
    if (left === 0) { stopRest(); beep(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); toast('¡A por la siguiente!'); }
  }
  function startRest(sec) {
    if (!sec || sec < 5 || sec > 1800) return;
    restUI(); R.total = sec; R.end = Date.now() + sec * 1000;
    try { R.ac = R.ac || new (window.AudioContext || window.webkitAudioContext)(); R.ac.resume && R.ac.resume(); } catch (e) {}
    clearInterval(R.tick); R.tick = setInterval(drawRest, 250); drawRest(); keepAwake();
    void R.el.offsetWidth; R.el.classList.add('on'); // fuerza el estilo inicial para que la entrada se anime
  }
  function stopRest() { clearInterval(R.tick); R.tick = null; letSleep(); if (R.el) R.el.classList.remove('on'); }
  function beep() {
    const ac = R.ac; if (!ac) return;
    try { [0, .18].forEach(d => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); const t = ac.currentTime + d; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .14); o.start(t); o.stop(t + .16); }); } catch (e) {}
  }
  // Solo en gimnasio: tras completar una serie, el descanso que puso el entrenador en sus notas
  // («descanso 2'», «rec 90"») o, si no puso ninguno, el elegido en Ajustes (90 s por defecto).
  function gymRestSec(w) {
    const txt = [...(w.notes || []), w.raw || ''].join('\n');
    const m = txt.match(/(?:descanso|descansar|recuperaci[oó]n|recu|rec\.?)\s*(?:de|entre series)?\s*:?\s*([^,;\n]{1,20})/i);
    return (m && restSec(m[1])) || settings.gymRest || 90;
  }
  function restAfterGym() {
    const w = draft.workout; if (settings.noRest || !w || w.type !== 'gym') return;
    const pr = progress(w); if (pr.tot && pr.done >= pr.tot) return;
    startRest(gymRestSec(w));
  }
  function checkComplete(before) {
    const w = draft.workout; if (!w) return;
    const pr = progress(w); if (pr.tot && pr.done === pr.tot && before < pr.tot) setTimeout(celebrate, 120);
  }

  // ---------- acciones ----------
  function getRep(el) { const p = +el.dataset.p, b = +el.dataset.b, r = +el.dataset.r; return { p, b, r, rep: draft.workout.parts[p].blocks[b].reps[r] }; }
  function focusNext(p, b, r) {
    const all = [...document.querySelectorAll('input.t:not([disabled])')];
    const cur = `in-${p}-${b}-${r}`;
    const ids = [...document.querySelectorAll('input.t')].map(x => x.id);
    const idx = ids.indexOf(cur);
    const next = all.find(x => ids.indexOf(x.id) > idx && !x.value);
    if (next) { next.focus(); next.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    else document.activeElement && document.activeElement.blur();
  }
  function lockRep(el) {
    const { p, b, r, rep } = getRep(el);
    if (rep.status === 'locked') { rep.status = 'pending'; persistDraft(); render(); setTimeout(() => { const i = document.getElementById(`in-${p}-${b}-${r}`); i && i.focus(); }, 30); return; }
    if (!rep.value.trim()) { toast('Escribe primero el ' + (rep.unit === 'm' ? 'resultado' : 'tiempo')); document.getElementById(`in-${p}-${b}-${r}`).focus(); return; }
    if (rep.unit !== 'm' && repSec(rep) == null) { toast('No entiendo ese tiempo. Ej: 52,4 · 1,02,5 · 2:45'); return; }
    const before = progress(draft.workout).done; rep.status = 'locked'; popKey(`${p}-${b}-${r}`); persistDraft(); render(); focusNext(p, b, r); checkComplete(before);
  }

  function onClick(e) {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    const W = draft.workout;
    switch (a) {
      case 'paste':
        if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(t => { draft.raw = t; persistDraft(); render(); }).catch(() => toast('Mantén pulsado el cuadro y elige Pegar'));
        else toast('Mantén pulsado el cuadro y elige Pegar');
        break;
      case 'analyze': {
        draft.raw = document.getElementById('raw').value;
        if (!draft.raw.trim()) { toast('Pega primero el entreno'); return; }
        if (GymParser.isGym(draft.raw)) {
          draft.parsed = { gym: GymParser.parseGym(draft.raw) };
          draft.workout = buildGymWorkout(draft.parsed.gym); draft.stage = 'form'; S.edit = false;
          persistDraft(); render(); window.scrollTo(0, 0); break;
        }
        draft.parsed = TrainParser.parseWorkout(draft.raw);
        const ps = draft.parsed.sections;
        if (ps.length === 1 && !(ps[0].variants || []).length && !(draft.parsed.common && (draft.parsed.common.parts.length || draft.parsed.common.notes.length))) { draft.workout = buildWorkout(0); draft.stage = 'form'; }
        else draft.stage = 'choose';
        persistDraft(); render(); window.scrollTo(0, 0); break;
      }
      case 'back-paste': draft.stage = 'paste'; persistDraft(); render(); break;
      case 'choose': try { settings.lastGroup = nk(shortTitle(draft.parsed.sections[+el.dataset.i].title)); save(LS_SET, settings); } catch (e) { }
        draft.workout = buildWorkout(+el.dataset.i, el.dataset.v === '' ? null : +el.dataset.v); draft.stage = 'form'; S.edit = false; persistDraft(); render(); window.scrollTo(0, 0); break;
      case 'expand': el.classList.toggle('clamp'); break;
      case 'toggle-edit': S.edit = !S.edit; render(); if (S.edit) toast('Modo edición activado'); break;
      case 'settings': S.view = 'settings'; render(); window.scrollTo(0, 0); break;
      case 'cmexit': if (S.view === 'cm') { S.view = 'progress'; } else { S.skipCompMode = true; try { localStorage.setItem('entrenos.cmskip', todayISO()); } catch (e) { } } render(); window.scrollTo(0, 0); break;
      case 'cmopen': { const c = S.compDraft; S.cmId = c.id; S.compDraft = null; S.view = 'cm'; render(); window.scrollTo(0, 0); break; }
      case 'cmcheck': case 'cmadd': {
        const c = S.view === 'cm' ? comps.find(x => x.id === S.cmId) : todaysComp(); if (!c) break;
        if (!c.checklist) c.checklist = DEFAULT_CHECK.map(t => ({ t, done: false }));
        if (a === 'cmcheck') { const it = c.checklist[+el.dataset.i]; it.done = !it.done; }
        else { const t = prompt('¿Qué más tienes que llevar?'); if (!t || !t.trim()) break; c.checklist.push({ t: t.trim(), done: false }); }
        save(LS_COMP, comps); render(); break;
      }
      case 'cmwarm': {
        const cur = warmupPlan().map(([m, t]) => m + ' ' + t).join('\n');
        const v = prompt('Plan de calentamiento: una línea por paso, con los minutos antes de la prueba delante (ej. "45 Trote suave"). Vacío para volver al de por defecto:', cur);
        if (v == null) break;
        if (!v.trim()) delete settings.warmup;
        else { const plan = v.split(/\n|;/).map(l => l.trim().match(/^(\d+)\s*(?:min|')?\s*[-:]?\s*(.+)$/)).filter(Boolean).map(m => [+m[1], m[2]]).sort((a, b) => b[0] - a[0]); if (plan.length) settings.warmup = plan; }
        save(LS_SET, settings); render(); break;
      }
      case 'cfcopy': if (!S.compDraft.link) { toast('Pega primero el enlace'); break; } copyText(compPrompt(S.compDraft.link, S.compDraft.mine), 'Petición copiada: pégala en Claude'); break;
      case 'cfpaste': { const t = (document.getElementById('cf-paste').value || ''); const n = applyCompData(parseCompText(t)); if (n) { S.cfPaste = ''; toast('Datos rellenados: revísalos'); render(); } else toast('No encuentro los datos. Pega la respuesta completa de Claude'); break; }
      case 'cfauto': autofillComp(); break;
      case 'repeatw': {
        const src = workouts.find(x => x.id === S.detailId); if (!src) break;
        if (draft.stage === 'form' && draft.workout && !confirm('Tienes un entreno sin guardar. ¿Reemplazarlo?')) break;
        draft = { stage: 'form', raw: src.raw, date: todayISO(), parsed: null, includeCommon: true, workout: resetWorkout(src), editingId: null };
        persistDraft(); S.view = 'input'; S.edit = false; render(); window.scrollTo(0, 0); toast('Entreno copiado con fecha de hoy'); break;
      }
      case 'report': S.view = 'report'; render(); window.scrollTo(0, 0); break;
      case 'repkind': S.repKind = el.dataset.k; render(); break;
      case 'repprint': window.print(); break;
      case 'repshare': { const t = reportText(); if (navigator.share) navigator.share({ text: t }).catch(() => {}); else copyText(t, 'Informe copiado'); break; }
      case 'compnew': S.compDraft = { id: uid(), name: '', place: '', date: '', venue: 'aire', priority: 'B', events: [{ prueba: '', objetivo: '', resultado: '', puesto: '', viento: '' }], notes: '' }; S.view = 'comp'; render(); window.scrollTo(0, 0); break;
      case 'compopen': S.compDraft = JSON.parse(JSON.stringify(comps.find(x => x.id === el.dataset.id))); S.view = 'comp'; render(); window.scrollTo(0, 0); break;
      case 'compback': S.view = 'progress'; S.compDraft = null; render(); break;
      case 'cprio': S.compDraft.priority = el.dataset.v; render(); break;
      case 'cevadd': S.compDraft.events.push({ prueba: '', objetivo: '', resultado: '', puesto: '', viento: '' }); render(); break;
      case 'cevdel': S.compDraft.events.splice(+el.dataset.i, 1); render(); break;
      case 'compsave': saveComp(); break;
      case 'compdel': if (confirm('¿Borrar esta competición?')) { comps = comps.filter(x => x.id !== S.compDraft.id); save(LS_COMP, comps); S.view = 'progress'; render(); } break;
      case 'wind': W.windFeel = W.windFeel === el.dataset.v ? '' : el.dataset.v; persistDraft(); render(); break;
      case 'addweather': { const w = workouts.find(x => x.id === S.detailId); if (w) { const dd = daysFromToday(w.date); if (dd < -90) toast('Solo hay datos de los últimos 3 meses'); else { toast('Buscando el clima…'); addWeatherToWorkout(w.id); } } break; }
      case 'setloc': {
        const q = (document.getElementById('loc-q').value || '').trim(); if (!q) break;
        geocode(q).then(g => { if (!g) { toast('No encuentro esa ciudad'); return; } settings.loc = g; save(LS_SET, settings); toast('Ubicación: ' + g.name); render(); }).catch(() => toast('Sin conexión'));
        break;
      }
      case 'geoloc':
        if (!navigator.geolocation) { toast('Tu móvil no da la ubicación'); break; }
        navigator.geolocation.getCurrentPosition(pos => { settings.loc = { lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3), name: 'Mi ubicación' }; save(LS_SET, settings); toast('Ubicación guardada'); render(); }, () => toast('No se pudo obtener la ubicación'), { timeout: 10000 });
        break;
      case 'delloc': delete settings.loc; save(LS_SET, settings); render(); break;
      case 'ptarget': if (setPartTarget(W.parts[+el.dataset.p])) { persistDraft(); render(); } break;
      case 'dur': W.dur = +el.dataset.v; persistDraft(); render(); break;
      case 'pain': {
        let z = el.dataset.z;
        if (!z) { z = prompt('¿Dónde? (ej. planta del pie, lumbar…)'); if (!z || !z.trim()) break; z = cap(z.trim()); }
        W.pains = W.pains || []; const ix = W.pains.indexOf(z); if (ix >= 0) W.pains.splice(ix, 1); else W.pains.push(z);
        persistDraft(); render(); break;
      }
      case 'pbadd': if (askPB(null)) render(); break;
      case 'pbedit': { const pb = pbs.find(x => x.id === el.dataset.id); if (pb && askPB(pb)) render(); break; }
      case 'pbdel': if (confirm('¿Borrar esta marca?')) { pbs = pbs.filter(x => x.id !== el.dataset.id); save(LS_PB, pbs); render(); } break;
      case 'restdur': settings.gymRest = +el.dataset.v; save(LS_SET, settings); render(); break;
      case 'restopt': settings.noRest = el.dataset.v === '1'; save(LS_SET, settings); if (settings.noRest) stopRest(); render(); break;
      case 'theme': settings.theme = el.dataset.v; S.themeOverride = null; save(LS_SET, settings); applyTheme(); render(); break;
      case 'qtheme': S.themeOverride = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light'; applyTheme(); render(); break;
      case 'wtag': S.tagWeek = S.tagWeek === el.dataset.k ? null : el.dataset.k; render(); break;
      case 'setwtag': { const k = el.dataset.k; if (el.dataset.t) weekTags[k] = el.dataset.t; else delete weekTags[k]; save(LS_WK, weekTags); delete weeksAuto[k]; save(LS_WKA, weeksAuto); S.tagWeek = null; render(); break; }
      case 'mic': toggleMic(); break;
      case 'copyclaude': copyText(CLAUDE_INSTR, 'Instrucciones copiadas: pégalas en Claude junto a la foto'); break;
      case 'quickrpe': draft.quickRpe = draft.quickRpe === +el.dataset.v ? null : +el.dataset.v; persistDraft(); render(); break;
      case 'quicksave': {
        const txt = (document.getElementById('quick').value || '').trim();
        if (!txt) { toast('Escribe qué hiciste'); break; }
        if (!draft.quickRpe) { toast('Elige el esfuerzo (RPE) del 1 al 10'); const el = document.querySelector('[data-act=quickrpe]'); if (el) el.parentNode.classList.add('need'); break; }
        const w = quickWorkout(txt, draft.quickRpe); w.id = uid(); w.savedAt = Date.now();
        workouts.push(w); persistW(); draft.quick = ''; draft.quickRpe = null; persistDraft();
        S.view = 'detail'; S.detailId = w.id; render(); window.scrollTo(0, 0); toast('Apuntado ✓ (puedes editarlo)'); addWeatherToWorkout(w.id); break;
      }
      case 'editdist': {
        const { p, rep } = getRep(el); const old = rep.label;
        const v = prompt('Distancia de esta serie (metros):', String(rep.dist || parseFloat(old) || ''));
        if (v == null) break;
        const n = parseFloat(String(v).replace(',', '.'));
        if (isNaN(n) || n <= 0) { toast('Escribe un número de metros'); break; }
        const apply = x => { x.label = x.label.replace(/^[\d.,]+/, '') === x.label ? String(n) : x.label.replace(/^[\d.,]+/, String(n)); if (x.unit !== 'm') x.dist = n; };
        const same = []; W.parts[p].blocks.forEach(bl => bl.reps.forEach(x => { if (x !== rep && x.label === old) same.push(x); }));
        apply(rep);
        if (same.length && confirm('¿Cambiar también las otras ' + same.length + ' series de ' + old + ' de "' + W.parts[p].title + '" a ' + n + ' m?')) same.forEach(apply);
        persistDraft(); render(); break;
      }
      case 'editrest': {
        const { rep } = getRep(el);
        const v = prompt("Descanso después de esta serie (ej. 2', 1'30\", andando). Déjalo vacío para quitarlo:", rep.rest || '');
        if (v == null) break; rep.rest = v.trim(); persistDraft(); render(); break;
      }
      case 'photo': photoClick(); break;
      case 'choose-gym': draft.workout = buildGymWorkout(draft.parsed.gym); draft.stage = 'form'; S.edit = false; persistDraft(); render(); window.scrollTo(0, 0); break;
      case 'as-run': draft.parsed = TrainParser.parseWorkout(draft.raw); draft.stage = 'choose'; persistDraft(); render(); break;
      case 'as-gym': draft.parsed = { gym: GymParser.parseGym(draft.raw) }; persistDraft(); render(); break;
      default: gymClick(a, el) || calcClick(a, el); break;
      case 'lock': lockRep(el); break;
      case 'task': { const { p, b, r: ri, rep } = getRep(el); const before = progress(W).done; rep.status = rep.status === 'locked' ? 'pending' : 'locked'; if (rep.status === 'locked') popKey(`${p}-${b}-${ri}`); persistDraft(); render(); checkComplete(before); break; }
      case 'skip': {
        const { rep } = getRep(el);
        rep.status = rep.status === 'skipped' ? 'pending' : 'skipped'; persistDraft(); render(); break;
      }
      case 'delrep': { const { p, b, r } = getRep(el); W.parts[p].blocks[b].reps.splice(r, 1); persistDraft(); render(); break; }
      case 'addrep': {
        const bl = W.parts[+el.dataset.p].blocks[+el.dataset.b];
        const last = bl.reps[bl.reps.length - 1];
        if (last && !last.rest && bl.reps.length > 1) last.rest = bl.reps[bl.reps.length - 2].rest;
        bl.reps.push(last ? Object.assign({}, last, { value: '', status: 'pending', optional: false, rest: '' }) : { dist: 100, label: '100', unit: 'time', rest: '', value: '', status: 'pending', optional: false });
        persistDraft(); render(); break;
      }
      case 'dupblk': {
        const part = W.parts[+el.dataset.p]; const bl = part.blocks[+el.dataset.b];
        const copy = JSON.parse(JSON.stringify(bl)); copy.reps.forEach(r => { r.value = ''; r.status = 'pending'; });
        part.blocks.splice(+el.dataset.b + 1, 0, copy); persistDraft(); render(); break;
      }
      case 'delblk': { W.parts[+el.dataset.p].blocks.splice(+el.dataset.b, 1); persistDraft(); render(); break; }
      case 'addblk': {
        const part = W.parts[+el.dataset.p]; const last = part.blocks[part.blocks.length - 1];
        const nb = last ? JSON.parse(JSON.stringify(last)) : { optional: false, restAfter: '', reps: [] };
        nb.optional = false; nb.reps.forEach(r => { r.value = ''; r.status = 'pending'; });
        part.blocks.push(nb); persistDraft(); render(); break;
      }
      case 'delpart': if (confirm('¿Quitar ' + W.parts[+el.dataset.p].title + '?')) { W.parts.splice(+el.dataset.p, 1); persistDraft(); render(); } break;
      case 'addpart': W.parts.push({ title: 'Dinámica ' + (W.parts.length + 1), text: '', blocks: [{ optional: false, restAfter: '', reps: [{ dist: 100, label: '100', unit: 'time', rest: '', value: '', status: 'pending', optional: false }] }] }); persistDraft(); render(); break;
      case 'rpe': W.rpe = W.rpe === +el.dataset.v ? null : +el.dataset.v; persistDraft(); render(); break;
      case 'savew': saveWorkout(); break;
      case 'discard': if (confirm('¿Descartar este entreno?')) { draft = newDraft(); S.edit = false; persistDraft(); render(); } break;
      case 'open': S.detailId = el.dataset.id; S.view = 'detail'; render(); window.scrollTo(0, 0); break;
      case 'back-hist': S.view = 'history'; render(); break;
      case 'delw': if (confirm('¿Borrar este entreno del historial?')) { workouts = workouts.filter(x => x.id !== S.detailId); persistW(); S.view = 'history'; render(); } break;
      case 'editw': {
        const w = workouts.find(x => x.id === S.detailId);
        if (draft.stage === 'form' && !draft.editingId && !confirm('Tienes un entreno sin guardar. ¿Reemplazarlo?')) return;
        draft = { stage: 'form', raw: w.raw, date: w.date, parsed: null, includeCommon: true, workout: JSON.parse(JSON.stringify(w)), editingId: w.id };
        persistDraft(); S.view = 'input'; render(); window.scrollTo(0, 0); break;
      }
      case 'share': {
        const w = workouts.find(x => x.id === S.detailId); const t = shareText(w);
        if (navigator.share) navigator.share({ text: t }).catch(() => {});
        else if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('Copiado: pégalo en WhatsApp'));
        break;
      }
      case 'shareimg': shareImage(workouts.find(x => x.id === S.detailId)); break;
      case 'prog': S.prog = el.dataset.k; render(); break;
      case 'export': exportData(); break;
      case 'import': document.getElementById('importfile').click(); break;
    }
  }
  $app.addEventListener('click', onClick);
  $hdr.addEventListener('click', onClick);

  $app.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'raw') { draft.raw = el.value; persistDraft(); return; }
    if (el.id === 'quick') { draft.quick = el.value; persistDraft(); return; }
    if (el.id === 'hsearch') { S.q = el.value; const hl = document.getElementById('hlist'); if (hl) hl.innerHTML = S.q.trim() ? searchResults(S.q) : weeksHtml(); return; }
    if (el.id === 'cf-paste') { S.cfPaste = el.value; return; }
    if (S.compDraft && el.id && el.id.startsWith('cf-')) { S.compDraft[el.id.slice(3)] = el.value; return; }
    if (S.compDraft && el.dataset.cev != null) { S.compDraft.events[+el.dataset.cev][el.dataset.f] = el.value; return; }
    if (el.id === 'comment') { draft.workout.comment = el.value; persistDraft(); return; }
    if (el.id === 'dur') { draft.workout.dur = parseInt(el.value, 10) || null; persistDraft(); return; }
    const a = el.dataset.act;
    if (gymInput(a, el) || calcInput(a, el)) return;
    if (a === 'load') { const { rep } = getRep(el); rep.load = el.value; persistDraft(); return; }
    if (a === 'val') {
      const { p, b, r, rep } = getRep(el); rep.value = el.value;
      const pc = document.getElementById(`pc-${p}-${b}-${r}`); if (pc) { pc.textContent = hint(rep); pc.className = hintCls(rep); }
      persistDraft();
    } else if (a === 'editlab') {
      const { rep } = getRep(el); rep.label = el.value;
      const n = parseFloat(el.value); if (rep.unit !== 'm') rep.dist = isNaN(n) ? null : n;
      persistDraft();
    } else if (a === 'edittitle') { draft.workout.parts[+el.dataset.p].title = el.value; persistDraft();
    } else if (a === 'editrest') { const { rep } = getRep(el); rep.rest = el.value; persistDraft(); }
  });
  const onChange = e => {
    const el = e.target;
    if (el.id === 'date') { draft.date = el.value || todayISO(); persistDraft(); render(); }
    if (el.id === 'fdate') { draft.workout.date = el.value || draft.workout.date; draft.date = draft.workout.date; persistDraft(); render(); }
    if (el.id === 'inclCommon') { draft.includeCommon = el.checked; persistDraft(); }
    if (S.compDraft && (el.id === 'cf-date' || el.id === 'cf-venue')) { S.compDraft[el.id.slice(3)] = el.value; if (el.id === 'cf-date') render(); }
    gymChange(el); calcChange(el);
  };
  $app.addEventListener('change', onChange);
  document.querySelector('header').addEventListener('change', onChange);
  // cabecera que se compacta al hacer scroll
  let ticking = false;
  window.addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { document.body.classList.toggle('scrolled', window.scrollY > 24); ticking = false; }); }, { passive: true });
  $app.addEventListener('keydown', e => {
    const el = e.target;
    if (el.dataset && el.dataset.act === 'val' && e.key === 'Enter') { e.preventDefault(); if (el.value.trim()) lockRep(el); else { const { p, b, r } = getRep(el); focusNext(p, b, r); } }
  });

  function saveWorkout() {
    const w = draft.workout;
    if (!w.rpe) { toast('Pon el esfuerzo (RPE) antes de guardar'); const el = document.querySelector('.rpe'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('need'); } return; }
    // bloquear automáticamente lo que tenga valor válido
    let missing = 0;
    (w.lifts || []).forEach(l => l.sets.forEach(x => {
      if (x.status === 'pending' && String(x.value).trim()) x.status = 'locked';
      if (x.status === 'locked') { x.target = liftTarget(w, l); if ((x.value === '' || x.value == null) && x.target != null) x.value = fmtKg(x.target); }
      if (x.status === 'pending') missing++;
    }));
    w.parts.forEach(p => p.blocks.forEach(b => b.reps.forEach(r => {
      if (r.status === 'pending' && r.value.trim() && (r.unit === 'm' ? repNum(r) != null : repSec(r) != null)) r.status = 'locked';
      if (r.status === 'pending' && !(b.optional || r.optional)) missing++;
    })));
    if (missing && !confirm(`Hay ${missing} serie${missing > 1 ? 's' : ''} sin tiempo. ¿Guardar igualmente?`)) { persistDraft(); render(); return; }
    // limpiar opcionales sin hacer
    w.parts.forEach(p => {
      p.blocks.forEach(b => { b.reps = b.reps.filter(r => !(r.optional && r.status === 'pending' && !r.value)); });
      p.blocks = p.blocks.filter(b => !(b.optional && b.reps.every(r => r.status === 'pending' && !r.value)));
      if (p.optional && p.blocks.every(b => b.reps.every(r => r.status === 'pending' && !r.value))) p.blocks = [];
    });
    w.parts = w.parts.filter(p => p.blocks.some(b => b.reps.length));
    w.savedAt = Date.now();
    if (draft.editingId) { w.id = draft.editingId; workouts = workouts.map(x => x.id === w.id ? w : x); }
    else { w.id = uid(); workouts.push(w); }
    persistW();
    draft = newDraft(); S.edit = false; persistDraft();
    S.view = 'detail'; S.detailId = w.id; render(); window.scrollTo(0, 0);
    const at = autoWeekTag(w);
    toast(at ? 'Entreno guardado ✓ · semana marcada como ' + TAGS[at] : 'Entreno guardado ✓');
    if (!w.weather) addWeatherToWorkout(w.id);
  }

  function exportData() {
    const { apiKey, ...ajustes } = settings; // la clave de la API nunca sale en la copia
    const data = JSON.stringify({ app: 'entrenos', version: 3, exportedAt: new Date().toISOString(), workouts, rms, comps, pbs, weekTags, weeksAuto, settings: ajustes }, null, 1);
    const name = 'entrenos-' + todayISO() + '.json';
    const file = typeof File !== 'undefined' ? new File([data], name, { type: 'application/json' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click();
  }
  // Añade lo que falte y no pisa lo que ya hay. Vale para copias antiguas (solo entrenos y RM).
  function mergeBackup(d, list) {
    const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
    const misSemanas = new Set(workouts.map(w => weekStart(w.date))); // semanas con entrenos antes de importar
    const ids = new Set(workouts.map(w => w.id)); let n = 0, c = 0, p = 0;
    list.forEach(w => { if (w && w.id && w.parts && !ids.has(w.id)) { ids.add(w.id); workouts.push(w); n++; } });
    persistW();
    if (d.rms && Array.isArray(d.rms.list)) {
      d.rms.list.forEach(e => { const cur = rmFor(e.name); if (!cur) rms.list.push(e); else if (e.rm && (!cur.rm || (e.date || '') > (cur.date || ''))) Object.assign(cur, e); });
      persistRM();
    }
    if (Array.isArray(d.comps)) {
      d.comps.forEach(x => { if (x && x.id && !comps.some(y => y.id === x.id)) { comps.push(x); c++; } });
      save(LS_COMP, comps);
    }
    if (Array.isArray(d.pbs)) {
      d.pbs.forEach(x => { if (x && x.id && x.dist && x.time && !pbs.some(y => y.id === x.id || (y.dist === x.dist && y.time === x.time && y.date === x.date))) { pbs.push(x); p++; } });
      save(LS_PB, pbs);
    }
    const autos = obj(d.weeksAuto);
    Object.entries(obj(d.weekTags)).forEach(([k, tag]) => {
      if (!TAGS[tag] || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      // la marca automática de una semana sin entrenos (la que pone la app al estrenarse) cede ante la de la copia
      if (weekTags[k] && !(weeksAuto[k] && (!autos[k] || !misSemanas.has(k)))) return;
      weekTags[k] = tag; if (autos[k]) weeksAuto[k] = true; else delete weeksAuto[k];
    });
    save(LS_WK, weekTags); save(LS_WKA, weeksAuto);
    const st = obj(d.settings);
    ['gymRest', 'noRest', 'loc', 'warmup', 'lastGroup'].forEach(k => { if (st[k] !== undefined && settings[k] === undefined) settings[k] = st[k]; });
    if (['light', 'dark'].includes(st.theme) && (settings.theme || 'auto') === 'auto') settings.theme = st.theme;
    save(LS_SET, settings);
    return { w: n, c, p };
  }
  document.getElementById('importfile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => {
      const d = JSON.parse(t); const list = Array.isArray(d) ? d : d.workouts;
      if (!Array.isArray(list)) throw new Error();
      const added = mergeBackup(d, list);
      const bits = [[added.w, 'entreno', 'entrenos'], [added.c, 'competición', 'competiciones'], [added.p, 'marca', 'marcas']].filter(x => x[0]).map(x => x[0] + ' ' + (x[0] === 1 ? x[1] : x[2]));
      toast(bits.length ? 'Importado: ' + bits.join(', ') : 'Copia leída: no había nada nuevo'); applyTheme(); render();
    }).catch(() => toast('Archivo no válido'));
    e.target.value = '';
  });

  document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => { S.view = b.dataset.nav; S.edit = false; render(); window.scrollTo(0, 0); }));

  if ('serviceWorker' in navigator) {
    const hadCtrl = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !reloaded) { reloaded = true; location.reload(); } });
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {}));
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  applyTheme();
  if (window.matchMedia) { const mq = window.matchMedia('(prefers-color-scheme: light)'); if (mq.addEventListener) mq.addEventListener('change', applyTheme); }
  render();
})();
