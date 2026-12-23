import { layoutNextLineRange, materializeLineRange, prepareWithSegments } from '@chenglou/pretext';
import { ESSAY, TITLE } from './essay.js';
import { blockedBy, clampCircle, flow, freeSpans } from './flow.js';
import './styles.css';

const $ = (id) => document.getElementById(id);

// Georgia ships with Windows, macOS and iOS. Where it is missing the browser
// falls back to its own serif, and measuring and drawing still agree because
// both go through the same canvas font string.
const FONT_SIZE = 18;
const FONT = `${FONT_SIZE}px Georgia, 'Times New Roman', serif`;
const LINE_HEIGHT = 29;
const PARAGRAPH_GAP = 14;
const PADDING = 20;
const GAP = 12; // clear space between a circle and the text
const MIN_SPAN = 64; // narrower stretches than this are left empty

const COLOURS = ['#c8553d', '#2f6f73', '#e0a43a'];

const stage = $('stage');
const canvas = $('canvas');
const ctx = canvas.getContext('2d');

$('title').textContent = TITLE;
const paragraphs = ESSAY.split('\n\n');
for (const text of paragraphs) $('plain').append(Object.assign(document.createElement('p'), { textContent: text }));

// The expensive step, done once per paragraph: split the text at every place
// a line may break and measure each piece.
const prepared = paragraphs.map((text) => prepareWithSegments(text, FONT));

let width = 0;
let height = 0;
// Circle positions are stored with x as a share of the column width, so a
// rotation or resize keeps them in the same place relative to the text.
let circles = [
  { fx: 0.86, y: 150, scale: 1 },
  { fx: 0.42, y: 560, scale: 0.8 },
  { fx: 0.1, y: 1010, scale: 1.1 },
];
const discs = circles.map((_, i) => {
  const disc = document.createElement('button');
  disc.type = 'button';
  disc.className = 'disc';
  disc.style.background = COLOURS[i];
  disc.setAttribute('aria-label', `Circle ${i + 1} of ${circles.length}. Drag it, or move it with the arrow keys.`);
  stage.append(disc);
  return disc;
});

const radius = (circle) => Math.min(96, Math.max(46, width * 0.14)) * circle.scale;
const toPixels = (circle) => ({ x: circle.fx * width, y: circle.y, r: radius(circle) });

// ---------- layout ----------

function layout() {
  const shapes = circles.map(toPixels);
  const lines = [];
  let top = PADDING;
  for (const paragraph of prepared) {
    const result = flow({
      // Pretext does the line breaking. flow() only decides how much room
      // each line gets and where it goes.
      nextLine(maxWidth, cursor) {
        const range = layoutNextLineRange(paragraph, maxWidth, cursor);
        if (range === null) return null;
        const line = materializeLineRange(paragraph, range);
        return { text: line.text, width: line.width, end: line.end };
      },
      width,
      lineHeight: LINE_HEIGHT,
      circles: shapes,
      padding: PADDING,
      gap: GAP,
      minSpan: MIN_SPAN,
      top,
    });
    lines.push(...result.lines);
    top = result.height - PADDING + PARAGRAPH_GAP;
  }
  return { lines, shapes, textBottom: top - PARAGRAPH_GAP + PADDING };
}

// ---------- drawing ----------

const timings = [];

