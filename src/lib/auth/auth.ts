import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { APIError } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";

import { mongoClient, mongoDb } from "@/lib/db/mongodb";
import { getEnv } from "@/lib/env";

const env = getEnv();

const reservedUsernames = new Set([
    "admin",
    "administrator",
    "support",
    "api",
    "settings",
    "system",
    "root",
    "help",
    "security",
    "stackline",
]);

const USERNAME_CHANGE_COOLDOWN_DAYS = 30;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

export const auth = betterAuth({
    appName: "Stackline",

    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,

    trustedOrigins: [env.BETTER_AUTH_URL],

    database: mongodbAdapter(mongoDb, {
        client: mongoClient,
    }),
    user: {
        modelName: "users",
        fields: {
            name: "displayName",
            image: "avatarUrl",
        },
        additionalFields: {
            systemRole: {
                type: ["user", "admin", "superadmin"],
                required: false,
                defaultValue: "user",
                input: false,
            },
            status: {
                type: ["active", "suspended", "disabled"],
                required: false,
                defaultValue: "active",
                input: false,
            },
            usernameChangedAt: {
                type: "date",
                required: false,
                input: false,
            },
        },
    },
    emailAndPassword: {
        enabled: true,
    },
    plugins: [
        username({
            minUsernameLength: 3,
            maxUsernameLength: 30,

            usernameValidator: (value) => {
                const normalized = value.toLowerCase();
                return (/^[a-z][a-z0-9_]{2,29}$/.test(normalized) && !reservedUsernames.has(normalized));
            },

            validationOrder: {
                username: "post-normalization",
            },
        }),
    ],
    databaseHooks: {
        user: {
            update: {
                before: async (data, ctx) => {
                    const requestedUsername = (
                        data as { username?: unknown }
                    ).username;

                    if (typeof requestedUsername !== "string") {
                        return { data };
                    }

                    const currentUser = ctx?.context.session?.user as
                        | {
                            username?: string | null;
                            usernameChangedAt?: Date | string | null;
                        }
                        | undefined;

                    if (!currentUser?.username) {
                        return { data };
                    }

                    const nextUsername = requestedUsername.toLowerCase();

                    if (nextUsername === currentUser.username) {
                        return { data };
                    }

                    const lastChangedAt = currentUser.usernameChangedAt
                        ? new Date(currentUser.usernameChangedAt)
                        : null;

                    if (
                        lastChangedAt &&
                        Date.now() - lastChangedAt.getTime() <
                        USERNAME_CHANGE_COOLDOWN_DAYS * DAY_IN_MS
                    ) {
                        throw new APIError("BAD_REQUEST", {
                            message: "You can change your username once every 30 days.",
                        });
                    }

                    return {
                        data: {
                            ...data,
                            usernameChangedAt: new Date(),
                        },
                    };
                },
            },
        },
    },
});