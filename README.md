# Roomigo

Roomigo is a roommate and shared-housing discovery app. The current Phase 1 foundation keeps the existing React screens and visual system while moving authentication and profile persistence to an API.

## Architecture

```mermaid
flowchart LR
  Browser[React + Vite client\nReact Query, Router, Tailwind] -->|JSON API + access JWT| API[Express + TypeScript API]
  Browser -->|httpOnly refresh cookie| API
  API -->|Mongoose| Mongo[(MongoDB)]
```

The client keeps access tokens in memory and refresh tokens in an httpOnly cookie. Passwords are hashed with bcrypt before they reach MongoDB. Profile, match, and chat workflows are being migrated in later phases; match and chat currently remain prototype data/state.

## Requirements

- Node.js 20.19+ (or 22.12+)
- MongoDB 7+ running locally or an accessible MongoDB connection string

## Setup

1. Copy `.env.example` to `.env`.
2. Replace `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` with different random values of at least 32 characters.
3. Set `MONGODB_URI` and `CLIENT_ORIGIN` for your environment.
4. Install and start both apps:

   ```sh
   npm install
   npm run dev
   ```

The web app runs at `http://localhost:5173`; the API runs at `http://localhost:4000`. The API provides `GET /health/live` for a liveness check. Set `VITE_API_URL` in the client environment only if the API is hosted somewhere other than `http://localhost:4000/api/v1`.

Use the Signup page to create the first account in MongoDB, then sign in with it. The prototype’s demo credentials were not carried into the backend. The API loads the root `.env` when started from the `server` workspace.

Place autocomplete works locally without a key using Photon/OpenStreetMap search. Keep requests reasonable; the public Photon instance is for development and does not guarantee availability. For production, set `MAPBOX_ACCESS_TOKEN` in `.env`; the token stays on the server. Leaflet renders maps with OpenStreetMap tiles and visible attribution. Budget values are stored with an ISO currency code based on the selected primary place; no exchange rate is applied.

For listing photo uploads, configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. The API signs a short-lived upload request; images upload directly from the browser to Cloudinary, so the secret never reaches the client.

Phase 3 compatibility weights are lifestyle 40%, budget overlap 25%, distance 20%, and move-in date closeness 15%. Missing dimensions are omitted and remaining weights renormalized. Budgets are compared only in the same currency. A match is stored only after each account has liked the other.

## Phase 1 API

- `POST /api/v1/auth/signup` — create account and start a session
- `POST /api/v1/auth/login` — verify credentials and start a session
- `POST /api/v1/auth/refresh` — rotate the refresh cookie and return a short-lived access token
- `POST /api/v1/auth/logout` — revoke the current refresh session
- `POST /api/v1/auth/logout-all` — revoke all refresh sessions for the signed-in user
- `GET /api/v1/auth/me` — return the authenticated account
- `PATCH /api/v1/me/profile` — update onboarding/profile fields
- `GET /api/v1/places/autocomplete?q=...` — worldwide place suggestions
- `GET /api/v1/discovery/roommates?longitude=...&latitude=...&radiusKm=25` — nearby profiles with pagination
- `POST /api/v1/discovery/likes/:userId` — persist a like and create a match only if the other person liked back
- `GET /api/v1/discovery/likes` and `GET /api/v1/discovery/matches` — current account's likes and mutual matches
- `DELETE /api/v1/discovery/matches/:matchId` — unmatch
- `GET/POST /api/v1/listings` — search available homes / publish a listing
- `GET /api/v1/listings/saved`, `POST/DELETE /api/v1/listings/:listingId/save`, and `POST /api/v1/listings/:listingId/report`
- `POST /api/v1/uploads/cloudinary/signature` — authorize a signed listing photo upload
- `GET /api/v1/chat/conversations` and `GET /api/v1/chat/conversations/:id/messages` — persisted direct/group chats
- `POST /api/v1/chat/groups` — start a 2–4 person listing group with active mutual matches
- Socket.io events: `message:send`, `message:new`, `typing:update`, `message:read`, and `presence:update`
- `POST /api/v1/chat/conversations/:id/shortlist`, `PATCH /api/v1/chat/shortlists/:id`, and `POST /api/v1/chat/shortlists/:id/confirm` — viewings, full rent splits, and group move-in confirmation

Auth and profile request bodies are validated with Zod. Refresh sessions are stored as SHA-256 hashes and rotated on refresh. Configure HTTPS in production so refresh cookies are marked secure.

## How to verify Phase 1

```sh
npm run build --workspace client
npm run build --workspace server
npm run test --workspace server
```

With MongoDB running, use the Signup page to create an account, refresh the browser to verify the cookie-backed session is restored, sign out, then log in again. Saving onboarding should persist after a reload. There is no seeded demo account; old prototype account data is removed from browser storage during startup.
