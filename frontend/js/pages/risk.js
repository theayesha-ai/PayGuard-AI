import { api } from "../api.js";
import { esc, icon, toast, debounce, $, $$ } from "../ui.js";
import { resultView } from "../result.js";
import { CATEGORIES, METHODS, CITIES } from "./analyze.js";

const opts = (list, sel) => list.map(o => `<option ${o === sel ? "selected" : ""}>${o}</option>`).join("");
const hbars = (rows) => {
  const max = Math.max(...rows.map(r => r.avg_risk), 1);
  return `<div class="bars">${rows.map(r => `<div class="hbar"><span>${esc(r.name)}</span><div class="track"><i style="width:${(r.avg_risk / max) * 100}%"></i></div><b>${r.avg_risk}%</b></div>`).join("")}</div>`;
};
const AMOUNT_STOPS = [100, 500, 1000, 2500, 5000, 10000, 20000, 35000, 50000, 75000, 100000, 150000, 200000];

export async function render(root) {
  root.innerHTML = `<h1 class="page-title">Risk Assessment</h1><p class="page-sub">Play with a "what-if" payment and see where your risk is concentrated. Nothing here is saved.</p>
  <div class="grid g-form">
    <section class="card"><div class="card-head"><span class="ico">${icon("sliders")}</span><h2>What-if simulator</h2></div>
      <form id="sf" class="form-grid">
        <div class="field full"><div class="range-row"><label for="amt">Amount</label><span id="amt-v">₹2,500</span></div><input id="amt" type="range" min="0" max="${AMOUNT_STOPS.length - 1}" value="3"></div>
        <div class="field full"><div class="range-row"><label for="vel">Payments in last 10 min</label><span id="vel-v">1</span></div><input id="vel" type="range" min="0" max="25" value="1"></div>
        <div class="field"><label for="cat">Category</label><select id="cat">${opts(CATEGORIES, "Shopping")}</select></div>
        <div class="field"><label for="met">Method</label><select id="met">${opts(METHODS, "UPI")}</select></div>
        <div class="field"><label for="loc">Location</label><select id="loc">${opts(CITIES, "Bengaluru")}</select></div>
        <div class="field"><label for="hr">Time of day</label><select id="hr"><option value="14">Afternoon</option><option value="20">Evening</option><option value="2">2 AM (unusual)</option></select></div>
        <label class="switch"><input type="checkbox" id="nd"> New device</label><label class="switch"><input type="checkbox" id="intl"> International</label>
      </form><div id="sim" style="margin-top:18px"></div></section>
    <div class="stack" id="ins"><div class="skeleton" style="height:300px"></div></div>
  </div>`;

  const amount = () => AMOUNT_STOPS[+$("#amt").value];
  async function simulate() {
    $("#amt-v").textContent = "₹" + amount().toLocaleString("en-IN"); $("#vel-v").textContent = $("#vel").value;
    const d = new Date(); d.setHours(+$("#hr").value, 0, 0, 0);
    const ts = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
    try {
      const r = await api.simulate({ amount: amount(), merchant_category: $("#cat").value, payment_method: $("#met").value, location: $("#loc").value,
        transactions_last_10_min: +$("#vel").value, is_new_device: $("#nd").checked, is_international: $("#intl").checked, timestamp: ts });
      $("#sim").innerHTML = resultView(r, { showAction: false });
    } catch (ex) { toast(ex.message, true); }
  }
  const run = debounce(simulate, 200);
  $$("#sf input, #sf select", root).forEach(el => { el.addEventListener("input", run); el.addEventListener("change", run); });
  simulate();

  try {
    const d = await api.insights();
    const peak = Math.max(...d.by_hour, 1);
    $("#ins").innerHTML = `
      <section class="card"><div class="card-head"><h2>Average risk by category</h2></div>${hbars(d.by_category)}</section>
      <section class="card"><div class="card-head"><h2>Average risk by payment method</h2></div>${hbars(d.by_method)}</section>
      <section class="card"><div class="card-head"><h2>Risk by hour of day</h2></div>
        <div class="heat" role="img" aria-label="Average risk for each hour of the day">${d.by_hour.map((v, h) => `<div title="${h}:00 - avg risk ${v}% (${d.hour_counts[h]} payments)" style="opacity:${(0.12 + (v / peak) * 0.88).toFixed(2)}"></div>`).join("")}</div>
        <div class="heat-lbl"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div></section>
      <section class="card"><div class="card-head"><h2>Average risk by city</h2></div>${hbars(d.by_location)}</section>`;
  } catch (ex) { toast(ex.message, true); }
}
