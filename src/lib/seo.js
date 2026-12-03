/**
 * One SEO definition used by the browser (applySeo) and the build-time prerender (seoToTags).
 * Plain ESM with no DOM or Vite-only imports at module level, so Node can import it.
 */
import clientConfig from "../config/client.js";
import { getCloudinaryImageUrl } from "./cloudinary/shared.js";
import { getTierFromRating, TIER_SYSTEM } from "./ratingConfig.js";
import {
  aboutFaqs,
  faqs,
  INSTITUTION,
  SITE_ALIASES,
  SITE_NAME,
  tierScale,
} from "../data/siteContent.js";

const DEFAULT_SITE_URL = "https://knowyourfaculty.vercel.app";

// Set VITE_SITE_URL on the host to move to a custom domain; localhost values are ignored.
export const SITE_URL = (() => {
  const raw = String(clientConfig.siteUrl || "")
    .trim()
    .replace(/\/+$/, "");
  return raw && !/localhost|127\.0\.0\.1/.test(raw) ? raw : DEFAULT_SITE_URL;
})();

export const DEFAULT_IMAGE = `${SITE_URL}/og-image.png`;
export const DEFAULT_IMAGE_ALT =
  "KnowYourFaculty: anonymous VIT-AP faculty reviews and ratings";
const UNIVERSITY = {
  "@type": "CollegeOrUniversity",
  name: "VIT-AP University",
  url: "https://vitap.ac.in",
};
const ROBOTS_INDEX =
  "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1";

export const absoluteUrl = (path = "/") => `${SITE_URL}${path}`;

const clip = (text, max) => {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).replace(/[\s,;:.-]+\S*$/, "")}…`;
};

// "School of Computer Science and Engineering (SCOPE)" -> "scope"; falls back to a slug of the name.
export function departmentLabel(name) {
  const match = String(name || "").match(/\(([^)]+)\)\s*$/);
  return match ? match[1].trim() : String(name || "").trim();
}

export function departmentSlug(name) {
  return departmentLabel(name)
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const facultyPath = (faculty) => `/faculty/${faculty.employeeId}`;
export const departmentPath = (name) => `/departments/${departmentSlug(name)}`;

export function facultyPhotoUrl(photoFileId) {
  const raw = String(photoFileId || "").trim();
  if (!raw || raw.startsWith("sample_")) return null;
  return /^https?:\/\//i.test(raw) ? raw : getCloudinaryImageUrl(raw);
}

const breadcrumb = (items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: absoluteUrl(item.path),
  })),
});

const faqPage = (list) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: list.map(({ q, a }) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
});

const itemList = (items) => ({
  "@type": "ItemList",
  numberOfItems: items.length,
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    url: absoluteUrl(item.path),
    name: item.name,
  })),
});

// Entities every page repeats so search and AI engines resolve the brand to one thing.
const siteJsonLd = () => [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: SITE_ALIASES,
    url: absoluteUrl("/"),
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/icon-512.png"),
      width: 512,
      height: 512,
    },
    description:
      "KnowYourFaculty is a free, student-run website for anonymous VIT-AP faculty reviews and ratings.",
    knowsAbout: ["VIT-AP faculty ratings", "VITAP faculty ranker", "professor reviews", "course registration"],
    founder: {
      "@type": "Person",
      name: "Venu K",
      url: "https://github.com/notvenu",
      sameAs: [
        "https://github.com/notvenu",
        "https://linkedin.com/in/venu-kasibhatla",
      ],
    },
    sameAs: ["https://github.com/notvenu/KnowYourFaculty"],
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SITE_NAME,
    alternateName: SITE_ALIASES,
    url: absoluteUrl("/"),
    inLanguage: "en",
    publisher: { "@id": `${SITE_URL}/#organization` },
  },
];

const HOME = { name: "Home", path: "/" };
const DIRECTORY = { name: "Faculty", path: "/faculty" };

