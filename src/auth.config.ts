import { PrismaAdapter } from "@auth/prisma-adapter";
import { CredentialsSignin, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { UserRole } from "@prisma/client";
import { signInSchema } from "@/app/schemas/auth.schema";
import { routes } from "@/config/routes";
import { bcryptPasswordCompare } from "@/lib/bcrypt";
import { hashAuthIdentifier } from "@/lib/auth/request-ip";
import { normalizeEmail } from "@/lib/normalize-email";
import { captureUnexpectedError } from "@/lib/observability";
import {
  loginFailureLimiter,
  RateLimitError,
  secondsUntil,
} from "@/lib/otp-rate-limit";
import { prisma } from "@/lib/prisma";

/** 30 días de validez del token de sesión. */
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
/** Refresco del token como máximo una vez cada 24 horas. */
const SESSION_UPDATE_AGE_SECONDS = 24 * 60 * 60;
/** La misma ventana en milisegundos, para comparar con `Session.expires`. */
const SESSION_TTL_MS = SESSION_MAX_AGE_SECONDS * 1000;

const USER_ROLE_VALUES: readonly string[] = Object.values(UserRole);

/**
 * Valida un rol en runtime sin casts: cualquier valor desconocido se descarta,
 * de modo que la autorización deniega en lugar de asumir privilegios.
 */
function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && USER_ROLE_VALUES.includes(value);
}

export const authConfig = {
  adapter: PrismaAdapter(prisma),
  trustHost: true,
  /**
   * Auth.js v5 solo admite el proveedor de credenciales con `strategy: "jwt"`:
   * con `"database"` lanza UnsupportedStrategy y el callback de credenciales
   * nunca crea la sesión en base de datos.
   */
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
  },
  pages: {
    signIn: routes.signIn,
  },
  providers: [
    Credentials({
      // La UI es propia (next-intl), así que no se declaran etiquetas aquí.
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      async authorize(credentials) {
        const parsed = signInSchema.safeParse(credentials);

        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;
        // Clave opaca: Redis nunca recibe el correo en claro.
        const limiterKey = hashAuthIdentifier("email", normalizeEmail(email));

        try {
          // Se comprueba sin consumir: los tokens solo se gastan en fallos.
          const { remaining, reset } =
            await loginFailureLimiter.getRemaining(limiterKey);

          if (remaining <= 0) {
            throw new RateLimitError(secondsUntil(reset));
          }

          const user = await prisma.user.findUnique({
            where: { email },
            select: {
              id: true,
              email: true,
              hashPassword: true,
              role: true,
            },
          });

          if (!user) {
            await loginFailureLimiter.limit(limiterKey);
            return null;
          }

          const passwordMatches = await bcryptPasswordCompare(
            password,
            user.hashPassword,
          );

          if (!passwordMatches) {
            await loginFailureLimiter.limit(limiterKey);
            return null;
          }

          // `require2fa: true` refleja el valor por defecto de `Session.require2fa`.
          // El flujo de /auth/challenge lo limpiará tras verificar el código.
          return {
            id: user.id,
            email: user.email,
            require2fa: true,
            role: user.role,
          };
        } catch (error) {
          // El límite debe llegar al cliente como un código propio, no como
          // credenciales inválidas.
          if (error instanceof RateLimitError) {
            throw error;
          }

          // Credenciales inválidas son un resultado de dominio: no se reportan.
          if (error instanceof CredentialsSignin) {
            return null;
          }

          // No se filtra el motivo al cliente: Auth.js responderá CredentialsSignin.
          const correlationId = captureUnexpectedError(error, {
            operation: "auth.authorize",
          });

          console.error("[auth] credentials authorize failed", correlationId);
          return null;
        }
      },
    }),
  ],
  /**
   * Sesión híbrida: la cookie contiene un token opaco (`Session.sessionToken`)
   * y PostgreSQL es la fuente de verdad de la expiración y de `require2fa`.
   */
  jwt: {
    async encode({ token }) {
      const sessionToken = token?.id;

      if (typeof sessionToken !== "string") {
        throw new Error("[auth] Missing session token while encoding the session");
      }

      return sessionToken;
    },
    async decode({ token }) {
      if (!token) {
        return null;
      }

      try {
        const session = await prisma.session.findUnique({
          where: { sessionToken: token },
          select: {
            userId: true,
            expires: true,
            require2fa: true,
            user: { select: { email: true, role: true } },
          },
        });

        if (!session) {
          return null;
        }

        if (session.expires.getTime() <= Date.now()) {
          await prisma.session.deleteMany({ where: { sessionToken: token } });
          return null;
        }

        let expires = session.expires;

        // Se renueva como máximo una vez por `updateAge` para evitar escrituras
        // en cada request.
        if (
          expires.getTime() - Date.now() <=
          SESSION_TTL_MS - SESSION_UPDATE_AGE_SECONDS * 1000
        ) {
          expires = new Date(Date.now() + SESSION_TTL_MS);
          await prisma.session.update({
            where: { sessionToken: token },
            data: { expires },
          });
        }

        return {
          sub: session.userId,
          id: token,
          email: session.user.email,
          require2fa: session.require2fa,
          // El rol se lee de `User` en cada decode: única fuente de verdad.
          role: session.user.role,
          exp: Math.floor(expires.getTime() / 1000),
        };
      } catch (error) {
        const correlationId = captureUnexpectedError(error, {
          operation: "auth.session.decode",
        });

        console.error("[auth] session decode failed", correlationId);
        return null;
      }
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      const userId = user?.id;

      if (typeof userId !== "string") {
        // Lecturas posteriores: el token ya viene resuelto desde `decode`.
        return token;
      }

      const sessionToken = crypto.randomUUID();
      const expires = new Date(Date.now() + SESSION_TTL_MS);

      const session = await prisma.session.create({
        data: {
          userId,
          sessionToken,
          expires,
          // El valor por defecto del esquema es `true`; se hace explícito para
          // que el token refleje exactamente lo persistido.
          require2fa: user?.require2fa ?? true,
        },
        select: { sessionToken: true, expires: true, require2fa: true },
      });

      return {
        ...token,
        sub: userId,
        id: session.sessionToken,
        require2fa: session.require2fa,
        // `user.role` viene de `authorize`; solo se añade si es un rol válido.
        ...(isUserRole(user?.role) ? { role: user.role } : {}),
        exp: Math.floor(session.expires.getTime() / 1000),
      };
    },
    session({ session, token }) {
      const require2fa = token.require2fa ?? true;

      if (session.user) {
        if (typeof token.sub === "string") {
          session.user.id = token.sub;
        }
        session.user.require2fa = require2fa;

        // Sin rol válido no se asigna nada: la autorización denegará el acceso.
        if (isUserRole(token.role)) {
          session.user.role = token.role;
        }
      }
      session.require2fa = require2fa;

      return session;
    },
  },
  events: {
    async signOut(message) {
      if (!("token" in message)) {
        return;
      }

      const sessionToken = message.token?.id;

      if (typeof sessionToken !== "string") {
        return;
      }

      try {
        await prisma.session.deleteMany({ where: { sessionToken } });
      } catch (error) {
        const correlationId = captureUnexpectedError(error, {
          operation: "auth.session.delete-on-sign-out",
        });

        console.error("[auth] session delete failed", correlationId);
      }
    },
  },
} satisfies NextAuthConfig;
