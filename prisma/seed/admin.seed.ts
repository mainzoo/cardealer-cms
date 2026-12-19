import { UserRole, type PrismaClient } from "@prisma/client";
import { bcryptPasswordHash } from "../../src/lib/bcrypt";

/** Credenciales del administrador para desarrollo y pruebas. */
const ADMIN_EMAIL = "admin@cardealer.com";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "abc123#";

/**
 * Crea o actualiza el usuario administrador.
 *
 * Es idempotente: el `upsert` se resuelve por `email`, por lo que puede
 * ejecutarse varias veces sin duplicar filas ni fallar por clave única.
 */
export async function seedAdmin(prisma: PrismaClient, locationId?: number) {
    const hashPassword = await bcryptPasswordHash(ADMIN_PASSWORD);
    const location = locationId === undefined ? {} : { locationId };

    const admin = await prisma.user.upsert({
        where: { email: ADMIN_EMAIL },
        update: {
            hashPassword,
            role: UserRole.ADMIN,
            ...location,
        },
        create: {
            email: ADMIN_EMAIL,
            hashPassword,
            role: UserRole.ADMIN,
            ...location,
        },
        select: { id: true, email: true, role: true, locationId: true },
    });

    console.log(`Seeded admin user ${admin.email}.`);
    return admin;
}
