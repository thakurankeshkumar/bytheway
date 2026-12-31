import { z } from "zod";


export const userSearchSchema = z.object({
    q: z.string().trim().min(2, "Enter at least 2 characters.").max(30, "Search query is too long."),
})

export type UserSearchInput = z.infer<typeof userSearchSchema>;