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