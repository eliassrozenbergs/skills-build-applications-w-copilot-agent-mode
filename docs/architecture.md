# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |


## Implementation decisions
### Presentation tier
- The presentation tier uses React 19 and Vite.
- React components are responsible for displaying activities, teams, the leaderboard, and workout suggestions.
- The frontend communicates with the backend through the shared API client.
- The frontend must handle loading, success, empty, and error states for API requests.
- Vite runs on port 5173 and proxies `/api` requests to the backend on port 8000.

- **Logic tier decision:** Keep business logic and request validation in Express routes/services. Return appropriate HTTP status codes and consistent API responses.
- **Data tier decision:** Use Mongoose models with required-field validation. Preserve the existing seed behavior and MongoDB data structure.
- **Activity tracking approach:** Validate `userId` and `teamId`, verify that both records exist, reject invalid requests with 4xx responses, and calculate points and `occurredAt` when creating activities.
- **Team management approach:** Support listing and creating teams, preserve `name` and `mascot`, include members, and reject teams without a name with HTTP 400.
- **Leaderboard approach:** Calculate total activity points for each team, sort teams by total points in descending order, and assign 1-based ranks.
- **Workout suggestions approach:** Find the seeded user by email, use their goal or recent activity to determine the first workout suggestion, include a reason, and return a 4xx response for unknown users.

## Test plan

- **Data-tier command:** `npm run test:data --prefix octofit-tracker/backend`
  - Verifies required-field validation for User, Team, Activity, and Workout models, as well as seed behavior.
- **API command:** `npm run test:api --prefix octofit-tracker/backend`
  - Verifies activity and team validation, leaderboard ranking, and workout suggestions.
- **Frontend command:** `npm test --prefix octofit-tracker/frontend`
  - Verifies API requests, rendered data, loading states, empty states, and error states.
- **Backend build command:** `npm run build --prefix octofit-tracker/backend`
  - Verifies that the backend TypeScript application compiles successfully.
- **Frontend build command:** `npm run build --prefix octofit-tracker/frontend`
  - Verifies that the frontend application builds successfully.

### Initial test baseline

- Data contract tests: 4 failed, 1 passed.
- API contract tests: 4 failed.
- Frontend contract tests: 15 failed.
- Backend build: passed.
- Frontend build: passed.
- Exercise-validation: 4 failures out of 42, including README badge and toolkit/YAML validation checks. These are separate from application contract failures.
