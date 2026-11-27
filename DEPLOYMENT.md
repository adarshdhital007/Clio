# Clio Deployment Guide

## Authentication Setup

Clio now includes password protection to control access to the application.

### Environment Variables

Before deploying, set these environment variables in your hosting platform (Vercel/Cloudflare Pages):

```bash
VITE_AUTH_USERNAME=your_username
VITE_AUTH_PASSWORD=your_secure_password
```

### Local Development

1. The root `.env` file already contains the authentication variables. Edit it and set your credentials:
   ```bash
   # In /Users/adarsh/Desktop/Clio/.env
   VITE_AUTH_USERNAME=admin
   VITE_AUTH_PASSWORD=your_password
   ```

2. Start the dev server:
   ```bash
   cd /path/to/Clio
   pnpm dev
   ```

**Note:** The `.env` file is git-ignored. Never commit it with real credentials.

### Security Features

The authentication system includes:

- **Session-based authentication**: Valid for 24 hours
- **Environment variable credentials**: Never hardcoded in the app
- **Anti-tamper protection**:
  - Detects and blocks developer tools (F12, Inspect Element)
  - Prevents right-click context menu
  - Monitors for window size changes indicating dev tools
  - Clears session immediately when tampering is detected
- **No bypass**: The app renders nothing until authenticated
- **Session storage**: Credentials verified client-side against ENV

### Deployment to Vercel

1. Push your code to GitHub (make sure `.env.local` is not committed)

2. Import your repository to Vercel

3. Add environment variables in Vercel dashboard:
   - Go to Project Settings > Environment Variables
   - Add `VITE_AUTH_USERNAME` = your username
   - Add `VITE_AUTH_PASSWORD` = your password
   - Apply to Production, Preview, and Development

4. Deploy

### Deployment to Cloudflare Pages

1. Push your code to GitHub

2. Create a new Pages project

3. Build settings:
   - Build command: `cd web && pnpm build:site`
   - Build output directory: `web/app/dist`

4. Environment variables:
   - Add `VITE_AUTH_USERNAME`
   - Add `VITE_AUTH_PASSWORD`
   - Add `VITE_PARTY_SERVER_URL` (required)

5. Deploy

### Changing Credentials

To change the username or password after deployment:

1. Update the environment variables in your hosting platform
2. Redeploy the application
3. All existing sessions will become invalid with the new credentials

### Security Notes

- **Never commit `.env`** - it's git-ignored and contains sensitive credentials
- Use strong passwords (mix of letters, numbers, symbols)
- Change default credentials immediately before first deployment
- The authentication is client-side with ENV verification
- Environment variables are loaded from the root `.env` file during build
- For production use, consider server-side authentication middleware

### Troubleshooting

**"Auth credentials not configured" error:**
- Check that environment variables are set correctly in your hosting platform
- Ensure variable names match exactly: `VITE_AUTH_USERNAME` and `VITE_AUTH_PASSWORD`
- Redeploy after adding/changing variables

**Session expires too quickly:**
- Default duration is 24 hours
- Modify `SESSION_DURATION` in `AuthGuard.tsx` if needed

**Cannot access dev tools:**
- This is intentional for security
- To disable during development, comment out the tamper detection in `AuthGuard.tsx`
