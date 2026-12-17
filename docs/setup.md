# Setup guide

Written for people who have built Express + REST apps but **never used AWS or Docker before**. Follow it top to bottom.

- **Part 1** (everyone): run the project on your laptop
- **Part 2** (frontend only): build pages with mock data, no backend needed
- **Part 3** (backend engineer, once): first deploy to AWS
- **Part 4** (backend engineer, once): auto-deploy from GitHub + frontend hosting
- **Part 5**: daily commands, logs, common errors, cleanup

---

## Part 1: run it locally (everyone)

### 1.1 Install once

| Tool | Check it works | Get it |
|---|---|---|
| Node.js 20 or newer | `node -v` | nodejs.org (LTS) |
| Git | `git --version` | git-scm.com |
| Docker Desktop | `docker -v` then `docker compose version` | docker.com/products/docker-desktop |
| VS Code | | code.visualstudio.com |

On Windows, install Docker Desktop with the WSL 2 option it suggests, then restart. **Open Docker Desktop and leave it running** whenever you work: `docker` commands fail if it is closed.

### 1.2 Get the code

```bash
git clone https://github.com/<team>/blanket-run.git
cd blanket-run
```

### 1.3 Start the backend (Docker way, recommended)

This starts three things: a local DynamoDB, a web page to see the data, and our API. Nothing touches AWS.

```bash
cp backend/.env.example backend/.env
docker compose up -d --build
docker compose run --rm api node scripts/createLocalTables.js
docker compose run --rm api node scripts/seed.js
```

The seed adds 3 collection points, 3 shelters, 4 volunteers, stock and needs around Jabalpur (same ids as the frontend mocks).

Check it:

```bash
curl http://localhost:4000/health
# {"status":"ok"}

curl -H "x-dev-user: vol_1:volunteer" http://localhost:4000/api/v1/board
# {"statusCode":200,"data":{"needs":[...],"bundles":[...],"suggestions":[...]},...}
```

- API: http://localhost:4000
- See the tables and rows: http://localhost:8001
- Edit any file in `backend/src`: the API restarts by itself
- See API logs: `docker compose logs -f api`
- Stop everything: `docker compose down`

**The local database lives in memory.** After `docker compose down` or a restart, run the `createLocalTables.js` and `seed.js` lines again.

**Who am I locally?** There is no login locally. Send the header `x-dev-user: <userId>:<role>`:
`vol_1:volunteer`, `shel_1:shelter`, `prov_1:provider`. In Postman, add it under Headers.

### 1.4 Or run the API without Docker for it

Docker still runs the database; Node runs the API on your machine:

```bash
docker compose up -d dynamodb dynamodb-admin
cd backend
cp .env.example .env
npm install
npm run db:tables
npm run db:seed
npm run dev
```

### 1.5 Tests

```bash
cd backend
npm test
```

A quick try with the seeded data:

```bash
H='content-type: application/json'
curl -H "x-dev-user: vol_1:volunteer" localhost:4000/api/v1/board
curl -X POST localhost:4000/api/v1/bundles -H "$H" -H "x-dev-user: prov_1:provider" -d '{"itemType":"blanket","category":"kids","qty":10}'
curl -H "x-dev-user: prov_1:provider" localhost:4000/api/v1/bundles/mine
```

---

## Part 2: frontend with mock data (frontend)

You do **not** need the backend, Docker or AWS for this part.

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
# open http://localhost:5173
```

`.env.local` starts with:

```bash
VITE_USE_MOCKS=true
```

- With `VITE_USE_MOCKS=true`, every API call is answered by `src/mocks/` with the exact shapes of `docs/api.md`, including errors (try claiming more than is free, or a wrong handoff code). Data resets when you reload.
- The login page shows a demo picker (Arjun, Riya, Hope Night Shelter, St. Mary's, Napier Town). Pick one; use another browser tab or a private window to be a second person at the same time, e.g. two volunteers racing for one bundle.
- Always call the API through `src/services/index.js` (`claimService.create(...)` etc.), never with `fetch` in a page. Then switching from mocks to the real backend is just `.env.local`.
- Errors: `catch (err) { err.api.code, err.api.message, err.api.errors }`.

Switch to the real local backend: `VITE_USE_MOCKS=false`, `VITE_API_URL=http://localhost:4000/api/v1`. The demo picker still works; it sends the `x-dev-user` header for you. Once `VITE_USER_POOL_ID` is set, the login page becomes real Cognito sign up and sign in.

---

## Part 3: first deploy to AWS (backend engineer, once)

What gets created: Cognito (sign-up and login), API Gateway (the public URL), 5 Lambda functions (our code), 7 DynamoDB tables, an EventBridge Scheduler role, and a WebSocket API. All of it comes from `backend/serverless.yml`; you do not click these together.

### 3.1 AWS account and a budget alarm

