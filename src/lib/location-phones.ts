import type { LocationPhone } from "@/config/types";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseLocationPhone(value: unknown): LocationPhone | null {
    if (!isRecord(value)) return null;

    const { label, number, isWhatsapp, isPrimary } = value;
    if (
        typeof label !== "string" ||
        typeof number !== "string" ||
        typeof isWhatsapp !== "boolean" ||
        typeof isPrimary !== "boolean" ||
        !number.replace(/\D/g, "")
    ) {
        return null;
    }

    return { label, number: number.trim(), isWhatsapp, isPrimary };
}

export function parseLocationPhones(phonesJson: unknown): LocationPhone[] {
    if (!Array.isArray(phonesJson)) return [];

    return phonesJson
        .map(parseLocationPhone)
        .filter((phone): phone is LocationPhone => phone !== null);
}

export function dedupeLocationPhones(phones: LocationPhone[]): LocationPhone[] {
    const candidates = phones
        .map((phone, index) => ({ phone, index }))
        .sort(
            (a, b) =>
                Number(b.phone.isPrimary) - Number(a.phone.isPrimary) ||
                a.index - b.index,
        );
    const seenNumbers = new Set<string>();
    const retainedIndexes = new Set<number>();

    for (const { phone, index } of candidates) {
        const normalizedNumber = phone.number.replace(/\D/g, "");
        if (!normalizedNumber || seenNumbers.has(normalizedNumber)) continue;

        seenNumbers.add(normalizedNumber);
        retainedIndexes.add(index);
    }

    return phones.filter((_, index) => retainedIndexes.has(index));
}
