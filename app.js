"use strict";
const MEALS = [["breakfast","早餐"],["lunch","午餐"],["dinner","晚餐"],["snack","加餐"]];
const WD = ["日","一","二","三","四","五","六"];
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const pad = (n) => String(n).padStart(2, "0");
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const todayStr = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const addDays = (iso, n) => { const [y,m,d] = iso.split("-").map(Number); const dt = new Date(y, m - 1, d); dt.setDate(dt.getDate() + n); return todayStr(dt); };
const fmtLong = (iso) => { const [y,m,d] = iso.split("-").map(Number); return `${y}年${m}月${d}日 周${WD[new Date(y, m - 1, d).getDay()]}`; };
const fmtShort = (iso) => { const [y,m,d] = iso.split("-").map(Number); return `${m}月${d}日 周${WD[new Date(y, m - 1, d).getDay()]}`; };
const hmNow = () => pad(new Date().getHours()) + ":" + pad(new Date().getMinutes());
const mealLabel = (id) => (MEALS.find((m) => m[0] === id) || [, "加餐"])[1];
const filled = (r) => !!(r.text || "").trim() || (r.images || []).length;
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open("sizhang-pwa", 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("days")) d.createObjectStore("days");
      if (!d.objectStoreNames.contains("images")) d.createObjectStore("images");
      if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function req(store, mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const tx = d.transaction(store, mode);
    const out = fn(tx.objectStore(store));
    tx.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
    tx.onerror = () => rej(tx.error);
  }));
}
const getDay = (date) => db().then((d) => new Promise((res, rej) => { const q = d.transaction("days").objectStore("days").get(date); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }));
const putDay = (day) => db().then((d) => new Promise((res, rej) => { const tx = d.transaction("days", "readwrite"); tx.objectStore("days").put(day, day.date); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }));
const allDays = () => db().then((d) => new Promise((res, rej) => { const q = d.transaction("days").objectStore("days").getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }));
const listDates = () => db().then((d) => new Promise((res, rej) => { const q = d.transaction("days").objectStore("days").getAllKeys(); q.onsuccess = () => res(q.result.map(String)); q.onerror = () => rej(q.error); }));
const getImage = (id) => db().then((d) => new Promise((res) => { const q = d.transaction("images").objectStore("images").get(id); q.onsuccess = () => res(q.result || ""); q.onerror = () => res(""); }));
const putImage = (id, url) => db().then((d) => new Promise((res, rej) => { const tx = d.transaction("images", "readwrite"); tx.objectStore("images").put(url, id); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }));
const delImage = (id) => db().then((d) => new Promise((res) => { const tx = d.transaction("images", "readwrite"); tx.objectStore("images").delete(id); tx.oncomplete = () => res(); tx.onerror = () => res(); }));
const loadMeta = () => db().then((d) => new Promise((res) => { const q = d.transaction("kv").objectStore("kv").get("meta"); q.onsuccess = () => res(q.result || { remindAt: "21:50", lastExport: null }); q.onerror = () => res({ remindAt: "21:50", lastExport: null }); }));
const saveMeta = (m) => db().then((d) => new Promise((res) => { const tx = d.transaction("kv", "readwrite"); tx.objectStore("kv").put(m, "meta"); tx.oncomplete = () => res(); tx.onerror = () => res(); }));

function blank(date) { return { date, demo: false, summarySeen: false, meals: [{ id: uid(), meal: "breakfast", text: "", images: [] }], timeline: [], sparks: [], thanks: [] }; }
function sample(date) {
  return { date, demo: true, summarySeen: false,
    meals: [{ id: uid(), meal: "breakfast", text: "燕麦牛奶、水煮蛋、一小把核桃", images: [] }, { id: uid(), meal: "lunch", text: "番茄鸡蛋面", images: [] }],
    timeline: [{ id: uid(), time: "07:40", text: "起床，先喝了一杯温水", images: [] }, { id: uid(), time: "09:15", text: "把今天要盯的两三件事写下来", images: [] }, { id: uid(), time: "10:40", text: "走了一小段路，脑子比较安静", images: [] }],
    sparks: [{ id: uid(), text: "小资金不必追每一条新闻，守住两三只就够。", images: [] }, { id: uid(), text: "时间线左边只放时刻，右边只写一件事。", images: [] }],
    thanks: [{ id: uid(), text: "今天把早饭按时吃完了。", images: [] }] };
}
function formatEntry(day) {
  const lines = [fmtLong(day.date), ""];
  const block = (t, rows) => { lines.push(t, ...(rows.length ? rows : ["（空）"]), ""); };
  block("【吃了什么】", MEALS.map(([id]) => day.meals.find((m) => m.meal === id)).filter((m) => m && filled(m)).map((m) => mealLabel(m.meal) + "  " + (m.text.trim() || "（附图）")));
  block("【时间线】", day.timeline.filter((r) => r.time || filled(r)).slice().sort((a,b) => a.time.localeCompare(b.time)).map((r) => (r.time || "——") + "  " + (r.text.trim() || "（附图）")));
  block("【灵感】", day.sparks.filter(filled).map((r) => "· " + (r.text.trim() || "（附图）")));
  block("【感恩】", day.thanks.filter(filled).map((r) => "· " + (r.text.trim() || "（附图）")));
  return lines.join("\n").trim() + "\n";
}
function hasContent(day) { return day.meals.some(filled) || day.timeline.some((r) => r.time || filled(r)) || day.sparks.some(filled) || day.thanks.some(filled); }

