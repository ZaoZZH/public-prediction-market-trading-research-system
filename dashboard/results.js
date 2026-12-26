"use strict";
const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const ink = "#e6edf3", ink2 = "#9aa4af", gain = "#1a9e6b", loss = "#eb6263", sum = "#7d8b9b", line = "#338ced";
const VENUES = { pm: ["Polymarket", "#338ced"], kalshi: ["Kalshi", "#e76624"] };
const MODES = ["live", "shadow", "replay"];

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children.filter((c) => c !== null && c !== undefined));
  return e;
}
const missing = (x) => x === null || x === undefined;
const signed = (x, d = 2) => { const t = Math.abs(x).toFixed(d); return (+t === 0 ? "" : x < 0 ? "−" : "+") + t; };
const usd = (x) => { if (missing(x)) return "–"; const t = signed(x), s = /^[+−]/.test(t) ? t[0] : ""; return s + "$" + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const cash = (x) => missing(x) ? "–" : "$" + x.toFixed(0);
const cents = (x) => missing(x) ? "–" : signed(x) + "¢";
const pct = (x) => missing(x) ? "–" : (100 * x).toFixed(1) + "%";
const count = (x) => Math.round(x).toLocaleString("en-US");
const day = (s) => s.slice(0, 10);
const tone = (x) => missing(x) || Math.abs(x) < 0.005 ? "" : x < 0 ? " down" : " up";
const verdict = (p) => missing(p.low) ? "too few matches" : p.low > 0 ? "above zero" : p.high < 0 ? "below zero" : "not resolved";
const range = (p) => missing(p.low) ? "" : `[${signed(p.low)}, ${signed(p.high)}]`;
const seconds = (h) => (/^\d+s$/.test(h) ? h.slice(0, -1) + " s" : h);
const after = (h) => (h === "0s" ? "at fill" : seconds(h));
const td = (t, c = "n") => el("td", { className: c }, t), th = (t, c = "n") => el("th", { className: c }, t);
const money = (x) => td(usd(x), "n" + tone(x)), cent = (x, c = "") => td(cents(x), "n" + tone(x) + c);

let runs = [], selected = "", open = null, group = "order";

// The runs of one strategy with the same settings: live, shadow, replay.
function groups() {
  const out = new Map();
  for (const r of runs) {
    if (!r.events_filled || ($("mode").value && r.mode !== $("mode").value)) continue;
    const key = r.strategy + " " + r.config_id;
    out.set(key, [...(out.get(key) || []), r]);
  }
  if (!out.has(selected)) selected = out.keys().next().value;
  return out;
}

// ---------------------------------------------------------------- by strategy and settings

// A mean with its 95 % interval; what does not fit the scale ends at the edge.
function interval(mean, low, high, half, w = 150) {
  const h = 18, x = (v) => w / 2 + (Math.max(-half, Math.min(half, v)) / half) * (w / 2 - 6);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", w); svg.setAttribute("height", h); svg.setAttribute("aria-hidden", "true");
  const add = (name, a) => { const e = document.createElementNS(NS, name); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); };
  add("line", { x1: w / 2, x2: w / 2, y1: 0, y2: h, stroke: "#6e7681", "stroke-width": 1 });
  if (!missing(low)) add("line", { x1: x(low), x2: x(high), y1: h / 2, y2: h / 2, stroke: ink2, "stroke-width": 2, "stroke-linecap": "round" });
  if (!missing(mean)) add("circle", { cx: x(mean), cy: h / 2, r: 4.5, fill: mean < 0 ? loss : gain, stroke: "#0d1117", "stroke-width": 2 });
  return svg;
}

function perEvent(p, half) {
  if (missing(p.per_event)) return td("–", "muted");
  return el("td", {}, el("div", { className: "ci", title: verdict(p) }, interval(p.per_event, p.low, p.high, half),
    el("span", {}, usd(p.per_event), el("br"), el("span", { className: "muted" }, range(p) || verdict(p)))));
}

function pickable(node, act) {
  return Object.assign(node, { tabIndex: 0, onclick: act, onkeydown: (e) => { if (e.key === "Enter") act(); } });
}

