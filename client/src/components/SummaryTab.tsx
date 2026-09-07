import type { SectionStatus } from "../api/client.js";

interface SummaryContent {
  overview: string;
  main_topics: string[];
  key_takeaways: string[];
}

interface Props {
  status: SectionStatus;
  content: SummaryContent | null;
}

export function SummaryTab({ status, content }: Props) {
  if (status === "pending") {
    return <p aria-live="polite">Generating summary…</p>;
  }

  if (status === "error") {
    return <p role="alert">Summary generation failed.</p>;
  }

  if (!content) {
    return <p aria-live="polite">Generating summary…</p>;
  }

  return (
    <div>
      <section aria-labelledby="overview-heading">
        <h2 id="overview-heading">Overview</h2>
        <p>{content.overview}</p>
      </section>

      {content.main_topics.length > 0 && (
        <section aria-labelledby="topics-heading">
          <h2 id="topics-heading">Main Topics</h2>
          <ul>
            {content.main_topics.map((topic, i) => (
              <li key={i}>{topic}</li>
            ))}
          </ul>
        </section>
      )}

      {content.key_takeaways.length > 0 && (
        <section aria-labelledby="takeaways-heading">
          <h2 id="takeaways-heading">Key Takeaways</h2>
          <ul>
            {content.key_takeaways.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
