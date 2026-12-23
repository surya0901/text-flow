import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedBy, clampCircle, flow, freeSpans } from '../src/flow.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

// ---------- blockedBy ----------

test('a band through the centre is blocked for the full diameter', () => {
  assert.deepEqual(blockedBy({ x: 100, y: 50, r: 30 }, 40, 60), [70, 130]);
});

test('a band that only clips the circle is blocked for a shorter chord', () => {
  // Band from 0 to 26, circle centre at y 50, radius 30. Nearest y is 26,
  // 24 away: chord half-width is sqrt(30² - 24²) = 18.
  const [a, b] = blockedBy({ x: 100, y: 50, r: 30 }, 0, 26);
  near(a, 82);
  near(b, 118);
});

test('a band above, below or just touching the circle is not blocked', () => {
  const circle = { x: 100, y: 50, r: 30 };
  assert.equal(blockedBy(circle, 0, 10), null);
  assert.equal(blockedBy(circle, 90, 110), null);
  assert.equal(blockedBy(circle, 0, 20), null); // touches at one point
});

test('the gap widens the circle in every direction', () => {
  assert.deepEqual(blockedBy({ x: 100, y: 50, r: 30 }, 40, 60, 10), [60, 140]);
  assert.notEqual(blockedBy({ x: 100, y: 50, r: 30 }, 0, 15, 10), null);
});

test('every point of a band that is inside the circle is inside the blocked stretch', () => {
  // The property the page depends on: text placed outside the blocked
  // stretch cannot touch the circle anywhere in the band.
  const circle = { x: 200, y: 300, r: 77 };
  for (let top = 200; top < 400; top += 7) {
    const bottom = top + 26;
    const blocked = blockedBy(circle, top, bottom);
    for (let x = 100; x <= 300; x += 3) {
      for (const y of [top, (top + bottom) / 2, bottom]) {
        const inside = Math.hypot(x - circle.x, y - circle.y) < circle.r;
        if (inside) assert.ok(blocked && x > blocked[0] && x < blocked[1], `(${x}, ${y}) is inside the circle but not blocked`);
      }
    }
  }
});

// ---------- freeSpans ----------

test('nothing blocked leaves the whole line', () => {
  assert.deepEqual(freeSpans(20, 380, []), [[20, 380]]);
  assert.deepEqual(freeSpans(20, 380, [null, null]), [[20, 380]]);
});

test('a circle in the middle splits the line in two', () => {
  assert.deepEqual(freeSpans(0, 400, [[150, 250]]), [[0, 150], [250, 400]]);
});

test('a circle over an edge shortens the line from that side', () => {
  assert.deepEqual(freeSpans(0, 400, [[-50, 80]]), [[80, 400]]);
  assert.deepEqual(freeSpans(0, 400, [[330, 460]]), [[0, 330]]);
});

test('overlapping circles merge, in whatever order they are given', () => {
  assert.deepEqual(freeSpans(0, 400, [[200, 300], [100, 220]]), [[0, 100], [300, 400]]);
  assert.deepEqual(freeSpans(0, 400, [[100, 300], [150, 200]]), [[0, 100], [300, 400]]); // one inside the other
});

test('slivers narrower than the minimum are dropped', () => {
  assert.deepEqual(freeSpans(0, 400, [[30, 200], [230, 400]], 50), []);
  assert.deepEqual(freeSpans(0, 400, [[30, 200]], 50), [[200, 400]]);
});

test('a line that is completely covered has no spans', () => {
  assert.deepEqual(freeSpans(0, 400, [[-10, 500]]), []);
});

// ---------- flow ----------

const CHAR = 8;
const WORDS = Array.from({ length: 400 }, (_, i) => `w${i}`);

/** A greedy line breaker over WORDS where every character is 8 px wide. The cursor is a word index. */
function nextLine(maxWidth, cursor = 0) {
  if (cursor >= WORDS.length) return null;
  let text = WORDS[cursor];
  let end = cursor + 1;
  while (end < WORDS.length && (text.length + 1 + WORDS[end].length) * CHAR <= maxWidth) {
    text += ` ${WORDS[end]}`;
    end += 1;
  }
  return { text, width: text.length * CHAR, end };
}

