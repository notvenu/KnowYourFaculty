// eslint-disable tailwindcss/no-custom-classname
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import publicFacultyService from "../services/publicFacultyService.js";
import facultyFeedbackService from "../services/facultyFeedbackService.js";
import { FontAwesomeIcon } from "../components/ui/Icon.jsx";
import { faFilter, faXmark } from "@fortawesome/free-solid-svg-icons";
import courseService from "../services/courseService.js";
import FacultyCard from "../components/faculty/FacultyCard.jsx";
import { getTierFromRating, TIER_SYSTEM } from "../lib/ratingConfig.js";
import { fuzzyMatchAny, fuzzyScoreAny } from "../lib/fuzzySearch.js";
import { PAGINATION_LIMITS } from "../config/pagination.js";
import { useCardStagger, useReveals } from "../lib/motion.js";
import Breadcrumbs from "../components/layout/Breadcrumbs.jsx";

const FACULTY_PER_PAGE = PAGINATION_LIMITS.facultyDirectoryPerPage;
const DIRECTORY_STATE_KEY = "kyf.facultyDirectory.state.v1";

const RATING_FIELDS = [
  "theoryTeaching",
  "theoryAttendance",
  "theoryClass",
  "theoryCorrection",
  "labClass",
  "labCorrection",
  "labAttendance",
  "ecsCapstoneSDPReview",
  "ecsCapstoneSDPCorrection",
];

