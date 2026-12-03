import { useEffect, useMemo, useState } from "react";
import facultyFeedbackService from "../../services/facultyFeedbackService.js";
import courseService from "../../services/courseService.js";
import websiteFeedbackService from "../../services/websiteFeedbackService.js";
import publicFacultyService from "../../services/publicFacultyService.js";
import ConfirmOverlay from "../overlays/ConfirmOverlay.jsx";
import { PAGINATION_LIMITS } from "../../config/pagination.js";
import clientConfig from "../../config/client.js";

const ADMIN_ENTRIES_PER_PAGE = PAGINATION_LIMITS.adminEntriesPerPage;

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

function toTimeMs(value) {
  if (!value) return 0;
  if (typeof value?.toDate === "function") {
    const date = value.toDate();
    return Number.isFinite(date?.getTime?.()) ? date.getTime() : 0;
  }
  const date = new Date(value);
  const time = date.getTime();
  return Number.isFinite(time) ? time : 0;
}

function formatDateTime(value) {
  if (!value) return "N/A";
  const date =
    typeof value?.toDate === "function" ? value.toDate() : new Date(value);
  if (!Number.isFinite(date?.getTime?.())) return "N/A";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getRowAverageRating(row) {
  let total = 0;
  let count = 0;
  for (const field of RATING_FIELDS) {
    const value = Number(row?.[field]);
    if (Number.isFinite(value) && value >= 1 && value <= 5) {
      total += value;
      count += 1;
    }
  }
  if (count === 0) return null;
  return total / count;
}

function AdminPanel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [feedbackEntries, setFeedbackEntries] = useState([]);
  const [entryFilter, setEntryFilter] = useState("all");
  const [entryPage, setEntryPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [deletingEntry, setDeletingEntry] = useState(false);
  const [uploadMessage, setUploadMessage] = useState(null);
  const [courseForm, setCourseForm] = useState({ file: null });
  const [showUploadConfirm, setShowUploadConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [entryToDelete, setEntryToDelete] = useState(null);
  const [websiteFeedbacks, setWebsiteFeedbacks] = useState([]);
  const [websiteFeedbackPage, setWebsiteFeedbackPage] = useState(1);
  const [facultyNameMap, setFacultyNameMap] = useState({});

  const statsCards = useMemo(() => {
    if (!stats) return [];
    return [
      { label: "Feedback Entries", value: stats.totalEntries },
      { label: "Users Joined", value: stats.usersJoined },
      { label: "Reviews (Recent)", value: stats.totalReviews },
      { label: "Ratings (Recent)", value: stats.totalRatings },
      { label: "Website Feedback", value: stats.websiteFeedbackCount },
    ];
  }, [stats]);

  const userJoinedSeries = useMemo(() => {
    if (!Array.isArray(feedbackEntries) || feedbackEntries.length === 0) {
      return [];
    }

    const firstSeenByUser = {};
    for (const row of feedbackEntries) {
      const userId = String(row?.userId || "").trim();
      if (!userId) continue;
      const rowTime = toTimeMs(row?.createdAt || row?.updatedAt);
      if (!rowTime) continue;
      if (!firstSeenByUser[userId] || rowTime < firstSeenByUser[userId]) {
        firstSeenByUser[userId] = rowTime;
      }
    }

    const byDate = {};
    for (const time of Object.values(firstSeenByUser)) {
      const day = new Date(time).toISOString().slice(0, 10);
      byDate[day] = (byDate[day] || 0) + 1;
    }

    return Object.entries(byDate)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-10);
  }, [feedbackEntries]);

  const ratingDistribution = useMemo(() => {
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const row of feedbackEntries || []) {
      const avg = getRowAverageRating(row);
      if (!Number.isFinite(avg)) continue;
      const bucket = Math.min(5, Math.max(1, Math.round(avg)));
      dist[bucket] += 1;
    }
    return dist;
  }, [feedbackEntries]);

  const filteredEntries = useMemo(() => {
    const rows = feedbackEntries || [];
    if (entryFilter === "all") return rows;
    if (entryFilter === "reviews") {
      return rows.filter((row) => String(row?.review || "").trim().length > 0);
    }
    if (entryFilter === "ratings") {
      return rows.filter((row) => Number.isFinite(getRowAverageRating(row)));
    }
    return rows;
  }, [feedbackEntries, entryFilter]);

  const totalEntryPages = Math.max(
    1,
    Math.ceil(filteredEntries.length / ADMIN_ENTRIES_PER_PAGE),
  );
  const paginatedEntries = useMemo(() => {
    const start = (entryPage - 1) * ADMIN_ENTRIES_PER_PAGE;
    return filteredEntries.slice(start, start + ADMIN_ENTRIES_PER_PAGE);
  }, [filteredEntries, entryPage]);

  useEffect(() => {
    setEntryPage(1);
  }, [entryFilter]);

  useEffect(() => {
    if (entryPage > totalEntryPages) {
      setEntryPage(totalEntryPages);
    }
  }, [entryPage, totalEntryPages]);

  const loadAdminData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [recentRows, totalEntries, wfRows, facultySnapshot] =
        await Promise.all([
          facultyFeedbackService.getRecentFeedbackEntries(200),
          facultyFeedbackService.getFeedbackTotalCount(),
          websiteFeedbackService.getAllFeedback(),
          publicFacultyService.getFullFacultySnapshot(),
        ]);
      const rows = recentRows || [];

      const nameMap = {};
      for (const f of facultySnapshot || []) {
        const empId = String(f?.employeeId || "").trim();
        if (empId && f?.name) nameMap[empId] = String(f.name);
      }
      setFacultyNameMap(nameMap);

      const users = new Set();
      let reviewsCount = 0;
      let ratingsCount = 0;
      for (const row of rows) {
        const userId = String(row?.userId || "").trim();
        if (userId) users.add(userId);
        if (String(row?.review || "").trim()) reviewsCount += 1;
        if (Number.isFinite(getRowAverageRating(row))) ratingsCount += 1;
      }

      setStats({
        totalEntries: Number(totalEntries || 0),
        usersJoined: users.size,
        totalReviews: reviewsCount,
        totalRatings: ratingsCount,
        websiteFeedbackCount: (wfRows || []).length,
      });
      setFeedbackEntries(rows);
      setWebsiteFeedbacks(wfRows || []);
    } catch (loadError) {
      setError(loadError?.message || "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleSubmitCourse = async (event) => {
    event.preventDefault();
    if (!courseForm.file) {
      setUploadMessage("Please choose a PDF file.");
      return;
    }
    setShowUploadConfirm(true);
  };

  const confirmUploadCourse = async () => {
    try {
      setShowUploadConfirm(false);
      setUploading(true);
      setUploadMessage(null);

      const { extractCoursesFromPdf } =
        await import("../../lib/parsers/coursePdfParser.js");
      const parsed = await extractCoursesFromPdf(courseForm.file);
      const result = await courseService.upsertCoursesFromPdf({
        courses: parsed.courses,
      });

      setUploadMessage(
        `Processed ${parsed.linesScanned} lines. Extracted ${result.parsedCount}, merged to ${result.mergedCount}, created ${result.created}, updated ${result.updated}.`,
      );
      setCourseForm({ file: null });
      await loadAdminData();
    } catch (submitError) {
      const msg = String(submitError?.message || "");
      const isPermissionError =
        msg.toLowerCase().includes("insufficient permissions") ||
        msg.toLowerCase().includes("permission") ||
        String(submitError?.code || "")
          .toLowerCase()
          .includes("permission-denied");
      if (isPermissionError) {
        const adminsConfigured = (clientConfig.adminEmails || []).length > 0;
        setUploadMessage(
          adminsConfigured
            ? `${msg} If this account should be admin, add it to VITE_ADMIN_EMAILS and redeploy.`
            : `${msg} Configure VITE_ADMIN_EMAILS with your admin email and redeploy.`,
        );
      } else {
        setUploadMessage(msg || "Unable to save course.");
      }
    } finally {
      setUploading(false);
    }
  };

  const requestDeleteEntry = (entry) => {
    setEntryToDelete(entry);
    setShowDeleteConfirm(true);
  };

  const confirmDeleteEntry = async () => {
    if (!entryToDelete?.$id) return;
    try {
      setDeletingEntry(true);
      await facultyFeedbackService.deleteFeedbackById(entryToDelete.$id);
      setShowDeleteConfirm(false);
      setEntryToDelete(null);
      await loadAdminData();
    } catch (deleteError) {
      setError(deleteError?.message || "Failed to delete feedback entry.");
    } finally {
      setDeletingEntry(false);
    }
  };

  return (
    <div className="min-w-0 space-y-8 sm:space-y-10">
      <header className="flex min-w-0 flex-col gap-2 border-b border-(--line) pb-6">
        <h1 className="break-words text-2xl font-medium tracking-[-0.03em] text-(--text) sm:text-3xl">
          Admin Dashboard
        </h1>
        <p className="max-w-2xl text-sm text-(--muted)">
          Manage course uploads, monitor user joins, and moderate reviews and
          ratings.
        </p>
      </header>

      {loading ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm font-medium text-(--muted)"
        >
          <span
            aria-hidden="true"
            className="size-2 animate-pulse rounded-full bg-(--primary)"
          />
          Loading
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="break-words rounded-2xl border border-(--danger)/40 bg-(--danger-light) p-4 text-sm font-medium text-(--danger)"
        >
          {error}
        </p>
      ) : null}

      {stats ? (
        <section
          aria-label="Summary"
          className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5"
        >
          {statsCards.map((card, index) => (
            <StatTile
              key={card.label}
              label={card.label}
              value={card.value}
              className={
                index === statsCards.length - 1
                  ? "col-span-2 lg:col-span-1"
                  : ""
              }
            />
          ))}
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminSection title="Upload course PDF">
          <form onSubmit={handleSubmitCourse} className="flex flex-col gap-4">
            <input
              type="file"
              accept=".pdf,application/pdf"
              aria-label="Course PDF file"
              onChange={(e) =>
                setCourseForm((prev) => ({
                  ...prev,
                  file: e.target.files?.[0] || null,
                }))
              }
              className={`${INPUT_BASE} cursor-pointer py-1.5 file:mr-3 file:rounded-md file:border file:border-(--line) file:bg-(--bg-elev) file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-(--text)`}
              required
            />
            <div>
              <button
                type="submit"
                disabled={uploading}
                className={`${BTN_PRIMARY} w-full sm:w-auto`}
              >
                {uploading ? "Parsing..." : "Parse PDF and save courses"}
              </button>
            </div>
            {uploadMessage ? (
              <p role="status" className="break-words text-sm text-(--muted)">
                {uploadMessage}
              </p>
            ) : null}
          </form>
        </AdminSection>

        <AdminSection title="Users Joined (Activity Based)">
          {userJoinedSeries.length === 0 ? (
            <EmptyState>No user activity data yet.</EmptyState>
          ) : (
            <div>
              {userJoinedSeries.map((item) => {
                const maxCount = Math.max(
                  ...userJoinedSeries.map((x) => x.count),
                  1,
                );
                const width = Math.max(
                  8,
                  Math.round((item.count / maxCount) * 100),
                );
                return (
                  <BarRow
                    key={item.date}
                    label={item.date}
                    value={item.count}
                    percent={width}
                  />
                );
              })}
            </div>
          )}
        </AdminSection>
      </div>

      <AdminSection title="Ratings Distribution">
        {feedbackEntries.length === 0 ? (
          <EmptyState>No ratings yet.</EmptyState>
        ) : (
          <div>
            {[5, 4, 3, 2, 1].map((rating) => {
              const maxCount = Math.max(
                ...Object.values(ratingDistribution),
                1,
              );
              const count = ratingDistribution[rating] || 0;
              const width = Math.max(4, Math.round((count / maxCount) * 100));
              return (
                <BarRow
                  key={rating}
                  label={`${rating} Star`}
                  value={count}
                  percent={width}
                />
              );
            })}
          </div>
        )}
      </AdminSection>

      <AdminSection
        title="Reviews and Ratings"
        actions={
          <div
            role="group"
            aria-label="Filter entries"
            className="flex w-full gap-1 rounded-(--radius) border border-(--line) bg-(--bg) p-1 sm:w-auto"
          >
            {["all", "reviews", "ratings"].map((filter) => {
              const active = entryFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setEntryFilter(filter)}
                  className={`min-h-11 flex-1 whitespace-nowrap rounded-md px-3 text-xs font-medium capitalize sm:min-h-9 sm:flex-none ${FOCUS_RING} ${
                    active
                      ? "bg-(--bg-elev) text-(--text) shadow-(--shadow)"
                      : "text-(--muted) hover:text-(--text)"
                  }`}
                >
                  {filter}
                </button>
              );
            })}
          </div>
        }
      >
        {filteredEntries.length === 0 ? (
          <EmptyState>No matching entries.</EmptyState>
        ) : (
          <div className="space-y-4">
            {totalEntryPages > 1 ? (
              <Pagination
                page={entryPage}
                totalPages={totalEntryPages}
                onPrevious={() => setEntryPage((p) => Math.max(1, p - 1))}
                onNext={() =>
                  setEntryPage((p) => Math.min(totalEntryPages, p + 1))
                }
              />
            ) : null}
            <ul className="divide-y divide-(--line)">
              {paginatedEntries.map((entry) => {
                const facultyId = String(entry?.facultyId || "").trim();
                const facultyName =
                  facultyNameMap[facultyId] || `Faculty ${facultyId || "N/A"}`;
                const userId = String(entry?.userId || "").trim();
                const userLabel = userId || "N/A";
                const hasReview = String(entry?.review || "").trim().length > 0;
                const avgRating = getRowAverageRating(entry);

                return (
                  <li
                    key={entry.$id}
                    className="flex min-w-0 flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="min-w-0 break-words text-sm font-medium text-(--text)">
                          {facultyName}
                        </p>
                        <span className="font-mono text-xs text-(--muted)">
                          {formatDateTime(entry?.updatedAt || entry?.createdAt)}
                        </span>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Badge className="max-w-full break-all">
                          User: {userLabel}
                        </Badge>
                        {hasReview ? <Badge tone="success">Review</Badge> : null}
                        {Number.isFinite(avgRating) ? (
                          <Badge tone="warning">
                            Rating {avgRating.toFixed(1)}
                          </Badge>
                        ) : null}
                      </div>
                      {hasReview ? (
                        <p className="line-clamp-2 break-words text-sm text-(--muted)">
                          {entry.review}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => requestDeleteEntry(entry)}
                      className={`${BTN_DANGER} w-full shrink-0 sm:w-auto`}
                    >
                      Delete Entry
                    </button>
                  </li>
                );
              })}
            </ul>
            {totalEntryPages > 1 ? (
              <Pagination
                page={entryPage}
                totalPages={totalEntryPages}
                onPrevious={() => setEntryPage((p) => Math.max(1, p - 1))}
                onNext={() =>
                  setEntryPage((p) => Math.min(totalEntryPages, p + 1))
                }
              />
            ) : null}
          </div>
        )}
      </AdminSection>

      <AdminSection title="Website Feedback">
        {websiteFeedbacks.length === 0 ? (
          <EmptyState>No website feedback submitted yet.</EmptyState>
        ) : (
          <div className="space-y-6">
            {/* Summary stats */}
            {(() => {
              const total = websiteFeedbacks.length;
              const avg =
                websiteFeedbacks.reduce(
                  (s, r) => s + (Number(r.rating) || 0),
                  0,
                ) / total;
              const withSuggestions = websiteFeedbacks.filter((r) =>
                String(r.suggestions || "").trim(),
              ).length;
              return (
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatTile inset label="Submissions" value={total} />
                  <StatTile
                    inset
                    label="Avg Rating"
                    value={`${avg.toFixed(1)} / 5`}
                  />
                  <StatTile
                    inset
                    label="With Suggestions"
                    value={withSuggestions}
                  />
                </div>
              );
            })()}

            {/* Rating distribution */}
            <div>
              {[5, 4, 3, 2, 1].map((star) => {
                const count = websiteFeedbacks.filter(
                  (r) => Number(r.rating) === star,
                ).length;
                const maxCount = Math.max(
                  ...[5, 4, 3, 2, 1].map(
                    (s) =>
                      websiteFeedbacks.filter((r) => Number(r.rating) === s)
                        .length,
                  ),
                  1,
                );
                const width =
                  count === 0
                    ? 0
                    : Math.max(4, Math.round((count / maxCount) * 100));
                return (
                  <BarRow
                    key={star}
                    label={`${star} ★`}
                    value={count}
                    percent={width}
                    barClass="bg-(--warning)"
                  />
                );
              })}
            </div>

            {/* Paginated entries */}
            {(() => {
              const WF_PER_PAGE = ADMIN_ENTRIES_PER_PAGE;
              const totalWfPages = Math.max(
                1,
                Math.ceil(websiteFeedbacks.length / WF_PER_PAGE),
              );
              const safeWfPage = Math.min(websiteFeedbackPage, totalWfPages);
              const pagedWf = websiteFeedbacks.slice(
                (safeWfPage - 1) * WF_PER_PAGE,
                safeWfPage * WF_PER_PAGE,
              );
              return (
                <div className="space-y-4">
                  {totalWfPages > 1 ? (
                    <Pagination
                      page={safeWfPage}
                      totalPages={totalWfPages}
                      onPrevious={() =>
                        setWebsiteFeedbackPage((p) => Math.max(1, p - 1))
                      }
                      onNext={() =>
                        setWebsiteFeedbackPage((p) =>
                          Math.min(totalWfPages, p + 1),
                        )
                      }
                    />
                  ) : null}
                  <ul className="divide-y divide-(--line)">
                    {pagedWf.map((fb) => {
                      const hasSuggestions =
                        String(fb.suggestions || "").trim().length > 0;
                      const rating = Number(fb.rating) || 0;
                      return (
                        <li key={fb.id} className="min-w-0 space-y-3 py-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div
                                role="img"
                                aria-label={`${rating} out of 5 stars`}
                                className="flex gap-0.5"
                              >
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <span
                                    key={s}
                                    aria-hidden="true"
                                    className={`text-base leading-none ${s <= rating ? "text-(--warning)" : "text-(--line)"}`}
                                  >
                                    ★
                                  </span>
                                ))}
                              </div>
                              <span className="font-mono text-xs font-medium tabular-nums text-(--muted)">
                                {rating}/5
                              </span>
                            </div>
                            <span className="font-mono text-xs text-(--muted)">
                              {formatDateTime(fb.created_at)}
                            </span>
                          </div>
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <Badge className="max-w-full break-all">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="size-3 shrink-0 text-(--muted)"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden="true"
                              >
                                <path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
                                <polyline points="22,6 12,12 2,6" />
                              </svg>
                              {fb.user_email ||
                                fb.app_user_id ||
                                fb.auth_user_id?.slice(0, 8) ||
                                "N/A"}
                            </Badge>
                            {fb.page_path ? (
                              <Badge className="max-w-full break-all text-(--muted)">
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  className="size-3 shrink-0"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  aria-hidden="true"
                                >
                                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                                </svg>
                                {fb.page_path}
                              </Badge>
                            ) : null}
                          </div>
                          <p
                            className={`break-words rounded-(--radius) px-3 py-2.5 text-sm ${hasSuggestions ? "bg-(--bg) text-(--text)" : "text-(--muted)"}`}
                          >
                            {hasSuggestions
                              ? fb.suggestions
                              : "No suggestions provided."}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                  {totalWfPages > 1 ? (
                    <Pagination
                      page={safeWfPage}
                      totalPages={totalWfPages}
                      onPrevious={() =>
                        setWebsiteFeedbackPage((p) => Math.max(1, p - 1))
                      }
                      onNext={() =>
                        setWebsiteFeedbackPage((p) =>
                          Math.min(totalWfPages, p + 1),
                        )
                      }
                    />
                  ) : null}
                </div>
              );
            })()}
          </div>
        )}
      </AdminSection>

      <ConfirmOverlay
        open={showUploadConfirm}
        title="Upload Course PDF"
        message={`Are you sure you want to upload and parse "${courseForm.file?.name}"? This will update the course database.`}
        confirmLabel="Upload"
        cancelLabel="Cancel"
        onConfirm={confirmUploadCourse}
        onCancel={() => setShowUploadConfirm(false)}
      />

      <ConfirmOverlay
        open={showDeleteConfirm}
        title="Delete Feedback Entry"
        message="Delete this entry permanently? This removes both review and ratings for the selected row."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={confirmDeleteEntry}
        onCancel={() => {
          if (deletingEntry) return;
          setShowDeleteConfirm(false);
          setEntryToDelete(null);
        }}
        loading={deletingEntry}
        danger
      />
    </div>
  );
}

// Presentation tokens: 44px touch targets on mobile, 40px from sm up.
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--primary) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg-elev)";
const CONTROL_BASE =
  "min-h-11 rounded-(--radius) text-sm sm:min-h-10 " + FOCUS_RING;
