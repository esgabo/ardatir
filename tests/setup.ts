// Most tests here are synchronous, so a file of them runs back to back without ever giving the
// worker's event loop a turn. vitest's main process then answers a worker that isn't listening, and
// past 60 s the run fails with `Timeout calling "onTaskUpdate"` although every test passed (#304:
// the finished-scene checks took 110 s on a slow runner). One turn of the loop between tests reads
// the answer in time.

import { afterEach } from 'vitest';

afterEach(() => new Promise<void>((done) => setImmediate(done)));
