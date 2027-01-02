# Chrome Web Store updates

Publishing a stable [GitHub release](../CONTRIBUTING.md#prepare-a-release) submits its versioned ZIP to Google for review. Google publishes it automatically after approval. Publish the release from GitHub’s UI. Events created by the workflow’s own `GITHUB_TOKEN` do not start a second workflow.

The workflow checks that the tag is on `main`, verifies the ZIP against `SHA256SUMS` and checks the manifest name and version. It stops before uploading if the version is already live, another review is pending or a release is staged. Avoid editing the store draft during a run. Google submits the current draft, including pending listing changes.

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
  ((assertion.event_name == 'release' && assertion.ref.startsWith('refs/tags/v')) ||
   (assertion.event_name == 'workflow_dispatch' && assertion.ref == 'refs/heads/main'))"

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

## Verify access or submit an existing release

Open **Actions → Chrome Web Store → Run workflow** on `main`. Enter a published stable tag such as `v0.9.6`. Leave the verification option checked to validate the release and read the store status without uploading. To submit, run it again with the option unchecked.

Check the run log for `PENDING_REVIEW` or `PUBLISHED`. If Google reports a warning or an upload times out, inspect the package and review status in the Developer Dashboard before retrying. Complete any required privacy disclosures there. For `unlimitedStorage`, explain that pspsps uses it to prevent eviction of the local encryption key for saved shortcuts. If the correct ZIP is already in the draft, you can finish submission in the dashboard.
