# Playroom portable

Ta collection de jeux vidéo sur ton propre ordinateur. Pas de serveur, pas de NAS, pas de Docker.
Tes données et tes clés API restent sur cet ordinateur : Nillume n'héberge rien et ne reçoit rien.

## Démarrer
1. Décompresse tout le dossier à un endroit où tu le garderas.
2. **Windows** : double-clique sur `Playroom.exe`. **Mac** : ouvre `Playroom.app` (voir plus bas la première fois). **Linux** : lance `./playroom.sh`.
3. Ton navigateur s'ouvre. Choisis un nom d'utilisateur et un mot de passe (le code de configuration est déjà rempli).
4. Ajoute tes clés API ; chaque champ renvoie vers l'explication.

Relance le même fichier pour rouvrir Playroom. Pour l'arrêter : l'icône près de l'horloge (« Quitter Playroom »), `./playroom.sh --stop` sous Linux, ou `Stop Playroom.command` sur Mac.

## Alerte Windows
Playroom n'a pas de certificat de signature payant : Windows peut annoncer qu'il a protégé ton PC.
Vérifie que l'archive vient de la page officielle des versions sur GitHub, puis choisis *Informations complémentaires* et *Exécuter quand même*.

## Mac : la première fois
Prends l'archive qui correspond à ton Mac : `macos-arm64` pour Apple Silicon (M1 et suivants), `macos-x64` pour un Mac Intel (menu Pomme > À propos de ce Mac).
Playroom n'a pas de signature Apple payante : macOS bloque la première ouverture (« ne peut pas être ouvert » ou « développeur non identifié »).
Vérifie que tu as téléchargé l'archive depuis la page officielle des releases GitHub, puis :
1. Clic droit (ou Contrôle + clic) sur `Playroom.app`, choisis *Ouvrir*, puis *Ouvrir* encore.
2. Si le bouton *Ouvrir* n'apparaît pas : *Réglages Système > Confidentialité et sécurité*, descends, *Ouvrir quand même*.
Tu ne le fais qu'une fois. Tu peux déplacer `Playroom.app` dans Applications ; Playroom n'a pas encore de bouton de mise à jour sur Mac : pour mettre à jour, remplace `Playroom.app` par la nouvelle.

## Tes données
- Mac : `~/Library/Application Support/Playroom`
- Windows : `%LOCALAPPDATA%\Playroom`
- Linux : `~/.local/share/playroom`

Elles sont hors du dossier du programme : le remplacer conserve ta collection.
Pour sauvegarder, passe par *Réglages*, ou copie ce dossier. Il contient tes clés API : garde-le privé.

## Mettre à jour
Arrête Playroom, supprime l'ancien dossier du programme, décompresse le nouveau.

## Démarrage avec l'ordinateur
Désactivé par défaut. Si tu l'actives, Windows reçoit une entrée nommée `Playroom` dans ta liste de démarrage (clé de registre `Run`), Linux un fichier dans `~/.config/autostart`.

## Désinstaller
Mac : quitte Playroom avec `Stop Playroom.command`, supprime `Playroom.app`, et le dossier de données ci-dessus si tu veux aussi effacer ta collection.

1. Désactive « Démarrer avec Windows » dans le menu de l'icône (Linux : `./playroom.sh --autostart off`), puis quitte Playroom.
2. Supprime le dossier du programme.
3. Pour effacer aussi ta collection et tes clés, supprime le dossier de données ci-dessus.

## Un problème ?
Lis `playroom.log` dans le dossier de données. Retire les clés et les codes avant de le partager.
