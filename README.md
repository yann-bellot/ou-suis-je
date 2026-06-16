# ouSuisJe

Outil de suivi du temps passe sur ordinateur, concu pour les freelances qui
veulent comprendre ou partent leurs journees.

**Tout est local et prive.** Le tracker tourne en arriere-plan sur ta machine,
les donnees sont stockees dans un fichier SQLite sur ton disque
(`~/.ousuisje/activity.db`), et le dashboard est un serveur web local.
Aucune donnee ne quitte ton ordinateur, aucune connexion reseau n'est requise.


## Comment ca marche

```
  [tracker.py]                    [dashboard.py]
  tourne en fond          tu le lances quand tu veux
  via launchd                  python dashboard.py
       |                               |
       | ecrit toutes les 5s           | lit a la demande
       v                               v
  ~/.ousuisje/activity.db    http://localhost:5050
       (SQLite, local)          (graphiques jour /
                                 semaine / mois)
```

### Le tracker

- Tourne en permanence en arriere-plan (daemon macOS via launchd)
- Interroge le systeme toutes les **5 secondes** pour savoir quelle app
  et quelle fenetre sont au premier plan
- Detecte l'inactivite (pas de frappe/clic depuis 2 min) : la session est
  cloturee, le temps idle n'est pas compte
- Identifie l'activite (nom de l'app, ou site Chrome detecte via le titre
  de la fenetre) et l'enregistre en base

### Le dashboard

- Petit serveur web Flask que tu lances manuellement quand tu veux
  consulter tes stats
- Lit `activity.db` et sert les donnees via une API JSON
- Interface avec trois vues : **Jour** (timeline + repartition horaire),
  **Semaine** (bilan par jour), **Mois** (heatmap calendrier + totaux)
- Fermer le terminal arrete le serveur, les donnees ne sont pas affectees


## Installation et premier lancement

### 1. Dependances Python

Depuis le dossier du projet :

```bash
python3 -m venv --copies venv
source venv/bin/activate
pip install -r requirements.txt
```

> Le flag `--copies` cree un binaire Python independant dans `venv/bin/python3`,
> ce qui permet d'accorder les permissions macOS uniquement a ce projet.

### 2. Activer le tracker au demarrage

Cette commande enregistre le tracker aupres de macOS (launchd) et le
demarre immediatement :

```bash
cp com.ousuisje.tracker.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.ousuisje.tracker.plist
```

A partir de maintenant, **le tracker se relance automatiquement a chaque
connexion** sans rien faire. Tu n'as plus a y penser.

Pour verifier qu'il tourne :

```bash
launchctl list | grep ousuisje
# doit afficher une ligne avec un PID et 0 comme code de sortie
```

Pour consulter ses logs :

```bash
tail -f ~/.ousuisje/tracker.log        # erreurs applicatives
tail -f ~/.ousuisje/tracker.err.log    # sortie d'erreur systeme
```

### 3. Permission Enregistrement d'ecran

Sans cette permission, le tracker capture bien le **nom de l'app** active,
mais pas le **titre de la fenetre** — ce qui empeche de distinguer les
onglets Chrome (YouTube vs GitHub vs Supabase...).

Pour l'accorder :

1. Ouvre **Reglages Systeme → Confidentialite et securite →
   Enregistrement d'ecran**
2. Clique sur **+**
3. Dans le selecteur de fichier, appuie sur **`Cmd + Shift + G`** et entre :
   ```
   /chemin/vers/ouSuisJe/venv/bin/
   ```
4. Selectionne `python3` et clique Ouvrir
5. Redemarrer le tracker pour prendre en compte la permission :
   ```bash
   launchctl unload ~/Library/LaunchAgents/com.ousuisje.tracker.plist
   launchctl load  ~/Library/LaunchAgents/com.ousuisje.tracker.plist
   ```

> **Pourquoi ce binaire specifique ?** macOS accorde les permissions par
> binaire executable. En utilisant la copie locale (`venv/bin/python3`)
> plutot que le Python systeme, la permission est limitee a ce projet
> et n'affecte pas les autres scripts Python sur ta machine.

### 4. Lancer le dashboard

Le dashboard ne tourne pas en permanence, tu le lances quand tu veux
consulter tes stats :

```bash
source venv/bin/activate
python dashboard.py
```

Puis ouvre [http://localhost:5050](http://localhost:5050).

`Ctrl+C` dans le terminal pour l'arreter.

> Apres quelques heures de tracking les donnees seront suffisamment riches
> pour que les vues Semaine et Mois soient interessantes.


## Personnalisation

Le fichier `categories.json` controle comment les activites sont etiquetees
dans le dashboard. Tu peux le modifier sans relancer le tracker : les
changements sont pris en compte automatiquement.

### Apps natives

Associe un nom d'app macOS a un label :

```json
"apps": {
  "Visual Studio Code": "Travail",
  "Slack": "Communication"
}
```

Le nom exact est celui qui apparait dans le dashboard (colonne `app`).

### Onglets Chrome

Les sites detectes via le titre de la fenetre Chrome sont listes dans
`chrome_patterns`. Chaque entree est un pattern regex (insensible a la
casse) et le label qui sera affiche :

```json
"chrome_patterns": [
  {"pattern": "github",   "label": "GitHub"},
  {"pattern": "youtube",  "label": "YouTube"},
  {"pattern": "monsite",  "label": "MonSite"}
]
```

Toutes les sessions Chrome dont le titre ne matche aucun pattern tombent
dans `"chrome_default": "Autre"` → affiche comme `Chrome/Autre`.

> Pour trouver le bon pattern, regarde le titre de la fenetre Chrome quand
> tu es sur le site en question (il apparait dans la barre de titre macOS).


## Desactiver ou desinstaller

Pour arreter le tracker sans le desinstaller :

```bash
launchctl unload ~/Library/LaunchAgents/com.ousuisje.tracker.plist
```

Pour le supprimer completement :

```bash
launchctl unload ~/Library/LaunchAgents/com.ousuisje.tracker.plist
rm ~/Library/LaunchAgents/com.ousuisje.tracker.plist
```

Les donnees dans `~/.ousuisje/` ne sont pas supprimees automatiquement.
