$gcloud = "C:\Users\raanj\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd"

$billingId = (& $gcloud billing accounts list --filter="displayName:'GDP Event Credit'" --format="value(name)") -replace '^billingAccounts/', ''
& $gcloud billing projects link roundone-ai-1119 --billing-account=$billingId
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& $gcloud services enable bigquery.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com iam.googleapis.com secretmanager.googleapis.com aiplatform.googleapis.com --project=roundone-ai-1119
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& $gcloud services list --enabled --project=roundone-ai-1119 --format="value(config.name)"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
