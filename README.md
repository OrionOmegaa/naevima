<div align="center">

<img src="docs/accueil.jpg" alt="Page d'accueil de Naevima : le titre en lettres gothiques sur des courbes de niveau" width="100%">

# Naevima

**L'atelier où votre monde prend forme : ses idées, ses langues et ses terres.**

À plusieurs, en direct, depuis un navigateur.

[![Tests](https://github.com/OrionOmegaa/naevima/actions/workflows/ci.yml/badge.svg)](https://github.com/OrionOmegaa/naevima/actions/workflows/ci.yml)
![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-2e9e8f)
![Aucune dépendance côté serveur](https://img.shields.io/badge/dépendances_serveur-0-e4572e)
![Hébergement Cloudflare](https://img.shields.io/badge/Cloudflare-offre_gratuite-c9982a)

[Découvrir](#ce-quon-peut-y-faire) · [Lancer](#lancer-le-site) · [Mettre en ligne](#mettre-en-ligne-gratuitement-cloudflare) · [Sécurité](#sécurité) · [Le code](#le-code)

</div>

## Ce qu'on peut y faire

### Poser ses idées

Notes, images, titres et zones se placent librement et se relient d'un geste. Un portail mène d'une carte mentale à une langue ou à une carte du monde.

<img src="docs/carte-mentale.jpg" alt="Carte mentale : des notes colorées reliées par des flèches et un portail vers une carte" width="100%">

### Inventer des langues

Autant de langues que tu veux, chacune avec :

- un **dictionnaire** trié selon l'alphabet de la langue ;
- un **Bescherelle** : décris un modèle, toutes les formes se remplissent, exceptions comprises ;
- des **lettres** à dessiner soi-même ;
- une **traduction** mot à mot dans les deux sens, et un **générateur de mots** qui respecte les sonorités choisies.

<img src="docs/langue.jpg" alt="Tables de conjugaison d'un verbe inventé au présent, au passé et au futur" width="100%">

### Dessiner des mondes

Peins une terre et la côte se découpe toute seule. Ajoute biomes, montagnes, rivières, routes et villes, ou laisse Naevima générer un monde avec des noms tirés d'une de tes langues. Les donjons et les villes se dessinent sur grille, et tout s'exporte en PNG.

<img src="docs/monde.jpg" alt="Carte d'un continent avec montagnes, forêts, villes et îles" width="100%">

### Et aussi

- **À plusieurs en direct** : chacun voit apparaître les changements des autres.
- **Sept ambiances** : Abysse, Braise, Orage, Vélin, Canopée, Givre et Aurore, avec leurs effets animés.
- **Sauvegardes complètes**, images comprises, à réimporter où tu veux.

## Lancer le site

Il faut Node.js 24 ou plus récent. Il n'y a rien d'autre à installer.

```
npm start
```

Puis ouvre http://localhost:4870, crée ton compte et ton projet. Le code d'invitation est en bas de la page d'accueil du projet.

## Y jouer à deux

Par défaut, le site n'est visible que depuis ton ordinateur.

- **Même Wi-Fi** : lance `$env:HOST='0.0.0.0'; npm start` dans PowerShell, puis ton ami ouvre `http://<adresse IP de ton PC>:4870`.
- **Chacun chez soi** : mets-le en ligne (ci-dessous).

## Mettre en ligne gratuitement (Cloudflare)

Le site tient dans l'offre gratuite de Cloudflare, sans que ton PC reste allumé. Il faut un compte sur [cloudflare.com](https://dash.cloudflare.com/sign-up), puis, une seule fois :

```
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put SIGNUP_CODE
```

La dernière commande demande le code d'inscription : invente une phrase d'au moins 12 caractères et donne-la à ton ami. Tant qu'il manque, le site refuse de s'ouvrir. Ensuite, `npx wrangler deploy` suffit pour publier une nouvelle version.

Pour emmener un projet déjà commencé : « Options du projet > Télécharger une sauvegarde » sur l'ancien site, puis « Importer une sauvegarde » sur le nouveau. Les comptes, la corbeille et l'équipe ne suivent pas.

Limites de l'offre gratuite : 100 000 requêtes par jour et 1 Go par base (les images sont arrêtées à 800 Mo). Au-delà, le site se bloque jusqu'au lendemain.

**Autre possibilité, payante** : `render.yaml` configure le site sur [Render](https://render.com) avec un disque (New > Blueprint, puis copier `SIGNUP_CODE` dans Environment).

## Sécurité

- Mots de passe hachés : scrypt sur le serveur, ou PBKDF2 (600 000 tours) dans le navigateur sur Cloudflare, où le mot de passe ne quitte jamais l'appareil. Sessions dans un cookie `HttpOnly`, essais limités.
- Chaque lecture et chaque écriture vérifie que la personne est membre du projet.
- Retirer quelqu'un coupe sa connexion et change le code d'invitation.
- Images vérifiées par leur contenu, taille limitée par projet.
- En ligne : HTTPS obligatoire, inscription sur code, serveur sans droits administrateur.
- Aucune dépendance externe dans le serveur (`wrangler` ne sert qu'à publier et à tester).

Ne mets jamais `data/` ni un code secret dans GitHub. Active la double authentification sur GitHub et sur l'hébergeur : ces comptes donnent accès à tout.

| Réglage | Rôle | Par défaut |
| --- | --- | --- |
| `PORT` | Port du site | `4870` |
| `HOST` | `0.0.0.0` pour l'ouvrir au réseau | `127.0.0.1` |
| `DATA_DIR` | Dossier des données | `data/` |
| `SIGNUP_CODE` | Code demandé pour créer un compte (12 caractères minimum en ligne) | aucun |
| `PUBLIC_MODE` | `1` en ligne : HTTPS et code obligatoires | désactivé |
| `PROXY_HOPS` | Nombre de relais de l'hébergeur devant le site, pour connaître la vraie adresse des visiteurs | `1` en ligne |
| `PROJECT_MB` | Place pour les images, par projet | `500` |

## Sauvegardes

« Télécharger une sauvegarde », dans les options d'un projet, enregistre ses textes, ses cartes et ses images dans un fichier que « Importer une sauvegarde » sait relire. Fais-le de temps en temps, surtout en ligne.

Sur ton PC, tout est aussi dans le dossier `data/` : arrête le site et copie ce dossier.

## Mot de passe oublié

```
npm run reset-password -- "Pseudo"
```

Sur Cloudflare : lance `npx wrangler secret put RESET_CODE` et donne `Pseudo:un-code-de-12-caracteres-ou-plus`. La personne choisit « Créer un compte » avec le même pseudo, ce code et un nouveau mot de passe. Puis efface le réglage avec `npx wrangler secret delete RESET_CODE`.

## Le code

- `server/` : `app.js` (le cœur, commun), `server.js` (avec Node), `worker.js` (sur Cloudflare), `auth.js`, `schema.js`.
- `public/js/` : `board.js` (carte mentale), `language.js` et `grammar.js` (langues), `map.js`, `terrain.js`, `stamps.js` et `mapgen.js` (cartes), `themes.js` et `ambient.js` (ambiance).
- `npm test` lance les tests, ceux de la version Cloudflare après un `npm install`.
