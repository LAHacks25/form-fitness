/**
 * REF-10 regression test.
 *
 * Static source check: asserts that App.tsx contains exactly one occurrence
 * of path="/dashboard".  This will fail loudly if the duplicate Route is
 * re-introduced.
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, it, expect } from "vitest";

describe("App.tsx route deduplication (REF-10)", () => {
  it('contains exactly one <Route path="/dashboard">', () => {
    // Read App.tsx relative to this test file's directory
    const appSource = readFileSync(
      resolve(__dirname, "./App.tsx"),
      "utf-8"
    );

    const matches = appSource.match(/path="\/dashboard"/g);
    expect(matches).not.toBeNull();
    expect(matches?.length).toBe(1);
  });
});
