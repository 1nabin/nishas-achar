# Nisha's Achar — Authentic Nepali Achar Web Application

A responsive, zero-build-step static web application for **Nisha's Achar**, featuring **30 authentic Nepali Achar** varieties with **Chicken Achar (Kukhura ko Achar)** and **Fish Achar (Machha ko Achar)** showcased at the top.

## Folder Structure

```text
nishas-achar/
├── index.html          # Main application entry point
├── css/
│   └── styles.css      # Custom styling & Nepali Dhaka geometric accent
├── js/
│   ├── data.js         # 30 Nepali Achar catalog (Chicken & Fish #1 & #2) + pairings
│   └── app.js          # Filtering, search, favorites, modals, cart & order checkout
├── assets/             # Optimized product and hero food photography
├── .nojekyll           # Ensures GitHub Pages serves all files cleanly
└── README.md           # Deployment instructions
```

## Deploy to GitHub Pages (Free Public Hosting)

1. **Create a new repository on GitHub** (e.g., `nishas-achar`) and make it **Public**.
2. **Upload or push this entire folder's contents** to the root of the repository:
   ```bash
   cd nishas-achar
   git init
   git add .
   git commit -m "Initial launch of Nisha's Achar web app"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USERNAME>/nishas-achar.git
   git push -u origin main
   ```
3. **Enable GitHub Pages**:
   - Open your repository on GitHub → **Settings** → **Pages**.
   - Under **Build and deployment** → **Source**, choose **Deploy from a branch**.
   - Select **Branch: `main`** and **Folder: `/ (root)`**, then click **Save**.
4. Wait ~1 minute and your live site will be public at:
   `https://<YOUR_USERNAME>.github.io/nishas-achar/`

## Alternative 1-Click Public Deploys

- **Netlify Drop**: Drag and drop the `nishas-achar` folder directly onto [app.netlify.com/drop](https://app.netlify.com/drop).
- **Vercel**: Import your GitHub repository at [vercel.com/new](https://vercel.com/new) — no build command needed (Output Directory: `.`).
