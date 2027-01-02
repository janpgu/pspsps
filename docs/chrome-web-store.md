# Chrome Web Store updates

GitHub releases and Chrome Web Store updates are separate. To send a [published stable release](../CONTRIBUTING.md#prepare-a-release) to Google, open **Actions → Chrome Web Store → Run workflow** on `main`. Enter a tag such as `v0.9.7` and choose a mode. Drafts and release candidates are ineligible.

| Mode                   | What happens                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Dry run** (default)  | Verify the release, read the live version and generate a listing report. Nothing is uploaded or submitted.                        |
| **Upload only**        | Replace the package in the store draft and stop before review. Edit the listing and finish submission in the Developer Dashboard. |
| **Submit for review**  | Upload the ZIP and request review. After approval, publish manually in the dashboard.                                             |
| **Submit and publish** | Upload the ZIP and request review. Google publishes it automatically after approval.                                              |

## Review the listing

Start with **Dry run**. The Actions summary compares the selected ZIP with the GitHub package matching the live Chrome version. It checks permission changes, shortcut and service counts, the 128 px icon, name and description. Both packages need matching release checksums. The report cannot read store copy, screenshots or privacy disclosures.

If the listing needs work, choose **Upload only**. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), review **Store listing** and **Privacy practices**. Check any advertised counts, screenshots, data use, privacy policy and permission explanations. For `unlimitedStorage`, explain that pspsps uses it to prevent eviction of the local encryption key for saved shortcuts.

Both submission modes upload the selected release again and submit the current draft, including any saved listing changes. Avoid editing the draft during the run. Google validation warnings stop submission. If a run fails after upload, check the package and review status in the dashboard before retrying. Pending reviews and staged releases block new uploads.

## One-time setup

Use a dedicated Google Cloud project and [Workload Identity Federation](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines). The [service account](https://developer.chrome.com/docs/webstore/service-accounts) can manage all items owned by the publisher. Keep this identity pool exclusive to this workflow. No service account key or refresh token is needed.

1. Select the project in [Google Cloud Shell](https://shell.cloud.google.com/) and confirm its ID with `gcloud config get-value project`. Run the following in Bash with permission to enable APIs, create a service account and configure federation.

```bash
project=$(gcloud config get-value project)
number=$(gcloud projects describe "$project" --format='value(projectNumber)')
account="pspsps-store@$project.iam.gserviceaccount.com"
pool="projects/$number/locations/global/workloadIdentityPools/pspsps-store"

gcloud services enable chromewebstore.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
gcloud iam service-accounts create pspsps-store --display-name='pspsps Chrome Web Store'
gcloud iam workload-identity-pools create pspsps-store --location=global

condition="assertion.repository_owner_id == '12204093' &&
  assertion.repository_id == '1509418995' &&
  assertion.job_workflow_ref == 'janpgu/pspsps/.github/workflows/submit-chrome.yml@refs/heads/main' &&
  assertion.workflow_ref == 'janpgu/pspsps/.github/workflows/chrome-web-store.yml@' + assertion.ref &&
  assertion.event_name == 'workflow_dispatch' && assertion.ref == 'refs/heads/main'"

gcloud iam workload-identity-pools providers create-oidc github \
  --location=global --workload-identity-pool=pspsps-store \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping='google.subject=assertion.repository_id' \
  --attribute-condition="$condition"

gcloud iam service-accounts add-iam-policy-binding "$account" \
  --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/$pool/subject/1509418995"

echo "CWS_IDENTITY_PROVIDER=$pool/providers/github"
echo "CWS_SERVICE_ACCOUNT=$account"
```

2. In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole), open **Account** and link the service account email. If a service account is already linked, check its existing uses before making changes. Copy the publisher ID from **Publisher → Settings**.
3. In the repository’s [Actions variables](https://github.com/janpgu/pspsps/settings/variables/actions), add the two values printed above and set `CWS_PUBLISHER_ID` to the publisher ID. The extension ID is already in the submission script.
