import type { ActiveLocation } from "@/config/types";
import type { Location } from "@prisma/client";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import {
    dedupeLocationPhones,
    parseLocationPhones,
} from "@/lib/location-phones";

type LocationRecord = Omit<ActiveLocation, "phones"> & {
    phones: Location["phones"];
};

export async function getActiveLocations(): Promise<ActiveLocation[]> {
    await connection();

    let records: LocationRecord[];
    try {
        records = await prisma.location.findMany({
            where: { isActive: true },
            select: {
                id: true,
                name: true,
                slug: true,
                address: true,
                city: true,
                state: true,
                zipCode: true,
                country: true,
                phones: true,
                businessHours: true,
                latitude: true,
                longitude: true,
                isActive: true,
            },
            orderBy: { id: "asc" },
        });
    } catch (error) {
        console.error("Failed to load active dealership locations:", error);
        return [];
    }
    const locations = records.map(({ phones, ...location }) => ({
        ...location,
        phones: dedupeLocationPhones(parseLocationPhones(phones)),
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