function normalizeSearchText(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function getSearchRank(name, query) {
  const normalizedName = normalizeSearchText(name);
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return { tier: 3, score: 0 };

  if (normalizedName === normalizedQuery) {
    return { tier: 0, score: Number.MAX_SAFE_INTEGER };
  }
  if (normalizedName.startsWith(normalizedQuery)) {
    return { tier: 1, score: Number.MAX_SAFE_INTEGER - 1 };
  }
  if (normalizedName.includes(normalizedQuery)) {
    return { tier: 2, score: Number.MAX_SAFE_INTEGER - 2 };
  }

  return {
    tier: 3,
    score: fuzzyScoreAny([name], normalizedQuery),
  };
}

function FacultyDirectorySkeletonCards() {
  return (
    <section className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {Array.from({ length: 10 }).map((_, index) => (
        <div
          key={`faculty-directory-skeleton-${index}`}
          className="animate-pulse rounded-2xl border border-(--line) bg-(--bg-elev) p-4"
        >
          <div className="mb-3 h-4 w-3/4 rounded bg-(--panel)" />
          <div className="mb-2 h-3 w-1/2 rounded bg-(--panel)" />
          <div className="mb-4 h-3 w-2/3 rounded bg-(--panel)" />
          <div className="h-2 w-full rounded bg-(--panel)" />
        </div>
      ))}
    </section>
  );
}

function FacultyDirectoryPage({ currentUser }) {
  const readPersistedState = () => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem(DIRECTORY_STATE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  };

  const persistedState = readPersistedState();
  const hasUser = Boolean(currentUser?.$id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [faculty, setFaculty] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [ratingLookup, setRatingLookup] = useState({});
  const [ratingCountLookup, setRatingCountLookup] = useState({});
  const [courseFacultyLookup, setCourseFacultyLookup] = useState({});
  const [courseQuery, setCourseQuery] = useState(
    String(persistedState?.courseQuery || ""),
  );
  const [courseSuggestions, setCourseSuggestions] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(
    persistedState?.selectedCourse &&
      typeof persistedState.selectedCourse === "object"
      ? persistedState.selectedCourse
      : null,
  );
  const [filters, setFilters] = useState({
    search: String(persistedState?.filters?.search || ""),
    department: String(persistedState?.filters?.department || "all"),
    topRated: Boolean(persistedState?.filters?.topRated || false),
    notRated: Boolean(persistedState?.filters?.notRated || false),
    tier: String(persistedState?.filters?.tier || "all"),
    sortBy: String(persistedState?.filters?.sortBy || "none"), // none, rating-high, rating-low
  });
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [currentPage, setCurrentPage] = useState(
    Number.isFinite(Number(persistedState?.currentPage)) &&
      Number(persistedState.currentPage) > 0
      ? Number(persistedState.currentPage)
      : 1,
  );
  const deferredSearch = useDeferredValue(filters.search);
  const didInitPageResetRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const payload = {
        filters,
        courseQuery,
        selectedCourse,
        currentPage,
      };
      window.sessionStorage.setItem(
        DIRECTORY_STATE_KEY,
        JSON.stringify(payload),
      );
    } catch {
      // ignore storage failures
    }
  }, [filters, courseQuery, selectedCourse, currentPage]);

  useEffect(() => {
    loadDirectory();
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const query = String(courseQuery || "").trim();
      if (!query || selectedCourse) {
        setCourseSuggestions([]);
        return;
      }
      try {
        const courses = await courseService.searchCourses(query, 8);
        if (!active) return;
        setCourseSuggestions(courses);
      } catch {
        if (active) setCourseSuggestions([]);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [courseQuery, selectedCourse]);

  const loadDirectory = async () => {
    try {
      setLoading(true);
      setError(null);
      const [facultyResponse, feedbackRows] = await Promise.all([
        publicFacultyService.getFacultyList({
          page: 1,
          limit: 5000,
          sortBy: "name",
          sortOrder: "asc",
        }),
        facultyFeedbackService.getRatingsSummary(5000),
      ]);

      const allFaculty = facultyResponse.faculty || [];
      const {
        ratings: mappedRatings = {},
        counts: mappedRatingCounts = {},
        courseLookup = {},
      } = feedbackRows || {};
      const derivedDepartments = [
        ...new Set(
          allFaculty
            .map((row) => String(row?.department || "").trim())
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b));

      setFaculty(allFaculty);
      setDepartments(derivedDepartments);
      setRatingLookup(mappedRatings);
      setRatingCountLookup(mappedRatingCounts);
      setCourseFacultyLookup(courseLookup);
    } catch (loadError) {
      setError(loadError?.message || "Failed to load faculty directory.");
    } finally {
      setLoading(false);
    }
  };

  const filteredFaculty = useMemo(() => {
    const deferredKeyword = String(deferredSearch || "").trim();

    let rows = faculty.filter((item) => {
      const facultyId = String(item.employeeId || "").trim();
      const rating = ratingLookup[facultyId] || 0;
      const tier = getTierFromRating(rating);

      const matchesText =
        !deferredKeyword || fuzzyMatchAny([item.name], deferredKeyword);
      const matchesDepartment =
        filters.department === "all" || item.department === filters.department;
      const matchesTopRated = !filters.topRated || rating >= 4;
      const matchesNotRated = !filters.notRated || !ratingLookup[facultyId];
      const matchesTier =
        !hasUser || filters.tier === "all" || tier === filters.tier;
      const matchesCourse =
        !selectedCourse ||
        Boolean(
          courseFacultyLookup[selectedCourse.$id] &&
          courseFacultyLookup[selectedCourse.$id].has(facultyId),
        );

      return (
        matchesText &&
        matchesDepartment &&
        matchesTopRated &&
        matchesNotRated &&
        matchesTier &&
        matchesCourse
      );
    });

    const applySelectedSort = (a, b) => {
      if (filters.sortBy === "rating-high") {
        const ratingA = ratingLookup[String(a.employeeId || "")] || 0;
        const ratingB = ratingLookup[String(b.employeeId || "")] || 0;
        return ratingB - ratingA;
      }
      if (filters.sortBy === "rating-low") {
        const ratingA = ratingLookup[String(a.employeeId || "")] || null;
        const ratingB = ratingLookup[String(b.employeeId || "")] || null;
        if (ratingA && ratingB) return ratingA - ratingB;
        if (ratingA && !ratingB) return -1;
        if (!ratingA && ratingB) return 1;
        return String(a.name || "").localeCompare(String(b.name || ""));
      }
      if (filters.sortBy === "za") {
        return String(b.name || "").localeCompare(String(a.name || ""));
      }
      return String(a.name || "").localeCompare(String(b.name || ""));
    };

    if (deferredKeyword) {
      rows = [...rows].sort((a, b) => {
        const rankA = getSearchRank(a.name, deferredKeyword);
        const rankB = getSearchRank(b.name, deferredKeyword);

        if (rankA.tier !== rankB.tier) return rankA.tier - rankB.tier;
        if (rankA.score !== rankB.score) return rankB.score - rankA.score;

        return applySelectedSort(a, b);
      });
    } else if (filters.sortBy !== "none") {
      rows = [...rows].sort(applySelectedSort);
    }

    return rows;
  }, [
    faculty,
    filters,
    deferredSearch,
    ratingLookup,
    selectedCourse,
    courseFacultyLookup,
    hasUser,
  ]);

  useEffect(() => {
    if (!didInitPageResetRef.current) {
      didInitPageResetRef.current = true;
      return;
    }
    setCurrentPage(1);
  }, [
    filters.search,
    filters.department,
    filters.topRated,
    filters.notRated,
    filters.tier,
    filters.sortBy,
    selectedCourse,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredFaculty.length / FACULTY_PER_PAGE),
  );
  const paginatedFaculty = useMemo(() => {
    const start = (currentPage - 1) * FACULTY_PER_PAGE;
    return filteredFaculty.slice(start, start + FACULTY_PER_PAGE);
  }, [filteredFaculty, currentPage]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.department !== "all") n += 1;
    if (filters.topRated) n += 1;
    if (filters.notRated) n += 1;
    if (hasUser && filters.tier !== "all") n += 1;
    if (filters.sortBy !== "none") n += 1;
    if (selectedCourse) n += 1;
    return n;
  }, [filters, selectedCourse, hasUser]);

  const pageRef = useRef(null);
  const gridRef = useRef(null);
  useReveals(pageRef);
  useCardStagger(
    gridRef,
    `${loading}|${paginatedFaculty.map((f) => f.$id).join(",")}`,
  );

  return (
    <div ref={pageRef} className="space-y-8">
      <Breadcrumbs items={[{ label: "Faculty" }]} className="-mb-4" />
      <section>
        <h1
          data-split
          className="text-[clamp(2.25rem,1.4rem+3vw,4rem)] font-normal leading-[1.05] tracking-[-0.03em] text-(--text)"
        >
          Find faculty
        </h1>
        <p
          data-reveal
          data-delay="0.2"
          className="mt-3 text-sm text-(--muted) sm:text-base"
        >
          Search by name, or filter by department, course and rating
        </p>
      </section>

      <section className="rounded-2xl border border-(--line) bg-(--bg-elev) p-3 sm:p-4 md:p-5">
        {/* Search Bar and Filter Toggle */}
        <div className="flex flex-row items-center gap-2 sm:gap-3">
          <div className="relative min-w-0 flex-1">
            <input
              type="text"
              placeholder="Search faculty name"
              aria-label="Search faculty name"
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, search: e.target.value }))
              }
              className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--panel) px-3 sm:px-4 py-2 sm:py-3 pr-11 text-sm outline-none focus:border-(--primary)"
            />
            {String(filters.search || "").trim() ? (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, search: "" }))}
                className="absolute right-0 top-0 flex h-full w-11 items-center justify-center rounded-(--radius) text-(--muted) hover:text-(--text)"
                aria-label="Clear search"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setShowFilterPanel((prev) => !prev)}
            aria-expanded={showFilterPanel}
            aria-haspopup="dialog"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-(--radius) border border-(--line) bg-(--panel) px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm font-medium text-(--text) btn-slide"
            style={{ "--fill": "var(--panel-dark)" }}
          >
            <span aria-hidden className="inline-flex items-center">
              <FontAwesomeIcon icon={faFilter} className="text-xs sm:text-sm" />
            </span>
            <span className="sr-only lg:not-sr-only">Filters</span>
            {activeFilterCount > 0 ? (
              <span className="rounded-(--radius) bg-(--primary) px-2 sm:px-2.5 py-0.5 text-xs sm:text-xs font-medium text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        </div>

        {showFilterPanel ? (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/40"
              onClick={() => setShowFilterPanel(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Filters"
              className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-11/12 max-w-4xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-(--line) bg-(--bg-elev) p-4 shadow-(--shadow-pop) sm:p-5"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-medium text-(--text)">Filters</h3>
                <button
                  type="button"
                  onClick={() => setShowFilterPanel(false)}
                  className="-mr-2 flex size-11 items-center justify-center rounded-(--radius) text-xl text-(--muted) hover:text-(--text)"
                  aria-label="Close filters"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-4">
                <select
                  value={filters.department}
                  aria-label="Department"
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      department: e.target.value,
                    }))
                  }
                  className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-2.5 text-sm outline-none focus:border-(--primary)"
                >
                  <option value="all">All departments</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>

                {hasUser ? (
                  <select
                    value={filters.tier}
                    aria-label="Tier"
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, tier: e.target.value }))
                    }
                    className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-2.5 text-sm outline-none focus:border-(--primary)"
                  >
                    <option value="all">All tiers</option>
                    {Object.entries(TIER_SYSTEM).map(([tier, info]) => (
                      <option key={tier} value={tier}>
                        {info.label} ({info.value}/5)
                      </option>
                    ))}
                  </select>
                ) : null}

                <select
                  value={filters.sortBy}
                  aria-label="Sort by"
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, sortBy: e.target.value }))
                  }
                  className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-2.5 text-sm outline-none focus:border-(--primary)"
                >
                  <option value="none">No sort</option>
                  <option value="rating-high">Rating, high to low</option>
                  <option value="rating-low">Rating, low to high</option>
                  <option value="az">Name, A to Z</option>
                  <option value="za">Name, Z to A</option>
                </select>

                <label className="flex min-h-11 items-center gap-2 rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-2.5 text-sm cursor-pointer hover:bg-(--bg-elev) transition-colors">
                  <input
                    type="checkbox"
                    checked={filters.topRated}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        topRated: e.target.checked,
                        notRated: e.target.checked ? false : prev.notRated,
                      }))
                    }
                    className="cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm">
                    Top rated only (4+ of 5)
                  </span>
                </label>

                <label className="flex min-h-11 items-center gap-2 rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-2.5 text-sm cursor-pointer hover:bg-(--bg-elev) transition-colors">
                  <input
                    type="checkbox"
                    checked={filters.notRated}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        notRated: e.target.checked,
                        topRated: e.target.checked ? false : prev.topRated,
                      }))
                    }
                    className="cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm">Not rated only</span>
                </label>

                <div className="relative">
                  <input
                    type="text"
                    placeholder="Filter by course"
                    aria-label="Filter by course"
                    value={
                      selectedCourse
                        ? `${selectedCourse.courseCode} - ${selectedCourse.courseName}`
                        : courseQuery
                    }
                    onChange={(e) => {
                      setSelectedCourse(null);
                      setCourseQuery(e.target.value);
                    }}
                    className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-2.5 pr-11 text-sm outline-none focus:border-(--primary)"
                  />
                  {String(courseQuery || "").trim() || selectedCourse ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCourse(null);
                        setCourseQuery("");
                        setCourseSuggestions([]);
                      }}
                      className="absolute right-0 top-0 flex h-full w-11 items-center justify-center rounded-(--radius) text-(--muted) hover:text-(--text)"
                      aria-label="Clear course search"
                    >
                      <FontAwesomeIcon icon={faXmark} />
                    </button>
                  ) : null}
                  {courseSuggestions.length > 0 ? (
                    <div className="absolute z-20 mt-1 max-h-52 w-full overflow-auto rounded-(--radius) border border-(--line) bg-(--bg) shadow-(--shadow-pop)">
                      {courseSuggestions.map((course) => (
                        <button
                          key={course.$id}
                          type="button"
                          onClick={() => {
                            setSelectedCourse(course);
                            setCourseQuery("");
                            setCourseSuggestions([]);
                          }}
                          className="block w-full border-b border-(--line) px-3 py-2 text-left text-xs hover:bg-(--panel) last:border-b-0"
                        >
                          {course.courseCode} - {course.courseName}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowFilterPanel(false)}
                className="mt-5 min-h-11 w-full rounded-(--radius) bg-(--primary) px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
              >
                Apply filters
              </button>
            </div>
          </>
        ) : null}

        {selectedCourse ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-(--muted)">
            <span className="rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-1">
              Course {selectedCourse.courseCode}
            </span>
            <button
              type="button"
              onClick={() => setSelectedCourse(null)}
              className="min-h-9 rounded-(--radius) border border-(--line) px-3 py-1 hover:border-(--muted)"
            >
              Clear course
            </button>
          </div>
        ) : null}
      </section>

      {error ? (
        <p role="alert" className="rounded-(--radius) bg-(--danger-light) p-3 text-sm text-(--danger)">{error}</p>
      ) : null}
      {loading ? (
        <div className="h-4 w-40 animate-pulse rounded bg-(--panel)" />
      ) : (
        <p className="text-sm text-(--muted)">
          <span className="font-mono tabular-nums">{filteredFaculty.length}</span> faculty found
        </p>
      )}

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-sm font-medium btn-slide disabled:opacity-50"
            style={{ "--fill": "var(--panel-dark)" }}
          >
            Previous
          </button>
          <span className="px-4 py-2 font-mono text-sm tabular-nums text-(--muted)">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-sm font-medium btn-slide disabled:opacity-50"
            style={{ "--fill": "var(--panel-dark)" }}
          >
            Next
          </button>
        </div>
      ) : null}

      {loading ? (
        <FacultyDirectorySkeletonCards />
      ) : (
        <section
          ref={gridRef}
          className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
        >
          {paginatedFaculty.map((item, index) => {
            const facultyId = String(item.employeeId || "");
            const overall = ratingLookup[facultyId];
            const ratingCount = ratingCountLookup[facultyId] || 0;
            return (
              <FacultyCard
                key={item.$id}
                priority={index < 4}
                faculty={item}
                overallRating={overall}
                ratingCount={ratingCount}
              />
            );
          })}
        </section>
      )}

      {!loading && !error && filteredFaculty.length === 0 ? (
        <p className="rounded-2xl border border-(--line) bg-(--bg-elev) p-8 text-center text-sm text-(--muted)">
          No faculty match these filters. Clear the search or filters to see everyone.
        </p>
      ) : null}

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-8">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-sm font-medium btn-slide disabled:opacity-50"
            style={{ "--fill": "var(--panel-dark)" }}
          >
            Previous
          </button>
          <span className="px-4 py-2 font-mono text-sm tabular-nums text-(--muted)">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-sm font-medium btn-slide disabled:opacity-50"
            style={{ "--fill": "var(--panel-dark)" }}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default FacultyDirectoryPage;
