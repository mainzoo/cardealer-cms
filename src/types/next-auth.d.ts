import type { DefaultSession } from "next-auth";
import type { UserRole } from "@prisma/client";

declare module "next-auth" {
  interface User {
    /**
     * Copia del campo Prisma `User.hashPassword`.
     * Es opcional y nunca se devuelve desde `authorize`, de modo que el hash
     * no viaja al token ni a los callbacks. Solo se usa para verificar.
     */
    hashPassword?: string;
    /** Estado del reto 2FA (origen: Prisma `Session.require2fa`). */
    require2fa?: boolean;
    /** Rol vigente leído de Prisma `User.role`. */
    role?: UserRole;
  }

  interface Session {
    /** Estado del reto 2FA de la sesión (origen: Prisma `Session.require2fa`). */
    require2fa?: boolean;
    user: {
      id: string;
      require2fa: boolean;
      /**
       * Rol vigente. Es opcional a propósito: si falta, la autorización debe
       * denegar el acceso en lugar de asumir privilegios.
       */
      role?: UserRole;
    } & DefaultSession["user"];
  }
}

/**
 * `next-auth/jwt` re-exporta con `export *` desde `@auth/core/jwt`, por lo que
 * la augmentación debe declararse sobre el módulo que define `JWT` para que
 * los callbacks `jwt`/`session` vean los campos extendidos.
 */
declare module "@auth/core/jwt" {
  interface JWT {
    /**
     * Token opaco de `Session.sessionToken` (no el id del usuario).
     * La sesión real vive en PostgreSQL y se resuelve en `jwt.decode`.
     */
    id?: string;
    /** Estado del reto 2FA leído desde `Session.require2fa`. */
    require2fa?: boolean;
    /** Rol vigente leído de `User.role` en cada `decode`. */
    role?: UserRole;
  }
}
