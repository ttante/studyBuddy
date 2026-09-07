import rateLimit from "express-rate-limit";

export function makeAuthRateLimit(max: number) {
  return rateLimit({
    windowMs: 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts, please try again later" },
  });
}

// Production: 5 attempts per minute. Tests: raised via AUTH_RATE_LIMIT_MAX.
export const authRateLimit = makeAuthRateLimit(
  parseInt(process.env.AUTH_RATE_LIMIT_MAX ?? "5", 10),
);
