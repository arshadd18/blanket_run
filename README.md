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
npm run db:seed                      # demo data (once seed.js is written)
npm run dev                          # API on http://localhost:4000
npm test

# Call the API locally without Cognito:
curl -H "x-dev-user: vol_1:volunteer" http://localhost:4000/api/v1/board

cd ../frontend
cp .env.example .env.local
npm install
npm run dev                          # http://localhost:5173
```

## Deploy

```bash
cd backend
npm run deploy                       # regenerates tables, then serverless deploy --stage dev
```

Copy the outputs (`UserPoolId`, `UserPoolClientId`, `WebSocketUrl`, HTTP API URL) into the frontend's Amplify Hosting environment variables. Pushes to `main` deploy the backend automatically (`.github/workflows/deploy.yml`).

## Status

| Area                                                                                                                      | State                         |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Structure, config, utils, middlewares, routes, controllers                                                                | Done                          |
| Schema: 7 tables, models, generated CloudFormation, local table script                                                    | Done                          |
| `addStock`, `postNeed`, board matching, integrity, notifications list                                                     | Done                          |
| `claim`, `cancelClaim`, `expireClaim`, `pickup`, `deliver`, `updateNeed`, `resolveChange`, `confirmReturn`, `adjustStock` | TODO (return 501 until built) |
| Seed script, WebSocket board pushes, live trip pushes                                                                     | TODO                          |
| Frontend pages                                                                                                            | TODO                          |
