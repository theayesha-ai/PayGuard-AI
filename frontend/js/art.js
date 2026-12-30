// PayGuard shield and payment-card illustrations, drawn as inline SVG.
let uid = 0;
export function shield(cls = "") {
  const id = "g" + uid++;
  return `<svg class="${cls}" viewBox="0 0 200 230" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4c8fe8"/><stop offset=".55" stop-color="#174b8c"/><stop offset="1" stop-color="#0b2342"/></linearGradient>
    <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dceafe"/><stop offset="1" stop-color="#8bbcff"/></linearGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8f1fc"/><stop offset="1" stop-color="#6ea6e8"/></linearGradient>
  </defs>
  <ellipse cx="100" cy="214" rx="62" ry="10" fill="#174b8c" opacity=".16"/>
  <path d="M100 8 22 38v68c0 52 34 86 78 104 44-18 78-52 78-104V38z" fill="url(#${id}a)"/>
  <path d="M100 22 36 46v58c0 44 28 74 64 90 36-16 64-46 64-90V46z" fill="url(#${id}b)" opacity=".92"/>
  <path d="M100 22 36 46v58c0 44 28 74 64 90z" fill="#fff" opacity=".18"/>
  <path d="M78 98V82a22 22 0 0 1 44 0v16" stroke="#10233f" stroke-width="9" stroke-linecap="round"/>
  <rect x="64" y="96" width="72" height="56" rx="12" fill="url(#${id}c)"/>
  <circle cx="100" cy="119" r="7.5" fill="#10233f"/><rect x="97" y="122" width="6" height="16" rx="3" fill="#10233f"/>
</svg>`;
}
export function card(cls = "") {
  return `<svg class="${cls}" viewBox="0 0 220 140" fill="none" aria-hidden="true">
  <defs><linearGradient id="cardg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4c8fe8"/><stop offset="1" stop-color="#0b2342"/></linearGradient></defs>
  <g transform="rotate(-9 110 70)"><rect x="14" y="14" width="190" height="112" rx="14" fill="url(#cardg)"/>
  <rect x="14" y="38" width="190" height="20" fill="#10233f" opacity=".55"/>
  <rect x="30" y="78" width="40" height="28" rx="6" fill="#dceafe"/><rect x="30" y="100" width="90" height="7" rx="3.5" fill="#fff" opacity=".35"/>
  <circle cx="170" cy="100" r="13" fill="#fff" opacity=".25"/><circle cx="184" cy="100" r="13" fill="#dceafe" opacity=".5"/></g></svg>`;
}
export const brandMark = () => shield("brand-shield");
