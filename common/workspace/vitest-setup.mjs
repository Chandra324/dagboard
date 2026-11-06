// What jsdom lacks that Mantine reads in any test that renders it: the document's fonts,
// whose loadingdone a Textarea's autosize listens to. Tests stub the rest, such as matchMedia, as
// they need it.
const page = /** @type {{ document?: { fonts?: unknown } }} */ (globalThis).document;
if (page !== undefined && page.fonts === undefined) {
  Object.defineProperty(page, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), addEventListener() {}, removeEventListener() {} },
  });
}
