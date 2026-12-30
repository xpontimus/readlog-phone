// ReadLog Phone: a reading timer that works offline.
//
// Everything is kept in this phone's browser storage (localStorage, key KEY below):
//   readings  the list from the readings file ReadLog makes (Phone → Download readings)
//   sessions  sessions logged here; each has a uid so ReadLog never imports one twice
//   timer     the session running now, as timestamps, so it survives closing the app
// Nothing is sent anywhere: "Send to ReadLog" makes a file you email to yourself.
"use strict";
{
const KEY = "readlog-phone-v1";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---- storage -------------------------------------------------------------------------
let S = { readings: [], readingsAt: null, sessions: [], timer: null };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* start empty */ }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast("Couldn't save on this phone: storage is full or blocked."); }
}
// Ask Chrome to keep this site's storage even when the phone is short of space.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(showStorage);

// ---- small helpers -------------------------------------------------------------------
const pad = n => String(n).padStart(2, "0");
const localDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const reading = id => S.readings.find(r => r.id === id);
function clock(ms) {
  const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500);
}
function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
}
// Where to start next time: the page after the last one logged here, else ReadLog's suggestion.
function nextPage(r) {
  const mine = S.sessions.filter(s => s.reading_id === r.id && s.end_page).sort((a, b) => b.savedAt - a.savedAt)[0];
  if (mine && /^\d+$/.test(mine.end_page)) return String(+mine.end_page + 1);
  return r.next_page || (r.page_start ? String(r.page_start) : "");
}

// ---- tabs ----------------------------------------------------------------------------
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => show(b.dataset.tab)));
function show(tab) {
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  ["timer", "log", "readings"].forEach(t => { $("tab-" + t).hidden = t !== tab; });
  render();
}

// ---- timer ---------------------------------------------------------------------------
function elapsed(t) { return (t.pauseAt || Date.now()) - t.start - t.pausedMs; }

function startTimer(r, startPage) {
  S.timer = { reading_id: r.id, title: r.title, start: Date.now(), pausedMs: 0, pauseAt: null, start_page: startPage };
  save(); render();
}
$("pause").addEventListener("click", () => {
  const t = S.timer; if (!t) return;
  if (t.pauseAt) { t.pausedMs += Date.now() - t.pauseAt; t.pauseAt = null; } else t.pauseAt = Date.now();
  save(); render();
});
$("stop").addEventListener("click", () => {
  const t = S.timer; if (!t) return;
  const end = new Date(t.pauseAt || Date.now()), start = new Date(t.start);
  openSave({
    uid: uid(), reading_id: t.reading_id, title: t.title, date: localDate(start),
    started_at: hhmm(start), ended_at: hhmm(end), minutes: Math.max(1, Math.round(elapsed(t) / 60000)),
    start_page: t.start_page || "", end_page: "", section: "", notes: "", finished: false,
  }, "timer");
});
setInterval(() => { if (S.timer && !$("tab-timer").hidden) $("run-clock").textContent = clock(elapsed(S.timer)); }, 1000);

// ---- picking a reading ---------------------------------------------------------------
$("search").addEventListener("input", renderList);
function renderList() {
  const q = $("search").value.trim().toLowerCase();
  const open = S.readings.filter(r => !q || (r.title + " " + r.authors + " " + r.category).toLowerCase().includes(q));
  if (!S.readings.length) {
    $("list").innerHTML = `<div class="card"><p>No readings on this phone yet.</p><button class="btn primary" id="go-load">Load readings file</button></div>`;
    $("go-load").addEventListener("click", () => show("readings"));
    $("list-note").textContent = "";
    return;
  }
  // Recently timed here first, then by category as ReadLog sorts them.
  const recentIds = [...new Set(S.sessions.slice().sort((a, b) => b.savedAt - a.savedAt).map(s => s.reading_id))].slice(0, 4);
  const groups = new Map();
  if (!q) recentIds.map(reading).filter(Boolean).forEach(r => add("Recent", r));
  open.forEach(r => add(r.status === "Tabled" ? "Tabled" : r.category, r));
  function add(g, r) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); }
  if (groups.has("Tabled")) { const t = groups.get("Tabled"); groups.delete("Tabled"); groups.set("Tabled", t); }
  $("list").innerHTML = [...groups].map(([g, rs]) => `<p class="group">${esc(g)}</p>` + rs.map(r =>
    `<button class="item" data-id="${r.id}"><b>${esc(r.title)}</b><span>${esc([r.authors, r.due ? "due " + r.due : "", r.status].filter(Boolean).join(" · "))}</span></button>`
  ).join("")).join("") || `<p class="muted">Nothing matches “${esc(q)}”.</p>`;
  $("list-note").textContent = S.readingsAt ? `Readings from ReadLog, ${S.readingsAt.replace("T", " ")}.` : "";
}
$("list").addEventListener("click", e => {
  const b = e.target.closest(".item"); if (!b) return;
  const r = reading(+b.dataset.id); if (!r) return;
  const dlg = $("start-dlg"), f = $("start-form");
  $("start-title").textContent = r.title;
  $("start-meta").textContent = [r.authors, r.category].filter(Boolean).join(" · ");
  f.start_page.value = nextPage(r);
  dlg.onclose = () => { if (dlg.returnValue === "go") startTimer(r, f.start_page.value.trim()); };
  dlg.returnValue = ""; dlg.showModal();
});
$("by-hand").addEventListener("click", () => {
  if (!S.readings.length) { show("readings"); return; }
  const now = new Date();
  openSave({ uid: uid(), reading_id: null, title: "", date: localDate(now), started_at: "", ended_at: "",
             minutes: "", start_page: "", end_page: "", section: "", notes: "", finished: false }, "hand");
});

