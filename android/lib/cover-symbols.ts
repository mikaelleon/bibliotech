/**
 * Symbol library for generated covers. Each symbol is a flat silhouette drawn in a 100 x 100 box
 * with absolute path commands (M L H V C Q A Z) only. Paths are filled with the even-odd rule, so
 * a shape drawn inside another one cuts a hole (eyes, doors, window panes).
 *
 * Keep every symbol to one idea that reads at thumbnail size. Parts of one symbol must touch at
 * an edge or sit apart: overlapping parts would cancel each other under even-odd.
 */

const f = (value: number) => Math.round(value * 10) / 10;
const rect = (x: number, y: number, w: number, h: number) => `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
const circ = (cx: number, cy: number, r: number) =>
  `M${f(cx - r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 1 ${f(cx + r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 1 ${f(cx - r)} ${f(cy)}Z`;
const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 1 ${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 1 ${f(cx - rx)} ${f(cy)}Z`;
const poly = (...points: number[]) => {
  let d = "";
  for (let i = 0; i < points.length; i += 2) d += `${i === 0 ? "M" : "L"}${f(points[i])} ${f(points[i + 1])}`;
  return `${d}Z`;
};

export type Placement = { cx: number; cy: number; size: number; flip: boolean; rot: number };

/** Move, scale, mirror and rotate a symbol path into cover space. */
export function placePath(d: string, { cx, cy, size, flip, rot }: Placement): string {
  const k = size / 100;
  const sx = flip ? -k : k;
  const th = (rot * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  const point = (x: number, y: number): string => {
    const dx = (x - 50) * sx;
    const dy = (y - 50) * k;
    return `${f(cx + dx * cos - dy * sin)} ${f(cy + dx * sin + dy * cos)}`;
  };
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? [];
  let i = 0;
  let cmd = "";
  let x = 0;
  let y = 0;
  let out = "";
  const num = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    switch (cmd) {
      case "M":
        x = num();
        y = num();
        out += `M${point(x, y)}`;
        cmd = "L";
        break;
      case "L":
        x = num();
        y = num();
        out += `L${point(x, y)}`;
        break;
      case "H":
        x = num();
        out += `L${point(x, y)}`;
        break;
      case "V":
        y = num();
        out += `L${point(x, y)}`;
        break;
      case "Q": {
        const a = [num(), num()];
        x = num();
        y = num();
        out += `Q${point(a[0], a[1])} ${point(x, y)}`;
        break;
      }
      case "C": {
        const a = [num(), num(), num(), num()];
        x = num();
        y = num();
        out += `C${point(a[0], a[1])} ${point(a[2], a[3])} ${point(x, y)}`;
        break;
      }
      case "A": {
        const rx = num();
        const ry = num();
        const phi = num();
        const large = num();
        const sweep = num();
        x = num();
        y = num();
        out += `A${f(rx * k)} ${f(ry * k)} ${f((flip ? -phi : phi) + rot)} ${large} ${flip ? 1 - sweep : sweep} ${point(x, y)}`;
        break;
      }
      case "Z":
      case "z":
        out += "Z";
        break;
      default:
        i += 1;
    }
  }
  return out;
}

/** Rotate a symbol part around the middle of the box, to build symbols such as crossed swords. */
const turn = (d: string, rot: number) => placePath(d, { cx: 50, cy: 50, size: 100, flip: false, rot });

const sword = () => [
  poly(46, 4, 54, 4, 56, 60, 44, 60),
  rect(30, 60, 40, 6),
  rect(46, 66, 8, 22),
  circ(50, 93, 5),
];

export type SymbolName = keyof typeof SYMBOLS;

export const SYMBOLS = {
  whale: () => [
    "M4 62C8 34 44 22 72 38C82 44 90 38 97 26L97 54C92 62 88 60 95 74C82 68 78 64 70 68C46 86 8 86 4 62Z",
    circ(26, 56, 3),
    "M56 24Q54 16 46 12Q54 10 58 16Q62 8 70 10Q62 16 62 26Z",
  ],
  ship: () => [
    poly(8, 72, 92, 72, 80, 90, 20, 90),
    rect(49, 12, 2, 56),
    poly(47, 16, 47, 66, 18, 66),
    poly(53, 24, 53, 66, 84, 66),
  ],
  anchor: () => [
    circ(50, 14, 8),
    circ(50, 14, 3.5),
    rect(47, 22, 6, 58),
    rect(32, 32, 36, 6),
    "M10 58Q14 86 50 92Q86 86 90 58L78 64Q70 80 50 82Q30 80 22 64Z",
  ],
  boat: () => [
    "M6 62H94Q86 88 64 88H36Q14 88 6 62Z",
    rect(49, 14, 2, 44),
    poly(53, 18, 53, 56, 80, 56),
  ],
  wave: () => {
    const band = (y: number) =>
      `M0 ${y}Q12.5 ${y - 16} 25 ${y}Q37.5 ${y + 16} 50 ${y}Q62.5 ${y - 16} 75 ${y}Q87.5 ${y + 16} 100 ${y}V${y + 10}H0Z`;
    return [band(34), band(52), band(70)];
  },
  crown: () => [
    poly(8, 78, 14, 30, 34, 54, 50, 18, 66, 54, 86, 30, 92, 78),
    rect(8, 82, 84, 10),
    circ(14, 24, 4),
    circ(50, 12, 4),
    circ(86, 24, 4),
  ],
  rook: () => [
    "M24 92V80H30V56H24V34H34V44H44V34H56V44H66V34H76V56H70V80H76V92Z",
  ],
  magnifier: () => [
    circ(42, 42, 30),
    circ(42, 42, 20),
    poly(62, 66, 70, 58, 92, 82, 86, 90, 80, 92),
  ],
  dagger: () => [
    poly(50, 4, 60, 56, 40, 56),
    rect(26, 56, 48, 7),
    rect(45, 63, 10, 24),
    circ(50, 93, 5),
  ],
  key: () => [
    circ(28, 50, 20),
    circ(28, 50, 8),
    rect(48, 46, 44, 8),
    rect(74, 54, 7, 14),
    rect(86, 54, 6, 10),
  ],
  heart: () => [
    "M50 90C10 60 4 32 24 20C38 12 48 22 50 30C52 22 62 12 76 20C96 32 90 60 50 90Z",
  ],
  ghost: () => [
    "M18 92V46C18 10 82 10 82 46V92L70 80L58 92L50 80L42 92L30 80Z",
    circ(38, 46, 6),
    circ(62, 46, 6),
  ],
  bat: () => [
    "M50 30L56 16L58 30Q72 22 96 30Q84 34 82 50Q74 42 66 52Q58 46 50 66Q42 46 34 52Q26 42 18 50Q16 34 4 30Q28 22 42 30L44 16Z",
  ],
  crescent: () => ["M62 8A42 42 0 1 0 92 70A34 34 0 1 1 62 8Z"],
  skull: () => [
    "M50 8C22 8 14 28 18 46C20 56 28 58 30 64V86H42V78H46V86H54V78H58V86H70V64C72 58 80 56 82 46C86 28 78 8 50 8Z",
    circ(34, 44, 8),
    circ(66, 44, 8),
    poly(50, 54, 44, 66, 56, 66),
  ],
  mask: () => [
    "M8 28Q50 8 92 28Q96 62 70 80Q58 88 50 76Q42 88 30 80Q4 62 8 28Z",
    ell(31, 44, 11, 7),
    ell(69, 44, 11, 7),
  ],
  house: () => [
    poly(8, 52, 50, 14, 92, 52, 82, 52, 82, 90, 18, 90, 18, 52),
    "M42 90V68A8 8 0 0 1 58 68V90Z",
  ],
  castle: () => [
    "M10 92V38H22V26H30V38H40V50H60V38H70V26H78V38H90V92Z",
    "M42 92V72A8 8 0 0 1 58 72V92Z",
  ],
  city: () => [
    "M4 92V52H20V30H34V62H46V18H60V56H72V38H86V66H96V92Z",
    rect(24, 40, 6, 6),
    rect(50, 28, 6, 6),
    rect(50, 44, 6, 6),
  ],
  tree: () => [
    poly(50, 6, 70, 32, 30, 32),
    poly(50, 32, 76, 58, 24, 58),
    poly(50, 58, 84, 84, 16, 84),
    rect(46, 84, 8, 10),
  ],
  leaf: () => [
    "M14 88C8 42 40 10 90 10C94 62 62 92 14 88Z",
    poly(22, 80, 24, 76, 74, 26, 72, 30),
  ],
  flower: () => {
    const petals = Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3;
      return circ(50 + Math.cos(a) * 24, 50 + Math.sin(a) * 24, 13);
    });
    return [...petals, circ(50, 50, 9)];
  },
  star: () => [poly(50, 6, 61, 38, 95, 38, 67, 58, 78, 92, 50, 71, 22, 92, 33, 58, 5, 38, 39, 38)],
  star4: () => [poly(50, 4, 60, 40, 96, 50, 60, 60, 50, 96, 40, 60, 4, 50, 40, 40)],
  sun: () => {
    const rays = Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6;
      const b = 0.13;
      const p = (r: number, t: number) => [50 + Math.cos(t) * r, 50 + Math.sin(t) * r];
      const [x1, y1] = p(30, a - b);
      const [x2, y2] = p(48, a);
      const [x3, y3] = p(30, a + b);
      return poly(x1, y1, x2, y2, x3, y3);
    });
    return [circ(50, 50, 22), ...rays];
  },
  planet: () => [circ(50, 50, 24), turn(ell(50, 50, 46, 12), -20), turn(ell(50, 50, 38, 7), -20)],
  book: () => [
    "M48 22C36 14 18 14 6 20V80C18 74 36 74 48 82Z",
    "M52 22C64 14 82 14 94 20V80C82 74 64 74 52 82Z",
  ],
  stack: () => [rect(10, 18, 80, 20), rect(16, 42, 72, 20), rect(10, 66, 80, 20)],
  quill: () => [
    "M88 6C44 10 16 44 14 80L20 88C30 72 34 66 42 60C36 72 32 80 28 92L34 94C50 78 84 54 88 6Z",
  ],
  scroll: () => [
    rect(24, 8, 52, 84),
    rect(32, 22, 36, 4),
    rect(32, 34, 36, 4),
    rect(32, 46, 36, 4),
    rect(32, 58, 24, 4),
  ],
  column: () => [
    rect(14, 12, 72, 10),
    rect(22, 26, 10, 48),
    rect(45, 26, 10, 48),
    rect(68, 26, 10, 48),
    rect(14, 78, 72, 10),
  ],
  scales: () => [
    rect(48, 14, 4, 68),
    rect(14, 22, 72, 4),
    "M4 54H36Q20 74 4 54Z",
    "M64 54H96Q80 74 64 54Z",
    poly(20, 26, 10, 54, 30, 54),
    poly(80, 26, 70, 54, 90, 54),
    rect(32, 84, 36, 8),
  ],
  cross: () => ["M42 6H58V32H84V48H58V94H42V48H16V32H42Z"],
  bell: () => [
    "M50 8C32 8 24 24 22 44C20 62 12 70 8 78H92C88 70 80 62 78 44C76 24 68 8 50 8Z",
    circ(50, 87, 6),
  ],
  hat: () => [rect(6, 76, 88, 10), rect(26, 24, 48, 52), rect(26, 58, 48, 8)],
  hourglass: () => [
    "M22 8H78V16Q78 40 56 50Q78 60 78 84V92H22V84Q22 60 44 50Q22 40 22 16Z",
  ],
  clock: () => [
    circ(50, 50, 42),
    circ(50, 50, 34),
    rect(48, 22, 4, 28),
    rect(52, 48, 22, 4),
  ],
  flame: () => [
    "M50 6C58 30 84 44 80 68C78 86 64 94 50 94C34 94 20 84 20 66C20 52 30 44 36 30C40 40 44 42 46 40C48 30 46 18 50 6Z",
  ],
  rings: () => [circ(50, 50, 44), circ(50, 50, 36), circ(50, 50, 28), circ(50, 50, 20), circ(50, 50, 12), circ(50, 50, 4)],
  eye: () => ["M2 50Q50 4 98 50Q50 96 2 50Z", circ(50, 50, 18), circ(50, 50, 8)],
  coin: () => [circ(50, 50, 42), circ(50, 50, 34), circ(50, 50, 16)],
  chest: () => [
    "M8 46V30Q8 14 24 14H76Q92 14 92 30V46Z",
    rect(8, 46, 84, 42),
    rect(44, 38, 12, 18),
  ],
  gem: () => [
    poly(30, 14, 70, 14, 92, 38, 50, 90, 8, 38),
    poly(30, 38, 70, 38, 50, 72),
  ],
  fox: () => [
    poly(8, 12, 36, 32, 64, 32, 92, 12, 86, 58, 50, 92, 14, 58),
    circ(36, 50, 5),
    circ(64, 50, 5),
  ],
  paw: () => [ell(50, 66, 24, 20), circ(22, 42, 9), circ(40, 26, 9), circ(60, 26, 9), circ(78, 42, 9)],
  pipe: () => [
    "M54 28H80V66Q80 78 67 78Q54 78 54 66Z",
    "M54 38H32Q20 38 18 52V88H28V52Q28 48 32 48H54Z",
  ],
  flask: () => [
    "M40 8H60V14H56V40L84 86Q88 94 80 94H20Q12 94 16 86L44 40V14H40Z",
  ],
  bottle: () => [
    "M44 8H56V28Q70 40 70 56V90H30V56Q30 40 44 28Z",
    rect(40, 56, 20, 20),
  ],
  lattice: () => {
    const holes: string[] = [];
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const x = 26 + col * 24;
        const y = 24 + row * 24;
        holes.push(poly(x, y - 9, x + 9, y, x, y + 9, x - 9, y));
      }
    }
    return [rect(8, 8, 84, 84), ...holes];
  },
  letterA: () => ["M50 6L92 94H74L66 74H34L26 94H8Z", poly(40, 58, 60, 58, 50, 32)],
  windmill: () => {
    const blade = poly(47, 6, 53, 6, 53, 42, 47, 42);
    return [poly(38, 94, 45, 56, 55, 56, 62, 94), ...[45, 135, 225, 315].map((deg) => turn(blade, deg))];
  },
  swords: () => [...sword().map((p) => turn(p, 40)), ...sword().map((p) => turn(p, -40))],
  sword: () => sword(),
  shield: () => [
    "M50 6L88 18V50Q88 78 50 94Q12 78 12 50V18Z",
    "M50 18L76 26V50Q76 70 50 82Q24 70 24 50V26Z",
  ],
  mountain: () => ["M2 90L36 26L50 50L64 32L98 90Z"],
  tent: () => ["M50 8L92 90H8Z", "M50 46L64 90H36Z"],
  bird: () => ["M4 50Q30 18 50 46Q70 18 96 50Q70 40 50 70Q30 40 4 50Z"],
  fish: () => [
    "M8 50Q30 22 62 30Q72 34 78 44L96 28V72L78 56Q72 66 62 70Q30 78 8 50Z",
    circ(24, 46, 3),
  ],
  teacup: () => [
    "M12 34H76V56Q76 82 44 82Q12 82 12 56Z",
    "M76 40H84Q94 40 94 52Q94 64 80 64L76 64V58H80Q86 58 86 52Q86 46 82 46H76Z",
    rect(6, 88, 80, 4),
  ],
  train: () => [
    rect(8, 38, 54, 38),
    rect(62, 26, 28, 50),
    rect(16, 22, 12, 16),
    circ(24, 84, 8),
    circ(48, 84, 8),
    circ(76, 84, 8),
  ],
  pumpkin: () => [
    "M14 58A36 30 0 1 1 86 58A36 30 0 1 1 14 58Z",
    rect(46, 18, 8, 10),
    poly(30, 52, 42, 52, 36, 40),
    poly(58, 52, 70, 52, 64, 40),
    poly(32, 66, 68, 66, 62, 74, 38, 74),
  ],
  octopus: () => {
    const legs = Array.from({ length: 5 }, (_, i) => {
      const x = 22 + i * 13;
      const drift = (i - 2) * 6;
      return `M${x} 46H${x + 10}Q${x + 10 + drift} 68 ${x + drift + 6} 90Q${x + drift - 6} 92 ${x + drift - 8} 84Q${x + drift * 0.5} 66 ${x} 46Z`;
    });
    return ["M22 46A28 32 0 0 1 78 46Z", ...legs];
  },
  globe: () => [circ(50, 50, 42), ell(50, 50, 18, 42), rect(8, 48, 84, 4)],
  palm: () => {
    const fronds = [-165, -130, -90, -50, -15].map((deg) => {
      const a = (deg * Math.PI) / 180;
      const at = (t: number, r: number) => `${f(50 + Math.cos(t) * r)} ${f(34 + Math.sin(t) * r)}`;
      return `M50 34Q${at(a - 0.4, 22)} ${at(a, 40)}Q${at(a + 0.4, 22)} 50 34Z`;
    });
    return ["M46 40H54Q58 66 52 92H44Q50 66 46 40Z", ...fronds];
  },
  axe: () => [rect(44, 8, 8, 86), "M52 10Q98 12 94 62Q74 50 52 56Z"],
  gear: () => {
    const tooth = poly(44, 4, 56, 4, 56, 20, 44, 20);
    return [circ(50, 50, 30), circ(50, 50, 12), ...Array.from({ length: 8 }, (_, i) => turn(tooth, i * 45))];
  },
  fence: () => Array.from({ length: 6 }, (_, i) => poly(8 + i * 14, 90, 8 + i * 14, 32, 15 + i * 14, 22, 22 + i * 14, 32, 22 + i * 14, 90)),
  candle: () => [
    rect(42, 40, 16, 52),
    "M50 8C58 20 62 26 58 34C56 38 44 38 42 34C38 26 44 20 50 8Z",
  ],
  mirror: () => [circ(50, 36, 30), circ(50, 36, 22), poly(46, 66, 54, 66, 56, 92, 44, 92)],
  spade: () => [
    "M50 6C50 6 8 40 8 62C8 78 30 82 44 70C42 82 38 88 32 94H68C62 88 58 82 56 70C70 82 92 78 92 62C92 40 50 6 50 6Z",
  ],
  fan: () => {
    const blades = Array.from({ length: 7 }, (_, i) => {
      const a0 = Math.PI + (i * Math.PI) / 7 + 0.03;
      const a1 = Math.PI + ((i + 1) * Math.PI) / 7 - 0.03;
      const p = (t: number, r: number) => `${f(50 + Math.cos(t) * r)} ${f(92 + Math.sin(t) * r)}`;
      return `M${p(a0, 10)}L${p(a0, 84)}A84 84 0 0 1 ${p(a1, 84)}L${p(a1, 10)}Z`;
    });
    return blades;
  },
  pyramid: () => [poly(50, 12, 94, 88, 6, 88)],
  lightning: () => ["M60 4L22 54H46L38 96L80 40H54Z"],
  pawn: () => [circ(50, 24, 14), "M38 40H62L66 62H34Z", rect(28, 66, 44, 8), rect(22, 78, 56, 12)],
} satisfies Record<string, () => string[]>;

/** Small standing figures, drawn in the same 100 box. They are about 90 units tall, feet on y = 96. */
export const PERSONS: string[] = [
  // Coat and trousers.
  "M50 4A9 9 0 1 1 50 22A9 9 0 1 1 50 4ZM38 26H62L66 62H58V96H52V66H48V96H42V62H34Z",
  // Skirt.
  "M50 4A9 9 0 1 1 50 22A9 9 0 1 1 50 4ZM44 26H56L70 70H30ZM44 70H48V96H44ZM52 70H56V96H52Z",
  // Walking, bag in hand.
  "M52 4A9 9 0 1 1 52 22A9 9 0 1 1 52 4ZM40 26H64L66 60H60L66 96H58L52 66L44 96H36L44 60H38ZM68 50H80V66H68Z",
];
