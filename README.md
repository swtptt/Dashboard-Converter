# Dashboard Converter

## Setup

1. Install dependencies with `npm install`.
2. Set these environment variables before starting the app:
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD`
   - `SESSION_SECRET` (use a long, random value)
3. Configure the MySQL connection in `utils/db.js` and ensure the required
   database and tables exist.
4. Start the app with `npm start`.

The app listens on port `3003`.

For PowerShell, set the variables in the current terminal before running
`npm start`:

```powershell
$env:ADMIN_USERNAME = "your-admin-name"
$env:ADMIN_PASSWORD = "your-admin-password"
$env:SESSION_SECRET = "a-long-random-secret"
npm start
```

Do not commit passwords, session secrets, uploaded files, or `node_modules`.