// ---- saving / editing a session --------------------------------------------------------
// mode: "timer" (just stopped), "hand" (new, typed in), "edit" (one already saved here)
function openSave(s, mode) {
  const dlg = $("save-dlg"), f = $("save-form");
  $("save-title").textContent = mode === "edit" ? "Edit session" : mode === "hand" ? "Add a session" : s.title;
  $("pick-wrap").hidden = mode === "timer";
  f.reading_id.innerHTML = (mode === "hand" ? `<option value="">Choose a reading</option>` : "")
    + (mode === "edit" && !reading(s.reading_id) ? `<option value="${s.reading_id}">${esc(s.title)}</option>` : "")
    + S.readings.map(r => `<option value="${r.id}">${esc(r.title)}</option>`).join("");
  f.reading_id.required = true;
  f.reading_id.value = s.reading_id || "";
  for (const k of ["date", "minutes", "started_at", "ended_at", "start_page", "end_page", "section", "notes"]) f[k].value = s[k] ?? "";
  f.finished.checked = !!s.finished;
  $("discard").textContent = mode === "edit" ? "Delete" : "Discard";
  $("save-warn").hidden = !(mode === "timer" && s.minutes > 360);
  $("save-warn").textContent = "That's over six hours. If the timer was left running, fix the minutes or times.";
  dlg.returnValue = "";
  dlg.onclose = () => {
    if (dlg.returnValue === "save") {
      const r = reading(+f.reading_id.value);
      Object.assign(s, {
        reading_id: +f.reading_id.value, title: r ? r.title : s.title, date: f.date.value,
        minutes: Math.max(0, parseInt(f.minutes.value, 10) || 0), started_at: f.started_at.value, ended_at: f.ended_at.value,
        start_page: f.start_page.value.trim(), end_page: f.end_page.value.trim(), section: f.section.value.trim(),
        notes: f.notes.value.trim(), finished: f.finished.checked,
      });
      // Typed-in sessions with times but no minutes: work them out.
      if (!s.minutes && s.started_at && s.ended_at) {
        const [a, b] = [s.started_at, s.ended_at].map(t => +t.slice(0, 2) * 60 + +t.slice(3, 5));
        s.minutes = (b - a + 1440) % 1440;
      }
      if (mode === "edit") { s.sentAt = null; } else { s.savedAt = Date.now(); S.sessions.push(s); }
      if (mode === "timer") S.timer = null;
      save(); render(); toast(`Saved: ${s.minutes} min on “${s.title}”.`);
    } else if (dlg.returnValue === "discard") {
      if (mode === "edit") {
        if (confirm("Delete this session from the phone?")) { S.sessions = S.sessions.filter(x => x.uid !== s.uid); save(); render(); }
      } else if (mode === "timer") {
        if (confirm("Throw away this timed session?")) { S.timer = null; save(); render(); }
      }
    }
  };
  dlg.showModal();
}
$("discard").formNoValidate = true;

// ---- the log ---------------------------------------------------------------------------
$("sessions").addEventListener("click", e => {
  const b = e.target.closest(".item"); if (!b) return;
  const s = S.sessions.find(x => x.uid === b.dataset.uid); if (s) openSave(s, "edit");
});
function renderLog() {
  const list = S.sessions.slice().sort((a, b) => (b.date + b.started_at).localeCompare(a.date + a.started_at));
  let day = "", html = "";
  for (const s of list) {
    if (s.date !== day) { day = s.date; html += `<p class="day">${esc(day)}</p>`; }
    const pages = s.start_page && s.end_page && s.start_page !== s.end_page ? `pp. ${s.start_page}–${s.end_page}` : s.start_page || s.end_page ? `p. ${s.start_page || s.end_page}` : "";
    html += `<button class="item${s.sentAt ? " sent" : ""}" data-uid="${esc(s.uid)}"><b>${esc(s.title)}</b><span>${esc(
      [`${s.minutes} min`, s.started_at && s.ended_at ? `${s.started_at}–${s.ended_at}` : "", pages, s.finished ? "finished" : "", s.sentAt ? "sent" : "not sent yet"].filter(Boolean).join(" · "))}</span></button>`;
  }
  $("sessions").innerHTML = html || `<p class="muted">No sessions on this phone yet.</p>`;
  const n = S.sessions.filter(s => !s.sentAt).length;
  $("send").disabled = !n;
  $("send").textContent = n ? `Send ${n} session${n > 1 ? "s" : ""} to ReadLog` : "Everything's sent";
  $("send-note").textContent = n ? "Makes a file: email or message it to yourself, then open it in ReadLog's Phone page." : "";
}

