# Environment Variables Setup

All environment variables for Clio are stored in the **root `.env` file** at `/Users/adarsh/Desktop/Clio/.env`.

## Current Configuration

### Authentication (Required)
```bash
VITE_AUTH_USERNAME=admin
VITE_AUTH_PASSWORD=your_secure_password_here
```

### Cloudflare R2
```bash
R2_ENDPOINT=https://4a3a73521243e566e0b9ba0135f51926.r2.cloudflarestorage.com
R2_BUCKET=music-store
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
```
The object is `listening-history.json`. The portfolio reads it with the same keys. Set them on Vercel too.

### Other Variables (Optional)
```bash
PLAY_COUNTS_DIR=
PLAY_COUNTS_URL=
VITE_EXTENSION_ID_CHROMIUM=
```

## How It Works

1. **Root `.env`**: Main configuration file at project root
2. **Vite Config**: `web/app/vite.config.ts` reads from root `.env` using `loadEnv()`
3. **Git Ignored**: `.env` is in `.gitignore` and never committed

## Before Deploying

1. Edit `/Users/adarsh/Desktop/Clio/.env`
2. Change `VITE_AUTH_USERNAME` and `VITE_AUTH_PASSWORD` to your actual credentials
3. Add these same variables to your hosting platform (Vercel/Cloudflare Pages)

## Deployment Platforms

### Vercel
1. Go to Project Settings > Environment Variables
2. Add:
   - `VITE_AUTH_USERNAME` = your_username
   - `VITE_AUTH_PASSWORD` = your_password
3. Apply to Production, Preview, and Development

### Cloudflare Pages
1. Go to Settings > Environment variables
2. Add the same variables
3. Redeploy

## Security

- ✅ Root `.env` is git-ignored
- ✅ Variables prefixed with `VITE_` are exposed to client
- ✅ Auth credentials are verified against ENV at runtime
- ⚠️ Never commit `.env` with real passwords
- ⚠️ Change default credentials immediately