const BTN_BASE = `inline-flex items-center justify-center gap-2 whitespace-nowrap px-4 font-medium disabled:cursor-not-allowed disabled:opacity-50 ${CONTROL_BASE}`;
const BTN_PRIMARY = `${BTN_BASE} bg-(--primary) text-white hover:opacity-90`;
const BTN_SECONDARY = `${BTN_BASE} border border-(--line) bg-(--panel) text-(--text) hover:border-(--muted)`;
const BTN_DANGER = `${BTN_BASE} border border-(--danger)/50 bg-transparent text-(--danger) hover:bg-(--danger-light)`;
const INPUT_BASE = `w-full border border-(--line) bg-(--panel) px-3 text-(--text) ${CONTROL_BASE}`;

const BADGE_TONES = {
  neutral: "border-(--line) bg-(--bg) text-(--muted)",
  success: "border-(--success)/30 bg-(--success-light) text-(--success)",
  warning: "border-(--warning)/30 bg-(--warning-light) text-(--warning)",
};

function Badge({ tone = "neutral", className = "", children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

function StatTile({ label, value, inset = false, className = "" }) {
  return (
    <div
      className={`min-w-0 rounded-2xl border border-(--line) p-4 sm:p-5 ${inset ? "bg-(--bg)" : "bg-(--bg-elev)"} ${className}`}
    >
      <p className="truncate text-xs font-medium text-(--muted)">{label}</p>
      <p className="mt-2 break-words font-mono text-2xl font-medium tabular-nums text-(--text)">
        {value}
      </p>
    </div>
  );
}

function AdminSection({ title, actions = null, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-(--line) bg-(--bg-elev) p-4 sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="min-w-0 text-lg font-medium text-(--text)">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

function BarRow({ label, value, percent, barClass = "bg-(--primary)" }) {
  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-(--line) py-3 last:border-b-0">
      <span className="w-20 shrink-0 truncate font-mono text-xs text-(--muted) sm:w-24 sm:text-sm">
        {label}
      </span>
      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-(--panel)">
        <div
          className={`h-full rounded-full ${barClass}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-10 shrink-0 text-right font-mono text-sm font-medium tabular-nums text-(--text)">
        {value}
      </span>
    </div>
  );
}

function EmptyState({ children }) {
  return (
    <p className="rounded-xl border border-dashed border-(--line) px-4 py-6 text-center text-sm text-(--muted)">
      {children}
    </p>
  );
}

function Pagination({ page, totalPages, onPrevious, onNext }) {
  return (
    <nav
      aria-label="Pagination"
      className="grid grid-cols-2 items-center gap-3 sm:flex sm:justify-between"
    >
      <button
        type="button"
        onClick={onPrevious}
        disabled={page <= 1}
        className={`${BTN_SECONDARY} w-full sm:w-auto`}
      >
        Previous
      </button>
      <span className="order-first col-span-2 text-center font-mono text-xs tabular-nums text-(--muted) sm:order-none sm:col-span-1">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        onClick={onNext}
        disabled={page >= totalPages}
        className={`${BTN_SECONDARY} w-full sm:w-auto`}
      >
        Next
      </button>
    </nav>
  );
}

export default AdminPanel;
