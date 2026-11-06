// @vitest-environment jsdom
// Settings → Privacy, on the app's harness: the switch for error reports, on by default, which
// turns them off in this browser at once, as the list's status and a new tab show, and on again;
// the privacy policy's page; and the user's data: Download your data, which says why when the
// export fails, and Delete your data and Restore factory settings, each asking first and then
// reloading to clear what it clears (browser-data.test.ts tests the clearing).
import { describe, expect, it } from 'vitest';
import { CLEAR_KEY, pageReload } from '../src/browser-data.ts';
import { ERROR_REPORTS_KEY } from '../src/error-reports.ts';
import { click, closeApp, eventually, find, openApp, openSettingsFromSidebar } from './app.tsx';

/** The Privacy section's switch. */
async function errorReportsSwitch(): Promise<HTMLInputElement> {
  await find('[data-testid="settings-section"] h4', 'Privacy');
  // Mantine's switch is a label around its input, its track and its text
  const label = await find('[data-testid="settings-section"] label');
  expect(label.textContent).toContain('Error reports');
  return label.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
}

const status = () => document.querySelector('[data-section="privacy"]')?.textContent;
const confirmTitles = () => [...document.querySelectorAll('.mantine-Modal-title')].map((it) => it.textContent);

/** The button labelled `label` in the dialog titled `title`, not in Settings' own. */
const dialogButton = (title: string, label: string) =>
  eventually(() => {
    const dialog = [...document.querySelectorAll('.mantine-Modal-content')].find((it) => it.querySelector('.mantine-Modal-title')?.textContent === title);
    const button = [...(dialog?.querySelectorAll('button') ?? [])].find((it) => it.textContent?.trim() === label);
    expect(button).toBeDefined();
    return button!;
  });

describe('Settings → Privacy', () => {
  it('says in one line what error reports are for, with no intro, no Page views and no Your data, and links the privacy policy', async () => {
    await openApp('/');
    await openSettingsFromSidebar('privacy');
    const section = await find('[data-testid="settings-section"]');
    await eventually(() => expect(section.textContent).toContain('Send errors to help improve the app. This build sends none.'));
    expect(section.textContent).not.toContain('The workspace is kept');
    expect(section.textContent).not.toContain('Page views');
    expect([...section.querySelectorAll('a')].map((it) => it.textContent)).toEqual(['Privacy Policy']);
    // The site's page of it, which the link loads
    expect(section.querySelector('a')?.getAttribute('href')).toBe('/legal/privacy/');
    for (const action of ['Download your data', 'Delete your data', 'Restore factory settings']) {
      expect(section.textContent).toContain(action);
    }
  });

  it.each([
    ['delete-data', 'Delete your data?', 'Delete', 'everything'],
    ['restore-settings', 'Restore factory settings?', 'Restore', 'settings'],
  ])('%s asks first, does nothing when cancelled, and once confirmed asks the next load to clear', async (button, title, confirm, cleared) => {
    const reloads: number[] = [];
    const { reload } = pageReload;
    pageReload.reload = () => void reloads.push(1);
    try {
      await openApp('/');
      await openSettingsFromSidebar('privacy');
      await click(await find(`[data-testid="${button}"]`));
      await click(await dialogButton(title, 'Cancel'));
      await eventually(() => expect(confirmTitles()).not.toContain(title));
      expect(localStorage.getItem(CLEAR_KEY)).toBeNull();
      expect(reloads).toEqual([]);

      await click(await find(`[data-testid="${button}"]`));
      await click(await dialogButton(title, confirm));
      await eventually(() => expect(reloads).toEqual([1]));
      expect(localStorage.getItem(CLEAR_KEY)).toBe(cleared);
    } finally {
      closeApp();
      pageReload.reload = reload;
      localStorage.removeItem(CLEAR_KEY);
    }
  });

  it("says why under Download your data when the workspace's export fails", async () => {
    const { backend } = await openApp('/');
    backend.bundles!.export = async () => {
      throw new Error('the store is closed');
    };
    await openSettingsFromSidebar('privacy');
    await click(await find('[data-testid="download-data"]'));
    const failed = await find('[data-testid="export-failed"]');
    expect(failed.textContent).toMatch(/^Couldn't export the workspace: .*the store is closed/);
  });

  it('turns error reports off in this browser at once, as a new tab sees, and on again', async () => {
    await openApp('/');
    await openSettingsFromSidebar('privacy');
    let toggle = await errorReportsSwitch();
    expect(toggle.checked).toBe(true);
    expect(status()).toContain('Error reports on');

    await click(toggle);
    await eventually(() => expect(status()).toContain('Error reports off'));
    expect(toggle.checked).toBe(false);
    expect(localStorage.getItem(ERROR_REPORTS_KEY)).toBe('off');

    closeApp();
    await openApp('/');
    await openSettingsFromSidebar('privacy');
    toggle = await errorReportsSwitch();
    expect(toggle.checked).toBe(false);
    await click(toggle);
    await eventually(() => expect(status()).toContain('Error reports on'));
    expect(localStorage.getItem(ERROR_REPORTS_KEY)).toBeNull();
  });
});
