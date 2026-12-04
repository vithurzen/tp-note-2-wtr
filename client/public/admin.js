const $ = id => document.getElementById(id);

const url =
    `${location.protocol}//${location.hostname}:3001/admin`;

let socket;


// Accusé de réception

function ack(reply) {

    $("status").textContent = reply.ok
        ? "Action acceptée"
        : reply.reason;
}


// Création d'un élément HTML

function element(tag, value) {

    const el = document.createElement(tag);

    el.textContent = value;

    return el;
}

function option(value, label) {

    const el = element("option", label);

    el.value = value;

    return el;
}


// Affichage des salles et des résultats

function render(states) {

    const oldRoom = $("room").value;

    const oldTarget = $("target").value;

    $("room").replaceChildren();

    $("target").replaceChildren();

    $("states").replaceChildren();


    for (const state of states) {

        $("room").appendChild(
            option(state.room, state.room)
        );

        const section = document.createElement("section");

        section.appendChild(
            element("h3", state.room)
        );


        // B3 : nombre de présents et de votants

        section.appendChild(
            element(
                "p",
                `${state.present.length} présent(s)`
            )
        );

        section.appendChild(
            element(
                "p",
                `${state.voted} participant(s) ayant voté`
            )
        );

        section.appendChild(
            element(
                "p",
                state.present.join(", ")
            )
        );


        // Destinataires possibles des messages privés

        for (const pseudo of state.present) {

            const target = JSON.stringify({
                room: state.room,
                pseudo: pseudo
            });

            $("target").appendChild(
                option(
                    target,
                    `${state.room} - ${pseudo}`
                )
            );
        }


        // Affichage du sondage

        if (state.poll) {

            section.appendChild(
                element("h4", state.poll.question)
            );

            section.appendChild(
                element(
                    "p",
                    state.poll.open
                        ? "Sondage ouvert"
                        : "Sondage clos"
                )
            );

            const ul = document.createElement("ul");

            for (const [choice, count] of
                Object.entries(state.results)) {

                ul.appendChild(
                    element("li", `${choice} : ${count}`)
                );
            }

            section.appendChild(ul);


            // F6 : bouton de clôture

            if (state.poll.open) {

                const button =
                    element("button", "Clôturer");

                button.onclick = () => {

                    if (socket.connected) {
                        socket.emit(
                            "poll:close",
                            state.room,
                            ack
                        );
                    }
                };

                section.appendChild(button);
            }

        } else {

            section.appendChild(
                element("p", "Aucun sondage")
            );
        }

        $("states").appendChild(section);
    }


    // Conserver les sélections

    if (states.some(s => s.room === oldRoom)) {
        $("room").value = oldRoom;
    }

    const targets = [...$("target").options];

    if (targets.some(t => t.value === oldTarget)) {
        $("target").value = oldTarget;
    }
}


// Connexion animateur

$("login").onsubmit = (event) => {

    event.preventDefault();

    socket?.disconnect();

    socket = io(url, {

        auth: {
            token: $("token").value
        },

        transports: ["websocket"],

        autoConnect: false

    });

    socket.on("connect", () => {

        $("login").hidden = true;
        $("main").hidden = false;

        $("status").textContent = "Connecté";
    });

    socket.on("connect_error", (error) => {

        $("status").textContent = error.message;

        $("login").hidden = false;
        $("main").hidden = true;
    });

    socket.on("disconnect", () => {

        $("status").textContent = "Déconnecté";

        $("login").hidden = false;
        $("main").hidden = true;
    });

    socket.on("admin:state", (states) => {

        render(states);
    });

    socket.connect();
};


// F5 : ouverture d'un sondage

$("open").onsubmit = (event) => {

    event.preventDefault();

    if (!socket?.connected) return;

    const choices = $("choices").value
        .split("\n")
        .map(choice => choice.trim())
        .filter(Boolean);

    const data = {
        room: $("room").value,
        question: $("question").value,
        choices: choices
    };

    if ($("duration").value) {

        data.duration = Number(
            $("duration").value
        );
    }

    socket.emit("poll:open", data, ack);
};


// B4 : envoi d'un message privé

$("private").onsubmit = (event) => {

    event.preventDefault();

    if (!socket?.connected || !$("target").value) {
        return;
    }

    const target = JSON.parse(
        $("target").value
    );

    socket.emit("message:private", {

        room: target.room,

        pseudo: target.pseudo,

        text: $("message").value

    }, ack);
};


// Déconnexion

$("logout").onclick = () => {

    socket?.disconnect();
};