let S = { day: null, meta: { remindAt: "21:50" }, tab: "today", focus: null, settings: false, month: "", marks: [], light: "" };
let tt;
function toast(t) { const e = $("#toast"); e.hidden = false; e.textContent = t; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2200); }

async function boot() {
  try {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
    const meta = await loadMeta();
    const date = todayStr();
    const dates = await listDates();
    let day = await getDay(date);
    if (!day) { day = dates.length ? blank(date) : sample(date); await putDay(day); }
    S.day = day; S.meta = meta; S.month = date.slice(0, 7);
    S.marks = [];
    for (const d of await listDates()) { const x = await getDay(d); if (x && hasContent(x)) S.marks.push(d); }
    if (day.date === todayStr() && !day.summarySeen && hmNow() >= meta.remindAt) { S.tab = "sheet"; day.summarySeen = true; await putDay(day); }
    render();
    arm();
  } catch {
    const app = document.querySelector("#app");
    if (app) app.innerHTML = `<header class="head"><div class="mid"><h1>四象日札</h1><p>这台浏览器没能打开本地记录。请换 Safari，关掉无痕模式再试。</p></div></header>`;
  }
}
function arm() {
  clearTimeout(arm.t);
  const [hh, mm] = (S.meta.remindAt || "21:50").split(":").map(Number);
  const target = new Date(); target.setHours(hh || 21, mm || 50, 0, 0);
  const wait = target.getTime() - Date.now();
  if (wait <= 0) return;
  arm.t = setTimeout(async () => {
    const date = todayStr();
    const day = (await getDay(date)) || blank(date);
    day.summarySeen = true; await putDay(day);
    S.day = day; S.tab = "sheet"; S.focus = null; S.settings = false;
    toast("到点了，今日四象成稿在这里");
    render();
  }, wait);
}
async function openDate(iso) {
  S.day = (await getDay(iso)) || blank(iso);
  S.tab = "today"; S.focus = null; S.month = iso.slice(0, 7);
  render();
}
async function saveQuiet(day) {
  S.day = day;
  await putDay(day);
  if (hasContent(day) && !S.marks.includes(day.date)) S.marks.push(day.date);
  if (!hasContent(day)) S.marks = S.marks.filter((d) => d !== day.date);
}
async function commit(day) {
  await saveQuiet(day);
  render();
}
async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = () => rej(new Error("read")); el.src = url; });
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  } finally { URL.revokeObjectURL(url); }
}
async function addFiles(files, apply) {
  const ids = [];
  for (const file of files) {
    try { const data = await compress(file); const id = uid(); await putImage(id, data); ids.push(id); }
    catch { toast("这张图读不了，请换相册里的 JPG 或 PNG"); }
  }
  if (ids.length) await apply(ids);
}

function photos(ids) {
  if (!ids.length) return "";
  return `<div class="thumbs">${ids.map((id) => `<img data-img="${esc(id)}" alt="">`).join("")}</div>`;
}
function fileBtn(key) { return `<label class="file">相册<input type="file" accept="image/*" multiple data-file="${esc(key)}"></label>`; }
function previewMeals(day) {
  const rows = day.meals.filter(filled);
  return rows.length ? rows.map((r) => mealLabel(r.meal) + "  " + (r.text.trim() || "附图")).join("\n") : "早餐还空着";
}
function previewTime(day) {
  const rows = day.timeline.filter((r) => r.time || filled(r)).sort((a,b) => a.time.localeCompare(b.time));
  return rows.length ? rows.slice(0, 3).map((r) => (r.time || "——") + "  " + (r.text.trim() || "附图")).join("\n") : "还没有记下时刻";
}
function previewNotes(rows, empty) {
  const hit = rows.filter(filled);
  return hit.length ? hit.slice(0, 2).map((r) => r.text.trim() || "附图").join("\n") : empty;
}

