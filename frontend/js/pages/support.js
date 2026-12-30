import { esc, icon } from "../ui.js";

const BANKS = [
  { name:"State Bank of India (SBI)", phone:"1800 1234 · 1800 2100 · 1800 11 2211 · 1800 425 3800", email:"customercare@sbi.co.in", extra:"Unauthorised electronic transactions: 1800 11 1109 or 94491 12211", url:"https://sbi.bank.in/en/web/customer-care/contact-us", label:"Official SBI customer care" },
  { name:"HDFC Bank", phone:"1800 1600 · 1800 2600", email:"support@hdfcbank.com", extra:"Online complaint and dispute support available on the official contact page.", url:"https://www.hdfc.bank.in/contact-us/customer-care", label:"Official HDFC customer care" },
  { name:"ICICI Bank", phone:"1800 1080", email:"customer.care@icici.bank.in", extra:"Use the official contact page for chat, branch and complaint options.", url:"https://www.icici.bank.in/contact-us", label:"Official ICICI contact page" },
  { name:"Canara Bank", phone:"1800 1030 (24×7)", email:"hocss1@canarabank.com", extra:"Customer service section, Head Office, Bengaluru.", url:"https://www.canarabank.bank.in/pages/contactus", label:"Official Canara Bank contact page" },
  { name:"Bank of Baroda", phone:"1800 5700 · 1800 5000 (24×7)", email:"cs.ho@bankofbaroda.bank.in", extra:"For customer complaints, use the bank's grievance redressal portal.", url:"https://bankofbaroda.bank.in/contact-us", label:"Official Bank of Baroda contact page" }
];

export async function render(root) {
  root.innerHTML = `<div class="page-heading"><div><span class="eyebrow">HELP & ASSISTANCE</span><h1>Bank Support Centre</h1><p class="muted">Find official customer-care channels for common banking issues.</p></div></div>
    <section class="support-emergency"><div class="support-alert-icon">${icon("shieldAlert")}</div><div><b>Suspect an online payment fraud?</b><p>Call India's cyber-fraud helpline <strong>1930</strong> immediately and report it at the National Cyber Crime Reporting Portal.</p></div><a class="btn" href="https://cybercrime.gov.in/" target="_blank" rel="noopener">Report cybercrime ↗</a></section>
    <section class="card support-search"><div><h2>Choose your bank</h2><p class="muted">Contact details are provided for guidance. Always verify them on the bank's official website before calling or emailing.</p></div>
      <div class="field"><label for="bank-filter">Search bank</label><input id="bank-filter" placeholder="Type SBI, HDFC, ICICI..."></div></section>
    <div class="support-grid" id="bank-list"></div>
    <section class="card support-steps"><div class="card-head"><span class="ico">${icon("clipboardList")}</span><h2>What to do when a payment goes wrong</h2></div>
      <ol><li>Contact your bank immediately using the number printed on your card or its official website.</li><li>For an unauthorised digital transaction, ask the bank to block the affected channel/card and register a complaint.</li><li>Save the transaction ID, date, amount and complaint/reference number.</li><li>Never share your OTP, UPI PIN, CVV, password or screen-sharing access with anyone.</li><li>If the bank's response is unsatisfactory, follow its grievance escalation process. RBI's bank-wise complaint links are available below.</li></ol>
      <a class="link" href="https://www.rbi.org.in/Scripts/ComplaintBank.aspx" target="_blank" rel="noopener">RBI – bank-wise grievance redressal links ↗</a>
    </section>
    <p class="support-disclaimer">PayGuard AI is an independent project prototype. It is not affiliated with these banks and cannot access bank accounts, freeze payments or raise complaints on your behalf. Contact information can change; confirm details on the official bank website.</p>`;
  const list = root.querySelector("#bank-list"), filter = root.querySelector("#bank-filter");
  function paint() {
    const q = filter.value.trim().toLowerCase();
    const matches = BANKS.filter(b => b.name.toLowerCase().includes(q));
    list.innerHTML = matches.length ? matches.map(b => `<article class="card bank-card"><div class="bank-card-head"><span class="bank-symbol">${icon("landmark")}</span><span class="bank-chip">Official channels</span></div><h3>${esc(b.name)}</h3>
      <div class="contact-line"><small>CUSTOMER CARE</small><b>${esc(b.phone)}</b></div>
      <div class="contact-line"><small>EMAIL</small><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></div>
      <p>${esc(b.extra)}</p><a class="btn ghost" href="${b.url}" target="_blank" rel="noopener">${esc(b.label)} ↗</a></article>`).join("") : `<div class="card empty">No matching bank in this quick directory. Use the RBI bank-wise directory to find your bank.</div>`;
  }
  filter.addEventListener("input", paint); paint();
}