// ---- sending: a file you share by email or messaging ------------------------------------
// how: "share" opens Android's share menu (Gmail, Messages…); "save" puts the file in Downloads.
async function send(which, how = "share") {
  if (!which.length) { toast("Nothing to send."); return; }
  const now = new Date();
  const body = JSON.stringify({ app: "readlog-phone", kind: "sessions", version: 1,
    exported_at: `${localDate(now)}T${hhmm(now)}:${pad(now.getSeconds())}`,
    sessions: which.map(({ savedAt, sentAt, ...s }) => s) }, null, 1);
  const name = `readlog-sessions-${localDate(now)}`;
  // Chrome on Android refuses to share .json files ("Permission denied"), so share a .txt with
  // the same contents; ReadLog reads either.
  const file = new File([body], name + ".txt", { type: "text/plain" });
  let shared = false;
  if (how === "share" && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "ReadLog sessions" });
      shared = true;
    } catch (e) {
      if (e.name === "AbortError") return;          // you closed the share menu: leave them unsent
      // any other refusal: fall through and save the file instead
    }
  }
  if (!shared) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const t = Date.now();
  which.forEach(s => { s.sentAt = s.sentAt || t; });
  save(); render();
  toast(shared ? "Sent. Open the file in ReadLog's Phone page."
               : `Saved ${file.name} to Downloads. Attach it to an email to yourself.`);
}
$("send").addEventListener("click", () => send(S.sessions.filter(s => !s.sentAt)));
$("send-all").addEventListener("click", () => send(S.sessions));
$("save-file").addEventListener("click", () => send(S.sessions.filter(s => !s.sentAt).length ? S.sessions.filter(s => !s.sentAt) : S.sessions, "save"));
$("clear-sent").addEventListener("click", () => {
  const n = S.sessions.filter(s => s.sentAt).length;
  if (!n) { toast("No sent sessions to remove."); return; }
  if (confirm(`Remove ${n} sent session${n > 1 ? "s" : ""} from this phone? Only do this once they're in ReadLog.`)) {
    S.sessions = S.sessions.filter(s => !s.sentAt); save(); render();
  }
});

// ---- loading the readings file ------------------------------------------------------------
$("load").addEventListener("change", async e => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (err) { toast("That isn't a readings file from ReadLog."); return; }
  if (!data || data.kind !== "readings" || !Array.isArray(data.readings)) {
    toast(data && data.kind === "sessions" ? "That's a sessions file. Load the readings file ReadLog makes." : "That isn't a readings file from ReadLog.");
    return;
  }
  S.readings = data.readings; S.readingsAt = data.exported_at || null;
  save(); toast(`Loaded ${S.readings.length} readings.`); show("timer");
});
async function showStorage() {
  let txt = `${S.sessions.length} session${S.sessions.length === 1 ? "" : "s"} stored, ${S.sessions.filter(s => !s.sentAt).length} not sent yet.`;
  if (navigator.storage && navigator.storage.persisted) txt += (await navigator.storage.persisted()) ? " Storage is set to be kept." : "";
  $("storage-info").textContent = txt;
}

// ---- drawing --------------------------------------------------------------------------
function render() {
  const t = S.timer;
  $("running").hidden = !t; $("picker").hidden = !!t;
  if (t) {
    $("run-title").textContent = t.title;
    $("run-clock").textContent = clock(elapsed(t));
    $("running").classList.toggle("paused", !!t.pauseAt);
    $("pause").textContent = t.pauseAt ? "Resume" : "Pause";
    $("run-note").textContent = `Started ${hhmm(new Date(t.start))}${t.start_page ? ", from p. " + t.start_page : ""}${t.pauseAt ? " · paused" : ""}`;
  } else renderList();
  renderLog();
  const n = S.sessions.filter(s => !s.sentAt).length;
  $("unsent").hidden = !n; $("unsent").textContent = n;
  $("readings-info").textContent = S.readings.length
    ? `${S.readings.length} readings, from ReadLog ${S.readingsAt ? S.readingsAt.replace("T", " ") : ""}.`
    : "None yet.";
  showStorage();
}
render();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
