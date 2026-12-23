// Flowing text around circles. This file is geometry and bookkeeping only.
// It does not measure text itself: the caller passes in a `nextLine` function
// that does, which in the page is Pretext and in the tests is a fake that
// treats every character as 8 px wide.

/**
 * The stretch of a horizontal band that a circle blocks, or null if the
 * circle does not reach the band.
 *
 * A line of text is a band from `top` to `bottom`, not a single y. The
 * circle is widest across the band at whichever y in the band is closest to
 * its centre, so that is where the chord is measured. Measuring at the
 * middle of the line instead lets letters at the top or bottom of a line
 * poke into the circle near its upper and lower edges.
 */
export function blockedBy(circle, top, bottom, gap = 0) {
  const r = circle.r + gap;
  const dy = circle.y < top ? top - circle.y : circle.y > bottom ? circle.y - bottom : 0;
  if (dy >= r) return null;
  const half = Math.sqrt(r * r - dy * dy);
  return [circle.x - half, circle.x + half];
}

/**
 * What is left of [left, right] after removing the blocked stretches, as a
 * list of [start, end] from left to right. Stretches narrower than
 * `minWidth` are thrown away: a 20 px gap between two circles would fit one
 * short word at best and looks like a mistake.
 */
export function freeSpans(left, right, blocked, minWidth = 0) {
  const sorted = blocked.filter(Boolean).sort((a, b) => a[0] - b[0]);
  const spans = [];
  let cursor = left;
  for (const [start, end] of sorted) {
    if (start > cursor) spans.push([cursor, Math.min(start, right)]);
    cursor = Math.max(cursor, end);
    if (cursor >= right) break;
  }
  if (cursor < right) spans.push([cursor, right]);
  return spans.filter(([a, b]) => b - a >= minWidth);
}

/**
 * Lays text out top to bottom, one band at a time.
 *
 *   nextLine(maxWidth, cursor) -> { text, width, end } | null
 *     Returns as much text as fits in maxWidth starting at `cursor`, and the
 *     cursor after it. null when the text has run out.
 *
 * Returns { lines: [{ x, y, width, maxWidth, text }], height, done }.
 * `y` is the top of the line's band. `done` is false if maxLines was hit
 * before the text ran out.
 */
export function flow({ nextLine, width, lineHeight, circles = [], padding = 0, gap = 0, minSpan = 0, top = padding, maxBands = 5000 }) {
  const lines = [];
  let cursor;
  let y = top;
  let finished = false;

  for (let band = 0; band < maxBands && !finished; band += 1) {
    const blocked = circles.map((c) => blockedBy(c, y, y + lineHeight, gap));
    for (const [start, end] of freeSpans(padding, width - padding, blocked, minSpan)) {
      const line = nextLine(end - start, cursor);
      if (line === null) {
        finished = true;
        break;
      }
      lines.push({ x: start, y, width: line.width, maxWidth: end - start, text: line.text });
      cursor = line.end;
    }
    y += lineHeight;
  }

  // The band loop steps past the last line, so drop empty bands at the end.
  const last = lines.at(-1);
  return { lines, height: (last ? last.y + lineHeight : top) + padding, done: finished };
}

/** Keeps a circle inside the column, so it can never be dragged out of reach. */
export function clampCircle(circle, width, height) {
  return {
    ...circle,
    x: Math.min(Math.max(circle.x, circle.r * 0.4), width - circle.r * 0.4),
    y: Math.min(Math.max(circle.y, circle.r * 0.4), Math.max(circle.r * 0.4, height - circle.r * 0.4)),
  };
}
