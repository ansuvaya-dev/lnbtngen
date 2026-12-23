# Inline Button Post Generator Bot v4 (User ID + Firebase + Admin Panel)

## Features
- Users can view their own Telegram ID and username via `/id` or the **🆔 My ID** Reply Keyboard button
- Create Text, Photo, or Video posts with up to 2 inline URL buttons
- Firebase Realtime Database integration (`users`, `stats`, `settings`)
- Full `@lnsupportteam` Admin Control Panel (Users List, Broadcast, Direct DM, Ban/Unban, Maintenance ON/OFF, Stats & Reset)

## Deploy on Render
1. Publish `firebase-database.rules.json` in Firebase Realtime Database Rules.
2. Push the extracted files to a GitHub repository.
3. Create a **Web Service** on Render (`Build Command: npm install`, `Start Command: npm start`).
4. Set `BOT_TOKEN` (and `FIREBASE_URL` if needed) in Environment Variables.