function viewToday() {
  const d = S.day;
  return `<div class="grid2">
    <button class="quad" data-focus="meals"><div class="kicker">食</div><b>吃了什么</b><div class="clamp">${esc(previewMeals(d))}</div></button>
    <button class="quad" data-focus="timeline"><div class="kicker">时</div><b>时间线</b><div class="clamp">${esc(previewTime(d))}</div></button>
    <button class="quad" data-focus="sparks"><div class="kicker">念</div><b>灵感</b><div class="clamp">${esc(previewNotes(d.sparks, "碎碎念先放这儿"))}</div></button>
    <button class="quad" data-focus="thanks"><div class="kicker">恩</div><b>感恩</b><div class="clamp">${esc(previewNotes(d.thanks, "一件很小的好事"))}</div></button>
  </div>
  ${d.demo ? `<div class="row"><p class="hint">示例页，可直接改，也可清空。</p><button class="btn ghost" data-act="blank">清空</button></div>` : ""}
  ${standalone() ? "" : `<p class="hint" style="margin-top:.8rem">Safari 底部分享 → 添加到主屏幕。桌面图标里的记录和浏览器里是分开的。</p>`}
  <button class="btn ghost block" data-act="settings">备份与 21:50 成稿</button>`;
}
function viewEditor() {
  const d = S.day, f = S.focus;
  const hint = f === "meals" ? "左边是餐次，右边写吃了什么。早餐会一直留在这页。" : f === "timeline" ? "左边是时刻，右边只写当时发生的一件事。" : f === "sparks" ? "想到什么就落一行，也可以只贴一张图。" : "很小的一件好事就够。";
  let body = "";
  if (f === "meals") {
    const meals = MEALS.map(([id]) => d.meals.find((m) => m.meal === id)).filter(Boolean);
    body = meals.map((r) => `<div class="split"><div><div class="label">${mealLabel(r.meal)}</div>${r.meal === "breakfast" ? "" : `<button class="hint" data-delmeal="${r.id}">去掉</button>`}</div><div><textarea data-meal="${r.id}" rows="2" placeholder="吃了什么">${esc(r.text)}</textarea>${photos(r.images)}${fileBtn("meal:" + r.id)}</div></div>`).join("");
    body += `<div class="row" style="justify-content:flex-start;flex-wrap:wrap">${MEALS.filter(([id]) => id !== "breakfast" && !d.meals.some((m) => m.meal === id)).map(([id, label]) => `<button class="btn ghost" data-addmeal="${id}">＋ ${label}</button>`).join("")}</div>`;
  } else if (f === "timeline") {
    const rows = d.timeline.slice().sort((a,b) => a.time.localeCompare(b.time));
    body = rows.map((r) => `<div class="split"><div><input class="time" type="time" data-time="${r.id}" value="${esc(r.time)}"><button class="icon" data-deltime="${r.id}" aria-label="删除">✕</button></div><div><textarea data-event="${r.id}" rows="2" placeholder="发生了什么">${esc(r.text)}</textarea>${photos(r.images)}${fileBtn("time:" + r.id)}</div></div>`).join("");
    body += `<button class="btn block" data-act="now">记现在</button>`;
  } else {
    const key = f === "sparks" ? "sparks" : "thanks";
    const rows = d[key];
    body = rows.map((r) => `<div class="card" style="margin-bottom:.7rem"><textarea data-note="${key}:${r.id}" rows="3" placeholder="${f === "sparks" ? "一个念头" : "今天感恩的一件小事"}">${esc(r.text)}</textarea>${photos(r.images)}<div class="row">${fileBtn("note:" + key + ":" + r.id)}<button class="icon" data-delnote="${key}:${r.id}" aria-label="删除">✕</button></div></div>`).join("");
    body += `<button class="btn block" data-addnote="${key}">再写一条</button>`;
  }
  return `<p class="hint">${hint}</p>${body}`;
}
function viewSheet() {
  const d = S.day;
  const due = d.date === todayStr() && hmNow() >= S.meta.remindAt;
  const line = (left, right, images) => `<div class="split" style="border:0;padding:.2rem 0"><div class="label seal">${esc(left)}</div><div>${esc(right || "（附图）")}${photos(images || [])}</div></div>`;
  const meals = MEALS.map(([id]) => d.meals.find((m) => m.meal === id)).filter((m) => m && filled(m));
  const times = d.timeline.filter((r) => r.time || filled(r)).sort((a,b) => a.time.localeCompare(b.time));
  const notes = (rows) => rows.filter(filled).map((r) => `<p>${esc(r.text.trim() || "（附图）")}</p>${photos(r.images)}`).join("") || `<p class="hint">还空着</p>`;
  return `<article class="card stack">
    <div class="row" style="align-items:flex-start"><div><div class="kicker">日札</div><h2 class="serif" style="margin:.2rem 0;font-size:1.5rem">${fmtLong(d.date)}</h2><p class="hint">${due ? "已过今晚的成稿时间" : "每晚 " + esc(S.meta.remindAt) + " 打开这页看全文"}</p></div><div class="stamp">日札</div></div>
    <button class="btn" data-act="copy">复制全文</button>
    <h3 class="serif">吃了什么</h3>${meals.length ? meals.map((m) => line(mealLabel(m.meal), m.text, m.images)).join("") : `<p class="hint">还空着</p>`}
    <h3 class="serif">时间线</h3>${times.length ? times.map((r) => line(r.time || "——", r.text, r.images)).join("") : `<p class="hint">还空着</p>`}
    <h3 class="serif">灵感</h3>${notes(d.sparks)}
    <h3 class="serif">感恩</h3>${notes(d.thanks)}
  </article>`;
}
function viewCal() {
  const [y, m] = S.month.split("-").map(Number);
  const padN = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const today = todayStr();
  let cells = "<div></div>".repeat(padN);
  for (let d = 1; d <= count; d++) {
    const iso = `${y}-${pad(m)}-${pad(d)}`;
    cells += `<button data-day="${iso}" class="${iso === today ? "today" : ""} ${S.marks.includes(iso) ? "mark" : ""}">${d}</button>`;
  }
  return `<div class="card"><div class="row"><button class="icon" data-month="-1" aria-label="上个月">‹</button><b class="serif">${y}年${m}月</b><button class="icon" data-month="1" aria-label="下个月">›</button></div>
  <div class="cal hint">${"一二三四五六日".split("").map((w) => `<div>${w}</div>`).join("")}</div><div class="cal">${cells}</div></div>`;
}
function viewSettings() {
  return `<section class="card stack"><h2 class="serif">每晚成稿</h2><p class="hint">到点如果这页还开着，会自动翻到今日成稿。手机把 App 完全划掉之后，网页没法自己推送；下次打开，只要过了这个时间，成稿会直接摊开。</p>
  <label class="row"><span>提醒时间</span><input class="time" style="width:auto" type="time" id="remind" value="${esc(S.meta.remindAt)}"></label></section>
  <section class="card stack" style="margin-top:.75rem"><h2 class="serif">数据在这台手机里</h2><p class="hint">${standalone() ? "你是从主屏幕图标打开的。这里的记录和 Safari 里不是同一份。" : "还没添加到主屏幕。Safari 里写的，和以后桌面图标里的是分开的。"} 请偶尔导出。</p>
  <button class="btn" data-act="export">导出备份</button><label class="btn ghost" style="margin-top:.5rem">从备份恢复<input id="imp" type="file" accept="application/json,.json" hidden></label></section>`;
}

