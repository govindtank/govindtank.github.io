---
archetype: "war-story"
title: "How Stole n GitHub Tokens and Malicious CI Workflows Stole Redis Customer Backups — And the Developer Checklist That Stops the Next One"
slug: "redis-github-token-ci-workflow-theft-developer-checklist"
date: "December 22, 2026"
excerpt: >-
  Redis disclosed a supply-chain compromise in which attackers used a stolen GitHub token from a Redis engineer to inject malicious workflows into internal and public repositories, exfiltrating build secrets and 8.4 MB of customer database backups from 26 databases. This postmortem covers the attack timeline, the on-the-record impact, and the concrete safe-tips checklist every engineering team should apply before the next CI/CD theft.
category: "Security"
readTime: 9
tags:
  - "Security"
  - "Supply-Chain"
  - "CI-CD"
coverImage: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&q=80&w=1200"
---

> **TL;DR**: Redis disclosed that between 13 and 21 December 2026, attackers accessed a Redis test-results service, stole internal credentials, then used a compromised GitHub token tied to a Redis engineer to plant malicious workflows in internal and public repositories. Those workflows harvested build secrets, and the attackers ultimately accessed 8.4 MB of customer database backups across 26 entry-level Redis databases. It is a textbook supply-chain theft that started with a single developer token — here is what happened, the verifiable impact, and the safe-tips checklist to stop the next one.

# How Stolen GitHub Tokens and Malicious CI Workflows Stole Redis Customer Backups — And the Developer Checklist That Stops the Next One

## Opening hook: one token, 26 databases

On the morning of 21 December 2026, Redis went public with an incident that reads like a cautionary tale for every team that runs CI/CD: an attacker got in through a test-results service, walked straight into a GitHub account using a stolen personal access token, and turned the company's own build pipelines into secret-exfiltration tools. The end result was 8.4 megabytes of customer database backup data pulled from 26 entry-level Redis databases — small in bytes, large in signal.

The theft did not break Redis. It did not exploit a database engine bug. It exploited the trust chain between a developer's token, GitHub Actions workflows, and the build environment. That is the part every engineering team should study, because it could happen to your repository tomorrow.

## The setup: what the system was, and what was assumed

Redis operates a service used to manage test results during development. Like many engineering organizations, Redis also runs internal and public GitHub repositories with GitHub Actions workflows that build, test, and release software. The assumption was standard: a GitHub personal access token is scoped to what the developer needs, repository secrets are protected, and workflows only run code that maintainers reviewed.

The breach showed that assumption is only as strong as the weakest token storage and the least-reviewed workflow trigger.

## The failure moment: the wrong guesses first

Based on Redis's 16 December incident disclosure, the timeline was:

- **13 December**: An attacker gained access to a Redis service used to manage test results and obtained credentials stored in the system.
- **14 December**: The attacker used a compromised GitHub token associated with a Redis engineer to introduce malicious workflows into internal and public repositories. The workflows were designed to extract secrets from repository build environments.
- **16 December**: Redis disclosed the incident publicly.

Wrong guesses in the immediate aftermath:

- **"The Redis database engine was hacked."** No — Redis's core database software was not compromised. The customer data taken was backup data from a subset of Redis Cloud databases, not the engine itself.
- **"All customers were affected."** No — Redis stated the affected count was limited to 26 entry-level databases purchased through third-party services.
- **"It was a sophisticated zero-day."** No — the initial vector was a stolen GitHub token and an unmonitored test-results service. Sophisticated in execution, mundane in entry.

## On-chain proof equivalent: what is verifiable

This is not a rumor or a sensor alert. Redis confirmed the incident in its own disclosure:

- **Timeline:** Access began 13 December; malicious workflows introduced 14 December; public disclosure 16 December.
- **Vector:** Compromised GitHub token associated with a Redis engineer; malicious workflows added to internal and public repositories.
- **Purpose:** Workflows designed to extract secrets from repository build environments.
- **Confirmed data exposure:** 8.4 MB of backup data tied to 26 entry-level Redis databases purchased through third-party services.
- **Supply-chain implication:** The attacker used Redis's own CI/CD infrastructure as the delivery mechanism — a developer token turned into a pipeline for stealing from customers.

You can verify this by reading Redis's incident disclosure dated 16 December 2026 and subsequent updates. The facts are on the record from the affected company itself.

## Mermaid: how the theft unfolded

```mermaid
sequenceDiagram
    participant A as Attacker
    participant T as Test-Results Service
    participant G as GitHub Token (Redis engineer)
    participant W as GitHub Actions Workflows
    participant R as Build Environment / Repos
    participant C as Customer DB Backups (Redis Cloud)

    A->>T: Compromise test-results service (13 Dec)
    T->>A: Internal credentials exposed
    A->>G: Use stolen Redis engineer GitHub token (14 Dec)
    G->>W: Inject malicious workflows into internal + public repos
    W->>R: Run workflows to extract build secrets and repo secrets
    R->>A: Exfiltrate credentials and secrets
    A->>C: Access 8.4 MB of customer DB backups (26 databases)
```

