(() => {
  "use strict";

  const C = window.CARD || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ───────────── Idioma ───────────── */
  // ?lang=es|en|fr  →  lo que eligió el visitante  →  idioma del dispositivo
  // (español → es, francés → fr, cualquier otro → en)
  const I18N = window.CARD_I18N || {};
  const LANGS = ["es", "en", "fr"];
  function pickLang() {
    const q = (new URLSearchParams(location.search).get("lang") || "").toLowerCase();
    if (LANGS.includes(q)) return q;
    try {
      const saved = localStorage.getItem("card-lang");
      if (LANGS.includes(saved)) return saved;
    } catch { /* modo privado */ }
    const dev = String((navigator.languages && navigator.languages[0]) || navigator.language || "en").toLowerCase();
    if (dev.startsWith("es")) return "es";
    if (dev.startsWith("fr")) return "fr";
    return "en";
  }
  let lang = pickLang();
  // texto de config.js: "texto" o { en, es, fr }
  const tr = (v) => (v && typeof v === "object" && !Array.isArray(v)) ? (v[lang] ?? v.en ?? "") : (v ?? "");
  // texto de la interfaz (i18n.js)
  const oneLine = (s) => String(s).replace(/\s*\n\s*/g, " ");
  const t = (k) => (I18N[lang] && I18N[lang][k]) ?? (I18N.en && I18N.en[k]) ?? k;

  const pageUrl = (C.url && C.url.trim()) || location.href.split("#")[0].split("?")[0];
  const initials = (C.name || "")
    .split(/\s+/).filter(Boolean).slice(0, 2)
    .map(w => w[0]).join("").toUpperCase();

  /* ───────────── Iconos ───────────── */
  const ICONS = {
    email: '<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="m4 7.5 8 5.5 8-5.5"/>',
    phone: '<path d="M6.6 3.5h2.6l1.7 4.4-2.2 1.4a11 11 0 0 0 6 6l1.4-2.2 4.4 1.7v2.6a2.1 2.1 0 0 1-2.3 2.1A16.2 16.2 0 0 1 4.5 5.8a2.1 2.1 0 0 1 2.1-2.3z"/>',
    whatsapp: '<path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.3-4.3a8.5 8.5 0 1 1 15.7-4.4z"/><path class="wa-phone" d="M9.4 8.2c-.6.5-.8 1.6.1 3.1.9 1.5 2.3 2.7 3.9 3.1 1 .2 1.8-.2 2-1l-1.7-1.1-.9.7c-.9-.4-1.7-1.2-2.1-2.1l.7-.9-1.1-1.7c-.3-.1-.6-.1-.9-.1z"/>',
    linkedin: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.2 10.5v6M8.2 7.6v.01M12 16.5v-3.6a2.2 2.2 0 0 1 4.4 0v3.6M12 10.5v6"/>',
    instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.9"/><path d="M17.1 6.9v.01"/>',
    web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5S9.6 5.9 12 3.5z"/>',
    github: '<path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"/>',
    x: '<path d="M4.5 4.5 19.5 19.5M19.5 4.5 4.5 19.5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    work: '<rect x="3.5" y="7" width="17" height="12.5" rx="3"/><path d="M9 7V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6V7M3.5 12.6h17"/>',
    camera: '<path d="M4 8.6a2 2 0 0 1 2-2h1.8l1.4-2.1h5.6l1.4 2.1H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.6" r="3.4"/>',
    study: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11.2v4.1c1.5 1.4 3.4 2.1 5.5 2.1s4-.7 5.5-2.1v-4.1M21.5 9v5"/>'
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.web}</svg>`;

  /* ───────────── Datos en la página ───────────── */
  if (C.name) document.title = C.name;
  $$("[data-bind]").forEach(el => { el.textContent = C[el.dataset.bind] || ""; });

  $$(".avatar-img").forEach(wrap => {
    const img = $("img", wrap);
    $(".initials", wrap).textContent = initials;
    if (!C.photo) { img.remove(); return; }
    img.alt = C.name || "";
    img.onload = () => wrap.classList.add("has-photo");
    img.onerror = () => img.remove();
    img.src = C.photo;
  });

  const hrefFor = (c) => {
    const v = String(c.value || "").trim();
    switch (c.type) {
      case "email": return "mailto:" + v;
      case "phone": return "tel:" + v.replace(/[^\d+]/g, "");
      case "whatsapp": {
        const txt = tr(C.whatsappText);
        return "https://wa.me/" + v.replace(/\D/g, "") + (txt ? "?text=" + encodeURIComponent(txt) : "");
      }
      default: return /^https?:\/\//.test(v) ? v : "https://" + v;
    }
  };
  const labelFor = (c) => c.label || String(c.value).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

  const rolesEl = $("#roles");
  const list = $("#contacts");
  const pinned = $("#pinned");

  const pins = [].concat(C.pinned || []).filter(p => p && p.value);

  // botón con menú para elegir cuenta (p. ej. Instagram personal / profesional)
  let openMenu = null;
  function closeMenu() {
    if (!openMenu) return;
    openMenu.btn.setAttribute("aria-expanded", "false");
    openMenu.menu.hidden = true;
    openMenu = null;
  }
  function accountMenu(c) {
    const wrap = document.createDocumentFragment();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "has-menu";
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", `${tr(c.short) || c.type}: ${c.accounts.map(x => x.label).join(", ")}`);
    btn.innerHTML = `${svg(c.type)}<span></span>`;
    $("span", btn).textContent = tr(c.short) || c.type;
    const menu = document.createElement("div");
    menu.className = "acct-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", t("chooseAccount"));
    menu.hidden = true;
    c.accounts.forEach(x => {
      const a = document.createElement("a");
      a.setAttribute("role", "menuitem");
      a.href = hrefFor({ type: c.type, value: x.value });
      a.target = "_blank"; a.rel = "noopener";
      a.innerHTML = `${svg(c.type)}<b></b><small></small>`;
      $("b", a).textContent = x.label || labelFor(x);
      $("small", a).textContent = tr(x.note) || "";
      a.addEventListener("click", () => setTimeout(closeMenu, 0));
      menu.appendChild(a);
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const was = openMenu && openMenu.menu === menu;
      closeMenu();
      if (was) return;
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      openMenu = { btn, menu };
      $("a", menu).focus({ preventScroll: true });
    });
    menu.addEventListener("keydown", (e) => {
      const items = $$("a", menu), i = items.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
      } else if (e.key === "Escape") { e.stopPropagation(); closeMenu(); btn.focus(); }
    });
    wrap.append(btn, menu);
    return wrap;
  }
  document.addEventListener("click", (e) => { if (openMenu && !e.target.closest(".acct-menu")) closeMenu(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

  function renderTexts() {
  document.documentElement.lang = lang;

  // textos fijos de la página: data-i18n (texto), data-i18n-aria, data-i18n-title
  $$("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  $$("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  $$("[data-i18n-title]").forEach(el => { el.title = t(el.dataset.i18nTitle); });
  $$("[data-lang]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));

  // puestos y estudios
  rolesEl.textContent = "";
  (C.roles || []).forEach(r => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="ic">${svg(r.icon)}</span><div><p class="role-title"></p><p class="role-org"></p></div>`;
    $(".role-title", li).textContent = tr(r.title);
    const org = $(".role-org", li);
    (r.orgs || []).forEach((o, i) => {
      if (i) org.insertAdjacentHTML("beforeend", o.via ? ` <span class="via">${t("via")}</span> ` : ' <span class="plus">+</span> ');
      const el = document.createElement(o.url ? "a" : "span");
      el.textContent = o.name;
      if (o.url) { el.href = o.url; el.target = "_blank"; el.rel = "noopener"; }
      org.appendChild(el);
    });
    rolesEl.appendChild(li);
  });
  rolesEl.hidden = !rolesEl.children.length;

  // botones de contacto
  list.textContent = "";
  const contacts = C.contacts || [];
  list.style.setProperty("--n", Math.min(contacts.length, 4) || 1);
  contacts.forEach(c => {
    const li = document.createElement("li");
    if (c.accounts && c.accounts.length) { li.appendChild(accountMenu(c)); list.appendChild(li); return; }
    const a = document.createElement("a");
    a.href = hrefFor(c);
    if (/^https?:/.test(a.href)) { a.target = "_blank"; a.rel = "noopener"; }
    a.title = labelFor(c);
    a.setAttribute("aria-label", `${tr(c.short) || c.type}: ${labelFor(c)}`);
    a.innerHTML = `${svg(c.type)}<span></span>`;
    $("span", a).textContent = tr(c.short) || labelFor(c);
    li.appendChild(a);
    list.appendChild(li);
  });

  // botones redondos (LinkedIn, Portfolio…)
  pinned.textContent = "";
  pins.forEach(P => {
    const a = document.createElement("a");
    a.className = "wa-btn";
    a.href = hrefFor(P);
    a.target = "_blank"; a.rel = "noopener";
    a.dataset.type = P.type;
    a.innerHTML = svg(P.type);
    a.title = tr(P.label) || P.type;
    a.setAttribute("aria-label", `${tr(P.label) || P.type}: ${labelFor(P)}`);
    pinned.appendChild(a);
  });
  pinned.hidden = !pins.length;
  $(".cta").classList.toggle("many", pins.length > 1);

  // CV
  const cv = C.cv && (C.cv[lang] || C.cv.en);
  const cvBtn = $("#cv-btn");
  cvBtn.hidden = !(cv && cv.pdf);
  if (cv && cv.pdf) {
    $("#cv-img").dataset.src = cv.preview || "";
    $("#cv-img").alt = t("cvTitle") + " · " + (C.name || "");
    const dl = $("#cv-download");
    dl.href = cv.pdf;
    dl.setAttribute("download", cv.pdf.split("/").pop());
  }
  }
  renderTexts();

  // que el texto de "Guardar contacto" quepa siempre en una línea
  function fitSave() {
    const btn = $("[data-save]");
    const label = $("span", btn);
    btn.classList.remove("compact", "tight");
    const done = btn.classList.contains("done");
    if (!done) label.textContent = t("save");
    if (label.scrollWidth <= label.clientWidth) return;
    btn.classList.add("compact");
    if (label.scrollWidth <= label.clientWidth || done) return;
    btn.classList.remove("compact");
    label.textContent = t("saveShort");
    if (label.scrollWidth <= label.clientWidth) return;
    btn.classList.add("compact");
    if (label.scrollWidth <= label.clientWidth) return;
    btn.classList.add("tight");
  }
  fitSave();
  addEventListener("resize", fitSave);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSave);

  $("#qr-url").textContent = pageUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

  /* ───────────── QR ───────────── */
  function renderQR() {
    const el = $("#qr");
    if (typeof window.qrcode !== "function") {
      el.innerHTML = '<p class="qr-error" data-i18n="qrError">' + t("qrError") + "</p>";
      $(".qr-logo").classList.add("hidden");
      return;
    }
    const qr = window.qrcode(0, "H");
    qr.addData(pageUrl);
    qr.make();
    const n = qr.getModuleCount();

    const finders = [[0, 0], [n - 7, 0], [0, n - 7]];
    const inFinder = (r, c) => finders.some(([x, y]) => c >= x && c < x + 7 && r >= y && r < y + 7);

    // hueco central para la foto (solo si el QR es pequeño y no pisa patrones de alineación centrales)
    const withLogo = n < 45;
    const hole = withLogo ? Math.ceil(n * 0.25) | 1 : 0;
    const h0 = Math.floor((n - hole) / 2);
    const inHole = (r, c) => withLogo && r >= h0 && r < h0 + hole && c >= h0 && c < h0 + hole;
    if (!withLogo) $(".qr-logo").classList.add("hidden");

    let mods = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!qr.isDark(r, c) || inFinder(r, c) || inHole(r, c)) continue;
        mods += `<rect x="${c + .07}" y="${r + .07}" width=".86" height=".86" rx=".32"/>`;
      }
    }
    const eyes = finders.map(([x, y]) =>
      `<rect x="${x + .5}" y="${y + .5}" width="6" height="6" rx="2" fill="none" stroke="url(#qrInk)" stroke-width="1"/>` +
      `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx=".95" fill="url(#qrInk)"/>`
    ).join("");

    el.innerHTML =
      `<svg viewBox="0 0 ${n} ${n}" shape-rendering="geometricPrecision" role="img" data-i18n-aria="qrLabel" aria-label="${t("qrLabel")}">
        <defs>
          <linearGradient id="qrInk" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#2a2a33"/><stop offset=".5" stop-color="#0d0d12"/><stop offset="1" stop-color="#34343f"/>
          </linearGradient>
        </defs>
        <g fill="#111116">${mods}</g>${eyes}
      </svg>`;
  }
  renderQR();

  /* ───────────── vCard ───────────── */
  const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const fold = (line) => line.length <= 74 ? line : line.match(/.{1,74}/g).join("\r\n ");

  async function photoLine() {
    if (!C.photo) return null;
    try {
      const res = await fetch(C.photo);
      if (!res.ok) return null;
      const blob = await res.blob();
      const type = /png/i.test(blob.type) ? "PNG" : "JPEG";
      const b64 = await new Promise((ok, ko) => {
        const fr = new FileReader();
        fr.onload = () => ok(String(fr.result).split(",")[1]);
        fr.onerror = ko;
        fr.readAsDataURL(blob);
      });
      return fold(`PHOTO;ENCODING=b;TYPE=${type}:${b64}`);
    } catch { return null; }
  }

  async function buildVCard() {
    const L = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `N:${esc(C.lastName)};${esc(C.firstName || C.name)};;;`,
      `FN:${esc(C.name)}`
    ];
    const roles = C.roles || [];
    if (roles[0]) {
      L.push(`TITLE:${esc(oneLine(tr(roles[0].title)))}`);
      if (roles[0].orgs && roles[0].orgs[0]) L.push(`ORG:${esc(roles[0].orgs[0].name)}`);
    }
    [...(C.contacts || []), ...pins]
      .flatMap(c => c.accounts ? c.accounts.map(x => ({ type: c.type, value: x.value })) : [c])
      .forEach(c => {
      const v = String(c.value || "").trim();
      if (!v) return;
      if (c.type === "email") L.push(`EMAIL;TYPE=INTERNET:${v}`);
      else if (c.type === "phone") L.push(`TEL;TYPE=CELL:${v}`);
      else if (c.type === "whatsapp") L.push(`X-SOCIALPROFILE;TYPE=whatsapp:https://wa.me/${v.replace(/\D/g, "")}`);
      else if (c.type === "web") L.push(`URL:${hrefFor(c)}`);
      else L.push(`X-SOCIALPROFILE;TYPE=${c.type}:${hrefFor(c)}`);
    });
    const note = roles.map(r => `${oneLine(tr(r.title))} — ${(r.orgs || []).map((o, i) => (i ? (o.via ? ` ${t("via")} ` : " + ") : "") + o.name).join("")}`);
    if (/^https?:/.test(pageUrl)) note.push(t("vcardNote") + ": " + pageUrl);
    if (note.length) L.push(fold(`NOTE:${esc(note.join("\n"))}`));
    const p = await photoLine();
    if (p) L.push(p);
    L.push("END:VCARD");
    return L.join("\r\n") + "\r\n";
  }

  const saveBtn = $("[data-save]");
  const wait = ms => new Promise(r => setTimeout(r, ms));
  saveBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    if (saveBtn.classList.contains("busy")) return;
    // 1 · pulsar: se encoge  2 · generar: anillo de progreso  3 · hecho: ✓ con rebote
    if (!$(".spin", saveBtn)) saveBtn.insertAdjacentHTML("beforeend", '<i class="spin" aria-hidden="true"></i>');
    saveBtn.classList.add("busy");
    const t0 = performance.now();
    const text = await buildVCard();
    if (!reduceMotion) await wait(Math.max(0, 650 - (performance.now() - t0)));
    const blob = new Blob([text], { type: "text/vcard;charset=utf-8" });
    const fileName = (C.name || "contact").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() + ".vcf";

    // Abierta desde el icono de la pantalla de inicio (iOS), las descargas no funcionan:
    // se usa el menú de compartir, que ofrece "Contactos".
    const standalone = navigator.standalone === true ||
      window.matchMedia("(display-mode: standalone)").matches;
    let shared = false;
    if (standalone && navigator.canShare) {
      const file = new File([blob], fileName, { type: "text/vcard" });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); shared = true; }
        catch (err) {
          if (err && err.name === "AbortError") { saveBtn.classList.remove("busy"); return; }
        }
      }
    }
    if (!shared) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }

    const label = $("span", saveBtn);
    saveBtn.classList.remove("busy");
    saveBtn.classList.add("done");
    label.textContent = t("saved");
    setTimeout(() => { saveBtn.classList.remove("done"); fitSave(); }, 2200);
  });

  /* ───────────── Compartir enlace ───────────── */
  const shareBtn = $("[data-share]");
  shareBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const data = { title: C.name || document.title, text: C.name || "", url: pageUrl };
    if (navigator.share) {
      try { await navigator.share(data); return; }
      catch (err) { if (err && err.name === "AbortError") return; }
    }
    // sin menú de compartir (ordenador): copia el enlace
    const label = $("span", shareBtn);
    try {
      await navigator.clipboard.writeText(pageUrl);
      label.textContent = t("copied");
    } catch {
      label.textContent = t("copyFailed");
    }
    setTimeout(() => { label.textContent = t("share"); }, 2000);
  });

  /* ───────────── Sin conexión (service worker) ───────────── */
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => { /* sin caché offline */ });
    });
  }

  /* ───────────── Giro ───────────── */
  const flipper = $("#flipper");
  flipper.addEventListener("click", (e) => {
    if (e.target.closest("a, button:not([data-flip]), [data-layout]")) return;
    const flipped = flipper.classList.toggle("is-flipped");
    $(".front").setAttribute("aria-hidden", flipped);
    $(".back").setAttribute("aria-hidden", !flipped);
  });
  $(".back").setAttribute("aria-hidden", "true");

  /* ───────────── Inclinación 3D + paralaje ───────────── */
  const root = document.documentElement;
  const tilt = $("#tilt");
  const MAX = reduceMotion ? 5 : 13;
  const target = { rx: 0, ry: 0, mx: .5, my: .4, px: 0, py: 0 };
  const cur = { ...target };
  let lastInput = 0;
  let fit = 1;

  // en pantallas bajas la tarjeta se escala para caber entera
  function fitCard() {
    const h = $(".front").offsetHeight || 560;
    const w = $(".front").offsetWidth || 340;
    fit = Math.min(1, (innerHeight - 120) / h, (innerWidth - 32) / w);
    fit = Math.max(fit, .6);
    root.style.setProperty("--floor-y", (h * fit / 2 - 28) + "px");
  }
  fitCard();
  addEventListener("resize", fitCard);

  // efecto 3D: en ordenador activado por defecto; en móvil apagado (así no salta
  // el aviso de permiso del giroscopio al abrir). Se recuerda lo que elija cada uno.
  let on3d = !matchMedia("(pointer: coarse)").matches;
  try {
    const saved = localStorage.getItem("card-3d");
    if (saved) on3d = saved === "on";
  } catch { /* modo privado */ }

  function aim(nx, ny) {           // nx, ny en -1..1
    if (!on3d) return;
    nx = clamp(nx, -1, 1); ny = clamp(ny, -1, 1);
    target.ry = nx * MAX;
    target.rx = -ny * MAX;
    target.px = nx;
    target.py = ny;
    target.mx = (nx + 1) / 2;
    target.my = (ny + 1) / 2;
    lastInput = performance.now();
  }

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    aim(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
  }, { passive: true });

  document.addEventListener("mouseleave", () => { lastInput = 0; });

  const vel = {};
  function frame(t) {
    // sin interacción: flota suavemente, como respirando
    if (!on3d) {
      Object.assign(target, { rx: 0, ry: 0, mx: .5, my: .4, px: 0, py: 0 });
    } else if (t - lastInput > 2600 && !reduceMotion) {
      const s = t / 1000;
      target.ry = Math.sin(s * .55) * 5;
      target.rx = Math.cos(s * .42) * 3.5;
      target.px = Math.sin(s * .55) * .35;
      target.py = Math.cos(s * .42) * -.25;
      target.mx = .5 + Math.sin(s * .55) * .25;
      target.my = .4 + Math.cos(s * .42) * .15;
    }
    // Muelle con inercia: al soltar, la tarjeta se pasa un poco y vuelve, como un objeto real.
    // (Antes: suavizado exponencial, que frena en seco.)
    for (const key in target) {
      vel[key] = ((vel[key] || 0) + (target[key] - cur[key]) * .022) * .88;
      cur[key] += vel[key];
      if (Math.abs(target[key] - cur[key]) < .003 && Math.abs(vel[key]) < .003) { cur[key] = target[key]; vel[key] = 0; }
    }

    // Solo se toca el DOM si algo ha cambiado: quieta (3D apagado o en reposo) no repinta nada.
    const tf = `scale(${fit.toFixed(4)}) rotateX(${cur.rx.toFixed(3)}deg) rotateY(${cur.ry.toFixed(3)}deg)`;
    if (tf !== lastTf) {
      lastTf = tf;
      tilt.style.transform = tf;
      root.style.setProperty("--mx", cur.mx.toFixed(4));
      root.style.setProperty("--my", cur.my.toFixed(4));
      root.style.setProperty("--px", cur.px.toFixed(4));
      root.style.setProperty("--py", cur.py.toFixed(4));
      root.style.setProperty("--ang", (cur.mx * 220 + cur.my * 90).toFixed(2));
    }
    raf = document.hidden ? 0 : requestAnimationFrame(frame);
  }
  let lastTf = "", raf = requestAnimationFrame(frame);
  // Con la pestaña oculta el bucle se detiene del todo y vuelve al regresar.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !raf) raf = requestAnimationFrame(frame); });

  /* ───────────── Vertical / horizontal ───────────── */
  const layoutBtns = $$("[data-layout]");
  function setLayout(l, save) {
    root.classList.toggle("layout-h", l === "h");
    layoutBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.layout === l)));
    if (save) {
      try { localStorage.setItem("card-layout", l); } catch { /* modo privado */ }
      const u = new URL(location.href);
      u.searchParams.delete("layout");
      history.replaceState(null, "", u);
    }
    fitCard();
    fitSave();
    if (root.classList.contains("refract")) buildLiquidMap();
  }
  layoutBtns.forEach(b => b.addEventListener("click", () => setLayout(b.dataset.layout, true)));

  // orden: ?layout=horizontal|vertical  →  lo que eligió el visitante  →  según pantalla
  // (en pantallas de menos de 760 px siempre se ve la vertical, lo fija el CSS)
  function initialLayout() {
    const q = new URLSearchParams(location.search).get("layout");
    if (q === "horizontal") return "h";
    if (q === "vertical") return "v";
    let saved = null;
    try { saved = localStorage.getItem("card-layout"); } catch { /* modo privado */ }
    if (saved === "h" || saved === "v") return saved;
    return matchMedia("(min-width: 760px)").matches ? "h" : "v";
  }
  setLayout(initialLayout(), false);

  /* ───────────── Giroscopio (móvil) + interruptor 3D ───────────── */
  const coarse = matchMedia("(pointer: coarse)").matches;
  const hint = $("#hint");
  const toggle3d = $("#toggle-3d");
  const D = window.DeviceOrientationEvent;
  const needsPermission = !!(D && typeof D.requestPermission === "function");   // iOS
  let gyro = false;
  let base = null;

  function onOrient(e) {
    if (e.gamma == null || e.beta == null) return;
    if (!base) base = { b: clamp(e.beta, 20, 70) };       // postura inicial = centro
    aim(e.gamma / 22, (e.beta - base.b) / 22);
  }

  function startGyro() {
    if (gyro || !coarse || !D) return;
    if (!needsPermission) {
      window.addEventListener("deviceorientation", onOrient);
      gyro = true;
      return;
    }
    // iOS solo deja pedir el permiso dentro de un toque del usuario
    D.requestPermission().then((r) => {
      if (r === "granted" && !gyro) {
        window.addEventListener("deviceorientation", onOrient);
        gyro = true;
      } else if (r !== "granted") {
        set3d(false, true);                       // dijo que no: se queda apagado
      }
    }).catch(() => { /* sin permiso: queda el flotado automático */ });
  }

  function set3d(v, save) {
    on3d = v;
    toggle3d.setAttribute("aria-pressed", String(v));
    toggle3d.title = v ? t("off3d") : t("on3d");
    if (coarse) hint.textContent = v ? t("hintPhone") : t("hintTap");
    else hint.textContent = v ? t("hintCursor") : t("hintClick");
    base = null;
    if (save) { try { localStorage.setItem("card-3d", v ? "on" : "off"); } catch { /* modo privado */ } }
  }
  set3d(on3d, false);

  toggle3d.addEventListener("click", (e) => {
    e.stopPropagation();
    set3d(!on3d, true);
    if (on3d) startGyro();
  });

  // el giroscopio solo arranca al encender el 3D con el botón (ahí iOS pide permiso).
  // iOS no guarda ese permiso entre visitas, así que allí siempre se empieza apagado.
  if (coarse && needsPermission && on3d) {
    // iOS no guarda el permiso del giroscopio entre visitas. Si el visitante dejó
    // el 3D encendido la última vez, se pide de nuevo con su primer toque en la página
    // (los enlaces no cuentan: esos llevan a otra parte).
    const first = (e) => {
      if (e.target.closest && e.target.closest("a, #toggle-3d")) return;
      document.removeEventListener("touchend", first, true);
      if (on3d) startGyro();
    };
    document.addEventListener("touchend", first, true);
  } else if (on3d) {
    startGyro();
  }

  /* ───────────── Selector de idioma ───────────── */
  $$("[data-lang]").forEach(b => b.addEventListener("click", () => {
    if (b.dataset.lang === lang) return;
    lang = b.dataset.lang;
    try { localStorage.setItem("card-lang", lang); } catch { /* modo privado */ }
    const u = new URL(location.href);
    if (u.searchParams.has("lang")) { u.searchParams.delete("lang"); history.replaceState(null, "", u); }
    renderTexts();
    fitSave();
    set3d(on3d, false);
    fitCard();
    if (root.classList.contains("refract")) buildLiquidMap();
  }));

  /* ───────────── CV: vista previa + descarga ───────────── */
  const cvModal = $("#cv-modal");
  let cvLastFocus = null;
  function openCV() {
    cvLastFocus = document.activeElement;
    const img = $("#cv-img");
    if (img.dataset.src && img.getAttribute("src") !== img.dataset.src) img.src = img.dataset.src;
    cvModal.hidden = false;
    requestAnimationFrame(() => cvModal.classList.add("open"));
    document.documentElement.classList.add("modal-open");
    $(".cv-close", cvModal).focus({ preventScroll: true });
  }
  function closeCV() {
    cvModal.classList.remove("open");
    document.documentElement.classList.remove("modal-open");
    setTimeout(() => { cvModal.hidden = true; }, 320);
    if (cvLastFocus) cvLastFocus.focus({ preventScroll: true });
  }
  $("#cv-btn").addEventListener("click", (e) => { e.stopPropagation(); openCV(); });
  $$("[data-cv-close]", cvModal).forEach(el => el.addEventListener("click", closeCV));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !cvModal.hidden) closeCV(); });

  /* ───────────── Refracción liquid glass (Chromium) ───────────── */
  const isChromium = !!(navigator.userAgentData && navigator.userAgentData.brands
    && navigator.userAgentData.brands.some(b => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)));

  function buildLiquidMap() {
    const glass = $(".front .glass");
    const w = Math.round(glass.offsetWidth), h = Math.round(glass.offsetHeight);
    if (!w || !h) return;
    const R = parseFloat(getComputedStyle(glass).borderTopLeftRadius) || 34;
    const EDGE = 30;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(w, h);

    // distancia con signo a un rectángulo redondeado (negativa dentro)
    const sd = (x, y) => {
      const qx = Math.abs(x - w / 2) - (w / 2 - R);
      const qy = Math.abs(y - h / 2) - (h / 2 - R);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + .5, py = y + .5;
        const d = -sd(px, py);
        let dx = 0, dy = 0;
        if (d > 0 && d < EDGE) {
          const nx = sd(px + 1, py) - sd(px - 1, py);
          const ny = sd(px, py + 1) - sd(px, py - 1);
          const len = Math.hypot(nx, ny) || 1;
          const k = Math.pow(1 - d / EDGE, 2.2);
          dx = -(nx / len) * k;
          dy = -(ny / len) * k;
        }
        const i = (y * w + x) * 4;
        img.data[i] = 128 + dx * 127;
        img.data[i + 1] = 128 + dy * 127;
        img.data[i + 2] = 128;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const map = $("#liquid-map");
    map.setAttribute("href", cv.toDataURL());
    map.setAttribute("width", w);
    map.setAttribute("height", h);
    root.classList.add("refract");
  }

  if (isChromium && !reduceMotion) {
    const run = () => requestAnimationFrame(buildLiquidMap);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(run); else run();
    let to;
    addEventListener("resize", () => { clearTimeout(to); to = setTimeout(buildLiquidMap, 200); });
  }
})();
