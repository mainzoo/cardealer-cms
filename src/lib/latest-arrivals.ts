import "server-only";

const RECENT_ARRIVALS_DAYS = 15;

export const getRecentArrivalsCutoff = () =>
  new Date(Date.now() - RECENT_ARRIVALS_DAYS * 24 * 60 * 60 * 1000);
