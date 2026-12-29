/**
 * Repository root and GitHub "owner/repo" resolution helpers.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Converts a git remote URL to "owner/repo".
 */
export function parseOwnerRepoFromRemoteUrl(remoteUrl) {
  const trimmed = String(remoteUrl ?? "").trim();
  if (!trimmed) throw new Error("Empty git remote URL — cannot determine GitHub owner/repo");

  let pathPart = trimmed;
  const sshMatch = trimmed.match(/^(?:ssh:\/\/)?git@([^:/]+)[:/](.+)$/i);
  if (sshMatch) {
    pathPart = sshMatch[2];
  } else {
    const urlMatch = trimmed.match(/^[a-z]+:\/\/(?:[^@/]+@)?[^/]+\/(.+)$/i);
    if (urlMatch) pathPart = urlMatch[1];
  }

  const cleaned = pathPart.replace(/\.git\/?$/i, "").replace(/\/+$/, "");
  const segments = cleaned.split("/").filter(Boolean);
  if (segments.length < 2) {
    throw new Error(`Could not parse owner/repo from remote URL: ${remoteUrl}`);
  }
  return `${segments[segments.length - 2]}/${segments[segments.length - 1]}`;
}

/**
 * Absolute path to the repository root (parent of `scripts/`).
 */
export function getRepoRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
}

/**
 * Resolves "owner/repo" from GITHUB_REPOSITORY (set by GitHub Actions) or `git remote get-url origin`.
 */
export function resolveRepoSlug() {
  if (process.env.GITHUB_REPOSITORY && process.env.GITHUB_REPOSITORY.includes("/")) {
    return process.env.GITHUB_REPOSITORY.trim();
  }
  const url = execFileSync("git", ["remote", "get-url", "origin"], {
    cwd: getRepoRoot(),
    encoding: "utf8",
  }).trim();
  return parseOwnerRepoFromRemoteUrl(url);
}
