
import "server-only";

import { createHash, randomBytes } from "node:crypto";

export function createGitHubOAuthCredentials() {
    const state = randomBytes(32).toString("hex");
    const codeVerifier = randomBytes(32).toString("base64url");

    const codeChallenge = createHash("sha256")
        .update(codeVerifier)
        .digest("base64url");

    return {
        state,
        codeVerifier,
        codeChallenge,
    };
}
