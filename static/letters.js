// Draws a text for the box, once, as columns of LEDs. Large letters come from the page's font, small ones from the blocks below.

// Capitals from 5 rows of blocks. Only the space between the strokes grows with the size, so they are sharp from 5 to 12 LEDs.
const SIGNS = {};
`A .#. #.# ### #.# #.# | B ##. #.# ##. #.# ##. | C ### #.. #.. #.. ### | D ##. #.# #.# #.# ##. | E ### #.. ##. #.. ### | F ### #.. ##. #.. #..
G ### #.. #.# #.# ### | H #.# #.# ### #.# #.# | I # # # # # | J ..# ..# ..# #.# ### | K #.# #.# ##. #.# #.# | L #.. #.. #.. #.. ###
M ##### #.#.# #.#.# #.#.# #.#.# | N #..# ##.# #.## #..# #..# | O ### #.# #.# #.# ### | P ### #.# ### #.. #.. | Q ###. #.#. #.#. #.#. #### | R ### #.# ##. #.# #.#
S ### #.. ### ..# ### | T ### .#. .#. .#. .#. | U #.# #.# #.# #.# ### | V #.# #.# #.# #.# .#. | W #.#.# #.#.# #.#.# #.#.# ##### | X #.# #.# .#. #.# #.#
Y #.# #.# ### .#. .#. | Z ### ..# .#. #.. ### | 0 ### #.# #.# #.# ### | 1 .# ## .# .# .# | 2 ### ..# ### #.. ### | 3 ### ..# .## ..# ###
4 #.# #.# ### ..# ..# | 5 ### #.. ### ..# ### | 6 ### #.. ### #.# ### | 7 ### ..# ..# ..# ..# | 8 ### #.# ### #.# ### | 9 ### #.# ### ..# ###
. . . . . # | , .. .. .. .# #. | : . . # . # | ; .. .. .# .. #. | ! # # # . # | ? ### ..# .## ... .#. | - ... ... ### ... ... | _ ... ... ... ... ###
+ ... .#. ### .#. ... | = ... ... ### ... ### | * ... #.# .#. #.# ... | / ..# ..# .#. #.. #.. | ( .# #. #. #. .# | ) #. .# .# .# #. | ' # # . . . | " #.# #.# ... ... ...
% #...# ...#. ..#.. .#... #...# | # .#.#. .#.#. ##### .#.#. ##### | & .#.. #.#. .#.. #.## .### | € .### #... ###. #... .### | < ..# .#. #.. .#. ..# | > #.. .#. ..# .#. #..`
  .split(/ \| |\n/).forEach(line => { const [sign, ...rows] = line.split(' '); SIGNS[sign] = rows; });
const ABOVE = { '\u0308': ['#.#', '...'], '\u0301': ['..#', '.#.'], '\u0300': ['#..', '.#.'], '\u0302': ['.#.', '#.#'], '\u030C': ['#.#', '.#.'], '\u0303': ['.##', '##.'], '\u030A': ['.#.', '.#.'] }; // dots, accents, ring
const SMALL = 12; // up to this size the blocks are used

const EMOJI = /\p{Emoji_Presentation}|\uFE0F/u, drawn = new Map();
let family = 'sans-serif'; // the font of the device, until the page's own is loaded and for other alphabets
export const fontReady = globalThis.FontFace
  ? new FontFace('BabelSans', 'url(fonts/BabelSans-Bold.ttf)', { weight: 'bold' }).load().then(f => { fonts.add(f); family = 'BabelSans, sans-serif'; drawn.clear(); }, () => {}) : Promise.resolve();

