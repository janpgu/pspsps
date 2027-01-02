# Contributing to pspsps

## Report a problem

[Open an issue](https://github.com/janpgu/pspsps/issues/new/choose) for a broken destination, a bug or a missing shortcut. Use the [private reporting instructions](SECURITY.md) for security issues.

## Send a change

Start a branch from `main` and keep each pull request focused on one change. Use a Conventional Commit title such as `fix: open the current billing page`. Describe the behavior, include the checks you ran and add a regression test for a bug fix. Use fictional data in examples and screenshots.

## Add a destination

Find the service in `registry/`. For example, this entry in `registry/github.yaml` makes `ci` open the current repository’s Actions page.

```yaml
- id: actions
  name: Actions
  command: ci
  path: '/{owner}/{repo}/actions'
  aliases: [ci, workflows, builds, continuous integration]
  context: repository
```

- Keep IDs stable. Pins and usage scores refer to them.
- Explore uses the destination name by default. Set `command` only when an existing alias is easier to type or remember. Use the exact alias without a service prefix. For example, `command: ci` shows `github ci` under **Actions**. The name and all aliases still work in search.
- Use the same command for the same task across services. Prefer `cancel` when it identifies a single destination. If several subscriptions share that alias, use a specific phrase such as `one cancel` or `play cancel`.
- Keep service names and aliases unique across services. Within a service, each search phrase should identify one destination. Case, spaces and punctuation are normalized.
- Use the shortest direct path that works in a fresh tab. Omit tracking parameters, private hostnames, tokens and account identifiers. Link to a management page for account changes.
- For tasks, link to the form where the user reviews and submits the change. If a link opens a new blank file immediately, set `createsOnOpen: true` and add a `hint` explaining what gets created. Partial searches then require an explicit selection.
- Use `context: repository` for GitHub repository pages, `context: profile` with `/{username}` for the saved GitHub profile, or `context: mailbox` with `/mail/u/{account}/` for Gmail. Fixed links need no context.
- Keep Chrome’s internal addresses in `src/core/chrome.ts`. Register public HTTPS origins in `scripts/registry.ts`. For a self-hosted app, use `origin: server` and add its ID to `serverIds` in `src/core/types.ts`. Users supply the base URL.
- Assign each public service to a category in `src/core/explore.ts`. Add its icon in `src/ui/Icon.svelte`. Use a service prefix for commands that could otherwise overlap with common searches.
- Add a query and expected URL in `tests/search.test.ts`. The website and extension count shortcuts from the compiled catalog.

Check the result in Chrome. Include the query, expected destination and any account, country or role requirements in the pull request.

## Run the checks

After [installing dependencies](README.md#development), install Chromium once and run the same checks as CI.

```sh
npx playwright install chromium --no-shell
npm run verify
```

This checks formatting, lint, types and unit tests, builds the ZIP and runs the Chromium tests against the build. They include axe-core checks, keyboard navigation and a large saved library. Use `npm test` for a faster pass while editing the registry.

To check the palette on its own, run `npm run build` and `npx playwright test e2e/visual.spec.ts`. The tests open the real toolbar popup twice in a fresh profile and invoke the centered palette. They check for blank areas, clipping, horizontal overflow and search focus in light mode at 100% and 200% display scaling and in dark mode at 125%. Find the screenshots under `test-results/` or download **palette-screenshots** from **Check and build** within seven days.

Run `npm run benchmark` after building to measure the packaged extension with 1,000 saved links. It reports the first launch with an active worker separately, then the 95th percentiles for ten same-tab reopens and sixty input events. The targets are under 100 ms to populate the palette and under 16 ms from input to layout. CI reports timing overruns as warnings because runner load varies.

For an optional live check, run `npm run check:links -- github gmail` or omit the IDs to check all public services. The script contacts the listed sites without credentials. It skips private servers, role-restricted pages and optional repository features, uses a sample repository and mailbox, and checks each URL once without its fragment. It does not follow redirects.

A 404 or 410, a connection error or a rate limit gives a nonzero exit status. The weekly workflow flags missing pages (404 or 410) separately from sign-in prompts and blocks. It logs temporary connection errors and rate limits for review without failing the scheduled run. The summary counts unique URLs per service and reports any skipped after a stop. Inspect redirects and blocked requests manually. A successful response alone can’t verify a signed-in view, a client-side route or a regional Amazon store.

## Extension icons

Edit `artwork/icon-small.svg` for 16–24 px and `artwork/icon.svg` for larger sizes. With Chromium installed, run `node scripts/icons.mjs` to refresh the PNGs in `public/icons/`. Check both versions at toolbar size on light and dark backgrounds.

## Code layout

- `scripts/registry.ts` validates the YAML. Vite bundles the catalog and manifest with the extension.
- `src/core/` resolves URLs and ranks results without browser APIs.
- `src/background.ts` opens the palette and handles settings requests. `src/storage.ts` validates saved records. `src/local.ts` serializes access and migrates older records. `src/encryption.ts` handles local encryption and passphrase-protected backups.
- `src/ui/` contains the Svelte views. `src/launch.ts` loads tab context and local data. `src/browser.ts` opens the selected URL.

## Prepare a release

Set the target version in the package manifest and lockfile together, for example `0.9.7`. Once it is on `main`, open **Actions → Check and build → Run workflow** on `main`.

- **Test a candidate** by entering `1` for **RC number**. The artifact is labeled `0.9.7-rc.1`. Chrome uses numeric version `0.9.7` and displays the candidate label through `version_name`. Use a separate Chrome profile and load the extracted folder unpacked. Increment the RC number for each new candidate.
- **Build stable** by leaving **RC number** blank. Rebuild from the tested code so the final manifest has no candidate label.

Check **Prepare a draft GitHub release from main** to attach the versioned ZIP and `SHA256SUMS` to an unpublished release. Candidates are marked as prereleases. Stable releases also include the identical `pspsps-chrome.zip`. Existing tags and releases cannot be reused. Without the checkbox, download the build artifact from the Actions run.

Review the notes and the listing comparison against the latest stable GitHub release in the Actions summary. Download all draft assets into one directory and run `sha256sum --check SHA256SUMS`. Before publishing on GitHub, check the candidate in Chrome.

- Review **palette-screenshots** for readable text, visible examples on first launch and the shorter banner on reopen.
- In a fresh profile, press **Alt+J** (**Control+J** on macOS) on a regular web page before clicking the toolbar icon. Confirm the centered palette opens with search focused. CI checks the binding and invokes the command directly, so this step tests the keyboard shortcut itself.
- Open the toolbar popup and check that its controls fit. Test an upgrade with saved shortcuts as well.

[Chrome Web Store submission](docs/chrome-web-store.md) is a separate manual workflow.

## Website

Run `npm run dev:site` for the landing page. Restart it after editing registry YAML. The demo uses the extension’s search code with a sample GitHub tab, saved project and example servers. Selecting a result previews its address.

Install Chromium as described in [Run the checks](#run-the-checks). `npm run build:site` produces a static site in `site/dist/` and renders its 1200 × 630 link preview from the same artwork and search results. The extension build stays in `dist/`.

With GitHub Actions selected as the repository’s Pages source, the [Publish website workflow](.github/workflows/pages.yml) builds, tests and deploys the site when its source or build inputs change on `main`. Update the workflow’s path filters if the site starts using files outside those paths. To redeploy manually, run **Actions → Publish website** from `main`. Website deployments never submit the extension to the Chrome Web Store.
