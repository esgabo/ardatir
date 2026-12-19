// Vitest's worker has to hear back from its runner within 60 s, and gets no turn to while synchronous
// tests follow one another: a file with a minute of them failed the run with every test passing. A turn
// of the event loop after each test is enough (no single test is that long).
import { afterEach } from 'vitest';

afterEach(() => new Promise<void>((done) => { setImmediate(done); }));
