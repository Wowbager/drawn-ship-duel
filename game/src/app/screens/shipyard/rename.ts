import { cleanName, LIMITS } from '../../../core/ship/design.ts';
import { dialog, h } from '../../ui.ts';

/** Null when the player changed their mind. */
export async function askName(old: string): Promise<string | null> {
  const input = h('input', { type: 'text', class: 'name-input', value: old, maxlength: LIMITS.name, 'aria-label': 'Name', autocomplete: 'off', enterkeyhint: 'done' });
  input.style.cssText = 'width:100%;min-height:48px;padding:6px 12px;font-size:22px;border:var(--pen);border-radius:8px 11px 7px 10px;background:var(--white)';
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.closest('dialog')?.querySelector<HTMLButtonElement>('.button.main')?.click(); });
  const asked = dialog({ title: 'Name your ship', body: input, choices: [{ value: 'ok', label: 'Save name', look: 'main' }, { value: 'no', label: 'Cancel', look: 'quiet' }] });
  input.focus(); input.select();
  return (await asked) === 'ok' && input.value.trim() ? cleanName(input.value) : null;
}
