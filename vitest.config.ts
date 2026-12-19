// Tests for the content build, the calendar and the event clock (`npm test`).
// A separate config so tests don't run vite.config.ts's content plugin (which writes public/data/).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],   // a turn of the event loop between tests
    environment: 'node',
    // A turn of the event loop after every test, or a long file fails the run on a worker timeout.
    setupFiles: ['tests/helpers/breathe.ts'],
    // Many tests build the whole real content inside one `it`: seconds on a loaded runner, past
    // vitest's 5 s, and growing with the content (#352). A test that needs longer still says so.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
