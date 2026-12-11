// The on-screen keyboard's layouts and typing, as the console's keyboard:
// a number row, three letter rows with punctuation at their ends, and a
// bottom row of Shift, the layout switch, space, delete and Done.

export type Layout = "abc" | "symbols";

const LETTERS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "@"],
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "#"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "'", "/"],
  ["z", "x", "c", "v", "b", "n", "m", ",", ".", "?", "!"],
];

const SYMBOLS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "@"],
  ["-", "_", "=", "+", "(", ")", "[", "]", "{", "}", "#"],
  ["&", "%", "$", "*", ";", ":", '"', "<", ">", "\\", "/"],
  ["~", "`", "^", "|", "€", "£", "¥", ",", ".", "?", "!"],
];

/** The character keys, row by row, for a layout and the Shift state. */
export function keys(layout: Layout, shift: boolean): string[][] {
  const rows = layout === "abc" ? LETTERS : SYMBOLS;
  return shift && layout === "abc"
    ? rows.map((row) => row.map((k) => (/^[a-z]$/.test(k) ? k.toUpperCase() : k)))
    : rows;
}

export interface Typing {
  text: string;
  shift: boolean;
}

/**
 * Typing one key. Shift lasts for one letter, as on the console; a
 * `maxLength` stops more text going in.
 */
export function press(state: Typing, key: string, maxLength = Infinity): Typing {
  switch (key) {
    case "shift":
      return { ...state, shift: !state.shift };
    case "delete":
      return { ...state, text: state.text.slice(0, -1) };
    case "space":
      return state.text.length >= maxLength ? state : { ...state, text: state.text + " " };
    default:
      if (state.text.length >= maxLength) return state;
      return { text: state.text + key, shift: false };
  }
}
