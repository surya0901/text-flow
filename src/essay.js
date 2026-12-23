// The text on the page. Paragraphs are separated by a blank line.
export const TITLE = 'Where a line ends';

export const ESSAY = `Every paragraph you have ever read on a screen was broken into lines by a program, a moment before you saw it. The program was handed one long string and a width. It walked along the string adding up the widths of the words, and each time the next word would not fit, it started a new line.

That is nearly the whole idea. The hard part is knowing how wide a word is. An i is narrower than an m. Some pairs of letters tuck under each other. A word in Thai has no spaces to break at, and a word in Arabic changes shape depending on its neighbours. The browser knows all of this, but it only tells you after it has put the text on the page, and asking is slow. Ask a few hundred times while something is moving and the page stutters.

So this page does not ask. The words are measured once, when the page loads, and the numbers are kept. After that, working out where every line ends is plain arithmetic, and plain arithmetic is fast enough to redo from the first word to the last each time your finger moves.

Drag one of the circles. Each row of text checks which circles cross it and how much of the row they cover. What is left over might be one stretch, or two with a circle between them, or nothing at all. The row hands each stretch to the line breaker and says: this much room, carry on from where you stopped.

A circle is wider in the middle than at its top, so the rows beside it get shorter and then longer again, and the edge of the text bends to follow it. Nothing here knows it is drawing a curve. Each row just has a different width from the one above.

Turn on the outlines to see the room each row was given. The number underneath is how long the whole page took to lay out, in thousandths of a second.`;
