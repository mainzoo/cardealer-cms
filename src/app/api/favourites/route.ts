import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { redis, ratelimit } from "@/lib/redis-store";
import { setSourceId } from "@/lib/source-id";
import {
  getFavouriteRedisKey,
  getValidFavouriteIds,
} from "@/lib/favourites";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip") ?? "127.0.0.1";
  const { success } = await ratelimit.limit(ip);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await req.json();
  const schema = z.object({ id: z.number().int() });
  const result = schema.safeParse(body);

  if (!result.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { id } = result.data;
  const sourceId = await setSourceId();
  await getValidFavouriteIds(sourceId);
  const redisKey = getFavouriteRedisKey(sourceId);
  const liveClassified = await prisma.classified.findFirst({
    where: { id, status: "LIVE" },
    select: { id: true },
  });

  if (!liveClassified) {
    const ids = await getValidFavouriteIds(sourceId);
    revalidatePath("/[locale]/favourites", "page");
    revalidatePath("/[locale]/inventory", "page");
    return NextResponse.json(
      { error: "Vehicle is not available", ids },
      { status: 404 },
    );
  }

  const isFavourite = await redis.sismember(redisKey, id.toString());
  
  if (isFavourite) {
    await redis.srem(redisKey, id.toString());
  } else {
    await redis.sadd(redisKey, id.toString());
  }

  const ids = await getValidFavouriteIds(sourceId);
  revalidatePath("/[locale]/favourites", "page");
  revalidatePath("/[locale]/inventory", "page");

  return NextResponse.json({ ids }, { status: 200 });
}
