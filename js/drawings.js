// The audience and the bugs.
const INK = "#2d1145";
const stroke = `fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;

const face = (x, y, gap, r, mouthY) => `
  <g class="e-open"><circle cx="${x - gap}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + gap}" cy="${y}" r="${r}" fill="#fff"/><g class="dots" fill="${INK}"><circle cx="${x - gap - 1}" cy="${y}" r="${r * 0.5}"/><circle cx="${x + gap - 1}" cy="${y}" r="${r * 0.5}"/></g></g>
  <g class="e-shut" ${stroke}><path d="M${x - gap - r * 0.7} ${y + 2}q${r * 0.7} ${-r} ${r * 1.4} 0M${x + gap - r * 0.7} ${y + 2}q${r * 0.7} ${-r} ${r * 1.4} 0"/></g>
  <path class="m-calm" ${stroke} d="M${x - 8} ${mouthY}q8 7 16 0"/>
  <path class="m-odd" ${stroke} d="M${x - 9} ${mouthY + 3}q5-7 9-1t9-2"/>
  <g class="m-laugh"><path d="M${x - 14} ${mouthY - 3}h28q-1 21-14 21t-14-21z" fill="${INK}"/><path d="M${x - 7} ${mouthY + 13}q7-7 14 0-3 5-7 5t-7-5z" fill="#ff9dbb"/></g>`;

const wrap = (inner) => `<svg viewBox="0 0 100 130" aria-hidden="true">${inner}</svg>`;

export const PEOPLE = {
  bo: wrap(`<g class="who"><path d="M12 118h76v14H12z" fill="#1fae74"/><g transform="translate(0 -12)"><path d="M12 132q-4-54 38-54t38 54z" fill="#1fae74"/><circle cx="30" cy="66" r="19" fill="#1fae74"/><circle cx="70" cy="66" r="19" fill="#1fae74"/><ellipse cx="50" cy="90" rx="36" ry="22" fill="#1fae74"/>${face(50, 64, 20, 13, 93)}<path d="M50 118l-17-9v18zM50 118l17-9v18z" fill="#ff6a55"/></g>`),
  ama: wrap(`<g class="who"><path d="M26 132V44a24 24 0 0 1 48 0v88z" fill="#8a5bd6"/><circle cx="21" cy="25" r="19" fill="${INK}"/><circle cx="79" cy="25" r="19" fill="${INK}"/><path d="M26 42a24 26 0 0 1 48 0q-24-16-48 0z" fill="${INK}"/><circle cx="26" cy="17" r="6" fill="#ffc928"/><circle cx="74" cy="17" r="6" fill="#ffc928"/>${face(50, 54, 12, 10, 72)}<path d="M29 98q21 13 42 0" fill="none" stroke="#ffc928" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 10"/></g>`),
  ghost: wrap(`<ellipse cx="50" cy="126" rx="26" ry="4" fill="${INK}" opacity=".15"/><g class="who float"><path d="M16 114V62a34 34 0 0 1 68 0v52q-8-11-17 0-8 11-17 0-9-11-17 0-9 11-17 0z" fill="#fff"/><path d="M84 114V62a34 34 0 0 0-22-32q13 30 5 84 9-11 17 0z" fill="#dcd6f5"/>${face(48, 62, 13, 10, 80)}</g>`),
  you: wrap(`<g class="who"><path d="M26 132l48-46M74 132L26 86" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><rect x="18" y="80" width="64" height="11" rx="5" fill="#ff6a55"/><path d="M22 84V42M78 84V42" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><rect x="16" y="40" width="68" height="25" rx="5" fill="#ff6a55"/><path d="M50 45v15M42.500 52.500h15" stroke="#fff" stroke-width="5" stroke-linecap="round"/></g>`),
};

const legs = (c) => `<path d="M24 58L8 50M22 70H5M26 82L11 91M76 58l16-8M78 70h17M74 82l15 9" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
const eyes = (y = 44, l = 38, r = 62, s = 12) => `<circle cx="${l}" cy="${y}" r="${s}" fill="#fff"/><circle cx="${r}" cy="${y}" r="${s}" fill="#fff"/><circle cx="${l + 2}" cy="${y + 1}" r="${s / 2}" fill="${INK}"/><circle cx="${r - 2}" cy="${y + 1}" r="${s / 2}" fill="${INK}"/>`;
const feelers = `<path d="M40 34Q34 14 22 14M60 34q6-20 18-20" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="21" cy="14" r="5" fill="${INK}"/><circle cx="79" cy="14" r="5" fill="${INK}"/>`;
const BUGS = {
  mouth: `${legs(INK)}${feelers}<ellipse cx="50" cy="62" rx="31" ry="32" fill="#ff8a1f"/>${eyes(38)}<path d="M26 58h48q0 32-24 32T26 58z" fill="${INK}"/><path d="M32 58h10v7H32zM46 58h10v9H46zM60 58h9v6h-9z" fill="#fff"/><ellipse cx="50" cy="83" rx="12" ry="6" fill="#ff9dbb"/>`,
  curly: `<text x="16" y="82" font-size="74" font-weight="800" fill="${INK}" text-anchor="middle">{</text><text x="84" y="82" font-size="74" font-weight="800" fill="${INK}" text-anchor="middle">}</text><circle cx="50" cy="78" r="18" fill="#2f9be8"/><circle cx="50" cy="60" r="20" fill="#4fb8f5"/><circle cx="50" cy="38" r="24" fill="#2f9be8"/>${eyes(34, 41, 59, 10)}<path d="M42 50q8 7 16 0" ${stroke}/>`,
  tag: `${legs(INK)}${feelers}<ellipse cx="50" cy="62" rx="32" ry="31" fill="#e84f93"/>${eyes(42)}<rect x="26" y="58" width="48" height="26" rx="4" fill="#fff"/><rect x="26" y="58" width="48" height="7" rx="3" fill="${INK}"/><text x="50" y="80" text-anchor="middle" font-size="15" font-weight="800" fill="${INK}">name</text>`,
  goo: `<path d="M6 88q4-26 22-28 2-30 24-30t24 30q18 4 19 28 0 6-8 6H14q-8 0-8-6z" fill="#8fdc3c"/><path d="M20 94q0 8 5 8t5-8M64 94q0 6 4 6t4-6" fill="#8fdc3c"/>${eyes(48, 41, 63, 12)}<path d="M38 70q14 12 28 0" ${stroke}/><path d="M44 74v8M58 74v8" stroke="#d6ffa3" stroke-width="4" stroke-linecap="round"/>`,
  laugh: `${legs(INK)}${feelers}<circle cx="50" cy="62" r="32" fill="#ffc928"/><circle cx="26" cy="74" r="5" fill="#ff9d3c"/><circle cx="74" cy="74" r="5" fill="#ff9d3c"/><path d="M28 50q8-13 17 0M55 50q9-13 17 0" ${stroke}/><path d="M32 60h36q-1 26-18 26T32 60z" fill="${INK}"/><ellipse cx="50" cy="80" rx="10" ry="5" fill="#ff9dbb"/>`,
  mystery: `${legs(INK)}${feelers}<ellipse cx="50" cy="62" rx="32" ry="31" fill="#8a5bd6"/>${eyes(44)}<text x="50" y="87" text-anchor="middle" font-size="32" font-weight="800" fill="#ffc928">?</text>`,
};
export const bug = (look) => `<svg viewBox="0 0 100 104" aria-hidden="true">${BUGS[look]}</svg>`;
