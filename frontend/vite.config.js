import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true, // Fail loudly if 5173 is taken — prevents silent duplicate servers on 5175
    headers: {
      // Allow Firebase Auth popup (signInWithPopup) to work correctly.
      // "same-origin-allow-popups" lets the app open popups (e.g. Google OAuth)
      // while still protecting against cross-origin opener attacks.
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});
