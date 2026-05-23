import { createDb } from "@studybuddy/shared";
import { config } from "../config.js";

export const db = createDb(config.DATABASE_URL);
