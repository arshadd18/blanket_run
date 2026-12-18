# Blanket Run

A live claim board for winter donations. Donors add blankets and jackets, shelters post needs, volunteers claim a trip from one donor to one shelter. Stock stays exact even when two volunteers race for the same bundle or a shelter changes its need mid-route.

AWS Winter Hacks, Dec 17-20, 2026. Full design: the team's design doc (v3). Database: [`docs/schema.md`](docs/schema.md).

## Local Winter Hacks demo

[Run Cedar and AWS SAM CLI locally](docs/cedar-sam.md) with DynamoDB Local. The demo checks trip privacy using the built Lambda handler. It needs no AWS account, payment details or cloud deployment.

## Stack

| Part      | Tech                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------------- |
| Frontend  | React + Vite + Tailwind, Leaflet, Redux Toolkit, Amplify Auth library, hosted on **Amplify Hosting**      |
| REST API  | **API Gateway HTTP API** (Cognito JWT authorizer) -> one **Lambda** running **Express** (serverless-http) |
| Live push | **API Gateway WebSocket API** + `$connect` / `$disconnect` Lambdas                                        |
| Data      | **DynamoDB**, 7 tables                                                                                    |
| Auth      | **Cognito** user pool, groups provider / shelter / volunteer                                              |
| Timers    | **EventBridge Scheduler** (claim expiry)                                                                  |
| Email     | Nodemailer + **Amazon SES**                                                                               |
| Deploy    | Serverless Framework v3 + GitHub Actions                                                                  |

## Folder structure

```text
blanket-run/
├── backend/
│   ├── serverless.yml              # all AWS resources and Lambdas
│   ├── resources/                  # CloudFormation: dynamodb.yml (GENERATED), cognito.yml, scheduler.yml
│   ├── scripts/                    # genTables, createLocalTables, seed, race
│   ├── test/                       # node --test unit tests
│   └── src/
│       ├── app.js                  # Express app (no Lambda, no port)
│       ├── handler.js              # Lambda entry (serverless-http)
│       ├── local.js                # laptop entry (app.listen)
│       ├── constants.js            # ALL env values, enums, limits
│       ├── routes/                 # one *.route.js per resource, registered in app.js
│       ├── controllers/            # thin: read request -> call service/model -> ok(res, data)
│       ├── services/               # ALL business logic
│       │   ├── stock.service.js    #   every stock change, as one DynamoDB transaction  (GK)
│       │   ├── board.service.js    #   matching donors to shelters, integrity check     (ML)
│       │   ├── notify.service.js   #   bell + WebSocket + email, nearby volunteers      (backend)
│       │   └── location.service.js #   saveLocation / findNearby / trackClaim           (backend)
│       ├── models/                 # Mongoose-style DynamoDB models: Schema, pre("save"), methods, statics
│       ├── validators/             # zod request schemas
│       ├── middlewares/            # auth (role), validate, error
│       ├── functions/              # other Lambdas: postConfirm, wsConnect, wsDisconnect, expireClaim
│       └── utils/                  # apiError, apiResponse, asyncHandler, dynamoModel, ddb, geo, ids, ws, mailer, scheduler
├── frontend/
│   └── src/
│       ├── conf/conf.js            # all VITE_ env values
│       ├── services/               # api.js (axios + token) and one service per resource
│       ├── context/SocketContext.jsx
│       ├── pages/                  # auth/, provider/, shelter/, volunteer/
│       ├── components/             # ui/, cards/, map/, layout/
│       ├── hooks/                  # useBoard, useLocation, usePolling ...
│       └── store/slices/           # Redux slices
├── docs/schema.md
└── docker-compose.yml              # DynamoDB Local + admin UI
```

## Rules for the team

1. **Routes are thin, controllers are thin, services hold the logic.** A controller never touches two tables.
2. **Stock and need quantities change only in `stock.service.js`**, each change as one `TransactWriteItems` with a `StockMovements` row. No exceptions.
3. **Errors:** `throw new apiError(409, "Only 10 left", "STOCK_SHORT", [{ availableNow: 10 }])`. Responses: `return res.status(200).json(new apiResponse(200, data, "Message"))`. Errors come back as `{ success:false, message, code, errors }`.
4. **Env values** are read only in `src/constants.js` (backend) and `conf/conf.js` (frontend).
5. **Tables** change only in the `*.model.js` schemas, then `npm run gen:tables`.
6. **Notifications never break a request:** call `notify.*` after the transaction; they catch their own errors.
7. Branches: `feat/<area>-<thing>` (e.g. `feat/stock-claim`), PR into `main`, tests must pass.

