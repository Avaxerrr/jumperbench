import { render } from "preact";
import "./styles/tokens.css";
import "./styles/layout.css";
import "./styles/canvas.css";
import "./styles/modals.css";
import { App } from "./App.js";

const root = document.getElementById("app");
if (root) {
  render(<App />, root);
}
