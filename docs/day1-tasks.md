# Day 1 tasks (Thu, Dec 17)

**Goal for tonight:** the backend is live on AWS, the claim race passes, and every page exists on mock data.
**The contract is frozen:** [`docs/api.md`](api.md). If you need a change, ask GK first.
**Setup:** [`docs/setup.md`](setup.md).

| Time (IST) | Checkpoint |
|---|---|
| 2:30 pm | Everyone has the repo running on their laptop (backend: Part 1, frontend: Part 2) |
| 5:00 pm | `/health` and `/me` answer on AWS |
| 8:00 pm | All frontend pages show mock data |
| 10:30 pm | Claim race passes locally; frontend talks to the local backend with `VITE_USE_MOCKS=false` |

## Rules for everyone

1. Work on a branch: `feat/<area>-<thing>` (e.g. `feat/web-volunteer-board`). Open a PR to `main`. GK reviews.
2. Small PRs, at least one in the afternoon and one at night. Never push straight to `main`.
3. Frontend calls the API **only** through `src/services/index.js`. No `fetch` or `axios` in pages.
4. Don't add a package without asking in the group.
5. Using an LLM? Give it `docs/api.md`, `frontend/src/services/index.js` and `frontend/src/mocks/data.js`, say which page you are building, and tell it: "use only these services, handle these error codes, no new packages". Then run it and click every button before you open the PR.

---

## GK: data, transactions, the race

| # | Task | Done when |
|---|---|---|
| 1 | Push the repo, share the GitHub link and `docs/` in the group | Everyone can clone |
| 2 | Run `docs/setup.md` Part 1 on your laptop: tables create and the seed loads | `GET /board` as `vol_1` returns suggestions |
| 3 | `claim` in `backend/src/services/stock.service.js` (steps are written above the function) | A claim moves stock from available to reserved and writes a ledger row |
| 4 | `cancelClaim` | Stock goes back, need gets its room back |
| 5 | `scripts/race.js`: 20 volunteers claim the same bundle at once | Never more claimed than free; losers get `STOCK_SHORT`/`NEED_FULL`; `GET /integrity` is ok |
| 6 | Review PRs from the team | |

## Backend engineer: AWS, auth, deploy

You have not used AWS before: `docs/setup.md` Parts 3 and 4 are written step by step for you.

| # | Task | Done when |
|---|---|---|
| 1 | `docs/setup.md` Part 1 on your laptop | Local `/health` and `/board` work |
| 2 | Part 3.1 to 3.3: region, budget alarm, IAM user, AWS CLI | `aws sts get-caller-identity` works |
| 3 | Part 3.4: verify the team's emails in SES | Everyone clicked the link |
| 4 | Part 3.5: first `npm run deploy` | `curl <url>/health` works; outputs posted in the group |
| 5 | Part 3.6: test users for all three roles from the CLI | `GET /me` on AWS returns each user with the right role |
| 6 | Part 4.1: GitHub secrets, push to `main` deploys | Actions tab green |
| 7 | Part 4.2: Amplify Hosting for `frontend/` | The placeholder page opens on the amplifyapp.com URL |
| 8 | If time: read `services/board.service.js` and `test/board.test.js`; you own matching and the seed data from tomorrow | |

## Frontend A: sign-up and the volunteer side

Run with `VITE_USE_MOCKS=true` and `VITE_DEV_USER=vol_1:volunteer` (Part 2 of setup).

### 1. Sign up / log in page (`/login`)

- **Sign up form:** name, email, password, **role picker** (Volunteer / Shelter / Collection point).
- **Log in form:** email, password.
- Today: build the UI and validation only. Tomorrow, once Cognito exists, wire it to `signUp`, `confirmSignUp` and `signIn` from `aws-amplify/auth` (the role is sent as `custom:role`).
- After login, go to `/volunteer`, `/shelter` or `/provider` by role (`meService.get().role`).
- **First time a shelter or provider logs in** with no pin: ask them to drop a pin on the map, then `meService.update({ lat, lng })`.

### 2. Volunteer board (`/volunteer`)

| | |
|---|---|
| **Input** | `boardService.get({ lat, lng })` with the browser location (`navigator.geolocation.getCurrentPosition`). If location is denied, call it without `lat/lng`. Refresh every 5 s |
| **Output** | `suggestions[]`. One card each |
| **Card shows** | `need.urgency` badge (URGENT red, HIGH orange, LOW grey), item (`need.category` + `need.itemType`, e.g. "adult blankets"), "up to `maxQty`", `tripKm` km trip, `toDonorKm` km to pickup (hide if null), `etaMin` min |
| **Action** | Quantity stepper from 1 to `maxQty`, then **Claim**: `claimService.create({ bundleId: s.bundle.bundleId, needId: s.need.needId, qty })` |
| **Errors** | `STOCK_SHORT`: "Only `errors[0].availableNow` left, claim that many?" (one tap retries with that qty). `NEED_FULL`: "This shelter is covered" and refresh. `CLAIM_LIMIT`: "Finish an active pickup first" |
| **Also** | Send `meService.sendLocation(lat, lng)` when the page opens and every 2 min |

