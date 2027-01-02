import SiAudi from "@icons-pack/react-simple-icons/icons/SiAudi";
import SiBmw from "@icons-pack/react-simple-icons/icons/SiBmw";
import SiChevrolet from "@icons-pack/react-simple-icons/icons/SiChevrolet";
import SiFiat from "@icons-pack/react-simple-icons/icons/SiFiat";
import SiFord from "@icons-pack/react-simple-icons/icons/SiFord";
import SiHonda from "@icons-pack/react-simple-icons/icons/SiHonda";
import SiHyundai from "@icons-pack/react-simple-icons/icons/SiHyundai";
import SiJeep from "@icons-pack/react-simple-icons/icons/SiJeep";
import SiKia from "@icons-pack/react-simple-icons/icons/SiKia";
import SiMazda from "@icons-pack/react-simple-icons/icons/SiMazda";
import SiMitsubishi from "@icons-pack/react-simple-icons/icons/SiMitsubishi";
import SiNissan from "@icons-pack/react-simple-icons/icons/SiNissan";
import SiPeugeot from "@icons-pack/react-simple-icons/icons/SiPeugeot";
import SiPorsche from "@icons-pack/react-simple-icons/icons/SiPorsche";
import SiRam from "@icons-pack/react-simple-icons/icons/SiRam";
import SiRenault from "@icons-pack/react-simple-icons/icons/SiRenault";
import SiSeat from "@icons-pack/react-simple-icons/icons/SiSeat";
import SiSubaru from "@icons-pack/react-simple-icons/icons/SiSubaru";
import SiSuzuki from "@icons-pack/react-simple-icons/icons/SiSuzuki";
import SiTesla from "@icons-pack/react-simple-icons/icons/SiTesla";
import SiToyota from "@icons-pack/react-simple-icons/icons/SiToyota";
import SiVolkswagen from "@icons-pack/react-simple-icons/icons/SiVolkswagen";
import SiVolvo from "@icons-pack/react-simple-icons/icons/SiVolvo";

type MakeLogoIcon = typeof SiToyota;
const DEFAULT_CAR_LOGOS_BASE_URL =
  "https://raw.githubusercontent.com/filippofilip95/car-logos-dataset/master/logos/optimized";
const makeLogoSlugOverrides: Record<string, string> = {
  "bmw-alpina": "alpina",
};

export function normalizeMakeSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getCarLogoDatasetUrl(makeName: string): string {
  const normalizedSlug = normalizeMakeSlug(makeName);
  const slug = makeLogoSlugOverrides[normalizedSlug] ?? normalizedSlug;
  const baseUrl =
    process.env.NEXT_PUBLIC_CAR_LOGOS_BASE_URL?.trim().replace(/\/+$/, "") ||
    DEFAULT_CAR_LOGOS_BASE_URL;

  return `${baseUrl}/${slug}.png`;
}

const makeLogoIcons: Record<string, MakeLogoIcon> = {
  audi: SiAudi,
  bmw: SiBmw,
  chevrolet: SiChevrolet,
  fiat: SiFiat,
  ford: SiFord,
  honda: SiHonda,
  hyundai: SiHyundai,
  jeep: SiJeep,
  kia: SiKia,
  mazda: SiMazda,
  mitsubishi: SiMitsubishi,
  nissan: SiNissan,
  peugeot: SiPeugeot,
  porsche: SiPorsche,
  ram: SiRam,
  renault: SiRenault,
  seat: SiSeat,
  subaru: SiSubaru,
  suzuki: SiSuzuki,
  tesla: SiTesla,
  toyota: SiToyota,
  volkswagen: SiVolkswagen,
  volvo: SiVolvo,
};

export function getMakeLogoIcon(name: string): MakeLogoIcon | null {
  return makeLogoIcons[normalizeMakeSlug(name)] ?? null;
}

export function getValidMakeImageSrc(image?: string | null): string | null {
  const value = image?.trim();
  if (!value) return null;

  if (value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }

  try {
    const url = new URL(value);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password ||
      url.hostname === "vl.imgix.net" ||
      url.hostname.endsWith(".vl.imgix.net")
    ) {
      return null;
    }

    return value;
  } catch {
    return null;
  }
}

export function getMakeInitials(name: string): string {
  const words = name.trim().split(/[\s-]+/).filter(Boolean);
  if (words.length > 1) {
    return words
      .slice(0, 3)
      .map((word) => word[0])
      .join("")
      .toUpperCase();
  }

  return normalizeMakeSlug(name).replace(/-/g, "").slice(0, 3).toUpperCase() || "?";
}
