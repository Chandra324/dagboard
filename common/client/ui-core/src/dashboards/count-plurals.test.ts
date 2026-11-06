// The counts the run indicator, the run panel and Replace brick show read right for one, in
// English and in the catalogs' languages, with the messages as the code passes them to `t`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import de from '@microquant/model/core/i18n/catalogs/de.json';
import es from '@microquant/model/core/i18n/catalogs/es.json';
import fr from '@microquant/model/core/i18n/catalogs/fr.json';
import { sourceMessages } from '@microquant/model/core/i18n/check-catalogs';
import { addLanguage, translatorIn } from '@microquant/model/core/i18n/locale';
import { describe, expect, it } from 'vitest';

addLanguage('de', async () => ({ catalog: de }));
addLanguage('es', async () => ({ catalog: es }));
addLanguage('fr', async () => ({ catalog: fr }));

/** The one message `file` passes to `t` that starts with `start` and ends with `end` */
function message(file: string, start: string, end = ''): string {
  const source = readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');
  const found = sourceMessages(source).messages.filter((text) => text.startsWith(start) && text.endsWith(end));
  expect(found).toHaveLength(1);
  return found[0]!;
}

const BUILDING = message('./components/run/RunIndicator.tsx', 'Building · ');
const PROGRESS = message('./components/run/RunIndicator.tsx', '{done} of ');
const DONE = message('./components/run/run-utils.ts', '{done} of ', '} done');
const FAILED = message('./components/run/run-utils.ts', '{done} of ', ' failed');
const LIBRARY = message('./edit-mode/node/replace/LibraryMoves.tsx', 'The dagboard has ');
const SLOTS = message('./edit-mode/node/replace/picker/picker-groups.ts', '{brick} · ');

describe('counts', () => {
  it('say one brick, node, Logic Brick and slot in English', async () => {
    const t = await translatorIn('en');
    expect(t(BUILDING, { done: 0, count: 1, noun: 'bricks' })).toBe('Building · 0 of 1 brick');
    expect(t(BUILDING, { done: 0, count: 2, noun: 'bricks' })).toBe('Building · 0 of 2 bricks');
    expect(t(PROGRESS, { done: 1, count: 1, noun: 'nodes' })).toBe('1 of 1 node');
    expect(t(PROGRESS, { done: 1, count: 2, noun: 'nodes' })).toBe('1 of 2 nodes');
    expect(t(DONE, { done: 1, count: 1, noun: 'bricks' })).toBe('1 of 1 brick done');
    expect(t(FAILED, { done: 1, count: 2, noun: 'nodes', failed: 1 })).toBe('1 of 2 nodes done, 1 failed');
    expect(t(LIBRARY, { count: 1, repo: 'acme/fx', versions: 'v1' })).toBe('The dagboard has 1 Logic Brick of acme/fx, at v1.');
    expect(t(LIBRARY, { count: 2, repo: 'acme/fx', versions: 'v1' })).toBe('The dagboard has 2 Logic Bricks of acme/fx, at v1.');
    expect(t(SLOTS, { brick: 'feed', mapped: 1, slots: 1 })).toBe('feed · 1 of 1 slot maps');
    expect(t(SLOTS, { brick: 'feed', mapped: 1, slots: 3 })).toBe('feed · 1 of 3 slots map');
  });

  it('agree with one in German, Spanish and French', async () => {
    const german = await translatorIn('de');
    expect(german(BUILDING, { done: 0, count: 1, noun: 'bricks' })).toBe('Baut · 0 von 1 Brick');
    expect(german(BUILDING, { done: 0, count: 2, noun: 'bricks' })).toBe('Baut · 0 von 2 Bricks');
    expect(german(LIBRARY, { count: 1, repo: 'acme/fx', versions: 'v1' })).toBe('Das Dagboard hat 1 Logic Brick von acme/fx, bei v1.');
    expect(german(SLOTS, { brick: 'feed', mapped: 1, slots: 1 })).toBe('feed · 1 von 1 Slot passt');
    expect(german(SLOTS, { brick: 'feed', mapped: 2, slots: 3 })).toBe('feed · 2 von 3 Slots passen');

    const spanish = await translatorIn('es');
    expect(spanish(FAILED, { done: 1, count: 1, noun: 'nodes', failed: 1 })).toBe('1 de 1 nodo hecho, 1 falló');
    expect(spanish(FAILED, { done: 1, count: 2, noun: 'nodes', failed: 2 })).toBe('1 de 2 nodos hechos, 2 fallaron');
    expect(spanish('{failed} failed', { failed: 1 })).toBe('1 falló');

    const french = await translatorIn('fr');
    expect(french(DONE, { done: 1, count: 1, noun: 'nodes' })).toBe('1 sur 1 nœud terminé');
    expect(french(PROGRESS, { done: 1, count: 2, noun: 'nodes' })).toBe('1 sur 2 nœuds');
    expect(french(SLOTS, { brick: 'feed', mapped: 1, slots: 3 })).toBe('feed · 1 slot sur 3 correspond');
    expect(french(SLOTS, { brick: 'feed', mapped: 2, slots: 3 })).toBe('feed · 2 slots sur 3 correspondent');
  });
});
