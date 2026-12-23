# Inline Button Post Generator Bot v3 (Firebase Setup Included)

## Included Files
- `index.js`: Telegram post generator bot with inline URL buttons, Reply Keyboard menus, Firebase Realtime Database storage, and full `@lnsupportteam` Admin Control Panel (Users List, Broadcast, Direct DM, Ban/Unban, Maintenance ON/OFF, Stats & Reset).
- `package.json`: Dependencies (`express`, `axios`, `node-telegram-bot-api`).
- `render.yaml`: Render Web Service configuration with `FIREBASE_URL`.
- `.env.example`: Environment variable template.
- `firebase-database.rules.json`: Ready-to-import Realtime Database rules for `users`, `stats`, and `settings`.

## Firebase Setup
1. Open Firebase Console -> Realtime Database (`https://ln-apk-downold-default-rtdb.firebaseio.com`).
2. Go to **Rules**, paste `firebase-database.rules.json`, and click **Publish**.

## Render Deploy
1. Upload the extracted files to a GitHub repository.
2. On Render, create a **Web Service** (`Build Command: npm install`, `Start Command: npm start`).
3. Set `BOT_TOKEN` (and `FIREBASE_URL` if not imported from `render.yaml`).
