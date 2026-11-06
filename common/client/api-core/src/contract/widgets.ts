// Widgets' contract, for a backend of the single-user edition: singleuser.Widgets' List
// and Remove, with no install of a package file the user picks, and the sources'
// ListSources, AddSource and RemoveSource, InstallFromSource and CheckFromSource, and
// the publishers' ListPublishers, AddPublisher and RemovePublisher. backend-http's is over
// the server's object store, with its own tests in studio, so describeBackendContract
// leaves this suite out.

import {
  ADD_ALLOWED_PUBLISHER, ADD_PACKAGE_SOURCE, CHECK_FROM_SOURCE, INSTALL_FROM_SOURCE, LIST_ALLOWED_PUBLISHERS, LIST_PACKAGE_SOURCES, LIST_WIDGETS,
  NPM_REGISTRY, REMOVE_ALLOWED_PUBLISHER, REMOVE_PACKAGE_SOURCE, REMOVE_WIDGET, type AllowedPublisher, type CheckedPackage, type InstalledWidget,
  type PackageSource,
} from '@microquant/contracts/widget-packages';
import { describe, expect, it } from 'vitest';
import { harness, type Connect } from './gateway.ts';
import { expectRejection, failWith, STATUS } from './values.ts';

const INSTALLED: InstalledWidget = {
  record: { name: '@acme/candlestick', version: '1.2.0', sha256: 'ab'.repeat(32), size: 8, source: 'registry.npmjs.org/@acme/candlestick', installed: '2026-10-20T15:00:00.000Z' },
  pkg: {
    manifest: {
      manifestVersion: 1, name: '@acme/candlestick', version: '1.2.0', license: 'MIT', repository: 'https://github.com/acme/candlestick', script: 'w.js',
      widget: { kind: 'input', subType: 'Candlestick', icon: 'tabler:chart-candle', inputs: [], outputs: [], settings: [] },
    },
    script: 'draw()',
  },
};

const CHECKED: CheckedPackage = {
  pin: { name: '@acme/candlestick', version: '1.2.0', sha256: 'ab'.repeat(32) },
  pkg: INSTALLED.pkg!,
  ref: 'npm:@acme/candlestick@1.2.0',
  registry: NPM_REGISTRY,
  provenance: { repository: 'https://github.com/acme/candlestick', commit: 'a'.repeat(40) },
};

const CHANGED: InstalledWidget = { record: { ...INSTALLED.record, name: 'changed' }, problem: "changed 1.2.0 isn't the package installed" };

const NPM: PackageSource = { kind: 'npm', url: NPM_REGISTRY, added: '2026-10-20T22:30:00.000Z' };

const ACME: AllowedPublisher = { channel: 'npm', publisher: '@acme', added: '2026-10-21T11:30:00.000Z' };

