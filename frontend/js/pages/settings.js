import { api } from "../api.js";
import { esc, toast, $ } from "../ui.js";

export async function render(root, { user }) {
  const s = await api.settings();
  const theme = document.documentElement.dataset.theme;
  root.innerHTML = `<h1 class="page-title">Settings</h1><p class="page-sub">Tune how strict PayGuard AI is.</p>
  <div class="grid g-2">
    <section class="card"><h2 style="margin-bottom:14px">Decision thresholds</h2>
      <form id="f" class="stack">
        <div class="field"><div class="range-row"><label for="rv">Send to REVIEW at score ≥</label><b id="rv-v">${s.review_threshold}</b></div><input type="range" id="rv" min="5" max="90" value="${s.review_threshold}"></div>
        <div class="field"><div class="range-row"><label for="bl">BLOCK at score ≥</label><b id="bl-v">${s.block_threshold}</b></div><input type="range" id="bl" min="10" max="100" value="${s.block_threshold}"></div>
        <p class="muted">Lower numbers catch more fraud but create more false alarms. Changes apply to new transactions only.</p>
        <label class="switch"><input type="checkbox" id="ar" ${s.alert_on_review ? "checked" : ""}> Create an alert for REVIEW decisions too</label>
        <p class="err" id="err" style="color:var(--danger)" role="alert"></p>
        <button class="btn" type="submit">Save settings</button></form></section>
    <div class="stack"><section class="card"><h2 style="margin-bottom:12px">Appearance</h2>
        <label class="switch"><input type="checkbox" id="dark" ${theme === "dark" ? "checked" : ""}> Dark navy theme</label></section>
      <section class="card"><h2 style="margin-bottom:8px">Account</h2><p>Signed in as <b>${esc(user.full_name)}</b> (${esc(user.username)})</p>
        <p class="muted" style="margin-top:6px">Demo prototype. It does not connect to any bank or UPI network and cannot block a real payment.</p></section></div></div>`;
  const rv = $("#rv"), bl = $("#bl");
  const sync = () => { $("#rv-v").textContent = rv.value; $("#bl-v").textContent = bl.value; };
  rv.oninput = bl.oninput = sync;
  $("#dark").onchange = (e) => { const t = e.target.checked ? "dark" : "light"; document.documentElement.dataset.theme = t; try { localStorage.setItem("pg_theme", t); } catch { /* ignore */ } };
  $("#f").onsubmit = async (e) => {
    e.preventDefault(); $("#err").textContent = "";
    if (+rv.value >= +bl.value) { $("#err").textContent = "Review threshold must be lower than the block threshold."; return; }
    try { await api.saveSettings({ review_threshold: +rv.value, block_threshold: +bl.value, alert_on_review: $("#ar").checked }); toast("Settings saved"); }
    catch (ex) { $("#err").textContent = ex.message; }
  };
}
