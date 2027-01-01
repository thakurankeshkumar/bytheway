
import "server-only";

import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { getEnv } from "@/lib/env";
import { requireSession } from "@/lib/auth/authorization";
import { createGitHubOAuthCredentials } from "@/lib/github/github-oauth";

export const runtime = "nodejs";

export async function GET() {
    const authorization = await requireSession(await headers());

    if (!authorization.authorized) {
        return NextResponse.json(
            { message: authorization.message },
            { status: authorization.status }
        );
    }

    const env = getEnv();

    const { state, codeVerifier, codeChallenge } =
        createGitHubOAuthCredentials();

    const callbackUrl = new URL(
        "/api/v1/github/callback",
        env.BETTER_AUTH_URL
    ).toString();

    const githubUrl = new URL(
        "https://github.com/login/oauth/authorize"
    );

    githubUrl.searchParams.set("client_id", env.GITHUB_APP_CLIENT_ID);
    githubUrl.searchParams.set("redirect_uri", callbackUrl);
    githubUrl.searchParams.set("state", state);
    githubUrl.searchParams.set("code_challenge", codeChallenge);
    githubUrl.searchParams.set("code_challenge_method", "S256");
    githubUrl.searchParams.set("scope", "offline_access");

    const response = NextResponse.redirect(githubUrl);

    const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax" as const,
        path: "/api/v1/github/callback",
        maxAge: 600,
    };

    response.cookies.set("github_oauth_state", state, cookieOptions);
    response.cookies.set(
        "github_oauth_verifier",
        codeVerifier,
        cookieOptions
    );

    return response;
}
