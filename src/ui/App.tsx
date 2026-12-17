import { Search } from "./Search.js";
import { Shell } from "./Shell.js";

export function App() {
  return (
    <>
      <Shell />
      {/* Register components below: one import above, one line here. */}
      <Search />
    </>
  );
}
