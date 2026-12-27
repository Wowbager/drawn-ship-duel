import { cleanName, LIMITS } from '../../core/ship/design.ts';
import { dialog, h } from '../ui.ts';

/** Null when the player changed their mind. */
export async function askName(old: string): Promise<string | null> {
  const input = h('input', { type: 'text', value: old, maxlength: LIMITS.name, 'aria-label': 'Name', autocomplete: 'off', enterkeyhint: 'done' });
  // Prevented, because the focus goes back to the button that asked, and the same key would press it again.
  input.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); input.closest('dialog')?.querySelector<HTMLButtonElement>('.button.main')?.click(); });
  const asked = dialog({ title: 'Name your ship', body: input, choices: [{ value: 'ok', label: 'Save the name', look: 'main' }, { value: 'no', label: 'Cancel' }] });
  input.focus(); input.select();
  return (await asked) === 'ok' && input.value.trim() ? cleanName(input.value) : null;
}
