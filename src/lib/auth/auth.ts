import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { APIError } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { ObjectId } from "mongodb";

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
    "bytheway",
]);

const USERNAME_CHANGE_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export const auth = betterAuth({
    appName: "ByTheWay",

    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,

    trustedOrigins: [
        "http://localhost:3000",
        "https://bytheway.uno",
        "https://www.bytheway.uno",
    ],

    database: mongodbAdapter(mongoDb),
    // database: mongodbAdapter(mongoDb, {
    //     client: mongoClient,
    // }),

    advanced: {
        database: {
            generateId: false,
        },
    },

    user: {
        modelName: "users",
        fields: {
            name: "displayName",
            image: "avatarUrl",
        },
        additionalFields: {
            systemRole: {
                type: "string",
                required: false,
                defaultValue: "user",
                input: false,
            },
            status: {
                type: "string",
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
        minPasswordLength: 8,
        maxPasswordLength: 128,
    },
    plugins: [
        username({
            minUsernameLength: 3,
            maxUsernameLength: 30,
            validationOrder: {
                username: "post-normalization",
            },
            usernameValidator: (value) => {
                const normalized = value.toLowerCase();
                return (/^[a-z][a-z0-9_]{2,29}$/.test(normalized) && !reservedUsernames.has(normalized));
            },
        }),
    ],

    databaseHooks: {
        user: {
            create: {
                before: async (data) => ({
                    data: {
                        ...data,
                        email: data.email.trim().toLowerCase(),
                    },
                }),
            },
            update: {
                before: async (data, ctx) => {
                    const requestedUsername = (
                        data as { username?: unknown }
                    ).username;

                    if (typeof requestedUsername !== "string") {
                        return { data };
                    }

                    const userId = ctx?.context.session?.session?.userId;

                    if (!userId || !ObjectId.isValid(userId)) {
                        throw new APIError("UNAUTHORIZED", {
                            message: "Authentication is required.",
                        });
                    }

                    const currentUser = await mongoDb
                        .collection("users")
                        .findOne(
                            { _id: new ObjectId(userId) },
                            {
                                projection: {
                                    username: 1,
                                    usernameChangedAt: 1,
                                },
                            }
                        );

                    if (!currentUser) {
                        throw new APIError("UNAUTHORIZED", {
                            message: "User account not found.",
                        });
                    }

                    const nextUsername = requestedUsername.toLowerCase();

                    if (nextUsername === currentUser.username) {
                        return { data };
                    }

                    const lastChangedAt = currentUser.usernameChangedAt;

                    if (
                        lastChangedAt instanceof Date &&
                        Date.now() - lastChangedAt.getTime() <
                        USERNAME_CHANGE_COOLDOWN_MS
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