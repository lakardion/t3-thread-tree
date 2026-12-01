import type { Hit } from "../shared/find.ts";

/** `GET /find?q=`: `{ hits, total }` of the settled threads that match `q`. A missing or blank `q` gives no hits. */
export function findRoutes(find: (q: string) => { hits: Hit[]; total: number }) {
  return {
    "/find": {
      GET: (req: Request) => Response.json(find(new URL(req.url).searchParams.get("q") ?? "")),
    },
  };
}