function table() {
  const all = groups(), shown = [...all.values()].flat();
  const half = Math.max(0.5, ...shown.flatMap((r) => [r.settled, r.marked].flatMap((p) => [p.per_event, p.low, p.high].map((v) => Math.abs(v ?? 0)))));
  const main = [...new Set(shown.map((r) => seconds(r.main)))].join(" / ");
  $("table").replaceChildren(el("thead", {}, el("tr", {}, th("Strategy and settings", ""), th("Mode", ""), th("Dates", ""), th("Matches with a fill / run"),
    th("Settled P&L per match, 95% interval", "gap"), th(`P&L ${main} after the fill, per match`, ""), th("Settled total"), th("Per contract"), th("Worst match"), th("Peak cash"))),
  ...[...all].map(([key, rs]) => {
    const body = pickable(el("tbody", { className: "pick" }, ...rs.map((r, i) => el("tr", {},
      i ? null : el("td", { className: "wrap", rowSpan: rs.length }, el("b", {}, r.strategy), el("br"), el("span", { className: "muted" }, r.config)),
      td(el("span", { className: "mode " + r.mode }, r.mode), ""),
      el("td", {}, day(r.first), el("br"), el("span", { className: "muted" }, "to " + day(r.last))),
      el("td", { className: "n" }, `${count(r.events_filled)} / ${count(r.events_run)}`, r.events_flagged ? el("br") : null,
        r.events_flagged ? el("span", { className: "muted" }, `+${r.events_flagged} not counted`) : null),
      Object.assign(perEvent(r.settled, half), { className: "gap" }), perEvent(r.marked, half),
      r.settled.events ? money(r.settled.total) : td("–"), cent(r.settled.cents), td(usd(r.settled.worst)), td(cash(r.peak_cash))))),
    () => { selected = key; table(); detail(); matches(); });
    body.setAttribute("aria-current", key === selected);
    return body;
  }));
}

// ---------------------------------------------------------------- the selected settings

const axis = { axisLine: { lineStyle: { color: "#484f58" } }, axisTick: { show: false }, axisLabel: { color: ink2, fontSize: 11 }, splitLine: { lineStyle: { color: "#21262d" } } };
const tip = { backgroundColor: "#161b22", borderColor: "#30363d", textStyle: { color: ink, fontSize: 12 }, confine: true };
const charts = { detail: [], match: [] };
function chart(where, node, option) {
  const c = echarts.init(node);
  c.setOption({ animation: false, textStyle: { fontFamily: "inherit" }, ...option });
  charts[where].push(c);
  return c;
}
function clear(where) { charts[where].forEach((c) => c.dispose()); charts[where] = []; }
window.addEventListener("resize", () => Object.values(charts).flat().forEach((c) => c.resize()));
// ECharts tooltips take HTML, so names go in as nodes.
const tipNode = (value, label) => el("div", {}, el("b", {}, value), el("div", { style: `color:${ink2}` }, label));

