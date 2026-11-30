<p align="center"><img src="docs/logo.svg" alt="Drawli logo" width="80"></p>

# Drawli

Drawli is a shared online whiteboard for small teams. You sketch diagrams together, see each other's cursors and talk over video, all in one browser tab.

It is a single Next.js application (React, TypeScript) with a WebSocket endpoint and PostgreSQL.

![A shared canvas with a collaborator's cursor](docs/canvas.png)
![Home page](docs/home.png)

## Features

- Shapes, arrows, text, freehand and eraser, with undo and redo of your own changes
- Select, move and resize shapes, with mouse, pen or touch
- Copy the canvas as an image, and share a room by link or QR code
- Live sync of drawing, erasing and cursors. Late joiners receive the current canvas
- Video and audio calls between people in a room (WebRTC)
- Email and password accounts, with optional Google sign-in
- PNG and SVG export

Signing in is needed to create a room. **Anyone with a room link, or who knows a room name, can join and draw.** Rooms started with "Go Live" get a random link.

## Setup

You need Node.js 22 or later and PostgreSQL.

```bash
cp .env.example .env    # set DATABASE_URL and JWT_SECRET
npm install
npm run dev             # http://localhost:3000
```

With Docker:

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build
```

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server with reload |
| `npm run build` | Production build |
| `npm start` | Production server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Tests. Set `TEST_DATABASE_URL` to also run the database and collaboration tests (it empties that database) |

## Deployment

The app needs a long-running Node server for WebSockets, so use a container host such as Render, Railway or Fly.io. It does not run on serverless-only hosting. Live room state is held in memory, so run one instance.

Set `DATABASE_URL`, `JWT_SECRET` and, for Google sign-in, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_URL`. The redirect URI is `<APP_URL>/api/auth/google/callback`.

Video calls use public STUN servers. Some strict networks also need a TURN relay: set `TURN_URLS` with either `TURN_SECRET` or `TURN_USERNAME` and `TURN_CREDENTIAL`.

## Dependency notes

- TypeScript is held at 6.x: `typescript-eslint` does not support 7 yet.
- `lucide-react` is held at 0.x: 1.x removed the GitHub, Twitter and LinkedIn icons used here.
