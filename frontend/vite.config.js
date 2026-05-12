import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "fs";
import path from "path";

const certDir = path.resolve(__dirname, "..", "certs");

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3443,
    https: {
      key:  fs.readFileSync(path.join(certDir, "key.pem")),
      cert: fs.readFileSync(path.join(certDir, "cert.pem")),
    },
    proxy: {
      "/api": {
        target: "https://localhost:5443",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