export function widgetsContract(connect: Connect): void {
  describe('Widgets', () => {
    const setup = harness(connect);

    const connectWidgets = () => {
      const { backend, gateway } = setup();
      expect(backend.widgets).toBeDefined();
      return { widgets: backend.widgets!, gateway };
    };

    it('list resolves with the installed packages, a changed one with its problem', async () => {
      const { widgets, gateway } = connectWidgets();
      gateway.answer(LIST_WIDGETS, () => ({ widgets: [INSTALLED, CHANGED] }));
      await expect(widgets.list()).resolves.toEqual([INSTALLED, CHANGED]);
      expect(gateway.calls).toMatchObject([{ method: LIST_WIDGETS, body: {} }]);
    });

    it('has no install of a package file: a package comes only from a source, by its name', () => {
      const { widgets } = connectWidgets();
      expect('install' in widgets).toBe(false);
    });

    it('remove names the package', async () => {
      const { widgets, gateway } = connectWidgets();
      gateway.answer(REMOVE_WIDGET, () => ({}));
      await expect(widgets.remove('@acme/candlestick')).resolves.toBeUndefined();
      expect(gateway.calls).toMatchObject([{ method: REMOVE_WIDGET, body: { name: '@acme/candlestick' } }]);
    });

    it('every method rejects with the Response of a failed call', async () => {
      const { widgets, gateway } = connectWidgets();
      for (const method of [LIST_WIDGETS, REMOVE_WIDGET]) {
        gateway.answer(method, failWith(STATUS));
      }
      await expectRejection(widgets.list(), STATUS);
      await expectRejection(widgets.remove('@acme/candlestick'), STATUS);
    });

    describe('sources', () => {
      const connectSources = () => {
        const { widgets, gateway } = connectWidgets();
        expect(widgets.sources).toBeDefined();
        return { sources: widgets.sources!, gateway };
      };

      it('list resolves with the sources', async () => {
        const { sources, gateway } = connectSources();
        gateway.answer(LIST_PACKAGE_SOURCES, () => ({ sources: [NPM] }));
        await expect(sources.list()).resolves.toEqual([NPM]);
        expect(gateway.calls).toMatchObject([{ method: LIST_PACKAGE_SOURCES, body: {} }]);
      });

      it('add sends the kind and URL, and resolves with the source', async () => {
        const { sources, gateway } = connectSources();
        gateway.answer(ADD_PACKAGE_SOURCE, () => NPM);
        await expect(sources.add!('npm', NPM_REGISTRY)).resolves.toEqual(NPM);
        expect(gateway.calls).toMatchObject([{ method: ADD_PACKAGE_SOURCE, body: { kind: 'npm', url: NPM_REGISTRY } }]);
      });

      it('remove names the source by its URL', async () => {
        const { sources, gateway } = connectSources();
        gateway.answer(REMOVE_PACKAGE_SOURCE, () => ({}));
        await expect(sources.remove!(NPM_REGISTRY)).resolves.toBeUndefined();
        expect(gateway.calls).toMatchObject([{ method: REMOVE_PACKAGE_SOURCE, body: { url: NPM_REGISTRY } }]);
      });

      it('install names the source, the package and its version, if any, and resolves with it as listed', async () => {
        const { sources, gateway } = connectSources();
        gateway.answer(INSTALL_FROM_SOURCE, () => INSTALLED);
        await expect(sources.install(NPM_REGISTRY, '@acme/candlestick', '1.2.0')).resolves.toEqual(INSTALLED);
        await expect(sources.install(NPM_REGISTRY, '@acme/candlestick')).resolves.toEqual(INSTALLED);
        expect(gateway.calls).toMatchObject([
          { method: INSTALL_FROM_SOURCE, body: { source: NPM_REGISTRY, name: '@acme/candlestick', version: '1.2.0' } },
          { method: INSTALL_FROM_SOURCE, body: { source: NPM_REGISTRY, name: '@acme/candlestick' } },
        ]);
        expect(gateway.calls[1]!.body).not.toHaveProperty('version');
      });

      it('check names the source, the package and its version, if any, and resolves with it, which install then installs by its SHA-256', async () => {
        const { sources, gateway } = connectSources();
        expect(sources.check).toBeDefined();
        gateway.answer(CHECK_FROM_SOURCE, () => CHECKED);
        gateway.answer(INSTALL_FROM_SOURCE, () => INSTALLED);
        await expect(sources.check!(NPM_REGISTRY, '@acme/candlestick')).resolves.toEqual(CHECKED);
        await expect(sources.check!(NPM_REGISTRY, '@acme/candlestick', '1.2.0')).resolves.toEqual(CHECKED);
        await expect(sources.install(NPM_REGISTRY, '@acme/candlestick', '1.2.0', CHECKED.pin.sha256)).resolves.toEqual(INSTALLED);
        expect(gateway.calls).toMatchObject([
          { method: CHECK_FROM_SOURCE, body: { source: NPM_REGISTRY, name: '@acme/candlestick' } },
          { method: CHECK_FROM_SOURCE, body: { source: NPM_REGISTRY, name: '@acme/candlestick', version: '1.2.0' } },
          { method: INSTALL_FROM_SOURCE, body: { source: NPM_REGISTRY, name: '@acme/candlestick', version: '1.2.0', sha256: CHECKED.pin.sha256 } },
        ]);
        expect(gateway.calls[0]!.body).not.toHaveProperty('version');
      });

      it('every method rejects with the Response of a failed call', async () => {
        const { sources, gateway } = connectSources();
        for (const method of [LIST_PACKAGE_SOURCES, ADD_PACKAGE_SOURCE, REMOVE_PACKAGE_SOURCE, INSTALL_FROM_SOURCE, CHECK_FROM_SOURCE]) {
          gateway.answer(method, failWith(STATUS));
        }
        await expectRejection(sources.list(), STATUS);
        await expectRejection(sources.add!('npm', NPM_REGISTRY), STATUS);
        await expectRejection(sources.remove!(NPM_REGISTRY), STATUS);
        await expectRejection(sources.install(NPM_REGISTRY, '@acme/candlestick'), STATUS);
        await expectRejection(sources.check!(NPM_REGISTRY, '@acme/candlestick'), STATUS);
      });
    });

    describe('publishers', () => {
      const connectPublishers = () => {
        const { widgets, gateway } = connectWidgets();
        expect(widgets.publishers).toBeDefined();
        return { publishers: widgets.publishers!, gateway };
      };

      it('list resolves with the publishers', async () => {
        const { publishers, gateway } = connectPublishers();
        gateway.answer(LIST_ALLOWED_PUBLISHERS, () => ({ publishers: [ACME] }));
        await expect(publishers.list()).resolves.toEqual([ACME]);
        expect(gateway.calls).toMatchObject([{ method: LIST_ALLOWED_PUBLISHERS, body: {} }]);
      });

      it('add and remove send the channel and the publisher, and add resolves with it', async () => {
        const { publishers, gateway } = connectPublishers();
        gateway.answer(ADD_ALLOWED_PUBLISHER, () => ACME);
        gateway.answer(REMOVE_ALLOWED_PUBLISHER, () => ({}));
        await expect(publishers.add!('npm', '@acme')).resolves.toEqual(ACME);
        await expect(publishers.remove!('npm', '@acme')).resolves.toBeUndefined();
        expect(gateway.calls).toMatchObject([
          { method: ADD_ALLOWED_PUBLISHER, body: { channel: 'npm', publisher: '@acme' } },
          { method: REMOVE_ALLOWED_PUBLISHER, body: { channel: 'npm', publisher: '@acme' } },
        ]);
      });

      it('every method rejects with the Response of a failed call', async () => {
        const { publishers, gateway } = connectPublishers();
        for (const method of [LIST_ALLOWED_PUBLISHERS, ADD_ALLOWED_PUBLISHER, REMOVE_ALLOWED_PUBLISHER]) {
          gateway.answer(method, failWith(STATUS));
        }
        await expectRejection(publishers.list(), STATUS);
        await expectRejection(publishers.add!('npm', '@acme'), STATUS);
        await expectRejection(publishers.remove!('npm', '@acme'), STATUS);
      });
    });
  });
}
