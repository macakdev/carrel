import { currentFolder } from "./router.js";

/** `/api/<folder>/<route>` for the folder on screen (or the one given). `route` may carry a query. */
export function apiUrl(route: string, folder: string = currentFolder()): string {
  return `/api/${encodeURIComponent(folder)}/${route}`;
}
