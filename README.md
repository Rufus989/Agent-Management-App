# Hermes Agent Business Management

A mobile-friendly business management app built with Expo (React Native) for the frontend and Node.js for the backend.

## Features

- Mobile-first Expo app accessible on phone and web
- Backend API with Node.js and Express
- Real-time updates with Socket.io
- Redis session caching with `express-session`
- SQLite persistent storage for agent records

## Repo structure

- `backend/` - Node.js API server
- `app/` - Expo React Native application

## Local setup

1. Install dependencies:

```bash
npm install --legacy-peer-deps
```

2. Start Redis locally:

```bash
redis-server
```

3. Run backend server:

```bash
npm run start:backend
```

4. Run Expo app:

```bash
npm run start:app
```

## Phone/local access

- For local phone testing, open the Expo QR code shown by `npm run start:app`.
- If the phone cannot reach `localhost`, replace `app/app.json` `expo.extra.apiUrl` and `socketUrl` with your machine IP address.