## Who owns what

| Person           | Owns                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | ------ | -------------- |
| GK               | `models/`, `utils/dynamoModel.js`, `services/stock.service.js`, `scripts/race.js`, `docs/`                  |
| Backend engineer | `serverless.yml`, `resources/`, `functions/`, `middlewares/auth`, `services/notify` + `location`, `utils/ws | mailer | scheduler`, CI |
| ML teammate      | `services/board.service.js`, `utils/geo.js`, `scripts/seed.js`, integrity + impact numbers                  |
| Fourth teammate  | everything in `frontend/`, demo script, video                                                               |

## Run locally

```bash
docker compose up -d                 # DynamoDB Local on :8000, admin UI on :8001
cd backend
cp .env.example .env
npm install
npm run db:tables                    # create the 7 tables locally
npm run db:seed                      # demo data
npm run dev                          # API on http://localhost:4000
npm test

# Call the API locally without Cognito:
curl -H "x-dev-user: vol_1:volunteer" http://localhost:4000/api/v1/board

cd ../frontend                       # Node 22.12+ or 24+
cp .env.example .env.local
npm ci
npm test
npm run dev                          # http://localhost:5173
```

## Deploy

```bash
cd backend
npm run deploy                       # regenerates tables, then serverless deploy --stage dev
```

### Before merging deployment changes

- The AWS owner must review the [backend CI policy](backend/deployment/blanket-run-ci-policy.json). The recovery schedule needs the two statements named `ManageDevExpiryRecovery` and `PassDevExpiryRoleToScheduler` on the deployment principal. It checks up to 25 overdue claims every five minutes using the existing status index and expiry Lambda.
- For the frontend, replace `ACCOUNT_ID` and `AMPLIFY_REGION` in the [frontend policy template](backend/deployment/frontend-ci-policy.template.json) with the values from the existing Amplify app ARN. Apply the scoped permissions to the CI user in IAM. Committing JSON alone does not grant permissions. Set the GitHub Actions variable `AMPLIFY_REGION` to the app region to avoid probing other regions.
- Demo mode is off by default on AWS. Set the GitHub Actions variable `DEMO_MODE=true` only for a demo, then deploy both components. This enables the race test and shortens the hold from 30 minutes to two. Local mock mode retains the demo.

### Release checks

1. Backend or workflow changes on `main` trigger the backend workflow. If AWS secrets are configured, verify the deploy job succeeded.
2. Run **Publish Blanket Run frontend** on `main`. It reads the public Cognito and API settings from the existing stack. Keep `frontend/amplify.jsonc` and its SPA fallback when deploying. The workflow verifies the existing production URL before publishing and checks the deployed assets afterward.
3. In a signed-out window open `/login`, `/volunteer`, `/provider`, `/shelter`, `/location` and `/race` directly. Refresh each and confirm sign-in loads. Use separate verified accounts for live checks. Save an entrance pin for each organization, post a donation and need, then test pickup, tracking and delivery. Previously posted items retain their original coordinates.
4. To run the database tests locally start an isolated DynamoDB Local instance on port 18072 and run `npm run test:local` from `backend`. The tests use unique table names. Run `npm test` and `npm run test:controllers` there as well.

## Status

| Area                                                                                                                      | State                         |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Structure, config, utils, middlewares, routes, controllers                                                                | Done                          |
| Schema: 7 tables, models, generated CloudFormation, local table script                                                    | Done                          |
| `addStock`, `postNeed`, board matching, integrity, notifications list                                                     | Done                          |
| `claim`, `cancelClaim`, `expireClaim`, `pickup`, `deliver`, `updateNeed`, `resolveChange`, `confirmReturn`, `adjustStock` | TODO (return 501 until built) |
| Seed script, WebSocket board pushes, live trip pushes                                                                     | TODO                          |
| Frontend pages                                                                                                            | TODO                          |
