// Procedural kawaii beavers as inline SVG (flat colours, no gradient ids, so many copies can share a page).
const FUR = '#b9835a', FUR_DARK = '#8a5a3b', BELLY = '#f3d9b8', BLUSH = '#ff9fb2', INK = '#3b2a25', TAIL = '#6e4a36';

const EYES = {
  idle: `<ellipse cx="80" cy="80" rx="8" ry="10" fill="${INK}"/><ellipse cx="120" cy="80" rx="8" ry="10" fill="${INK}"/>
    <circle cx="77" cy="76" r="3.4" fill="#fff"/><circle cx="117" cy="76" r="3.4" fill="#fff"/><circle cx="83" cy="85" r="1.6" fill="#fff"/><circle cx="123" cy="85" r="1.6" fill="#fff"/>`,
  happy: `<path d="M71 83q9-12 18 0M111 83q9-12 18 0" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`,
  wow: `<circle cx="80" cy="80" r="11" fill="${INK}"/><circle cx="120" cy="80" r="11" fill="${INK}"/>
    <path d="M76 72l2 4 4 1-4 2-2 4-2-4-4-2 4-1zM116 72l2 4 4 1-4 2-2 4-2-4-4-2 4-1z" fill="#fff"/><circle cx="85" cy="86" r="2" fill="#fff"/><circle cx="125" cy="86" r="2" fill="#fff"/>`,
  think: `<ellipse cx="83" cy="77" rx="7" ry="9" fill="${INK}"/><ellipse cx="123" cy="77" rx="7" ry="9" fill="${INK}"/>
    <circle cx="85" cy="73" r="2.8" fill="#fff"/><circle cx="125" cy="73" r="2.8" fill="#fff"/><path d="M70 64l18 3M112 67l18-3" stroke="${FUR_DARK}" stroke-width="3.5" stroke-linecap="round"/>`,
  sleepy: `<path d="M71 82q9 6 18 0M111 82q9 6 18 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <text x="150" y="40" font-size="22" font-weight="900" fill="#8fb8de" font-family="sans-serif">z</text><text x="166" y="24" font-size="15" font-weight="900" fill="#8fb8de" font-family="sans-serif">z</text>`,
  oops: `<ellipse cx="80" cy="81" rx="7" ry="9" fill="${INK}"/><ellipse cx="120" cy="81" rx="7" ry="9" fill="${INK}"/>
    <circle cx="78" cy="77" r="2.8" fill="#fff"/><circle cx="118" cy="77" r="2.8" fill="#fff"/><path d="M142 58q6 10 0 14q-6-4 0-14z" fill="#9fd6ff"/>`,
};
const MOUTH = {
  open: `<ellipse cx="100" cy="108" rx="7" ry="8" fill="#8c3b3b"/><ellipse cx="100" cy="112" rx="4" ry="3" fill="#ff8fa3"/>`,
  smile: `<path d="M88 100q6 7 12 0q6 7 12 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
};

const HATS = [
  // baby: pink bow
  `<path d="M100 36l-20-12q-6 12 0 22zM100 36l20-12q6 12 0 22z" fill="#ff8fb7"/><circle cx="100" cy="36" r="6" fill="#ff6fa0"/>`,
  // easy: little leaf sprout
  `<path d="M100 34q-2-14 4-20" stroke="#5aa05a" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M104 16q16-8 22 4q-12 8-22-4z" fill="#7ccf6b"/>`,
  // busy: yellow hard hat
  `<path d="M62 46q38-40 76 0z" fill="#ffd34d"/><rect x="56" y="43" width="88" height="8" rx="4" fill="#f5b82e"/><rect x="96" y="18" width="8" height="26" rx="4" fill="#f5b82e"/>`,
  // chonky: tiny crown
  `<path d="M78 40l4-20 10 12 8-16 8 16 10-12 4 20z" fill="#ffd34d" stroke="#e6a92a" stroke-width="2.5" stroke-linejoin="round"/><circle cx="100" cy="30" r="3" fill="#ff6fa0"/>`,
  // hardcore: headband + shades
  `<rect x="52" y="52" width="96" height="10" rx="5" fill="#ff4f7b"/><path d="M146 57l14-6-2 12z" fill="#ff4f7b"/>
   <path d="M66 72h28q2 16-12 16q-14 0-16-16zM106 72h28q-2 16-16 16q-14 0-12-16z" fill="#2b2b3a"/><path d="M94 75h12" stroke="#2b2b3a" stroke-width="4"/>
   <path d="M72 76l8 0M112 76l8 0" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
];

export function beaver(mood = 'idle', { hat = -1, chonk = 1, wave = false } = {}) {
  const eyes = hat === 4 && mood !== 'sleepy' ? '' : EYES[mood] ?? EYES.idle;
  const mouth = mood === 'wow' || mood === 'oops' ? MOUTH.open : MOUTH.smile;
  const rx = 62 * chonk;
  return `<svg class="beaver mood-${mood}" viewBox="0 0 200 200" aria-hidden="true">
  <g class="tail"><ellipse cx="160" cy="160" rx="22" ry="34" transform="rotate(-50 160 160)" fill="${TAIL}"/>
    <path d="M146 140l26 30M138 152l26 30M158 132l22 26M144 172l30-26M136 160l30-26M156 180l26-22" stroke="#8b6550" stroke-width="2" opacity=".7"/></g>
  <ellipse cx="100" cy="190" rx="${rx * 0.9}" ry="8" fill="#000" opacity=".08"/>
  <ellipse cx="100" cy="140" rx="${rx}" ry="52" fill="${FUR}"/>
  <ellipse cx="100" cy="150" rx="${rx * 0.66}" ry="38" fill="${BELLY}"/>
  <ellipse cx="70" cy="186" rx="16" ry="8" fill="${FUR_DARK}"/><ellipse cx="130" cy="186" rx="16" ry="8" fill="${FUR_DARK}"/>
  <g class="${wave ? 'paw-wave' : ''}"><ellipse cx="${100 - rx * 0.62}" cy="138" rx="11" ry="15" fill="${FUR_DARK}" transform="rotate(25 ${100 - rx * 0.62} 138)"/></g>
  <ellipse cx="${100 + rx * 0.62}" cy="138" rx="11" ry="15" fill="${FUR_DARK}" transform="rotate(-25 ${100 + rx * 0.62} 138)"/>
  <circle cx="60" cy="46" r="15" fill="${FUR_DARK}"/><circle cx="140" cy="46" r="15" fill="${FUR_DARK}"/>
  <circle cx="60" cy="46" r="8" fill="${BLUSH}" opacity=".8"/><circle cx="140" cy="46" r="8" fill="${BLUSH}" opacity=".8"/>
  <ellipse cx="100" cy="82" rx="58" ry="52" fill="${FUR}"/>
  <ellipse cx="82" cy="48" rx="18" ry="9" fill="#fff" opacity=".18"/>
  <ellipse cx="64" cy="98" rx="11" ry="7" fill="${BLUSH}" opacity=".75"/><ellipse cx="136" cy="98" rx="11" ry="7" fill="${BLUSH}" opacity=".75"/>
  <ellipse cx="90" cy="100" rx="15" ry="11" fill="${BELLY}"/><ellipse cx="110" cy="100" rx="15" ry="11" fill="${BELLY}"/>
  ${eyes}
  <ellipse cx="100" cy="93" rx="8" ry="5.5" fill="${INK}"/><ellipse cx="98" cy="91.5" rx="3" ry="1.6" fill="#fff" opacity=".6"/>
  ${mouth}
  ${mood === 'wow' || mood === 'oops' ? '' : `<rect x="93" y="104" width="6.5" height="10" rx="2.5" fill="#fffdf4" stroke="#e7d9c3"/><rect x="100.5" y="104" width="6.5" height="10" rx="2.5" fill="#fffdf4" stroke="#e7d9c3"/>`}
  ${HATS[hat] ?? ''}
</svg>`;
}

export const acorn = (full = true) => `<svg class="acorn${full ? '' : ' used'}" viewBox="0 0 24 28" aria-hidden="true">
  <path d="M4 12q0 13 8 14q8-1 8-14z" fill="#d99a5b"/><path d="M6 14q1 8 4 10" stroke="#fff" stroke-width="1.6" opacity=".5" fill="none" stroke-linecap="round"/>
  <path d="M2 12q1-7 10-7t10 7z" fill="#8a5a3b"/><path d="M12 5q0-3 3-4" stroke="#6b4430" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;

// Tiny faces for the wallpaper pattern (used as a CSS data URI).
export function patternUri() {
  const face = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="-11" cy="-11" r="6" fill="${FUR_DARK}"/><circle cx="11" cy="-11" r="6" fill="${FUR_DARK}"/>
    <circle r="15" fill="${FUR}"/><circle cx="-5" cy="-2" r="2.2" fill="${INK}"/><circle cx="5" cy="-2" r="2.2" fill="${INK}"/>
    <ellipse cx="-9" cy="4" rx="3" ry="2" fill="${BLUSH}"/><ellipse cx="9" cy="4" rx="3" ry="2" fill="${BLUSH}"/><ellipse cy="3" rx="2.6" ry="1.8" fill="${INK}"/><rect x="-2.4" y="5" width="4.8" height="4" rx="1" fill="#fff"/></g>`;
  const heart = (x, y) => `<path transform="translate(${x} ${y})" d="M0 3q-6-6-6-9a3 3 0 0 1 6-1a3 3 0 0 1 6 1q0 3-6 9z" fill="#ffc2d1"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><g opacity=".22">${face(40, 45, 1)}${face(130, 130, 0.8)}${heart(135, 40)}${heart(40, 140)}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
