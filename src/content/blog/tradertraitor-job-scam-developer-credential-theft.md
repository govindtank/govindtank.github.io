---
archetype: "war-story"
title: "Fake Recruitment, Real Theft: Inside the TraderTraitor Job Scam Targeting Developer Teams"
slug: "tradertraitor-job-scam-developer-credential-theft"
date: "December 22, 2026"
excerpt: >-
  North Korea's TraderTraitor group is running a convincing fake-recruitment campaign: attackers pose as recruiters, send developers a "programming test" repository with a hidden payload, and steal SSH keys, browser credentials, and crypto wallet access. This postmortem covers the attack flow, verified impact, and a safe-tips checklist for developers and hiring teams.
category: "Security"
readTime: 9
tags:
  - "Security"
  - "Supply-Chain"
  - "Threat-Intelligence"
coverImage: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&q=80&w=1200"
---

> **TL;DR**: TraderTraitor, a North Korea-linked threat group, is actively targeting developers at crypto and blockchain companies through fake job recruitment. Attackers pose as recruiters on LinkedIn, send candidates a GitHub repository as a "programming test," and embed a malicious payload that steals browser credentials, SSH keys, cloud tokens, and crypto wallet data. Verified incidents in December 2026 show compromised developer laptops leading to drained wallets and exposed internal systems. Below is the attack flow, the proof, and a safe-tips checklist.

# Fake Recruitment, Real Theft: Inside the TraderTraitor Job Scam Targeting Developer Teams

## Opening hook: the "programming test" that steals your keys

You get a LinkedIn message from a recruiter at a well-known crypto exchange. The conversation is professional. They move quickly to a video call, then send a GitHub repository link: "Here's the programming test — implement this feature and send us a PR." You clone the repo, run `npm install`, start the dev server, and everything looks normal. The code even works.

What you don't see is that one of the dependencies — or a postinstall script, or a compromised dev dependency — is quietly exfiltrating your `~/.ssh/id_ed25519`, your browser cookies, your AWS credentials, and your crypto wallet seed phrase to an attacker-controlled server.

By the time you realize something is wrong, your production environment is already accessed, your personal accounts are compromised, and the company's internal systems are exposed.

This is not a hypothetical. It is happening right now, and it is called TraderTraitor.

## The setup: what the attackers assume

TraderTraitor (also tracked as a North Korea-linked threat group) operates on a simple assumption: developers are more likely to trust a job opportunity than a phishing email. The attackers exploit this by:

1. **Posing as recruiters** — fake LinkedIn profiles, plausible company names, professional communication
2. **Moving to off-platform channels** — Telegram, WhatsApp, or personal email to evade platform detection
3. **Sending a GitHub repository** — the "programming test" that contains the payload
4. **Leveraging developer trust** — candidates are trained to run code from repositories, so `npm install` or `cargo build` raises no suspicion

The attackers are not exploiting a zero-day. They are exploiting a trusted workflow: the developer job application process.

## The failure moment: the wrong guesses first

When a developer's laptop is compromised through this campaign, the initial assumptions are usually wrong:

- **"It's just a repo, it can't hurt me."** Wrong — `npm install`, `cargo build`, `pip install`, and postinstall scripts all execute arbitrary code on your machine.
- **"My SSH key is passphrase-protected."** The malware doesn't need to crack your passphrase; it exfiltrates the key file and waits for you to use it, or captures your keystrokes when you type it.
- **"I only cloned the repo, I didn't run anything."** Wrong — modern package managers execute lifecycle scripts on install, and some malicious packages run code on import.
- **"It's just my personal laptop, nothing important there."** Wrong — your personal machine likely has SSH keys to production, browser sessions to internal dashboards, and crypto wallets.

## Verified impact: what actually happened

According to threat intelligence reporting from December 2026, TraderTraitor's recruitment campaign has:

- **Targeted developers** at crypto and blockchain companies via fake LinkedIn recruiter profiles
- **Delivered malicious GitHub repositories** presented as programming tests or take-home assignments
- **Exfiltrated credentials** including browser passwords, cookies, SSH private keys, AWS/GCP tokens, VPN configurations, and crypto wallet data
- **Led to drained wallets** — a single compromised developer laptop translated into direct cryptocurrency theft
- **Exposed internal systems** — stolen credentials provided access to company repositories, CI/CD pipelines, and production environments

The attack chain is repeatable: one developer clones one repository, and the attacker gains a foothold in both the individual's digital life and the target company's infrastructure.

## Mermaid: how the recruitment scam unfolds

