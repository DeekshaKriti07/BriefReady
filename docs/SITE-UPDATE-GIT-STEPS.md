# Apply and push this site update

This ZIP has two patches because your local repository may or may not already contain the earlier UI and Pixel Trail updates. **Apply one patch only.**

- **`complete-site.patch`** — use from the original main baseline. Includes the earlier UI-completion work, Pixel Trail and this new hero/headings/CTA/FAQ/footer update. You do not need to apply the older ZIPs first.
- **`animations-only.patch`** — use only if BOTH earlier updates are already applied/committed in your repository: the UI-completion patch AND the Pixel Trail patch.

Both are checked against their corresponding local baseline. A newer or differently edited repository may need conflict resolution. A failed patch check means STOP, not overwrite files.

## 1. Open the correct folder

In VS Code choose **File → Open Folder → your existing BriefReady repository**. It is the folder containing `package.json`, `src` and `.git`. Do not open the extracted download as if it were your repository.

Choose **Terminal → New Terminal**. All commands below go into that terminal, not a source file.

```sh
git status --short
```

If it lists existing uncommitted work, stop and commit/back it up separately first. Send the output if unsure. Do not discard changes or use force-reset commands.

## 2. Make a new feature branch

**If using `complete-site.patch`:**

```sh
git switch main
git pull --ff-only origin main
git switch -c feat/site-motion-marketing
```

**If using `animations-only.patch`:** first be on the clean branch containing your committed previous UI and Pixel Trail updates, then:

```sh
git switch -c feat/site-motion-marketing
```

If a command fails or the branch already exists, stop and ask rather than deleting branches. Use a different new branch name if appropriate and adjust the final push command to match.

## 3. Copy ONE patch into the repository

Extract the downloaded ZIP. Copy your selected patch into the BriefReady folder beside `package.json`, and rename the copied file to **`site-update.patch`**.

Check it:

```sh
git apply --check site-update.patch
```

No output means the check passed. If an error appears, stop and share it along with `git rev-parse HEAD`. Do not apply both patches or copy the `files/` overlay on top of a patch.

Apply and stage only the patch's changes:

```sh
git apply --index site-update.patch
```

`--index` deliberately stages exactly this patch. It avoids a broad `git add .` accidentally including generated reports or unrelated files.

## 4. Install the approved dependencies and test

Use Node 24 and the pnpm version declared in the repository. Unlike the previous cursor-only update, this feature adds the React/spring packages you approved, so dependency installation is required:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build:judging
pnpm check:security
```

Paste each command separately and press Enter. If any check fails, stop before committing. The local Playwright suite requires an authorised existing-browser endpoint; it is not covered by a unit-test pass.

Tests/builds can update generated evidence files. **Do not stage those automatically.** Your patch changes are already staged. The copied `site-update.patch` and ZIP documentation/verification material do not need to be committed.

## 5. Review what is staged

```sh
git diff --cached --check
git diff --cached --stat
```

Review the listed files. New dependencies, the lockfile, particle/heading components, the host integration, marketing content/styles, TS configs and tests are expected. The complete patch also includes the earlier UI/cursor files. Engine analysis/extraction source, credentials, `node_modules` and `dist` should not be staged.

For the complete diff:

```sh
git diff --cached
```

## 6. Commit and push

```sh
git commit -m "Add particle hero, spring headings and marketing sections"
git push -u origin feat/site-motion-marketing
```

Use your own Git identity and normal authorised login flow. Do not paste credentials into chat. Do not force-push if rejected.

Open the repository website and create a pull request with **base `main`** and **compare `feat/site-motion-marketing`** (or your chosen branch). If the incremental branch depends on unmerged earlier branches, its PR diff to main will also include those earlier commits; coordinate review rather than pretending it is independent.

## What to say in the pull request

> Adds an inline, theme-matched BriefReady particle wordmark, spring-text-engine@0.1.5 heading animations, accessible motion controls, CTA, six native FAQ accordions and footer improvements. Keeps the vanilla workspace and local processing. Uses the existing self-hosted font instead of an external Fontshare request. Typecheck, 190 tests and production build pass; supplied-browser motion/workspace/public-route checks recorded. Local Playwright is blocked before assertions by the missing authorised CDP endpoint. Real screen-reader QA and engine conflict/mapping integration remain open.

## If you only want to inspect it first

Run `pnpm dev` after applying/installing and open the local address it prints. The header wordmark animates in the hero; the workspace is immediately usable. Try **Pause animations**, native FAQ controls and keyboard navigation. Do not deploy or merge until CI and team review are complete.

The `files/` folder is an inspectable snapshot of the cumulative changed files, not a complete standalone repository. Prefer the appropriate checked patch over replacing files manually. The `verification/` folder contains executed evidence and does not need to be pushed.
