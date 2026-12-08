# Deploy Sooq Online

Sooq is a standard Node.js server and can run on any host that supports Node.js. The only essential requirement is a **persistent disk**, because products, orders, and images are saved to files.

---

## Option 1 — Render (easiest; free for testing)

1. Create an account at [render.com](https://render.com).
2. Push the project to GitHub first (the repository can be public or private).
3. In Render, choose **New → Web Service**, then select the repository.
4. Configure the service:
   - Runtime: **Node**
   - Build Command: `npm install` (there are no external libraries, but you can leave this as is)
   - Start Command: `npm start`
5. In the **Disks** tab, add a disk:
   - Mount Path: `/opt/render/project/src/data`
   - Size: 1 GB (the smallest available)
   > Without this disk, all orders and images will be deleted whenever the service restarts.
6. Add a unique `ADMIN_PASSWORD` of at least 12 characters in the service's environment variables. If upgrading a database that still uses `admin1234`, set this before deploying so the server can replace the default password.
7. Deploy. Render will provide a URL such as `https://sooq-xxxx.onrender.com`.

> Note: The free plan sleeps after a period of inactivity, so the first visit after that may take a few seconds. For regular use, choose a small paid plan.

---

## Option 2 — Railway

1. Go to [railway.app](https://railway.app) and choose **New Project → Deploy from GitHub**.
2. Railway detects Node.js automatically. If asked for a Start Command, enter `npm start`.
3. Add a **Volume** and mount it at `/app/data`.
4. Add a unique `ADMIN_PASSWORD` of at least 12 characters to the service's environment variables before the first deployment.
   If upgrading a database that still uses `admin1234`, configure this variable before deploying.
5. Go to **Settings → Networking → Generate Domain** to get your site URL.

---

## Option 3 — Private server (DigitalOcean / Hetzner / Contabo)

This option is suitable if you want full control and a fixed monthly cost.

```bash
# On the server (Ubuntu)
sudo apt update && sudo apt install -y nodejs npm nginx
cd /var/www && git clone <repo> sooq && cd sooq
export ADMIN_PASSWORD='your-unique-password'
npm start   # for testing
```

Then keep the app running with pm2:

```bash
sudo npm i -g pm2
pm2 start server.js --name sooq
pm2 save && pm2 startup
```

Configure nginx as a reverse proxy:

```nginx
server {
    listen 80;
    server_name sooq.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
    }
}
```

Then enable free HTTPS with `sudo certbot --nginx -d sooq.example.com`.

If the app is reachable only through nginx and nginx overwrites `X-Forwarded-For`, set `TRUST_PROXY=true` so login throttling can use the visitor's address. Do not enable this when clients can connect directly to the Node.js server.

---

## Docker (optional)

```bash
docker build -t sooq .
docker run -d -p 3000:3000 -e ADMIN_PASSWORD='your-unique-password' -v "$(pwd)/data:/app/data" --name sooq sooq
```

The `-v` option mounts the `data` folder outside the container so your data persists.

---

## Post-deployment checklist

- [ ] Set a unique `ADMIN_PASSWORD` of at least 12 characters in the deployment environment
- [ ] Set the correct store name
- [ ] Set the correct InstaPay and Vodafone Cash details
- [ ] Set the WhatsApp number in international format (2010… without the `+`)
- [ ] Configure the shipping fee and free-shipping threshold
- [ ] Add your products and images to the empty catalog
- [ ] Place a test order from a phone and verify it appears in the admin dashboard
- [ ] Back up `data/` after the first real order

---

## Important operational notes

- **Backups:** Copy `data/db.json` and the `data/uploads/` folder regularly (or configure a cron job to back them up to Google Drive or a private GitHub repository).
- **Domain:** Connect a domain you own (Namecheap / GoDaddy) through your hosting provider's settings, then enable HTTPS.
- **Monitoring:** Hosting providers expose server logs. If orders stop working, check the logs first.
- **Updates:** Edit the files and push again with `git push`. Data in `data/` is unaffected as long as the persistent disk is configured correctly.
