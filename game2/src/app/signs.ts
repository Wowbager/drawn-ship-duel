/** Small signs for the tools on a phone, where words don't fit. */
const PATHS = {
  undo: 'M9 7L4 12L9 17M4 12H14A5 5 0 0 1 14 22H11', redo: 'M15 7L20 12L15 17M20 12H10A5 5 0 0 0 10 22H13',
  both: 'M12 3V21M9 7L4 17H9ZM15 7L20 17H15Z', one: 'M12 3V21M9 7L4 17H9Z', more: 'M5 12h.01M12 12h.01M19 12h.01',
};
export type Sign = keyof typeof PATHS;
export const signSvg = (name: Sign) => `<svg viewBox="0 0 24 24" stroke-width="${name === 'more' ? 4 : 2.4}" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
