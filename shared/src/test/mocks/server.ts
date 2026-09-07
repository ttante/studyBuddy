import { setupServer } from "msw/node";
import { defaultHandlers } from "./handlers.js";

/**
 * MSW server for Node.js integration tests.
 *
 * Usage in a test file:
 *   import { mswServer } from "@studybuddy/shared/test";
 *   beforeAll(() => mswServer.listen({ onUnhandledRequest: "error" }));
 *   afterAll(() => mswServer.close());
 *   afterEach(() => mswServer.resetHandlers());
 *
 *   // Override a handler for a specific test:
 *   mswServer.use(http.post("http://localhost:8000/embed", () => HttpResponse.error()));
 */
export const mswServer = setupServer(...defaultHandlers);
