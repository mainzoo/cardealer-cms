import { Prisma, PrismaClient } from "@prisma/client";
import { faker } from "@faker-js/faker";
import type { LocationPhone } from "../../src/config/types";

const tampaPhones: LocationPhone[] = [
    { label: "Sales & Inventory", number: "+1-813-555-0101", isWhatsapp: false, isPrimary: true },
    { label: "WhatsApp Direct", number: "+1-813-555-0102", isWhatsapp: true, isPrimary: false },
    { label: "Financing Desk", number: "+1-813-555-0103", isWhatsapp: false, isPrimary: false },
];

const orlandoPhones: LocationPhone[] = [
    { label: "Main Lot Sales", number: "+1-407-555-0101", isWhatsapp: false, isPrimary: true },
    { label: "WhatsApp Direct", number: "+1-407-555-0102", isWhatsapp: true, isPrimary: false },
    { label: "Customer Support", number: "+1-407-555-0103", isWhatsapp: false, isPrimary: false },
];

const toJsonPhones = (phones: LocationPhone[]): Prisma.InputJsonArray =>
    phones.map(({ label, number, isWhatsapp, isPrimary }) => ({
        label,
        number,
        isWhatsapp,
        isPrimary,
    }));

export async function seedLocations(prisma: PrismaClient) {
    const tampaPhonesJson = toJsonPhones(tampaPhones);
    const orlandoPhonesJson = toJsonPhones(orlandoPhones);

    const tampaLocation = await prisma.location.upsert({
        where: { slug: "tampa-used-auto-center" },
        update: {
            name: "Tampa Used Auto Center",
            address: "123 W Cass St",
            city: "Tampa",
            state: "FL",
            zipCode: "33602",
            country: "US",
            phones: tampaPhonesJson,
            businessHours: "Mon - Sat: 9:00 AM - 7:00 PM | Sun: 11:00 AM - 5:00 PM",
            latitude: 27.9506,
            longitude: -82.4572,
            isActive: true,
        },
        create: {
            name: "Tampa Used Auto Center",
            slug: "tampa-used-auto-center",
            address: "123 W Cass St",
            city: "Tampa",
            state: "FL",
            zipCode: "33602",
            phones: tampaPhonesJson,
            businessHours: "Mon - Sat: 9:00 AM - 7:00 PM | Sun: 11:00 AM - 5:00 PM",
            latitude: 27.9506,
            longitude: -82.4572,
        },
    });

    const orlandoLocation = await prisma.location.upsert({
        where: { slug: "orlando-pre-owned-motors" },
        update: {
            name: "Orlando Pre-Owned Motors",
            address: "101 S Orange Ave",
            city: "Orlando",
            state: "FL",
            zipCode: "32801",
            country: "US",
            phones: orlandoPhonesJson,
            businessHours: "Mon - Sat: 9:00 AM - 7:00 PM | Sun: 12:00 PM - 5:00 PM",
            latitude: 28.5383,
            longitude: -81.3792,
            isActive: true,
        },
        create: {
            name: "Orlando Pre-Owned Motors",
            slug: "orlando-pre-owned-motors",
            address: "101 S Orange Ave",
            city: "Orlando",
            state: "FL",
            zipCode: "32801",
            phones: orlandoPhonesJson,
            businessHours: "Mon - Sat: 9:00 AM - 7:00 PM | Sun: 12:00 PM - 5:00 PM",
            latitude: 28.5383,
            longitude: -81.3792,
        },
    });

    const locationIds = [tampaLocation.id, orlandoLocation.id];

    const unassignedClassifieds = await prisma.classified.findMany({
        where: { locationId: null },
        select: { id: true },
    });
    for (const { id } of unassignedClassifieds) {
        await prisma.classified.update({
            where: { id },
            data: { locationId: faker.helpers.arrayElement(locationIds) },
        });
    }

    const unassignedCustomers = await prisma.customer.findMany({
        where: { locationId: null },
        select: { id: true },
    });
    for (const { id } of unassignedCustomers) {
        await prisma.customer.update({
            where: { id },
            data: { locationId: faker.helpers.arrayElement(locationIds) },
        });
    }

    const unassignedUsers = await prisma.user.findMany({
        where: { locationId: null },
        select: { id: true },
    });
    for (const { id } of unassignedUsers) {
        await prisma.user.update({
            where: { id },
            data: { locationId: faker.helpers.arrayElement(locationIds) },
        });
    }

    console.log("Seeded Tampa and Orlando locations.");
    return [tampaLocation, orlandoLocation];
}
