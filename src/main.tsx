import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./styles/jerin-workspace.css";
import "./styles/jerin-auth-dark.css";

document.documentElement.classList.add("dark");

createRoot(document.getElementById("root")!).render(<App />);
