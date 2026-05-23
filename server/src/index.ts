import express from "express";
import { config } from "./config.js";
import { requestId } from "./middleware/requestId.js";
import { healthRouter } from "./routes/health.js";
import { ingestRouter } from "./routes/ingest.js";
import { streamRouter } from "./routes/stream.js";

const app = express();

app.use(express.json());
app.use(requestId);

app.use("/", healthRouter);
app.use("/", ingestRouter);
app.use("/", streamRouter);

app.listen(config.PORT, () => {
  console.log(`[server] listening on port ${config.PORT} (${config.NODE_ENV})`);
});
