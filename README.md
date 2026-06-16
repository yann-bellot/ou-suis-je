# ouSuisJe

Outil local et prive de suivi du temps passe sur l'ordinateur (macOS) : un daemon
enregistre l'application/fenetre active (avec une categorie : Travail,
Communication, Distraction, Autre), et un dashboard web local affiche des
visualisations par jour, semaine et mois.

Toutes les donnees restent en local dans `~/.ousuisje/activity.db` (SQLite).
Aucune connexion reseau n'est necessaire au fonctionnement (Chart.js est
fourni dans `static/`).

## Installation

```bash
cd /Users/yannbellot/Documents/projets/ouSuisJe
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

## Permissions macOS

Pour que le tracker puisse lire le titre des fenetres actives, il faut
autoriser Terminal (ou l'app qui lance Python) dans :

`Reglages Systeme > Confidentialite et securite > Enregistrement d'ecran`

et idealement aussi dans `Accessibilite`. Au premier lancement, macOS devrait
demander cette permission automatiquement ; sinon, ajoutez Terminal
manuellement et relancez le tracker.

## Categories

Le fichier `categories.json` mappe les applications et des motifs de titre de
fenetre (utile pour les onglets de navigateur) vers une categorie :
`Travail`, `Communication`, `Distraction`, `Autre`. Modifiez-le librement,
les changements sont pris en compte automatiquement par le tracker (pas
besoin de le relancer).

## Lancer le tracker manuellement (test)

```bash
source venv/bin/activate
python tracker.py
```

Laissez tourner quelques minutes en changeant d'application, puis arretez
avec Ctrl+C. Les logs d'erreurs sont dans `~/.ousuisje/tracker.log`.

## Lancer le dashboard

```bash
source venv/bin/activate
python dashboard.py
```

Puis ouvrir [http://localhost:5050](http://localhost:5050).

## Demarrage automatique a la connexion (launchd)

```bash
cp com.ousuisje.tracker.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.ousuisje.tracker.plist
```

Verifier que ca tourne :

```bash
launchctl list | grep ousuisje
```

Pour desactiver :

```bash
launchctl unload ~/Library/LaunchAgents/com.ousuisje.tracker.plist
rm ~/Library/LaunchAgents/com.ousuisje.tracker.plist
```

Les sorties du tracker en arriere-plan sont dans `~/.ousuisje/tracker.out.log`
et `~/.ousuisje/tracker.err.log`.
