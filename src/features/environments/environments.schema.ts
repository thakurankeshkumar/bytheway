import { z } from "zod";

export const createEnvironmentSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().max(500).default(""),
});

export const updateEnvironmentSchema = z.object({
  name: z.string().trim().min(2).max(50).optional(),
  description: z.string().trim().max(500).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "Provide at least one field to update." }
);
