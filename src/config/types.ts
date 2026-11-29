import type { Location, Prisma } from "@prisma/client";

export interface LocationPhone {
    label: string;
    number: string;
    isWhatsapp: boolean;
    isPrimary: boolean;
}

export type ActiveLocation = Omit<
    Pick<
        Location,
        | "id"
        | "name"
        | "slug"
        | "address"
        | "city"
        | "state"
        | "zipCode"
        | "country"
        | "phones"
        | "businessHours"
        | "latitude"
        | "longitude"
        | "isActive"
    >,
    "phones"
> & {
    phones: LocationPhone[];
};

export type SearchParams = Record<string, string | string[] | undefined>;

export type RouteParams = Record<string, string | string[]>;

export type CustomPageProps<
    TParams extends RouteParams = RouteParams,
    TSearchParams extends SearchParams = SearchParams,
> = {
    params: Promise<TParams>;
    searchParams: Promise<TSearchParams>;
};

export type AwaitedPageProps<
    TParams extends RouteParams = RouteParams,
    TSearchParams extends SearchParams = SearchParams,
> = {
    params: TParams;
    searchParams: TSearchParams;
};

export type ClassifiedWithImages = Prisma.ClassifiedGetPayload<{
    include: {
        images: true;
    }
}>;

export type Favourites = { ids: number[] };

