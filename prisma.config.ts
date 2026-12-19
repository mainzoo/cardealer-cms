import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema",
  datasource: {
    url: env("DATABASE_URL"),
  },
  migrations: {
    // `schema` apunta a un directorio, por lo que Prisma no infiere `prisma/migrations`
    // y `migrate status` reportaba "No migration found". Fijamos la ruta explícitamente.
    path: "prisma/migrations",
    seed: "bun ./prisma/seed/seed.ts",
  },
});
