lien github: https://github.com/vithurzen/tp-note-2-wtr

# Sondages en direct

Application de sondages en temps réel avec Node.js, Express 5, TypeScript et Socket.IO.

## Technologies

- Node.js 22
- Express 5
- TypeScript
- Socket.IO
- HTML, CSS, JavaScript
- Docker Compose

## Lancement

Exécuter :

`docker compose up --build -d`

Participant : http://localhost:3000

Animateur : http://localhost:3000/admin.html

Serveur Socket.IO : http://localhost:3001

Token animateur de test : `test-admin`

Les données sont stockées en mémoire.

## Événements Socket.IO

C = Client, S = Serveur.

### Namespace participant `/`

| Événement | Sens | Données |
|---|---|---|
| Authentification | C → S | `{pseudo}` |
| rooms | S → C | Tableau des salles |
| room:join | C → S | Nom de la salle, ack |
| room:leave | C → S | ack |
| room:current | S → C | Salle actuelle ou null |
| room:members | S → C | `{room, present}` |
| vote | C → S | `{pollId, choice}`, ack |
| results | S → C | `{room, poll, results, endsAt}` |
| vote:mine | S → C | Choix du participant ou null |
| message:private | S → C | Texte du message |

### Namespace animateur `/admin`

| Événement | Sens | Données |
|---|---|---|
| Authentification | C → S | `{token}` |
| poll:open | C → S | `{room, question, choices, duration?}`, ack |
| poll:close | C → S | Nom de la salle, ack |
| admin:state | S → C | Tableau des états des salles, résultats, présents et votants |
| message:private | C → S | `{room, pseudo, text}`, ack |

La durée est exprimée en secondes et `endsAt` en millisecondes depuis l'époque Unix.

Les réponses aux événements utilisent un accusé de réception `{ok: boolean, reason?: string}`.

Les événements natifs Socket.IO sont `connect`, `connect_error` et `disconnect`.

## Fonctionnalités prévues

- F1 : contrôle du pseudo.
- F2 : changement de salle.
- F3 : liste des présents.
- F4 : authentification animateur.
- F5 : ouverture du sondage.
- F6 : clôture du sondage.
- F7 : réception du sondage.
- F8 : validation du vote.
- F9 : résultats en direct.
- F10 : vote unique.
- B1 : reconnexion automatique.
- B2 : durée du sondage.
- B3 : nombre de présents et de votants.
- B4 : messages privés.

## État des tests

Les fonctionnalités doivent être validées en exécution avant d'être déclarées terminées.

Fonctionnalités testées : à compléter.

Fonctionnalités non terminées ou non validées : à compléter.

## Dépôt Git

Lien : à compléter avec l'adresse réelle du dépôt.