// The settled P&L as steps that add up to it, in cents per contract.
function steps(r) {
  const h = r.horizons, last = h[h.length - 1], s = r.settled, contracts = 100 * s.total / s.cents;
  const sec = (x) => (/^\d+s$/.test(x) ? x.slice(0, -1) : null);
  const names = { [h[0]]: ["instant", "Our price to the mid at the fill"], result: [sec(last) ? `>${sec(last)} s` : `after ${last}`, `Mid at ${last} to the final result`], fee: ["fees", "Fees"], rewards: ["rewards", "Rewards"] };
  h.slice(1).forEach((b, i) => { names[b] = [sec(h[i]) && sec(b) ? `${sec(h[i])}–${sec(b)} s` : `${h[i]} to ${b}`, `Mid at ${h[i]} to mid at ${b}`]; });
  let at = 0;
  const out = Object.entries(r.ladder).filter(([k, v]) => k !== "rewards" || v).map(([k, v]) => {
    const c = 100 * v / contracts, from = at;
    at += c;
    return { label: names[k][0], name: names[k][1], usd: v, c, from, to: at };
  });
  return [...out, { label: "P&L", name: "Settled P&L", usd: s.total, c: s.cents, from: 0, to: s.cents, sum: true }];
}
// One scale for the runs shown side by side.
function scale(all) {
  const v = all.flatMap((x) => [x.from, x.to]), lo = Math.min(...v), hi = Math.max(...v), pad = 0.12 * (hi - lo);
  const raw = (hi - lo) / 5, ten = 10 ** Math.floor(Math.log10(raw)), step = ten * [1, 2, 5, 10].find((m) => m * ten >= raw);
  return { min: Math.floor((lo - pad) / step) * step, max: Math.ceil((hi + pad) / step) * step, interval: step };
}
function waterfall(node, bars, limits) {
  chart("detail", node, {
    grid: { left: 46, right: 8, top: 6, bottom: 24 },
    xAxis: { type: "category", data: bars.map((x) => x.label), ...axis, axisLine: { onZero: true, lineStyle: { color: "#6e7681" } }, axisLabel: { color: ink, fontSize: 11, interval: 0 }, splitLine: { show: false } },
    yAxis: { type: "value", ...limits, ...axis, axisLabel: { ...axis.axisLabel, formatter: (v) => (v < 0 ? "−" : "") + +Math.abs(v).toFixed(2) + "¢" } },
    tooltip: { ...tip, trigger: "item", formatter: (p) => tipNode(`${cents(bars[p.dataIndex].c)} per contract, ${usd(bars[p.dataIndex].usd)}`, bars[p.dataIndex].name) },
    series: [{
      type: "custom", encode: { x: 0, y: [1, 2] }, data: bars.map((x, i) => [i, x.from, x.to]),
      renderItem: (params, api) => {
        const i = params.dataIndex, b = bars[i], [x, from] = api.coord([i, b.from]), to = api.coord([i, b.to])[1], slot = api.size([1, 0])[0];
        const width = Math.min(52, slot * 0.66), top = Math.min(from, to), bottom = Math.max(from, to), up = b.c >= 0;
        return { type: "group", children: [
          { type: "rect", shape: { x: x - width / 2, y: top, width, height: Math.max(1, bottom - top) }, style: { fill: b.sum ? sum : up ? gain : loss } },
          b.sum ? null : { type: "line", silent: true, shape: { x1: x + width / 2, x2: x + slot - width / 2, y1: to, y2: to }, style: { stroke: "#6e7681", lineWidth: 1 } },
          { type: "text", silent: true, style: { text: signed(b.c), x, y: up ? top - 4 : bottom + 4, align: "center", verticalAlign: up ? "bottom" : "top", fill: ink, fontSize: 11 } },
        ].filter(Boolean) };
      },
    }],
  });
}
function running(node, r) {
  const few = r.curve.length <= 40;
  chart("detail", node, {
    grid: { left: 52, right: 56, top: 12, bottom: 24 },
    xAxis: { ...(few ? { type: "category", data: r.curve.map((c) => c.name) } : { type: "time" }), ...axis, splitLine: { show: false }, axisLabel: { ...axis.axisLabel, hideOverlap: true } },
    yAxis: { type: "value", ...axis, axisLabel: { ...axis.axisLabel, formatter: (v) => (v < 0 ? "−$" : "$") + Math.abs(v) } },
    tooltip: { ...tip, trigger: "axis", axisPointer: { type: "line", lineStyle: { color: "#6e7681" } }, formatter: (p) => { const c = r.curve[p[0].dataIndex]; return tipNode(`${usd(c.total)} so far, ${usd(c.settled)} here`, `${c.name}, ${day(c.start)}`); } },
    series: [{ type: "line", data: r.curve.map((c, i) => [few ? i : c.start, c.total]), symbol: "circle", symbolSize: 8, showSymbol: few, lineStyle: { width: 2, color: line }, itemStyle: { color: line, borderColor: "#0d1117", borderWidth: 2 },
      endLabel: { show: true, formatter: () => usd(r.settled.total), color: ink, fontSize: 11 }, markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: "#6e7681", type: "solid", width: 1 }, data: [{ yAxis: 0 }] } }],
  });
}

function detail() {
  const box = $("detail"), rs = groups().get(selected);
  clear("detail");
  box.hidden = !rs;
  if (!rs) return;
  const columns = rs.map(() => el("div")), rest = Object.entries(rs[0].settings).map(([k, v]) => `${k} ${v}`).join(", ");
  box.replaceChildren(el("h2", {}, rs[0].strategy), el("p", { title: rest }, rs[0].config, el("br"), rest), el("div", { className: "runs" }, ...columns), el("div", { id: "groups" }));
  const limits = scale(rs.flatMap((r) => (r.settled.events ? steps(r) : [])));
  rs.forEach((r, i) => {
    const tile = (label, value, sub) => el("div", { className: "tile" }, el("div", { className: "label" }, label), el("div", { className: "value" }, value), el("div", { className: "sub" }, sub || ""));
    const s = r.settled, m = r.marked, o = r.orders, ladder = el("div", { className: "chart" }), curve = el("div", { className: "chart" });
    columns[i].append(el("h3", {}, el("span", { className: "mode " + r.mode }, r.mode), ` ${day(r.first)} to ${day(r.last)}`),
      el("div", { className: "tiles" },
        tile("Settled P&L", usd(s.total), `${count(s.up)} of ${count(s.events)} matches up` + (r.events_open ? `, ${r.events_open} not settled` : "")),
        tile("Settled per match", usd(s.per_event), `${range(s)} ${verdict(s)}`),
        tile(`${seconds(r.main)} P&L per match`, usd(m.per_event), `${range(m)} ${verdict(m)}`),
        tile("Largest drawdown", usd(s.drawdown), `worst match ${usd(s.worst)}`),
        tile("Contracts", count(r.contracts), `${count(r.fills)} fills, ${pct(r.maker_share)} maker`),
        tile("Fees", "$" + r.fees.toFixed(2), `peak cash ${cash(r.peak_cash)}`),
        o ? tile("Contracts filled", pct(o.filled), `${count(o.sent)} orders, ${pct(o.rejected)} rejected, reply ${o.ack_ms.toFixed(0)} ms`) : null),
      el("div", { className: "charts" },
        el("div", {}, el("h3", {}, "Where the settled P&L comes from, ¢ per contract"), ladder),
        el("div", {}, el("h3", {}, "Settled P&L, running total in $"), curve)));
    if (s.events) waterfall(ladder, steps(r), limits);
    running(curve, r);
  });
  breakdown(rs);
}

