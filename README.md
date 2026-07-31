<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/143fb7ab-5b96-45f0-b54f-03da94d0cdec

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

---

## Chosen defaults for scaffold

Target: Browser (React + Vite). Recommended deployment: Vercel or Netlify.

Quick start (already present in repo):

1. Install

```bash
npm install
```

2. Run development server

```bash
npm run dev
```

3. Build for production

```bash
npm run build
```

4. Preview production build

```bash
npm run serve
```

Vercel deployment

- Connect this repository to Vercel and set the framework preset to `Vite`.
- Build command: `npm run build`
- Output directory: `dist`

Next recommended tasks

- Implement a lightweight backend (Node/Express or serverless) for persisting teacher-parent threads and attachments.
- Add authentication (school parent accounts) and permissions.
- Optionally enable PWA support for offline messaging and installability.

If you want, I can scaffold a basic backend API and wire the `ParentTeacherCommunication` component to it. Reply "Proceed" to continue.
