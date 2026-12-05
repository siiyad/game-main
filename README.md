# Solara Vice

A 3D coastal open-world driving and action game built with React, TypeScript, and Babylon.js—playable directly in the browser with no backend required.

## Play Online via GitHub Pages

This repository includes an automatic GitHub Pages deployment workflow (`.github/workflows/deploy.yml`) and relative asset paths (`base: './'`).

1. Push this project to a public GitHub repository (on the `main` branch).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait ~1 minute for the **Deploy Solara Vice to GitHub Pages** workflow to finish, then share the published URL (`https://<your-username>.github.io/<your-repo>/`).

## Local Development

```bash
npm install
npm run dev
```

## Controls

- **W / A / S / D** or **Arrow Keys**: Move on foot / Drive
- **Space**: Jump (on foot) / Handbrake drift (driving)
- **Shift**: Sprint (on foot) / Nitro boost (driving)
- **E / F**: Enter or exit nearby vehicles
- **C**: Switch camera view
- **R**: Respawn / flip vehicle
- **M**: Open city map & missions
