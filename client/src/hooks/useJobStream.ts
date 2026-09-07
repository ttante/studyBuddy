import { useEffect, useRef } from "react";
import { openJobStream, getPackOutputs } from "../api/client.js";
import { usePackStore } from "../store/packStore.js";

export function useJobStream(packId: string | undefined) {
  const { jobId, updateSection } = usePackStore();
  const closedRef = useRef(false);

  useEffect(() => {
    if (!packId || !jobId) return;
    closedRef.current = false;

    const close = openJobStream(packId, {
      async onSection(event) {
        if (closedRef.current) return;
        updateSection(event.type, event.status);

        if (event.status === "done") {
          try {
            const { outputs } = await getPackOutputs(packId);
            if (closedRef.current) return;
            const output = outputs.find((o) => o.type === event.type);
            if (output) updateSection(event.type, event.status, output.content);
          } catch {
            // content fetch failure is non-fatal — status already updated
          }
        }
      },
      onDone() {
        closedRef.current = true;
      },
    });

    return () => {
      closedRef.current = true;
      close();
    };
  }, [packId, jobId, updateSection]);
}