function draw() {
  const started = performance.now();
  const { lines, shapes, textBottom } = layout();
  const took = performance.now() - started;

  // Tall enough for the text and for any circle dragged below it.
  const lowest = Math.max(...shapes.map((s) => s.y + s.r + PADDING));
  const nextHeight = Math.ceil(Math.max(textBottom, lowest));
  if (nextHeight !== height || canvas.width === 0) {
    height = nextHeight;
    // A canvas is a bitmap. On a phone with 3 device pixels per CSS pixel it
    // needs 3x the pixels each way or the text is blurry. Capped at 2, which
    // is sharp enough and a ninth less work than 3.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  ctx.clearRect(0, 0, width, height);

  if ($('outlines').checked) {
    ctx.fillStyle = 'rgb(47 111 115 / 0.1)';
    ctx.strokeStyle = 'rgb(47 111 115 / 0.45)';
    ctx.lineWidth = 1;
    for (const line of lines) {
      ctx.fillRect(line.x, line.y + 2, line.maxWidth, LINE_HEIGHT - 4);
      ctx.strokeRect(line.x + 0.5, line.y + 2.5, line.maxWidth - 1, LINE_HEIGHT - 5);
    }
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgb(35 32 28 / 0.4)';
    for (const shape of shapes) {
      ctx.beginPath();
      ctx.arc(shape.x, shape.y, shape.r + GAP, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  ctx.font = FONT;
  ctx.fillStyle = '#23201c';
  ctx.textBaseline = 'alphabetic';
  // The baseline sits a fixed distance below the top of the line box, chosen
  // so the text is centred in it the way CSS line-height would centre it.
  const baseline = (LINE_HEIGHT - FONT_SIZE) / 2 + FONT_SIZE * 0.8;
  for (const line of lines) ctx.fillText(line.text, line.x, line.y + baseline);

  shapes.forEach((shape, i) => {
    discs[i].style.width = discs[i].style.height = `${shape.r * 2}px`;
    discs[i].style.transform = `translate(${shape.x - shape.r}px, ${shape.y - shape.r}px)`;
  });

  timings.push(took);
  if (timings.length > 30) timings.shift();
  // The middle value of the last 30 runs. An average would be thrown off by
  // the first run, which is slow while the browser is still compiling.
  const typical = [...timings].sort((a, b) => a - b)[Math.floor(timings.length / 2)];
  $('stats').textContent = `${lines.length} lines laid out in ${typical < 0.1 ? 'under 0.1' : typical.toFixed(1)} ms`;
}

// Many pointer events can arrive between two screen refreshes. Drawing once
// per refresh is all anyone can see.
let queued = false;
function requestDraw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    draw();
  });
}

// ---------- moving the circles ----------

function move(i, x, y) {
  const held = clampCircle({ x, y, r: radius(circles[i]) }, width, Math.max(height, 400));
  circles[i] = { ...circles[i], fx: held.x / width, y: held.y };
  requestDraw();
}

discs.forEach((disc, i) => {
  let grab = null; // where inside the circle it was picked up

  disc.addEventListener('pointerdown', (event) => {
    const shape = toPixels(circles[i]);
    const box = stage.getBoundingClientRect();
    grab = { dx: event.clientX - box.left - shape.x, dy: event.clientY - box.top - shape.y };
    disc.setPointerCapture(event.pointerId);
    event.preventDefault(); // no text selection or image drag while moving
  });
  disc.addEventListener('pointermove', (event) => {
    if (!grab) return;
    const box = stage.getBoundingClientRect();
    move(i, event.clientX - box.left - grab.dx, event.clientY - box.top - grab.dy);
  });
  const drop = () => (grab = null);
  disc.addEventListener('pointerup', drop);
  disc.addEventListener('pointercancel', drop);

  disc.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 40 : 10;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!by) return;
    event.preventDefault(); // the arrow keys would otherwise scroll the page
    const shape = toPixels(circles[i]);
    move(i, shape.x + by[0], shape.y + by[1]);
  });
});

$('outlines').addEventListener('change', requestDraw);

// ---------- size ----------

new ResizeObserver(([entry]) => {
  const next = Math.round(entry.contentRect.width);
  if (next === width || next === 0) return;
  width = next;
  canvas.width = 0; // forces the bitmap to be rebuilt at the new size
  draw();
}).observe(stage);

// Web fonts and late-loading system fonts can change measurements after the
// first paint. Nothing is loaded here, but waiting costs nothing.
document.fonts?.ready.then(requestDraw);

if (import.meta.env.DEV) {
  window.__flow = { layout, get circles() { return circles.map(toPixels); }, move, LINE_HEIGHT, GAP, FONT };
}
