
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const assetsDirectory = fileURLToPath(
    new URL("../assets/", import.meta.url)
);

export default defineConfig({
    publicDir: assetsDirectory,

    server: {
        host: "127.0.0.1",
        port: 5173,
        strictPort: true
    },

    build: {
        outDir: "dist",
        emptyOutDir: true
    }
});
