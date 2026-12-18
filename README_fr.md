<div align="center">

# Playroom

**Toute ta collection de jeux vidéo, sur ton propre serveur.**

Steam, PlayStation, Xbox et Nintendo réunis : jaquettes, temps de jeu, succès, calendrier d'activité et la pile des jeux jamais commencés.

**[▶ Essayer la démo en ligne](https://hexguardsec.github.io/playroom-selfhosted/)** · **[💬 Donner ton avis sur nillume.com](https://nillume.com/fr/projets#comments-playroom)** · [English](README.md) · [Discord](https://discord.gg/xy9nYXxRvW)

[![Visite de Playroom : accueil, menu des catégories, PC, émulateurs, consoles, fiche de jeu, activité, pile de la honte, classement](docs/screenshots/tour.gif)](https://hexguardsec.github.io/playroom-selfhosted/)

</div>

> [!TIP]
> **Tu as essayé Playroom ? Dis-moi ce que tu en penses.** Les commentaires sont ouverts sur la [page de Playroom sur nillume.com](https://nillume.com/fr/projets#comments-playroom) : ce qui marche, ce qui manque, ce que tu voudrais ensuite. Tes retours décident de ce qui entre dans la prochaine version, et pas besoin de compte GitHub.

## Fonctionnalités

- **Toutes tes plateformes** : Steam, PlayStation (PS4, PS5 et anciennes listes de trophées), Xbox, tes jeux rétro depuis [RomM](https://romm.app), GOG, Epic et les autres grâce à un import [Playnite](https://playnite.link), et les jeux Nintendo que tu ajoutes à la main. Les versions PS4 et PS5 d'un même jeu sont fusionnées automatiquement.
- **De vraies jaquettes** : visuels officiels Steam, complétés par IGDB pour les autres plateformes. Une mauvaise jaquette se corrige en deux clics.
- **Statistiques** : heures jouées, succès et trophées, jeux à 100 %, platines et Gamerscore.
- **Activité** : calendrier façon GitHub, heures par semaine, séries et jeux du mois.
- **Pile de la honte** : les jeux achetés jamais lancés, leur durée pour les finir, et une roue pour choisir quoi lancer ce soir.
- **Notes** : tier list de S à D, note sur 10 et avis.
- **Listes et collections** : tes jeux par statut (en cours, à faire, terminés, abandonnés), une wishlist avec les dates de sortie (à venir, sortis), et des collections que tu crées toi-même, comme un marathon Zelda rétro : jeux ordonnés, progression, prochain jeu à lancer, puis tu clôtures la collection une fois terminée.
- **Windows, macOS, Linux** : les systèmes sur lesquels chaque jeu Steam tourne nativement, avec un filtre « Tourne sous Linux ».
- **Steam Deck** : le verdict de Valve (vérifié, jouable, non pris en charge) sur chaque jeu Steam, et en option sa note ProtonDB (`STEAM_PROTONDB=true`).
- **Genres et thèmes** : filtre chaque liste par genre ou thème, d’après IGDB.
- **Tes propres titres** : renomme un jeu depuis son formulaire de note (les noms des boutiques sont parfois moches). Le titre d’origine est gardé et revient quand tu vides le champ.
- **Sondages Nillume** (facultatif, désactivé par défaut) : réponds par oui ou non à des idées de fonctions et propose les tiennes depuis l’onglet **Sondage**. Un seul interrupteur à l’installation ou dans les réglages ; tant qu’il est désactivé, rien n’est demandé ni envoyé. Seuls un identifiant aléatoire, l’idée et ta réponse quittent ton serveur ([détails](PRIVACY.md)).
- **Notifications** : nouveaux succès, platines, jeux à 100 % et échecs de synchronisation envoyés sur Discord, ntfy, Gotify ou n'importe quel webhook.
- **Tes données restent à toi** : export JSON ou CSV, et une sauvegarde en un seul fichier à restaurer sur un nouveau serveur.
- **En train de jouer** : un badge en direct quand tu joues sur Steam, PlayStation ou Xbox.
- **Jeux en ligne** (MMO, compétitifs) séparés des jeux solo, détectés automatiquement.
- **15 langues**, anglais par défaut.
- **Ton compte, tes règles** : connexion par mot de passe, et tu choisis si les visiteurs peuvent voir ta collection.
- **Léger et autonome** : Node.js seulement, aucune dépendance npm, un seul conteneur Docker.

| Fiche d'un jeu | Activité | Téléphone |
|:---:|:---:|:---:|
| <img src="docs/screenshots/game.jpg" alt="Fiche d'un jeu" width="380"> | <img src="docs/screenshots/activity.jpg" alt="Calendrier d'activité" width="380"> | <img src="docs/screenshots/mobile.jpg" alt="Téléphone" width="170"> |

| Consoles | PC | Émulateur |
|:---:|:---:|:---:|
| <img src="docs/screenshots/consoles.jpg" alt="Catégorie Consoles" width="300"> | <img src="docs/screenshots/pc.jpg" alt="Catégorie PC avec le filtre par boutique" width="300"> | <img src="docs/screenshots/emulators.jpg" alt="Catégorie Émulateur avec RomM" width="300"> |

## Un projet Nillume

Playroom fait partie de [**Nillume**](https://nillume.com/fr/), ma collection d'outils open source pour l'auto-hébergement, conçus avec la sécurité comme priorité. **[nillume.com](https://nillume.com/fr/) est l'endroit pour :**

- **donner ton avis** : commente la [page de Playroom](https://nillume.com/fr/projets#comments-playroom) avec un [compte](https://nillume.com/fr/inscription) gratuit, double authentification disponible ;
- **suivre ce qui arrive** : le [journal](https://nillume.com/fr/journal) publie les nouveautés et les coulisses ;
- **découvrir les prochains outils**, annoncés là-bas en premier.

## Démarrage rapide

Avec Docker et l'image toute prête (amd64 et arm64, donc aussi sur Raspberry Pi) :

```bash
mkdir playroom && cd playroom
curl -o compose.yaml https://raw.githubusercontent.com/HexGuardSec/playroom-selfhosted/main/docker-compose.example.yml
mkdir data && sudo chown 1000:1000 data     # le conteneur tourne avec l'utilisateur 1000
docker compose up -d
docker compose logs | grep -i "setup code"
```

Tu préfères la construire toi-même ? `git clone` du dépôt, `mkdir -p data && sudo chown 1000:1000 data`, puis `docker compose up -d --build`.

Ouvre `http://TON-SERVEUR:8080`. La page d'installation te demande :

1. **Le code d'installation** affiché dans les logs du serveur. Il prouve que le serveur est à toi : sans lui, la première personne qui ouvrirait le site pourrait créer le compte.
2. **Un identifiant et un mot de passe** (10 caractères minimum).
3. **Tes clés d'API**. Chacune est facultative et vient avec un lien qui explique comment l'obtenir. Tu peux les ajouter ou les changer plus tard dans **Paramètres**.
4. **Le nom du site et qui peut le voir** : tout le monde (lecture seule) ou toi seulement.

La première synchro démarre aussitôt.

Pour juste regarder : `DEMO=true node server.js` lance une collection fictive en lecture seule, sans rien configurer.

**Sans serveur (version portable, Windows et Linux)** : télécharge `Playroom-<version>-windows-x64.zip` ou `Playroom-<version>-linux-x64.tar.gz` depuis les [releases](https://github.com/HexGuardSec/playroom-selfhosted/releases), décompresse, puis double-clique sur `Playroom.exe` (Windows) ou lance `./playroom.sh` (Linux). Rien à installer, aucun compte à créer, tes données restent sur ton ordinateur. Détails dans [portable/GUIDE_fr.md](portable/GUIDE_fr.md).

Sans Docker, Node.js 22 ou plus suffit. Sur Debian ou Ubuntu : `sudo ./deploy/install.sh`, puis `journalctl -u playroom | grep -i "setup code"`.

### Unraid, CasaOS et Proxmox

- **Unraid** : modèle à importer depuis `https://raw.githubusercontent.com/HexGuardSec/playroom-selfhosted/main/deploy/unraid/playroom.xml`
- **CasaOS** : *App Store* → *Custom Install* → *Import*, puis colle [`deploy/casaos/docker-compose.yml`](deploy/casaos/docker-compose.yml).
- **Proxmox VE** : le fichier compose dans un conteneur LXC ou une VM avec Docker, ou `deploy/install.sh` dans un conteneur Debian.

## Obtenir les clés

| Plateforme | Où | À savoir |
|---|---|---|
| **Steam** | [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) | N'importe quel nom de domaine convient. Ton profil et les **détails de jeu** doivent être publics (profil Steam, paramètres de confidentialité). |
| **PlayStation** | Connecte-toi sur playstation.com, puis ouvre [ca.account.sony.com/api/v1/ssocookie](https://ca.account.sony.com/api/v1/ssocookie) | Copie la valeur `npsso` (64 caractères). Elle expire au bout de deux mois environ. |
| **Xbox** | [xbl.io](https://xbl.io) | Clé OpenXBL gratuite liée à ton compte Microsoft. |
| **IGDB** | [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps) | Facultatif mais recommandé : jaquettes, durée pour finir, détection des jeux en ligne. Redirection OAuth : `http://localhost`. |
| **Nintendo** | Pas d'API | Ajoute tes jeux avec **+ Ajouter un jeu** sur la page Nintendo. |
| **RomM** | Ton serveur RomM ([créer un jeton](https://docs.romm.app/4.9.2/developers/client-api-tokens/)) | Crée un jeton avec seulement `roms.read` et `platforms.read`, plus `roms.user.read` et `devices.read` pour le temps de jeu (lecture seule ; RomM coche toutes les permissions par défaut : décoche les autres), puis saisis l'adresse du serveur et le jeton dans **Paramètres**. Les jeux arrivent dans un onglet **Émulateur**, filtrable par source. Les jaquettes viennent de RomM. Le temps de jeu et le calendrier d'activité viennent des sessions de jeu de RomM (RomM 4.9 ou plus, seulement ce que tes applications RomM remontent) ; sans ces deux derniers droits, les jeux sont synchronisés sans temps de jeu. |
| **Playnite** | Playnite sur ton PC | Installe l'extension [Library Exporter Advanced](https://github.com/darklinkpower/PlayniteExtensionsCollection), exporte ta bibliothèque en CSV, puis importe le fichier dans **Paramètres**. Les jeux arrivent dans un onglet **PC**, avec tes jeux Steam, filtrable par boutique (Steam, GOG, Epic Games, EA app, Ubisoft Connect, itch.io, autres). Réimporte-le quand tu veux mettre à jour. |

> PlayStation n'a pas d'API publique. Playroom utilise celle de l'appli mobile officielle, comme le projet open source psn-api. Elle peut changer sans préavis.

## Sécurité

- **Mots de passe** hachés avec scrypt, jamais stockés en clair. Les sessions passent par un cookie `HttpOnly`, `SameSite=Strict` (et `Secure` en HTTPS) valable 30 jours.
- **Anti force brute** : 10 échecs en 15 minutes bloquent l'adresse IP.
- **Protection CSRF et en-têtes stricts** : CSP sans script externe, anti-iframe.
- **Les clés d'API ne quittent jamais le serveur** : seuls leurs 4 derniers caractères sont affichés, et elles sont retirées des logs.
- **Conteneur durci** : il tourne sans root, en lecture seule sauf `data/`, sans aucun privilège.
- **Données au repos** : les fichiers de `data/` sont lisibles par le seul utilisateur du serveur, mais pas chiffrés. Protège l'accès au serveur et à ses sauvegardes.
- **Accès depuis Internet** : passe obligatoirement par un proxy inverse en HTTPS (Caddy, Nginx Proxy Manager, Traefik) et mets `TRUST_PROXY=true` dans `.env`.

## Notifications

Dans **Paramètres › Notifications**, choisis un service et colle son adresse : un webhook Discord, un sujet ntfy (`https://ntfy.sh/mon-sujet`), Gotify (`…/message?token=<jeton de l'appli>`) ou n'importe quelle URL qui accepte du JSON. Un message part après chaque synchronisation, seulement s'il y a du nouveau. **Envoyer un test** vérifie l'adresse tout de suite.

## Entretien

- **Sauvegarde depuis Paramètres › Tes données** : **Télécharger une sauvegarde** enregistre tout ce qu'il faut pour reconstruire l'installation (compte, clés, notes, wishlist, collections, jeux Nintendo, import Playnite, historique) dans un seul fichier `.json.gz`. **Restaurer** le recharge sur un nouveau serveur, après avoir redemandé le mot de passe. Le fichier contient tes clés d'API : garde-le en lieu sûr.
- **Export** : **Télécharger en JSON** ou **en CSV** donne ta collection avec tes notes, sans aucune clé.
- **Ou sauvegarde directement le dossier `data/`** : l'historique ne peut pas être reconstruit.
- **Mise à jour** : `docker compose pull && docker compose up -d` (ou `git pull && docker compose up -d --build` si tu construis l'image toi-même).
- **Mot de passe oublié** : arrête le serveur, supprime `data/account.json` et `data/sessions.json`, puis redémarre. Un nouveau code d'installation apparaît dans les logs, et ta collection est conservée.

La documentation complète (configuration, widget pour tableau de bord, architecture) est dans le [README anglais](README.md).

## Contribuer

Une question, une idée ? Viens en parler sur le [serveur Discord](https://discord.gg/xy9nYXxRvW), ou laisse un commentaire sur [nillume.com](https://nillume.com/fr/projets#comments-playroom) si tu n'utilises pas GitHub. Signalements de bugs, traductions et pull requests sont les bienvenus : voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Feuille de route

La suite, avec les dates visées : [ROADMAP.md](ROADMAP.md) (en anglais).

## Politiques du projet

- [Sécurité](SECURITY.md) : signaler une faille en privé.
- [Confidentialité](PRIVACY.md) : ce que Playroom stocke et les services qu'il contacte. Aucune télémétrie.
- [Mentions légales](LEGAL.md) : marques, conditions des API tierces, pas de piratage, aucune garantie.
- [Code de conduite](CODE_OF_CONDUCT.md) et [obtenir de l'aide](SUPPORT.md).

## Déclaration sur l'IA

Playroom a été développé avec une aide importante d'un assistant IA. [AI-DECLARATION.md](AI-DECLARATION.md) (en anglais) détaille ce que l'IA a fait et ce qu'un humain a fait.

## Licence

[GNU AGPL v3.0](LICENSE). Tu peux utiliser, étudier, modifier et partager Playroom. Si tu fais tourner une version modifiée pour d'autres personnes, y compris en ligne, tu dois publier tes modifications sous la même licence.

Playroom est un projet indépendant, sans lien avec Valve, Sony Interactive Entertainment, Microsoft, Nintendo, Twitch ou Playnite. Les noms, jaquettes et logos des jeux appartiennent à leurs propriétaires.

## Politique de signature de code (Code signing policy)

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org) (candidature en cours : les téléchargements ne sont pas encore signés). Rôles et détails : [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md). Vie privée : [PRIVACY.md](PRIVACY.md).
