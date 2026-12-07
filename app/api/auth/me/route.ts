import { handle, ok } from "@/lib/http";

export const GET = handle(async (_req, _ctx, me) => ok({ username: me.email }));