const base = { nextLine, width: 400, lineHeight: 24, padding: 20, gap: 6, minSpan: 60 };
const wordsOf = (lines) => lines.flatMap((l) => l.text.split(' '));

test('with no circles every line is the full column width', () => {
  const { lines, done } = flow(base);
  assert.equal(done, true);
  for (const line of lines) {
    assert.equal(line.x, 20);
    assert.equal(line.maxWidth, 360);
  }
  assert.deepEqual(wordsOf(lines), WORDS);
});

test('every word appears exactly once, in order, however the circles are placed', () => {
  const layouts = [
    [{ x: 200, y: 150, r: 60 }],
    [{ x: 0, y: 100, r: 90 }, { x: 400, y: 260, r: 90 }],
    [{ x: 120, y: 200, r: 50 }, { x: 280, y: 210, r: 50 }, { x: 200, y: 420, r: 80 }],
  ];
  for (const circles of layouts) {
    const { lines, done } = flow({ ...base, circles });
    assert.equal(done, true);
    assert.deepEqual(wordsOf(lines), WORDS);
  }
});

test('no line overlaps a circle, at the top, middle or bottom of the line', () => {
  const circles = [{ x: 130, y: 180, r: 70 }, { x: 330, y: 400, r: 85 }, { x: 200, y: 700, r: 40 }];
  const { lines } = flow({ ...base, circles });
  for (const line of lines) {
    for (const circle of circles) {
      for (const y of [line.y, line.y + 12, line.y + 24]) {
        for (let x = line.x; x <= line.x + line.width; x += 2) {
          assert.ok(Math.hypot(x - circle.x, y - circle.y) >= circle.r, `"${line.text}" touches the circle at (${x}, ${y})`);
        }
      }
    }
  }
});

test('lines stay inside the padding and never exceed the span they were given', () => {
  const { lines } = flow({ ...base, circles: [{ x: 200, y: 200, r: 100 }] });
  for (const line of lines) {
    assert.ok(line.x >= 20 && line.x + line.maxWidth <= 380);
    assert.ok(line.width <= line.maxWidth);
  }
});

test('a circle in the middle gives two lines on the same row, left one first', () => {
  const { lines } = flow({ ...base, circles: [{ x: 200, y: 32, r: 40 }] });
  const row = lines.filter((l) => l.y === 20);
  assert.equal(row.length, 2);
  assert.ok(row[0].x < row[1].x);
  assert.equal(lines.indexOf(row[1]) - lines.indexOf(row[0]), 1); // read left then right
});

test('rows that are fully covered are skipped and the text carries on below', () => {
  const { lines, done } = flow({ ...base, circles: [{ x: 200, y: 140, r: 400 }] }); // covers the first rows entirely
  assert.equal(done, true);
  assert.ok(lines[0].y > 20);
  assert.deepEqual(wordsOf(lines), WORDS);
});

test('a circle that can never be cleared stops at the row limit instead of looping forever', () => {
  const { lines, done } = flow({ ...base, circles: [{ x: 200, y: 0, r: 1e7 }], maxBands: 300 });
  assert.equal(done, false);
  assert.deepEqual(lines, []);
});

test('height covers the last line plus padding', () => {
  const { lines, height } = flow(base);
  assert.equal(height, lines.at(-1).y + 24 + 20);
  assert.equal(flow({ ...base, nextLine: () => null }).height, 40); // no text at all: just the padding
});

test('a circle cannot be dragged out of reach', () => {
  const circle = { x: -500, y: 9000, r: 50 };
  const held = clampCircle(circle, 400, 800);
  assert.deepEqual([held.x, held.y], [20, 780]);
  assert.deepEqual(clampCircle({ x: 200, y: 300, r: 50 }, 400, 800), { x: 200, y: 300, r: 50 });
});
