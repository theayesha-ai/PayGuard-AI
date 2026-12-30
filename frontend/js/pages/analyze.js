import { api } from "../api.js";
import { esc, icon, toast, copyText, download, $ } from "../ui.js";
import { resultView } from "../result.js";

export const CATEGORIES = ["Shopping", "Food", "Travel", "Electronics", "Jewelry", "Bills", "Entertainment", "Crypto"];
export const METHODS = ["UPI", "CARD", "NETBANKING", "WALLET"];
export const CITIES = ["Bengaluru", "Mysuru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune", "Kolkata"];
const opts = (list, sel) => list.map(o => `<option ${o === sel ? "selected" : ""}>${o}</option>`).join("");

const PRESETS = {
  "Everyday UPI": { merchant: "Swiggy", merchant_category: "Food", amount: 499, payment_method: "UPI", location: "Bengaluru", transactions_last_10_min: 1, is_new_device: false, is_international: false },
  "Late-night big spend": { merchant: "Tanishq", merchant_category: "Jewelry", amount: 64000, payment_method: "CARD", location: "Mumbai", transactions_last_10_min: 2, is_new_device: true, is_international: false },
  "Rapid-fire burst": { merchant: "Unknown merchant", merchant_category: "Electronics", amount: 95000, payment_method: "UPI", location: "Delhi", transactions_last_10_min: 14, is_new_device: true, is_international: true },
};

export function render(root, { go, refreshBadge }) {
  root.innerHTML = `<h1 class="page-title">Analyze Transaction</h1>
  <p class="page-sub">Enter payment details. PayGuard AI scores it, saves it to history, and raises an alert if needed.</p>
  <div class="grid g-form">
    <section class="card"><div class="chips" aria-label="Quick examples">${Object.keys(PRESETS).map(k => `<button type="button" class="chip" data-p="${esc(k)}">${esc(k)}</button>`).join("")}</div>
      <form id="f" class="form-grid" novalidate>
        <div class="field"><label for="merchant">Merchant</label><input id="merchant" name="merchant" value="Amazon" maxlength="80" required></div>
        <div class="field"><label for="merchant_category">Category</label><select id="merchant_category" name="merchant_category">${opts(CATEGORIES, "Shopping")}</select></div>
        <div class="field"><label for="amount">Amount (₹)</label><input id="amount" name="amount" type="number" min="1" step="0.01" value="2499" required><span class="err" id="e-amount"></span></div>
        <div class="field"><label for="payment_method">Payment method</label><select id="payment_method" name="payment_method">${opts(METHODS, "UPI")}</select></div>
        <div class="field"><label for="location">Location</label><select id="location" name="location">${opts(CITIES, "Bengaluru")}</select></div>
        <div class="field"><label for="transactions_last_10_min">Payments in last 10 min</label><input id="transactions_last_10_min" name="transactions_last_10_min" type="number" min="0" max="500" value="1"></div>
        <div class="field"><label for="device_id">Device ID <small>(optional)</small></label><input id="device_id" name="device_id" placeholder="DEV-1234"></div>
        <div class="field"><label for="ip_address">IP address <small>(optional)</small></label><input id="ip_address" name="ip_address" placeholder="49.37.10.5"><span class="err" id="e-ip"></span></div>
        <label class="switch"><input type="checkbox" name="is_new_device"> New device</label>
        <label class="switch"><input type="checkbox" name="is_international"> International</label>
        <div class="field full"><button class="btn" id="go" type="submit">${icon("shieldCheck")} Analyze transaction</button>
        <small>Never enter real card numbers, CVVs, UPI PINs or OTPs.</small></div>
      </form></section>
    <section class="card" id="out"><div class="empty">${icon("shield")}<p style="margin-top:8px">Your result will appear here.<br>Try one of the quick examples to see a safe vs. a risky payment.</p></div></section>
  </div>`;
  const f = $("#f", root);
  const setForm = (p) => { for (const [k, v] of Object.entries(p)) { const el = f.elements[k]; if (el) el.type === "checkbox" ? el.checked = v : el.value = v; } };
  root.querySelectorAll("[data-p]").forEach(b => b.onclick = () => setForm(PRESETS[b.dataset.p]));

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#e-amount").textContent = $("#e-ip").textContent = "";
    const fd = new FormData(f), amount = parseFloat(fd.get("amount"));
    if (!(amount > 0)) { $("#e-amount").textContent = "Enter an amount greater than 0."; return; }
    const tx = { merchant: fd.get("merchant").trim() || "Unknown merchant", merchant_category: fd.get("merchant_category"), amount, payment_method: fd.get("payment_method"),
      location: fd.get("location"), transactions_last_10_min: parseInt(fd.get("transactions_last_10_min") || "0", 10), device_id: fd.get("device_id").trim(), ip_address: fd.get("ip_address").trim(),
      is_new_device: f.elements.is_new_device.checked, is_international: f.elements.is_international.checked };
    const btn = $("#go"); btn.disabled = true; btn.textContent = "Analyzing...";
    try {
      const r = await api.analyze(tx);
      $("#out").innerHTML = `<div class="card-head"><h2>Result</h2><span class="muted right">Case ${esc(r.case_id)}</span></div>${resultView(r)}
        ${r.alert_created ? `<p class="callout">🔔 An alert was created. <button class="link" id="to-alerts">Open Fraud Alerts</button></p>` : ""}
        <p class="sub-h">Incident report</p><pre class="report" id="rep">${esc(r.fraud_report)}</pre>
        <div style="display:flex;gap:8px;margin-top:10px"><button class="btn ghost sm" id="cp">${icon("copy")} Copy</button><button class="btn ghost sm" id="dl">${icon("download")} Download .txt</button></div>`;
      $("#cp").onclick = () => copyText(r.fraud_report);
      $("#dl").onclick = () => download(`${r.case_id}.txt`, r.fraud_report);
      $("#to-alerts")?.addEventListener("click", () => go("alerts"));
      refreshBadge();
    } catch (ex) {
      if (/ip_address/.test(ex.message)) $("#e-ip").textContent = "Enter a valid IP address, e.g. 49.37.10.5";
      toast(ex.message, true);
    } finally { btn.disabled = false; btn.innerHTML = `${icon("shieldCheck")} Analyze transaction`; }
  });
}
