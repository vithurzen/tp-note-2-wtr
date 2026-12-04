export type Participant = {
    pseudo: string;
    room: string | null;
};

export type Poll = {
    id: number;
    room: string;
    question: string;
    choices: string[];
    open: boolean;
};

export type Vote = {
    pollId: Poll["id"];
    pseudo: Participant["pseudo"];
    choice: string;
};

export type Reply = {
    ok: boolean;
    reason?: string;
};

export type Ack = (reply: Reply) => void;

export type PollState = {
    room: string;
    poll: Poll | null;
    results: Record<string, number>;
    endsAt: number | null;
};

export type RoomState = PollState & {
    present: string[];
    voted: number;
};

export interface ClientEvents {
    "room:join": (room: unknown, ack: Ack) => void;
    "room:leave": (ack: Ack) => void;
    "poll:open": (data: unknown, ack: Ack) => void;
    "poll:close": (room: unknown, ack: Ack) => void;
    "vote": (data: unknown, ack: Ack) => void;
    "message:private": (data: unknown, ack: Ack) => void;
}

export interface ServerEvents {
    "rooms": (rooms: string[]) => void;
    "room:current": (room: string | null) => void;

    "room:members": (data: {
        room: string;
        present: string[];
    }) => void;

    "results": (state: PollState) => void;
    "vote:mine": (choice: string | null) => void;
    "admin:state": (states: RoomState[]) => void;
    "message:private": (text: string) => void;
}

export interface SocketData {
    participant?: Participant;
}