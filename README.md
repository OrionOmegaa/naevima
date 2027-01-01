# Naevima

L'atelier de worldbuilding : cartes mentales, langues inventées et cartes du monde, à plusieurs et en direct.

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

## Mettre en ligne

GitHub garde le code mais ne peut pas faire tourner le serveur : GitHub Pages ne sert que des pages fixes. Le fichier `render.yaml` configure tout sur [Render](https://render.com) :

1. Crée un compte Render et relie-le à GitHub, en donnant accès à ce seul dépôt.
2. Clique sur **New > Blueprint**, choisis ce dépôt et valide.
3. Dans **Environment**, copie la valeur de `SIGNUP_CODE` : c'est le code à donner pour créer un compte.

Chaque envoi sur `main` est mis en ligne quand les tests passent. Le disque est indispensable : sans lui, tout disparaît à chaque redémarrage.

## Sécurité

- Mots de passe hachés (scrypt), sessions dans un cookie `HttpOnly`, essais limités.
- Chaque lecture et chaque écriture vérifie que la personne est membre du projet.
- Retirer quelqu'un coupe sa connexion et change le code d'invitation.
- Images vérifiées par leur contenu, taille limitée par projet.
- En ligne : HTTPS obligatoire, inscription sur code, serveur sans droits administrateur.
- Aucune dépendance externe dans le serveur.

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

Tout est dans le dossier `data/` (base SQLite et images). Arrête le site, copie ce dossier, et tu as une sauvegarde complète. Le bouton « Télécharger une sauvegarde » d'un projet exporte ses textes et ses cartes en JSON, sans les images.

## Mot de passe oublié

```
npm run reset-password -- "Pseudo"
```

## Le code

- `server/` : serveur HTTP, comptes, base de données, temps réel.
- `public/js/` : `board.js` (carte mentale), `language.js` et `grammar.js` (langues), `map.js`, `terrain.js`, `stamps.js` et `mapgen.js` (cartes), `themes.js` et `ambient.js` (ambiance).
- `npm test` lance les tests.
