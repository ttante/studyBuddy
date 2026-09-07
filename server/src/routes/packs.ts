import { Router, Request, Response } from "express";
import { eq, desc } from "drizzle-orm";
import { schema } from "@studybuddy/shared";
import { db } from "../db/index.js";

const router = Router();

router.get("/packs/:id/outputs", async (req: Request, res: Response) => {
  const { id } = req.params;

  const outputs = await db
    .select({
      type:    schema.outputs.type,
      status:  schema.outputs.status,
      content: schema.outputs.content,
    })
    .from(schema.outputs)
    .where(eq(schema.outputs.studyPackId, id));

  res.json({ outputs });
});

router.get("/packs/:id", async (req: Request, res: Response) => {
  const { id } = req.params;

  const [pack] = await db
    .select()
    .from(schema.studyPacks)
    .where(eq(schema.studyPacks.id, id))
    .limit(1);

  if (!pack) {
    res.status(404).json({ error: "Pack not found" });
    return;
  }

  const [latestEvent] = await db
    .select({ status: schema.packStatusEvents.status })
    .from(schema.packStatusEvents)
    .where(eq(schema.packStatusEvents.studyPackId, id))
    .orderBy(desc(schema.packStatusEvents.id))
    .limit(1);

  res.json({
    id: pack.id,
    title: pack.title,
    sourceType: pack.sourceType,
    status: latestEvent?.status ?? "pending",
    createdAt: pack.createdAt,
  });
});

export { router as packsRouter };
