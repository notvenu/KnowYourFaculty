// eslint-disable tailwindcss/no-custom-classname
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "../components/ui/Link.jsx";
import { useDispatch } from "react-redux";
import publicFacultyService from "../services/publicFacultyService.js";
import facultyFeedbackService from "../services/facultyFeedbackService.js";
import courseService from "../services/courseService.js";
import { addToast } from "../store/uiSlice.js";
import { FontAwesomeIcon } from "../components/ui/Icon.jsx";
import {
  faTrophy,
  faMedal,
  faAward,
  faFilter,
  faShareAlt,
  faChevronDown,
  faChevronUp,
} from "@fortawesome/free-solid-svg-icons";
import {
  getTierFromRating,
  getTierLabel,
  getTierColor,
  getTierBadgeTextColor,
} from "../lib/ratingConfig.js";
import { PAGINATION_LIMITS } from "../config/pagination.js";
import Breadcrumbs from "../components/layout/Breadcrumbs.jsx";

const RANKINGS_PER_PAGE = PAGINATION_LIMITS.rankingsPerPage;

function RankingsPageSkeleton({ fullScreen = false }) {
  return (
    <div
      className={`container mx-auto max-w-7xl px-4 py-8 ${fullScreen ? "min-h-screen" : ""}`}
    >
      <div className="animate-pulse space-y-6">
        <div>
          <div className="h-8 w-64 rounded bg-(--panel)" />
          <div className="mt-3 h-4 w-80 rounded bg-(--panel)" />
        </div>
        <div className="rounded-2xl border border-(--line) bg-(--bg-elev) p-4">
          <div className="h-10 w-full rounded bg-(--panel)" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={`rankings-skeleton-${index}`}
              className="rounded-2xl border border-(--line) bg-(--bg-elev) p-4"
            >
              <div className="mb-3 h-4 w-1/3 rounded bg-(--panel)" />
              <div className="mb-2 h-3 w-full rounded bg-(--panel)" />
              <div className="h-3 w-5/6 rounded bg-(--panel)" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RankIcon({ rank }) {
  if (rank === 1) {
    return (
      <FontAwesomeIcon
        icon={faTrophy}
        className="text-2xl text-(--warning)"
        title="1st Place"
      />
    );
  }
  if (rank === 2) {
    return (
      <FontAwesomeIcon
        icon={faMedal}
        className="text-2xl text-gray-400"
        title="2nd Place"
      />
    );
  }
  if (rank === 3) {
    return (
      <FontAwesomeIcon
        icon={faAward}
        className="text-2xl text-orange-600"
        title="3rd Place"
      />
    );
  }
  return <span className="text-2xl font-medium text-(--muted)">#{rank}</span>;
}

export default function RankingPage() {
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [facultyList, setFacultyList] = useState([]);
  const [ratingsSummary, setRatingsSummary] = useState({
    ratings: {},
    counts: {},
    byFacultyType: {},
    byFacultyCourse: {},
    byFacultyCourseType: {},
    courseLookup: {},
  });
  const [courseLookup, setCourseLookup] = useState({});
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedDesignation, setSelectedDesignation] = useState("all");
  const [selectedCourse, setSelectedCourse] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [minRatings, setMinRatings] = useState(1); // Minimum number of ratings to be ranked
  const [showFilters, setShowFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const filterDropdownRef = useRef(null);

  // Close dropdown when clicking outside on large screens
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        filterDropdownRef.current &&
        !filterDropdownRef.current.contains(event.target) &&
        window.innerWidth >= 1024
      ) {
        setShowFilters(false);
      }
    };

    if (showFilters) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showFilters]);

  const handleShareRankingPage = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const sharePayload = {
      title: "KnowYourFaculty Rankings",
      text: "Check faculty rankings based on student feedback.",
      url: shareUrl,
    };

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(sharePayload);
      } else if (
        typeof navigator !== "undefined" &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        throw new Error("Sharing is not supported in this browser");
      }
      dispatch(
        addToast({ message: "Ranking page link shared", type: "success" }),
      );
    } catch (error) {
      if (error?.name === "AbortError") return;
      dispatch(
        addToast({
          message: error?.message || "Unable to share this page",
          type: "error",
        }),
      );
    }
  };

  const refreshRankings = useCallback(async () => {
    try {
      const summary = await facultyFeedbackService.getRatingsSummary(5000);
      setRatingsSummary(
        summary || {
          ratings: {},
          counts: {},
          byFacultyType: {},
          byFacultyCourse: {},
          byFacultyCourseType: {},
          courseLookup: {},
        },
      );
    } catch {
      // Best-effort background refresh; ignore errors
    }
  }, []);

  useEffect(() => {
    loadData();
  }, []);

  // Refresh rankings independently every 1 hour
  useEffect(() => {
    const interval = setInterval(
      () => {
        refreshRankings();
      },
      60 * 60 * 1000,
    );
    return () => clearInterval(interval);
  }, [refreshRankings]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [facultyResponse, summary] = await Promise.all([
        publicFacultyService.getFacultyList({ limit: 5000, page: 1 }),
        facultyFeedbackService.getRatingsSummary(5000),
      ]);

      const faculty = facultyResponse.faculty || [];
      setFacultyList(faculty);

      const safeSummary = summary || {
        ratings: {},
        counts: {},
        byFacultyType: {},
        byFacultyCourse: {},
        byFacultyCourseType: {},
        courseLookup: {},
      };
      setRatingsSummary(safeSummary);

      const courseIds = Object.keys(safeSummary.courseLookup || {});
      if (courseIds.length === 0) {
        setCourseLookup({});
        return;
      }

      const courseMap = await courseService.getCourseByIdBatch(courseIds);
      const lookup = {};
      for (const [courseId, course] of Object.entries(courseMap || {})) {
        if (course?.$id) {
          lookup[courseId] = course;
        }
      }
      setCourseLookup(lookup);
    } catch (err) {
      setError(err?.message || "Failed to load ranking data.");
    } finally {
      setLoading(false);
    }
  };

  // Get available departments, designations, and courses
  const departments = useMemo(() => {
    const depts = new Set();
    facultyList.forEach((f) => {
      if (f.department) depts.add(f.department);
    });
    return Array.from(depts).sort();
  }, [facultyList]);

  const designations = useMemo(() => {
    const desigs = new Set();
    facultyList.forEach((f) => {
      if (f.designation) desigs.add(f.designation);
    });
    return Array.from(desigs).sort();
  }, [facultyList]);

  const courses = useMemo(() => {
    const courseIds = Object.keys(ratingsSummary?.courseLookup || {});
    return courseIds
      .map((id) => ({ id, name: courseLookup[id]?.courseCode || id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [ratingsSummary, courseLookup]);

  // Calculate rankings with filters
  const rankedFaculty = useMemo(() => {
    let filtered = facultyList;

    // Filter by department
    if (selectedDepartment !== "all") {
      filtered = filtered.filter((f) => f.department === selectedDepartment);
    }

    // Filter by designation
    if (selectedDesignation !== "all") {
      filtered = filtered.filter((f) => f.designation === selectedDesignation);
    }

    // Calculate ratings and filter by minimum ratings count
    const withRatings = filtered
      .map((f) => {
        let overallRating = null;
        let totalRatings = 0;
        if (selectedCourse === "all" && selectedType === "all") {
          overallRating = ratingsSummary?.ratings?.[f.employeeId] ?? null;
          totalRatings = Number(ratingsSummary?.counts?.[f.employeeId] || 0);
        } else if (selectedCourse === "all" && selectedType !== "all") {
          const typeStats =
            ratingsSummary?.byFacultyType?.[f.employeeId]?.[selectedType] ||
            null;
          overallRating = typeStats?.average ?? null;
          totalRatings = Number(typeStats?.rowCount || 0);
        } else if (selectedCourse !== "all" && selectedType === "all") {
          const courseStats =
            ratingsSummary?.byFacultyCourse?.[f.employeeId]?.[selectedCourse] ||
            null;
          overallRating = courseStats?.average ?? null;
          totalRatings = Number(courseStats?.rowCount || 0);
        } else {
          const courseTypeStats =
            ratingsSummary?.byFacultyCourseType?.[f.employeeId]?.[
              selectedCourse
            ]?.[selectedType] || null;
          overallRating = courseTypeStats?.average ?? null;
          totalRatings = Number(courseTypeStats?.rowCount || 0);
        }

        return {
          ...f,
          overallRating,
          totalRatings,
        };
      })
      .filter((f) => f.totalRatings >= minRatings && f.overallRating !== null);

    // Sort by rating (descending), then by total ratings (descending), then alphabetically
    withRatings.sort((a, b) => {
      if (b.overallRating !== a.overallRating) {
        return b.overallRating - a.overallRating;
      }
      if (b.totalRatings !== a.totalRatings) {
        return b.totalRatings - a.totalRatings;
      }
      return String(a.name || "").localeCompare(String(b.name || ""));
    });

    return withRatings;
  }, [
    facultyList,
    ratingsSummary,
    selectedDepartment,
    selectedDesignation,
    selectedCourse,
    selectedType,
    minRatings,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedDepartment,
    selectedDesignation,
    selectedCourse,
    selectedType,
    minRatings,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(rankedFaculty.length / RANKINGS_PER_PAGE),
  );
  const paginatedRankedFaculty = useMemo(() => {
    const start = (currentPage - 1) * RANKINGS_PER_PAGE;
    return rankedFaculty.slice(start, start + RANKINGS_PER_PAGE);
  }, [rankedFaculty, currentPage]);
  if (loading) {
    return <RankingsPageSkeleton />;
  }

  if (error) {
    return (
      <div className="container mx-auto max-w-7xl px-4 py-12">
        <div className="rounded-2xl border border-(--line) bg-(--bg-elev) p-6 text-center">
          <p className="text-lg text-(--danger)">{error}</p>
          <button
            onClick={loadData}
            className="mt-4 min-h-11 rounded-(--radius) bg-(--primary) px-6 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-7xl px-3 sm:px-4 py-4 sm:py-8">
      <Breadcrumbs items={[{ label: "Rankings" }]} />
      {/* Header */}
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="mb-1 sm:mb-2 text-2xl sm:text-3xl lg:text-4xl font-medium text-(--text) flex items-center gap-2 sm:gap-3">
            <FontAwesomeIcon
              icon={faTrophy}
              className="text-xl sm:text-2xl text-(--accent-text)"
            />
            <span>VIT-AP Faculty Ranker</span>
          </h1>
          <button
            type="button"
            onClick={handleShareRankingPage}
            className="inline-flex min-h-11 items-center gap-2 rounded-(--radius) border border-(--line) bg-(--panel) px-3 py-2 text-xs sm:text-sm font-medium text-(--text) hover:bg-(--bg-elev)"
          >
            <FontAwesomeIcon icon={faShareAlt} />
            Share Page
          </button>
        </div>
        <p className="text-sm sm:text-base text-(--muted)">
          Rankings based on overall ratings from student feedback
        </p>
      </div>

      {/* Filters */}
      <div className="mb-4 sm:mb-6 relative" ref={filterDropdownRef}>
        {/* Desktop Dropdown Button */}
        <div className="hidden lg:flex justify-end mb-3">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            className="inline-flex min-h-11 items-center gap-2 rounded-(--radius) border border-(--line) bg-(--bg-elev) px-4 py-2.5 text-sm font-medium text-(--text) hover:bg-(--panel) transition-colors"
          >
            <FontAwesomeIcon icon={faFilter} />
            Filters
            {(selectedDepartment !== "all" ||
              selectedDesignation !== "all" ||
              selectedCourse !== "all" ||
              selectedType !== "all" ||
              minRatings !== 1) && (
              <span className="ml-1 rounded-(--radius) bg-(--primary) px-2 py-0.5 text-xs text-white">
                Active
              </span>
            )}
            <FontAwesomeIcon
              icon={showFilters ? faChevronUp : faChevronDown}
              className="text-xs ml-1"
            />
          </button>
        </div>

        {/* Mobile/Tablet Filter Header */}
        <div className="lg:hidden mb-3 sm:mb-4 rounded-2xl border border-(--line) bg-(--bg-elev)">
          <div className="flex items-center justify-between px-3 py-1 sm:px-4 sm:py-1.5">
            <h3 className="text-base sm:text-lg font-medium text-(--text)">
              <FontAwesomeIcon
                icon={faFilter}
                className="mr-1.5 sm:mr-2 text-sm sm:text-base"
              />
              Filters
            </h3>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className="-mr-2 flex min-h-11 items-center px-3 text-xs font-medium text-(--accent-text) hover:underline sm:text-sm"
            >
              {showFilters ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {/* Filter Content */}
        <div
          className={`${
            showFilters ? "block" : "hidden"
          } rounded-2xl border border-(--line) bg-(--bg-elev) lg:absolute lg:right-0 lg:z-10 lg:w-125 xl:w-150`}
        >
          <div className="space-y-3 sm:space-y-4 p-3 sm:p-4 lg:p-5">
            <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 sm:mb-2 block text-xs font-medium text-(--muted)">
                  Department
                </label>
                <select
                  value={selectedDepartment}
                  aria-label="Department"
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--bg-elev) px-3 py-2 sm:py-2.5 text-xs sm:text-sm text-(--text) outline-none focus:ring-2 focus:ring-(--primary)"
                >
                  <option value="all" className="bg-(--bg-elev) text-(--text)">
                    All Departments
                  </option>
                  {departments.map((dept) => (
                    <option
                      key={dept}
                      value={dept}
                      className="bg-(--bg-elev) text-(--text)"
                    >
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 sm:mb-2 block text-xs font-medium text-(--muted)">
                  Designation
                </label>
                <select
                  value={selectedDesignation}
                  aria-label="Designation"
                  onChange={(e) => setSelectedDesignation(e.target.value)}
                  className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--bg-elev) px-3 py-2 sm:py-2.5 text-xs sm:text-sm text-(--text) outline-none focus:ring-2 focus:ring-(--primary)"
                >
                  <option value="all" className="bg-(--bg-elev) text-(--text)">
                    All Designations
                  </option>
                  {designations.map((desig) => (
                    <option
                      key={desig}
                      value={desig}
                      className="bg-(--bg-elev) text-(--text)"
                    >
                      {desig}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 sm:mb-2 block text-xs font-medium text-(--muted)">
                  Course
                </label>
                <select
                  value={selectedCourse}
                  aria-label="Course"
                  onChange={(e) => setSelectedCourse(e.target.value)}
                  className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--bg-elev) px-3 py-2 sm:py-2.5 text-xs sm:text-sm text-(--text) outline-none focus:ring-2 focus:ring-(--primary)"
                >
                  <option value="all" className="bg-(--bg-elev) text-(--text)">
                    All Courses
                  </option>
                  {courses.map((course) => (
                    <option
                      key={course.id}
                      value={course.id}
                      className="bg-(--bg-elev) text-(--text)"
                    >
                      {course.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 sm:mb-2 block text-xs font-medium text-(--muted)">
                  Type
                </label>
                <select
                  value={selectedType}
                  aria-label="Type"
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--bg-elev) px-3 py-2 sm:py-2.5 text-xs sm:text-sm text-(--text) outline-none focus:ring-2 focus:ring-(--primary)"
                >
                  <option value="all" className="bg-(--bg-elev) text-(--text)">
                    All Types
                  </option>
                  <option
                    value="theory"
                    className="bg-(--bg-elev) text-(--text)"
                  >
                    Theory
                  </option>
                  <option value="lab" className="bg-(--bg-elev) text-(--text)">
                    Lab
                  </option>
                  <option value="ecs" className="bg-(--bg-elev) text-(--text)">
                    ECS / Capstone / SDP
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 sm:mb-2 block text-xs font-medium text-(--muted)">
                  Min. Ratings Required
                </label>
                <select
                  value={minRatings}
                  aria-label="Min. ratings required"
                  onChange={(e) => setMinRatings(Number(e.target.value))}
                  className="min-h-11 w-full rounded-(--radius) border border-(--line) bg-(--bg-elev) px-3 py-2 sm:py-2.5 text-xs sm:text-sm text-(--text) outline-none focus:ring-2 focus:ring-(--primary)"
                >
                  <option value="1" className="bg-(--bg-elev) text-(--text)">
                    1+
                  </option>
                  <option value="3" className="bg-(--bg-elev) text-(--text)">
                    3+
                  </option>
                  <option value="5" className="bg-(--bg-elev) text-(--text)">
                    5+
                  </option>
                  <option value="10" className="bg-(--bg-elev) text-(--text)">
                    10+
                  </option>
                  <option value="20" className="bg-(--bg-elev) text-(--text)">
                    20+
                  </option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedDepartment("all");
                  setSelectedDesignation("all");
                  setSelectedCourse("all");
                  setSelectedType("all");
                  setMinRatings(1);
                }}
                className="min-h-11 px-4 py-2 rounded-(--radius) bg-(--danger) text-white text-xs sm:text-sm font-medium hover:opacity-90 transition-colors"
              >
                Reset Filters
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Summary */}
      <div className="mb-4 sm:mb-6 text-center">
        <p className="text-xs sm:text-sm text-(--muted)">
          Showing{" "}
          <span className="font-medium text-(--text)">
            {rankedFaculty.length}
          </span>{" "}
          ranked faculty members
          {rankedFaculty.length > 0
            ? ` · Page ${currentPage} of ${totalPages}`
            : ""}
        </p>
      </div>
      {rankedFaculty.length > 0 && totalPages > 1 ? (
        <div className="mb-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-xs sm:text-sm text-(--muted)">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
          >
            Next
          </button>
        </div>
      ) : null}

      {/* Rankings Display */}
      {rankedFaculty.length === 0 ? (
        <div className="rounded-2xl border border-(--line) bg-(--bg-elev) p-8 text-center">
          <p className="text-lg text-(--muted)">
            No faculty members match the current filters.
          </p>
          <p className="mt-2 text-sm text-(--muted)">
            Try adjusting your filter criteria.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {paginatedRankedFaculty.map((faculty, index) => {
            const rank = (currentPage - 1) * RANKINGS_PER_PAGE + index + 1;
            const tier = getTierFromRating(faculty.overallRating);
            const tierLabel = getTierLabel(tier);
            const tierColor = getTierColor(tier);

            return (
              <Link
                key={faculty.employeeId}
                to={`/faculty/${faculty.employeeId}`}
                className="block cursor-pointer rounded-2xl border border-(--line) bg-(--bg-elev) p-3 transition-colors hover:border-(--muted) sm:p-4"
              >
                <div className="flex items-center gap-3">
                  {/* Rank */}
                  <div className="flex w-10 shrink-0 items-center justify-center sm:w-12">
                    {rank <= 3 ? (
                      <RankIcon rank={rank} />
                    ) : (
                      <span className="text-lg font-medium text-(--muted)">
                        #{rank}
                      </span>
                    )}
                  </div>

                  {/* Faculty Info */}
                  <div className="flex-1 min-w-0">
                    <h3 className="mb-0.5 text-base font-medium text-(--text) truncate sm:text-lg">
                      {faculty.name}
                    </h3>
                    <p className="text-xs text-(--muted) truncate">
                      {faculty.designation || "Faculty"}
                      {faculty.department && <> {faculty.department}</>}
                    </p>
                  </div>

                  {/* Stats */}
                  <div className="flex shrink-0 items-center">
                    {/* Rating Badge */}
                    <div className="flex flex-col items-center">
                      <div
                        className="flex min-h-10 w-20 items-center justify-center rounded-(--radius) px-2 text-xs font-medium sm:min-h-12 sm:w-24 sm:text-xs"
                        style={{ backgroundColor: tierColor, color: getTierBadgeTextColor(tier) }}
                      >
                        {tierLabel}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-(--text)">
                        {faculty.overallRating.toFixed(1)}
                      </div>
                      <div className="whitespace-nowrap text-xs text-(--muted)">
                        {faculty.totalRatings} rating
                        {faculty.totalRatings !== 1 ? "s" : ""}
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {rankedFaculty.length > 0 && totalPages > 1 ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-xs sm:text-sm text-(--muted)">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="min-h-11 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
