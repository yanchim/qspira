import React from "react";
import ReactDOM from "react-dom/client";

import App from "./app";
import { SoundSettingsProvider } from "./components/sound-settings-provider";
import { ThemeProvider } from "./components/theme-provider";
import { Toaster } from "./components/ui/toast";

import "./index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider>
      <SoundSettingsProvider>
        <App />
        <Toaster />
      </SoundSettingsProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
