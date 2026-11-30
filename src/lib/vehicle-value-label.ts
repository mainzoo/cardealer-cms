const vehicleValueKeys = {
  MILES: "miles",
  KILOMETERS: "kilometers",
  AUTOMATIC: "automatic",
  MANUAL: "manual",
  GASOLINE: "gasoline",
  DIESEL: "diesel",
  ELECTRIC: "electric",
  HYBRID: "hybrid",
  PLUG_IN_HYBRID: "plugInHybrid",
  SEDAN: "sedan",
  SUV: "suv",
  TRUCK: "truck",
  COUPE: "coupe",
  CONVERTIBLE: "convertible",
  HATCHBACK: "hatchback",
  WAGON: "wagon",
  VAN: "van",
  MINIVAN: "minivan",
  BLACK: "black",
  WHITE: "white",
  SILVER: "silver",
  GRAY: "gray",
  RED: "red",
  BLUE: "blue",
  BROWN: "brown",
  GREEN: "green",
  BEIGE: "beige",
  GOLD: "gold",
  YELLOW: "yellow",
  ORANGE: "orange",
  PURPLE: "purple",
  FWD: "fwd",
  RWD: "rwd",
  AWD: "awd",
  FOUR_WD: "fourWd",
} as const;

export type VehicleValueLabelKey =
  (typeof vehicleValueKeys)[keyof typeof vehicleValueKeys];

function isVehicleValue(
  value: string,
): value is keyof typeof vehicleValueKeys {
  return Object.prototype.hasOwnProperty.call(vehicleValueKeys, value);
}

export function translateVehicleValue(
  value: string,
  translate: (key: VehicleValueLabelKey) => string,
) {
  if (isVehicleValue(value)) {
    return translate(vehicleValueKeys[value]);
  }

  return value
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}
