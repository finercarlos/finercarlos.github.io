const { chromium } = require('playwright');
const [,, dir, out, ...langs] = process.argv;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  for (const l of langs) {
    await p.goto(`file://${dir}/cv.html?lang=${l}`);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); return Math.round(e.scrollHeight); };
      const last = (s) => { const els = document.querySelectorAll(s); const e = els[els.length-1]; return Math.round(e.getBoundingClientRect().bottom); };
      return { left: last('.left > .sec'), right: last('.right > .sec'), panelBottom: 1102 };
    });
    console.log(l, JSON.stringify(m));
    await p.screenshot({ path: `${out}/cv-${l}.png` });
    await p.pdf({ path: `${out}/cv-${l}.pdf`, preferCSSPageSize: true, printBackground: true });
  }
  await b.close();
})();
