
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    resolve: {
        alias: {
            "@": resolve(rootDir, "src"),
            "server-only": resolve(rootDir, "src/test/server-only.ts"),
        },
    },

    test: {
        environment: "node",
        globals: false,
        include: ["src/**/*.{test,spec}.{ts,tsx}"],
        clearMocks: true,
    },
});
