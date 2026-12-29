import { NoteRequest } from "@contracts";
import { created, route } from "@/server/handler";
import { addNote, listNotes } from "@/server/leads";
export const GET = route({ auth: "staff" }, (c) => listNotes(c.userId, c.params.id!));
export const POST = route({ auth: "staff", body: NoteRequest }, async (c) => created(await addNote(c.userId, c.params.id!, c.body.note)));
