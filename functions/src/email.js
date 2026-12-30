"use strict";
// Daily report, step 4: the EMAIL. Plain code: the report model of step 3 goes in, { subject, html, text, preheader } comes out. No network, no clock.
// The look is the approved mock (https://claude.ai/artifact/1tr424K1hrHa7hZgkXdubC), but built for email programs: HTML TABLES with INLINE styles only
// (Gmail and Outlook ignore flex, grid, svg, style blocks and classes). The bar charts are table cells with set heights. Every piece of text is escaped.
//
//   renderEmail(model, { sendTime: "08:00" })

const { money } = require("./digest");

const INK = "#3A3548", MUTED = "#5E5870", LINE = "#EDE3DC", PAGE = "#EFE9E3", BORDER = "#E5DCD5", FOOT = "#FBF6F0", BAND = "#F4ECE4", RED = "#8A2F2A", LINK = "#A4524D", AXIS = "#D9D2CC";
const TONE = {
  ok: { bg: "#E3EFDF", bd: "#B7D3AE", dark: "#2F4A2A" },
  check: { bg: "#FFF4D6", bd: "#E7C873", dark: "#7A5200" },
  action: { bg: "#FAE3DF", bd: "#E8B9B4", dark: "#8A2F2A" },
};
const COLOR = { stories: "#7E9E77", words: "#2F5FA8", unsplit: "#B8B2AC", errors: "#C4605A" };   // stories sage, new words navy (they differ in lightness), not split grey, errors rose
const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CONSOLE = "https://console.firebase.google.com/";
const BAR_H = 60;   // the height of the tallest bar, in pixels

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const dayNum = (day) => +day.slice(8);
const monthOf = (day) => MONTH[+day.slice(5, 7) - 1];
const short = (day) => `${dayNum(day)} ${monthOf(day)}`;   // 30 Dec
const range = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? `${monthOf(a)} ${dayNum(a)} to ${dayNum(b)}` : `${monthOf(a)} ${dayNum(a)} to ${monthOf(b)} ${dayNum(b)}`);   // Dec 8 to 21 / Dec 21 to Jan 3
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

// ---- the two lines under a money number: where it went ----
function splitLines(s, kind, since) {
  const lines = [["Stories", s.stories], ["New words", s.words]];
  if (s.partial) lines.push(kind === "month" && since ? ["Split since", short(since)] : ["Not split", money(s.unsplitUsd)]);
  return lines.map(([k, v]) => (k === "Split since" ? `${k} ${esc(v)}` : `${k}: <b style="color:${INK}">${esc(v)}</b>`)).join("<br>");
}
function tile(key, label, value, red, linesHtml) {
  return `<td width="33%" valign="top" style="width:33%;padding:0 8px 0 0;font-family:${FONT}">
<div style="font-size:12px;line-height:16px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:${MUTED}">${esc(label)}</div>
<div data-tile="${key}" style="font-size:28px;line-height:36px;font-weight:700;color:${red ? RED : INK}">${esc(value)}</div>${linesHtml ? `
<div style="margin-top:6px;font-size:13px;line-height:20px;color:${MUTED}">${linesHtml}</div>` : ""}
</td>`;
}

// ---- the problem rows ----
function rowsHtml(rows) {
  if (!rows.length) return "";
  const cells = rows.map((r, i) => {
    const edge = i < rows.length - 1 ? `border-bottom:1px solid ${LINE};` : "";
    return `<tr data-row="${esc(r.kind)}"><td valign="top" width="38" style="width:38px;padding:12px 0;${edge}font-size:17px;line-height:22px;font-weight:700;color:${INK}">${r.n}×</td>
<td valign="top" style="padding:12px 0;${edge}font-family:${FONT}">
<div style="font-size:15px;line-height:20px;font-weight:600;color:${INK}">${esc(r.what)}</div>
<div style="margin-top:2px;font-size:14px;line-height:20px;color:${MUTED}">${esc(r.why)}</div>
<div style="margin-top:3px;font-size:13px;line-height:18px;color:${MUTED}"><b style="color:${INK}">Who:</b> ${esc(r.who)}</div>
</td></tr>`;
  }).join("\n");
  return `<tr><td style="border-top:1px solid ${LINE};padding:4px 20px 6px"><table ${TABLE} width="100%" style="width:100%">\n${cells}\n</table></td></tr>`;
}

