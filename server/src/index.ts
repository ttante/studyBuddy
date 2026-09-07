import { app } from "./app.js";
import { config } from "./config.js";

app.listen(config.PORT, () => {
  console.log(`[server] listening on port ${config.PORT} (${config.NODE_ENV})`);
});
