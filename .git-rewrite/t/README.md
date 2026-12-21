# Student World AI

Application React en français, structurée autour des 21 écrans prévus pour Student World AI et de son identité visuelle : vert profond, accents orange, typographies éditoriales et navigation par espaces.

## Démarrer

```sh
npm install
npm run dev
```

Le navigateur ouvre l’application locale. Pour vérifier le bundle de production :

```sh
npm run build
npm run preview
```

## Écrans

- Accueil public et connexion/inscription.
- Tableau de bord, opportunités, détail d’offre vérifiée, suivi des candidatures, concours et calendrier.
- Bibliothèque, espace de travail, assistant IA et simulateur d’entretien.
- Entraide, groupes d’étude, progression et notifications.
- Profil, paramètres, espace organisation, candidatures reçues et administration.

La navigation est accessible depuis le menu latéral et chaque écran possède une route `#/...` partageable ou rechargeable.

## Limites de cette version

Les données de démonstration sont conservées dans le stockage local du navigateur. Le profil n’est pas encore un compte sécurisé : il n’y a ni authentification, ni synchronisation, ni messagerie partagée, ni rôles réellement protégés. Les offres restent vides tant qu’elles n’ont pas été vérifiées et ajoutées; aucun organisme ni financement fictif n’est présenté comme réel. L’assistant IA, les notifications courriel et les flux de candidatures d’organisations sont des interfaces locales, sans service distant connecté. La 3D n’est pas incluse.

## Comptes, rôles et espaces (version locale)

Quatre rôles : étudiant, organisation, administrateur, super administrateur. Chaque rôle a son propre espace et sa propre navigation.

- **Inscription** : seuls « étudiant » et « organisation » sont proposés. Aucun choix d'inscription ne donne un rôle d'administration.
- **Connexion** : e-mail et mot de passe. Le rôle est lu dans le compte enregistré, puis l'utilisateur est dirigé vers son espace (étudiant : tableau de bord ; organisation : espace organisation ; administrateurs : administration).
- **Pages d'authentification** : inscription, connexion, vérification de l'e-mail, mot de passe oublié, réinitialisation, déconnexion. Les sessions expirent après 12 heures.
- **Super administrateur** : copie `.env.example` en `.env.local`, renseigne `VITE_SUPERADMIN_EMAIL`, redémarre, puis crée un compte avec cette adresse. Il peut ensuite créer des administrateurs depuis « Administrateurs ».
- **Filières** : 30 familles et une option « Autre », avec recherche et spécialité précise (`src/families.ts`).
- **Circuit complet** : une organisation publie une offre, un administrateur la valide, elle apparaît chez les étudiants, un étudiant postule, l'organisation voit la candidature.

### Important : sécurité
Cette version enregistre tout dans le navigateur. Les mots de passe sont hachés (SHA-256 avec sel), mais les rôles et les permissions **ne sont pas protégés côté serveur** : quelqu'un qui modifie le stockage de son navigateur peut contourner l'interface. Les codes de confirmation et de réinitialisation sont affichés à l'écran (aucun e-mail n'est envoyé).
Pour la production, ces éléments doivent passer par le backend (AWS Cognito avec groupes, règles d'autorisation AWS Amplify, envoi d'e-mails).

## Photos de l'accueil
Les photos viennent de Pexels et Unsplash et changent à chaque visite. Pour ne plus dépendre d'internet : `npm run photos` les télécharge dans `src/assets/landing`. Supprime ensuite celles qui ne te plaisent pas. La liste est dans `src/photo-list.json`.
