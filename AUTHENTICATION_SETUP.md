# Authentication Setup Complete ✅

## What Was Done

### 1. Environment Variables Location
- **All environment variables** are now in the root `.env` file: `/Users/adarsh/Desktop/Clio/.env`
- Removed duplicate `web/app/.env.local` file
- Updated Vite config to read from root `.env`

### 2. Authentication System
Created `web/app/src/components/AuthGuard.tsx` with:
- Username/password authentication from ENV
- 24-hour session duration
- SessionStorage-based session management
- **Anti-tamper protection:**
  - Blocks F12 and DevTools keyboard shortcuts
  - Prevents right-click context menu
  - Detects when DevTools are opened via window size monitoring
  - Clears session immediately when tampering detected
  - App renders nothing until authenticated

### 3. Integration
- Added `AuthGuard` wrapper in `web/app/src/main.tsx`
- Wraps entire app - no content visible without authentication

### 4. Security Features
✅ Credentials stored in environment variables only  
✅ No hardcoded passwords in code  
✅ Session-based authentication  
✅ Tamper protection  
✅ Git-ignored `.env` file  
✅ Client-side verification against ENV  

## Current Configuration

**Location:** `/Users/adarsh/Desktop/Clio/.env`

```bash
# Authentication - Change these before deploying!
VITE_AUTH_USERNAME=admin
VITE_AUTH_PASSWORD=your_secure_password_here
```

## Next Steps

### 1. Set Your Password
```bash
# Edit the root .env file
nano /Users/adarsh/Desktop/Clio/.env
```

Change:
```bash
VITE_AUTH_USERNAME=your_username
VITE_AUTH_PASSWORD=your_actual_secure_password
```

### 2. Test Locally
```bash
cd /Users/adarsh/Desktop/Clio
pnpm dev
```

Visit `http://localhost:5173` - you should see the login screen.

### 3. Deploy to Vercel

**A. Push to GitHub**
```bash
cd /Users/adarsh/Desktop/Clio
git init
git add .
git commit -m "Add authentication and rename to Clio"
git branch -M main
git remote add origin <your-github-repo-url>
git push -u origin main
```

**B. Configure Vercel**
1. Import repository to Vercel
2. Go to Project Settings > Environment Variables
3. Add these variables:
   ```
   VITE_AUTH_USERNAME = your_username
   VITE_AUTH_PASSWORD = your_password
   VITE_PARTY_SERVER_URL = (required for Listen Together)
   ```
4. Apply to: Production, Preview, Development
5. Deploy

### 4. Deploy to Cloudflare Pages

**A. Build Settings**
- Build command: `cd web && pnpm build:site`
- Build output: `web/app/dist`
- Root directory: `/`

**B. Environment Variables**
Add in Cloudflare Pages Settings:
```
VITE_AUTH_USERNAME = your_username
VITE_AUTH_PASSWORD = your_password
VITE_PARTY_SERVER_URL = (required)
```

## File Structure

```
Clio/
├── .env                              # Main environment file (git-ignored)
├── .gitignore                        # Ignores .env files
├── AUTHENTICATION_SETUP.md           # This file
├── DEPLOYMENT.md                     # Deployment guide
├── ENV_SETUP.md                      # Environment variables reference
└── web/
    └── app/
        ├── .env.example              # Example env file (reference only)
        ├── vite.config.ts            # Reads from root .env
        └── src/
            ├── main.tsx              # AuthGuard integrated here
            └── components/
                └── AuthGuard.tsx     # Authentication component
```

## Security Notes

⚠️ **IMPORTANT:**
- The root `.env` file is git-ignored
- Never commit `.env` with real credentials
- Change default password before deploying
- Use strong passwords (letters + numbers + symbols)

✅ **Safe to commit:**
- `.env.example` (no real credentials)
- All other files

❌ **Never commit:**
- `.env`
- `.env.local`
- Any file with real passwords

## Testing Authentication

1. Start dev server: `pnpm dev`
2. Open `http://localhost:5173`
3. You should see login screen
4. Enter credentials from your `.env` file
5. App loads after successful authentication
6. Try opening DevTools (F12) - session should clear

## Troubleshooting

**"Auth credentials not configured" error:**
- Check `.env` file exists in root directory
- Verify `VITE_AUTH_USERNAME` and `VITE_AUTH_PASSWORD` are set
- Restart dev server after changing `.env`

**Login not working:**
- Check credentials match exactly what's in `.env`
- Clear browser cache and sessionStorage
- Check browser console for errors

**Session expires immediately:**
- Check if you have DevTools open (this is intentional for security)
- Default session duration is 24 hours

## Customization

**Change session duration:**
Edit `web/app/src/components/AuthGuard.tsx`:
```typescript
const SESSION_DURATION = 24 * 60 * 60 * 1000; // Change this value
```

**Disable anti-tamper during development:**
Comment out the tamper detection in `AuthGuard.tsx` (lines 60-105).

**Re-enable for production build.**

## Support

For deployment issues, see `DEPLOYMENT.md`  
For environment variable reference, see `ENV_SETUP.md`
