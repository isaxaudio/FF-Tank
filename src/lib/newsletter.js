// src/lib/newsletter.js — the newsletter builder's model and compiler. A design is a list of blocks
// (image, heading, text, button, divider, spacer, columns, social, footer, html) plus style settings;
// compile() turns it into email-safe HTML (tables, inline styles, a 600px column that stacks on phones).
// Tokens ({{first_name}}, {{unsubscribe_url}}…) pass through untouched: the server fills them per recipient.
// No DOM at module level, so the verify script can import compile() in Node; sanitizeHtml() needs a browser.

export const DESIGN_VERSION = 1;
export const FONTS = [
  ["Arial, Helvetica, sans-serif", "Arial"], ["'Helvetica Neue', Helvetica, Arial, sans-serif", "Helvetica"],
  ["Georgia, 'Times New Roman', serif", "Georgia"], ["'Trebuchet MS', Helvetica, sans-serif", "Trebuchet"],
  ["Verdana, Geneva, sans-serif", "Verdana"], ["'Courier New', Courier, monospace", "Courier"],
];
// muted/line/accent dress the eyebrow, cue, facts and quote blocks; night* are the dark band ("night") colours.
export const DEFAULT_SETTINGS = { width: 600, bg: "#F4F4F2", contentBg: "#FFFFFF", font: FONTS[0][0], color: "#1C1C18", linkColor: "#447AAF", buttonBg: "#1C1C18", buttonColor: "#FFFFFF", padding: 24,
  muted: "#6B6B63", line: "#E4E4DF", accent: "#447AAF", softBg: "#F4F4F2", nightBg: "#1C1C18", nightColor: "#FFFFFF", nightMuted: "#B9B9B2", nightLine: "#3A3A34", nightAccent: "#8DB6DE", h1Size: 32, h1Tracking: 0, radius: 8, headingWeight: "bold", eyebrowStyle: "dot", chipBg: "#EDEDE8", nightChipBg: "#2A2A25" };
// fatfishmedia.com (new design, live Dec 2 2026): paper #F4F2EC, ink/night #101820, red #DA291C on paper, teal #05C3DE on night.
// Teal on paper is too faint to read, so the accent swaps with the band. Sharp corners, tight display headlines.
export const SITE_SETTINGS = { ...DEFAULT_SETTINGS, bg: "#CFCBBF", contentBg: "#F4F2EC", font: FONTS[1][0], color: "#101820", linkColor: "#101820", buttonBg: "#101820", buttonColor: "#F4F2EC", padding: 36,
  muted: "#59606A", line: "#D3CFC3", accent: "#DA291C", softBg: "#E7E4DA", nightBg: "#101820", nightColor: "#F4F2EC", nightMuted: "#A3ABB4", nightLine: "#2B343E", nightAccent: "#05C3DE", h1Size: 42, h1Tracking: -1.5, radius: 0, headingWeight: "500", eyebrowStyle: "chip", chipBg: "#E4E1D8", nightChipBg: "#1F2A35", darkMode: true, darkSoftBg: "#17212B", darkPageBg: "#0A1016" };
