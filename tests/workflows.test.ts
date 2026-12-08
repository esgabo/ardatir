import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

// The tests read the compiled data (public/data/), which `npm run content` writes. CI runs it
// before `npm test`; deploy.yml lost that step twice (#167, then #168) and nothing deployed.
// This holds the two workflows to the same order, so it cannot go missing unnoticed.

function runs(file: string): string[] {
  const doc = parse(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8'));
  const out: string[] = [];
  for (const job of Object.values<any>(doc.jobs)) {
    for (const step of job.steps ?? []) if (typeof step.run === 'string') out.push(step.run.trim());
  }
  return out;
}

describe('workflows', () => {
  for (const file of ['ci.yml', 'deploy.yml']) {
    it(`${file} runs \`npm run content\` before \`npm test\``, () => {
      const steps = runs(file);
      const content = steps.indexOf('npm run content');
      const test = steps.indexOf('npm test');
      expect(test, `${file} has no \`npm test\` step`).toBeGreaterThanOrEqual(0);
      expect(content, `${file} has no \`npm run content\` step`).toBeGreaterThanOrEqual(0);
      expect(content, `${file} must run \`npm run content\` before \`npm test\``).toBeLessThan(test);
    });
  }

  it('CI and deploy both run `npm run budget` after the build', () => {
    for (const file of ['ci.yml', 'deploy.yml']) {
      const steps = runs(file);
      const build = steps.indexOf('npm run build');
      const budget = steps.indexOf('npm run budget');
      expect(build, `${file} has no \`npm run build\` step`).toBeGreaterThanOrEqual(0);
      expect(budget, `${file} must run \`npm run budget\` after \`npm run build\``).toBeGreaterThan(build);
    }
  });

  it("deploy drops Vite's manifest after the budget has read it, before the site is uploaded", () => {
    const doc = parse(readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8'));
    const steps: string[] = doc.jobs.build.steps.map((s: any) => String(s.run ?? s.uses).trim());
    const drop = steps.indexOf('rm -rf dist/.vite');
    expect(drop).toBeGreaterThan(steps.indexOf('npm run budget'));
    expect(drop).toBeLessThan(steps.findIndex((s) => s.startsWith('actions/upload-pages-artifact')));
  });
});