1. Sign in to the AWS console. Top right, set the region to **Asia Pacific (Mumbai) ap-south-1**. Use this region for everything.
2. Apply the hackathon credits if you have them (Billing and Cost Management, Credits).
3. Billing and Cost Management, **Budgets**, Create budget, "Zero spend budget" or a monthly budget of USD 5, with your email. This emails you before anything costs money. Everything we use is pay-per-request and should stay near zero at demo scale.

### 3.2 A deploy user and access keys

The CLI needs keys to act on your account.

1. Console, **IAM**, Users, **Create user**. Name `blanket-run-deployer`. Do not give console access.
2. Permissions: **Attach policies directly**, tick **AdministratorAccess**. (Simplest for a 4-day hackathon. Delete this user after the event, Part 5.)
3. Open the user, **Security credentials**, **Create access key**, choose **Command Line Interface (CLI)**, confirm, create.
4. Copy the **Access key ID** and **Secret access key** now (the secret is shown once). Never commit them, never paste them in chat or Slack.

### 3.3 Install and configure the AWS CLI

Install AWS CLI v2 (search "install AWS CLI v2" on docs.aws.amazon.com), then:

```bash
aws configure
# AWS Access Key ID:     <from 3.2>
# AWS Secret Access Key: <from 3.2>
# Default region name:   ap-south-1
# Default output format: json

aws sts get-caller-identity
# shows your account number = keys work
```

### 3.4 Email sender (SES)

SES starts in "sandbox": it only sends to addresses you have verified. That is fine for the demo.

1. Console, **Amazon SES** (region ap-south-1), **Identities**, **Create identity**, **Email address**.
2. Add the address that sends mail (for example your Gmail), then every teammate's address and any demo account address.
3. Each person clicks the link in the email AWS sends them.

### 3.5 Deploy

```bash
cd backend
npm ci
MAIL_FROM="Blanket Run <your-verified@gmail.com>" npm run deploy
```

(Windows PowerShell: `$env:MAIL_FROM="Blanket Run <your-verified@gmail.com>"; npm run deploy`)

The first deploy takes 3 to 6 minutes. At the end it prints `endpoints:` (the HTTP API URL and a `wss://` URL). Get every value with:

```bash
npx serverless info --verbose --stage dev
```

Write down for the team (these are not secrets):

| Output | Used for |
|---|---|
| HTTP API URL (`https://xxxx.execute-api.ap-south-1.amazonaws.com`) | `VITE_API_URL` = that + `/api/v1` |
| `WebSocketUrl` (`wss://...`) | `VITE_WS_URL` |
| `UserPoolId` | `VITE_USER_POOL_ID` |
| `UserPoolClientId` | `VITE_USER_POOL_CLIENT_ID` |

Check: `curl https://xxxx.execute-api.ap-south-1.amazonaws.com/health` gives `{"status":"ok"}`.

### 3.6 Make a test user and call the real API

Until the frontend sign-up page exists, use the CLI. Replace `<CLIENT_ID>`, `<POOL_ID>`, the email and password.

```bash
# 1. sign up as a volunteer (role is picked here)
aws cognito-idp sign-up --client-id <CLIENT_ID> \
  --username vol1@example.com --password 'Blanket123' \
  --user-attributes Name=name,Value="Arjun" Name=email,Value=vol1@example.com Name=custom:role,Value=volunteer

# 2. confirm without the email code (runs our post-confirm Lambda: group + Users row)
aws cognito-idp admin-confirm-sign-up --user-pool-id <POOL_ID> --username vol1@example.com

# 3. log in and get an id token
aws cognito-idp initiate-auth --client-id <CLIENT_ID> --auth-flow USER_PASSWORD_AUTH \
  --auth-parameters USERNAME=vol1@example.com,PASSWORD='Blanket123' \
  --query 'AuthenticationResult.IdToken' --output text

# 4. call the API with it
curl -H "Authorization: Bearer <ID_TOKEN>" https://xxxx.execute-api.ap-south-1.amazonaws.com/api/v1/me
```

The token lasts 1 hour. Do the same with `custom:role` = `shelter` and `provider` for the other roles.

---

## Part 4: GitHub auto-deploy and frontend hosting (backend engineer, once)

### 4.1 Backend: deploy on every push to main

1. GitHub repo, **Settings**, **Secrets and variables**, **Actions**.
2. **Secrets** tab, New repository secret: `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` (from 3.2).
3. **Variables** tab, New repository variable: `MAIL_FROM` = `Blanket Run <your-verified@gmail.com>`.
4. Push to `main`. The **Actions** tab shows "backend": tests, then deploy. A red test stops the deploy.

### 4.2 Frontend: Amplify Hosting