// { wide, high, signs, at }. at(column, y, colour) gives the colour of one LED, or nothing. Emoji keep their own colours.
// Instead of a colour it takes a function too, which gets the number of the letter and returns its colour.
// high: how many LEDs. broad: how many LEDs a small letter is wide, 3 or 4.
// signs says where each letter is: { from, wide }, never wider than the box.
export function letters(text, high = 20, broad = 3) {
  text = String(text ?? '').trim();
  if (high > SMALL) broad = 0;
  const key = high + ' ' + broad + text;
  if (!drawn.has(key)) {
    if (drawn.size > 999) drawn.clear();
    drawn.set(key, draw(text, high, broad));
  }
  return drawn.get(key);
}

function draw(text, high, broad) {
  const small = high <= SMALL, columns = [], number = [], signs = [];
  if (small) text = text.toUpperCase();
  const all = (Intl.Segmenter ? [...new Intl.Segmenter().segment(text)].map(s => s.segment) : [...text]).slice(0, 200);
  const accents = small && all.some(s => ABOVE[s.normalize('NFD')[1]]);
  let pen;
  all.forEach((sign, n) => {
    if (n) columns.push(...Array(small ? 1 : 2).fill([])); // dark ones in between
    const from = columns.length, lit = !sign.trim() ? Array(small ? 2 : 5).fill([]) : small && blocks(sign, high, broad, accents) || (pen ??= createPen(all, high))(sign);
    columns.push(...lit);
    signs.push({ from, wide: lit.length });
    number.length = from; number.push(...lit.map(() => n));
  });
  return { wide: columns.length, high, signs, at(column, y, tint) {
    const dot = columns[column]?.[y];
    if (dot) return dot.own || (typeof tint === 'function' ? tint(number[column]) : tint).map(v => v * dot.light);
  } };
}

function blocks(sign, high, broad, accents) {
  const [letter, mark] = sign.normalize('NFD'), rows = SIGNS[letter];
  if (!rows) return;
  const space = high - 3 - (accents ? 2 : 0), upper = Math.floor(space / 2), wide = rows[0].length;
  const tall = [...(accents ? ABOVE[mark] ?? ['', ''] : []), ...[1, upper, 1, space - upper, 1].flatMap((n, i) => Array(n).fill(rows[i]))];
  const across = wide === 3 && broad === 4 ? [0, 1, 1, 2] : [...rows[0]].map((_, i) => i);
  return across.map(i => tall.map(row => row[i] === '#' && { light: 1 }));
}

function createPen(all, high) { // for large letters, and for everything the blocks do not have
  const g = new OffscreenCanvas(20, 20).getContext('2d', { willReadFrequently: true });
  const measure = (sign, size) => {
    g.font = `bold ${size}px ${family}`;
    const m = g.measureText(sign);
    return { up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent, left: m.actualBoundingBoxLeft, across: m.actualBoundingBoxLeft + m.actualBoundingBoxRight };
  };
  // the highest and the lowest letter decide the size, so a text in capitals uses the whole height
  const { up, down } = measure('H' + all.filter(s => !EMOJI.test(s)).join(''), 100), base = Math.round(high * up / (up + Math.max(0, down)));
  return sign => {
    const own = EMOJI.test(sign);
    let size = 100 * base / up, box = measure(sign, size), y = base;
    if (own) { // as large as it fits
      box = measure(sign, size *= high / Math.max(box.up + box.down, box.across));
      y = (high + box.up - box.down) / 2;
    }
    const narrow = Math.min(1, 20 / box.across), wide = Math.ceil(box.across * narrow) || 1;
    g.resetTransform(); g.clearRect(0, 0, 20, 20);
    g.setTransform(narrow, 0, 0, 1, box.left * narrow, y); g.fillStyle = '#fff'; g.fillText(sign, 0, 0);
    const { data } = g.getImageData(0, 0, wide, high);
    return Array.from({ length: wide }, (_, x) => Array.from({ length: high }, (_, y) => {
      const i = (x + y * wide) * 4, light = Math.min(1, data[i + 3] / 255 * 2 - 0.2); // bold, with sharp edges
      return light > 0 && { light, own: own && [0, 1, 2].map(k => data[i + k] / 255 * light) };
    }));
  };
}