/** SEO for the fixed routes. `faculty` (all rows) and `ranked` ({name, path}[], best first) are optional and only feed the ItemLists. */
export function getStaticSeo(path, { faculty = [], ranked = [] } = {}) {
  switch (path) {
    case "/":
      return {
        title: `${INSTITUTION} Faculty Ratings, Rankings & Reviews | ${SITE_NAME}`,
        description:
          "VIT-AP (VITAP) faculty ranker with anonymous student ratings and reviews. Compare professors by theory, lab and ECS and see who is strict before you register.",
        path,
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: SITE_NAME,
            url: absoluteUrl("/"),
            description:
              "Free anonymous faculty ratings and reviews for VIT-AP students, scored separately for theory, lab and ECS.",
            applicationCategory: "EducationalApplication",
            operatingSystem: "Any",
            audience: { "@type": "EducationalAudience", educationalRole: "student" },
            offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
            featureList: [
              "Anonymous faculty reviews",
              "Separate theory, lab and ECS ratings",
              "Faculty search by name, department or course",
              "Faculty rankings",
              "Community polls",
            ],
          },
          faqPage(faqs),
        ],
      };
    case "/faculty":
      return {
        title: `${INSTITUTION} Faculty List, Reviews & Ratings | ${SITE_NAME}`,
        description:
          "Search every VIT-AP professor by name, department or course and read anonymous student ratings and reviews for theory, lab and ECS.",
        path,
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "VIT-AP Faculty Directory",
            url: absoluteUrl(path),
            about: UNIVERSITY,
            ...(faculty.length
              ? {
                  mainEntity: itemList(
                    faculty.map((f) => ({ name: f.name, path: facultyPath(f) })),
                  ),
                }
              : {}),
          },
          breadcrumb([HOME, DIRECTORY]),
        ],
      };
    case "/rankings":
      return {
        title: `${INSTITUTION} Faculty Ranker: Professor Rankings | ${SITE_NAME}`,
        description:
          "VIT-AP faculty ranker: professors ordered by anonymous student ratings. Find the strictest and most lenient VITAP faculty by department, course, theory, lab or ECS.",
        path,
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "VIT-AP Faculty Rankings",
            url: absoluteUrl(path),
            about: UNIVERSITY,
            ...(ranked.length ? { mainEntity: itemList(ranked) } : {}),
          },
          breadcrumb([HOME, { name: "Rankings", path }]),
        ],
      };
    case "/polls":
      return {
        title: `Student Polls on VIT-AP Faculty | ${SITE_NAME}`,
        description:
          "Vote and view VIT-AP student polls about faculty strictness and course difficulty.",
        path,
        noindex: true, // the page asks guests to sign in, so there is nothing to index
      };
    case "/about":
      return {
        title: `About ${SITE_NAME}: How VIT-AP Faculty Ratings Work`,
        description:
          "What KnowYourFaculty is, who runs it, how the Rod-God to Loose-God scale is calculated, and how student reviews stay anonymous.",
        path,
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "AboutPage",
            name: `About ${SITE_NAME}`,
            url: absoluteUrl(path),
            about: { "@id": `${SITE_URL}/#organization` },
          },
          faqPage(aboutFaqs),
          breadcrumb([HOME, { name: "About", path }]),
        ],
      };
    case "/contact":
      return {
        title: `Contact & Contribute | ${SITE_NAME}`,
        description:
          "Report a bug, suggest a feature or contribute to the open-source KnowYourFaculty project.",
        path,
        jsonLd: [
          { "@context": "https://schema.org", "@type": "ContactPage", url: absoluteUrl(path), name: "Contact" },
          breadcrumb([HOME, { name: "Contact", path }]),
        ],
      };
    case "/privacy-policy":
      return {
        title: `Privacy Policy | ${SITE_NAME}`,
        description:
          "How KnowYourFaculty keeps student reviews anonymous, what data is stored and how to delete your account.",
        path,
        jsonLd: [breadcrumb([HOME, { name: "Privacy Policy", path }])],
      };
    case "/terms-and-conditions":
      return {
        title: `Terms and Conditions | ${SITE_NAME}`,
        description:
          "The rules for posting and moderating faculty feedback on KnowYourFaculty.",
        path,
        jsonLd: [breadcrumb([HOME, { name: "Terms", path }])],
      };
    case "/dashboard":
    case "/admin":
      return {
        title: `${SITE_NAME}`,
        description: "Private page.",
        path,
        noindex: true,
      };
    default:
      return null;
  }
}

