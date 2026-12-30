# pspsps privacy policy

You can use pspsps without creating an account. The extension searches on your device and keeps your shortcuts in your Chrome profile. It doesn’t sync your library, show ads, collect analytics or send data to the maintainer.

pspsps uses data from Chrome APIs only to find, save and open shortcuts and personalize suggestions. Its use and transfer of this information comply with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies#protecting_user_privacy), including the [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use). pspsps does not sell your data or use it for advertising.

## When you open pspsps

Chrome gives pspsps temporary access to the active tab. The extension uses the tab URL to resolve shortcuts such as the current repository’s Actions page, and the URL and title to fill in the form for saving a link. It doesn’t read your browsing history.

On supported pages, pspsps displays the palette in a separate extension frame. Closing it clears the interface and search text. The empty frame can stay in the same tab for up to 20 seconds to speed up reopening. Each opening requires a new browser invocation.

Searches run against the catalog included with the extension and your saved shortcuts. Opening a result takes you to the displayed address. That site receives a normal browser visit, which may include cookies and other information handled under its own privacy policy. pspsps never signs in or cancels a subscription for you.

If you click the flag beside a built-in shortcut, GitHub opens an issue form with the service and shortcut names from the public catalog. The link leaves out your search, the current tab and your saved addresses. You decide what to submit. Published reports are public.

## What stays on your device

Chrome’s local extension storage holds your saved shortcut names and addresses, server settings, GitHub username, Amazon store, pins, aliases, hidden services and preferences. It also stores the data format version and whether you’ve seen the introductory examples.

Starting with version 0.9.2, pspsps encrypts these records and suggestion scores with AES-256-GCM. It replaces older plaintext records on update or when you next open the extension. The storage format version stays readable. A separate, non-exportable key in the extension’s IndexedDB lets pspsps unlock the data in your browser profile. Someone with access to your profile could still use the extension to view your shortcuts. Losing the key can make saved data inaccessible.

From version 0.9.3, pspsps requests Chrome’s `unlimitedStorage` permission to prevent automatic eviction of the encryption key. If the key is lost or the data is damaged, you can still open built-in shortcuts. Recovery runs in a regular extension tab. You can replace the unreadable library with a backup or erase it after confirmation. Neither option recovers changes made since your last backup.

**Suggest frequent pages** uses local scores to remember destinations and repeated choices between matching public shortcuts. Scores contain destination IDs and may include a catalog term number and prefix length. Someone with access to the scores and catalog could infer a prefix. pspsps does not store raw queries, timestamps or a browsing log.

If you enable the extension in incognito, saved settings and shortcuts are shared with regular windows. Incognito searches neither use nor update the scores.

## Your controls

- Edit or delete shortcuts, clear aliases and show hidden services in **Saved shortcuts**.
- **Reset usage** clears both kinds of scores. Turning off **Suggest frequent pages** clears them and stops learning.
- Backups can contain private addresses and usernames. Frequent page scores are optional. Learned prefix choices are excluded. Imports are reviewed locally.
- Since version 0.9.2, exports use a separate AES-256-GCM key derived from your passphrase with PBKDF2. pspsps does not save the passphrase and cannot recover it. Older JSON backups remain unencrypted until you replace them. Importing a file leaves the original unchanged.
- Uninstalling the extension removes its local storage. Delete any exported files separately.

Keep sensitive data out of shortcuts and backups. Only save HTTP servers if you accept that traffic to them is unencrypted.