// The fills taken apart one way, the runs next to each other.
function breakdown(rs) {
  const box = $("groups"), names = [...new Set(rs.flatMap((r) => Object.keys(r.groups)))];
  if (!names.includes(group)) group = names[0];
  const by = rs.map((r) => new Map((r.groups[group] || []).map((g) => [g.name, g])));
  const rows = [...new Set(["live", "replay", "shadow"].flatMap((m) => rs.flatMap((r, i) => (r.mode === m ? [...by[i].keys()] : []))))];
  const order = new Map(); // the order of the longest list, others behind
  [...by].sort((a, b) => b.size - a.size).forEach((g) => [...g.keys()].forEach((k) => { if (!order.has(k)) order.set(k, order.size); }));
  rows.sort((a, b) => order.get(a) - order.get(b));
  if (group === "month") rows.sort();
  const main = rs.map((r) => r.horizons.slice(0, r.horizons.indexOf(r.main) + 1));
  // The replay sets the scale; a few live matches can have intervals of any width.
  const sizes = by.flatMap((g, i) => [...g.values()].flatMap((x) => [x.cents[rs[i].main], ...(rs[i].mode === "replay" ? [x.low, x.high] : [])]).map((v) => Math.abs(v ?? 0)));
  const half = Math.min(4, Math.max(0.5, ...sizes));
  box.replaceChildren(el("div", { className: "bar" }, el("h3", {}, "Fills by"), ...names.map((n) => {
    const b = el("button", { onclick: () => { group = n; breakdown(rs); } }, n);
    b.setAttribute("aria-pressed", n === group);
    return b;
  }), el("span", { className: "small muted" }, `¢ per contract after fees, that long after the fill; the interval is over matches, drawn to ±${half.toFixed(1)}¢`)),
  el("div", { className: "scroll" }, el("table", {}, el("thead", {},
    el("tr", {}, th("", ""), ...rs.map((r, i) => Object.assign(el("th", { className: "gap", colSpan: main[i].length + 3 }, el("span", { className: "mode " + r.mode }, r.mode))))),
    el("tr", {}, th(group, ""), ...rs.flatMap((r, i) => [th("matches", "n gap"), th("fills"), th("contracts"), ...main[i].slice(0, -1).map((h) => th(after(h))), th(`${seconds(r.main)}, 95% interval`, "gap")]))),
  el("tbody", {}, ...rows.map((name) => el("tr", {}, td(name, ""), ...rs.flatMap((r, i) => {
    const g = by[i].get(name);
    if (!g) return [el("td", { className: "gap muted", colSpan: main[i].length + 3 }, "–")];
    const c = g.cents[r.main];
    return [td(count(g.events), "n gap"), td(count(g.fills)), td(count(g.contracts)), ...main[i].slice(0, -1).map((h) => cent(g.cents[h])),
      el("td", { className: "gap" }, el("div", { className: "ci" }, interval(c, g.low, g.high, half, 130), el("span", { className: tone(c) }, cents(c)), el("span", { className: "muted" }, range(g))))];
  })))))));
}

// ---------------------------------------------------------------- live matches

