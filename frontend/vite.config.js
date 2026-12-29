import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// ==========================================
// ARIA FRONTEND - VITE CONFIGURATION
// ==========================================

export default defineConfig({

  devtools: {
    apply: "serve"
  },

  plugins: [
    react()
  ],

  server: {
    port: 5173
  },

  preview: {
    port: 4173
  },

  build: {
    outDir: "dist"
  }

});