import { Link } from "../ui/Link.jsx";

/** Visible trail that mirrors the BreadcrumbList JSON-LD in src/lib/seo.js. The last item is the current page. */
export default function Breadcrumbs({ items, className = "" }) {
  return (
    <nav aria-label="Breadcrumb" className={`mb-4 min-w-0 ${className}`}>
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-(--muted)">
        {[{ label: "Home", to: "/" }, ...items].map((item, index, all) => {
          const current = index === all.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
              {index > 0 ? <span aria-hidden="true">/</span> : null}
              {current || !item.to ? (
                <span
                  aria-current={current ? "page" : undefined}
                  className="min-w-0 truncate font-medium text-(--text)"
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.to}
                  className="inline-flex min-h-11 items-center rounded-sm hover:text-(--text) hover:underline sm:min-h-8"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
