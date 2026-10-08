---
name: security-supply-chain
description: "Respond to npm quarantined versions, dependency vulnerabilities (npm audit/CVEs/Dependabot), and supply-chain risk in corne-cli's dependencies. Use when: npm install/publish warns about a quarantined package, npm audit reports a vulnerability, a Dependabot/GHSA alert fires, before npm publish, or when adding a new dependency."
risk: unknown
source: project
date_added: "2026-10-08"
---

# Supply-Chain & Dependency Security

> Decision-making for npm quarantine flags, dependency vulnerabilities, and
> supply-chain risk — specifically tuned to corne-cli, which ships **native**
> modules (`sharp`, `node-hid`) that run compiled code during `npm install`.

## When to Use

- `npm install` or `npm publish` warns about a package/version being **quarantined**.
- `npm audit` (run it — `npm run check` does not include it) reports a vulnerability.
- A Dependabot / GitHub security advisory alert fires on this repo.
- Before running the `npm-publish` skill (`.github/skills/npm-publish.skill.md`).
- Before adding a new dependency, especially one with native bindings or
  `postinstall` scripts.

## 1. npm quarantine: what it actually means

npm holds **newly-published versions** in quarantine for a short window while
automated malware scanning runs; `npm install`/`npm view` on that exact version
will warn or refuse until it clears. It is not a judgment on the package's history
— only on that specific just-published version.

**Decision tree:**

```
Quarantine warning appears
│
├── On a dependency we pull in (not something we publish)
│   ├── Don't pin/upgrade to the quarantined version yet.
│   ├── Stay on the last known-good resolved version (check package-lock.json).
│   └── Re-check in a few hours — most clear automatically. If it DOESN'T clear
│       and instead gets pulled from the registry, that's a real signal: read the
│       advisory before considering any alternative package.
│
└── On corne-cli itself, right after `npm publish`
    ├── This is expected, not an incident — just wait.
    └── Do NOT republish a new version to "fix" it. Re-publishing doesn't skip
        the scan and just creates another quarantined version.
```

## 2. A vulnerability was reported (npm audit / Dependabot / CVE)

Don't reflexively run `npm audit fix --force`. Triage first:

1. **Is it a prod or dev dependency?** `npm audit --omit=dev` shows only what
   ships in the published package (`files` in `package.json`: `dist/`, `bin/`,
   `templates/`, docs). A high-severity issue in `eslint`/`jest`'s dependency tree
   never reaches a user's machine; a high-severity issue in `sharp` does.
2. **Is the vulnerable code path reachable from corne-cli's actual usage?** E.g. a
   vulnerability in an image format `sharp` parses that `oled generate` never feeds
   user-controlled input into from the network is lower real-world risk than one
   reachable from `corne-cli oled generate <arbitrary-file>` directly (which IS
   user-controlled input, so parser vulnerabilities in `sharp` here are **not**
   theoretical for this project — flag them as real).
3. **Pick a fix, in order of preference:**
   - `npm audit fix` (no `--force`) — only applies fixes within the existing semver
     range. Safe to run anytime; re-run `npm test` after.
   - A manual, deliberate version bump for a direct dependency (`sharp`,
     `node-hid`, etc.) when the fix needs a breaking/major change — read that
     package's changelog first, bump one package at a time, re-run `npm test`.
   - `npm audit fix --force` only as a last resort, never blind: it can silently
     jump major versions. Read what it says it will install *before* confirming,
     and treat it the same as a manual major bump (test immediately after).
   - If nothing is reachable in practice (dev-only tooling, unused code path):
     it's fine to defer — but say so explicitly (in the PR description or a
     `# npm audit: known issue, see <advisory>` note), don't just go silent on it.

## 3. corne-cli's actual risk surface (don't treat all deps as equal)

- **`sharp`** (`src/commands/oled.ts`) — native, parses user-supplied image/GIF
  files (`oled generate <image>`). Highest real impact: it's a native image parser
  fed attacker-controllable input. Keep it current; treat its advisories as real,
  not theoretical.
- **`node-hid`** (`src/core/bootloader/detector.ts`) — native, direct USB HID
  access. Lower exposure (no untrusted network/file input flows through it), but
  highest blast radius if its native binary were ever compromised upstream, since
  it runs with the same privileges as the CLI process.
- **`serialport`** — listed in `package.json` but **not imported anywhere in
  `src/`** (confirmed via `grep -r serialport src/`). An unused native dependency
  with its own postinstall/build step is pure attack surface for zero benefit —
  removing it is a legitimate security cleanup, not just tidying. (Not done as
  part of this skill — flag it, let whoever's doing dependency cleanup remove it
  deliberately.)
- **`child_process.spawn`/`execFile` call sites** (`qmk`, `powershell.exe` in
  `src/commands/keymap.ts`, `src/core/bootloader/volume.ts`) — always pass args as
  an array, never build a shell string from user/profile input. This is already
  the pattern in the codebase; keep new call sites consistent with it (no
  `{ shell: true }`, no string concatenation into a command).
- Everything else (`commander`, `chalk`, `ora`, `boxen`, `cli-table3`, `inquirer`,
  `ajv`, `conf`, `figures`) is pure JS with no native code and no direct
  file-system/network reach beyond what the CLI already does explicitly — lower
  priority to audit deeply, but still covered by `npm audit`.

## 4. Before `npm publish`

1. `npm audit --omit=dev` clean, or every remaining item explicitly triaged per
   §2 (not silently ignored).
2. `npm pack --dry-run` — confirm the file list matches `package.json`'s `files`
   field and contains no `.env`, credentials, or `profiles/*.json` (user keymap
   data, gitignored, must never ship).
3. Then follow `.github/skills/npm-publish.skill.md` for the actual version
   bump/changelog/publish workflow — this skill only gates it, doesn't replace it.

## Checklist

- [ ] Ran `npm audit --omit=dev` (not just `npm audit`, which includes dev-only noise)
- [ ] Every high/critical finding triaged: fixed, deferred-with-reason, or not reachable
- [ ] New dependency reviewed for native bindings/postinstall scripts before adding
- [ ] `npm test` re-run after any dependency version change
- [ ] No quarantine-related panic-republish

## Limitations

- This skill covers triage and decision-making, not a guarantee of security — it
  doesn't replace reading the actual advisory for a given CVE.
- Use it only when the task matches the scope above; for a general code
  correctness/security review of a diff, use the `security-review` skill instead.
- Stop and ask the user before any dependency change that requires a major-version
  bump of a direct runtime dependency (`sharp`, `node-hid`) — those can change
  behavior, not just close a CVE.
