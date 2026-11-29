import type { Location, Prisma } from "@prisma/client";
import { connection } from "next/server";
import type { LocationPhone } from "@/config/types";
import { prisma } from "@/lib/prisma";

export type ActiveLocation = Omit<Location, "phones"> & {
    phones: LocationPhone[];
};

function parseLocationPhone(value: Prisma.JsonValue): LocationPhone | null {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return null;
    }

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

export async function getActiveLocations(): Promise<ActiveLocation[]> {
    await connection();

    let records: Location[];
    try {
        records = await prisma.location.findMany({
            where: { isActive: true },
            orderBy: { id: "asc" },
        });
    } catch (error) {
        console.error("Failed to load active dealership locations:", error);
        return [];
    }

    const locations = records.map(({ phones, ...location }) => ({
        ...location,
        phones: Array.isArray(phones)
            ? phones
                  .map(parseLocationPhone)
                  .filter((phone): phone is LocationPhone => phone !== null)
            : [],
    }));

    const candidates = locations
        .flatMap((location, locationIndex) =>
            location.phones.map((phone, phoneIndex) => ({
                locationIndex,
                phoneIndex,
                phone,
            })),
        )
        .sort(
            (a, b) =>
                Number(b.phone.isPrimary) - Number(a.phone.isPrimary) ||
                a.locationIndex - b.locationIndex ||
                a.phoneIndex - b.phoneIndex,
        );

    const seenNumbers = new Set<string>();
    const retainedPhones = new Map<number, Set<number>>();

    for (const candidate of candidates) {
        const normalizedNumber = candidate.phone.number.replace(/\D/g, "");
        if (seenNumbers.has(normalizedNumber)) continue;

        seenNumbers.add(normalizedNumber);
        const retainedForLocation =
            retainedPhones.get(candidate.locationIndex) ?? new Set<number>();
        retainedForLocation.add(candidate.phoneIndex);
        retainedPhones.set(candidate.locationIndex, retainedForLocation);
    }

    return locations.map((location, locationIndex) => ({
        ...location,
        phones: location.phones.filter((_, phoneIndex) =>
            retainedPhones.get(locationIndex)?.has(phoneIndex),
        ),
    }));
}
