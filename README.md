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

- **Comptes** : l'inscription crée une demande ; un **gérant** doit la valider
  (app : menu ⋯ › Gérer les comptes) avant la première connexion.
- **Rôles** : Service (`serveur` en base) prend les commandes et encaisse ; Cuisine voit les
  commandes ; le gérant gère en plus le menu, les tables et les comptes.
- **Jetons** : routes protégées par `Authorization: Bearer <token>` (30 jours, renouvelé à
  chaque ouverture via `/api/auth/me`). Le compte est relu en base à chaque requête :
  un compte supprimé est déconnecté immédiatement.
- **Clé `JWT_SECRET`** : longue valeur aléatoire obligatoire (le serveur refuse de démarrer
  sinon), à définir dans `backend/.env` et dans les variables d'environnement Render.
- **Prix** : toujours repris du menu en base, jamais de l'app.
- **Connexion** : 8 essais ratés par compte (30 par adresse) bloquent 15 minutes.

Nommer un gérant (le premier, ou un autre) :
```
cd backend
npm run build
npm run make-admin -- "Nom d'utilisateur"
```

Côté app, tous les appels passent par `apiFetch` (`mobile-app/src/api.ts`).

## Serveur toujours prêt pendant les heures d'ouverture

L'offre gratuite de Render endort le serveur après 15 minutes sans appel (réveil : jusqu'à
une minute). Pour l'éviter, gratuitement :
- de 10 h à 23 h (heure de Paris), le serveur s'appelle lui-même s'il n'a reçu aucun appel
  depuis 10 minutes (`backend/src/keepAwake.ts`) ;
- chaque matin vers 9 h 50, GitHub le réveille (`.github/workflows/reveil-serveur.yml`,
  lançable à la main dans l'onglet Actions de GitHub).

Pour changer les horaires : `OPEN_HOUR` / `CLOSE_HOUR` dans `keepAwake.ts`, et les heures
`cron` du fichier GitHub (en UTC).

## Mettre en ligne la version web (Render, site statique)

- Root Directory : `mobile-app`
- Build Command : `npm ci && npx expo export --platform web`
- Publish Directory : `dist`
- Redirects/Rewrites : source `/*`, destination `/index.html`, action **Rewrite**
