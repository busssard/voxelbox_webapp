// The applets speak to somebody with a keyboard. On a phone or tablet the same sentences name what one sees there: the arrows and buttons on the page.
const FOR_FINGERS = [
  ['Shift is the boost, Space fires the laser.', 'Boost and Laser are next to the arrows.'],
  ['Press an arrow key to play. E turns, Q tips it over, Space drops it.', 'Tap to play. Drag moves a piece, a tap turns it, a swipe down drops it.'],
  ['Fill a whole layer and it is gone. E turns, Q tips it over, Space drops it.', 'Fill whole layers. Drag moves a piece, a tap turns it, a swipe down drops it.'],
  [': arrow keys, W A S D or the coloured keys', ' with the coloured arrows'],
  ['The arrow keys move the paddle, Space starts the ball.', 'Drag on the picture to move the paddle, a tap starts the ball.'],
  ['Press Space or a game key', 'Press an arrow'],
  ['Space starts your drawing again.', ''],
  ['Press P or "Go on"', 'Press "Go on"'],
  ['arrow key', 'arrow'],
];
export const forFingers = text => FOR_FINGERS.reduce((t, [from, to]) => t.replace(from, to), text);
const has = what => globalThis.matchMedia?.(what).matches;
export const plain = text => (has('(pointer: coarse)') && !has('(any-pointer: fine)') ? forFingers(text) : text); // unless there is a mouse too, then there is a keyboard
