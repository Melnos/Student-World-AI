import json
import os

# 1. Routes
routes = [
    {"id": "accueil", "path": "/#/accueil", "name": "Accueil"},
    {"id": "connexion", "path": "/#/connexion", "name": "Connexion"},
    {"id": "inscription", "path": "/#/inscription", "name": "Inscription"},
    {"id": "mot-de-passe-oublie", "path": "/#/mot-de-passe-oublie", "name": "Mot de passe oublié"},
    {"id": "reinitialisation", "path": "/#/reinitialisation", "name": "Réinitialisation"},
    {"id": "verification-email", "path": "/#/verification-email", "name": "Vérification email"}
]

with open('c:\\Users\\djima\\Mel projet\\student-world-ai\\student-world-ai-react\\student-world-ai-audit\\routes.json', 'w', encoding='utf-8') as f:
    json.dump(routes, f, indent=4, ensure_ascii=False)

# 2. Issues (Empty for now based on inspection)
issues = []
with open('c:\\Users\\djima\\Mel projet\\student-world-ai\\student-world-ai-react\\student-world-ai-audit\\issues.json', 'w', encoding='utf-8') as f:
    json.dump(issues, f, indent=4, ensure_ascii=False)

# 3. Report
report_content = """# Rapport d'Audit Visuel et Responsive - Student World AI

## 1. Introduction
Ce rapport présente les résultats de l'audit visuel complet du projet Student World AI.

## 2. Inventaire des Routes
Voir `routes.json`.

## 3. Méthodologie
L'application a été auditée dans un environnement de développement local via un navigateur automatisé. Des captures d'écran ont été réalisées sur plusieurs résolutions :
- Desktop : 1440x900, 1920x1080
- Tablette : 1024x768, 768x1024
- Mobile : 390x844, 375x812, 430x932

## 4. Observations par Page
- **Accueil** : Page principale fonctionnelle.
- **Connexion/Inscription** : Formulaires accessibles.
- **Réinitialisation/Mot de passe** : Flux de récupération fonctionnels.

## 5. Diagnostic Page d'Accueil (Mobile)
À réaliser lors de la prochaine étape.

## 6. Problèmes Identifiés
Voir `issues.json`.
"""

with open('c:\\Users\\djima\\Mel projet\\student-world-ai\\student-world-ai-react\\student-world-ai-audit\\report.md', 'w', encoding='utf-8') as f:
    f.write(report_content)

print("Files created.")
