/**
 * Generated book covers: flat color blocks and one bold symbol that fits the book's title.
 * No imported art. The look is a cloth-bound classics series: a solid ground cut into tonal
 * facets, a near-black silhouette with a cream paper-cut outline, and the title in the open top.
 *
 * Composition rules every cover follows:
 * - One symbol, one idea. It sits in the lower two thirds so the title keeps clear ground above it.
 * - The symbol hangs on a third line or bleeds off an edge, never dead center and small.
 * - Three tones of one color for the ground, one dark ink for the symbol, one cream for its outline.
 * - A seeded flip and layout pick make covers that share a symbol still look different.
 */
import { SYMBOLS, placePath, type SymbolName } from "./cover-symbols";

/** Art is drawn on a 100 x 150 canvas (2:3, the cover ratio). */
export const COVER_VIEWBOX = "0 0 100 150";

export type CoverShape = { d: string; fill: string; stroke?: string; strokeWidth?: number };
export type CoverScene = {
  background: string;
  /** Text color that reads on the background. */
  ink: string;
  shapes: CoverShape[];
};

export type CoverBook = { id: string; title: string; category?: string };

const CREAM = "#EADBBE";
const NIGHT = "#15110F";

/** Grounds, taken from the series look: teal, forest, plum, tan, orange, red, navy, rust, olive, rose. */
const GROUNDS = [
  "#2A9CA3",
  "#2E5B4C",
  "#6B3F7B",
  "#B89B76",
  "#E28B2D",
  "#D8452F",
  "#2D4A70",
  "#A8523C",
  "#7E8D4B",
  "#C9788A",
  "#3F6F8F",
  "#8A6A9C",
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

function groundFor(id: string): string {
  return GROUNDS[hashId(id) % GROUNDS.length];
}

const PAPER = "#F6EEDF";

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Whichever of dark or light text reads better on the ground. */
function inkOn(ground: string): string {
  return contrast(ground, NIGHT) >= contrast(ground, PAPER) ? NIGHT : PAPER;
}

/**
 * Title size as a percent of the cover width. Short titles get to be big; long ones shrink so
 * the title, rule and author stay inside the open top of the cover, above the symbol.
 */
export function titleSize(title: string): number {
  const length = title.length;
  if (length <= 12) return 14;
  if (length <= 24) return 12;
  if (length <= 36) return 10.5;
  if (length <= 52) return 9;
  return 8;
}

/** Flat colors for places that show only a swatch (shelf spines). */
export function coverColors(id: string): { background: string; color: string } {
  const ground = groundFor(id);
  return { background: ground, color: inkOn(ground) };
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

/** The cover scene for a book. The id picks the ground, facets and layout; the title picks the symbol. */
export function coverArt(book: CoverBook): CoverScene {
  const hash = hashId(book.id);
  const next = seeded(hash ^ 0x9e3779b9);
  const ground = groundFor(book.id);
  const flip = next() < 0.5;
  const fx = (x: number) => (flip ? 100 - x : x);
  const shapes: CoverShape[] = [];

  // Tonal facets: three angular blocks of the ground color, darker toward the foot.
  const y1 = 62 + next() * 22;
  const y2 = 60 + next() * 22;
  shapes.push({ d: `M${fx(0)} ${y1.toFixed(1)}L${fx(100)} ${y2.toFixed(1)}L${fx(100)} 150L${fx(0)} 150Z`, fill: mix(ground, NIGHT, 0.14) });
  const a = 28 + next() * 30;
  const b = 92 + next() * 24;
  shapes.push({ d: `M${fx(0)} 150L${fx(a)} 150L${fx(0)} ${b.toFixed(1)}Z`, fill: mix(ground, NIGHT, 0.28) });
  const c = 44 + next() * 30;
  const e = 104 + next() * 22;
  shapes.push({ d: `M${fx(100)} ${e.toFixed(1)}L${fx(100)} 150L${fx(c)} 150Z`, fill: mix(ground, "#FFFFFF", 0.12) });

  // Layout: a large symbol on a third, a bigger one bleeding off an edge, or one centered low.
  const layout = Math.floor(next() * 3);
  const third = next() < 0.5 ? 100 / 3 : 200 / 3;
  const place =
    layout === 0
      ? { cx: third, cy: 98 + next() * 6, size: 56 + next() * 8 }
      : layout === 1
        ? { cx: flip ? 24 : 76, cy: 112 + next() * 8, size: 84 + next() * 10 }
        : { cx: 50, cy: 100, size: 64 + next() * 8 };
  const rot = layout === 1 ? (next() - 0.5) * 16 : 0;

  // One path per symbol, so shapes drawn inside others cut holes under the even-odd fill.
  const d = SYMBOLS[symbolFor(book)]()
    .map((part) => placePath(part, { ...place, flip, rot }))
    .join("");
  shapes.push({ d, fill: CREAM, stroke: CREAM, strokeWidth: 2.4 });
  shapes.push({ d, fill: mix(ground, NIGHT, 0.82) });

  return { background: ground, ink: inkOn(ground), shapes };
}
