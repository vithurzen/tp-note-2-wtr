const $ = id => document.getElementById(id);

const url =
    `${location.protocol}//${location.hostname}:3001`;

let socket;

let currentRoom = null;

let currentState = null;

let myChoice = null;


// Fonctions utilitaires

function text(id, value) {
    $(id).textContent = value;
}

function createButton(label, action) {
    const button = document.createElement("button");

    button.textContent = label;
    button.onclick = action;

    return button;
}

function ack(reply) {
    if (reply.ok) {
        text("status", "Action acceptée");
    } else {
        text("status", reply.reason);
    }
}


// Affichage du sondage et des résultats

function render() {

    const poll = currentState?.poll;

    $("choices").replaceChildren();
    $("results").replaceChildren();

    if (!poll) {

        text(
            "question",
            currentRoom ? "Aucun sondage" : ""
        );

        text("mine", "");
        text("remaining", "");

        return;
    }

    text(
        "question",
        poll.question +
        (poll.open ? " (ouvert)" : " (clos)")
    );

    text(
        "mine",
        myChoice === null
            ? ""
            : `Votre vote : ${myChoice}`
    );

    for (const choice of poll.choices) {

        const button = createButton(choice, () => {

            socket.emit("vote", {
                pollId: poll.id,
                choice: choice
            }, ack);

        });

        button.disabled =
            !poll.open ||
            myChoice !== null ||
            !socket?.connected;

        $("choices").appendChild(button);

        const li = document.createElement("li");

        const count =
            currentState.results[choice] ?? 0;

        li.textContent = `${choice} : ${count}`;

        $("results").appendChild(li);
    }

    countdown();
}


// B2 : temps restant

function countdown() {

    if (
        !currentState?.poll?.open ||
        !currentState.endsAt
    ) {
        text("remaining", "");
        return;
    }

    const remaining = Math.max(
        0,
        Math.ceil(
            (currentState.endsAt - Date.now()) / 1000
        )
    );

    text(
        "remaining",
        `Temps restant : ${remaining} secondes`
    );
}

setInterval(countdown, 250);


// Connexion

$("login").onsubmit = (event) => {

    event.preventDefault();

    socket?.disconnect();

    socket = io(url, {

        auth: {
            pseudo: $("pseudo").value
        },

        transports: ["websocket"],

        autoConnect: false

    });


    // Connexion réussie

    socket.on("connect", () => {

        $("login").hidden = true;
        $("main").hidden = false;

        text("status", "Connecté");

        render();
    });


    // F1 : erreur de connexion

    socket.on("connect_error", (error) => {

        text("status", error.message);

        $("login").hidden = false;

    });


    // Déconnexion

    socket.on("disconnect", () => {

        text("status", "Déconnecté");

        render();
    });


    // Liste des salles

    socket.on("rooms", (rooms) => {

        $("rooms").replaceChildren();

        for (const room of rooms) {

            const button = createButton(room, () => {

                if (socket.connected) {
                    socket.emit("room:join", room, ack);
                }

            });

            $("rooms").appendChild(button);
        }
    });


    // Salle actuelle

    socket.on("room:current", (room) => {

        currentRoom = room;

        currentState = null;

        myChoice = null;

        text(
            "current",
            room ? `Salle : ${room}` : "Aucune salle"
        );

        text("members", "");
        text("message", "");

        render();
    });


    // F3 : liste des présents

    socket.on("room:members", (data) => {

        if (data.room !== currentRoom) return;

        text(
            "members",
            "Présents : " + data.present.join(", ")
        );
    });


    // F7 et F9 : résultats en direct

    socket.on("results", (data) => {

        if (data.room !== currentRoom) return;

        if (currentState?.poll?.id !== data.poll?.id) {
            myChoice = null;
        }

        currentState = data;

        render();
    });


    // B1 : récupération de son vote

    socket.on("vote:mine", (choice) => {

        myChoice = choice;

        render();
    });


    // B4 : réception d'un message privé

    socket.on("message:private", (message) => {

        text(
            "message",
            `Message de l'animateur : ${message}`
        );
    });


    socket.connect();

};


// Quitter une salle

$("leave").onclick = () => {

    if (socket?.connected) {
        socket.emit("room:leave", ack);
    }
};


// Déconnexion manuelle

$("logout").onclick = () => {

    socket?.disconnect();

    $("main").hidden = true;
    $("login").hidden = false;

    currentRoom = null;
    currentState = null;
    myChoice = null;

    render();
};