export const THEMES = [{ id: "site", name: "Fat Fish site", hint: "Paper, ink and night bands, red and teal cues: matches fatfishmedia.com.", settings: SITE_SETTINGS }, { id: "classic", name: "Classic", hint: "White card on light grey.", settings: DEFAULT_SETTINGS }];
export const BANDS = [["", "None"], ["soft", "Soft"], ["night", "Night"]];
const MONO = "'SF Mono', Menlo, Consolas, 'Courier New', monospace";
export const SOCIAL_KINDS = { website: "Website", linkedin: "LinkedIn", instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", x: "X" };

const uid = () => "b" + Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const num = (v, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : d);

// Palette: what a person can add. `preset` tweaks a block's defaults (a logo is a small centred image).
export const PALETTE = [
  { type: "image", label: "Logo", icon: "Sparkles", preset: { width: 36, padTop: 24, padBottom: 12 } },
  { type: "image", label: "Image", icon: "Image" },
  { type: "heading", label: "Heading", icon: "Heading" },
  { type: "text", label: "Text", icon: "AlignLeft" },
  { type: "button", label: "Button", icon: "MousePointerClick" },
  { type: "divider", label: "Divider", icon: "Minus" },
  { type: "spacer", label: "Spacer", icon: "MoveVertical" },
  { type: "columns", label: "Two columns", icon: "Columns2" },
  { type: "eyebrow", label: "Eyebrow", icon: "Tag" },
  { type: "cues", label: "Cue list", icon: "ListOrdered" },
  { type: "facts", label: "Facts", icon: "Rows3" },
  { type: "quote", label: "Quote", icon: "Quote" },
  { type: "social", label: "Social links", icon: "Share2" },
  { type: "footer", label: "Footer", icon: "PanelBottom" },
  { type: "html", label: "Custom HTML", icon: "Code" },
];
export const BLOCK_LABEL = { image: "Image", heading: "Heading", text: "Text", button: "Button", divider: "Divider", spacer: "Spacer", columns: "Two columns", eyebrow: "Eyebrow", cues: "Cue list", facts: "Facts", quote: "Quote", social: "Social links", footer: "Footer", html: "Custom HTML" };

const cell = () => ({ src: "", alt: "", href: "", heading: "", html: "<p>A few words about it.</p>", buttonText: "", buttonHref: "" });
const DEFAULTS = {
  image: () => ({ src: "", alt: "", href: "", width: 100, align: "center", radius: 0, padTop: 0, padBottom: 0 }),
  heading: () => ({ text: "A headline that earns the open", level: 1, align: "left", color: "", padTop: 20, padBottom: 8 }),
  text: () => ({ html: "<p>Hi {{first_name}},</p><p>Write the story here. Keep it to the one thing you want them to do.</p>", align: "left", size: 16, color: "", padTop: 8, padBottom: 8 }),
  button: () => ({ text: "Learn more", href: "https://fatfishmedia.com", bg: "", color: "", align: "center", radius: 6, size: 16, full: false, padTop: 12, padBottom: 12 }),
  divider: () => ({ color: "#E4E4DF", thickness: 1, padTop: 12, padBottom: 12 }),
  spacer: () => ({ height: 24 }),
  columns: () => ({ gap: 20, cells: [cell(), cell()], padTop: 12, padBottom: 12 }),
  social: () => ({ links: [{ kind: "website", url: "https://fatfishmedia.com" }, { kind: "linkedin", url: "" }, { kind: "instagram", url: "" }], align: "center", padTop: 12, padBottom: 12 }),
  footer: () => ({ company: "Fatfish", address: "Salt Lake City, Utah", note: "You're receiving this because you're on Fatfish's list.", unsubscribeText: "Unsubscribe", align: "center", padTop: 20, padBottom: 20 }),
  html: () => ({ html: "<p style=\"margin:0\">Your HTML here.</p>" }),
  eyebrow: () => ({ text: "Salt Lake City · Live event production", align: "left", padTop: 28, padBottom: 0 }),
  cues: () => ({ items: [{ h: "Stage and scenic", p: "Drawn to scale for your venue and your program." }, { h: "Audio, video and LED", p: "From our own Salt Lake City inventory." }, { h: "Crew and show calling", p: "A producer and technicians from load-in to strike." }], padTop: 12, padBottom: 12 }),
  facts: () => ({ items: [{ k: "When", v: "Date" }, { k: "Where", v: "Venue, city" }], padTop: 12, padBottom: 12 }),
  quote: () => ({ text: "They made the day feel easy for everyone in the room.", name: "Client name", role: "Title, company", padTop: 16, padBottom: 16 }),
};
export function newBlock(type, preset = {}) { const make = DEFAULTS[type]; if (!make) throw new Error(`Unknown block type ${type}`); return { id: uid(), type, band: "", ...make(), ...preset }; }
export function cloneBlock(b) { const copy = JSON.parse(JSON.stringify(b)); copy.id = uid(); return copy; }
export function emptyDesign(settings = DEFAULT_SETTINGS) { return { v: DESIGN_VERSION, settings: { ...settings }, blocks: [] }; }
// Repair a stored design: fill missing settings and block fields so old designs keep working.
export function normalizeDesign(d) {
  const out = { v: DESIGN_VERSION, settings: { ...DEFAULT_SETTINGS, ...(d?.settings || {}) }, blocks: [] };
  for (const b of d?.blocks || []) { if (!DEFAULTS[b?.type]) continue; const base = DEFAULTS[b.type](); const nb = { band: "", ...base, ...b, id: b.id || uid() }; if (["cues", "facts"].includes(b.type)) nb.items = Array.isArray(b.items) ? b.items : base.items; if (b.type === "columns") nb.cells = (b.cells || base.cells).slice(0, 2).map(c => ({ ...cell(), ...c })); while (b.type === "columns" && nb.cells.length < 2) nb.cells.push(cell()); out.blocks.push(nb); }
  return out;
}

// Starter layouts, each a fresh set of blocks.
export const STARTERS = [
  { id: "blank", name: "Blank", hint: "Start from nothing.", make: () => [] },
  { id: "newsletter", name: "Newsletter", hint: "Logo, headline, story, two features, social links, footer.", make: () => [
    newBlock("image", PALETTE[0].preset), newBlock("heading"), newBlock("text"), newBlock("image"), newBlock("button"), newBlock("divider"),
    newBlock("columns", { cells: [{ ...cell(), heading: "Recent work" }, { ...cell(), heading: "Coming up" }] }), newBlock("divider"), newBlock("social"), newBlock("footer"),
  ] },
  { id: "announcement", name: "Announcement", hint: "One image, one message, one button.", make: () => [newBlock("image", PALETTE[0].preset), newBlock("image"), newBlock("heading", { align: "center" }), newBlock("text", { align: "center" }), newBlock("button"), newBlock("footer")] },
  { id: "recap", name: "Event recap", hint: "Headline, photo, the story, three takeaways, a thank-you.", make: () => [
    newBlock("image", PALETTE[0].preset), newBlock("heading", { text: "That's a wrap on {{event}}" }), newBlock("image"),
    newBlock("text", { html: "<p>Hi {{first_name}},</p><p>Thank you for having us. Here is what we built together, by the numbers.</p>" }),
    newBlock("columns", { cells: [{ ...cell(), heading: "By the numbers", html: "<ul><li>2 stages</li><li>4 cameras</li><li>1,200 guests</li></ul>" }, { ...cell(), heading: "Next time", html: "<p>Let's talk about the next one while it's fresh.</p>", buttonText: "Book a call", buttonHref: "https://fatfishmedia.com" }] }),
    newBlock("divider"), newBlock("footer"),
  ] },
];

// The site look: logo on a night band, a cue-lamp eyebrow, a display headline, the story, cues, a quote, a night close.
const LOGO_WHITE = "https://frjzevqeyhesymilpjqo.supabase.co/storage/v1/object/public/email-assets/newsletters/naaco-2027/fatfish-logo-white.png";
STARTERS.push({ id: "site", name: "Fat Fish site", hint: "Matches fatfishmedia.com: night bands, cue numbers, one quote, one button.", settings: SITE_SETTINGS, make: () => [
  newBlock("image", { band: "night", src: LOGO_WHITE, alt: "Fat Fish Media", width: 22, align: "left", padTop: 28, padBottom: 28 }),
  newBlock("eyebrow", { text: "Live event production · Salt Lake City" }),
  newBlock("heading", { text: "A headline that earns the open", padTop: 12, padBottom: 12 }),
  newBlock("image"),
  newBlock("text", { html: "<p>Hi {{first_name}},</p><p>Say the one thing you want them to know, in the words an event manager would use.</p>" }),
  newBlock("cues"),
  newBlock("quote", { band: "soft", padTop: 28, padBottom: 28 }),
  newBlock("eyebrow", { band: "night", text: "Next step", padTop: 36 }),
  newBlock("heading", { band: "night", level: 2, text: "Tell us about the show" }),
  newBlock("button", { band: "night", text: "Talk to a producer  →", href: "https://www.fatfishmedia.com/contact", align: "left", radius: 999, padBottom: 32 }),
  newBlock("footer", { band: "night", company: "Fat Fish Media", address: "781 N 6715 W Suite 804, Salt Lake City, UT 84116", note: "You are receiving this because you work with Fat Fish or asked to hear from us.", padTop: 8, padBottom: 32 }),
] });

// ---- rich text ----------------------------------------------------------------------------------
// The text editor stores a small HTML subset. Anything else is flattened to its text (browser only).
const ALLOWED = { P: [], BR: [], B: [], STRONG: [], I: [], EM: [], U: [], A: ["href"], UL: [], OL: [], LI: [], SPAN: [] };
export function sanitizeHtml(html) {
  if (typeof DOMParser === "undefined") return String(html || "");
  const doc = new DOMParser().parseFromString(`<div>${html || ""}</div>`, "text/html");
  const walk = node => {
    let out = "";
    for (const ch of [...node.childNodes]) {
      if (ch.nodeType === 3) { out += esc(ch.nodeValue); continue; }
      if (ch.nodeType !== 1) continue;
      const tag = ch.tagName; const inner = walk(ch);
      if (tag === "DIV") { out += inner.trim() ? `<p>${inner}</p>` : ""; continue; }
      if (!(tag in ALLOWED)) { out += inner; continue; }
      if (tag === "BR") { out += "<br>"; continue; }
      const t = tag.toLowerCase();
      if (tag === "A") { const href = (ch.getAttribute("href") || "").trim(); const ok = /^(https?:\/\/|mailto:|\{\{)/i.test(href); out += ok ? `<a href="${esc(href)}">${inner}</a>` : inner; continue; }
      out += `<${t}>${inner}</${t}>`;
    }
    return out;
  };
  return walk(doc.body.firstChild).replace(/<p>\s*<\/p>/g, "").replace(/<p><br><\/p>/g, "");
}
export function textOfHtml(html) { return String(html || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim(); }
// Email clients need the styles on every tag: inline them into the stored subset.
function inlineRich(html, s, { size = 16, color = "", align = "left" } = {}) {
  const base = `margin:0 0 12px;font-family:${s.font};font-size:${size}px;line-height:1.5;color:${color || s.color};text-align:${align}`;
  const out = String(html || "")
    .replace(/<p>/g, `<p${color ? "" : ' class="ff-t"'} style="${base}">`)
    .replace(/<(ul|ol)>/g, `<$1 style="margin:0 0 12px;padding-left:24px;font-family:${s.font};font-size:${size}px;line-height:1.5;color:${color || s.color};text-align:${align}">`)
    .replace(/<li>/g, `<li style="margin:0 0 4px">`)
    .replace(/<a href=/g, `<a class="ff-lnk" style="color:${s.linkColor};text-decoration:underline" href=`);
  return /<(p|ul|ol)\b/.test(out) ? out : `<p${color ? "" : ' class="ff-t"'} style="${base}">${out}</p>`;
}

// ---- compile -------------------------------------------------------------------------------------
// A band paints the whole row; on a night band text, links, buttons and the accent all swap to the night colours.
export function bandSettings(band, s) {
  if (band === "night") return { ...s, color: s.nightColor, muted: s.nightMuted, line: s.nightLine, chipBg: s.nightChipBg, accent: s.nightAccent, linkColor: s.nightAccent, buttonBg: s.nightColor, buttonColor: s.nightBg, rowBg: s.nightBg };
  if (band === "soft") return { ...s, rowBg: s.softBg };
  return { ...s, rowBg: "" };
}
let rowBg = "", rowCls = "ff-row";
const row = (inner, pad = "", attrs = "") => `<tr><td class="${rowCls}"${attrs}${rowBg ? ` bgcolor="${esc(rowBg)}"` : ""} style="padding:${pad};${rowBg ? `background:${esc(rowBg)};` : ""}">${inner}</td></tr>`;
const pads = (b, s) => `${num(b.padTop, 0)}px ${s.padding}px ${num(b.padBottom, 0)}px`;
const SIZES = { 1: 32, 2: 24, 3: 20 };
function imageHtml(b, s, { width = s.width - 2 * s.padding, cls = "ff-full" } = {}) {
  if (!b.src) return "";
  const w = Math.round(width * Math.min(100, Math.max(5, num(b.width, 100))) / 100);
  const full = num(b.width, 100) >= 100 ? cls : "";
  const tag = src => `<img${full ? ` class="${full}"` : ""} src="${esc(src)}" alt="${esc(b.alt)}" width="${w}" style="display:block;width:${w}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;border-radius:${num(b.radius, 0)}px;" />`;
  const link = img => (b.href ? `<a href="${esc(b.href)}" target="_blank" style="text-decoration:none">${img}</a>` : img);
  // darkSrc: shown instead in mail apps that honour prefers-color-scheme (Apple Mail, Outlook); Gmail keeps the light one.
  if (b.darkSrc && s.darkMode) return `<div class="ff-lo">${link(tag(b.src))}</div><!--[if !mso]><!--><div class="ff-do" style="display:none;mso-hide:all;max-height:0;overflow:hidden;">${link(tag(b.darkSrc))}</div><!--<![endif]-->`;
  return link(tag(b.src));
}
function buttonHtml(b, s) {
  const bg = b.bg || s.buttonBg, color = b.color || s.buttonColor, href = b.href || "#";
  const w = b.full ? `width:100%;` : "";
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" align="${b.align || "center"}" style="${b.full ? "width:100%" : ""}"><tr><td class="${b.bg ? "" : "ff-btn"}" align="center" bgcolor="${esc(bg)}" style="border-radius:${num(b.radius, 6)}px;background:${esc(bg)};${w}"><a class="${b.color ? "" : "ff-btn-a"}" href="${esc(href)}" target="_blank" style="display:inline-block;padding:${num(b.radius, 6) >= 20 ? "14px 26px" : "12px 24px"};font-family:${s.font};font-size:${num(b.size, 16)}px;font-weight:${s.headingWeight === "500" ? "500" : "bold"};line-height:1.2;color:${esc(color)};text-decoration:none;border-radius:${num(b.radius, 6)}px;${w}box-sizing:border-box;">${esc(b.text || "Learn more")}</a></td></tr></table>`;
}
export function compileBlock(b, settings = DEFAULT_SETTINGS) {
  const s = { ...bandSettings(b.band, { ...DEFAULT_SETTINGS, ...settings }), band: b.band || "" };
  rowBg = s.rowBg; rowCls = b.band === "night" ? "ff-night" : b.band === "soft" ? "ff-soft" : "ff-row";
  try { return compileInner(b, s); } finally { rowBg = ""; rowCls = "ff-row"; }
}
const rule = s => `border-top:1px solid ${esc(s.line)};`;
function compileInner(b, s) {
  switch (b.type) {
    case "image": { if (b.bleed) { const img = imageHtml(b, s, { width: s.width }); return img ? row(img, `${num(b.padTop, 0)}px 0 ${num(b.padBottom, 0)}px`, ` align="center"`) : ""; }
      const img = imageHtml(b, s); return img ? row(img, pads(b, s), ` align="${b.align || "center"}"`) : ""; }
    case "heading": { const l = num(b.level, 1); const size = l === 1 ? num(s.h1Size, 32) : SIZES[l] || 24; const track = l === 1 ? num(s.h1Tracking, 0) : l === 2 ? Math.min(0, num(s.h1Tracking, 0) / 2) : 0;
      return row(`<h${l} class="ff-h${l}${b.color ? "" : " ff-t"}" style="margin:0;font-family:${s.font};font-size:${size}px;line-height:${l === 1 ? 1.08 : 1.2};letter-spacing:${track}px;font-weight:${s.headingWeight || "bold"};color:${b.color || s.color};text-align:${b.align || "left"};">${esc(b.text)}</h${l}>`, pads(b, s)); }
    case "eyebrow": if (s.eyebrowStyle === "chip") return row(`<table role="presentation" border="0" cellpadding="0" cellspacing="0" align="${b.align === "center" ? "center" : "left"}"><tr><td class="ff-chip ff-t" bgcolor="${esc(s.chipBg)}" style="background:${esc(s.chipBg)};border-radius:999px;padding:6px 14px 6px 12px;font-family:${s.font};font-size:13px;line-height:18px;color:${s.color};"><span style="color:${s.band === "night" ? s.accent : "#DA291C"};font-size:10px;">&#9679;</span>&nbsp;&nbsp;${esc(b.text)}</td></tr></table>`, pads(b, s));
      return row(`<p class="ff-m" style="margin:0;font-family:${MONO};font-size:12px;line-height:1.4;letter-spacing:0.04em;color:${s.muted};text-align:${b.align || "left"};"><span style="color:${s.accent};">&#9679;</span>&nbsp;&nbsp;${esc(b.text)}</p>`, pads(b, s));
    case "cues": {
      const items = (b.items || []).filter(it => it.h || it.p);
      const tr = (it, i) => `<tr><td class="ff-r ff-a" valign="top" width="44" style="width:44px;padding:14px 0 14px;${rule(s)}font-family:${MONO};font-size:12px;line-height:22px;color:${s.accent};">${String(i + 1).padStart(2, "0")}</td><td class="ff-r" valign="top" style="padding:14px 0 14px;${rule(s)}">${it.h ? `<p class="ff-t" style="margin:0 0 4px;font-family:${s.font};font-size:17px;line-height:22px;font-weight:bold;color:${s.color};">${esc(it.h)}</p>` : ""}${it.p ? `<p class="ff-m" style="margin:0;font-family:${s.font};font-size:15px;line-height:22px;color:${s.muted};">${esc(it.p)}</p>` : ""}</td></tr>`;
      return items.length ? row(`<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">${items.map(tr).join("")}</table>`, pads(b, s)) : "";
    }
    case "facts": {
      const items = (b.items || []).filter(it => it.k || it.v);
      const tr = it => `<tr><td class="ff-r ff-m" valign="top" width="96" style="width:96px;padding:10px 12px 10px 0;${rule(s)}font-family:${MONO};font-size:12px;line-height:22px;color:${s.muted};">${esc(it.k)}</td><td class="ff-r ff-t" valign="top" style="padding:10px 0;${rule(s)}font-family:${s.font};font-size:15px;line-height:22px;color:${s.color};">${esc(it.v)}</td></tr>`;
      return items.length ? row(`<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">${items.map(tr).join("")}</table>`, pads(b, s)) : "";
    }
    case "quote": return b.text ? row(`<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td class="ff-abar" width="3" bgcolor="${esc(s.accent)}" style="width:3px;background:${esc(s.accent)};font-size:0;line-height:0;">&nbsp;</td><td style="padding:2px 0 2px 20px;"><p class="ff-t" style="margin:0 0 12px;font-family:${s.font};font-size:21px;line-height:1.4;color:${s.color};">&ldquo;${esc(b.text)}&rdquo;</p>${b.name ? `<p class="ff-t" style="margin:0;font-family:${s.font};font-size:14px;line-height:1.4;font-weight:bold;color:${s.color};">${esc(b.name)}</p>` : ""}${b.role ? `<p class="ff-m" style="margin:0;font-family:${s.font};font-size:13px;line-height:1.4;color:${s.muted};">${esc(b.role)}</p>` : ""}</td></tr></table>`, pads(b, s)) : "";
    case "text": return row(inlineRich(b.html, s, b), pads(b, s));
    case "button": return row(buttonHtml(b, s), pads(b, s));
    case "divider": return row(`<div class="${b.color ? "" : "ff-r"}" style="border-top:${num(b.thickness, 1)}px solid ${esc(b.color || s.line)};font-size:0;line-height:0;">&nbsp;</div>`, pads(b, s));
    case "columns": {
      const gap = num(b.gap, 20); const inner = s.width - 2 * s.padding; const colW = Math.floor((inner - gap) / 2);
      const cellHtml = (c, i) => {
        const parts = [];
        const img = imageHtml({ ...c, width: 100 }, s, { width: colW, cls: "ff-full" }); if (img) parts.push(`<div style="margin:0 0 12px">${img}</div>`);
        if (c.heading) parts.push(`<h3 style="margin:0 0 8px;font-family:${s.font};font-size:18px;line-height:1.3;font-weight:bold;color:${s.color};">${esc(c.heading)}</h3>`);
        if (c.html && textOfHtml(c.html)) parts.push(inlineRich(c.html, s, { size: 15 }));
        if (c.buttonText) parts.push(buttonHtml({ text: c.buttonText, href: c.buttonHref, align: "left", radius: num(s.radius, 6), size: 14 }, s));
        return `<td class="ff-col" width="${colW}" valign="top" style="width:${colW}px;vertical-align:top;padding:0 ${i === 0 ? gap / 2 : 0}px 0 ${i === 1 ? gap / 2 : 0}px;">${parts.join("")}</td>`;
      };
      return row(`<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr>${(b.cells || []).slice(0, 2).map(cellHtml).join("")}</tr></table>`, pads(b, s));
    }
    case "social": {
      const links = (b.links || []).filter(l => l.url).map(l => `<a class="ff-lnk" href="${esc(l.url)}" target="_blank" style="font-family:${s.font};font-size:13px;color:${s.linkColor};text-decoration:none;padding:${b.align === "left" ? "0 10px 0 0" : "0 8px"};">${esc(SOCIAL_KINDS[l.kind] || l.kind)}</a>`);
      return links.length ? row(`<div style="text-align:${b.align || "center"};">${links.join(`<span style="color:${s.muted};padding-right:${b.align === "left" ? 10 : 0}px">·</span>`)}</div>`, pads(b, s)) : "";
    }
    case "footer": {
      const line = `font-family:${s.font};font-size:12px;line-height:1.6;color:${s.muted};text-align:${b.align || "center"};margin:0;`;
      return row(`<p class="ff-m" style="${line}"><b>${esc(b.company)}</b>${b.address ? ` · ${esc(b.address)}` : ""}</p>${b.note ? `<p class="ff-m" style="${line}">${esc(b.note)}</p>` : ""}<p class="ff-m" style="${line}"><a class="ff-m" href="{{unsubscribe_url}}" style="color:${s.muted};text-decoration:underline;">${esc(b.unsubscribeText || "Unsubscribe")}</a></p>`, pads(b, s));
    }
    case "html": return row(String(b.html || ""), `0 ${s.padding}px`);
    case "spacer": return rowBg ? `<tr><td bgcolor="${esc(rowBg)}" style="background:${esc(rowBg)};font-size:0;line-height:0;height:${num(b.height, 24)}px;">&nbsp;</td></tr>` : `<tr><td style="font-size:0;line-height:0;height:${num(b.height, 24)}px;">&nbsp;</td></tr>`;
    default: return "";
  }
}
// Dark mode for mail apps that ask (Apple Mail, Outlook apps and web via [data-ogsc]/[data-ogsb]). Gmail ignores
// this and inverts colours itself, so a design must also hold up under that (no dark logo on its own, for one).
function darkCss(s) {
  const rules = (p, q) => `
    ${p}.ff-page, ${p}.ff-page td.ff-row, ${p}.ff-wrap { background:${s.nightBg} !important; }
    ${p}.ff-page { background:${s.darkPageBg} !important; }
    ${p}td.ff-soft { background:${s.darkSoftBg} !important; }
    ${q}.ff-t { color:${s.nightColor} !important; }
    ${q}.ff-m { color:${s.nightMuted} !important; }
    ${q}.ff-a, ${q}.ff-lnk { color:${s.nightAccent} !important; }
    ${p}.ff-abar { background:${s.nightAccent} !important; }
    ${p}.ff-r { border-color:${s.nightLine} !important; }
    ${p}.ff-chip { background:${s.nightChipBg} !important; }
    ${p}.ff-btn { background:${s.nightColor} !important; }
    ${q}.ff-btn-a { color:${s.nightBg} !important; }`;
  return `
  @media (prefers-color-scheme: dark) {${rules("", "")}
    .ff-lo { display:none !important; }
    .ff-do { display:block !important; max-height:none !important; overflow:visible !important; }
  }
  ${rules("[data-ogsb] ", "[data-ogsc] ").replace(/\[data-ogsb\] \.ff-page \{[^}]*\}/, "")}`;
}
export function compile(design, { preheader = "", title = "" } = {}) {
  const d = normalizeDesign(design); const s = d.settings;
  const body = d.blocks.map(b => compileBlock(b, s)).join("\n");
  const pre = preheader ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(preheader)}${"&nbsp;&zwnj;".repeat(40)}</div>` : "";
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="x-apple-disable-message-reformatting" />${s.darkMode ? `
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />` : ""}
<title>${esc(title)}</title>
<style>
  body { margin:0; padding:0; -webkit-text-size-adjust:100%; }
  table { border-collapse:collapse; mso-table-lspace:0; mso-table-rspace:0; }
  img { -ms-interpolation-mode:bicubic; }
  @media only screen and (max-width: 620px) {
    .ff-wrap { width:100% !important; max-width:100% !important; }
    .ff-col { display:block !important; width:100% !important; max-width:100% !important; padding:0 0 16px 0 !important; }
    img.ff-full { width:100% !important; height:auto !important; }
    .ff-h1 { font-size:30px !important; letter-spacing:-0.5px !important; }
  }${s.darkMode ? darkCss(s) : ""}
</style>
</head>
<body class="ff-page" style="margin:0;padding:0;background:${esc(s.bg)};">
${pre}
<table role="presentation" class="ff-page" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${esc(s.bg)}" style="background:${esc(s.bg)};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="ff-wrap" width="${s.width}" border="0" cellpadding="0" cellspacing="0" bgcolor="${esc(s.contentBg)}" style="width:${s.width}px;max-width:100%;background:${esc(s.contentBg)};border-radius:${num(s.radius, 8)}px;overflow:hidden;">
${body}
</table>
</td></tr>
</table>
</body>
</html>`;
}
// Something to call the email when the name is still blank.
export function suggestName(design) { const h = (design?.blocks || []).find(b => b.type === "heading" && b.text); return h ? h.text.slice(0, 60) : ""; }
