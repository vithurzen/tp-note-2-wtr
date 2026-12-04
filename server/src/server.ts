import express from "express";
import cors from "cors";
import { Server } from "socket.io";

import {
    Participant,
    Poll,
    Vote,
    Ack,
    PollState,
    RoomState,
    ClientEvents,
    ServerEvents,
    SocketData
} from "./types";

const app = express();

app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT) || 3001;

const server = app.listen(PORT, () => {
    console.log(`Serveur sur http://localhost:${PORT}`);
});

const io = new Server<
    ClientEvents,
    ServerEvents,
    Record<string, never>,
    SocketData
>(server, {
    cors: { origin: "*" },
    transports: ["websocket"]
});

const admin = io.of("/admin");

const rooms = ["js", "php", "devops"];

const participants = new Map<string, Participant>();

const polls = new Map<string, Poll>();

const votes: Vote[] = [];

const lastRooms = new Map<string, string>();

const deadlines = new Map<number, number>();

const timers = new Map<
    number,
    ReturnType<typeof setTimeout>
>();

let nextPollId = 1;

function reply(ack: Ack, reason?: string) {
    if (typeof ack !== "function") return;

    if (reason) {
        ack({
            ok: false,
            reason
        });
    } else {
        ack({ ok: true });
    }
}

function isRoom(value: unknown): value is string {
    return typeof value === "string"
        && rooms.includes(value);
}

function isObject(
    value: unknown
): value is Record<string, unknown> {
    return typeof value === "object"
        && value !== null
        && !Array.isArray(value);
}

function getMembers(room: string): string[] {
    return [...participants.values()]
        .filter(p => p.room === room)
        .map(p => p.pseudo);
}

function getPollState(room: string): PollState {
    const poll = polls.get(room) ?? null;

    const results: Record<string, number> =
        Object.create(null);

    if (poll) {
        for (const choice of poll.choices) {
            results[choice] = 0;
        }

        for (const vote of votes) {
            if (vote.pollId === poll.id) {
                results[vote.choice]++;
            }
        }
    }

    return {
        room,
        poll,
        results,
        endsAt: poll
            ? deadlines.get(poll.id) ?? null
            : null
    };
}

function getMyVote(
    room: string,
    pseudo: string
): string | null {

    const poll = polls.get(room);

    const vote = votes.find(v =>
        v.pollId === poll?.id &&
        v.pseudo === pseudo
    );

    return vote?.choice ?? null;
}

function getAdminState(): RoomState[] {
    return rooms.map(room => {
        const present = getMembers(room);

        const voted = present.filter(pseudo =>
            getMyVote(room, pseudo) !== null
        ).length;

        return {
            ...getPollState(room),
            present,
            voted
        };
    });
}

function updateMembers(room: string) {
    io.to(room).emit("room:members", {
        room,
        present: getMembers(room)
    });

    admin.emit("admin:state", getAdminState());
}

function updateResults(room: string) {
    io.to(room).emit(
        "results",
        getPollState(room)
    );

    admin.emit("admin:state", getAdminState());
}

function closePoll(room: string) {
    const poll = polls.get(room);

    if (!poll || !poll.open) return;

    poll.open = false;

    const timer = timers.get(poll.id);

    if (timer) {
        clearTimeout(timer);
    }

    timers.delete(poll.id);

    updateResults(room);
}

io.use((socket, next) => {
    const raw: unknown = socket.handshake.auth.pseudo;

    if (typeof raw !== "string" || !raw.trim()) {
        return next(new Error("Pseudo obligatoire"));
    }

    const pseudo = raw.trim();

    const exists = [...participants.values()]
        .some(p => p.pseudo === pseudo);

    if (exists) {
        return next(new Error("Pseudo déjà pris"));
    }

    socket.data.participant = {
        pseudo,
        room: null
    };

    next();
});

