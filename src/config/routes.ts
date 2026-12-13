export const routes = {
  home: "/",
  inventory: "/inventory",
  singleClassified: (slug: string) => `/inventory/${slug}`,
  reserve: (slug: string) => `/inventory/${slug}/reserve`,
  reserveSuccess: (slug: string) => `/inventory/${slug}/reserve/success`,
  favourites: "/favourites",
  signIn: "/auth/sign-in",
  challenge: "/auth/challenge",
  admin: {
    dashboard: "/admin/dashboard",
    classifieds: "/admin/classifieds",
    customers: "/admin/customers",
    settings: "/admin/settings",
  },
} as const;
