import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installRefJump } from "./lib/houseStyle";
import "./houseStyle.css";

// a cross-reference in any document can be clicked to jump to its clause
installRefJump();

createRoot(document.getElementById("root")!).render(<App />);
