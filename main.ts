// Boost X daily 20261201-0600 — entry validator.
//
// What this program does:
//   1. Finds the repository root (the directory that holds POSTS.json).
//      It prefers the MAKEFUN_BOT_DIR environment variable when the grader
//      sets it, and otherwise uses the directory this script lives in.
//      It never trusts the current working directory, because the grader
//      may launch it from anywhere.
//   2. Reads POSTS.json, parses it, and checks it has the shape the
//      bounty expects: an object with a "posts" array of 1-4 strings,
//      each a valid https://x.com/<handle>/status/<digits> URL.
//   3. Writes the validated POSTS.json plus a short human-readable
//      summary (post count, then one URL per line) into the output
//      directory, preferring MAKEFUN_OUTPUT_DIR and falling back to
//      /output when that variable is not set.
//   4. Exits 0 on success, or 1 with a clear stderr message on failure.
//
// Only the Node.js standard library is used.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// A valid post URL looks like:
//   https://x.com/NurRintik123/status/2126932572701610163
// Handle: letters, digits, underscore. Status id: digits only.
const POST_URL_RE = /^https:\/\/x\.com\/[A-Za-z0-9_]+\/status\/\d+$/;

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function repoRoot(): string {
  const fromEnv = process.env.MAKEFUN_BOT_DIR;
  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv;
  }
  // Directory of this script, not the process working directory.
  return dirname(fileURLToPath(import.meta.url));
}

function outputCandidates(root: string): string[] {
  const candidates: string[] = [];
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv && fromEnv.trim().length > 0) {
    candidates.push(fromEnv);
  }
  // Default grader output location.
  candidates.push("/output");
  // Last resort: a local out/ directory next to the script, so the entry
  // still produces output when /output is not writable (for example when
  // the grader runs without root privileges).
  candidates.push(join(root, "out"));
  return candidates;
}

function loadPosts(root: string): string[] {
  const postsPath = join(root, "POSTS.json");
  let raw: string;
  try {
    raw = readFileSync(postsPath, "utf8");
  } catch {
    fail(`cannot read POSTS.json at ${postsPath}`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw!);
  } catch (err) {
    fail(`POSTS.json is not valid JSON: ${(err as Error).message}`);
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    fail('POSTS.json must be a JSON object with a "posts" array');
  }

  const posts = (data as Record<string, unknown>).posts;
  if (!Array.isArray(posts)) {
    fail('POSTS.json must contain a "posts" array');
  }
  if (posts.length < 1 || posts.length > 4) {
    fail(`expected 1-4 posts, found ${posts.length}`);
  }

  for (const entry of posts) {
    if (typeof entry !== "string" || !POST_URL_RE.test(entry)) {
      fail(`invalid post URL: ${JSON.stringify(entry)}`);
    }
  }

  return posts as string[];
}

function main(): void {
  const root = repoRoot();
  const posts = loadPosts(root);

  const payload = { posts };
  const lines = [`Boost X daily 20261201-0600 — ${posts.length} quote post(s):`, ...posts];

  // Try each output candidate in order; keep the first one we can
  // actually create and write into. A candidate that fails (missing
  // permission, read-only filesystem) is skipped, not fatal.
  const errors: string[] = [];
  for (const out of outputCandidates(root)) {
    try {
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, "POSTS.json"), JSON.stringify(payload, null, 2) + "\n", "utf8");
      writeFileSync(join(out, "summary.txt"), lines.join("\n") + "\n", "utf8");
      console.log(`ok: validated ${posts.length} post(s), wrote output to ${out}`);
      return;
    } catch (err) {
      errors.push(`${out}: ${(err as Error).message}`);
    }
  }
  fail(`cannot write output to any candidate directory — ${errors.join(" ; ")}`);
}

main();
