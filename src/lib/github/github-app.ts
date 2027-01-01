import jwt from "jsonwebtoken";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getEnv } from "@/lib/env";

export function generateGitHubAppJWT(): string {
    const env = getEnv();

    const privateKeyPath = resolve(process.cwd(), env.GITHUB_APP_PRIVATE_KEY_PATH);

    const privateKey = readFileSync(privateKeyPath, "utf8");

    const now = Math.floor(Date.now() / 1000);

    return jwt.sign(
        {
            iat: now - 60,
            exp: now + 9 * 60,
            iss: env.GITHUB_APP_ID,
        },
        privateKey,
        {
            algorithm: "RS256",
        }
    );
}
