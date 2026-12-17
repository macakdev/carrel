import { spawn } from "node:child_process";
import { appendUrl } from "../server/session/log-opener.js";

export type Opener = (url: string) => void;

export function makeOpener(env: Record<string, string | undefined>, noOpen: boolean): Opener {
  if (noOpen) return () => {};
  const spec = env.CARREL_OPENER;
  if (spec?.startsWith("log:")) {
    const file = spec.slice("log:".length);
    return (url) => appendUrl(file, url);
  }
  return (url) => {
    const [cmd, args]: [string, string[]] =
      process.platform === "darwin"
        ? ["open", [url]]
        : process.platform === "win32"
          ? ["cmd", ["/c", "start", "", url]]
          : ["xdg-open", [url]];
    const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
  };
}
