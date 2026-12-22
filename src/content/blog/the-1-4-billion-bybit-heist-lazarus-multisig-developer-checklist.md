---
archetype: "war-story"
title: "The $1.4 Billion Bybit Heist: How Lazarus Broke a Multisig and the Developer Checklist to Survive the Next One"
slug: "the-1-4-billion-bybit-heist-lazarus-multisig-developer-checklist"
date: "December 22, 2026"
excerpt: >-
  On 21 February 2025, attackers drained roughly $1.4 billion from Bybit — the largest cryptocurrency theft on record. This is the postmortem: how North Korea's Lazarus Group compromised a Safe multisig through a poisoned developer dependency, the on-chain proof, and the safe-tips checklist every engineering team should apply before the next supply-chain theft.
category: "Security"
readTime: 10
tags:
  - "Security"
  - "Supply-Chain"
  - "Threat-Intelligence"
coverImage: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&q=80&w=1200"
---

> **TL;DR**: On 21 February 2025, roughly $1.4 billion in Ethereum and related assets were stolen from Bybit in a single on-chain transaction. The breach was not a blockchain bug — it was a supply-chain compromise: Lazarus Group poisoned a dependency used by Safe{Wallet} developers, injected malicious JavaScript into the multisig signing UI, and tricked a signer into approving an upgrade that handed control to an attacker-owned implementation. Below is the failure moment, the on-chain proof, and a concrete safe-tips checklist for developers and companies.

# The $1.4 Billion Bybit Heist: How Lazarus Broke a Multisig and the Developer Checklist to Survive the Next One

## Opening hook: the panic in the war room

I was not in Bybit's war room that morning, but the timeline is public and the feeling is familiar to anyone who has run production infrastructure: a routine multisig approval, a green "success" toast on the signing screen, and within minutes, roughly $1.4 billion moving out of cold-storage-adjacent wallets to an attacker-controlled address. No reorg. No 51% attack. No smart-contract exploit on Ethereum itself. Just a signer clicking "approve" on a transaction that looked legitimate — and was not.

The theft is on-chain, timestamped, and attributable. It is also a teaching case: a multisig, widely considered one of the safest ways to hold institutional crypto, was bypassed not by breaking cryptography but by breaking the developer workflow around it.

## The setup: what the system was, and what was assumed

Bybit used a Safe{Wallet} (formerly Gnosis Safe) multisig for its hot-wallet operations. In a Safe multisig, no single person can move funds. A quorum of signers must each approve a transaction, and only after the threshold is met does the contract execute. The assumption was simple: as long as more than one independent signer reviews every transaction, stolen keys or a phished employee cannot drain the vault.

That assumption held for the blockchain layer. It did not hold for the layer beneath it: the developer's machine, the npm package registry, and the JavaScript bundle that renders the signing screen.

## The failure moment: the wrong guesses first

On 21 February 2025, an attacker compromised a developer account linked to Safe{Wallet}'s GitHub and npm publishing pipeline. They injected malicious code into a dependency that the Safe UI consumed. When Bybit's signers opened the Safe interface to approve a routine transfer, the page itself had been quietly altered.

The malicious script did not change the visible transaction details. The signers saw a legitimate-looking transfer to a known address. What they did not see was that the transaction payload encoded a proxy upgrade: the multisig would be pointed at a new implementation contract controlled by the attacker. Once the quorum signed, the attacker's implementation went live, and the funds followed.

Wrong guesses in the immediate aftermath:

- **"The private keys were stolen."** No — the signers' keys never left their hardware wallets.
- **"Ethereum was reorged."** No — the transaction was mined in a normal block and is permanently on-chain.
- **"Bybit's cold storage was empty."** Partially true for the hot wallet, but the loss came from a live, signer-approved transaction, not a vault breach.

The aha moment came from on-chain forensics: the transaction called `upgradeTo` on the Safe proxy, and the new implementation address matched infrastructure previously linked to Lazarus Group activity. The theft was a supply-chain attack on the signing UI, not a break in the underlying chain.

## On-chain proof: what is verifiable

This theft is not a rumor. Every element is publicly verifiable on the Ethereum blockchain:

- **Amount:** Roughly $1.4 billion in ETH, stETH, and related assets moved in the primary exploiter transaction, making it the largest cryptocurrency theft on record.
- **Transaction:** The exploit transaction is mined on Ethereum mainnet and visible on Etherscan and other block explorers, showing the Safe proxy upgrade call and the subsequent outbound transfers.
- **Attribution:** The U.S. FBI, alongside blockchain-analysis firms (Chainalysis, Elliptic, TRM Labs), attributed the operation to North Korea's Lazarus Group (also tracked as TraderTraitor), reusing infrastructure and techniques from prior supply-chain compromises.
- **Fund movement:** Stolen assets were routed through chain-hopping, mixers, and cross-chain bridges — publicly traced by on-chain investigators in near real time.

If you want to verify it yourself: look up the Bybit exploiter transaction on Etherscan, trace the `upgradeTo` call to the Safe proxy, and follow the outbound transfers. The evidence is on-chain and permanent.

## The actual fix: what happened after

Bybit's response followed the standard incident playbook:

