import { useId, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFilter } from "@fortawesome/free-solid-svg-icons";
import { RATING_LABELS } from "../../lib/ratingConfig.js";
import { censorReviewText } from "../../lib/reviewFilter.js";

function timeAgo(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sec = Math.floor((now - date) / 1000);
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return min === 1 ? "1 minute ago" : `${min} minutes ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return hr === 1 ? "1 hour ago" : `${hr} hours ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return day === 1 ? "1 day ago" : `${day} days ago`;
  const week = Math.floor(day / 7);
  if (week < 4) return week === 1 ? "1 week ago" : `${week} weeks ago`;
  const month = Math.floor(day / 30);
  if (month < 12) return month === 1 ? "1 month ago" : `${month} months ago`;
  const year = Math.floor(day / 365);
  return year === 1 ? "1 year ago" : `${year} years ago`;
}

const RATING_KEYS = [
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

function getAverageRating(row) {
  const values = RATING_KEYS.map((k) => Number(row[k])).filter(
    (n) => Number.isFinite(n) && n >= 1 && n <= 5,
  );
  if (values.length === 0) return 3;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

export default function FeedbackList({
  feedbackList,
  courseLookup,
  maxItems = 10,
  hasUser = false,
  currentUser = null,
  courseFilter = "",
  setCourseFilter = null,
  timeFilter = "all",
  setTimeFilter = null,
  ratingFilter = "all",
  setRatingFilter = null,
  onDeleteReview = null,
  onEditReview = null,
  deleting = false,
}) {
  const [showFiltersOverlay, setShowFiltersOverlay] = useState(false);
  const filterId = useId();
  if (!feedbackList?.length) return null;
  const activeFiltersCount =
    (courseFilter ? 1 : 0) +
    (timeFilter !== "all" ? 1 : 0) +
    (ratingFilter !== "all" ? 1 : 0);
  const clearFilters = () => {
    if (setCourseFilter) setCourseFilter("");
    if (setTimeFilter) setTimeFilter("all");
    if (setRatingFilter) setRatingFilter("all");
  };

  const uniqueCourses = [
    ...new Set(
      feedbackList.filter((row) => row.courseId).map((row) => row.courseId),
    ),
  ];

  // Filter to only show feedback with review text
  let feedbackWithReviews = feedbackList.filter((row) => {
    const rawReview = String(row.review || "").trim();
    return rawReview.length > 0;
  });

  // Apply course filter
  if (courseFilter && courseFilter !== "") {
    feedbackWithReviews = feedbackWithReviews.filter(
      (row) => row.courseId === courseFilter,
    );
  }

  // Apply time filter
  if (timeFilter !== "all") {
    const now = new Date();
    const cutoffTime = new Date();

    if (timeFilter === "1week") {
      cutoffTime.setDate(now.getDate() - 7);
    } else if (timeFilter === "1month") {
      cutoffTime.setMonth(now.getMonth() - 1);
    }

    feedbackWithReviews = feedbackWithReviews.filter((row) => {
      const createdSource = row.$createdAt || row.createdAt || null;
      const createdDate = createdSource ? new Date(createdSource) : null;
      return createdDate && createdDate >= cutoffTime;
    });
  }

  // Apply rating filter
  if (ratingFilter && ratingFilter !== "all") {
    feedbackWithReviews = feedbackWithReviews.filter((row) => {
      const avgRating = getAverageRating(row);
      return String(avgRating) === String(ratingFilter);
    });
  }

  if (
    !feedbackWithReviews.length &&
    !courseFilter &&
    timeFilter === "all" &&
    ratingFilter === "all"
  ) {
    return null;
  }

  return (
    <div className="rounded-xl border border-(--line) bg-(--bg-elev) p-4 sm:p-5 md:p-6">
      {showFiltersOverlay &&
        (setCourseFilter || setTimeFilter || setRatingFilter) && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/30"
              onClick={() => setShowFiltersOverlay(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={`${filterId}-title`}
              className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-11/12 max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-(--line) bg-(--bg-elev) p-5 shadow-(--shadow-pop)"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 id={`${filterId}-title`} className="text-lg font-medium text-(--text)">
                  Review Filters
                </h3>
                <button
                  type="button"
                  onClick={() => setShowFiltersOverlay(false)}
                  className="inline-flex size-11 -m-2 shrink-0 items-center justify-center text-xl text-(--muted) hover:text-(--text)"
                  aria-label="Close review filters"
                >
                  ×
                </button>
              </div>

              <div className="space-y-4">
                {setCourseFilter && (
                  <div>
                    <label htmlFor={`${filterId}-course`} className="mb-2 block text-xs font-medium text-(--muted)">
                      Review Course
                    </label>
                    <select
                      id={`${filterId}-course`}
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      className="w-full min-h-11 rounded-lg border border-(--line) bg-(--panel) px-3 py-2.5 text-sm text-(--text) outline-none"
                    >
                      <option value="">All Courses</option>
                      {uniqueCourses.map((courseId) => {
                        const course = courseLookup[courseId];
                        return (
                          <option key={courseId} value={courseId}>
                            {course ? `${course.courseCode}` : courseId}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {setTimeFilter && (
                  <div>
                    <label htmlFor={`${filterId}-time`} className="mb-2 block text-xs font-medium text-(--muted)">
                      Review Time
                    </label>
                    <select
                      id={`${filterId}-time`}
                      value={timeFilter}
                      onChange={(e) => setTimeFilter(e.target.value)}
                      className="w-full min-h-11 rounded-lg border border-(--line) bg-(--panel) px-3 py-2.5 text-sm text-(--text) outline-none"
                    >
                      <option value="all">All Time</option>
                      <option value="1week">Last Week</option>
                      <option value="1month">Last Month</option>
                    </select>
                  </div>
                )}

                {setRatingFilter && (
                  <div>
                    <label htmlFor={`${filterId}-rating`} className="mb-2 block text-xs font-medium text-(--muted)">
                      Rating Band
                    </label>
                    <select
                      id={`${filterId}-rating`}
                      value={ratingFilter}
                      onChange={(e) => setRatingFilter(e.target.value)}
                      className="w-full min-h-11 rounded-lg border border-(--line) bg-(--panel) px-3 py-2.5 text-sm text-(--text) outline-none"
                    >
                      <option value="all">All Ratings</option>
                      <option value="5">
                        {hasUser ? RATING_LABELS[5] : "5/5"}
                      </option>
                      <option value="4">
                        {hasUser ? RATING_LABELS[4] : "4/5"}
                      </option>
                      <option value="3">
                        {hasUser ? RATING_LABELS[3] : "3/5"}
                      </option>
                      <option value="2">
                        {hasUser ? RATING_LABELS[2] : "2/5"}
                      </option>
                      <option value="1">
                        {hasUser ? RATING_LABELS[1] : "1/5"}
                      </option>
                    </select>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowFiltersOverlay(false)}
                className="mt-5 min-h-11 w-full rounded-lg bg-(--primary) px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
              >
                Apply Filters
              </button>
            </div>
          </>
        )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
        <h2 className="min-w-0 text-xl font-medium text-(--text) sm:text-2xl">
          What students say
        </h2>
        {(setCourseFilter || setTimeFilter || setRatingFilter) && (
          <div className="flex items-center gap-2">
            {activeFiltersCount > 0 ? (
              <button
                type="button"
                onClick={clearFilters}
                className="hidden sm:inline-flex items-center rounded-lg border border-(--line) bg-(--panel) px-3 py-2 text-xs font-medium text-(--muted) hover:text-(--text) hover:bg-(--bg-elev)"
                aria-label="Clear review filters"
              >
                Clear
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowFiltersOverlay(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--line) bg-(--panel) px-3 py-2 text-xs font-medium text-(--text) hover:bg-(--bg-elev) sm:min-h-0"
              aria-haspopup="dialog"
              aria-label={activeFiltersCount > 0 ? `Filters, ${activeFiltersCount} active` : "Filters"}
            >
              <FontAwesomeIcon icon={faFilter} className="h-3 w-3" />
              <span className="hidden sm:inline">Filters</span>
              {activeFiltersCount > 0 ? (
                <span className="rounded-md bg-(--panel) px-2 py-0.5 text-xs font-medium text-(--secondary-text)">
                  {activeFiltersCount}
                </span>
              ) : null}
            </button>
          </div>
        )}
      </div>

      <div className="space-y-3 sm:space-y-4">
        {feedbackWithReviews.length === 0 ? (
          <p className="rounded-lg border border-(--line) bg-(--panel) px-3 py-3 text-sm text-(--muted)">
            No reviews match these filters.
          </p>
        ) : null}
        {feedbackWithReviews.slice(0, maxItems).map((row) => {
          const avgRating = getAverageRating(row);
          const ratingTierLabel =
            RATING_LABELS[Math.max(1, Math.min(5, avgRating))] ??
            RATING_LABELS[3];
          const rawReview = String(row.review || "").trim();
          const reviewText = rawReview ? censorReviewText(rawReview) : "";
          const isOwnReview = Boolean(
            currentUser?.$id && row.userId === currentUser.$id,
          );

          // Determine if review was edited and which timestamp to show
          const createdSource = row.$createdAt || row.createdAt || null;
          const updatedSource = row.$updatedAt || row.updatedAt || null;
          const createdTime = createdSource ? new Date(createdSource) : null;
          const updatedTime = updatedSource ? new Date(updatedSource) : null;
          const wasEdited =
            createdTime &&
            updatedTime &&
            Math.abs(updatedTime.getTime() - createdTime.getTime()) > 1000; // More than 1 second difference

          const displayTime = wasEdited && updatedTime ? updatedSource : createdSource;
          const timePrefix = wasEdited ? "(Edited)" : null;
          const when = timeAgo(displayTime);

          return (
            <div
              key={row.$id}
              className="border-b border-(--line) py-3 sm:py-4 last:border-b-0"
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-(--text)">
                      {isOwnReview ? "Your review" : "Anonymous"}
                    </span>
                    {row.courseId && courseLookup[row.courseId] && (
                      <span className="rounded-lg bg-(--primary-soft) px-2 py-0.5 text-xs font-medium text-(--accent-text)">
                        {courseLookup[row.courseId].courseCode}
                      </span>
                    )}
                    {when ? (
                      <span
                        className="text-xs text-(--muted)"
                        title={displayTime}
                      >
                        {when} {timePrefix}
                      </span>
                    ) : null}
                  </div>
                  <span
                    className="min-w-18 shrink-0 text-center rounded-lg bg-(--primary-soft) px-2 py-1 text-xs font-medium text-(--accent-text)"
                  >
                    {hasUser ? ratingTierLabel : `${avgRating}/5`}
                  </span>
                </div>
                <p className="break-words text-sm leading-relaxed text-(--muted)">
                  &ldquo;
                  {reviewText.length > 200
                    ? reviewText.substring(0, 200) + "…"
                    : reviewText}
                  &rdquo;
                </p>
                {isOwnReview && (onDeleteReview || onEditReview) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {onEditReview && (
                      <button
                        type="button"
                        onClick={() => onEditReview(row.$id)}
                        className="min-h-11 rounded-lg border border-(--line) bg-(--panel) px-3 py-1.5 text-xs font-medium text-(--text) hover:border-(--muted) sm:min-h-0"
                      >
                        Edit
                      </button>
                    )}
                    {onDeleteReview && (
                      <button
                        type="button"
                        onClick={() => onDeleteReview(row.$id)}
                        disabled={deleting}
                        className="min-h-11 rounded-lg border border-(--danger)/40 bg-(--danger-light) px-3 py-1.5 text-xs font-medium text-(--danger) hover:bg-(--danger-lighter) disabled:opacity-60 sm:min-h-0"
                      >
                        {deleting ? "Removing…" : "Delete"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
