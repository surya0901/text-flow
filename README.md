# Text flow

**[Live demo](https://surya0901.github.io/text-flow/)**

An essay whose text flows around three circles. Drag a circle and every line re-wraps as it moves, splitting in two when the circle sits in the middle of the column. The text is drawn on a canvas and laid out one line at a time with [Pretext](https://github.com/chenglou/pretext).

![The page on a phone, and the same page with outlines showing the room each line was given](docs/screens.png)

```
npm install
npm run dev
npm test
```

The circles can also be moved with the arrow keys (hold shift for bigger steps).

The [Codédex tutorial](https://www.codedex.io/projects/create-a-scrollable-text-wrap-effect-with-pretext) wraps text around rectangular images by pulling in the left or right edge of each line. This version uses circles, lets a line split into two stretches with a shape between them, and keeps the geometry in a module with its own tests.

## Why not let the browser do it

CSS can wrap text around a floated shape. What it cannot do is tell you where the lines ended up without laying the page out first, and that is slow to ask for repeatedly. Move a shape sixty times a second and the page stutters.

Pretext splits the work in two. `prepareWithSegments()` runs once: it finds every place a line may break and measures each piece. After that, `layoutNextLineRange()` answers "how much of the text fits in this many pixels, starting here?" with arithmetic on the saved numbers. No page layout is involved.

In the browser check, laying out the whole essay 200 times took about 10 ms, so one layout is around a twentieth of a millisecond. A screen refresh is 16 ms.

## How a line finds its room

All of this is in [`src/flow.js`](src/flow.js), which knows nothing about fonts or canvases.

1. **Take one row**, a band as tall as a line of text.
2. **For each circle, find the stretch of the row it covers.** This is the chord of the circle across the band: `half width = √(r² − d²)`, where `d` is how far the band is from the circle's centre.
3. **Subtract those stretches from the column.** What remains is one span, two, or none.
4. **Hand each span to Pretext**: "this much room, carry on from where you stopped."
5. **Move down one row** and repeat until the text runs out.

Nothing in that loop draws a curve. Each row simply gets a different width from the one above, and the edge of the text ends up following the circle.

Two details that matter:

- **The chord is measured where the band comes closest to the circle's centre**, not at the middle of the line. A line is a band with height. Measured at its middle, the tops or bottoms of letters cut into the circle near its upper and lower edges. A test checks that no point of any line, at its top, middle or bottom, falls inside a circle.
- **Spans under 64 px are left empty.** A sliver between two circles fits one short word at best and looks like a mistake.

## Testing layout without a browser

`flow()` does not measure text. It is given a `nextLine` function that does. On the page that function calls Pretext. In the tests it is a ten line fake that treats every character as 8 px wide.

That keeps the geometry tests in Node, with exact numbers. They check that every word appears exactly once and in order however the circles are placed, that covered rows are skipped, and that a circle too large to ever clear stops at a row limit instead of looping forever.

The browser check then runs the real thing with Pretext at phone and desktop widths, before and after dragging: the drawn text matches the essay exactly, no line is wider than its span, and no line touches a circle.

## Other things worth knowing

- **The canvas is redrawn at most once per screen refresh.** Pointer events can arrive faster than that, so they set a flag and the drawing happens in `requestAnimationFrame`.
- **Canvas text is blurry on phones unless the bitmap is scaled** by the device pixel ratio. It is, capped at 2.
- **Canvas text is invisible to screen readers and to find-in-page.** The essay is also in the page as ordinary hidden paragraphs for both.
- **The circles are real buttons** placed over the canvas, so they take keyboard focus. The canvas only draws text.
- **Circle positions are stored as a share of the column width**, so rotating a phone keeps them in the same place relative to the text.

```
src/flow.js    circle chords, free spans, the row by row loop
src/main.js    Pretext, canvas drawing, dragging
src/essay.js   the text
test/          20 tests on flow.js
```

## Limits

- Text jumps across a circle in the middle of the column, left span then right. That reads fine for a narrow shape and gets tiring for a wide one.
- One font and one size. Mixed styles (bold, links) would need Pretext's rich text API.
- Lines are left-aligned. Justifying them would need the leftover width spread between words.
- The measured layout time is from headless Chrome on a desktop-class machine. A phone will be slower, though with this much headroom it should still be well inside a frame.
