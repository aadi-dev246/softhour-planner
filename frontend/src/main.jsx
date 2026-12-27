import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./app/App";
import { pwaUpdateStore } from "./features/pwa/pwaUpdateStore";
import "./styles/index.css";

if (import.meta.env.PROD) {
  const updateSW = registerSW({
    immediate: false,
    onNeedRefresh() {
      pwaUpdateStore.markNeedRefresh(updateSW);
    },
  });
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
