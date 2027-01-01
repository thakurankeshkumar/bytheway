import { z } from "zod";

export const createSecretSchema = z.object({
    key: z.string().trim().min(1).max(128).regex(
        /^[A-Za-z_][A-Za-z0-9_]*$/,
        "Use a valid environment variable name."
    ),
    value: z.string().max(65536),
});

export const updateSecretSchema = z.object({
    value: z.string().max(65536),
});