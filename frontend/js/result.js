// Shared "risk result" view: gauge, decision, reasons, factor bars (used by Analyze, Risk and History pages).
import { esc, tag, statusTag } from "./ui.js";
import { gauge } from "./charts.js";

export function factorBars(factors) {
  if (!factors?.length) return `<p class="muted">No single feature moved the model score noticeably.</p>`;
  const max = Math.max(...factors.map(f => Math.abs(f.impact)), 1);
  return factors.map(f => {
    const w = (Math.abs(f.impact) / max) * 100, up = f.impact > 0;
    return `<div class="factor"><span title="${esc(f.value)}">${esc(f.label)}</span>
      <div class="bar"><i style="left:0;width:${w}%;background:${up ? "var(--danger)" : "var(--safe)"}"></i></div>
      <b class="${up ? "down" : "up"}">${up ? "+" : ""}${f.impact}</b></div>`;
  }).join("");
}

export function resultView(r, { showAction = true } = {}) {
  const ok = r.decision === "ALLOW";
  return `${gauge(r.risk_score, r.risk_level)}
  <div class="verdict">${tag(r.risk_level, r.risk_level + " RISK")} ${statusTag(r.decision)}</div>
  <p class="muted" style="text-align:center">ML model ${(r.ml_probability * 100).toFixed(1)}% &nbsp;|&nbsp; Rule engine ${r.rule_score}/100</p>
  <p class="sub-h">Why this score</p>
  <ul class="reasons ${ok ? "ok" : ""}">${r.reasons.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
  <p class="sub-h">What moved the ML score <small class="muted">(points; red raises risk)</small></p>
  ${factorBars(r.factors)}
  ${showAction && r.recommended_action ? `<div class="callout"><b>Recommended action</b><br>${esc(r.recommended_action)}</div>` : ""}`;
}
