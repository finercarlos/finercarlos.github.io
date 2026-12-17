// Muestra cómo entiende la app cada mensaje de tests/fixtures (node tests/show.js [filtro])
const fs = require('fs'), path = require('path');
const P = require('../entrenos/parser.js'), G = require('../entrenos/gym-parser.js');
const dir = path.join(__dirname, 'fixtures'); const f = process.argv[2] || '';
for (const file of fs.readdirSync(dir).filter(x => x.includes(f)).sort()) {
  const t = fs.readFileSync(path.join(dir, file), 'utf8');
  console.log('\n########', file, G.isGym(t) ? '(GYM)' : '(CARRERA)');
  if (G.isGym(t)) {
    const g = G.parseGym(t);
    console.log('título:', g.title, '| %', g.pct + (g.pctMax ? '-' + g.pctMax : ''), '| esquema', JSON.stringify(g.scheme));
    g.lifts.forEach(l => console.log('  FUERZA', l.name, '| ref', l.ref, '| %', (l.pct || '') + (l.pctMax ? '-' + l.pctMax : ''), l.iso || '', l.fixed ? 'fijo ' + l.fixed : '', l.trans ? '| T: ' + l.trans.reps + ' ' + l.trans.name : ''));
    g.applied.forEach(a => { console.log('  APLICADO', a.num, a.name); a.variants.forEach(v => console.log('      ', v.code, v.sets + 'x' + v.reps, '|', v.name.slice(0, 50))); });
    (g.outside || []).forEach(o => console.log('  FUERA', o.g, '→', o.count + 'x' + o.dist));
    if (g.rmTest) console.log('  RM NUEVO con la serie de', g.rmTest);
    (g.dragLines || []).forEach(n => console.log('  FINAL:', n.slice(0, 80)));
    g.notes.forEach(n => console.log('  nota:', n.slice(0, 80)));
    continue;
  }
  const w = P.parseWorkout(t);
  const show = s => {
    console.log('== ' + s.title + (s.variants && s.variants.length ? '  [variantes: ' + s.variants.map(v => v.name + (v.notes ? ' ' + JSON.stringify(v.notes) : '')).join(', ') + ']' : ''));
    (s.notes || []).forEach(n => console.log('   nota:', n.slice(0, 70)));
    s.parts.forEach(p => {
      console.log('  -- ' + p.title + (p.task ? ' [TAREA' + (p.important ? ' OBLIGATORIA' : '') + ']' : ''));
      if (!p.task) p.blocks.forEach((b, i) => console.log('     B' + (i + 1) + (b.optional ? '(opc)' : '') + (b.note ? ' {' + b.note + '}' : '') + ': ' + b.reps.map(r => r.label + (r.note ? '«' + r.note + '»' : '') + (r.optional ? '?' : '') + (r.rest ? ' [' + r.rest + ']' : '')).join(' , ') + (b.restAfter ? '  ||' + b.restAfter : '')));
    });
  };
  if (w.common) show(w.common);
  w.sections.forEach(show);
}
