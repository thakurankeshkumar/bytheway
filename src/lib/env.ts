import { z } from "zod";

const envSchema = z.object({
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    MONGODB_DB: z.string().min(1, "MONGODB_DB is required")
})


export function getEnv() {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
        const error = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n")
        throw new Error(`Invalid Enviroment variables:\n ${error}`);
    }
    return result.data;
}