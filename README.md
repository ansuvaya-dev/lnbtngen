# Inline Button Post Generator Bot v2 (Render Ready)

## Features
- Create Text, Photo, or Video posts with up to 2 inline URL buttons
- Reply Keyboard menu for normal users
- Full Admin Control Reply Keyboard & Inline Dashboard restricted to `@lnsupportteam`:
  - Users List & total count
  - Broadcast message to all users
  - Direct DM to any user by Telegram ID
  - Ban / Unban users (stored in Firebase)
  - Stats & Reset Stats
  - Maintenance Mode toggle (ON/OFF)
- Firebase Realtime Database integration (`users`, `stats`, `settings`)

## Deploy on Render
1. Upload all files to a GitHub repository.
2. Go to Render Dashboard -> **New** -> **Web Service**.
3. Connect your repository.
4. Set:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
5. Add Environment Variables:
   - `BOT_TOKEN`: Your Telegram BotFather token
   - `FIREBASE_URL`: `https://ln-apk-downold-default-rtdb.firebaseio.com`
6. Click **Create Web Service**.