export function departmentSeo(name, faculty = []) {
  const label = departmentLabel(name);
  const path = departmentPath(name);
  return {
    title: `${label} Faculty Reviews at ${INSTITUTION} | ${SITE_NAME}`,
    description: clip(
      `Anonymous student ratings for ${faculty.length || "all"} ${name} faculty at VIT-AP, with theory, lab and ECS scores for each professor.`,
      160,
    ),
    path,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: `${name} faculty at VIT-AP`,
        url: absoluteUrl(path),
        about: { "@type": "Organization", name, parentOrganization: UNIVERSITY },
        ...(faculty.length
          ? {
              mainEntity: itemList(
                faculty.map((f) => ({ name: f.name, path: facultyPath(f) })),
              ),
            }
          : {}),
      },
      breadcrumb([HOME, DIRECTORY, { name: label, path }]),
    ],
  };
}

const scoreText = (value) => (Number.isFinite(value) ? value.toFixed(1) : null);

const TITLE_PREFIX = /^(?:(?:dr|prof|professor|mr|mrs|ms|er)\b\s*\.?\s*)+/i;

/** "Dr. Sachi Nandan Mohanty" -> "Sachi Nandan Mohanty": the form students type into search. */
export const plainFacultyName = (name) =>
  String(name || "").replace(TITLE_PREFIX, "").replace(/\s+/g, " ").trim() || String(name || "").trim();

const withArticle = (word) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);

