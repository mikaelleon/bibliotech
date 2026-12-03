/**
 * Generated book covers, laid out like a trade paperback series: a white cover with one accent
 * color per book, a color block in the top-left corner, a white band for the title and author,
 * and a large color panel below with a white line drawing and a small figure for scale.
 * No imported art. The drawing is a symbol chosen from the book's title (see symbolFor).
 *
 * Grid on the 100 x 150 canvas: left column 25 wide (white strip with a vertical series line),
 * corner block 25 x 54, title band 75 x 54, panel 75 x 96.
 *
 * Composition rules every cover follows:
 * - One accent color carries the corner block, the panel, the title and the series line.
 * - One drawing, hung on a third of the panel or bleeding off its right and bottom edge.
 * - The drawing is outline over a barely darker fill, so it reads as line art, not a silhouette.
 * - A small figure stands on the ground band, which gives the scale a reader can feel.
 */
import { PERSONS, SYMBOLS, placePath, type SymbolName } from "./cover-symbols";

/** Art is drawn on a 100 x 150 canvas (2:3, the cover ratio). */
export const COVER_VIEWBOX = "0 0 100 150";

export type CoverShape = { d: string; fill: string; stroke?: string; strokeWidth?: number };
export type CoverScene = {
  /** Cover paper color. */
  background: string;
  /** Accent used for the title and the series line; dark enough to read on paper. */
  titleColor: string;
  /** Neutral for the author. */
  authorColor: string;
  shapes: CoverShape[];
};

export type CoverBook = { id: string; title: string; category?: string };

const PAPER = "#FFFFFF";
const NIGHT = "#1B1F2B";

/**
 * Accents: the eight original swatches first, then more deep and mid tones, then brights. The list
 * can grow: a book's accent is its id hash modulo the length, so adding colors reshuffles covers once
 * and then stays stable. Deep accents get a light figure, see figureColor.
 */
const ACCENTS = [
  // Original deep swatches.
  "#8C3B3F",
  "#2F4A43",
  "#1F3A57",
  "#A24A34",
  "#56704F",
  "#3A2430",
  "#6B5B7A",
  "#7A6A4F",
  // More deep and mid tones.
  "#1F5F66",
  "#7A2E3B",
  "#2B2F5B",
  "#5B3A6E",
  "#3C5A3A",
  "#9C5A2B",
  "#29506B",
  "#6E3B2A",
  "#4A5D23",
  "#A3405E",
  "#35505E",
  "#8A5A83",
  "#C0562F",
  "#B07A1F",
  "#24405C",
  "#5E2F45",
  // Brights: the earlier series colors plus a few more, so a shelf of any size has both deep and bright covers.
  "#3E9E9B",
  "#D0607C",
  "#E4573D",
  "#2552A8",
  "#F3B53F",
  "#6FBBE6",
  "#9AA441",
  "#7C5CB8",
  "#F29878",
  "#4F9A5B",
  "#8E3F6A",
  "#2E8BC0",
  "#C94C8A",
  "#E8832F",
];

