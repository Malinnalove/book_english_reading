# reading-api (Cloudflare Worker)

This Worker is the backend API for auth/data sync/AI translation.

## 1) Login Cloudflare (one-time, on your machine)

```bash
npx wrangler login
```

## 2) Set secrets

```bash
npx wrangler secret put AUTH_SECRET
npx wrangler secret put TURSO_DATABASE_URL
npx wrangler secret put TURSO_AUTH_TOKEN
npx wrangler secret put DEEPSEEK_API_KEY
```

## 3) Deploy

```bash
npm run deploy
```

After deployment, copy the Worker URL and set it in frontend `local.env`:

```env
VITE_API_BASE_URL=https://<worker-name>.<subdomain>.workers.dev
```
