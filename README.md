# ![pspsps — Summon your shortcuts.](public/pspsps.webp)

Open a page by name. Press **Alt+J** (**Control+J** on macOS), type `gmail rules`, and hit Enter to open Gmail’s filters.

<a href="docs/pspsps.mp4?raw=true"><img src="docs/palette.png" width="494" alt="The search gmail rules selects Gmail Filters and shows the destination URL."></a>

[Watch the 30-second demo (MP4)](docs/pspsps.mp4?raw=true)

Inside a GitHub repository, `ci` opens Actions and `releases` opens that repository’s releases. Save the repository as `kronk` and you can type `kronk releases` from any tab.

## Install in Chrome

1. Download **pspsps-chrome.zip** from [Releases](https://github.com/janpgu/pspsps/releases) while signed in to GitHub. If there’s no published build, [build from source](#development) and use the `dist/` folder in step 3.
2. Extract the ZIP into a folder you can leave in place.
3. Go to `chrome://extensions` and turn on **Developer mode**.
4. Choose **Load unpacked** and select the folder containing `manifest.json`.

**Updating** — Replace the contents of the same folder and click **Reload** on the pspsps extension card. Keep the extension installed. Removing it deletes your saved shortcuts.

If the shortcut is missing or still opens the toolbar popup after an update, go to `chrome://extensions/shortcuts`. Under pspsps, assign your keys to **Open pspsps in the center of the page**. Clear the same keys from **Activate the extension** if needed.

## Use

The keyboard shortcut opens pspsps in the middle of the page. On Chrome’s New Tab page and other protected pages, pspsps opens a separate window centered over the browser. Your New Tab page stays in place. Window placement depends on the operating system. The toolbar button always opens the compact popup. Chrome 127 and later can also use that popup as a fallback, including on protected incognito tabs.

Press Escape, click outside, or press the shortcut again to dismiss pspsps.

Press **Enter** to open the highlighted result. With Germany set as your Amazon store, `ama` selects the storefront. Keep typing `ama ord` to select Orders. For a saved SABnzbd server, `sab` selects its start page and `sab his` selects History.

| Type                                                 | Open                                                  |
| ---------------------------------------------------- | ----------------------------------------------------- |
| `ci`, `releases`                                     | GitHub Actions or releases for the current repository |
| `gmail rules`, `starred`                             | Gmail filters or starred messages                     |
| `my youtube comments`, `watch later`                 | YouTube comment history or Watch Later                |
| `spotify restore playlist`                           | Spotify’s playlist recovery page                      |
| `spotify cancel`, `youtube cancel`                   | Subscription management                               |
| `netflix cancel`, `disney plus cancel`               | Membership or account settings                        |
| `google devices`, `linkedin messages`                | Google devices or LinkedIn inbox                      |
| `galaxus returns`, `digitec orders`, `brack returns` | Swiss store returns or orders                         |
| `twitter bookmarks`, `reddit saved`, `discord apps`  | Bookmarks, saved posts or authorized apps             |

Use the arrow keys to change the selection or break a tie. **Ctrl+Enter** (**⌘+Enter** on macOS) opens the selected page in a new tab.

Select **+** to teach pspsps a shortcut. On an HTTPS page, the title and URL are filled in for you. Replace the title with a short name and press **Save**. You can also save a GitHub repository or server. The bookmark button opens **Saved shortcuts** to edit or delete them.

### Explore shortcuts

On first launch, pick an example to preview the results. Press **Enter** when you’re ready to open a page.

On a supported site, choose **See all** to browse its shortcuts with the current tab’s context. For example, inside a GitHub repository, **Actions** points to that repository’s workflows. Press **Esc** to clear a filter or go back.

The compass opens **Explore** in a new tab. Search by service or task, filter by category, or browse self-hosted apps before adding a server. Select a service to see the phrases you can type in pspsps. Pin a destination or open it in a new tab. Explore uses your saved settings without reading the tab you came from.

A `cancel` search opens a plan page or instructions. You finish cancellation on the provider’s site. If you subscribed through a third party, manage the subscription there. `ha cancel` opens Nabu Casa and `proxmox cancel` opens the Proxmox Shop. `portainer cancel` points to the vendor’s contact options for license enquiries.

pspsps uses the mailbox number in the current Gmail URL when available. Otherwise it opens mailbox zero. Check the account on the destination page before making changes.

### Suggestions

With the search field empty, pspsps shows pins first, then pages for the current site and pages you use often. As soon as you type, only your query and the current context affect ranking.

Click the pin beside a result, tab to the Pin button, or press **Alt+P** (**Option+P** on macOS) to pin or unpin it. Pinning `ci` follows the current GitHub repository. Pinning `kronk ci` keeps that saved project. Amazon pins keep the selected store.

Private shortcuts appear on unrelated tabs only when pinned or searched for. In **Saved shortcuts**, use **Reset usage** to start fresh. Turning off **Suggest frequent pages** clears the scores and stops learning. Both actions keep your pins.

### Amazon

Type `amazon de orders` or `amazon.it returns` to choose a store explicitly. Otherwise pspsps uses the current Amazon store, then your saved default. With neither, it shows country choices. Opening a result never changes your default. Use **Set default** or **Saved shortcuts → Amazon default** to change it.

### Self-hosted apps

Type `sonarr queue`, press Enter and save the app’s base URL. Include the port and any path prefix, for example `https://nas.example.net/sonarr/`. pspsps returns to your search and shows the full destination. Give each instance a distinct name if you use more than one.

| App                                   | Examples                                                      |
| ------------------------------------- | ------------------------------------------------------------- |
| Sonarr, Radarr, Prowlarr              | `sonarr queue`, `radarr calendar`, `prowlarr indexers`        |
| SABnzbd, Seerr, Jellyfin              | `sab history`, `seerr requests`, `jellyfin libraries`         |
| Home Assistant, Portainer, Proxmox VE | `ha automations`, `portainer environments`, `proxmox backups` |
| Nginx Proxy Manager, Calibre-Web      | `nginx certs`, `calibre authors`                              |

Use the server root for Jellyfin, without `/web/index.html`. Some pages require admin access or depend on the app version. pspsps never scans your network or needs API keys.

## Privacy

Opening pspsps lets it read the active tab’s URL and title. The title is used to suggest a name when saving an HTTPS page. The keyboard shortcut uses Chrome’s scripting permission to display the palette in an isolated extension frame on that tab. pspsps has no persistent access to websites. Search runs locally against the bundled catalog and the shortcuts you save. pspsps has no history access, analytics, or sync.

pspsps keeps pins and usage scores on this device. Scores use destination IDs and fade as you choose other pages. pspsps doesn't save search text, timestamps or a list of visited URLs. If you allow pspsps in incognito, those tabs share saved shortcuts, pins and the Amazon default with your regular profile. They neither use nor update the scores.

pspsps uses Chrome’s local extension storage for saved names and URLs, pins, scores, the Amazon default, a storage version and a flag for the first-run examples. pspsps doesn’t encrypt these records. Delete shortcuts in **Saved shortcuts**. If a record can’t be read, it stays on the device and the list shows a warning.

Only explicitly saved servers can use HTTP, which sends traffic without encryption. Prefer HTTPS. Check links for private data before saving them. pspsps blocks some common credential formats but cannot detect every secret.

## Development

From a checkout of this repository, use Node.js 24 and npm.

```sh
npm ci
npm run build
```

Load `dist/` as an unpacked extension. Use `npm run dev` to rebuild on changes, then reload the extension in Chrome. Run `npm run zip` to create `pspsps-chrome.zip`.

See [Contributing](CONTRIBUTING.md) to add a destination or run the checks. Report security issues [privately](SECURITY.md).

## Credits

The interface uses [Nunito](public/fonts/OFL.txt). The lettering in the tagline uses Caveat.

Service icons include artwork from [Simple Icons](https://simpleicons.org/) (CC0 1.0). Brand names and logos belong to their respective owners.

[MIT](LICENSE)
