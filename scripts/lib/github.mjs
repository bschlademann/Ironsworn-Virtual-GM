/**
 * Minimal GitHub REST API client using Node's built-in fetch (Node >= 22).
 *
 * No third-party SDK, no YAML, no `gh` binary needed. The token is read from
 * `GITHUB_TOKEN` (which GitHub Actions provides automatically as a secret, and
 * which the grader passes from Windows Credential Manager locally).
 */

const API_BASE = "https://api.github.com";

/**
 * @param {string} path e.g. "/repos/owner/repo/issues/5"
 * @param {{ method?: string, body?: unknown, token?: string, repo?: string }} [options]
 *   - If `path` starts with "/", it is appended to https://api.github.com.
 *   - If `repo` is given (e.g. "owner/repo"), it can be included in path directly.
 */
export async function githubRequest(path, options = {}) {
  const token = options.token ?? process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN is not set (cannot call GitHub API without a token)");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ironsworn-virtual-gm-ci",
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`GitHub API ${options.method ?? "GET"} ${path} failed (${response.status}): ${errorText}`);
  }

  if (response.status === 204) return null;
  return await response.json();
}

export async function getIssue(repo, issueNumber) {
  return await githubRequest(`/repos/${repo}/issues/${issueNumber}`);
}

export async function updateIssue(repo, issueNumber, fields) {
  return await githubRequest(`/repos/${repo}/issues/${issueNumber}`, {
    method: "PATCH",
    body: fields,
  });
}

export async function addIssueLabels(repo, issueNumber, labels) {
  return await githubRequest(`/repos/${repo}/issues/${issueNumber}/labels`, {
    method: "POST",
    body: { labels },
  });
}

export async function removeIssueLabel(repo, issueNumber, label) {
  // Use PATCH on the issue's label list via labels endpoint (404 = label already absent).
  const encoded = encodeURIComponent(label);
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is not set");
  const response = await fetch(`${API_BASE}/repos/${repo}/issues/${issueNumber}/labels/${encoded}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ironsworn-virtual-gm-ci",
    },
  });
  if (!response.ok && response.status !== 404) {
    const text = await response.text();
    throw new Error(`Failed to remove label ${label} from #${issueNumber}: ${response.status} ${text}`);
  }
}

export async function closeIssue(repo, issueNumber) {
  return await updateIssue(repo, issueNumber, {
    state: "closed",
    state_reason: "completed",
  });
}

export async function reopenIssue(repo, issueNumber) {
  return await updateIssue(repo, issueNumber, { state: "open" });
}

/**
 * Creates or updates one pinned bot comment (identified by an invisible HTML marker)
 * so repeated CI runs never spam the issue with dozens of comments.
 */
export async function upsertStickyComment(repo, issueNumber, marker, bodyMarkdown) {
  const markedBody = `${marker}\n${bodyMarkdown}`;
  let page = 1;
  while (true) {
    const comments = await githubRequest(
      `/repos/${repo}/issues/${issueNumber}/comments?per_page=100&page=${page}`
    );
    for (const comment of comments) {
      if (typeof comment.body === "string" && comment.body.includes(marker)) {
        return await githubRequest(`/repos/${repo}/issues/comments/${comment.id}`, {
          method: "PATCH",
          body: { body: markedBody },
        });
      }
    }
    if (comments.length < 100) break;
    page++;
  }
  return await githubRequest(`/repos/${repo}/issues/${issueNumber}/comments`, {
    method: "POST",
    body: { body: markedBody },
  });
}

export async function getPullRequest(repo, pullNumber) {
  return await githubRequest(`/repos/${repo}/pulls/${pullNumber}`);
}

export async function findPullRequestsByBranch(repo, ownerLogin, branchName) {
  const q = `head=${encodeURIComponent(`${ownerLogin}:${branchName}`)}&state=all&per_page=10`;
  return await githubRequest(`/repos/${repo}/pulls?${q}`);
}

export async function getPullRequestFiles(repo, pullNumber) {
  const files = [];
  let page = 1;
  while (true) {
    const batch = await githubRequest(
      `/repos/${repo}/pulls/${pullNumber}/files?per_page=100&page=${page}`
    );
    files.push(...batch);
    if (batch.length < 100) break;
    page++;
  }
  return files;
}

export async function getPullRequestCommits(repo, pullNumber) {
  const commits = [];
  let page = 1;
  while (true) {
    const batch = await githubRequest(
      `/repos/${repo}/pulls/${pullNumber}/commits?per_page=100&page=${page}`
    );
    commits.push(...batch);
    if (batch.length < 100) break;
    page++;
  }
  return commits;
}

/**
 * Returns true iff a check run named `checkName` exists on `ref` and all latest
 * runs with that name have `conclusion === "success"`.
 */
export async function isCheckRunGreen(repo, ref, checkName = "ci") {
  const data = await githubRequest(
    `/repos/${repo}/commits/${encodeURIComponent(ref)}/check-runs?check_name=${encodeURIComponent(checkName)}&per_page=20`
  );
  const runs = data.check_runs ?? [];
  if (runs.length === 0) return false;
  // Highest check-run ID is the most recently created run (re-runs get new IDs).
  const latest = runs.reduce((max, run) => (run.id > max.id ? run : max), runs[0]);
  return latest.status === "completed" && latest.conclusion === "success";
}

/**
 * Checks whether the latest PUSH-triggered run of the CI workflow on `main`
 * completed successfully.
 *
 * Why filter by `event=push` instead of looking at check runs on `main`?
 * `issues.closed` guard runs also execute on `main` under the same check name
 * `ci`, but they only run the close guard (no typecheck or tests). An in-progress
 * guard run must not make `main` look red, and a completed guard run must not
 * make broken code on `main` look green.
 */
export async function isMainPushCiGreen(repo, workflowFileName = "ci.yml") {
  const data = await githubRequest(
    `/repos/${repo}/actions/workflows/${encodeURIComponent(workflowFileName)}/runs?branch=main&event=push&per_page=10`
  );
  const runs = (data.workflow_runs ?? [])
    .filter((run) => run.event === "push" && run.head_branch === "main")
    .sort((a, b) => b.id - a.id);

  if (runs.length === 0) return false;
  const latest = runs[0];
  return latest.status === "completed" && latest.conclusion === "success";
}