// ---- the bar charts ----
// The parts of one bar (top part first) as whole pixels that add up to the height of the bar. A new-words sliver is at least 2 px, any part at least 1 px.
function segments(parts, totalUsd, max) {
  const used = parts.filter((p) => p.v > 1e-7);
  if (!(totalUsd > 0) || !used.length) return [];
  const T = Math.max(1, Math.round(totalUsd / max * BAR_H));
  const list = used.map((p) => { const min = p.k === "words" ? 2 : 1; return { k: p.k, min, h: Math.max(min, Math.round(p.v / max * BAR_H)) }; });
  let diff = T - list.reduce((a, s) => a + s.h, 0);
  while (diff !== 0) {
    const s = [...list].sort((a, b) => b.h - a.h).find((x) => (diff < 0 ? x.h > x.min : true));
    if (!s) break;
    const step = diff < 0 ? Math.max(diff, -(s.h - s.min)) : diff;
    s.h += step; diff -= step;
  }
  return list.map(({ k, h }) => ({ k, h }));
}

// kind: "cost" or "errors". days: the 14 days of the model. value(d): the number the bar is drawn for. parts(d): its parts (top first). fmt: the label text.
function chartHtml({ kind, title, days, value, parts, fmt, legend, first }) {
  const max = Math.max(...days.map(value), 0), reportIdx = days.length - 1;
  const maxIdx = max > 0 ? days.findIndex((d) => value(d) === max) : -1;
  const labelIdx = new Set([reportIdx]);
  if (maxIdx >= 0 && Math.abs(maxIdx - reportIdx) >= 2) labelIdx.add(maxIdx);   // a label right next to the report day's would touch it
  const colW = (100 / days.length).toFixed(2);
  const cols = days.map((d, i) => {
    const rep = d.isReport, segs = max > 0 ? segments(parts(d), value(d), max) : [];
    const stack = segs.length
      ? `<table ${TABLE} align="center" width="62%" style="width:62%;max-width:22px;margin:0 auto">${segs.map((s) => `<tr><td data-seg="${s.k}" height="${s.h}" bgcolor="${COLOR[s.k]}" style="height:${s.h}px;line-height:1px;font-size:1px;background:${COLOR[s.k]}">&nbsp;</td></tr>`).join("")}</table>`
      : "&nbsp;";
    const label = labelIdx.has(i) ? `<span data-label style="font-weight:${rep ? 700 : 400}">${esc(fmt(value(d)))}</span>` : "&nbsp;";
    return `<td data-chart="${kind}" data-day="${d.day}" width="${colW}%" valign="top" ${rep ? `bgcolor="${BAND}" ` : ""}style="width:${colW}%;${rep ? `background:${BAND};border-radius:6px;` : ""}">
<table ${TABLE} width="100%" style="width:100%">
<tr><td height="16" align="center" valign="bottom" style="height:16px;font-size:11px;line-height:16px;white-space:nowrap;color:${rep ? INK : MUTED}">${label}</td></tr>
<tr><td height="${BAR_H}" align="center" valign="bottom" style="height:${BAR_H}px;border-bottom:1px solid ${AXIS}">${stack}</td></tr>
<tr><td height="18" align="center" style="height:18px;font-size:11px;line-height:18px;font-weight:${rep ? 700 : 400};color:${rep ? INK : MUTED}">${d.initial}</td></tr>
</table></td>`;
  }).join("\n");
  const lg = legend.map((l) => `<span style="white-space:nowrap"><span style="color:${l.c}">■</span>&nbsp;${esc(l.t)}</span>`).join(" &nbsp; ");
  return `<tr><td style="${first ? `border-top:1px solid ${LINE};` : ""}padding:${first ? "16px" : "14px"} 20px ${first ? "6px" : "18px"}">
<table ${TABLE} width="100%" style="width:100%"><tr>
<td style="padding-bottom:6px;font-size:13px;line-height:18px;font-weight:700;color:${INK}">${esc(title)} <span style="font-weight:400;color:${MUTED}">· ${esc(range(days[0].day, days[days.length - 1].day))}</span></td>
<td align="right" style="padding-bottom:6px;font-size:12px;line-height:18px;color:${MUTED}">${lg}</td>
</tr></table>
<table ${TABLE} width="100%" style="width:100%;table-layout:fixed"><tr>
${cols}
</tr></table>
</td></tr>`;
}

