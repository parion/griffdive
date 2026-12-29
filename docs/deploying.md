# Deploying Griffdive

How to release, verify, roll back, restore and set up Griffdive. It is written for a maintainer with
access to the GitHub repository and the Fly.io account. The reasons behind the setup, and the
metrics reference, are in [`docs/agents/deployment.md`](./agents/deployment.md).

- [Environments](#environments)
- [Ship a release](#ship-a-release)
- [Verify a deploy](#verify-a-deploy)
- [Roll back](#roll-back)
- [Back up and restore](#back-up-and-restore)
- [Set up from scratch](#set-up-from-scratch)
- [Configuration](#configuration)
- [Run it without Fly](#run-it-without-fly)
- [Troubleshooting](#troubleshooting)

Commands use `fly`, the [Fly CLI](https://docs.fly.io/flyctl/), and `gh`, the GitHub CLI. Run them
from the repository root.

> **Region closure:** `fly.toml` and `fly.staging.toml` still name `ams` (Amsterdam). Fly
> [plans to close it in 2027](https://docs.fly.io/reference/regions) and move workloads to `fra`
> (Frankfurt), and `ams` already refused new machines for our review apps. Use `fra` for anything
> new.

## Environments

| | Review app | Staging | Production |
| --- | --- | --- | --- |
| URL | `pr-<n>-parion-griffdive.fly.dev` | `griffdive-staging.fly.dev` | `griffdive.com`, `griffdive.fly.dev`, `tiers.griffdive.com` |
| Deploys when | A pull request opens or gets a push (not from forks) | A push to `main` passes CI and E2E | You run the CI/CD workflow from `main` and approve it |
| Config | `fly.review.toml` | `fly.staging.toml` | `fly.toml` |
| Data | None kept; lost when the machine is replaced | `griffdive_staging_data` volume | `griffdive_data` volume |
| Access | Public | Password (`STAGING_AUTH`) | Public |
| When idle | Stops, wakes on request | Stops, wakes on request | Always on |

A review app is destroyed when its pull request closes. The feedback board is a separate service
with [its own guide](../deploy/fider/README.md).

## Ship a release

Merging never deploys to production. A release ships everything on `main` at once.

1. **Check staging.** Confirm the latest `main` run deployed, then try the changes at
   <https://griffdive-staging.fly.dev>.

   ```sh
   gh run list -R parion/griffdive --workflow ci.yml --branch main --limit 5
   ```

2. **Take a snapshot** if the release changes how rooms are stored. See
   [Back up and restore](#back-up-and-restore).
3. **Start the release** from GitHub (Actions → CI/CD → Run workflow → `main`) or the terminal:

   ```sh
   gh workflow run ci.yml -R parion/griffdive --ref main
   ```

4. **Don't merge until the checks finish.** A push to `main` cancels CI and E2E checks still running
   there, including the release's.
5. **Approve it.** When the checks pass, the run shows *Waiting*. Open it, choose *Review
   deployments*, select `production` and approve. Don't start a second release while one is
   deploying: it cancels the first.
6. **[Verify the deploy](#verify-a-deploy).** The workflow only checks that the home page answers.

**What divers see:** production is one machine, so the old one stops before the new one starts.
Divers in a room get a "quick restart" banner and reconnect automatically for about three minutes.
Rooms are on the volume, so progress is kept.

## Verify a deploy

```sh
curl -fsS -o /dev/null -w '%{http_code}\n' https://griffdive.com/   # 200
fly status --app griffdive                                          # one started machine
fly logs --app griffdive                                            # no repeating errors
```

Then check what the workflow doesn't:

1. Start a dive on <https://griffdive.com>.
2. Join it from a second browser or a phone. Both should show two divers online, which proves room
   storage and WebSockets work.
3. Reload one of them. It should return to the same seat.
4. In [Grafana](https://fly-metrics.net), confirm there is one orange restart marker at the deploy
   time and that *online players* recovers.

On staging, use `--app griffdive-staging` and pass the password to curl with `-u 'user:password'`.

## Roll back

A failed smoke check does not undo a deploy. The new version is already live.

### Normal: revert and release

Use this when production is usable. It keeps `main` and production the same.

1. Revert the change in a pull request and merge it. For a merge commit:
   `git revert -m 1 <merge-sha>`.
2. Check staging, then [ship a release](#ship-a-release).

### Emergency: redeploy the previous image

Use this when production is broken and can't wait for CI.

1. [Take a snapshot](#back-up-and-restore). An older version may not read rooms saved by a newer
   one.
2. Find the last good image:

   ```sh
   fly releases --app griffdive --image
   ```

3. Check out the commit that image was built from, so its `fly.toml` matches, then deploy it:

   ```sh
   git switch --detach <good-sha>
   fly deploy --app griffdive --image registry.fly.io/griffdive:<tag>
   git switch -
   ```

4. [Verify the deploy](#verify-a-deploy).
5. Revert the bad change on `main` before the next release, or that release ships it again. This
   route also skips GitHub, so its deployment history and the in-app changelog won't show it.

## Back up and restore

The volume holds rooms, saved dives and the feedback inbox. Fly
[takes a snapshot every day and keeps it for 5 days](https://docs.fly.io/volumes/snapshots) by
default.

### Take a snapshot

```sh
fly volumes list --app griffdive
fly volumes snapshots create <volume-id> --app griffdive
fly volumes snapshots list <volume-id> --app griffdive
```

The create command returns when the snapshot is scheduled. Wait until the list shows it as finished.

To keep a copy of the feedback inbox outside Fly:

```sh
fly ssh console --app griffdive -C 'cat /app/.data/feedback/inbox' > inbox.json
```

It can contain contact details, so don't commit it.

### Restore a snapshot

> **Not yet rehearsed.** These steps follow Fly's documentation but have not been run on Griffdive.
> Try them on `griffdive-staging` first.

Restoring discards everything saved after the snapshot and takes the app offline for a few minutes.

1. Note the machine ID, volume ID and volume size:

   ```sh
   fly machine list --app griffdive
   fly volumes list --app griffdive
   ```

2. Create a volume from the snapshot, at least as large as the original:

   ```sh
   fly volumes create griffdive_data --app griffdive --region fra \
     --snapshot-id <snapshot-id> --size 1
   ```

3. Stop the old machine, then clone it onto the new volume:

   ```sh
   fly machine stop <old-machine-id> --app griffdive
   fly machine clone <old-machine-id> --app griffdive --region fra \
     --attach-volume <new-volume-id>:/app/.data
   ```

   Traffic can wake the old machine, so go straight to the next step once the clone is running.

4. Destroy the old machine. Its volume stays, so the old data is still recoverable:

   ```sh
   fly machine destroy <old-machine-id> --app griffdive
   ```

5. Confirm `fly status --app griffdive` shows exactly one machine, then
   [verify the deploy](#verify-a-deploy).
6. If the region changed, set `primary_region` in `fly.toml` to match before the next release.
7. Once you are sure, delete the old volume with `fly volumes destroy <old-volume-id>`. This is
   permanent.

## Set up from scratch

For a new Fly account, or a fork under your own names. Skip anything that already exists.

### 1. Choose names and region

App names are global on Fly. For a fork, replace `griffdive` and `griffdive-staging` in `fly.toml`,
`fly.staging.toml`, `.github/workflows/ci.yml` and the commands below. Keep the `-staging` suffix:
the app uses it to decide where the `/kit` design sheet is served.

Set `primary_region = 'fra'` in both Fly configs. Volumes and machines must share a region.

### 2. Create the apps and volumes

```sh
fly auth login
fly apps create griffdive
fly apps create griffdive-staging
fly volumes create griffdive_data --app griffdive --region fra --size 1
fly volumes create griffdive_staging_data --app griffdive-staging --region fra --size 1
```

Fly warns that a single volume has no redundancy. That is expected: the app must run on one machine.

### 3. Create the GitHub environments

In Settings → Environments, create:

- `production`, with yourself as a **required reviewer**. Without one, releases deploy unapproved.
- `staging` and `review`, with no reviewers.

### 4. Add the deploy tokens

Each command prompts for the value, so the token stays out of your shell history.

```sh
fly tokens create deploy --app griffdive            # → FLY_API_TOKEN
gh secret set FLY_API_TOKEN -R parion/griffdive

fly tokens create deploy --app griffdive-staging    # → FLY_STAGING_TOKEN
gh secret set FLY_STAGING_TOKEN -R parion/griffdive

fly tokens create org --org personal                # → FLY_REVIEW_TOKEN
gh secret set FLY_REVIEW_TOKEN -R parion/griffdive
```

The review token covers the whole organization because review apps are created on demand. If yours
isn't `personal`, change `org` in `.github/workflows/preview.yml` too. Tokens last 20 years unless
you pass `--expiry`.

### 5. Set the staging password

Set it in GitHub first, because the deploy's smoke check sends it. Use the same `user:password`
value in both places:

```sh
gh secret set STAGING_AUTH --env staging -R parion/griffdive
fly secrets set STAGING_AUTH='user:password' --app griffdive-staging
```

Run both again to change the password. Never set it on production: it would lock everyone out.

### 6. Deploy

Push to `main` to deploy staging, then [ship a release](#ship-a-release). To deploy a first version
by hand instead:

```sh
fly deploy --config fly.staging.toml --ha=false
fly deploy --ha=false
```

`--ha=false` stops Fly from creating a second machine.

### 7. Add the domains

```sh
fly certs add griffdive.com --app griffdive
fly certs setup griffdive.com --app griffdive        # prints the DNS records to add
fly certs check griffdive.com --app griffdive        # after DNS updates
```

Repeat for `tiers.griffdive.com`. It is the same app: any `tiers.` hostname opens the standalone
Tier Maker. A fork should also replace the `https://griffdive.com` link-preview URLs in
`nuxt.config.ts`.

### 8. Import the dashboard

In [Grafana](https://fly-metrics.net), choose Dashboards → Import and upload
`grafana/griffdive-overview.json`. Import it again whenever that file changes.

## Configuration

Nothing here is required for the app to start. Plain settings go in `[env]` in the matching Fly
config and ship with the next deploy. Secrets go in `fly secrets set`, which restarts the machine.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST`, `PORT` | `0.0.0.0`, `8080` in the image | Listen address. `PORT` must match `internal_port` |
| `METRICS_PORT` | `9091` | Prometheus endpoint. Must match `[metrics]`, and must not be public |
| `NUXT_PUBLIC_FEEDBACK_BOARD_URL` | Empty | Feedback board link; empty hides it. Visible to browsers |
| `NUXT_GITHUB_TOKEN` | Empty | **Secret.** Read-only token that raises GitHub's limit for the in-app changelog from 60 to 5,000 requests an hour |
| `STAGING_AUTH` | Empty | **Secret, staging only.** `user:password` that locks the whole site |
| `GRIFFDIVE_DISABLE_MO_API` | Off | `1` stops live Major Order requests; divers pick a front by hand |
| `GRIFFDIVE_MO_CONTACT` | A GitHub URL for another project | Contact URL sent to the Major Order API. Set it to this repository's URL |
| `ROOM_CREATE_LIMIT` | `10` | Rooms one address can create per minute |
| `ROOM_JOIN_LIMIT` | `20` | Room joins per address per minute |
| `FEEDBACK_LIMIT` | `8` | Feedback notes per address per 10 minutes |

Fly sets `FLY_APP_NAME`, `FLY_IMAGE_REF` and `FLY_MACHINE_VERSION` itself.

These GitHub Actions secrets are used by the workflows:

| Secret | Stored on | Used by |
| --- | --- | --- |
| `FLY_API_TOKEN` | Repository | Production deploy |
| `FLY_STAGING_TOKEN` | Repository | Staging deploy |
| `FLY_REVIEW_TOKEN` | Repository | Review apps |
| `STAGING_AUTH` | `staging` environment | Staging smoke check |

## Run it without Fly

### With Docker

```sh
docker build -t griffdive .
docker run -d --name griffdive --restart unless-stopped \
  -p 127.0.0.1:8080:8080 -v griffdive_data:/app/.data griffdive
```

Put an HTTPS reverse proxy in front of port 8080, and check four things:

- **One container only.** Live connections are held in memory, so a second one splits squads.
- **WebSockets pass through** on `/ws`, with an idle timeout above 25 seconds. That is how often
  the app sends a heartbeat.
- **The proxy sets `Fly-Client-IP`** to the visitor's address, overwriting any value the visitor
  sent. The app reads no other proxy header, so without it all visitors share one rate limit.
- **Port 9091 stays private.** It serves metrics without a password.

### With Node

This needs Node 24 and pnpm. Data is written to `.data` in the directory you start it from.

```sh
pnpm install --frozen-lockfile
pnpm build
HOST=127.0.0.1 PORT=8080 node .output/server/index.mjs
```

### Static, solo play only

> **Known problem:** plain `pnpm generate` currently fails. It tries to render `/kit`, which the
> server blocks outside staging. Once past that, it finishes but doesn't exit, because the metrics
> server keeps running.

Until that is fixed, this works:

```sh
FLY_APP_NAME=local-staging pnpm generate
```

Wait for "`nuxt generate` is complete", then press Ctrl+C. The site is in `.output/public`, ready
for any static host, and includes the `/kit` design sheet.

There is no server, so rooms, the feedback form and the changelog don't work. Configure the host to
serve `200.html` for unknown paths.

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| Release checks show *Cancelled* | Something was pushed to `main` while they ran. Start the release again |
| Release stays on *Waiting* | It needs approval from the `production` reviewer |
| Smoke check fails | The new version is already live. Read `fly logs --app griffdive`, then fix it or [roll back](#roll-back) |
| Staging smoke check returns 401 | `STAGING_AUTH` differs between GitHub and Fly. Set both again |
| Deploy can't find a volume, or can't place a machine | The volume must exist in the machine's region, and `ams` may refuse new machines. Compare `fly volumes list` with `primary_region` |
| Squad members can't see each other, or rooms go missing | There may be two machines. Check `fly status`. Compare `fly volumes list`, keep the machine whose volume has the data and destroy the other |
| Everything resets after a deploy | `/app/.data` isn't on a volume. Check `[[mounts]]`. This is normal on review apps |
| Divers get "Too many dives started" | One address passed `ROOM_CREATE_LIMIT`. Without Fly, check that the proxy sets `Fly-Client-IP` |
| "The servers are full" | The stored room limit was reached. Check for abuse using the signals in [`deployment.md`](./agents/deployment.md) |
| Changelog shows an error | GitHub's rate limit was reached, or GitHub is unreachable. For the limit, set `NUXT_GITHUB_TOKEN` |
| No staging metrics | Staging is asleep. Open it, then wait for the next 15-second scrape |