let onlyMine = false, sorting = ["start", -1];
function matches() {
  const live = runs.filter((r) => r.mode === "live");
  const rows = live.flatMap((r) => r.events.map((e) => ({ ...e, ...Object.fromEntries(Object.entries(e.after).map(([h, v]) => ["+" + h, v])), config: r.config, strategy: r.strategy, key: r.strategy + " " + r.config_id })))
    .filter((e) => !onlyMine || e.key === selected);
  const horizons = [...new Set(live.flatMap((r) => r.horizons.slice(0, r.horizons.indexOf(r.main) + 1)))];
  const columns = [["name", "Match", ""], ["start", "Kickoff (UTC)", ""], ["config", "Settings", ""], ["fills", "Fills"], ["contracts", "Contracts"], ...horizons.map((h) => ["+" + h, h === "0s" ? "At fill" : seconds(h)]),
    ["settled", "Settled"], ["pairs", "Pairs"], ["leftover", "Leftover"], ["fees", "Fees"], ["peak_cash", "Peak cash"], ["note", "Note", "gap"]];
  const [by, direction] = sorting;
  rows.sort((a, b) => (missing(a[by]) - missing(b[by])) || direction * (a[by] < b[by] ? -1 : a[by] > b[by] ? 1 : 0));
  const dollars = [...horizons.map((h) => "+" + h), "settled", "pairs", "leftover"];
  const cell = (e, k) => {
    if (k === "note") return el("td", { className: "wrap gap" }, e.flag ? el("b", {}, "Not counted. ") : null, e.flag ? `${e.flag}; ${e.note}` : e.note);
    if (k === "start") return td(e.start.slice(0, 16).replace("T", " "), "");
    if (k === "name" || k === "config") return td(k === "config" && live.some((r) => r.strategy !== live[0].strategy) ? `${e.strategy}: ${e.config}` : e[k], k === "config" ? "muted" : "");
    if (!e.fills) return td(k === "fills" ? "0" : "–");
    if (dollars.includes(k)) return e.flag ? td(usd(e[k])) : money(e[k]);
    return td(k === "fees" ? "$" + e.fees.toFixed(2) : k === "peak_cash" ? cash(e[k]) : count(e[k]));
  };
  const counted = rows.filter((e) => !e.flag && e.fills), total = (k) => counted.reduce((a, e) => a + (e[k] ?? 0), 0);
  $("matches").replaceChildren(el("table", {},
    el("thead", {}, el("tr", {}, ...columns.map(([k, title, c = "n"]) => {
      const head = pickable(th(title + (k === by ? (direction < 0 ? " ↓" : " ↑") : ""), c + " sort"), () => { sorting = [k, k === by ? -direction : c === "n" ? -1 : 1]; matches(); });
      head.setAttribute("aria-sort", k === by ? (direction < 0 ? "descending" : "ascending") : "none");
      return head;
    }))),
    el("tbody", {}, ...rows.map((e) => {
      const row = el("tr", { className: (e.fills ? "pick" : "") + (e.flag || !e.fills ? " muted" : "") }, ...columns.map(([k]) => cell(e, k)));
      if (e.fills) pickable(row, () => show(e));
      row.setAttribute("aria-current", e.event_id === open);
      return row;
    })),
    el("tfoot", {}, el("tr", {}, ...columns.map(([k]) => k === "name" ? td(`${counted.length} counted with a fill`, "") : dollars.includes(k) ? money(total(k)) : k === "fees" ? td("$" + total(k).toFixed(2)) : k === "fills" || k === "contracts" ? td(count(total(k))) : td(""))))));
  return rows;
}

// ---------------------------------------------------------------- one match

const clock = (s, fine) => {
  if (s < -5400) return `−${(-s / 3600).toFixed(1)} h`;
  const a = Math.abs(s), m = Math.floor(a / 60);
  return (s < 0 ? "−" : "") + m + (fine ? ":" + String(Math.floor(a % 60)).padStart(2, "0") : "′");
};
// [i, ...values] at every change -> one array per value with an entry for each step.
function expand(changes, n) {
  const out = changes[0].slice(1).map(() => new Array(n));
  changes.forEach(([i, ...values], k) => { const end = changes[k + 1]?.[0] ?? n; values.forEach((v, j) => out[j].fill(v, i, end)); });
  return out;
}

