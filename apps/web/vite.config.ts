import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: "127.0.0.1", // the USB phone connection (adb reverse) uses this address; still only reachable from this computer
    proxy: { "/api": "http://localhost:4000" },
  },
});
