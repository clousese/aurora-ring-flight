// main.ts — grader entry point for Aurora Ring Run.
//
// Run as `node /bot/main.ts` with an arbitrary working directory and a
// read-only repository. Copies game/ and screenshots/ into the output
// directory (0644 files, 0755 directories) and writes dossier.json
// using the vendored make.fun helper. The output directory itself is
// pre-created by the harness: only its contents are cleared, never
// the directory.

import { buildDossier } from "./vendor/makefun-game.ts";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function clearContents(dir: string): void {
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  chmodSync(dest, 0o755);
  for (const entry of readdirSync(src)) {
    const srcPath = join(src, entry);
    const destPath = join(dest, entry);
    const stat = lstatSync(srcPath);
    if (stat.isSymbolicLink()) {
      continue; // never follow links out of the repository
    }
    if (stat.isDirectory()) {
      copyTree(srcPath, destPath);
    } else if (stat.isFile()) {
      copyFileSync(srcPath, destPath);
      chmodSync(destPath, 0o644);
    }
  }
}

function main(): void {
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }
  clearContents(outputDir);

  for (const name of ["game", "screenshots"]) {
    const src = join(repoRoot, name);
    if (!existsSync(src)) {
      throw new Error(`missing required directory: ${name}/`);
    }
    copyTree(src, join(outputDir, name));
  }

  const dossier = buildDossier(outputDir, CAPS);
  const dossierPath = join(outputDir, "dossier.json");
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);
}

try {
  main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`aurora-ring-flight: failed to build output: ${message}`);
  process.exit(1);
}
