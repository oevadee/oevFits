/**
 * Drawn behind an outfit, 300 by 400. Clothes cover the middle, so what there is to see stands at
 * the sides. Everything is of middling brightness and low contrast: black clothes and white shoes
 * must both stand out on it.
 */
const scene = (content: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice">${content}</svg>`;

const fade = (id: string, from: string, to: string) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`;

const ROOM = scene(`${fade('wall', '#A99C8C', '#B5A898')}
<rect width="300" height="400" fill="url(#wall)"/>
<rect x="16" y="34" width="84" height="118" rx="3" fill="#C3B8A9"/>
<rect x="22" y="40" width="34" height="106" fill="#9FB0B8"/><rect x="60" y="40" width="34" height="106" fill="#A6B6BD"/>
<path d="M22 146 V112 C32 104 46 106 56 112 V146 Z M60 146 V114 C72 104 84 108 94 116 V146 Z" fill="#8FA08F"/>
<rect x="10" y="150" width="96" height="7" rx="2" fill="#C3B8A9"/>
<rect x="226" y="58" width="50" height="62" rx="2" fill="#8C7D6C"/><rect x="231" y="63" width="40" height="52" fill="#BEB2A2"/>
<circle cx="251" cy="84" r="10" fill="#A98F78"/><path d="M231 115 V104 L246 94 L258 103 L271 92 V115 Z" fill="#8F9A8A"/>
<rect y="312" width="300" height="88" fill="#8A7865"/><rect y="304" width="300" height="8" fill="#C0B4A4"/>
<path d="M0 340 H300 M0 370 H300" stroke="#7E6D5B" stroke-width="1.5"/>
<path d="M60 312 V340 M170 312 V340 M250 312 V340 M110 340 V370 M215 340 V370 M40 370 V400 M150 370 V400 M270 370 V400" stroke="#7E6D5B" stroke-width="1.5"/>
<ellipse cx="150" cy="372" rx="126" ry="20" fill="#A39485"/><ellipse cx="150" cy="372" rx="108" ry="15" fill="none" stroke="#B5A898" stroke-width="2"/>
<path d="M268 282 C262 250 246 238 234 234 C240 252 250 270 266 284 Z M269 282 C268 244 276 222 290 210 C294 236 286 262 271 284 Z M267 284 C254 270 238 268 226 272 C236 282 252 288 266 287 Z M271 284 C280 264 294 258 304 260 C298 276 286 286 272 287 Z" fill="#6F846D"/>
<path d="M252 284 H286 L281 326 H257 Z" fill="#B08D74"/><rect x="249" y="280" width="40" height="9" rx="3" fill="#BA987F"/>
<path d="M30 326 V216" stroke="#75695B" stroke-width="4"/><path d="M12 216 L20 180 H40 L48 216 Z" fill="#CDBFA6"/><ellipse cx="30" cy="328" rx="15" ry="4" fill="#75695B"/>`);

const tree = (x: number, y: number, size: number, leaves: string, light: string) =>
  `<path d="M${x - 4 * size} ${y} L${x - 2.5 * size} ${y - 60 * size} H${x + 2.5 * size} L${x + 4 * size} ${y} Z" fill="#776A5A"/>
<circle cx="${x}" cy="${y - 88 * size}" r="${34 * size}" fill="${leaves}"/><circle cx="${x - 24 * size}" cy="${y - 66 * size}" r="${25 * size}" fill="${leaves}"/>
<circle cx="${x + 25 * size}" cy="${y - 68 * size}" r="${26 * size}" fill="${leaves}"/><circle cx="${x - 9 * size}" cy="${y - 96 * size}" r="${19 * size}" fill="${light}"/>`;

const PARK = scene(`${fade('sky', '#93A9B8', '#B7C1BF')}
<rect width="300" height="400" fill="url(#sky)"/>
<path d="M40 62 a14 14 0 0 1 26 -6 a11 11 0 0 1 17 8 a8 8 0 0 1 -2 16 H42 a9 9 0 0 1 -2 -18 Z M206 40 a11 11 0 0 1 20 -5 a9 9 0 0 1 14 7 a6 6 0 0 1 -2 12 H207 a7 7 0 0 1 -1 -14 Z" fill="#C2CBCB"/>
<path d="M0 236 C50 206 96 214 150 226 C206 204 256 208 300 228 V400 H0 Z" fill="#8FA392"/>
<path d="M0 262 C70 240 130 250 190 256 C240 248 276 250 300 258 V400 H0 Z" fill="#7F967C"/>
<path d="M134 258 C142 256 152 256 160 257 C172 290 150 312 178 340 C192 356 214 380 222 400 H62 C80 366 124 348 128 318 C132 294 126 276 134 258 Z" fill="#B3A891"/>
${tree(34, 296, 1.25, '#6C8467', '#7A9273')}${tree(272, 286, 1.1, '#718A6B', '#80987A')}${tree(98, 250, 0.4, '#7B9279', '#869C83')}${tree(214, 250, 0.45, '#7B9279', '#869C83')}
<path d="M224 330 H286 M224 320 H286" stroke="#8B7760" stroke-width="6" stroke-linecap="round"/><path d="M232 334 V350 M278 334 V350" stroke="#5F645F" stroke-width="4" stroke-linecap="round"/>
<path d="M14 372 l3 -10 l3 10 M30 384 l3 -10 l3 10 M262 380 l3 -10 l3 10 M284 368 l3 -10 l3 10" stroke="#6C8467" stroke-width="2.5" fill="none" stroke-linecap="round"/>`);

const house = (x: number, top: number, width: number, wall: string, pane: string) => {
  const columns = Math.max(2, Math.floor((width - 8) / 18));
  const gap = (width - columns * 10) / (columns + 1);
  let panes = '';
  for (let y = top + 16; y < 268; y += 26) {
    for (let column = 0; column < columns; column += 1) {
      const isLit = (column * 7 + y) % 5 === 0;
      panes += `<rect x="${x + gap + column * (10 + gap)}" y="${y}" width="10" height="15" rx="1" fill="${isLit ? '#CDB994' : pane}"/>`;
    }
  }
  return `<rect x="${x}" y="${top}" width="${width}" height="${320 - top}" fill="${wall}"/>${panes}`;
};

const CITY = scene(`${fade('dusk', '#8793A6', '#B9AAA8')}
<rect width="300" height="400" fill="url(#dusk)"/>
<path d="M0 320 V150 H26 V128 H58 V168 H92 V112 H126 V184 H160 V140 H196 V172 H226 V118 H262 V150 H300 V320 Z" fill="#8F95A3"/>
${house(-6, 92, 62, '#7C7F8D', '#8D91A0')}${house(56, 172, 46, '#887F84', '#978F94')}${house(202, 186, 42, '#7F8792', '#9098A3')}${house(244, 106, 62, '#857C80', '#958C91')}
<path d="M56 300 H102 V320 H56 Z" fill="#6F6A70"/><path d="M54 290 H104 L108 302 H50 Z" fill="#A98A83"/>
<rect y="318" width="300" height="82" fill="#8D8B8D"/><rect y="318" width="300" height="7" fill="#A3A0A0"/>
<path d="M0 352 H300 M70 325 L52 352 M150 325 V352 M230 325 L248 352 M36 352 L4 400 M118 352 L108 400 M182 352 L192 400 M264 352 L296 400" stroke="#807E81" stroke-width="1.5"/>
<path d="M284 340 V196 C284 182 266 182 264 194" stroke="#5E6069" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M255 194 H273 L269 204 H259 Z" fill="#D2BF98"/><path d="M278 340 H290 V334 H278 Z" fill="#5E6069"/>`);

const fir = (x: number, y: number, size: number, green: string) =>
  `<rect x="${x - 4 * size}" y="${y - 10 * size}" width="${8 * size}" height="${12 * size}" fill="#75695F"/>` +
  [0, 26, 50].map((up, i) => {
    const half = (38 - i * 8) * size;
    const foot = y - (8 + up) * size;
    const tip = foot - (46 - i * 4) * size;
    return `<path d="M${x - half} ${foot} L${x} ${tip} L${x + half} ${foot} Z" fill="${green}"/><path d="M${x - half * 0.42} ${foot - (foot - tip) * 0.58} L${x} ${tip} L${x + half * 0.42} ${foot - (foot - tip) * 0.58} L${x + half * 0.16} ${foot - (foot - tip) * 0.48} L${x} ${foot - (foot - tip) * 0.6} L${x - half * 0.18} ${foot - (foot - tip) * 0.46} Z" fill="#C6D0D8"/>`;
  }).join('');

const FLAKES = [[24, 40], [70, 82], [118, 30], [164, 70], [210, 34], [252, 88], [284, 46], [44, 132], [100, 140], [196, 124], [236, 160], [286, 150], [14, 200], [144, 176], [270, 214], [60, 226]];
const SNOW = scene(`${fade('cold', '#8497AB', '#AEBBC7')}
<rect width="300" height="400" fill="url(#cold)"/>
<path d="M0 232 L52 168 L92 212 L146 146 L204 214 L244 176 L300 232 V400 H0 Z" fill="#94A5B6"/>
<path d="M52 168 L70 188 L60 186 L50 194 L38 186 Z M146 146 L170 174 L156 172 L146 184 L134 172 L124 173 Z M244 176 L260 192 L250 190 L242 198 L230 190 Z" fill="#C0CBD5"/>
<path d="M0 262 C60 236 120 252 170 258 C220 244 262 246 300 256 V400 H0 Z" fill="#B0BDC9"/>
${fir(92, 264, 0.5, '#7E938F')}${fir(212, 262, 0.45, '#7E938F')}${fir(34, 318, 1.15, '#647D78')}${fir(268, 306, 1, '#6A837E')}
<path d="M0 318 C70 296 150 314 210 320 C250 310 280 308 300 312 V400 H0 Z" fill="#BCC7D1"/>
<path d="M0 366 C80 348 170 372 300 356 V400 H0 Z" fill="#B0BDC9"/>
${FLAKES.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1.8 + (i % 3) * 0.7}" fill="#D6DEE5"/>`).join('')}`);

export const SCENES = { room: ROOM, park: PARK, city: CITY, snow: SNOW } as const;