```mermaid
sequenceDiagram
    participant R as Recruiter (attacker)
    participant L as LinkedIn / messaging
    participant D as Developer (target)
    participant G as GitHub repository
    participant C as C2 server (attacker)
    participant P as Production systems

    R->>L: Fake recruiter profile, outreach
    L->>D: Job offer, "programming test" repo link
    D->>G: Clone repository, run install/build
    G->>D: Malicious payload executes on dev machine
    D->>C: Exfiltrate SSH keys, browser creds, wallet data
    C->>P: Access production using stolen credentials
    P->>C: Drain crypto wallets, exfiltrate data
```

## The fix in code: safe practices for evaluating take-home repos

If you receive a repository as part of a job application, treat it as untrusted code until proven otherwise:

```diff
- git clone https://github.com/recruiter-org/programming-test.git
- cd programming-test
- npm install          # runs arbitrary postinstall scripts
- npm run dev          # executes untrusted code
+
+ # Safe evaluation workflow
+ git clone --no-local https://github.com/recruiter-org/programming-test.git
+ cd programming-test
+ # 1. Inspect package.json for suspicious scripts
+ cat package.json | grep -A5 '"scripts"'
+ # 2. Check for postinstall, prepare, install hooks
+ # 3. Run in a container or isolated VM, not your host
+ docker run --rm -v $(pwd):/app -w /app node:20 sh -c 'npm ci'
+ # 4. Never enter SSH passphrases or wallet seeds in the eval environment
+ # 5. Use a dedicated user account without sudo/production access
```

Key defenses:

- **Never run `npm install`, `cargo build`, `pip install`, or `make` from an untrusted repo on your main machine.** Use a container, VM, or isolated user account.
- **Inspect `package.json` scripts before installing.** Look for `postinstall`, `prepare`, `preinstall`, and other lifecycle hooks that execute automatically.
- **Never paste SSH passphrases, wallet seed phrases, or production tokens into an eval environment.** The malware may be keylogging or screen-scraping.
- **Use hardware security keys (FIDO2/WebAuthn) for SSH and Git.** Even if your private key is exfiltrated, it cannot be used without the physical key.
- **Separate work and personal identities.** Use different browsers, SSH keys, and password vaults for job applications versus production access.

## Lessons: what I would do differently

If I were evaluating take-home assignments or hiring developers:

- **Host take-home tests on a controlled platform**, not a raw GitHub repo sent by a recruiter. Use platforms that sandbox code execution.
- **Never send unsolicited repository links to candidates.** Post the test on your company's careers page or a known domain.
- **Verify recruiter identities.** Check that the person messaging you actually works at the company they claim — use the company's official website or HR email, not LinkedIn DMs alone.
- **Assume any code from an external source is hostile.** Run it in isolation, monitor network egress, and never mix it with production credentials.
- **Rotate credentials after any suspicious interaction.** If you cloned a repo from a questionable recruiter, rotate your SSH keys, AWS keys, and browser-stored passwords.

## Safe-tips checklist: what developers and companies should do

**For individual developers:**

- [ ] Never run `npm install`, `cargo build`, `pip install`, or equivalent from an untrusted repository on your main machine
- [ ] Use containers or VMs for evaluating take-home code
- [ ] Inspect `package.json` / `Cargo.toml` / `setup.py` for install-time hooks before running them
- [ ] Use FIDO2 hardware security keys for SSH and Git authentication
- [ ] Never enter wallet seed phrases, SSH passphrases, or production tokens in an eval environment
- [ ] Use separate browser profiles and password vaults for job applications vs. production work
- [ ] Verify recruiter identity through official company channels, not just LinkedIn
- [ ] Rotate SSH keys and cloud credentials after any suspicious job-application interaction

**For companies hiring developers:**

- [ ] Host take-home tests on a known company domain, not a recruiter's personal GitHub
- [ ] Sandbox code execution for candidate submissions
- [ ] Verify that recruiter outreach comes from official company email domains
- [ ] Monitor for fake recruiter profiles impersonating your company on LinkedIn
- [ ] Require hardware security keys for all engineer access to production and repositories
- [ ] Have an incident response plan for compromised developer workstations

**For security teams:**

- [ ] Monitor egress traffic from developer workstations to unknown C2 domains
- [ ] Alert on new SSH keys added to GitHub/GitLab accounts from unusual locations
- [ ] Track failed login attempts followed by successful ones (credential stuffing after theft)
- [ ] Maintain a deny-list of known malicious recruiter domains and GitHub orgs

## Closing

TraderTraitor's job-scam campaign works because it targets a moment of trust: a developer hoping to land a job, running code from a recruiter, on their own machine. One `npm install` is all it takes to lose SSH keys, browser sessions, and crypto wallets. The fix is not to stop hiring developers — it is to treat every external repository as hostile until proven otherwise, isolate eval environments, and never mix job-application code with production credentials.
