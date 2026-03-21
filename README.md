# FitnessTracker

FitnessTracker is a React + Vite app for logging workout sets.

It supports:

- local browser storage (without login)
- Google sign-in
- per-user cloud sync with Firestore
- one-time import from the old sync-code based data model

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL shown in your terminal (usually http://localhost:5173).

## Tech Stack

- React 18
- Vite 5
- Firebase Auth (Google Sign-In)
- Cloud Firestore
- Recharts
- Lucide Icons

## Prerequisites

- Node.js 18+
- npm
- A Firebase project with Firestore and Authentication enabled

## Run Locally

1. Install dependencies:

```bash
npm install
```

2. Start the dev server:

```bash
npm run dev
```

3. Open the URL printed in the terminal.

## Local Testing and Validation

- Start in development mode:

```bash
npm run dev
```

- Run lint checks:

```bash
npm run lint
```

- Create a production build:

```bash
npm run build
```

- Preview the production build locally:

```bash
npm run preview
```

## App Structure (Current)

- Frontend: single-page app in src/App.jsx
- Local storage key for logs while signed out: pullup_logs
- Cloud path while signed in: artifacts/fitnesstracker-cea32/users/{uid}/logs/{logId}
- Local storage key for exercises: tracker_exercises
- Legacy import source path: artifacts/fitnesstracker-cea32/public/data/sync\_{CODE}

## Firebase Setup

### 1) Enable Authentication

In Firebase Console:

- Authentication
- Sign-in method
- Enable Google provider
- Set support email and save

### 2) Create Firestore Database

In Firebase Console:

- Firestore Database
- Create database (choose your preferred region)

### 3) Apply Firestore Security Rules

Recommended production baseline rules (each user can only access their own logs):

```firestore
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /artifacts/{appId}/users/{uid}/logs/{logId} {
      allow read, delete: if request.auth != null
        && appId == "fitnesstracker-cea32"
        && request.auth.uid == uid;

      allow create, update: if request.auth != null
        && appId == "fitnesstracker-cea32"
        && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(["count", "exercise", "timestamp", "dateStr"])
        && request.resource.data.count is int
        && request.resource.data.count > 0
        && request.resource.data.count <= 1000
        && request.resource.data.exercise is string
        && request.resource.data.exercise.size() > 0
        && request.resource.data.exercise.size() <= 50
        && request.resource.data.timestamp is int
        && request.resource.data.timestamp > 1600000000000
        && request.resource.data.timestamp < 4102444800000
        && request.resource.data.dateStr is string
        && request.resource.data.dateStr.matches("^\\d{4}-\\d{2}-\\d{2}$");
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

## One-Time Import from Old Sync Code

If you still have your old sync code:

1. Sign in with Google in the app
2. Open Settings
3. Use the section One-time import from old sync code
4. Enter your code (example: AB12CD34 or sync_AB12CD34)
5. Click Import

Important:
To read legacy data during import, temporarily allow read access on the old path.

Temporary rule block for import:

```firestore
match /artifacts/{appId}/public/data/{syncCollection}/{logId} {
  allow read: if request.auth != null
    && appId == "fitnesstracker-cea32"
    && syncCollection.matches("^sync_[A-Z0-9]{4,20}$");
}
```

After import is complete, remove this temporary block again.

## Deployment

For GitHub Pages:

```bash
npm run build
npm run deploy
```

Scripts are already configured in package.json (predeploy, deploy).

## Notes

- Firebase config is currently defined directly in src/App.jsx.
- For larger teams or open-source repos, move Firebase settings to environment variables.