function render() {
  const d = S.day;
  if (!d) { $("#app").innerHTML = `<header class="head"><div class="mid"><h1>四象日札</h1><p>正在摊开今天的纸页</p></div></header>`; return; }
  if (S.focus) {
    const title = { meals: "吃了什么", timeline: "今日时间线", sparks: "碎碎念", thanks: "感恩小事" }[S.focus];
    $("#app").innerHTML = `<header class="head"><button class="icon" data-act="back" aria-label="返回">‹</button><div class="mid"><h1>${title}</h1><p>${fmtShort(d.date)}</p></div></header><main class="stage">${viewEditor()}</main>`;
  } else if (S.settings) {
    $("#app").innerHTML = `<header class="head"><button class="icon" data-act="back" aria-label="返回">‹</button><div class="mid"><h1>备份与提醒</h1></div></header><main class="stage">${viewSettings()}</main>`;
  } else {
    const title = S.tab === "sheet" ? "今日成稿" : S.tab === "cal" ? "日历" : "四象日札";
    const nav = S.tab === "today"
      ? `<button class="icon" data-shift="-1" aria-label="前一天">‹</button><div class="mid"><h1>${title}</h1><p>${fmtShort(d.date)}</p></div><button class="icon" data-shift="1" aria-label="后一天">›</button>`
      : `<span class="icon serif seal">札</span><div class="mid"><h1>${title}</h1><p>${S.tab === "cal" ? "点一天，翻开那页" : fmtShort(d.date)}</p></div><button class="icon" data-act="settings" aria-label="设置">⚙</button>`;
    const body = S.tab === "sheet" ? viewSheet() : S.tab === "cal" ? viewCal() : viewToday();
    $("#app").innerHTML = `<header class="head">${nav}</header><main class="stage">${body}</main><nav class="tabs">
      <button data-tab="today" class="${S.tab === "today" ? "on" : ""}">今日</button>
      <button data-tab="sheet" class="${S.tab === "sheet" ? "on" : ""}">成稿</button>
      <button data-tab="cal" class="${S.tab === "cal" ? "on" : ""}">日历</button></nav>`;
  }
  hydrateImages();
}
async function hydrateImages() {
  for (const img of document.querySelectorAll("img[data-img]")) {
    const src = await getImage(img.dataset.img);
    if (src) { img.src = src; img.onclick = () => { S.light = src; showLight(); }; }
  }
}
function showLight() {
  let box = $("#light");
  if (!S.light) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement("button"); box.id = "light"; box.className = "light"; document.body.appendChild(box); box.onclick = () => { S.light = ""; showLight(); }; }
  box.innerHTML = `<img alt="日记图片" src="${S.light}">`;
}

