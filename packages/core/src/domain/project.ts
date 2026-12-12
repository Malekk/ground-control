import { z } from "zod";
import { idSchema, repositoryFullNameSchema } from "./common.js";

export const projectSchema = z.object({
  id: idSchema,
  ownerId: idSchema,
  name: z.string().trim().min(1),
  repositoryFullName: repositoryFullNameSchema.nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Project = z.infer<typeof projectSchema>;
