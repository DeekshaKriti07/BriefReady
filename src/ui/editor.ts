import { StateEffect, StateField, EditorState } from '@codemirror/state';
import { Decoration, EditorView, keymap, placeholder } from '@codemirror/view';
import { minimalSetup } from 'codemirror';
import { MAX_INPUT } from '../worker-bridge/input';
import type { Diagnostic } from '../contract/schemas';

const setMarks = StateEffect.define<{ diagnostics: Diagnostic[]; conflictIds?: Set<string> }>();
const setActiveFinding = StateEffect.define<string | undefined>();

const activeFindingField = StateField.define<string | undefined>({
  create: () => undefined,
  update(value, tr) {
    if (tr.docChanged) return undefined;
    for (const effect of tr.effects) {
      if (effect.is(setActiveFinding)) return effect.value;
    }
    return value;
  },
});

const marksDataField = StateField.define<{ diagnostics: Diagnostic[]; conflictIds: Set<string> }>({
  create: () => ({ diagnostics: [], conflictIds: new Set() }),
  update(value, tr) {
    if (tr.docChanged) return { diagnostics: [], conflictIds: new Set() };
    for (const effect of tr.effects) {
      if (effect.is(setMarks)) {
        return { diagnostics: effect.value.diagnostics, conflictIds: effect.value.conflictIds ?? new Set() };
      }
    }
    return value;
  },
});

function buildDecorations(
  doc: EditorState['doc'],
  diagnostics: Diagnostic[],
  conflictIds: Set<string>,
  activeId: string | undefined,
) {
  const unique = new Map<string, Diagnostic>();
  for (const d of diagnostics) {
    if (d.quote) {
      const key = `${d.quote.start}:${d.quote.end}`;
      if (!unique.has(key) || d.status === 'warning' || conflictIds.has(d.id)) {
        unique.set(key, d);
      }
    }
  }
  const items = [...unique.values()]
    .filter(d => d.quote && d.quote.end <= doc.length && doc.sliceString(d.quote.start, d.quote.end) === d.quote.text)
    .map(d => {
      const isConflict = conflictIds.has(d.id);
      const kindClass = isConflict ? 'evidence-conflict' : `evidence-${d.status}`;
      const activeClass = activeId === d.id ? ' active-mark' : '';
      const prefix = isConflict ? 'Conflict' : d.status === 'ok' ? 'Confirmed' : 'Unclear';
      return Decoration.mark({
        class: `evidence-mark ${kindClass}${activeClass}`,
        attributes: {
          'data-finding': d.id,
          role: 'button',
          tabindex: '0',
          'aria-label': `${prefix}: ${d.quote!.text}. Open finding.`,
          title: `${prefix} (${d.ruleId}): ${d.quote!.text}`,
        },
      }).range(d.quote!.start, d.quote!.end);
    });
  return Decoration.set(items, true);
}

const marks = StateField.define({
  create: () => Decoration.none,
  update(value, tr) {
    const shouldRebuild =
      tr.docChanged ||
      tr.effects.some(e => e.is(setMarks) || e.is(setActiveFinding));
    if (!shouldRebuild) return value;
    const data = tr.state.field(marksDataField);
    const active = tr.state.field(activeFindingField);
    return buildDecorations(tr.newDoc, data.diagnostics, data.conflictIds, active);
  },
  provide: field => EditorView.decorations.from(field),
});

export function createEditor(parent: HTMLElement, onChange: (text: string) => void, onFinding?: (id: string) => void) {
  const view = new EditorView({
    parent,
    state: EditorState.create({
      extensions: [
        minimalSetup,
        activeFindingField,
        marksDataField,
        marks,
        EditorView.domEventHandlers({
          click: event => {
            const id = (event.target as HTMLElement).closest<HTMLElement>('[data-finding]')?.dataset.finding;
            if (id) onFinding?.(id);
            return false;
          },
          keydown: event => {
            if (event.key !== 'Enter' && event.key !== ' ') return false;
            const id = (event.target as HTMLElement).closest<HTMLElement>('[data-finding]')?.dataset.finding;
            if (!id) return false;
            event.preventDefault();
            onFinding?.(id);
            return true;
          },
        }),
        EditorView.lineWrapping,
        placeholder("Paste the client's original project request here…"),
        EditorView.contentAttributes.of({ 'aria-label': 'Client request', 'aria-describedby': 'request-note char-count', spellcheck: 'false' }),
        EditorState.transactionFilter.of(tr => {
          if (tr.newDoc.length > MAX_INPUT) {
            const note = document.querySelector<HTMLElement>('#request-note');
            if (note) {
              note.textContent = `Request exceeds ${MAX_INPUT.toLocaleString('en-US')} UTF-16 characters. Nothing was changed; shorten the text before pasting.`;
              note.setAttribute('role', 'alert');
            }
            return [];
          }
          return tr;
        }),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            const note = document.querySelector<HTMLElement>('#request-note');
            if (note) {
              note.textContent = 'Original wording matters. Do not paste sensitive or personal data.';
              note.removeAttribute('role');
            }
            onChange(update.state.doc.toString());
          }
        }),
        keymap.of([{ key: 'Tab', run: () => false }]),
        EditorView.theme({
          '&': { fontSize: '14px', backgroundColor: '#fcfdf9' },
          '.cm-content': { padding: '18px', minHeight: '166px', fontFamily: 'inherit', lineHeight: '1.9' },
          '.cm-line': { padding: '0' },
          '&.cm-focused': { outline: '2px solid #557a43', outlineOffset: '2px' },
          '.cm-gutters': { display: 'none' },
          '.cm-placeholder': { color: '#58684e' },
        }),
      ],
    }),
  });

  return {
    mark: (findings: Diagnostic[], conflictIds?: Set<string>) =>
      view.dispatch({ effects: setMarks.of({ diagnostics: findings, conflictIds }) }),
    highlightFinding: (id: string | undefined) =>
      view.dispatch({ effects: setActiveFinding.of(id) }),
    text: () => view.state.doc.toString(),
    set: (text: string) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }),
    focus: () => view.focus(),
    select: (start: number, end: number) => {
      view.dispatch({ selection: { anchor: start, head: end }, scrollIntoView: true });
      view.focus();
    },
  };
}
