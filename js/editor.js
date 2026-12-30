import * as cm from "../vendor/codemirror.js";
const { tags: T } = cm;
const colors = cm.HighlightStyle.define([
  { tag: T.string, color: "#0b6e47" }, { tag: T.special(T.string), color: "#0b6e47" }, { tag: T.number, color: "#a8430a" },
  { tag: [T.keyword, T.operator], color: "#8a2bb0" }, { tag: T.comment, color: "#6b5f7a" },
  { tag: T.function(T.variableName), color: "#1b55b8" }, { tag: T.standard(T.variableName), color: "#1b55b8" },
]);
const styler = { style: (t) => { const c = colors.style(t); return c || null; } };

/** One code line as coloured, escaped nodes. */
export function paintLine(code) {
  const f = document.createDocumentFragment();
  cm.highlightCode(code, cm.pythonLanguage.parser.parse(code), styler, (text, cls) => {
    const s = document.createElement("span"); s.textContent = text; if (cls) s.className = cls; f.append(s);
  }, () => {});
  return f;
}
/** Puts the highlight colours on the page, for lines drawn outside the editor. */
export function mountColors() { if (colors.module) { const s = document.createElement("style"); s.textContent = colors.module.getRules(); document.head.append(s); } }

const setMark = cm.StateEffect.define();
const mark = cm.StateField.define({
  create: () => cm.Decoration.none,
  update(d, tr) {
    d = d.map(tr.changes);
    for (const e of tr.effects) if (e.is(setMark)) d = e.value && e.value <= tr.state.doc.lines ? cm.Decoration.set([cm.Decoration.line({ class: "py-stopped" }).range(tr.state.doc.line(e.value).from)]) : cm.Decoration.none;
    return d;
  },
  provide: (f) => cm.EditorView.decorations.from(f),
});

export function createEditor(parent, { onRun, onLine, onEdit }) {
  const view = new cm.EditorView({
    parent,
    state: cm.EditorState.create({
      extensions: [
        cm.lineNumbers(), cm.history(), cm.highlightActiveLine(), cm.highlightActiveLineGutter(), cm.EditorView.lineWrapping, cm.pythonLanguage, mark,
        cm.EditorState.languageData.of(() => [{ autocomplete: [] }]),
        cm.syntaxHighlighting(colors),
        cm.keymap.of([{ key: "Mod-Enter", run: () => { onRun(); return true; } }, ...cm.defaultKeymap, ...cm.historyKeymap]),
        cm.EditorView.contentAttributes.of({ "aria-label": "Joke program, Python", autocorrect: "off", autocapitalize: "off", spellcheck: "false", "data-gramm": "false" }),
        // Phone keyboards type curly quotes. Python only knows straight ones.
        cm.EditorState.transactionFilter.of((tr) => {
          if (!tr.docChanged) return tr;
          const next = tr.newDoc.toString();
          if (next.length > 1200) return [];
          if (!tr.isUserEvent("input") || !/[\u2018\u2019\u201c\u201d]/.test(next)) return tr;
          const fixes = [...next.matchAll(/[\u2018\u2019\u201c\u201d]/g)].map((m) => ({ from: m.index, to: m.index + 1, insert: /[\u2018\u2019]/.test(m[0]) ? "'" : '"' }));
          return [tr, { changes: fixes, sequential: true }];
        }),
        cm.EditorView.updateListener.of((u) => {
          if (u.docChanged) onEdit?.();
          if (u.docChanged || u.selectionSet) onLine?.(u.state.doc.lineAt(u.state.selection.main.head).number);
        }),
      ],
    }),
  });
  return {
    view,
    get code() { return view.state.doc.toString(); },
    set(code, line = 1) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code }, effects: setMark.of(null) });
      const l = view.state.doc.line(Math.min(line, view.state.doc.lines));
      view.dispatch({ selection: { anchor: l.to } });
    },
    mark(line) { view.dispatch({ effects: setMark.of(line || null) }); },
    move(up) { (up ? cm.moveLineUp : cm.moveLineDown)(view); },
    focus() { view.focus(); },
  };
}
