import { Router, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@studybuddy/shared";
import { db } from "../db/index.js";
import { ingestQueue } from "../queues.js";

const router = Router();

const MAX_TEXT_LENGTH = 100_000;

const bodySchema = z.object({
  text:   z.string().min(1).max(MAX_TEXT_LENGTH),
  userId: z.string().uuid(),
  title:  z.string().min(1).max(500).optional(),
});

router.post("/ingest", async (req: Request, res: Response) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some(
      (i) => i.path[0] === "text" && i.code === "too_big",
    );
    res.status(400).json({
      error: tooLong
        ? `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters`
        : "Invalid request body",
      details: parsed.error.issues,
    });
    return;
  }

  const { text, userId, title } = parsed.data;

  const [pack] = await db
    .insert(schema.studyPacks)
    .values({
      userId,
      title:      title ?? text.slice(0, 80).trim(),
      sourceType: "text",
    })
    .returning({ id: schema.studyPacks.id });

  const [job] = await db
    .insert(schema.jobs)
    .values({
      studyPackId: pack.id,
      queue:       "ingest",
      stage:       "ingest",
      status:      "pending",
    })
    .returning({ id: schema.jobs.id });

  await db.insert(schema.packStatusEvents).values({
    studyPackId: pack.id,
    status:      "pending",
    payload:     { jobId: job.id },
  });

  const bullJob = await ingestQueue.add(
    "ingest",
    { packId: pack.id, jobId: job.id, text },
    { jobId: job.id },
  );

  await db
    .update(schema.jobs)
    .set({ bullJobId: bullJob.id ?? job.id })
    .where(eq(schema.jobs.id, job.id));

  res.status(202).json({ packId: pack.id, jobId: job.id });
});

export { router as ingestRouter };
