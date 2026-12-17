import { render } from "preact";
import { App } from "./App.js";
import "./doc.css";
import "./search.css";
import "./shell.css";

const root = document.getElementById("app");
if (root) render(<App />, root);