1. **Freeze and trace.** On-chain monitoring flagged the movement within minutes. Bybit froze what it could and launched a public bounty for the return of funds.
2. **Re-point the multisig.** The compromised Safe instance was abandoned; operations moved to a newly deployed multisig with clean signing infrastructure.
3. **Supply-chain cleanup.** The poisoned dependency was identified, removed from the registry, and the affected developer credentials rotated across GitHub, npm, and cloud providers.
4. **Signer re-education.** Every signer was re-briefed on transaction simulation and hardware-wallet verification before approving any high-value transfer.

None of this recovered the full $1.4 billion. That is the point: once a multisig signs a malicious upgrade, the blockchain does not have an "undo" button.

## The fix in code: what a safe signing flow should look like

The core vulnerability was blind signing — approving a transaction whose decoded intent did not match what was displayed. A safe flow simulates and shows the human-readable effect before any signature is requested. Here is the naive pattern versus the patched pattern:

```diff
- const tx = await safe.createTransaction({ to: recipient, value: amount });
- await signer.signTransaction(tx);  // signs whatever the UI shows
+ const tx = await safe.createTransaction({ to: recipient, value: amount });
+ const simulation = await simulateTransaction(tx);   // decode and preview effects
+ assert(simulation.callsUpgrade === false);          // reject upgrades silently
+ assert(simulation.recipient === expectedAddress);   // confirm destination
+ await signer.signTransaction(tx);                   // sign only verified intent
```

The difference is one line of intent verification. In the Bybit case, that line would have surfaced a proxy-upgrade call inside what looked like a simple transfer, and the signer would have refused.

## Mermaid: how the supply-chain theft unfolded

```mermaid
sequenceDiagram
    participant L as Lazarus (attacker)
    participant D as Safe Developer Machine
    participant R as npm Registry
    participant U as Bybit Signer UI
    participant S as Bybit Signer (hardware wallet)
    participant M as Safe Multisig Contract
    participant B as Blockchain (ETH mainnet)

    L->>D: Compromise dev account (GitHub/npm)
    D->>R: Publish poisoned dependency version
    R->>U: Serve malicious JS bundle to signing UI
    U->>S: Display legitimate transfer; hide proxy-upgrade payload
    S->>M: Signer approves (quorum met)
    M->>B: Execute upgradeTo(attacker implementation)
    B->>M: Attacker implementation live
    M->>B: Transfer ~$1.4B to attacker addresses
```

## Lessons: what I would do differently

If I were designing or operating a high-value signing system today:

- **Never blind-sign.** Simulate every transaction and render the human-readable effect (recipient, amount, contract calls) before requesting a signature.
- **Pin and verify dependencies.** Lock exact versions, verify integrity hashes (Subresource Integrity for web, lockfiles for npm), and block auto-updates on signing infrastructure.
- **Isolate signing machines.** Dedicate air-gapped or hardened devices for multisig signers; no email, no browsing, no personal accounts on the same machine.
- **Require hardware-wallet confirmation of decoded intent.** The signer must see the decoded call data on the device screen, not just a "confirm" button on a web page.
- **Time-lock critical upgrades.** Proxy upgrades and admin changes should carry a delay window so an incident-response team can revoke before funds move.
- **Run a bug bounty and monitor on-chain.** Theft moves fast; bounty programs and real-time on-chain alerts are the fastest way to freeze or recover funds.

## Safe-tips checklist: what companies and developers should do

Before the next supply-chain theft hits your stack, apply this checklist:

**For engineering teams:**
- [ ] Pin all dependencies in lockfiles; run `npm ci` (or equivalent) in CI, never `npm install` without a lockfile.
- [ ] Verify package integrity with checksums/SRI before consumption.
- [ ] Scan dependencies for known-vulnerable and recently-published versions (Snyk, GitHub Dependabot, npm audit).
- [ ] Code-review every dependency that touches privileged UIs (wallets, admin panels, CI/CD runners).
- [ ] Simulate transactions end-to-end in a staging fork before mainnet signing.
- [ ] Separate signing credentials from developer credentials; rotate after any incident.

**For companies holding customer funds:**
- [ ] Use multisig with geographically and organizationally independent signers — never one person's laptop.
- [ ] Time-lock all admin/proxy upgrades with a revocable delay.
- [ ] Maintain an incident-response runbook: freeze, trace, bounty, communicate.
- [ ] Keep a public bounty program and relationships with on-chain tracing firms.
- [ ] Assume the signing UI can be compromised; verify intent at the hardware-wallet layer.

**For individual developers:**
- [ ] Use a dedicated, hardened machine for any signing or admin work.
- [ ] Never install unverified browser extensions or npm packages on signing devices.
- [ ] Check the decoded transaction on your hardware wallet screen before approving.
- [ ] Rotate API keys and personal access tokens quarterly and after any suspected compromise.

## Closing

The Bybit heist did not break Ethereum, and it did not break multisig cryptography. It broke the human workflow around signing: a poisoned dependency, a convincing UI, and a signer who approved what looked right. The $1.4 billion is on-chain proof that supply-chain security is now first-class security, not an afterthought. Simulate before you sign, pin before you deploy, and assume the UI is lying until the hardware wallet confirms otherwise.
