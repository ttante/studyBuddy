import { Router, Request, Response, NextFunction } from "express";
import { eq, and } from "drizzle-orm";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { z } from "zod";
import { schema } from "@studybuddy/shared";
import { db } from "../db/index.js";
import { config } from "../config.js";

const router = Router();

const ACCESS_TTL  = 15 * 60;        // 15 minutes in seconds
const REFRESH_TTL = 7 * 24 * 3600; // 7 days in seconds

function signAccess(userId: string, role: string) {
  return jwt.sign({ sub: userId, role }, config.JWT_SECRET, { expiresIn: ACCESS_TTL });
}

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function issueRefreshToken(userId: string) {
  const token = crypto.randomBytes(40).toString("hex");
  const expiresAt = new Date(Date.now() + REFRESH_TTL * 1000);
  await db.insert(schema.refreshTokens).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  return token;
}

// ─── register ─────────────────────────────────────────────────────────────────

const registerBody = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
});

router.post("/auth/register", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = registerBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Invalid request" }); return; }

    const { email, password } = parsed.data;

    const [existing] = await db.select({ id: schema.users.id })
      .from(schema.users).where(eq(schema.users.email, email)).limit(1);
    if (existing) { res.status(409).json({ error: "Email already registered" }); return; }

    const passwordHash = await bcrypt.hash(password, 12);
    const [user] = await db.insert(schema.users).values({ email, passwordHash }).returning({ id: schema.users.id, role: schema.users.role });

    const accessToken  = signAccess(user.id, user.role);
    const refreshToken = await issueRefreshToken(user.id);

    res.status(201).json({ accessToken, refreshToken });
  } catch (err) { next(err); }
});

// ─── login ────────────────────────────────────────────────────────────────────

const loginBody = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
});

router.post("/auth/login", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Invalid request" }); return; }

    const { email, password } = parsed.data;

    const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
    if (!user) { res.status(401).json({ error: "Invalid credentials" }); return; }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) { res.status(401).json({ error: "Invalid credentials" }); return; }

    await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));

    const accessToken  = signAccess(user.id, user.role);
    const refreshToken = await issueRefreshToken(user.id);

    res.json({ accessToken, refreshToken });
  } catch (err) { next(err); }
});

// ─── refresh ──────────────────────────────────────────────────────────────────

const refreshBody = z.object({ refreshToken: z.string().min(1) });

router.post("/auth/refresh", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = refreshBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "refreshToken required" }); return; }

    const { refreshToken } = parsed.data;
    const tokenHash = hashToken(refreshToken);

    const [row] = await db.select()
      .from(schema.refreshTokens)
      .where(and(
        eq(schema.refreshTokens.tokenHash, tokenHash),
        eq(schema.refreshTokens.revoked, false),
      ))
      .limit(1);

    if (!row || row.expiresAt < new Date()) {
      res.status(401).json({ error: "Invalid or expired refresh token" });
      return;
    }

    await db.update(schema.refreshTokens)
      .set({ revoked: true })
      .where(eq(schema.refreshTokens.id, row.id));

    const [user] = await db.select({ role: schema.users.role })
      .from(schema.users).where(eq(schema.users.id, row.userId)).limit(1);

    const accessToken     = signAccess(row.userId, user?.role ?? "user");
    const newRefreshToken = await issueRefreshToken(row.userId);

    res.json({ accessToken, refreshToken: newRefreshToken });
  } catch (err) { next(err); }
});

// ─── logout ───────────────────────────────────────────────────────────────────

const logoutBody = z.object({ refreshToken: z.string().min(1) });

router.post("/auth/logout", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = logoutBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "refreshToken required" }); return; }

    const tokenHash = hashToken(parsed.data.refreshToken);
    await db.update(schema.refreshTokens)
      .set({ revoked: true })
      .where(eq(schema.refreshTokens.tokenHash, tokenHash));

    res.status(204).end();
  } catch (err) { next(err); }
});

export { router as authRouter };