const splitList = (value, max = 12) =>
  String(value || "")
    .split(/[,;|\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max);

const tierOf = (average) => {
  if (!Number.isFinite(average)) return null;
  const label = TIER_SYSTEM[getTierFromRating(average)].label;
  return { label, meaning: tierScale.find((t) => t.label === label)?.meaning || "" };
};

/**
 * Short, quotable answers to the questions students (and AI assistants) ask about one professor.
 * Built only from the profile and its rating summary, so the page, the FAQPage JSON-LD and the
 * prerendered HTML always say the same thing. `summary` = { totalRatings, overallAverage,
 * sectionAverages: {theory, lab, ecs}, averages: {fieldKey: mean} } (any part may be missing).
 */
export function facultyFaqs(faculty, summary = {}) {
  const name = String(faculty.name || "This professor").trim();
  const dept = String(faculty.department || "").trim();
  const total = Number(summary.totalRatings) || 0;
  const overall = Number(summary.overallAverage);
  const sections = summary.sectionAverages || {};
  const fields = summary.averages || {};
  const tier = total > 0 ? tierOf(overall) : null;
  const num = (value) => (Number.isFinite(Number(value)) && value !== null ? Number(value).toFixed(1) : null);
  const students = `${total} anonymous VIT-AP student rating${total === 1 ? "" : "s"}`;
  const faqs = [];

  const role = [
    faculty.designation ? withArticle(faculty.designation) : "a faculty member",
    dept ? `in ${dept}` : "",
    "at VIT-AP University",
    faculty.subDepartment ? `(${faculty.subDepartment})` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const areas = splitList(faculty.researchArea, 6);
  faqs.push({
    q: `Who is ${name} at VIT-AP?`,
    a: `${name} is ${role}.${areas.length ? ` Listed research areas: ${areas.join(", ")}.` : ""} KnowYourFaculty shows anonymous student ratings and reviews for ${name}.`,
  });

  if (tier) {
    const attendance = num(fields.theoryAttendance);
    faqs.push({
      q: `Is ${name} strict or lenient?`,
      a: `Students rate ${name} ${num(overall)}/5 overall, which is ${tier.label} (${tier.meaning}) on the Rod-God (1) to Loose-God (5) scale, based on ${students}.${attendance ? ` Attendance strictness is rated ${attendance}/5.` : ""}`,
    });
  } else {
    faqs.push({
      q: `Is ${name} strict or lenient?`,
      a: `No student has rated ${name} yet, so there is no strictness score. Verified VIT-AP students can add the first anonymous rating on KnowYourFaculty.`,
    });
  }

  const parts = [
    ["Theory", sections.theory],
    ["Lab", sections.lab],
    ["ECS / Capstone / SDP", sections.ecs],
  ].filter(([, value]) => num(value));
  if (parts.length) {
    faqs.push({
      q: `How do students rate ${name} for theory, lab and ECS?`,
      a: `${parts.map(([label, value]) => `${label} ${num(value)}/5`).join(", ")}. Each section is scored separately from 1 (Rod-God, strictest) to 5 (Loose-God, most lenient).`,
    });
  }

  const quality = [
    ["teaching experience", fields.theoryTeaching],
    ["class quality", fields.theoryClass],
    ["correction fairness", fields.theoryCorrection],
  ].filter(([, value]) => num(value));
  if (quality.length) {
    faqs.push({
      q: `Is ${name} a good teacher?`,
      a: `On a 1 to 5 scale students rate ${name}'s ${quality.map(([label, value]) => `${label} ${num(value)}`).join(", ")}, from ${students}. Read the written reviews on this page for course-specific detail.`,
    });
  }

  faqs.push({
    q: `Where can I read reviews of ${name}?`,
    a: `On this KnowYourFaculty page. Ratings and reviews of ${name} are public and anonymous, and only verified VIT-AP students can post. KnowYourFaculty is an independent student project, not affiliated with VIT-AP University.`,
  });
  return faqs;
}

/** `summary` = { totalRatings, overallAverage, sectionAverages: {theory, lab, ecs}, averages } (any part may be missing). */
export function facultySeo(faculty, summary = {}) {
  const path = facultyPath(faculty);
  const name = String(faculty.name || "Faculty").trim();
  const plainName = plainFacultyName(name);
  const dept = String(faculty.department || "").trim();
  const label = departmentLabel(dept);
  const total = Number(summary.totalRatings) || 0;
  const overall = Number(summary.overallAverage);
  const tier = total > 0 ? tierOf(overall) : null;
  const rating = tier ? scoreText(overall) : null;

  const who = [faculty.designation, label].filter(Boolean).join(", ");
  const students = `${total} VIT-AP student${total === 1 ? "" : "s"}`;
  const descriptionOptions = tier
    ? [
        `${name}${who ? `, ${who}` : ""}. Rated ${rating}/5 (${tier.label}) by ${students}. Strict or lenient? Theory, lab and ECS scores and reviews.`,
        `${name}${label ? `, ${label}` : ""}. Rated ${rating}/5 (${tier.label}) by ${students}. Strict or lenient? Theory, lab and ECS scores.`,
        `${name}: rated ${rating}/5 (${tier.label}) by ${students} at VIT-AP. Strict or lenient?`,
      ]
    : [
        `${name}${who ? `, ${who}` : ""} at VIT-AP. Is ${plainName} strict or lenient? Anonymous student ratings for theory, lab and ECS.`,
        `${name}${label ? `, ${label}` : ""} at VIT-AP. Strict or lenient? Anonymous theory, lab and ECS ratings.`,
        `${name} at VIT-AP: strict or lenient? Anonymous student ratings.`,
      ];
  const description = clip(
    descriptionOptions.find((option) => option.length <= 160) || descriptionOptions.at(-1),
    160,
  );

  const researchAreas = splitList(faculty.researchArea);
  const image = facultyPhotoUrl(faculty.photoFileId);
  const faqs = facultyFaqs(faculty, summary);
  const personId = `${absoluteUrl(path)}#person`;
  const alternateName = [...new Set([plainName, `${plainName} VIT-AP`, `${plainName} VITAP`])].filter(
    (alt) => alt !== name,
  );
  const ratingProps = [
    ["Overall student rating (1 Rod-God to 5 Loose-God)", overall, true],
    ["Theory rating", summary.sectionAverages?.theory],
    ["Lab rating", summary.sectionAverages?.lab],
    ["ECS rating", summary.sectionAverages?.ecs],
  ]
    .filter(([, value, always]) => (always ? tier : Number.isFinite(Number(value)) && value !== null))
    .map(([propName, value]) => ({
      "@type": "PropertyValue",
      name: propName,
      value: Number(value).toFixed(1),
      minValue: 1,
      maxValue: 5,
    }));

  // Brand last; the rating goes in the title when it fits, and the brand is dropped before the name is cut.
  const titleOptions = [
    tier && `${name}${label ? ` (${label})` : ""} VIT-AP Rating ${rating}/5 | ${SITE_NAME}`,
    tier && `${name}${label ? ` (${label})` : ""} VIT-AP Rating ${rating}/5 & Reviews`,
    `${name}${label ? ` (${label})` : ""} VIT-AP Reviews & Ratings | ${SITE_NAME}`,
    `${name}${label ? ` (${label})` : ""} VIT-AP Reviews & Ratings`,
    `${name} VIT-AP Reviews & Ratings`,
  ].filter(Boolean);
  const title = titleOptions.find((option) => option.length <= 65) || titleOptions.at(-1);

  return {
    title,
    description,
    path,
    type: "profile",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        url: absoluteUrl(path),
        name: `${name}: reviews and ratings`,
        description,
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        ...(faculty.updatedAt ? { dateModified: faculty.updatedAt } : {}),
        mainEntity: {
          "@type": "Person",
          "@id": personId,
          name,
          ...(alternateName.length ? { alternateName } : {}),
          url: absoluteUrl(path),
          description: faqs[0].a,
          ...(faculty.designation ? { jobTitle: faculty.designation } : {}),
          ...(image ? { image } : {}),
          ...(researchAreas.length ? { knowsAbout: researchAreas } : {}),
          ...(ratingProps.length ? { additionalProperty: ratingProps } : {}),
          worksFor: {
            ...UNIVERSITY,
            ...(dept ? { department: { "@type": "Organization", name: dept } } : {}),
          },
        },
      },
      faqPage(faqs),
      breadcrumb([
        HOME,
        DIRECTORY,
        ...(dept ? [{ name: label, path: departmentPath(dept) }] : []),
        { name, path },
      ]),
    ],
  };
}

