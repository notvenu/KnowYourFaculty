import { facultyFaqs } from "../../lib/seo.js";

// Visible copy of the FAQPage JSON-LD (same facultyFaqs call), so what search and AI engines read is what students see.
export default function FacultyFaq({ faculty, summary }) {
  const items = facultyFaqs(faculty, summary);
  return (
    <section
      aria-labelledby="faculty-faq-heading"
      className="rounded-2xl border border-(--line) bg-(--bg-elev) p-5 sm:p-6"
    >
      <h2 id="faculty-faq-heading" className="text-lg font-medium text-(--text)">
        Quick answers about {faculty.name}
      </h2>
      <dl className="mt-4 space-y-4">
        {items.map(({ q, a }) => (
          <div key={q}>
            <dt className="text-sm font-medium text-(--text)">{q}</dt>
            <dd className="mt-1 text-sm leading-6 text-(--muted)">{a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
