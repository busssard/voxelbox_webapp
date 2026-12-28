// A small code window: colours, line numbers, a marked error line. The text itself stays a normal textarea.
const WORDS = {
  python: 'False None True and as assert break class continue def del elif else except finally for from global if import in is lambda not or pass raise return try while with yield',
  js: 'break case const continue default do else false for function if in let new null of return switch throw true typeof undefined var while',
};
const rule = lang => new RegExp([
  lang === 'python' ? '(#.*)' : '(\\/\\/.*|\\/\\*[\\s\\S]*?\\*\\/)',
  `("(?:\\\\.|[^"\\\\\\n])*"?|'(?:\\\\.|[^'\\\\\\n])*'?${lang === 'python' ? '' : '|`(?:\\\\.|[^`\\\\])*`?'})`,
  '(\\b\\d+(?:\\.\\d+)?\\b)',
  `(\\b(?:${WORDS[lang].replaceAll(' ', '|')})\\b)`,
  '(\\b[A-Za-z_]\\w*(?=\\s*\\())',
].join('|'), 'g');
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

export function codeWindow(area) {
  const box = document.createElement('div'), lines = document.createElement('div'), below = document.createElement('pre');
  box.className = 'codewindow'; lines.className = 'lines'; lines.ariaHidden = below.ariaHidden = 'true';
  area.replaceWith(box);
  box.append(lines, below, area);
  let lang = 'js', leaving = false;
  const draw = () => {
    paint(below, area.value, lang);
    const n = area.value.split('\n').length;
    if (lines.childElementCount !== n) lines.replaceChildren(...Array.from({ length: n }, (_, i) => Object.assign(document.createElement('span'), { textContent: i + 1 })));
  };
  const type = text => { if (!document.execCommand('insertText', false, text)) { area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end'); area.dispatchEvent(new Event('input')); } };
  area.addEventListener('input', () => { mark(0); draw(); });
  area.addEventListener('keydown', e => {
    if (e.key === 'Escape') { leaving = true; return; } // Escape, then Tab moves on to the next button
    const tab = lang === 'python' ? 4 : 2, start = area.value.lastIndexOf('\n', area.selectionStart - 1) + 1, before = area.value.slice(start, area.selectionStart);
    if (e.key === 'Tab' && !leaving && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      if (!e.shiftKey) type(' '.repeat(tab - before.length % tab));
      else {
        const n = Math.min(tab, /^ */.exec(area.value.slice(start))[0].length), caret = area.selectionStart;
        if (n) { area.setSelectionRange(start, start + n); type(''); if (area.value.slice(start, start + n) === ' '.repeat(n) && area.selectionStart !== area.selectionEnd) area.setRangeText(''); area.setSelectionRange(Math.max(start, caret - n), Math.max(start, caret - n)); area.dispatchEvent(new Event('input')); }
      }
    } else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      type('\n' + /^ */.exec(before)[0] + (/[:{([]\s*$/.test(before) ? ' '.repeat(tab) : ''));
    }
    if (e.key !== 'Shift') leaving = false;
  });
  function mark(line) { [...lines.children].forEach((l, i) => l.classList.toggle('wrong', i + 1 === line)); }
  return {
    mark,
    set(code, language) { lang = language; if (area.value !== code) area.value = code; draw(); },
  };
}
