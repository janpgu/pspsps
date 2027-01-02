# ![pspsps — Summon your shortcuts.](public/pspsps.webp)

<p align="center">
  <strong>Open pages by name in Chrome.</strong> Try <kbd>Alt</kbd> + <kbd>J</kbd> → <code>gmail rules</code> → <kbd>Enter</kbd> for Gmail’s filters.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/pspsps/iihdpefjbajeenmkgdnaaodkkbcogllk"><strong>Add to Chrome</strong></a> ·
  <a href="https://janpgu.github.io/pspsps/">Try it in your browser</a> ·
  <a href="#explore-shortcuts">Explore shortcuts</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="docs/pspsps.mp4?raw=true">Download demo (39s)</a>
</p>

https://github.com/user-attachments/assets/c9ed4e04-68cc-4a7d-9e18-f2981436211e

## Install in Chrome

[Open pspsps in the Chrome Web Store](https://chromewebstore.google.com/detail/pspsps/iihdpefjbajeenmkgdnaaodkkbcogllk) and choose **Add to Chrome**. Press **Alt+J** (**Control+J** on macOS) to open the palette. On first launch, click an example to preview the destination before opening it.

**Switching from an unpacked copy?** [Export a backup](#back-up-and-restore) first. Disable the unpacked copy, install the store version and restore your backup there. Check your shortcuts before removing the old copy.

<details>
<summary>Install or update manually from GitHub</summary>

1. Download **pspsps-chrome.zip** from [the latest release](https://github.com/janpgu/pspsps/releases/latest) and extract it into a folder you can leave in place.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.

**Updating an unpacked copy?** Extract the ZIP into the same folder, then click **Reload** on the pspsps card at `chrome://extensions`. Chrome can keep running the previous version until you reload it. Removing the extension deletes your saved shortcuts.

</details>

<details>
<summary>Fixing the keyboard shortcut</summary>

If your keys do nothing or open the toolbar popup, go to `chrome://extensions/shortcuts`. Under pspsps, assign them to **Open pspsps in the center of the page**. Clear the same keys from **Activate the extension** if needed.

On Chrome’s New Tab page and other protected pages, pspsps opens a separate window. Its placement depends on your operating system. The toolbar button always opens the compact popup. Chrome 127 and later can also use that popup as a fallback, including on protected incognito tabs.

</details>

## Explore shortcuts

Press **Alt+J**, type `bill` on GitHub or `dra` in Gmail, then press **Enter** to open GitHub Billing or Gmail Drafts. From another site, include the service name or alias, like `gh bil`.

When several sites match equally well, pspsps selects the best match on the current site. Try `wat hi` on YouTube and Netflix to open each site's watch history. If multiple results on the current site tie or a saved link matches just as well, use **↑** or **↓** to choose.

In a GitHub repository, `ci` opens that project’s Actions. Save the repo as `kronk` and `kronk releases` works from any tab.

<p align="center">
  <img src="docs/youtube.webp" width="48%" alt="Dark palette on YouTube with Watch Later selected and a link to all YouTube shortcuts.">
  <img src="docs/project.webp" width="48%" alt="Light palette showing Releases, Actions and other destinations for a repository saved as kronk.">
</p>

Choose **See all** for the current site or click the **compass** to browse [the shortcut directory](https://janpgu.github.io/pspsps/#shortcuts). In Explore, search by task or filter by category. Pick a service to see what to type, pin a favorite or open a page in a new tab.

You can type just the first few letters of each word. Try `gm dra` for Gmail Drafts or `spot lib` for Spotify Library. Select either example in the website directory to preview the result.

Explore lists aliases under each service name. You can use any of them in place of the full name, so `gh billing` and `git billing` both open GitHub Billing. Select an alias in the website directory to preview a command.

The title tells you which page opens. The command underneath shows what to type. For example, `spotify cancel` opens **Manage Premium**, where you can review your plan. You can also search for `spotify manage premium`.

![Explore with a search field, category filters and popular services including YouTube, Spotify, GitHub, Gmail, Amazon and Netflix.](docs/explore.webp)

**Wrong destination?** Find the shortcut in Explore and click the flag beside it. Review the draft on GitHub before posting. Leave out private URLs and account details.

### Try these from any tab

| Type                                                     | Open                                                             |
| -------------------------------------------------------- | ---------------------------------------------------------------- |
| `chrome extensions`, `chrome settings`, `chrome history` | Chrome’s built-in pages                                          |
| `claude usage`, `chatgpt images`                         | Claude limits or your ChatGPT images                             |
| `teams join`, `figma templates`                          | Join a Teams meeting by ID or browse Figma templates             |
| `jira dashboards`, `jira issues`                         | Dashboards or issue search on your saved Jira site               |
| `gh profile`                                             | Your GitHub profile after a one-time setup                       |
| `gh stars`, `gh ssh`, `gh tokens`                        | GitHub stars, SSH keys or access tokens                          |
| `hetzner invoices`, `do droplets`, `aruba pec`           | Hetzner invoices, DigitalOcean Droplets or Aruba certified email |
| `cf workers`, `aws s3`, `gcp billing`                    | Cloudflare Workers, S3 buckets or Google Cloud billing           |
| `drive shared`, `gcal week`, `todoist today`             | Shared files, this week’s calendar or today’s tasks              |
| `steam orders`, `twitch drops`                           | Steam purchases or Twitch Drops                                  |
| `gmail rules`                                            | Gmail filters and blocked addresses                              |
| `yt subscriptions`, `watch later`                        | YouTube subscriptions or Watch Later                             |
| `spotify cancel`, `youtube cancel`                       | Subscription management                                          |
| `amazon de orders`, `amazon.it returns`                  | Orders in Germany or returns in Italy                            |
| `google devices`, `linkedin messages`                    | Google devices or your LinkedIn inbox                            |
| `galaxus returns`, `digitec orders`                      | Returns or order history                                         |
| `twitter bookmarks`, `reddit saved`                      | Bookmarked posts or saved Reddit posts                           |

**Inside a GitHub repository**, try `issues`, `webhooks`, `secrets`, `deployments` or `dependabot`. Add a saved project name to use the same commands anywhere. For example, `kronk wiki` targets Kronk’s wiki. Some pages depend on repository settings or your role.

### Start a task

`gh tokens` lists your tokens. `gh new token` opens GitHub’s form for a fine-grained token. You choose the repositories and permissions on GitHub.

| Type                                     | What opens                              |
| ---------------------------------------- | --------------------------------------- |
| `new issue`, `new release`, `add secret` | Forms for the current GitHub repository |
| `gmail compose`, `gcal new event`        | A blank email or calendar event         |
| `do new droplet`, `azure new vm`         | Server setup in your cloud account      |
| `ha new automation`, `kuma add monitor`  | Editors on your saved servers           |

Some sites create a file as soon as the page opens. For example, `sheets new` creates a blank spreadsheet. Type the full command or select the result yourself. Pressing Enter after just `sheets` won’t create a file.

Use **↑** and **↓** to select a result. **Enter** opens it in the current tab. **Ctrl+Enter** (**⌘+Enter** on macOS) opens a new tab. Press **Esc** to go back or close the palette.

<details>
<summary>Accounts, Amazon stores and cancellations</summary>

- **Gmail** uses the mailbox number in the current Gmail URL when available. Otherwise it opens mailbox zero. Check the account before making changes.
- **Amazon** uses the country you type, then the current Amazon store, then your saved default. With none of those, you’ll see country choices. Use **Saved shortcuts → Amazon default** to set a preference. With Germany selected, `ama` opens the storefront and `ama ord` opens Orders.
- **Hosting** groups cloud consoles and hosting providers in Explore. Links use the account, team or project selected by the provider. Check the selection before making changes.
- **Cancellation** shortcuts open a plan page or instructions. You finish cancellation on the provider’s site. If you subscribed through a third party, manage the subscription there. `ha cancel` opens Nabu Casa, `proxmox cancel` opens the Proxmox Shop and `portainer cancel` opens the vendor’s contact options.

</details>

### Save your own shortcuts

**Save a page.** Select **+** on an HTTPS page. The title and URL are filled in for you. Give it a short name and press **Save**. You can also save a GitHub repository or server. The bookmark button opens **Saved shortcuts** to edit or delete them.

**Name or hide a service.** Open **Saved shortcuts → Aliases & hidden services**. Choose Hetzner, enter `cloud`, then try `cloud invoices`. You can also give Jellyfin the alias `tv`. Select **Hide** to remove a service from suggestions, search and Explore. **Show** brings it back with its pins and server settings intact.

**Open your GitHub profile.** Type `gh profile`, press **Enter** and save your username. The next time you type `gh profile` or `gh me`, pspsps shows your public profile URL, even inside someone else’s repository. You can change or forget the username in **Saved shortcuts**.

**Pin a favorite.** Click the pin beside a result or press **Alt+P** (**Option+P** on macOS). Pinning `ci` follows the current repository. Pinning `kronk ci` always opens Actions for that project. Amazon pins keep the selected store.

**Connect Jira.** Type `jira issues` and press **Enter**. Save your Jira site address, for example `https://your-team.atlassian.net/`. You can then type `jira filters` or `jira dashboards` from any tab.

**Connect a server.** Type `sonarr queue`, press **Enter** and save the app’s base URL, including its port or path prefix. For example, use `https://nas.example.net/sonarr/`. pspsps returns to your search with the full destination.

<details>
<summary>Self-hosted apps and example shortcuts</summary>

| App                                   | Examples                                                      |
| ------------------------------------- | ------------------------------------------------------------- |
| Sonarr, Radarr, Prowlarr              | `sonarr queue`, `radarr calendar`, `prowlarr indexers`        |
| SABnzbd, Seerr, Jellyfin              | `sab history`, `seerr requests`, `jellyfin libraries`         |
| Home Assistant, Portainer, Proxmox VE | `ha automations`, `portainer environments`, `proxmox backups` |
| Lidarr, Bazarr, qBittorrent           | `lidarr queue`, `bazarr wanted movies`, `qbit`                |
| Immich, Synology DSM                  | `immich albums`, `dsm`                                        |
| Grafana, Uptime Kuma                  | `grafana alerts`, `kuma status`                               |
| Nginx Proxy Manager, Calibre-Web      | `nginx certs`, `calibre authors`                              |

Give each instance a distinct name if you use more than one. If you have Nginx Proxy Manager configured, use `nginx` for the server and `npmjs` for the package registry. qBittorrent and Synology DSM open their main interfaces. Use the server root for Jellyfin, without `/web/index.html`. Some pages require admin access or depend on the app version. pspsps never scans your network or needs API keys.

</details>

## Back up and restore

In a regular window, open **Saved shortcuts → Back up & restore**. Choose **Export backup** to save your shortcuts, servers, pins, GitHub username, Amazon store, service aliases, hidden services and suggestion preference. Usage scores are optional and off by default. Learned search choices stay on this device.

In version 0.9.2 and later, choose and confirm a passphrase of at least 12 characters to download an encrypted `.pspsps` file. Store the passphrase separately. **A forgotten passphrase cannot be recovered.** If the original installation still works, you can export again with a new passphrase.

Select **Choose backup**, unlock the file and review the addresses, pins and preferences before importing. Older JSON backups (up to 5 MB) still work. Those files remain unencrypted, so keep them private. pspsps checks the file locally and never visits the imported pages during review.

- **Merge** keeps local choices and adds new shortcuts and pins. Matching shortcuts share a single entry. If a name or ID points somewhere else, pspsps keeps the local shortcut and skips the conflicting entry and its pins.
- **Replace** overwrites saved data after confirmation. It clears old usage scores. To restore scores from the file, select **Import usage scores**.

### If pspsps can’t open your saved shortcuts

In 0.9.3 and later, built-in shortcuts still work while your saved data is unreadable. Open pspsps in a regular Chrome window and choose **Recover shortcuts**. If you have a backup, select **Choose backup**, unlock it, review the contents and confirm **Replace data**. This replaces the whole library, so changes since that backup will be lost.

If you might have a working copy of the original Chrome profile, keep it. The saved shortcuts need the key from that profile. **Reset saved data** lets you start over without a backup. Confirming **Erase saved data** permanently removes the unreadable library from this profile.

## Privacy

If you save a repository as `kronk`, typing `kronk releases` looks up the address in your saved shortcuts. pspsps contacts GitHub only when you open the result. The extension never reads your browsing history or sends searches to a server. See the [privacy policy](PRIVACY.md).

Opening the palette lets pspsps read the active tab’s URL and title to find relevant shortcuts and suggest a name when saving a page. The keyboard shortcut uses Chrome’s scripting permission to display the palette in an isolated extension frame. pspsps has no persistent access to websites.

<details>
<summary>Local storage, suggestions and incognito tabs</summary>

With the search field empty, pspsps shows pins first, then pages for the current site and pages you use often. When two public destinations match the same prefix equally well, repeated choices can break the tie. For example, choose Netflix twice for `net` and it can become the first choice next time. Exact matches, private links, repository context and Amazon store choices take precedence. Private shortcuts appear on unrelated tabs only when pinned or searched for.

Scores fade as you make new choices. pspsps remembers destination IDs and, for tied prefixes, the matching term number and prefix length. It doesn’t store raw queries, timestamps or a list of visited URLs. In **Saved shortcuts**, use **Reset usage** to start fresh. Turning off **Suggest frequent pages** clears the scores and stops learning. Both actions keep your pins.

If you allow pspsps in incognito, those tabs share saved shortcuts, pins, GitHub username and the Amazon default with your regular profile. They neither use nor update the scores.

Chrome’s local extension storage holds saved names and URLs, aliases, hidden services, pins, scores, the GitHub username, the Amazon default, a storage version and a flag for the first-run examples. Starting with 0.9.2, pspsps encrypts the data automatically with a key stored separately in the same browser profile. In 0.9.3 and later, pspsps requests `unlimitedStorage` to keep Chrome from evicting the key when storage is tight. Export a backup before moving profiles, uninstalling or switching from an unpacked installation to the Chrome Web Store version. Delete shortcuts in **Saved shortcuts**. If a record can’t be read, it stays on the device and the list shows a warning.

</details>

Only explicitly saved servers can use HTTP, which sends traffic without encryption. Prefer HTTPS. Check links for private data before saving them. pspsps blocks some common credential formats but cannot detect every secret.

## Development

From a checkout of this repository, use Node.js 24 and npm.

```sh
npm ci
npm run build
```

Load `dist/` as an unpacked extension. Use `npm run dev` to rebuild on changes, then reload the extension in Chrome. Run `npm run zip` to create `pspsps-chrome.zip` and an identical versioned ZIP. Use `RC_NUMBER=1 npm run zip` to build only a versioned [release candidate](CONTRIBUTING.md#prepare-a-release) for testing.

See [Contributing](CONTRIBUTING.md) to add a destination or run the checks. Report security issues [privately](SECURITY.md).

## Credits

The extension includes third-party license notices in `THIRD-PARTY-NOTICES.md`. The interface uses [Nunito](public/fonts/OFL.txt). The lettering in the tagline uses Caveat.

Service icons include artwork from [Simple Icons](https://simpleicons.org/) (CC0 1.0). Brand names and logos belong to their respective owners.

[MIT](LICENSE)