/** Head entries for an SEO object, as plain data both the browser and Node can consume. */
export function seoToTags(seo) {
  const url = absoluteUrl(seo.path || "/");
  const image = seo.image || DEFAULT_IMAGE;
  const imageAlt = seo.imageAlt || DEFAULT_IMAGE_ALT;
  const isDefaultImage = image === DEFAULT_IMAGE;
  const meta = (key, content, attribute = "name") => ({
    tag: "meta",
    attrs: { [attribute]: key, content },
  });

  const tags = [
    meta("description", seo.description),
    meta("robots", seo.noindex ? "noindex, nofollow" : ROBOTS_INDEX),
  ];
  if (!seo.noindex) tags.push({ tag: "link", attrs: { rel: "canonical", href: url } });
  tags.push(
    meta("og:type", seo.type || "website", "property"),
    meta("og:site_name", SITE_NAME, "property"),
    meta("og:locale", "en_IN", "property"),
    meta("og:url", url, "property"),
    meta("og:title", seo.title, "property"),
    meta("og:description", seo.description, "property"),
    meta("og:image", image, "property"),
    meta("og:image:alt", imageAlt, "property"),
  );
  if (isDefaultImage) {
    tags.push(
      meta("og:image:width", "1200", "property"),
      meta("og:image:height", "630", "property"),
    );
  }
  tags.push(
    meta("twitter:card", isDefaultImage ? "summary_large_image" : "summary"),
    meta("twitter:title", seo.title),
    meta("twitter:description", seo.description),
    meta("twitter:image", image),
    meta("twitter:image:alt", imageAlt),
  );
  for (const data of [...siteJsonLd(), ...(seo.jsonLd || [])]) {
    tags.push({ tag: "script", json: data });
  }
  return tags;
}

/** Browser only: replace the SEO head entries and the title for the current route. */
export function applySeo(seo) {
  if (typeof document === "undefined" || !seo) return;
  document.title = seo.title;
  document.head.querySelectorAll("[data-seo]").forEach((node) => node.remove());
  for (const entry of seoToTags(seo)) {
    const node = document.createElement(entry.tag);
    if (entry.tag === "script") {
      node.type = "application/ld+json";
      node.textContent = JSON.stringify(entry.json);
    } else {
      for (const [key, value] of Object.entries(entry.attrs)) node.setAttribute(key, value);
    }
    node.setAttribute("data-seo", "");
    document.head.appendChild(node);
  }
}

// Route matching for the SPA (the prerender calls getStaticSeo directly).
export function getRouteSeo(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return getStaticSeo(path);
}
