import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

/**
 * Variación porcentual redondeada entre dos periodos.
 *
 * Cuando el periodo previo es 0 no existe base de comparación: se devuelve
 * `100` si hubo actividad y `0` si ambos periodos están vacíos. La UI decide
 * si ese caso debe mostrarse como "nuevo" en lugar de como porcentaje.
 */
export function calculatePercentageChange(
    current: number,
    previous: number,
): number {
    if (previous === 0) {
        return current > 0 ? 100 : 0;
    }

    return Math.round(((current - previous) / previous) * 100);
}