1. Console, **AWS Amplify**, **Create new app**, **GitHub**, authorize, pick the repo and branch `main`.
2. Tick **My app is a monorepo** and set the app root to `frontend`. Amplify detects Vite (build `npm run build`, output `dist`).
3. **Advanced settings**, Environment variables: `VITE_USE_MOCKS=false`, `VITE_API_URL`, `VITE_WS_URL`, `VITE_USER_POOL_ID`, `VITE_USER_POOL_CLIENT_ID` (from 3.5).
4. Save and deploy. You get a `https://main.xxxx.amplifyapp.com` URL. Every push to `main` rebuilds it.
5. So page refreshes on `/volunteer` etc. work: app, **Hosting**, **Rewrites and redirects**, Manage, add:
   source `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>`, target `/index.html`, type `200 (Rewrite)`.

---

## Part 5: daily use, logs, errors, cleanup

### Everyday

| I want to | Command |
|---|---|
| Start local backend | `docker compose up -d --build` then the tables line |
| See local API logs | `docker compose logs -f api` |
| Stop local backend | `docker compose down` |
| Change a table key or index | edit the `*.model.js`, then `cd backend && npm run gen:tables` |
| Deploy by hand | `cd backend && npm run deploy` |
| Live logs from AWS | `cd backend && npx serverless logs -f api --tail --stage dev` |
| Logs in the console | CloudWatch, Log groups, `/aws/lambda/blanket-run-dev-api` |
| See AWS data | DynamoDB, Tables, `br-dev-...`, Explore items |

### Common errors

| You see | Fix |
|---|---|
| `Cannot connect to the Docker daemon` / `docker: command not found` | Open Docker Desktop and wait until it says running |
| `port is already allocated` (8000, 8001 or 4000) | Something else uses the port: stop it, or `docker compose down` and retry |
| `ResourceNotFoundException: Requested resource not found` locally | Tables missing: run the `createLocalTables.js` line |
| `404 Profile not created yet` locally | Run the `seed.js` line, and use a seeded id in `x-dev-user` |
| `UnrecognizedClientException` locally | `DDB_ENDPOINT` is wrong in `backend/.env`, or Docker DB not running |
| `401 Unauthorized request` locally | Add the `x-dev-user` header |
| `401` on AWS | Token missing or older than 1 hour: log in again |
| `403 Only volunteer can do this` | Your role is wrong for that endpoint |
| `400 Set your location pin first` | `PATCH /me` with `lat` and `lng` |
| `501 Not implemented yet` | That endpoint is not built yet: use mocks |
| `serverless: AWS provider credentials not found` | Run `aws configure` (3.3) |
| Deploy fails `... already exists` | A previous failed deploy left it: `npx serverless remove --stage dev` then deploy again |
| Deploy fails on SES / email not arriving | Sender and receiver must both be verified in SES (3.4) |
| CORS error in the browser on AWS | Check `VITE_API_URL` ends with `/api/v1` and has no trailing slash |
| GitHub Action deploy fails on credentials | Check the two repo secrets (4.1) |

### After the hackathon

```bash
cd backend
npx serverless remove --stage dev
```

Then in the console: delete the Amplify app, the SES identities, and the IAM user `blanket-run-deployer` (or at least its access key).

## Logging in while testing the backend

Locally there are three ways, use whichever you like:

1. `x-dev-user: vol_1:volunteer` header (fastest, no login).
2. `POST /api/v1/auth/login` with `{ "userId": "vol_1" }` or `{ "email": "..." }` → copy `data.token` and send `Authorization: Bearer <token>`. New users: `POST /api/v1/auth/register`. In Postman, the **0. Login** folder saves the token for you.
3. A real Cognito id token (same as AWS).

These login routes exist only with `IS_LOCAL=true`. We use a Bearer header rather than cookies because on AWS the app and the API are on different domains and API Gateway checks the `Authorization` header before Express runs.

## Postman

The collection lives in the repo, so nobody needs a paid Postman plan.

1. Postman → Import → pick `postman/blanket-run.postman_collection.json` and `postman/local.postman_environment.json`.
2. Select the **Blanket Run local** environment (top right).
3. Fresh DB: `node --env-file=.env scripts/createLocalTables.js --reset && npm run db:seed`, then `npm run dev`.
4. Right-click the collection → **Run collection**. Every request should be green, and the last folder checks that stock still adds up.

From the terminal: `npx newman run ../postman/blanket-run.postman_collection.json -e ../postman/local.postman_environment.json`

Changed a request? Export the collection again (Collection v2.1) over the same file and commit it. One person owns the file to avoid merge conflicts.

## Race test and the local emulator

The app has a **Race test** page (header link) that calls `POST /demo/race`. It needs `DEMO_MODE=true` on the backend.

On real DynamoDB every run must show **0 oversold** and all checks passing. Run it 10+ times on AWS before the demo.

Locally we tested against moto, and its transactions are **not** fully isolated under heavy parallel load: a raw SDK test with no app code broke about 2 runs in 150, so a rare red result there comes from the emulator, not the code. DynamoDB Local (the Docker image in this repo) and real DynamoDB are the ones that count.