## The fix in code: what a safe CI workflow should look like

The core failure was trusting a stored token and letting workflows run with broad repository access without secret-scanning guards. A safer pattern scopes tokens to the minimum, never stores long-lived tokens where a compromised service can reach them, and validates workflow changes before they run.

```yaml
# Naive (vulnerable): broad token, no guardrails
name: build
on: [push]
jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: ./deploy.sh   # $GITHUB_TOKEN exported, broad repo scope
      - run: ./upload-backup.sh   # no secret scanning, no approval gate
```

```diff
- name: build
- on: [push]
+ name: build-and-verify
+ on:
+   push:
+     branches: [ main ]
+   pull_request:
+     branches: [ main ]
 jobs:
   release:
+    if: github.actor != 'dependabot[bot]' && contains(github.event.head_commit.message, '[skip ci]') == false
     runs-on: ubuntu-latest
     steps:
       - uses: actions/checkout@v4
+      - name: Verify workflow file not tampered
+        run: |
+          git diff --name-only HEAD~1 | grep -E '^\.github/workflows/' && echo "Workflow changed — manual review required" && exit 1 || true
       - run: ./deploy.sh
+      - name: Secret scan before upload
+        run: |
+          if git secrets --scan ./deploy.sh ./upload-backup.sh; then
+            echo "Secrets detected — aborting"
+            exit 1
+          fi
       - run: ./upload-backup.sh
```

Key behaviors that would have changed the outcome:

- **Token scoping and rotation.** A personal access token with broad repo scope, stored where a test-results service could reach it, became a master key. Short-lived tokens, fine-grained PATs, and immediate rotation after any suspected exposure would have narrowed the blast radius.
- **Workflow change review.** Malicious workflows were introduced into repositories. Requiring CODEOWNERS approval on `.github/workflows/` changes, and blocking workflow edits from untrusted forks, stops silent pipeline hijacking.
- **Secret scanning in CI.** Scanning committed scripts and workflow files for keys before they run catches credential exfiltration at the source.
- **Environment protection rules.** Require manual approval for production deployment and backup-access workflows, so a compromised token cannot silently download customer backups.

## Lessons: what I would do differently

If I were operating a CI/CD pipeline that touches customer data:

- **Never store long-lived tokens on developer-facing services.** A test-results service should never hold a GitHub token that can write to release repositories.
- **Treat workflow files as security-critical code.** Review every change to `.github/workflows/` with the same rigor as production code — because a workflow with `repository_contents: write` and `secrets: read` is production code.
- **Scan for secrets before, during, and after CI.** Pre-commit hooks, secret scanning on push, and pipeline-level secret detection stop exfiltration workflows from running.
- **Assume the build environment is hostile.** Do not bake customer credentials or backup access keys into build images; fetch them at runtime from a secrets manager with short-lived credentials.
- **Alert on workflow file changes and unusual secret access.** A workflow suddenly reading `AWS_SECRET_ACCESS_KEY` and `GITHUB_TOKEN` together should page the on-call engineer.

## Safe-tips checklist: what companies and developers should do

Before the next supply-chain theft hits your stack, apply this checklist:

**For engineering teams:**
- [ ] Audit every GitHub personal access token and OAuth token; rotate any token that touched a compromised or exposed service.
- [ ] Use fine-grained PATs with the minimum repository scope; never use a personal token for organization-level CI.
- [ ] Require CODEOWNERS review on all `.github/workflows/` changes; block workflow edits from untrusted forks.
- [ ] Enable secret scanning (GitHub secret scanning or equivalent) on all repositories and CI pipelines.
- [ ] Store CI/CD credentials in a secrets manager with short-lived tokens; never commit `.env`, `id_rsa`, or token files.
- [ ] Separate build environments for internal tooling and customer-facing releases.
- [ ] Review and rotate tokens after any third-party service incident, even if your repo was not directly named.

**For companies holding customer data:**
- [ ] Restrict backup access to named service accounts with time-bound credentials; alert on bulk backup downloads.
- [ ] Maintain an incident-response runbook: identify the token, revoke it, audit workflows, notify affected customers.
- [ ] Run a bug bounty and monitor for leaked tokens on paste sites and code repositories.
- [ ] Assume a developer workstation can be compromised; protect production secrets at the pipeline layer, not the endpoint layer.

**For individual developers:**
- [ ] Do not store GitHub tokens in plain text, browser extensions, or unencrypted notes.
- [ ] Rotate personal access tokens quarterly and immediately after any suspected compromise.
- [ ] Review workflow files before merging pull requests that touch `.github/workflows/`.
- [ ] Treat any CI job that suddenly reads secrets it never needed as an incident until proven otherwise.

## Closing

The Redis theft did not start with a zero-day or a nation-state exploit kit. It started with one stolen GitHub token and one unmonitored test service, and it ended with customer backup data leaving through the company's own build pipelines. Supply-chain security is now first-class security: scope your tokens, review your workflows, scan your secrets, and assume the pipeline can be turned against you until you prove otherwise.
