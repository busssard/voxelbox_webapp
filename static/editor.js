// A small code window: colours, line numbers, a marked error line. The text itself stays a normal textarea.
const WORDS = {
  python: 'False None True and as assert break class continue def del elif else except finally for from global if import in is lambda not or pass raise return try while with yield',
  js: 'break case const continue default do else false for function if in let new null of return switch throw true typeof undefined var while',
};
const COMMENT = { python: /#.*/, js: /\/\/.*|\/\*[\s\S]*?\*\// };
const TEXT = {
  python: /"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/,
  js: /"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?/,
};
const rule = lang => new RegExp(`(${COMMENT[lang].source})|(${TEXT[lang].source})|(\\b\\d+(?:\\.\\d+)?\\b)|(\\b(?:${WORDS[lang].replaceAll(' ', '|')})\\b)|(\\b[A-Za-z_]\\w*(?=\\s*\\())`, 'g');
const RULES = { python: rule('python'), js: rule('js') }, KINDS = ['comment', 'text', 'number', 'word', 'call'];

export function paint(target, code, lang) {
  const parts = [];
  let at = 0;
  for (const m of code.matchAll(RULES[lang])) {
    if (m.index > at) parts.push(code.slice(at, m.index));
    const span = document.createElement('span');
    span.className = 'c-' + KINDS[m.slice(1).findIndex(g => g !== undefined)];
    span.textContent = m[0];
    parts.push(span);
    at = m.index + m[0].length;
  }
  target.replaceChildren(...parts, code.slice(at) + '\n');
}

export function codeWindow(area, hint) {
  const box = document.createElement('div'), lines = document.createElement('div'), below = document.createElement('pre');
  box.className = 'codewindow'; lines.className = 'lines'; lines.ariaHidden = below.ariaHidden = 'true';
  area.replaceWith(box);
  box.append(lines, below, area);
  let lang = 'js', leaving = false;
  const width = () => (lang === 'python' ? 4 : 2);
  const lineAt = at => (at ? area.value.lastIndexOf('\n', at - 1) + 1 : 0);
  const draw = () => {
    paint(below, area.value, lang);
    const n = area.value.split('\n').length;
    if (lines.childElementCount !== n) lines.replaceChildren(...Array.from({ length: n }, (_, i) => Object.assign(document.createElement('span'), { textContent: i + 1 })));
  };
  function mark(line) {
    [...lines.children].forEach((l, i) => l.classList.toggle('wrong', i + 1 === line));
    below.classList.toggle('wrong', line > 0);
    below.style.setProperty('--wrong', line);
  }
  function type(text, from = area.selectionStart, to = area.selectionEnd) { // like the keyboard does it, so that Ctrl+Z takes it back
    area.setSelectionRange(from, to);
    if (text ? document.execCommand('insertText', false, text) : from === to || document.execCommand('delete')) return;
    area.setRangeText(text, from, to, 'end');
    area.dispatchEvent(new Event('input'));
  }
  function follow() { // after Enter the browser leaves a new line out of sight
    const line = parseFloat(getComputedStyle(box).lineHeight), top = 12 + (area.value.slice(0, area.selectionEnd).split('\n').length - 1) * line;
    box.scrollTop = Math.max(box.scrollTop, top + 2 * line - box.clientHeight);
    box.scrollLeft = 0;
  }
  function nextIndent(before) { // the spaces after Enter: further in after a colon or bracket, back out after return
    const spaces = /^ */.exec(before)[0], code = before.replace(lang === 'python' ? /#.*$/ : /\/\/.*$/, '').trimEnd();
    if (/[:{([]$/.test(code)) return spaces + ' '.repeat(width());
    return lang === 'python' && /^ *(return|break|continue|pass)\b/.test(code) ? spaces.slice(width()) : spaces;
  }
  function moveLines(back) { // Tab with several lines selected, and Shift+Tab
    const { selectionStart: s, selectionEnd: e, value } = area, from = lineAt(s), many = value.slice(s, e).includes('\n');
    const last = many && e === lineAt(e) ? e - 1 : e, to = value.indexOf('\n', last) < 0 ? value.length : value.indexOf('\n', last), old = value.slice(from, to);
    const now = old.split('\n').map(l => (back ? l.slice(Math.min(width(), /^ */.exec(l)[0].length)) : l && ' '.repeat(width()) + l)).join('\n');
    if (now === old) return;
    type(now, from, to);
    if (many) area.setSelectionRange(from, from + now.length);
    else area.setSelectionRange(...[s, e].map(at => Math.max(from, at - old.length + now.length)));
  }
  area.addEventListener('input', e => {
    mark(0); draw();
    const at = area.selectionStart, curly = e.inputType !== 'insertFromPaste' && /^[“”„‘’‚]$/.test(e.data ?? '');
    if (curly && area.value[at - 1] === e.data) type(/[“”„]/.test(e.data) ? '"' : "'", at - 1, at); // iPhones put in curly quotes, which no program can read
    if (e.inputType === 'insertLineBreak') type(nextIndent(area.value.slice(lineAt(at - 1), at - 1))); // phone keyboards that send no Enter key
  });
  area.addEventListener('paste', e => { // tabs and special spaces from web pages look right and still stop Python
    const text = e.clipboardData.getData('text/plain'), clean = text.replace(/\r\n?/g, '\n').replaceAll('\t', ' '.repeat(width())).replaceAll('\u00a0', ' ');
    if (clean !== text) { e.preventDefault(); type(clean); }
  });
  area.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') { leaving = true; return; } // Escape, then Tab moves on to the next button
    const { selectionStart: at, selectionEnd: end } = area, before = area.value.slice(lineAt(at), at), plain = !e.ctrlKey && !e.altKey && !e.metaKey, gap = /^ +$/.test(before) && at === end;
    let text = null, from = at;
    if (e.key === 'Tab' && !leaving && plain) {
      if (e.shiftKey || area.value.slice(at, end).includes('\n')) { e.preventDefault(); moveLines(e.shiftKey); }
      else text = ' '.repeat(width() - before.length % width());
    } else if (e.key === 'Enter' && plain) text = '\n' + nextIndent(before);
    else if (e.key === 'Backspace' && plain && gap) { text = ''; from = at - ((before.length - 1) % width() + 1); } // one step back out
    else if (e.key === '}' && gap && lang === 'js') { text = '}'; from = at - Math.min(width(), before.length); }
    if (text !== null) { e.preventDefault(); type(text, from, end); }
    if (e.key === 'Enter') follow();
    if (e.key !== 'Shift') leaving = false;
  });
  area.addEventListener('keyup', e => { if (e.key === 'Tab' && document.activeElement === area) hint.hidden = false; }); // came here by keyboard, or tries to leave
  area.addEventListener('blur', () => { hint.hidden = true; leaving = false; });
  return {
    mark,
    set(code, language) { lang = language; if (area.value !== code) area.value = code; draw(); },
    replace(code) { // other code in place of this one, Ctrl+Z brings it back
      if (area.value === code) return;
      const had = document.activeElement;
      area.focus({ preventScroll: true });
      type(code, 0, area.value.length);
      area.setSelectionRange(0, 0);
      if (had !== area) had?.focus({ preventScroll: true });
    },
  };
}
