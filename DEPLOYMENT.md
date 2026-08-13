# 🚀 MediCab v3.1 — Deployment Guide

## Local Development (No HTTPS needed)

```
Terminal 1: mongod --dbpath "C:\data\db"
Terminal 2: cd backend && npm install && npm run dev
Terminal 3: cd frontend && npm install && npm start
```

WebRTC voice calls work on localhost without HTTPS.

---

## Production Deployment (HTTPS Required for Voice Calls)

Browsers block microphone access on plain HTTP in production.
You must use HTTPS. Here are two free options:

### Option A — Railway.app (Recommended, 5 min setup)

1. Push your code to GitHub
2. Go to https://railway.app → New Project → Deploy from GitHub
3. Add a MongoDB plugin in Railway
4. Set environment variables:
   ```
   MONGO_URI=<Railway MongoDB URL>
   JWT_SECRET=<run: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))">
   PORT=5000
   NODE_ENV=production
   ```
5. Railway auto-provides HTTPS — voice calls will work immediately

### Option B — Render.com (Also free)

1. Push to GitHub
2. New Web Service → connect repo
3. Build: `cd backend && npm install`
4. Start: `node server.js`
5. Add environment variables (same as above)
6. Render auto-provides HTTPS

### Option C — VPS + Let's Encrypt

```bash
# On your Ubuntu VPS:
sudo apt install nginx certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com

# Nginx config (reverse proxy to Node):
location / {
    proxy_pass http://localhost:5000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';  # Required for WebSocket/Socket.IO
    proxy_set_header Host $host;
    proxy_cache_bypass $http_upgrade;
}
```

---

## Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `MONGO_URI` | MongoDB connection string | `mongodb://localhost:27017/medicab` |
| `JWT_SECRET` | Secret for JWT signing — keep private! | 64-char random hex |
| `PORT` | Port to run backend on | `5000` |
| `NODE_ENV` | Set to `production` when deployed | `production` |

Generate a secure JWT_SECRET:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

---

## WebRTC STUN Servers

The app uses free Google STUN servers (no account needed):
- `stun:stun.l.google.com:19302`
- `stun:stun1.l.google.com:19302`

These work for most networks. For users behind strict corporate firewalls,
you can optionally add a TURN server (e.g. Twilio or Coturn self-hosted).

---

## Frontend Production Build

```bash
cd frontend
npm run build
# Serve the /build folder with nginx or any static host
```

For Create React App, set the API URL:
```
REACT_APP_API_URL=https://your-backend.railway.app
```
Then update the socket init in UserDashboard.js and DriverDashboard.js:
```js
socket = io(process.env.REACT_APP_API_URL || window.location.origin);
```
