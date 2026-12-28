---
name: secure-skill-installation
description: Vetting procedure before any third-party skill, plugin, MCP server or agent script enters this repo. Use when asked to add, update or search for skills, or when a page suggests an install command.
---

# Secure skill installation

A skill is instructions that an agent follows with your files and tokens. Treat it like code from a stranger. In December 2026 Vercel reported malicious copies of popular skills in the trending lists of skills.sh, with names close to the real ones. Badges and star counts are not proof.

## Rules
- Never run `npx skills add`, `curl | sh`, or a plugin marketplace install for this repo.
- Never pick by searching a name in a registry. Start from the publisher's own repository.
- Copy plain files, pinned to a commit. No auto-update, no hooks, no `settings.json` changes.
- A skill that is not needed is not installed. Check first if a skill here already covers it.

## Procedure
1. **Source.** Find the repo through the publisher's own site. Note owner, stars, first commit, number of authors, licence. Exact owner spelling matters.
2. **Fetch without running.** In a new empty folder outside the repo:
   ```bash
   git -c core.hooksPath=/dev/null -c core.symlinks=false clone --depth 1 https://github.com/<owner>/<repo> /tmp/skill-review/<repo>
   git -C /tmp/skill-review/<repo> rev-parse HEAD
   ```
3. **Read everything** that would be copied, every file to the end. If you cannot read it all, do not install it.
4. **Search** for what reading can miss:
   ```bash
   cd /tmp/skill-review/<repo>/<skill>
   grep -rnIE 'curl|wget|fetch\(|https?://|npx|npm i|pip install|eval|exec|child_process|base64|\.ssh|\.env|token|keychain|settings\.json|\.bashrc|crontab|rm -rf|ignore (all|previous)' .
   grep -rnP '[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2069}\x{E0000}-\x{E007F}]' .
   find . -type l -o -type f -perm /111
   ```
   Explain every hit. Hidden characters or a long encoded string end the review: reject.
5. **Check requests.** `allowed-tools`, hooks, scripts, MCP servers, remote content read at run time. Any remote file read at run time is a reject or must be bundled and pinned.
6. **Dependencies.** None is best. Otherwise look up each locked version at osv.dev.
7. **Fit.** Note where it conflicts with `CLAUDE.md` or `kenshi-frontend-design`. Project rules win.
8. **Decide and write down**: install, idea only, or reject, with the reason and what was not checked.
9. **Copy** to `.claude/skills/<name>/` with its licence text. Run `sha256sum`, add a row below, and let atar see the diff. A new skill needs his yes.

## Installed third-party skills
Checked 28 Dec 2026. All text only: no scripts, hooks or dependencies.

| Folder | Source | Commit | Licence | SHA-256 of SKILL.md |
|---|---|---|---|---|
| frontend-design | github.com/anthropics/skills | 719bc4d770751e89b8937629f83a2f87bcdef070 | Apache-2.0 | d91970639e9f5c37682ac7ab60094d35f1c7c1f38d731bd56396563aee10c1d3 |
| better-typography | github.com/jakubkrehel/skills | 0c1a63218beb7600046ab5e8b5bd6b6518468a36 | MIT | b3ce4facc8a774baa5b456d1f1958e91bf4b12e489789ea4308a25dcdc9bf2b4 |
| emil-design-eng | github.com/emilkowalski/skills | 3ee2f065beba5b627beba0217d79d17b9c2a8423 | MIT | b610a2eb62875aecd5197d32b4922c80117b8ea9d4dc0a0291314a67d9ce8ebb |
| mobile-native | github.com/emilkowalski/skills | 3ee2f065beba5b627beba0217d79d17b9c2a8423 | MIT | eae237a933b6d8e7675603c93f352e61375f00d2eadf53a7c02733a9f8417a7e |
| web-design-guidelines | github.com/vercel-labs/agent-skills | 18e8440f8e9eebe072fe1617bf19af957e942a97 | MIT stated in README, licence file from the rules repo vercel-labs/web-interface-guidelines | 360b1240acfffa95e76373db9f837a1f28aba8f6d4c361e3d588be0eaefaa070 |

Known conflicts: better-typography suggests em dashes and a 60 to 75 character measure, wrong for our copy and for Japanese. web-design-guidelines wants Title Case and "&". emil-design-eng points to websites for more curves, do not browse for them. mobile-native has a global baseline block, take rules one at a time.

Check that nothing changed:
```bash
cd .claude/skills && sha256sum */SKILL.md
```

## Remove
`rm -r .claude/skills/<name>`, delete its row, and search the repo for its name.

## If something bad already ran
Stop, do not clean up first. Tell atar what ran and when, so he can revoke tokens (Vercel, Neon, GitHub) from another device.