function chartsHtml(model) {
  const days = model.charts.days, anyUnsplit = days.some((d) => d.unsplitUsd > 0.005);
  const legend = [{ c: COLOR.stories, t: "Stories" }, { c: COLOR.words, t: "New words" }];
  if (anyUnsplit) legend.push({ c: COLOR.unsplit, t: "Not split yet" });
  return chartHtml({ kind: "cost", title: "AI cost per day", days, value: (d) => d.costUsd, fmt: money, legend, first: true,
      parts: (d) => [{ k: "words", v: d.wordsUsd }, { k: "stories", v: d.storiesUsd }, { k: "unsplit", v: d.unsplitUsd }] })
    + chartHtml({ kind: "errors", title: "Errors per day", days, value: (d) => d.errors, fmt: String, legend: [{ c: COLOR.errors, t: "Errors" }], first: false,
      parts: (d) => [{ k: "errors", v: d.errors }] });
}

// ---- the whole email ----
function renderHtml(model, sendTime) {
  const T = TONE[model.status] || TONE.ok, t = model.tiles, sp = model.split;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(model.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};font-family:${FONT};color:${INK}" bgcolor="${PAGE}">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${esc(model.sentence)}</div>
<table ${TABLE} width="100%" bgcolor="${PAGE}" style="width:100%;background:${PAGE}"><tr><td align="center" style="padding:20px 8px">
<table ${TABLE} data-card width="600" bgcolor="#FFFFFF" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid ${BORDER};border-radius:12px;border-collapse:separate;overflow:hidden;text-align:left">
<tr><td bgcolor="${T.bg}" style="background:${T.bg};border-bottom:1px solid ${T.bd};padding:22px 20px">
<div style="font-size:26px;line-height:31px;font-weight:800;letter-spacing:0.01em;color:${T.dark}">${esc(model.word)}</div>
<div style="margin-top:6px;font-size:17px;line-height:24px;color:${INK}">${esc(model.sentence)}</div>
</td></tr>
<tr><td style="padding:20px 20px 22px"><table ${TABLE} width="100%" style="width:100%;table-layout:fixed"><tr>
${tile("errors", "Errors", t.errors.value, t.errors.red, "")}
${tile("cost", "AI cost", t.cost.value, t.cost.red, splitLines(sp.day, "day"))}
${tile("month", "This month", t.month.value, false, splitLines(sp.month, "month", sp.month.since))}
</tr></table></td></tr>
${rowsHtml(model.rows)}
${chartsHtml(model)}
<tr><td bgcolor="${FOOT}" style="background:${FOOT};border-top:1px solid ${LINE};padding:14px 20px;font-size:12px;line-height:18px;color:${MUTED}">Sent ${esc(sendTime)} Israel time · <a href="${CONSOLE}" style="color:${LINK}">Firebase console</a></td></tr>
</table>
</td></tr></table>
</body>
</html>
`;
}

function renderText(model, sendTime) {
  const t = model.tiles, sp = model.split, days = model.charts.days;
  const split = (s, kind) => [`  Stories: ${s.stories}`, `  New words: ${s.words}`].concat(s.partial ? [kind === "month" && s.since ? `  Split since ${short(s.since)}` : `  Not split: ${money(s.unsplitUsd)}`] : []);
  const out = [model.subject, "", model.word, model.sentence, "",
    `ERRORS      ${t.errors.value}`,
    `AI COST     ${t.cost.value}`, ...split(sp.day, "day"),
    `THIS MONTH  ${t.month.value}`, ...split(sp.month, "month"), ""];
  if (model.rows.length) {
    for (const r of model.rows) out.push(`${r.n}×  ${r.what}`, `    ${r.why}`, `    Who: ${r.who}`, "");
  }
  const rg = range(days[0].day, days[days.length - 1].day);
  out.push(`AI cost per day, ${rg} (oldest first):`, "  " + days.map((d) => money(d.costUsd)).join(" "), "",
    `Errors per day, ${rg} (oldest first):`, "  " + days.map((d) => String(d.errors)).join(" "), "",
    `Sent ${sendTime} Israel time · Firebase console: ${CONSOLE}`);
  return out.join("\n") + "\n";
}

function renderEmail(model, opts) {
  const sendTime = (opts && typeof opts.sendTime === "string" && opts.sendTime) || "08:00";
  return { subject: model.subject, preheader: model.sentence, html: renderHtml(model, sendTime), text: renderText(model, sendTime) };
}

module.exports = { renderEmail };
