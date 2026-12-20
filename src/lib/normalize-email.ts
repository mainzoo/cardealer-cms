/**
 * Normaliza un email para comparaciones y almacenamiento en `normalized_email`.
 *
 * Regla única del dominio: `trim` + `lowercase`, equivalente SQL a
 * `lower(btrim(email))`. No añadir aquí lógica dependiente de locale.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
