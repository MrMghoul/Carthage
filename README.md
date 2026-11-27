# Carthage — application de gestion de restaurant

Prise de commandes par table (serveurs), écran cuisine, gestion du menu et des tables.

## Structure

| Dossier | Contenu | Hébergement |
|---|---|---|
| `backend/` | API Node.js + Express + TypeScript | Render : https://carthage.onrender.com |
| `mobile-app/` | App Expo (React Native), fonctionne sur iPhone, Android et navigateur web | Render (site statique) |

Base de données : PostgreSQL chez Neon (adresse dans `backend/.env`, jamais commité).

## Lancer en local

Backend :
```
cd backend
npm install
npm run dev
```

App (version web, ouvrir ensuite http://localhost:8081, ou http://<IP-du-PC>:8081 depuis le téléphone sur le même Wi-Fi) :
```
cd mobile-app
npm install
npx expo start --web
```

L'URL du backend utilisée par l'app est dans `mobile-app/src/config.ts`.

## Sécurité

Les routes `/api/menu`, `/api/tables` et `/api/orders` exigent un jeton de connexion
(`Authorization: Bearer <token>`), obtenu via `/api/auth/login` ou `/api/auth/register`.
Côté app, tous les appels passent par `apiFetch` (`mobile-app/src/api.ts`).

## Mettre en ligne la version web (Render, site statique)

- Root Directory : `mobile-app`
- Build Command : `npm ci && npx expo export --platform web`
- Publish Directory : `dist`
- Redirects/Rewrites : source `/*`, destination `/index.html`, action **Rewrite**
