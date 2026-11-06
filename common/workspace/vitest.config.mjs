// Shared Vitest config for the workspace packages. A package's vitest.config.ts re-exports
// it, or merges its own settings in with mergeConfig.
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import { TimedSequencer } from './vitest-sequencer.mjs';

// The slow tests: files named *.slow.test.ts(x), whose tests take more than 5 s with their
// setup. npm test leaves them out, and a package's npm run test:slow (VITEST_SLOW=1) runs only them.
const SLOW = '**/*.slow.test.{ts,tsx}';

export default defineConfig({
  test: {
    include: process.env.VITEST_SLOW ? [`{src,test}/${SLOW}`] : ['{src,test}/**/*.test.{ts,tsx}'],
    exclude: process.env.VITEST_SLOW ? configDefaults.exclude : [...configDefaults.exclude, SLOW],
    passWithNoTests: !!process.env.VITEST_SLOW,
    // React's warning for a state update outside act(...), which jsdom tests of async pages log by
    // the thousand and which hid failures in CI's logs. Tests that care wrap in act.
    onConsoleLog: (log) => !log.includes('not wrapped in act('),
    // Every CPU on CI. Vitest leaves one to its main process, which mostly waits in a run, so
    // on CI's two-CPU runners it ran one test file at a time: ui-core's took 189 s that way and 108 s
    // with two workers.
    maxWorkers: process.env.CI ? '100%' : undefined,
    // --shard splits the files by their times, as ci.yml's test jobs run them
    sequence: { sequencer: TimedSequencer },
    // What jsdom lacks that Mantine reads
    setupFiles: [fileURLToPath(new URL('./vitest-setup.mjs', import.meta.url))],
  },
});
