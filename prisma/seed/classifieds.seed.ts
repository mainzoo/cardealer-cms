import {
  BodyType,
  ClassifiedStatus,
  Color,
  CurrencyCode,
  Drivetrain,
  FuelType,
  OdoUnit,
  PrismaClient,
  Transmission,
} from "@prisma/client";
import { faker } from "@faker-js/faker";
import type { Location } from "@prisma/client";

type PlannedVehicle = {
  modelName: string;
  variantName: string;
  status: ClassifiedStatus;
  bodyType: BodyType;
  drivetrain: Drivetrain;
  fuelType: FuelType;
  transmission?: Transmission;
};

type MakePlan = {
  name: string;
  label: string;
  priceRange: [number, number];
  vehicles: PlannedVehicle[];
};

const makePlans: MakePlan[] = [
  {
    name: "TOYOTA",
    label: "Toyota",
    priceRange: [19000, 46000],
    vehicles: [
      { modelName: "CAMRY", variantName: "LE", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.FWD, fuelType: FuelType.GASOLINE },
      { modelName: "RAV4", variantName: "XLE", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
      { modelName: "COROLLA", variantName: "SE", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.FWD, fuelType: FuelType.GASOLINE },
      { modelName: "TACOMA", variantName: "TRD Off-Road", status: ClassifiedStatus.LIVE, bodyType: BodyType.TRUCK, drivetrain: Drivetrain.FOUR_WD, fuelType: FuelType.GASOLINE },
      { modelName: "HIGHLANDER", variantName: "XLE", status: ClassifiedStatus.SOLD, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.HYBRID },
    ],
  },
  {
    name: "FORD",
    label: "Ford",
    priceRange: [20000, 62000],
    vehicles: [
      { modelName: "F-150", variantName: "XLT", status: ClassifiedStatus.LIVE, bodyType: BodyType.TRUCK, drivetrain: Drivetrain.FOUR_WD, fuelType: FuelType.GASOLINE },
      { modelName: "MUSTANG", variantName: "GT", status: ClassifiedStatus.LIVE, bodyType: BodyType.COUPE, drivetrain: Drivetrain.RWD, fuelType: FuelType.GASOLINE, transmission: Transmission.MANUAL },
      { modelName: "EXPLORER", variantName: "XLT", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
      { modelName: "ESCAPE", variantName: "SE", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.FWD, fuelType: FuelType.HYBRID },
      { modelName: "BRONCO", variantName: "Big Bend", status: ClassifiedStatus.DRAFT, bodyType: BodyType.SUV, drivetrain: Drivetrain.FOUR_WD, fuelType: FuelType.GASOLINE },
    ],
  },
  {
    name: "HONDA",
    label: "Honda",
    priceRange: [18000, 42000],
    vehicles: [
      { modelName: "CIVIC", variantName: "EX", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.FWD, fuelType: FuelType.GASOLINE },
      { modelName: "CR-V", variantName: "EX-L", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
      { modelName: "ACCORD", variantName: "Sport", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.FWD, fuelType: FuelType.HYBRID },
      { modelName: "HR-V", variantName: "LX", status: ClassifiedStatus.SOLD, bodyType: BodyType.SUV, drivetrain: Drivetrain.FWD, fuelType: FuelType.GASOLINE },
      { modelName: "PILOT", variantName: "Touring", status: ClassifiedStatus.DRAFT, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
    ],
  },
  {
    name: "CHEVROLET",
    label: "Chevrolet",
    priceRange: [19000, 62000],
    vehicles: [
      { modelName: "SILVERADO 1500", variantName: "LT", status: ClassifiedStatus.LIVE, bodyType: BodyType.TRUCK, drivetrain: Drivetrain.FOUR_WD, fuelType: FuelType.GASOLINE },
      { modelName: "EQUINOX", variantName: "LT", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
      { modelName: "MALIBU", variantName: "LT", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.FWD, fuelType: FuelType.GASOLINE },
      { modelName: "TAHOE", variantName: "LT", status: ClassifiedStatus.SOLD, bodyType: BodyType.SUV, drivetrain: Drivetrain.FOUR_WD, fuelType: FuelType.GASOLINE },
      { modelName: "TRAVERSE", variantName: "LT", status: ClassifiedStatus.DRAFT, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
    ],
  },
  {
    name: "BMW",
    label: "BMW",
    priceRange: [26000, 72000],
    vehicles: [
      { modelName: "3 SERIES", variantName: "330i", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.RWD, fuelType: FuelType.GASOLINE },
      { modelName: "X3", variantName: "xDrive30i", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
      { modelName: "X5", variantName: "xDrive40i", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
      { modelName: "4 SERIES", variantName: "430i", status: ClassifiedStatus.SOLD, bodyType: BodyType.COUPE, drivetrain: Drivetrain.RWD, fuelType: FuelType.GASOLINE },
      { modelName: "5 SERIES", variantName: "530i", status: ClassifiedStatus.DRAFT, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.RWD, fuelType: FuelType.GASOLINE },
    ],
  },
  {
    name: "NISSAN",
    label: "Nissan",
    priceRange: [17000, 40000],
    vehicles: [
      { modelName: "ALTIMA", variantName: "SV", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.FWD, fuelType: FuelType.GASOLINE },
      { modelName: "ROGUE", variantName: "SV", status: ClassifiedStatus.LIVE, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
      { modelName: "SENTRA", variantName: "SR", status: ClassifiedStatus.LIVE, bodyType: BodyType.SEDAN, drivetrain: Drivetrain.FWD, fuelType: FuelType.GASOLINE },
      { modelName: "FRONTIER", variantName: "SV", status: ClassifiedStatus.SOLD, bodyType: BodyType.TRUCK, drivetrain: Drivetrain.FOUR_WD, fuelType: FuelType.GASOLINE },
      { modelName: "PATHFINDER", variantName: "SL", status: ClassifiedStatus.DRAFT, bodyType: BodyType.SUV, drivetrain: Drivetrain.AWD, fuelType: FuelType.GASOLINE },
    ],
  },
];

const possibleFeatures = [
  "Bluetooth",
  "Backup Camera",
  "Leather Seats",
  "Sunroof",
  "Navigation System",
  "Heated Seats",
  "Apple CarPlay",
  "Android Auto",
  "Keyless Entry",
  "Parking Sensors",
  "Blind Spot Monitor",
  "Adaptive Cruise Control",
  "LED Headlights",
  "Alloy Wheels",
];

export async function seedClassifieds(
  prisma: PrismaClient,
  locations: Pick<Location, "id" | "city">[],
) {
  console.time("seedClassifieds");

  const plannedVehicles = makePlans.flatMap((make) =>
    make.vehicles.map((vehicle) => ({ ...vehicle, make })),
  );
  const statusCounts = {
    [ClassifiedStatus.LIVE]: plannedVehicles.filter(
      ({ status }) => status === ClassifiedStatus.LIVE,
    ).length,
    [ClassifiedStatus.SOLD]: plannedVehicles.filter(
      ({ status }) => status === ClassifiedStatus.SOLD,
    ).length,
    [ClassifiedStatus.DRAFT]: plannedVehicles.filter(
      ({ status }) => status === ClassifiedStatus.DRAFT,
    ).length,
  };

  if (
    plannedVehicles.length !== 30 ||
    statusCounts[ClassifiedStatus.LIVE] !== 20 ||
    statusCounts[ClassifiedStatus.SOLD] !== 5 ||
    statusCounts[ClassifiedStatus.DRAFT] !== 5
  ) {
    throw new Error("The demo vehicle plan must contain 20 LIVE, 5 SOLD, and 5 DRAFT records.");
  }

  const tampa = locations.find(({ city }) => city === "Tampa");
  const orlando = locations.find(({ city }) => city === "Orlando");
  if (!tampa || !orlando) {
    throw new Error("Both Tampa and Orlando locations are required to seed classifieds.");
  }

  const makes = await prisma.make.findMany({
    where: { name: { in: makePlans.map(({ name }) => name) } },
    select: { id: true, name: true },
  });
  const makeIds = new Map(makes.map((make) => [make.name, make.id]));
  const missingMakes = makePlans
    .map(({ name }) => name)
    .filter((name) => !makeIds.has(name));
  if (missingMakes.length) {
    throw new Error(`Missing makes in taxonomy: ${missingMakes.join(", ")}.`);
  }

  faker.seed(20261129);
  let vehicleIndex = 0;

  const retainedClassifiedCount = await prisma.$transaction(async (tx) => {
    const retained = await tx.classified.count({
      where: { reservations: { some: {} } },
    });

    await tx.classified.deleteMany({
      where: { reservations: { none: {} } },
    });

    for (const { make, modelName, variantName, status, bodyType, drivetrain, fuelType, transmission } of plannedVehicles) {
      const makeId = makeIds.get(make.name);
      if (makeId === undefined) {
        throw new Error(`Missing make in taxonomy: ${make.name}.`);
      }

      const model = await tx.model.upsert({
        where: { name_makeId: { name: modelName, makeId } },
        update: {},
        create: { name: modelName, makeId },
      });
      const variant = await tx.modelVariant.upsert({
        where: { name_modelId: { name: variantName, modelId: model.id } },
        update: {},
        create: {
          name: variantName,
          modelId: model.id,
          yearStart: 2015,
          yearEnd: 2026,
        },
      });

      const yearStart = Math.max(2015, variant.yearStart);
      const yearEnd = Math.min(2026, variant.yearEnd);
      const year = faker.number.int({
        min: yearStart <= yearEnd ? yearStart : variant.yearStart,
        max: yearStart <= yearEnd ? yearEnd : variant.yearEnd,
      });
      const title = `${year} ${make.label} ${modelName} ${variantName}`;
      const slug = `${faker.helpers.slugify(title).toLowerCase()}-${faker.string.alphanumeric(6).toLowerCase()}`;
      const price = faker.number.int({ min: make.priceRange[0], max: make.priceRange[1] });
      const odoReading = faker.number.int({ min: 8000, max: 85000 });
      const features = faker.helpers.arrayElements(
        possibleFeatures,
        faker.number.int({ min: 4, max: 8 }),
      );
      const locationId = vehicleIndex % 2 === 0 ? tampa.id : orlando.id;

      await tx.classified.create({
        data: {
          title,
          slug,
          vin: faker.vehicle.vin(),
          year,
          price,
          odoReading,
          doors: bodyType === BodyType.COUPE ? 2 : 4,
          seats: bodyType === BodyType.SUV ? 7 : 5,
          makeId,
          modelId: model.id,
          modelVariantId: variant.id,
          locationId,
          status,
          transmission: transmission ?? Transmission.AUTOMATIC,
          fuelType,
          bodyType,
          color: faker.helpers.arrayElement(Object.values(Color)),
          drivetrain,
          currency: CurrencyCode.USD,
          odoUnit: OdoUnit.MILES,
          features,
          views: faker.number.int({ min: 0, max: 2500 }),
          description: faker.lorem.sentences({ min: 2, max: 4 }),
        },
      });

      vehicleIndex++;
    }

    return retained;
  });

  if (retainedClassifiedCount > 0) {
    console.log(
      `Skipping exact classified totals: ${retainedClassifiedCount} classified(s) retained because they have reservations.`,
    );
  } else {
    const [total, groupedStatuses, groupedLocations] = await Promise.all([
      prisma.classified.count(),
      prisma.classified.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.classified.groupBy({
        by: ["locationId"],
        _count: { _all: true },
      }),
    ]);
    const countForStatus = (status: ClassifiedStatus) =>
      groupedStatuses.find((group) => group.status === status)?._count._all ?? 0;
    const tampaCount =
      groupedLocations.find((group) => group.locationId === tampa.id)?._count._all ?? 0;
    const orlandoCount =
      groupedLocations.find((group) => group.locationId === orlando.id)?._count._all ?? 0;

    if (
      total !== 30 ||
      countForStatus(ClassifiedStatus.LIVE) !== 20 ||
      countForStatus(ClassifiedStatus.SOLD) !== 5 ||
      countForStatus(ClassifiedStatus.DRAFT) !== 5 ||
      tampaCount !== 15 ||
      orlandoCount !== 15
    ) {
      throw new Error("Seed verification failed for classified totals, statuses, or locations.");
    }
  }

  console.log("Seeded 30 classifieds: 20 LIVE, 5 SOLD, 5 DRAFT; 15 per location.");
  console.timeEnd("seedClassifieds");
}
