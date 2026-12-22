import type { Context } from "hono";

/** The header a page of Carrel sends with an action; another site cannot send it without a preflight. */
export const ACTION_HEADER = "x-carrel";

/** The only requests that are not GET (AD-38): remove a folder, stop the server. */
const ACTIONS = [/^\/api\/folders\/[^/]+\/remove$/, /^\/api\/session\/stop$/];

/**
 * What to do with a request that is not GET: `allow` for an action sent by a page of this server,
 * `forbid` for an action from anywhere else, `refuse` for every other method or path.
 * The Host was checked before, so an Origin equal to it is a loopback page on this port.
 */
export function judgeAction(c: Context): "allow" | "forbid" | "refuse" {
  if (c.req.method !== "POST" || !ACTIONS.some((a) => a.test(c.req.path))) return "refuse";
  const own = c.req.header("origin") === `http://${c.req.header("host")}`;
  return own && c.req.header(ACTION_HEADER) === "1" ? "allow" : "forbid";
}
