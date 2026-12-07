/*
  Genera el CV en PDF (y una imagen para la vista previa) en cada idioma.

    node render.js <carpeta de cv.html> <carpeta de salida> en es fr
    NOPHONE=1 node render.js ...   → versión sin teléfono (la del portfolio)

  El PDF se hace en dos pasos para que no salgan rectángulos en algunos lectores:
  1) se saca el fondo (sombras, foto, paneles) como una imagen plana, sin texto;
  2) se imprime el texto real encima, sin sombras ni transparencias.
  Así el texto se puede seleccionar y lo leen los programas de selección de personal.
*/
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [,, dir, out, ...langs] = process.argv;

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  const hi = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 3 });
  const ready = async (page) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300); };

  for (const l of langs) {
    const base = `file://${path.resolve(dir)}/cv.html?lang=${l}` + (process.env.NOPHONE ? '&nophone' : '');

    // vista previa (tal cual se ve) + comprobación de que cabe
    await p.goto(base); await ready(p);
    const m = await p.evaluate(() => {
      const last = (s) => { const els = document.querySelectorAll(s); return Math.round(els[els.length - 1].getBoundingClientRect().bottom); };
      return { left: last('.left > .sec'), right: last('.right > .sec'), limit: 1084 };
    });
    console.log(l, JSON.stringify(m), m.left > m.limit || m.right > m.limit ? 'NO CABE' : 'ok');
    await p.screenshot({ path: `${out}/cv-${l}.png` });

    // 1) fondo plano
    const bake = path.resolve(dir, `_bake-${l}.jpg`);
    await hi.goto(base + '&mode=bake'); await ready(hi);
    await hi.screenshot({ path: bake, type: 'jpeg', quality: 90 });

    // 2) texto encima → PDF
    await p.goto(base + '&mode=flat&bg=' + encodeURIComponent(path.basename(bake))); await ready(p);
    await p.pdf({ path: `${out}/cv-${l}.pdf`, preferCSSPageSize: true, printBackground: true });
    fs.unlinkSync(bake);
  }
  await b.close();
})();
