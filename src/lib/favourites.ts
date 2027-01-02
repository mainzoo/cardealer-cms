import "server-only";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis-store";

export const getFavouriteRedisKey = (sourceId: string) =>
  `favourites:${sourceId}`;

export async function getValidFavouriteIds(sourceId: string): Promise<number[]> {
  const redisKey = getFavouriteRedisKey(sourceId);
  const [storedIds, legacyIds] = await Promise.all([
    redis.smembers(redisKey),
    redis.smembers(sourceId),
  ]);
  if (legacyIds.length > 0) {
    for (const id of legacyIds) {
      await redis.sadd(redisKey, String(id));
    }
    await redis.del(sourceId);
  }

  const allStoredIds = [...storedIds, ...legacyIds.map(String)];
  const parsedIds = [...new Set(allStoredIds)].map((id) => ({
    stored: String(id),
    id: Number(id),
  }));
  const validCandidates = parsedIds.filter(
    ({ id }) => Number.isSafeInteger(id) && id > 0,
  );
  const validVehicles = validCandidates.length
    ? await prisma.classified.findMany({
        where: {
          id: { in: validCandidates.map(({ id }) => id) },
          status: "LIVE",
        },
        select: { id: true },
      })
    : [];
  const validIds = new Set(validVehicles.map(({ id }) => id));
  const staleIds = parsedIds
    .filter(({ id }) => !validIds.has(id))
    .map(({ stored }) => stored);

  if (staleIds.length > 0) {
    await Promise.all(staleIds.map((id) => redis.srem(redisKey, id)));
  }

  return validVehicles.map(({ id }) => id);
}
