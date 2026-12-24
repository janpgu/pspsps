# Jump

Open a page by name. Press **Alt+J** (**Control+J** on macOS), type `gmail rules`, and hit Enter to open Gmail’s filters.

Inside a GitHub repository, `ci` opens Actions and `releases` opens that repository’s releases. Save the repository as `kronk` and you can type `kronk releases` from any tab.

## Install in Chrome

1. Open a successful [Check and build run](https://github.com/janpgu/jump/actions) for a commit you trust. Download **jump-chrome** under **Artifacts** while signed in to GitHub.
2. Extract the ZIP into a folder you can leave in place.
3. Go to `chrome://extensions` and turn on **Developer mode**.
4. Choose **Load unpacked** and select the folder containing `manifest.json`.

To update, replace the files in the same folder and click **Reload** on Jump’s extension card. Removing the extension deletes your saved shortcuts.

If the shortcut is taken, assign another at `chrome://extensions/shortcuts`. You can also open Jump from Chrome’s Extensions menu.

## Use

| Type                                 | Open                                                  |
| ------------------------------------ | ----------------------------------------------------- |
| `ci`, `releases`                     | GitHub Actions or releases for the current repository |
| `gmail rules`, `starred`             | Gmail filters or starred messages                     |
| `my youtube comments`, `watch later` | YouTube comment history or Watch Later                |
| `spotify restore playlist`           | Spotify’s playlist recovery page                      |

Use the arrow keys to select a result. **Enter** opens it in the current tab. **Ctrl+Enter** (**⌘+Enter** on macOS) opens a new tab. If two destinations share a name, choose one before pressing Enter.

Select **+** to name an HTTPS page or GitHub repository. The bookmark button lets you edit or delete saved shortcuts.

Jump uses the mailbox number in the current Gmail URL when available. Otherwise it opens mailbox zero. Check the account on the destination page before making changes.

## Privacy

Opening Jump lets it read the active tab’s URL. Search runs locally against the bundled catalog and the shortcuts you save. Jump has no history access, analytics, or sync.

Chrome stores saved names and URLs unencrypted in your profile. Check links for private data before saving them. Jump blocks some common credential formats but cannot detect every secret.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run build
```

Load `dist/` as an unpacked extension. Use `npm run dev` to rebuild on changes or `npm run zip` to create `jump-chrome.zip`.

```sh
npm run format:check
npm run lint
npm run check
npm test
npx playwright install chromium --no-shell
npm run test:e2e
```

To add a destination, edit its service in `registry/` and add a search example in `tests/`. Use a direct URL, verify it in the browser, and leave out personal details. New service origins require review in `scripts/registry.ts`.

[MIT](LICENSE)
