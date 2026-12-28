# Deploy Coin Dekho to Singapore (Zero-Delay Guide)

All deployment files are pre-configured for **Singapore** (`sin` / `singapore`) so Binance Alpha API latency is minimal and alerts trigger fast.

## Option 1: Fly.io Singapore (Recommended — Always-On, Persistent SQLite)
`auto_stop_machines = "off"` is already set in `fly.toml` so your 24/7 alert engine never sleeps.

```bash
# Install flyctl, then:
fly auth login
fly volumes create coindekho_data --region sin --size 1
fly deploy
```
Your live URL will be: `https://coin-dekho.fly.dev`

## Option 2: Oracle Cloud Always Free (Singapore `ap-singapore-1`, 100% Free Forever, No Sleep)
1. Create a free Ubuntu ARM VM (`VM.Standard.A1.Flex`, 1–4 OCPU, 6–24 GB RAM) in **Singapore (`ap-singapore-1`)**.
2. Open port `3000` (or `80`/`443` with Caddy/Nginx).
3. Copy this folder and run:
   ```bash
   docker build -t coin-dekho .
   docker run -d --name coin-dekho --restart unless-stopped \
     -p 3000:3000 -v $(pwd)/data:/data coin-dekho
   ```

## Option 3: Render Free Tier (Singapore)
1. Push this repo to GitHub and connect it on Render → **New Blueprint** (`render.yaml`).
2. Region is pre-set to **Singapore**.
   - *Note:* Render's free tier sleeps after 15 minutes of inactivity (causing startup delay) and uses an ephemeral filesystem; for 24/7 zero-delay alerts and persistent SQLite, prefer **Fly.io** or **Oracle Cloud Always Free**.

## Connect the Android APK
1. Install `public/downloads/CoinDekho.apk` on your Android phone.
2. Paste your live Singapore URL (e.g. `https://coin-dekho.fly.dev`) and tap **Connect & Launch**.
3. Clicking any pop-up alert or **Open on Binance** link opens the exact Alpha coin directly in the Binance app.