io.on("connection", (socket) => {

    const participant = socket.data.participant;

    if (!participant) {
        socket.disconnect();
        return;
    }

    console.log("Connecté :", participant.pseudo);

    participants.set(socket.id, participant);

    // Rejoindre une salle
    function joinRoom(room: string) {

        if (!participant) return;

        const previousRoom = participant.room;

        if (previousRoom) {
            socket.leave(previousRoom);
        }

        participant.room = room;

        lastRooms.set(participant.pseudo, room);

        socket.join(room);

        socket.emit("room:current", room);

        if (previousRoom && previousRoom !== room) {
            updateMembers(previousRoom);
        }

        updateMembers(room);

        // Envoi du sondage actuel au nouvel arrivant
        socket.emit("results", getPollState(room));

        // Récupération de son ancien vote
        socket.emit(
            "vote:mine",
            getMyVote(room, participant.pseudo)
        );
    }

    socket.emit("rooms", rooms);

    // B1 : récupération de la dernière salle
    const savedRoom = lastRooms.get(participant.pseudo);

    if (savedRoom && isRoom(savedRoom)) {
        joinRoom(savedRoom);
    } else {
        socket.emit("room:current", null);
    }

    // F2 : changement de salle
    socket.on("room:join", (room, ack) => {

        if (!isRoom(room)) {
            return reply(ack, "Salle inconnue");
        }

        joinRoom(room);

        reply(ack);
    });

    // Quitter une salle
    socket.on("room:leave", (ack) => {

        const previousRoom = participant.room;

        if (previousRoom) {
            socket.leave(previousRoom);
        }

        participant.room = null;

        lastRooms.delete(participant.pseudo);

        socket.emit("room:current", null);
        socket.emit("vote:mine", null);

        if (previousRoom) {
            updateMembers(previousRoom);
        }

        reply(ack);
    });

    // F8 : réception d'un vote
    socket.on("vote", (data, ack) => {

        if (
            !isObject(data) ||
            typeof data.pollId !== "number" ||
            typeof data.choice !== "string"
        ) {
            return reply(ack, "Vote invalide");
        }

        const room = participant.room;

        if (!room) {
            return reply(
                ack,
                "Participant hors de la salle"
            );
        }

        const poll = polls.get(room);

        if (!poll || poll.id !== data.pollId) {
            return reply(
                ack,
                "Sondage absent de cette salle"
            );
        }

        const deadline = deadlines.get(poll.id);

        if (
            poll.open &&
            deadline !== undefined &&
            Date.now() >= deadline
        ) {
            closePoll(room);
        }

        if (!poll.open) {
            return reply(ack, "Sondage clos");
        }

        if (!poll.choices.includes(data.choice)) {
            return reply(ack, "Choix inconnu");
        }

        // F10 : un seul vote par pseudo et sondage
        const alreadyVoted = votes.some(v =>
            v.pollId === poll.id &&
            v.pseudo === participant.pseudo
        );

        if (alreadyVoted) {
            return reply(ack, "Vote déjà fait");
        }

        const vote: Vote = {
            pollId: poll.id,
            pseudo: participant.pseudo,
            choice: data.choice
        };

        votes.push(vote);

        reply(ack);

        socket.emit("vote:mine", data.choice);

        // F9 : diffusion à la salle et aux animateurs
        updateResults(room);
    });

    // F3 : déconnexion
    socket.on("disconnect", () => {

        console.log("Déconnecté :", participant.pseudo);

        participants.delete(socket.id);

        if (participant.room) {
            updateMembers(participant.room);
        }
    });
});

admin.use((socket, next) => {

    const token: unknown = socket.handshake.auth.token;

    if (
        !process.env.ADMIN_TOKEN ||
        token !== process.env.ADMIN_TOKEN
    ) {
        return next(new Error("Token incorrect"));
    }

    next();
});

admin.on("connection", (socket) => {

    console.log("Animateur connecté");

    socket.emit("admin:state", getAdminState());

    // F5 : ouverture d'un sondage
    socket.on("poll:open", (data, ack) => {

        if (
            !isObject(data) ||
            !isRoom(data.room) ||
            typeof data.question !== "string" ||
            !data.question.trim() ||
            !Array.isArray(data.choices)
        ) {
            return reply(ack, "Sondage invalide");
        }

        const room = data.room;

        const rawChoices: unknown[] = data.choices;

        if (!rawChoices.every(
            (c): c is string =>
                typeof c === "string" && !!c.trim()
        )) {
            return reply(ack, "Choix invalide");
        }

        const choices = rawChoices.map(c => c.trim());

        if (
            choices.length < 2 ||
            choices.length > 4 ||
            new Set(choices).size !== choices.length
        ) {
            return reply(
                ack,
                "Il faut entre 2 et 4 choix distincts"
            );
        }

        const currentPoll = polls.get(room);

        if (currentPoll?.open) {
            return reply(
                ack,
                "Un sondage est déjà ouvert"
            );
        }

        // Vérification de la durée facultative
        const duration = data.duration;

        if (
            duration !== undefined &&
            (
                typeof duration !== "number" ||
                !Number.isInteger(duration) ||
                duration < 1 ||
                duration > 86400
            )
        ) {
            return reply(ack, "Durée invalide");
        }

        const poll: Poll = {
            id: nextPollId++,
            room,
            question: data.question.trim(),
            choices,
            open: true
        };

        polls.set(room, poll);

        // B2 : fermeture automatique
        if (typeof duration === "number") {

            const deadline =
                Date.now() + duration * 1000;

            deadlines.set(poll.id, deadline);

            const timer = setTimeout(() => {

                if (polls.get(room)?.id === poll.id) {
                    closePoll(room);
                }

            }, duration * 1000);

            timers.set(poll.id, timer);
        }

        reply(ack);

        io.to(room).emit("vote:mine", null);

        updateResults(room);
    });

    // F6 : fermeture manuelle
    socket.on("poll:close", (room, ack) => {

        if (!isRoom(room)) {
            return reply(ack, "Salle inconnue");
        }

        const poll = polls.get(room);

        if (!poll || !poll.open) {
            return reply(ack, "Aucun sondage ouvert");
        }

        closePoll(room);

        reply(ack);
    });

    // B4 : message privé
    socket.on("message:private", (data, ack) => {

        if (
            !isObject(data) ||
            !isRoom(data.room) ||
            typeof data.pseudo !== "string" ||
            typeof data.text !== "string" ||
            !data.text.trim()
        ) {
            return reply(ack, "Message invalide");
        }

        const target = [...participants.entries()]
            .find(([, participant]) =>
                participant.pseudo === data.pseudo &&
                participant.room === data.room
            );

        if (!target) {
            return reply(ack, "Participant absent");
        }

        const socketId = target[0];

        io.to(socketId).emit(
            "message:private",
            data.text.trim()
        );

        reply(ack);
    });

    socket.on("disconnect", () => {
        console.log("Animateur déconnecté");
    });
});