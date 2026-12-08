export const routes = {
  home: "/",
  inventory: "/inventory",
  singleClassified: (slug: string) => `/inventory/${slug}`,
  reserve: (slug: string) => `/inventory/${slug}/reserve`,
  reserveSuccess: (slug: string) => `/inventory/${slug}/reserve/success`,
  favourites: "/favourites",
} as const;
