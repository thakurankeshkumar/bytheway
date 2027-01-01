import { z } from "zod";

const envSchema = z.object({
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    MONGODB_DB: z.string().min(1, "MONGODB_DB is required"),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    BETTER_AUTH_URL: z.string().url("BETTER_AUTH_URL must be a valid URL"),
    BYTHEWAY_MASTER_KEY: z.string().min(1),
    BYTHEWAY_MASTER_KEY_V2: z.string().optional(),
    BYTHEWAY_ACTIVE_KEY_VERSION: z.coerce.number().int().positive().default(1),
});


export function getEnv() {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
        const error = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n")
        throw new Error(`Invalid Enviroment variables:\n ${error}`);
    }
    return result.data;
}