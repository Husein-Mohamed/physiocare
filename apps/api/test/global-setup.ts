import type { TestProject } from 'vitest/node';
// @ts-expect-error plain ESM helper shared with the browser tests
import { startTestMongo } from '../../../scripts/test-mongo.mjs';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const db = (await startTestMongo()) as { url: string; stop: () => Promise<void> };
  project.provide('databaseUrl', db.url);
  return () => db.stop();
}