function hashId(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (Math.imul(hash, 31) + id.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/** Small seeded generator so a book id always draws the same cover. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function channel(hex: string, index: number): number {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
}

/** Blend two #rrggbb colors; t = 0 is a, t = 1 is b. */
function mix(a: string, b: string, t: number): string {
  const part = (index: number) =>
    Math.round(channel(a, index) + (channel(b, index) - channel(a, index)) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${part(0)}${part(1)}${part(2)}`;
}

function luminance(hex: string): number {
  const lin = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(channel(hex, 0)) + 0.7152 * lin(channel(hex, 1)) + 0.0722 * lin(channel(hex, 2));
}

/** Figures are dark on bright panels and cream on deep ones, so they always stand out. */
function figureColor(accent: string, index: number): string {
  if (luminance(accent) < 0.2) return mix(accent, "#F3E9D6", index === 0 ? 0.92 : 0.6);
  return mix(accent, NIGHT, index === 0 ? 0.78 : 0.5);
}

function accentFor(id: string): string {
  return ACCENTS[hashId(id) % ACCENTS.length];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Darken a color toward night until it reads on the given background. */
function readableOn(color: string, background: string, ratio = 4.5): string {
  let result = color;
  for (let step = 1; step <= 20 && contrast(result, background) < ratio; step += 1) {
    result = mix(color, NIGHT, step * 0.05);
  }
  return result;
}

/** Whichever of dark or light text reads better on a color. */
function inkOn(ground: string): string {
  return contrast(ground, NIGHT) >= contrast(ground, "#FFFFFF") ? NIGHT : "#FFFFFF";
}

/**
 * Title size as a percent of the cover width. The title band is 75 wide with padding, so short
 * titles get to be big and long ones shrink, and four lines always fit above the panel.
 */
export function titleSize(title: string): number {
  const length = title.length;
  if (length <= 8) return 11.5;
  if (length <= 14) return 10;
  if (length <= 24) return 9;
  if (length <= 36) return 7.8;
  if (length <= 52) return 6.8;
  return 6;
}

/** Flat colors for places that show only a swatch (shelf spines). */
export function coverColors(id: string): { background: string; color: string } {
  const accent = accentFor(id);
  return { background: accent, color: inkOn(accent) };
}


/**
 * Exact books first (a title-and-slug match beats a keyword), then keywords in the title,
 * then the category. Symbols are named in cover-symbols.ts.
 */
const BY_SLUG: Record<string, SymbolName> = {
  "moby-dick": "whale",
  "moby-dick-or-the-whale": "whale",
  leviathan: "whale",
  "pride-and-prejudice": "heart",
  "sense-and-sensibility": "heart",
  emma: "heart",
  "romeo-and-juliet": "heart",
  dracula: "bat",
  carmilla: "crescent",
  frankenstein: "lightning",
  "the-strange-case-of-dr-jekyll-and-mr-hyde": "flask",
  "the-picture-of-dorian-gray": "mask",
  "the-time-machine": "hourglass",
  "great-expectations": "clock",
  walden: "tree",
  "origin-of-species": "bird",
  "voyage-of-the-beagle": "anchor",
  "the-wealth-of-nations": "coin",
  "leisure-class": "hat",
  "the-art-of-war": "rook",
  "the-prince": "crown",
  "the-declaration-of-independence-of-the-united-states-of-america": "scroll",
  "the-united-states-constitution": "scroll",
  "the-united-states-bill-of-rights-the-ten-original-amendments-to-the-constitution": "scales",
  "the-federalist-papers": "column",
  "the-mayflower-compact": "ship",
  "abraham-lincoln-s-first-inaugural-address": "hat",
  "abraham-lincoln-s-second-inaugural-address": "hat",
  "lincoln-s-gettysburg-address-given-november-19-1863-on-the-battlefield-near-gett": "hat",
  "john-f-kennedy-s-inaugural-address": "star",
  "give-me-liberty-or-give-me-death": "bell",
  alice: "spade",
  "through-the-looking-glass": "mirror",
  "the-hunting-of-the-snark-an-agony-in-eight-fits": "boat",
  "the-song-of-hiawatha": "tent",
  "paradise-lost": "flame",
  "the-divine-comedy": "rings",
  "the-odyssey-rendered-into-english-prose-for-the-use-of-those-who-cannot-read-the": "ship",
  ulysses: "anchor",
  "plays-of-sophocles-oedipus-the-king-oedipus-at-colonus-antigone": "eye",
  "beowulf-an-anglo-saxon-epic-poem": "sword",
  "the-republic": "column",
  meditations: "sun",
  "thus-spake-zarathustra-a-book-for-all-and-none": "mountain",
  "beyond-good-and-evil": "scales",
  "on-liberty": "bird",
  "second-treatise-of-government": "scales",
  "the-man-who-was-thursday-a-nightmare": "hat",
  "the-kama-sutra-of-vatsyayana-translated-from-the-sanscrit-in-seven-parts-with-pr": "flower",
  "the-yellow-wallpaper": "lattice",
  "jane-eyre-an-autobiography": "candle",
  "wuthering-heights": "house",
  "little-women": "flower",
  "little-women-or-meg-jo-beth-and-amy": "flower",
  "a-christmas-carol-in-prose-being-a-ghost-story-of-christmas": "ghost",
  "anne-of-green-gables": "house",
  "the-adventures-of-tom-sawyer-complete": "fence",
  "adventures-of-huckleberry-finn": "boat",
  "life-on-the-mississippi": "boat",
  "treasure-island": "chest",
  "peter-pan": "star",
  "the-wonderful-wizard-of-oz": "gem",
  "grimms-fairy-tales": "castle",
  "three-hundred-aesop-s-fables-translated-by-george-fyler-townsend": "fox",
  "the-fables-of-aesop-selected-told-anew-and-their-history-traced": "fox",
  "the-adventures-of-sherlock-holmes": "magnifier",
  "the-memoirs-of-sherlock-holmes": "pipe",
  "the-return-of-sherlock-holmes": "hat",
  "the-case-book-of-sherlock-holmes": "book",
  "the-hound-of-the-baskervilles": "paw",
  "a-study-in-scarlet": "letterA",
  "the-sign-of-the-four": "star4",
  "the-mysterious-affair-at-styles": "bottle",
  "the-murder-of-roger-ackroyd": "dagger",
  "the-big-four": "star4",
  "the-mysterious-mr-quin": "mask",
  "the-plymouth-express-affair": "train",
  "whose-body-a-lord-peter-wimsey-novel": "skull",
  "the-innocence-of-father-brown": "cross",
  "the-secret-of-father-brown": "key",
  "the-wisdom-of-father-brown": "eye",
  "the-call-of-cthulhu": "octopus",
  "at-the-mountains-of-madness": "mountain",
  "the-king-in-yellow": "mask",
  "the-phantom-of-the-opera": "mask",
  "the-monk-a-romance": "cross",
  "the-turn-of-the-screw": "ghost",
  "the-legend-of-sleepy-hollow": "pumpkin",
  dubliners: "city",
  "crime-and-punishment": "axe",
  "war-and-peace": "bird",
  "the-count-of-monte-cristo": "castle",
  "twenty-years-after": "swords",
  "a-tale-of-two-cities": "city",
  "the-great-gatsby": "fan",
  "a-farewell-to-arms": "mountain",
  "heart-of-darkness": "boat",
  "the-scarlet-letter": "letterA",
  "don-quixote": "windmill",
  "the-importance-of-being-earnest-a-trivial-comedy-for-serious-people": "mask",
  "a-doll-s-house-a-play": "house",
  "the-complete-works-of-william-shakespeare": "mask",
  "the-works-of-edgar-allan-poe-volume-1": "skull",
  "the-works-of-edgar-allan-poe-volume-2": "skull",
  "the-cask-of-amontillado": "bottle",
  "the-moonstone": "gem",
  "the-black-pearl": "gem",
  "the-blue-castle-a-novel": "castle",
  "the-blue-lagoon-a-romance": "palm",
  "the-enchanted-april": "flower",
  "the-bitter-tea-of-general-yen": "teacup",
  "the-green-dolphin": "fish",
  "the-1990-cia-world-factbook": "globe",
  "the-1991-cia-world-factbook": "globe",
  "the-bible-king-james-version-complete": "cross",
  "the-king-james-version-of-the-bible": "cross",
  "the-confessions-of-st-augustine": "cross",
  "ash-wednesday": "cross",
  "the-book-of-mormon": "book",
  relativity: "planet",
  opticks: "star4",
  "astronomy-for-beginners": "planet",
  "the-wheel-of-earth": "gear",
  "the-flower-and-the-leaf": "leaf",
  "the-cruise-of-the-nona-b-the-story-of-a-cruise-from-holyhead-to-the-wash-with-re": "boat",
  "the-silent-baltic-b-or-detained-near-kiel": "anchor",
  "the-story-of-nelson": "anchor",
  "two-happy-years-in-ceylon": "palm",
  "autobiography-of-benjamin-franklin": "key",
  "far-from-the-madding-crowd": "tree",
  "o-pioneers": "house",
  middlemarch: "city",
  "the-souls-of-black-folk": "sun",
};

const BY_KEYWORD: [RegExp, SymbolName][] = [
  [/\b(whale|leviathan)\b/, "whale"],
  [/\b(murder|killer|poison|crime|corpse|dead|death)\b/, "dagger"],
  [/\b(sherlock|holmes|detective|investigat|clue|mystery|case)\b/, "magnifier"],
  [/\b(secret|key|locked|lodge)\b/, "key"],
  [/\b(ghost|haunt|phantom|spectre|spirit|screw)\b/, "ghost"],
  [/\b(vampire|dracula)\b/, "bat"],
  [/\b(skull|grave|grotesque|poe)\b/, "skull"],
  [/\b(sword|knight|arthur|arthurian)\b/, "sword"],
  [/\b(war|army|soldier|battle|arms|artillery|ensign|military|general|siege)\b/, "shield"],
  [/\b(anchor|navy|naval|mariner|sailor|harbou?r|baltic|nelson)\b/, "anchor"],
  [/\b(sea|ocean|voyages?|cruise|ship|sail|captain|island|navigation|mutiny)\b/, "ship"],
  [/\b(river|rivers|nile|mississippi|thames|lake|stream)\b/, "wave"],
  [/\b(mountains?|peak|alps|everest|heights?)\b/, "mountain"],
  [/\b(moon|night|dream|nightmare|sleep|twilight|eclipse)\b/, "crescent"],
  [/\b(star|stars|comet|astronomy|planet|cosmos|heavens|sky)\b/, "planet"],
  [/\b(sun|sunrise|dawn|golden|day)\b/, "sun"],
  [/\b(love|loved|heart|romance|bride|wife|wives|marriage|lover|sensibility|passion)\b/, "heart"],
  [/\b(king|queen|prince|princess|crown|royal|emperor|count|countess|caesar|throne)\b/, "crown"],
  [/\b(garden|flower|flowers|rose|lily|bloom|spring|april|wood)\b/, "flower"],
  [/\b(forest|tree|trees|woods|green)\b/, "tree"],
  [/\b(leaf|leaves|nature|autumn)\b/, "leaf"],
  [/\b(castle|chateau|fairy|legend|palace|abbey)\b/, "castle"],
  [/\b(house|home|household|room|cottage|manor|hall|chimneys?)\b/, "house"],
  [/\b(city|town|street|london|paris|washington|dublin|boston|confidential)\b/, "city"],
  [/\b(law|laws|rights|liberty|freedom|treaty|act|government|constitution|independence|inaugural|address)\b/, "scales"],
  [/\b(democracy|republic|philosophy|philosophers|ethics|reason|wisdom|politics)\b/, "column"],
  [/\b(god|church|bible|saint|holy|catholic|christ|monk|confessions?|sermons?)\b/, "cross"],
  [/\b(clock|time|hours?|years)\b/, "hourglass"],
  [/\b(fire|flame|inferno|burning|hell|paradise)\b/, "flame"],
  [/\b(mask|play|comedy|earnest|opera|theatre|shakespeare|tragedy|drama)\b/, "mask"],
  [/\b(gold|treasure|wealth|money|coin|fortune|trade|economy|cartels?|business)\b/, "coin"],
  [/\b(pearl|diamond|jewel|gem|emerald|opal|moonstone)\b/, "gem"],
  [/\b(science|species|experiment|experimental|physics|chemistry|electricity|principles|research|researches)\b/, "flask"],
  [/\b(poem|poems|verse|verses|poetry|song|songs|ballad|ode|sonnets?|epic)\b/, "quill"],
  [/\b(train|express|railway|railroad)\b/, "train"],
  [/\b(bird|birds|swallow|eagle|dove|nightingale|raven)\b/, "bird"],
  [/\b(dog|hound|wolf)\b/, "paw"],
  [/\b(fox|fables?)\b/, "fox"],
  [/\b(tea|coffee|supper|dinner)\b/, "teacup"],
  [/\b(fish|dolphin)\b/, "fish"],
  [/\b(pumpkin|hollow)\b/, "pumpkin"],
  [/\b(wallpaper|window)\b/, "lattice"],
  [/\b(hat|thursday)\b/, "hat"],
  [/\b(wheel|engine|machine)\b/, "gear"],
  [/\b(letter|letters)\b/, "letterA"],
  [/\b(windmill|quixote)\b/, "windmill"],
  [/\b(world|globe|geography|atlas|factbook|census)\b/, "globe"],
  [/\b(pyramid|egypt|khartoum|africa|sahara|desert)\b/, "pyramid"],
  [/\b(palm|ceylon|lagoon|tropic)\b/, "palm"],
  [/\b(candle|light)\b/, "candle"],
  [/\b(bell|bells)\b/, "bell"],
  [/\b(dictionary|encyclop\w*|thesaurus|glossary|etymological)\b/, "letterA"],
  [/\b(magazine|journal|quarterly|review|edinburgh|household words)\b/, "stack"],
  [/\b(history|historical|memoirs?|biography|life|autobiography|diary|diaries|story)\b/, "scroll"],
  [/\b(education|essays?|study|studies|manners|guide|lessons?|training|physical)\b/, "book"],
  [/\b(tales?|stories)\b/, "book"],
];

const BY_CATEGORY: Record<string, SymbolName[]> = {
  Fiction: ["book", "key", "house", "bird", "star4", "crescent", "boat", "candle"],
  Classics: ["quill", "column", "book", "crown", "candle", "bell"],
  Philosophy: ["column", "sun", "eye", "scales", "mountain"],
  History: ["scroll", "shield", "column", "ship", "castle", "pyramid"],
  Science: ["flask", "planet", "star4", "gear", "leaf", "globe"],
  Technology: ["gear", "lightning", "flask", "globe"],
  Business: ["coin", "scales", "gear", "city"],
  Poetry: ["quill", "bird", "leaf", "flower", "crescent", "sun"],
  Children: ["star", "tree", "boat", "fox", "tent", "fish"],
  Education: ["book", "candle", "pawn", "globe"],
};

const FALLBACK: SymbolName[] = ["book", "star4", "crescent", "sun", "leaf", "bird"];

/** Which symbol fits a book: its slug, then words in its title, then its category. */
export function symbolFor(book: CoverBook): SymbolName {
  const exact = BY_SLUG[book.id];
  if (exact) return exact;
  const title = book.title.toLowerCase();
  for (const [pattern, symbol] of BY_KEYWORD) {
    if (pattern.test(title)) return symbol;
  }
  const pool = (book.category && BY_CATEGORY[book.category]) || FALLBACK;
  return pool[hashId(book.id) % pool.length];
}

/** The cover scene for a book. The id picks the accent and layout; the title picks the symbol. */
export function coverArt(book: CoverBook): CoverScene {
  const hash = hashId(book.id);
  const next = seeded(hash ^ 0x9e3779b9);
  const accent = accentFor(book.id);
  const night = (t: number) => mix(accent, NIGHT, t);
  const light = (t: number) => mix(accent, "#FFFFFF", t);
  const flip = next() < 0.5;
  const shapes: CoverShape[] = [];
  const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;

  // Panel and its tonal facets.
  shapes.push({ d: box(25, 54, 75, 96), fill: accent });
  const y1 = 92 + next() * 22;
  const y2 = 78 + next() * 24;
  shapes.push({ d: `M25 ${y1.toFixed(1)}L100 ${y2.toFixed(1)}L100 150L25 150Z`, fill: night(0.1) });
  const lx = 48 + next() * 30;
  shapes.push({ d: `M${lx.toFixed(1)} 54H100V${(70 + next() * 24).toFixed(1)}Z`, fill: light(0.1) });

  // The drawing: large, on a third of the panel or bleeding off its right and bottom edge.
  const layout = Math.floor(next() * 3);
  const place =
    layout === 0
      ? { cx: flip ? 50 : 75, cy: 96 + next() * 6, size: 56 + next() * 8 }
      : layout === 1
        ? { cx: 84, cy: 108 + next() * 6, size: 92 + next() * 8 }
        : { cx: 62, cy: 98 + next() * 4, size: 66 + next() * 6 };
  const rot = layout === 1 ? (next() - 0.5) * 12 : 0;
  const drawing = SYMBOLS[symbolFor(book)]()
    .map((part) => placePath(part, { ...place, flip: layout === 0 ? flip : false, rot }))
    .join("");
  shapes.push({ d: drawing, fill: night(0.14), stroke: "#FFFFFF", strokeWidth: 1.1 });

  // Ground band and a figure or two for scale.
  shapes.push({ d: box(25, 137, 75, 13), fill: light(0.42) });
  const people = 1 + (next() < 0.35 ? 1 : 0);
  for (let i = 0; i < people; i += 1) {
    const size = 24 - i * 4;
    const x = i === 0 ? 40 + next() * 40 : 40 + next() * 40;
    const person = PERSONS[Math.floor(next() * PERSONS.length)];
    shapes.push({
      d: placePath(person, { cx: x, cy: 138 - size * 0.46, size, flip: next() < 0.5, rot: 0 }),
      fill: figureColor(accent, i),
    });
  }

  // White overlays hide any drawing that spills past the panel, then the corner block sits on top.
  shapes.push({ d: box(25, 0, 75, 54), fill: PAPER });
  shapes.push({ d: box(0, 54, 25, 96), fill: PAPER });
  shapes.push({ d: box(0, 0, 25, 54), fill: accent });
  shapes.push({
    d: SYMBOLS[symbolFor(book)]().map((part) => placePath(part, { cx: 12.5, cy: 27, size: 30, flip: false, rot: 0 })).join(""),
    fill: "#FFFFFF",
  });

  return { background: PAPER, titleColor: readableOn(accent, PAPER), authorColor: NIGHT, shapes };
}
