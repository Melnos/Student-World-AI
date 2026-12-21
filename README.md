# Student World AI

Application React/Vite utilisant Firebase Authentication, Cloud Firestore et Firebase Hosting. Les opérations sécurisées ainsi que l’assistant IA et les fichiers de la bibliothèque sont servis par le backend Express hébergé sur Render. Les fichiers sont stockés dans Supabase Storage.

## Développement local

```powershell
npm install
npm run dev
```

Copier `.env.example` vers `.env` et renseigner les paramètres Firebase Web, Supabase et l’URL du backend Render. Les valeurs `VITE_*` sont intégrées au navigateur : elles ne doivent contenir aucun secret. La clé Supabase côté client doit être la clé anon/publishable, jamais la clé service role.

Vérifier le build avant déploiement :

```powershell
npm run build
```

## Firebase (forfait Spark)

Dans la console Firebase :

1. Activer **Authentication > Sign-in method > Email/Password**, **Google** et **GitHub**. Configurer les identifiants OAuth GitHub et autoriser les domaines du site.
2. Créer Cloud Firestore.
3. Déployer l’hébergement et les règles Firestore :

   ```powershell
   npm run build
   firebase deploy --only hosting,firestore:rules
   ```

Les règles Firestore refusent les accès directs depuis le navigateur. Les données sont lues et modifiées par le backend Render avec Firebase Admin. Aucune Cloud Function ni Firebase Storage n’est utilisé.

## Backend Express sur Render

Configurer le service Render avec le dossier racine `backend`, la commande de démarrage `npm start` et Node.js 22 ou plus récent. Ajouter les variables d’environnement suivantes dans Render :

- `FIREBASE_SERVICE_ACCOUNT_JSON` : JSON du compte de service Firebase du projet (secret).
- `SUPERADMIN_EMAIL` : adresse autorisée à obtenir le rôle super administrateur lors de son premier provisionnement.
- `OPENAI_API_KEY` : clé privée du fournisseur compatible OpenAI (secret).
- `OPENAI_BASE_URL` : facultatif, par défaut `https://api.openai.com/v1`.
- `OPENAI_MODEL` : facultatif, par défaut `gpt-4o-mini`.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` : secrets utilisés pour les opérations Storage signées.
- `SUPABASE_BUCKET` : nom du bucket Supabase, par défaut `library`.
- `CORS_ORIGIN` : origine exacte du site Firebase Hosting.

Le backend assure le provisionnement des profils et rôles, la lecture/écriture des données partagées, les opérations d’administration, les liens d’upload/téléchargement signés de Supabase et la route `/api/ai/chat`. Toutes les routes sensibles vérifient le jeton Firebase ID; l’assistant valide aussi le statut actif du compte. L’URL publique du service Render doit être définie comme `VITE_API_BASE_URL` dans les variables de build de Hosting (ou dans `.env` avant `npm run build`).

## Supabase Storage

Créer un bucket privé (par défaut `library`) avec une limite de fichier de 30 Mo. L’application ne requiert pas de politique publique : Render utilise la clé service role pour générer des liens temporaires d’upload et de téléchargement, après vérification de l’identité Firebase et des métadonnées. Dans les variables de build Vite, configurer `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (clé publique anon/publishable) et `VITE_SUPABASE_BUCKET`. Ne jamais exposer `SUPABASE_SERVICE_ROLE_KEY` au navigateur.

## Authentification et migration

- E-mail/mot de passe, vérification, réinitialisation et OAuth Google/GitHub restent gérés par Firebase Authentication.
- Les comptes Firebase existants doivent se reconnecter pour provisionner/actualiser leur profil et leur rôle dans Firestore. Les anciens mots de passe locaux ne sont pas transférables.
- Les anciens dépôts encore présents uniquement dans IndexedDB du navigateur sont téléversés vers Supabase lorsque leur propriétaire se reconnecte sur ce navigateur.
- Les fichiers déjà enregistrés dans Firebase Storage ne sont pas transférés automatiquement; il faut les copier une fois vers le bucket Supabase avant de retirer l’ancien bucket.
