import { compare, hash } from "bcryptjs";

/**
 * Coste de bcrypt. 12 rondas suponen ~250-350 ms en hardware típico,
 * un equilibrio razonable entre seguridad y latencia de login.
 */
const SALT_ROUNDS = 12;

export async function bcryptPasswordHash(password: string): Promise<string> {
  return hash(password, SALT_ROUNDS);
}

export async function bcryptPasswordCompare(
  password: string,
  hashedPassword: string,
): Promise<boolean> {
  return compare(password, hashedPassword);
}
