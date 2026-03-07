# osu! Rank Guesser

A rank guessing game inspired by Koi's Rank Guessing. Guess a player's global rank based on their profile stats (level, play count, accuracy, grades, etc.) — without seeing their rank or PP.

## How to Play

1. Click **Start Guessing**
2. View the player's profile: avatar, country, level, play count, accuracy, total hits, max combo, and grade counts (SS/S/A)
3. Use the slider or type your guess for their global rank (#1 to ~2,000,000)
4. Click **Lock In** to see the result
5. Closer guesses earn more points

## Setup

### 1. Get osu! API Credentials

1. Go to [osu! Account Settings → OAuth](https://osu.ppy.sh/home/account/edit#new-oauth-application)
2. Click **New OAuth Application**
3. Fill in:
   - **Application Name**: e.g. "Rank Guesser"
   - **Application Callback URL**: Leave blank (we use Client Credentials)
4. Create the application and copy your **Client ID** and **Client Secret**

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and add your credentials:

```
OSU_CLIENT_ID=your_client_id_here
OSU_CLIENT_SECRET=your_client_secret_here
PORT=3000
```

### 3. Run

```bash
cd osu-rank-guesser
node server.js
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deploy to the Public Internet

### Option A: Render (free tier)

1. Push this project to a GitHub repo
2. Go to [render.com](https://render.com) and sign up
3. **New → Web Service**, connect your repo
4. Settings:
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
5. Under **Environment**, add:
   - `OSU_CLIENT_ID` = your client ID
   - `OSU_CLIENT_SECRET` = your client secret
6. Deploy — you'll get a URL like `https://osu-rank-guesser.onrender.com`

### Option B: Railway (free tier)

1. Push to GitHub, go to [railway.app](https://railway.app)
2. **New Project → Deploy from GitHub** and select your repo
3. In **Variables**, add `OSU_CLIENT_ID` and `OSU_CLIENT_SECRET`
4. Railway auto-detects Node and runs `node server.js` (or `npm start`)
5. Click **Generate Domain** for a public URL

**Note:** Add your deployment URL to your osu! OAuth app's callback URL if you add login later. For Client Credentials only, no callback is needed.

## Tech Stack

- **Backend**: Node.js (native `http` + `fetch`)
- **API**: [osu! API v2](https://osu.ppy.sh/docs/) (Client Credentials)
- **Frontend**: Vanilla HTML/CSS/JS

No database required — sessions are in-memory. For production, consider adding Redis or similar for session storage.

## License

MIT
