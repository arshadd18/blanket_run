# Trip privacy with Cedar and AWS SAM CLI

The tracking endpoint checks the authenticated ID and role against the stored claim using the [Cedar policy](../backend/src/auth/tracking.cedar). Only the assigned volunteer, provider and shelter can read that trip. An unrelated caller or a participant using the wrong role gets HTTP 403 before any volunteer coordinates are read. A completed trip returns status only. This policy covers `GET /api/v1/claims/:claimId/track`. WebSocket delivery and stock changes retain their existing checks.

## Test the built Lambda without Docker

Use Node.js 22, npm, AWS SAM CLI and DynamoDB Local with Java. Package installation requires internet access. These steps need no AWS account, keys or payment method.

1. From the directory containing DynamoDBLocal.jar, start an isolated in-memory database in a separate terminal. Keep it running during the tests.

   ```sh
   java "-Djava.library.path=./DynamoDBLocal_lib" -jar DynamoDBLocal.jar -inMemory -sharedDb -port 18072
   ```

2. From the repository root, run the following commands.

   ```sh
   cd backend
   npm ci
   npm run sam:validate
   npm run sam:build
   npm run sam:smoke
   npm test
   npm run test:controllers
   npm run test:local
   ```

The smoke test invokes the built handler with API Gateway HTTP API v2 events in Node.js. It creates temporary tables on loopback port 18072 and removes them afterward. Expect health 200, anonymous 401, two denied requests with 403 and three allowed requests with 200. Rebuild after editing the source or policy. Stop the database with Ctrl+C when done.

## Optional HTTP server with Docker Desktop

Start DynamoDB Local on port 8000 using the Java command above with the port changed. In `backend`, create a local `.env` from `.env.example` if needed. Check that `IS_LOCAL=true`, `DDB_ENDPOINT=http://localhost:8000` and `TABLE_PREFIX=br-local`. Run `npm run db:tables`, then `npm run db:seed` once for a fresh demo database. After building, run `npm run sam:start` and open <http://127.0.0.1:4001/health>. Docker Desktop must resolve `host.docker.internal` to the host database.

The local SAM template uses simulated identities, console mail and push logs, and estimated road distances. Keep it private and use synthetic data. Anyone who can reach the local server can supply a development identity. Never deploy this template or expose it through a public tunnel.