$("#app").addEventListener("click", async (e) => {
  const t = e.target.closest("[data-tab],[data-focus],[data-act],[data-shift],[data-day],[data-month],[data-addmeal],[data-delmeal],[data-deltime],[data-addnote],[data-delnote]");
  if (!t) return;
  const day = S.day;
  if (t.dataset.tab) { S.tab = t.dataset.tab; render(); }
  else if (t.dataset.focus) { S.focus = t.dataset.focus; render(); }
  else if (t.dataset.act === "back") { S.focus = null; S.settings = false; render(); }
  else if (t.dataset.act === "settings") { S.settings = true; S.focus = null; render(); }
  else if (t.dataset.act === "blank") commit(blank(day.date));
  else if (t.dataset.shift) openDate(addDays(day.date, +t.dataset.shift));
  else if (t.dataset.day) openDate(t.dataset.day);
  else if (t.dataset.month) { const [y,m] = S.month.split("-").map(Number); const dt = new Date(y, m - 1 + +t.dataset.month, 1); S.month = dt.getFullYear() + "-" + pad(dt.getMonth() + 1); render(); }
  else if (t.dataset.addmeal) commit({ ...day, demo: false, meals: [...day.meals, { id: uid(), meal: t.dataset.addmeal, text: "", images: [] }] });
  else if (t.dataset.delmeal) { const row = day.meals.find((m) => m.id === t.dataset.delmeal); if (row) row.images.forEach(delImage); commit({ ...day, demo: false, meals: day.meals.filter((m) => m.id !== t.dataset.delmeal) }); }
  else if (t.dataset.act === "now") commit({ ...day, demo: false, timeline: [...day.timeline, { id: uid(), time: hmNow(), text: "", images: [] }] });
  else if (t.dataset.deltime) { const row = day.timeline.find((m) => m.id === t.dataset.deltime); if (row) row.images.forEach(delImage); commit({ ...day, demo: false, timeline: day.timeline.filter((m) => m.id !== t.dataset.deltime) }); }
  else if (t.dataset.addnote) commit({ ...day, demo: false, [t.dataset.addnote]: [...day[t.dataset.addnote], { id: uid(), text: "", images: [] }] });
  else if (t.dataset.delnote) { const [key, id] = t.dataset.delnote.split(":"); const row = day[key].find((m) => m.id === id); if (row) row.images.forEach(delImage); commit({ ...day, demo: false, [key]: day[key].filter((m) => m.id !== id) }); }
  else if (t.dataset.act === "copy") { try { await navigator.clipboard.writeText(formatEntry(day)); toast("成稿已复制"); } catch { toast("复制没成功，请长按文字"); } }
  else if (t.dataset.act === "export") {
    const images = {};
    const days = await allDays();
    for (const item of days) for (const id of [...item.meals, ...item.timeline, ...item.sparks, ...item.thanks].flatMap((r) => r.images || [])) images[id] = await getImage(id);
    const blob = new Blob([JSON.stringify({ app: "四象日札", exportedAt: new Date().toISOString(), days, images })], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `四象日札-${todayStr()}.json`; a.click();
    S.meta = { ...S.meta, lastExport: new Date().toISOString() }; await saveMeta(S.meta); toast("备份已开始下载");
  }
});
$("#app").addEventListener("change", async (e) => {
  const el = e.target;
  const day = S.day;
  if (el.id === "remind") { S.meta = { ...S.meta, remindAt: el.value || "21:50" }; await saveMeta(S.meta); arm(); toast("已改成 " + S.meta.remindAt); return; }
  if (el.id === "imp") {
    try {
      const data = JSON.parse(await el.files[0].text());
      if (!Array.isArray(data.days)) throw new Error("bad");
      if (!confirm("恢复会覆盖这台手机上的日札，继续吗？")) return;
      const d = await db();
      await new Promise((res, rej) => { const tx = d.transaction(["days","images"], "readwrite"); tx.objectStore("days").clear(); tx.objectStore("images").clear(); for (const item of data.days) tx.objectStore("days").put(item, item.date); for (const [id, url] of Object.entries(data.images || {})) tx.objectStore("images").put(url, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
      S.day = (await getDay(todayStr())) || blank(todayStr()); S.settings = false; toast("备份已恢复"); render();
    } catch { toast("这个文件不是日札备份"); }
    return;
  }
  if (el.dataset.meal) saveQuiet({ ...day, demo: false, meals: day.meals.map((m) => m.id === el.dataset.meal ? { ...m, text: el.value } : m) });
  else if (el.dataset.time) saveQuiet({ ...day, demo: false, timeline: day.timeline.map((m) => m.id === el.dataset.time ? { ...m, time: el.value } : m) });
  else if (el.dataset.event) saveQuiet({ ...day, demo: false, timeline: day.timeline.map((m) => m.id === el.dataset.event ? { ...m, text: el.value } : m) });
  else if (el.dataset.note) { const [key, id] = el.dataset.note.split(":"); saveQuiet({ ...day, demo: false, [key]: day[key].map((m) => m.id === id ? { ...m, text: el.value } : m) }); }
  else if (el.dataset.file) {
    const files = el.files; const key = el.dataset.file;
    await addFiles(files, async (ids) => {
      const cur = S.day;
      if (key.startsWith("meal:")) { const id = key.slice(5); await commit({ ...cur, demo: false, meals: cur.meals.map((m) => m.id === id ? { ...m, images: [...m.images, ...ids] } : m) }); }
      else if (key.startsWith("time:")) { const id = key.slice(5); await commit({ ...cur, demo: false, timeline: cur.timeline.map((m) => m.id === id ? { ...m, images: [...m.images, ...ids] } : m) }); }
      else if (key.startsWith("note:")) { const [, bucket, id] = key.split(":"); await commit({ ...cur, demo: false, [bucket]: cur[bucket].map((m) => m.id === id ? { ...m, images: [...m.images, ...ids] } : m) }); }
    });
  }
});
$("#app").addEventListener("input", (e) => {
  const el = e.target;
  const day = S.day;
  if (!day) return;
  if (el.dataset.meal) saveQuiet({ ...day, demo: false, meals: day.meals.map((m) => m.id === el.dataset.meal ? { ...m, text: el.value } : m) });
  else if (el.dataset.time) saveQuiet({ ...day, demo: false, timeline: day.timeline.map((m) => m.id === el.dataset.time ? { ...m, time: el.value } : m) });
  else if (el.dataset.event) saveQuiet({ ...day, demo: false, timeline: day.timeline.map((m) => m.id === el.dataset.event ? { ...m, text: el.value } : m) });
  else if (el.dataset.note) { const [key, id] = el.dataset.note.split(":"); saveQuiet({ ...day, demo: false, [key]: day[key].map((m) => m.id === id ? { ...m, text: el.value } : m) }); }
});
boot();