async function show(e, jump = true) {
  open = e.event_id;
  matches();
  history.replaceState(null, "", "#" + open);
  const box = $("match"), answer = await fetch(`matches/${open}.json`, { cache: "no-cache" }).catch(() => null);
  if (open !== e.event_id) return; // another one was picked meanwhile
  clear("match");
  $("pivot").hidden = $("hint").hidden = !answer?.ok; // the public site has no matches/
  box.hidden = !answer?.ok && !jump;
  if (!answer?.ok) { box.replaceChildren(el("h2", {}, e.name), el("p", {}, "The timeline and the fills of this match are not published.")); return; }
  const m = await answer.json(), n = m.points, x = Array.from({ length: n }, (_, i) => m.first + i * m.step);
  const outcomes = Object.keys(m.books), names = e.name.split(" - "), title = { home: `${names[0]} wins`, draw: "Draw", away: `${names[1] ?? "Away"} wins` };
  const H = m.horizons, yes = (leg) => / YES$/.test(leg), venue = (leg) => (leg.startsWith("Kalshi") ? "kalshi" : "pm");
  const position = Object.fromEntries(outcomes.map((o) => [o, new Array(n).fill(0)])), held = Object.fromEntries(outcomes.map((o) => [o, 0]));
  const fills = m.fills.map(([t, outcome, leg, price, size, fee, ...rest]) => {
    const side = yes(leg) ? 1 : -1, c = (v) => side * (v - price) - 100 * fee / size;
    held[outcome] += side * size;
    position[outcome].fill(held[outcome], Math.max(0, Math.ceil((t - m.first) / m.step)));
    return { t, outcome, leg, price, size, side, held: held[outcome], fee: 100 * fee / size, after: rest.slice(0, -1).map(c), settled: c(rest.at(-1)), usd: c(rest.at(-1)) * size / 100 };
  });
  const books = Object.fromEntries(outcomes.map((o) => [o, Object.fromEntries(Object.entries(m.books[o]).map(([v, b]) => [v, expand(b, n)]))]));
  const [pnl] = expand(m.pnl, n), final = m.scores.at(-1);

  // Per outcome the prices and under them our position, last the P&L; all on one time axis.
  const PRICE = 185, HELD = 44, PNL = 120, GAP = 26, grids = [], xAxis = [], yAxis = [], series = [];
  const most = Math.max(1, Math.ceil(Math.max(...fills.map((f) => Math.abs(f.held)))));
  let top = 40;
  const panel = (height, y) => {
    const i = grids.length;
    grids.push({ left: 52, right: 14, top, height });
    xAxis.push({ gridIndex: i, type: "value", min: "dataMin", max: "dataMax", ...axis, splitLine: { show: false }, axisLabel: { show: false }, axisPointer: { show: true, label: { show: false }, lineStyle: { color: "#6e7681" } } });
    yAxis.push({ gridIndex: i, type: "value", scale: true, ...axis, axisLine: { show: false }, nameTextStyle: { color: ink, align: "left", fontSize: 12, fontWeight: 600, padding: [0, 0, 0, -44] }, nameGap: 8, ...y });
    top += height + GAP;
    return i;
  };
  const steady = (i, name, data, color, more = {}) => ({ name, type: "line", xAxisIndex: i, yAxisIndex: i, step: "end", symbol: "none", silent: true, sampling: "minmax", lineStyle: { width: 1, color }, itemStyle: { color }, data: data.map((v, k) => [x[k], v]), ...more });
  const goals = m.scores.slice(1).map(([t, h, a]) => ({ xAxis: t, name: `${h}–${a}` }));
  const marks = (label) => ({ silent: true, symbol: "none", lineStyle: { color: ink2, type: "dashed", width: 1 }, label: { show: label, formatter: "{b}", color: ink, fontSize: 11, position: "end", distance: 2 }, data: goals });
  outcomes.forEach((o) => {
    const i = panel(PRICE, { name: `${title[o]}, ¢`, minInterval: 1, min: (v) => Math.max(0, Math.floor(v.min - 0.5)), max: (v) => Math.min(100, Math.ceil(v.max + 0.5)), axisLabel: { ...axis.axisLabel, formatter: (v) => +v.toFixed(1) } });
    const quotes = m.quotes.filter((q) => q[0] === o), ours = fills.filter((f) => f.outcome === o);
    series.push({ name: "Our order", type: "custom", xAxisIndex: i, yAxisIndex: i, clip: true, silent: true, itemStyle: { color: "#c9d1d9" }, encode: { x: [0, 1], y: 2 }, data: quotes.map((q) => [q[2], q[3], q[4]]), markLine: marks(true),
      renderItem: (_, api) => { const [a, y] = api.coord([api.value(0), api.value(2)]), [b] = api.coord([api.value(1), api.value(2)]); return { type: "rect", shape: { x: a, y: y - 2.5, width: Math.max(1.5, b - a), height: 5 }, style: { fill: "#c9d1d9", opacity: 0.55 } }; } });
    for (const [v, [bid, ask]] of Object.entries(books[o])) series.push(steady(i, `${VENUES[v][0]} bid and ask`, bid, VENUES[v][1]), steady(i, `${VENUES[v][0]} bid and ask`, ask, VENUES[v][1]));
    for (const v of ["pm", "kalshi"]) for (const s of [1, -1]) {
      const some = ours.filter((f) => venue(f.leg) === v && f.side === s);
      if (some.length) series.push({ name: `Bought ${s > 0 ? "YES" : "NO"} on ${VENUES[v][0]}`, type: "scatter", xAxisIndex: i, yAxisIndex: i, z: 5, symbol: "triangle", symbolRotate: s > 0 ? 0 : 180, symbolSize: 12, silent: true,
        itemStyle: { color: VENUES[v][1], borderColor: "#fff", borderWidth: 1.2 }, data: some.map((f) => [f.t, f.price]) });
    }
    top -= 8;
    const j = panel(HELD, { name: "position, contracts of YES", nameTextStyle: { color: ink2, align: "left", fontSize: 11, padding: [0, 0, 0, -44] }, nameGap: 3, min: -most, max: most, interval: most });
    series.push(steady(j, "Our position", position[o], sum, { areaStyle: { color: sum, opacity: 0.35, origin: "auto" }, markLine: marks(false) }));
  });
  const last = panel(PNL, { name: "P&L after fees, $", axisLabel: { ...axis.axisLabel, formatter: (v) => +v.toFixed(2) } });
  series.push(steady(last, "P&L", pnl, ink, { lineStyle: { width: 1.5, color: ink }, markLine: { ...marks(false), data: [...goals, { yAxis: 0, lineStyle: { type: "solid", color: "#6e7681" } }] } }));
  Object.assign(xAxis[last], { axisLabel: { ...axis.axisLabel, formatter: (v) => clock(v, v % 60 !== 0) } });

  const node = el("div", { style: `height:${top + 40}px` }), list = el("div", { className: "scroll", id: "fills" });
  let current = -1;
  const buttons = {
    "Our fills": () => zoom(fills[0].t - 120, fills.at(-1).t + 300), "Whole recording": () => zoom(x[0], x[n - 1]),
    "‹ Previous fill": () => focus(Math.max(0, current - 1)), "Next fill ›": () => focus(Math.min(fills.length - 1, current + 1)),
  };
  box.replaceChildren(
    el("div", { className: "bar" }, el("h2", {}, final ? `${names[0]} ${final[1]}–${final[2]} ${names[1]}` : e.name), el("span", { className: "small muted" }, `${e.start.slice(0, 16).replace("T", " ")} UTC · ${e.config} · ${e.flag ? "not counted: " + e.flag + "; " : ""}${e.note}`)),
    el("p", {}, el("b", { className: tone(m.settled) }, `Settled ${usd(m.settled)}`), ` = pairs ${usd(m.pairs)} (${+m.sets.toFixed(1)}) + leftover ${usd(m.leftover)} − fees $${m.fees.toFixed(2)}. `,
      `The P&L line marks every contract at the mean mid of the venues; it ends with our recording, sometimes before the final whistle. Times are since kickoff, half-time included. The feed reports a goal after the market has moved.`),
    el("div", { className: "match" }, el("div", {}, el("div", { className: "bar" }, ...Object.entries(buttons).map(([t, act]) => el("button", { onclick: act }, t)),
      el("span", { className: "small muted" }, "Drag to move, Ctrl + wheel or the slider to zoom, click a fill to see 90 s around it.")), node), list));

  const at = (t) => Math.max(0, Math.min(n - 1, Math.round((t - m.first) / m.step)));
  const legend = [...new Set(series.map((s) => s.name))].filter((s) => s !== "P&L" && s !== "Our position");
  const c = chart("match", node, {
    grid: grids, xAxis, yAxis, series, axisPointer: { link: [{ xAxisIndex: "all" }] },
    legend: { type: innerWidth < 700 ? "scroll" : "plain", data: legend.map((s) => ({ name: s, icon: s.startsWith("Bought YES") ? "path://M0 9L5 0L10 9Z" : s.startsWith("Bought NO") ? "path://M0 0L5 9L10 0Z" : "roundRect" })), top: 0, right: 8, itemHeight: 9, itemWidth: 14, itemGap: 14, textStyle: { color: ink2, fontSize: 11 }, inactiveColor: "#484f58" },
    dataZoom: [{ type: "slider", xAxisIndex: xAxis.map((_, i) => i), filterMode: "weakFilter", bottom: 4, height: 18, borderColor: "#30363d", showDataShadow: false, showDetail: false, fillerColor: "rgba(51,140,237,0.2)" },
      ...(matchMedia("(pointer: coarse)").matches ? [] : [{ type: "inside", xAxisIndex: xAxis.map((_, i) => i), filterMode: "weakFilter", zoomOnMouseWheel: "ctrl", moveOnMouseWheel: false }])],
    tooltip: { ...tip, trigger: "axis", formatter: (p) => {
      const t = p[0].axisValue, k = at(t), cell = (v) => (missing(v) ? "–" : +v.toFixed(1) + "");
      return el("table", { className: "tip" }, el("tr", {}, el("td", {}, el("b", {}, clock(x[k], true))), td("P&L", "muted n"), el("td", {}, usd(pnl[k]))), ...outcomes.flatMap((o) => [
        el("tr", {}, el("td", { colSpan: 2 }, title[o]), td(`position ${+position[o][k].toFixed(1)}`, "muted")),
        ...Object.entries(books[o]).map(([v, [bid, ask]]) => el("tr", {}, el("td", { style: `color:${VENUES[v][1]}` }, VENUES[v][0]), td(`${cell(bid[k])} / ${cell(ask[k])}`),
          td(m.quotes.filter((q) => q[0] === o && venue(q[1]) === v && q[2] <= t && q[3] > t).map((q) => `ours ${yes(q[1]) ? "bid" : "ask"} ${cell(q[4])} × ${+q[5].toFixed(1)}`).join(", "), "")))]));
    } },
  });
  // Labels at whole minutes, or whole fractions of one.
  c.on("datazoom", () => {
    const { startValue: a, endValue: b } = c.getOption().dataZoom[0], every = [5, 10, 15, 30, 60, 120, 300, 600, 900, 3600, 21600].find((s) => (b - a) / s <= 12) ?? 86400;
    const customValues = Array.from({ length: Math.floor(b / every) - Math.ceil(a / every) + 1 }, (_, i) => (Math.ceil(a / every) + i) * every);
    c.setOption({ xAxis: xAxis.map((_, i) => (i === last ? { axisLabel: { customValues } } : {})) });
  });
  const zoom = (a, b) => c.dispatchAction({ type: "dataZoom", dataZoomIndex: 0, startValue: Math.max(x[0], a), endValue: Math.min(x[n - 1], b) });
  const focus = (i) => {
    current = i;
    zoom(fills[i].t - 30, fills[i].t + 60);
    list.querySelectorAll("tbody tr").forEach((r) => { const on = +r.dataset.i === i; r.setAttribute("aria-current", on); if (on) list.scrollTop = Math.max(0, r.offsetTop - 120); });
  };

  let order = ["t", 1];
  const columns = [["t", "Time", (f) => td(clock(f.t, true), "")], ["outcome", "Outcome", (f) => td(f.outcome, "")], ["leg", "Order", (f) => td(f.leg, "")], ["price", "Price", (f) => td(+f.price.toFixed(1) + "¢")], ["size", "Size", (f) => td(+f.size.toFixed(1) + "")],
    ["held", "Position", (f) => td(+f.held.toFixed(1) + "")], ...H.map((h, i) => [i, after(h), (f) => cent(f.after[i])]), ["settled", "result", (f) => cent(f.settled)], ["usd", "P&L", (f) => money(f.usd)]];
  const value = (f, k) => (typeof k === "number" ? f.after[k] : f[k]);
  const fillTable = () => list.replaceChildren(el("table", {}, el("thead", {}, el("tr", {}, ...columns.map(([k, name]) => pickable(th(name + (k === order[0] ? (order[1] < 0 ? " ↓" : " ↑") : ""), (["t", "outcome", "leg"].includes(k) ? "" : "n") + " sort"),
    () => { order = [k, k === order[0] ? -order[1] : 1]; fillTable(); })))),
  el("tbody", {}, ...fills.map((f, i) => [f, i]).sort(([a], [b]) => order[1] * (value(a, order[0]) < value(b, order[0]) ? -1 : value(a, order[0]) > value(b, order[0]) ? 1 : 0)).map(([f, i]) => {
    const row = pickable(el("tr", { className: "pick" }, ...columns.map(([, , cell]) => cell(f))), () => focus(i));
    row.dataset.i = i;
    row.setAttribute("aria-current", i === current);
    return row;
  }))));
  fillTable();
  c.resize();
  buttons["Our fills"]();
  if (jump) box.scrollIntoView({ behavior: "smooth" });
}

fetch("results.json", { cache: "no-cache" }).then((x) => { if (!x.ok) throw new Error(x.status); return x.json(); }).then((d) => {
  // Settings that traded come first, live before shadow before replay.
  runs = d.runs.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode));
  for (const m of new Set(runs.map((r) => r.mode))) $("mode").append(el("option", { value: m }, m));
  $("generated").textContent = "computed " + d.generated.slice(0, 16).replace("T", " ") + " UTC, after a match day";
  $("mode").onchange = () => { table(); detail(); matches(); };
  const only = (mine) => () => { onlyMine = mine; $("all").setAttribute("aria-pressed", !mine); $("mine").setAttribute("aria-pressed", mine); matches(); };
  $("all").onclick = only(false); $("mine").onclick = only(true);
  table(); detail();
  const rows = matches(), wanted = rows.find((e) => e.event_id === location.hash.slice(1)), first = wanted || rows.find((e) => e.fills && !e.flag);
  if (first) show(first, Boolean(wanted));
}).catch((e) => { $("intro").textContent = "No results yet (" + e.message + "). Run: python -m evaluation"; });