### 3. My trips (on `/volunteer`, a tab or a panel)

| | |
|---|---|
| **Input** | `claimService.mine()`, refresh every 5 s |
| **Active claim card** (`CLAIMED`) | Countdown to `claimExpiresAt` (mm:ss). Buttons: **Cancel** (`claimService.cancel(id)`), **Picked up** opens a count box defaulting to `qty`, then `claimService.pickup(id, counted)` |
| **On the road** (`PICKED_UP`) | Code box (4 digits) and **Delivered**: `claimService.deliver(id, code)`. `WRONG_CODE`: "Wrong code, `errors[0].attemptsLeft` tries left". `CODE_LOCKED`: "Ask the shelter to confirm". While here, send `meService.sendLocation` every 15 s |
| **Need changed** (`pendingChange` not null) | Prompt: "The shelter now needs fewer. Drop `dropHere` here." If `suggestedNeedId`: **Reroute `surplus`** button, `claimService.resolve(id, { choice: "reroute", targetNeedId: suggestedNeedId })`. Always: **Return `surplus`** button, `claimService.resolve(id, { choice: "return" })` |
| **Past** | `DELIVERED`, `CANCELLED`, `EXPIRED`, `RETURNED` in a grey list |
| **Any** | `CLAIM_NOT_ACTIVE`: refresh the list |

**Try it in mocks:** `clm_1` is `CLAIMED` (countdown, pickup). As `vol_2`, `clm_2` is on the road; switch to `shel_1:shelter`, lower `ned_1` to 14, switch back to `vol_2` to see the reroute prompt. The right code for `ned_1` is `4821`, for `ned_2` it's `1357`.

## Frontend B: shelter, provider, map, bell

Run with `VITE_USE_MOCKS=true`; switch `VITE_DEV_USER` between `shel_1:shelter` and `prov_1:provider`.

### 1. Map component (`components/map/MapView.jsx`), used by every page

| | |
|---|---|
| **Props** | `points = [{ id, lat, lng, kind, label }]`, `kind` is `provider`, `shelter` or `volunteer`; optional `center` |
| **Shows** | Leaflet + OpenStreetMap tiles. A different marker colour per kind, a popup with `label` |
| **Pin picker mode** | `onPick(lat, lng)` prop: clicking the map drops a pin (used for the first-login pin) |

### 2. Shelter page (`/shelter`)

| | |
|---|---|
| **Input** | `needService.mine()`, refresh every 5 s |
| **Need card** | Item, urgency badge, status. **Progress bar** in three parts out of `qtyNeeded`: delivered `qtyDelivered` (green), on the way `qtyCommitted` (blue), open `qtyOpen` (grey). **Handoff code** shown large: "Show this code to the volunteer: 4821" |
| **Post a need** | Form: item type (blanket / jacket), category (adult / kids), qty, urgency, then `needService.create(body)` |
| **Edit** | Change qty or urgency: `needService.update(id, { qty })`. **Cancel**: `needService.cancel(id)` |
| **Incoming trips** | Per need: `needService.claims(needId)`. For each `PICKED_UP` claim, `claimService.track(claimId)`: show "1.2 km away, 6 min" and the dot on the map (`live: false`: show "last seen") |
| **Errors** | `NO_PIN`: open the pin picker. `BAD_REQUEST`: show `errors[].message` next to the field |

### 3. Provider page (`/provider`)

| | |
|---|---|
| **Input** | `bundleService.mine()`, refresh every 5 s |
| **Bundle card** | Item, `total`, and a bar of the five buckets: free `available`, reserved `reserved`, on the road `inTransit`, delivered `delivered`, written off `adjusted` |
| **Add stock** | Form: item type, category, qty, then `bundleService.create(body)` |
| **History** | Button opens `bundleService.history(id)`: a timeline of `movements` ("10 reserved by vol_2", "10 picked up", ...) |
| **Who is coming** | `bundleService.claims(id)`: list. A `RETURNING` claim gets **Confirm received**: `claimService.confirmReturn(claimId)` |
| **Fix count** | Form: qty, reason, then `bundleService.adjust(id, { qty, reason })` |

### 4. Bell (header, all roles)

`notificationService.list()` every 5 s, unread count badge, dropdown list (`title`, `message`, time ago), **Mark all read**: `notificationService.markRead()`.

### 5. Shared header

App name, role, the bell, log out. A small "Stock integrity ✓" badge from `boardService.integrity()` (`ok: true`) next to the totals: delivered and on the way.
