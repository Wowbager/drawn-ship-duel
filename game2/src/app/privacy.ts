/**
 * The privacy notice, the same box from every page. What it says has to stay true: whoever changes what the server keeps, or for how long, changes it here too
 * (server/README.md). Whoever runs a server of their own puts their own name and address here.
 */
import type { ServerInfo } from './types.ts';
import { dialog, h, plural, type Child } from './ui.ts';

export const CONTACT = { name: 'Ben Dedic', mail: 'ben@lrnm.eu' };
export const mailLink = () => h('a', { href: `mailto:${CONTACT.mail}` }, CONTACT.mail);

type Part = readonly [title: string, ...lines: Child[]];
/** `server` is null when the game runs without one: then nothing leaves the device. */
export function notice(server: Pick<ServerInfo, 'keeps' | 'bugDays' | 'selfSigned'> | null): Part[] {
  const own: Part = ['On your device', 'Your ships, progress and settings are saved only in this browser, because the game can’t work without them. Deleting the website’s data removes them. There are no accounts, no cookies of ours, no ads and no tracking.'];
  if (!server) return [own];
  const keeps = !!server.keeps, days = server.bugDays ?? 0;
  return [
    own,
    ['What the server gets',
      keeps ? 'Photos of drawings and your corrections: to read your ship, and kept to find mistakes in reading until I delete them. Place and camera data are taken out.' : 'Photos of drawings: only to read your ship. They are deleted within an hour.',
      'Ships you send from a phone to a computer: until the computer has them, or for about half an hour.',
      `Bug reports: your words and only what you switch on. ${days ? `They are deleted after ${plural(days, 'day')}.` : 'They are kept until the problem is solved.'} Please don’t write names or addresses in them.`,
      'Your network address: held in memory for some minutes to stop misuse, and never saved with a report or a photo.',
      'You don’t have to send any of this. The game also works without photos and reports.'],
    ['Why this is allowed', `Photos and ships are used to do what you ask for (GDPR Art. 6(1)(b)). Network addresses${keeps ? ', kept photos' : ''} and bug reports are used to keep the game safe and to repair it, which is my legitimate interest (Art. 6(1)(f)).`],
    // A server that made its own certificate is one at home, with nobody in between.
    ...(server.selfSigned ? [] : [['Who else is involved', 'Cloudflare delivers this website and protects it, so everything you send passes through it, with your network address. It may handle this outside the EU, under the EU-US Data Privacy Framework and the EU’s standard contractual clauses. Nothing is sold or given to anybody else.'] as const]),
    ['Your rights', 'You can ask to see, correct, delete or get a copy of your data, have its use limited, or object to it. Reports and photos carry no name, so please say when you sent them. You can also complain to the data protection authority of your country.'],
  ];
}

export async function openPrivacy(server: ServerInfo | null): Promise<void> {
  await dialog({
    title: 'Privacy', class: 'privacy',
    body: [
      h('p', null, `Responsible for this game and your data: ${CONTACT.name}, `, mailLink()),
      notice(server).map(([title, ...lines]) => h('section', null, h('h3', null, title), lines.map((l) => h('p', null, l)))),
      h('p', { class: 'soft' }, 'As of 29 December 2026'),
    ],
    choices: [{ value: 'close', label: 'Close', look: 'main' }],
  });
}
/** For the places where something is about to be sent. */
export const privacyButton = (server: ServerInfo | null) => h('button', { type: 'button', class: 'as-link', onclick: () => void openPrivacy(server) }, 'Privacy');
