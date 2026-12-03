import { useEffect, useMemo, useState } from "react";
import facultyFeedbackService from "../../services/facultyFeedbackService.js";
import courseService from "../../services/courseService.js";
import websiteFeedbackService from "../../services/websiteFeedbackService.js";
import publicFacultyService from "../../services/publicFacultyService.js";
import ConfirmOverlay from "../overlays/ConfirmOverlay.jsx";
import { PAGINATION_LIMITS } from "../../config/pagination.js";
import clientConfig from "../../config/client.js";

// Compact rows, so a short page keeps the list scannable.
const ADMIN_ENTRIES_PER_PAGE = Math.min(PAGINATION_LIMITS.adminEntriesPerPage, 10);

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
  const [tab, setTab] = useState("overview");

  const statsCards = useMemo(() => {
    if (!stats) return [];
    return [
      { label: "Entries", value: stats.totalEntries },
      { label: "Users", value: stats.usersJoined },
      { label: "Reviews", value: stats.totalReviews },
      { label: "Ratings", value: stats.totalRatings },
      { label: "Site feedback", value: stats.websiteFeedbackCount },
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

  const wfCount = websiteFeedbacks.length;
  const wfAvg = wfCount
    ? websiteFeedbacks.reduce((s, r) => s + (Number(r.rating) || 0), 0) /
      wfCount
    : 0;
  const wfWithSuggestions = websiteFeedbacks.filter((r) =>
    String(r.suggestions || "").trim(),
  ).length;
  const wfDistribution = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: websiteFeedbacks.filter((r) => Number(r.rating) === star).length,
  }));
  const totalWfPages = Math.max(1, Math.ceil(wfCount / ADMIN_ENTRIES_PER_PAGE));
  const safeWfPage = Math.min(websiteFeedbackPage, totalWfPages);
  const pagedWf = websiteFeedbacks.slice(
    (safeWfPage - 1) * ADMIN_ENTRIES_PER_PAGE,
    safeWfPage * ADMIN_ENTRIES_PER_PAGE,
  );
  const maxRatingCount = Math.max(...Object.values(ratingDistribution), 1);
  const maxJoinCount = Math.max(...userJoinedSeries.map((x) => x.count), 1);
  const tabCounts = { reviews: feedbackEntries.length, site: wfCount };

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="break-words text-2xl font-medium tracking-[-0.03em] text-(--text) sm:text-3xl">
          Admin
        </h1>
        <p className="max-w-2xl text-sm text-(--muted)">
          Moderate reviews, read site feedback and update the course list.
        </p>
      </header>

      {error ? (
        <p
          role="alert"
          className="break-words rounded-2xl border border-(--danger)/40 bg-(--danger-light) p-4 text-sm font-medium text-(--danger)"
        >
          {error}
        </p>
      ) : null}

      {loading && !stats ? (
        <div role="status" aria-label="Loading" className="space-y-6">
          <div className="h-20 animate-pulse rounded-2xl bg-(--bg-elev)" />
          <div className="h-64 animate-pulse rounded-2xl bg-(--bg-elev)" />
        </div>
      ) : (
        <>
          {stats ? (
            <dl
              aria-label="Summary"
              className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-(--line) bg-(--line) sm:grid-cols-5"
            >
              {statsCards.map((card, index) => (
                <div
                  key={card.label}
                  className={`min-w-0 bg-(--bg-elev) px-4 py-3 sm:px-5 sm:py-4 ${
                    index === statsCards.length - 1
                      ? "col-span-2 sm:col-span-1"
                      : ""
                  }`}
                >
                  <dt className="truncate text-xs font-medium text-(--muted)">
                    {card.label}
                  </dt>
                  <dd className="mt-1 font-mono text-2xl font-medium tabular-nums text-(--text)">
                    {card.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          <div
            role="tablist"
            aria-label="Admin sections"
            className="-mx-4 flex overflow-x-auto overflow-y-hidden border-b border-(--line) px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
          >
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  id={`admin-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="admin-panel"
                  onClick={() => setTab(item.id)}
                  className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-sm font-medium ${FOCUS_RING} ${
                    active
                      ? "border-(--primary) text-(--text)"
                      : "border-transparent text-(--muted) hover:text-(--text)"
                  }`}
                >
                  {item.label}
                  {tabCounts[item.id] !== undefined ? (
                    <span className="rounded-full bg-(--bg-elev) px-2 py-0.5 font-mono text-xs tabular-nums text-(--muted)">
                      {tabCounts[item.id]}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div
            id="admin-panel"
            role="tabpanel"
            aria-labelledby={`admin-tab-${tab}`}
            className="min-w-0"
          >
            {tab === "overview" ? (
              <div className="grid gap-6 lg:grid-cols-2">
                <AdminSection title="Ratings distribution">
                  {feedbackEntries.length === 0 ? (
                    <EmptyState>No ratings yet.</EmptyState>
                  ) : (
                    [5, 4, 3, 2, 1].map((rating) => {
                      const count = ratingDistribution[rating] || 0;
                      return (
                        <BarRow
                          key={rating}
                          label={`${rating} star`}
                          value={count}
                          percent={Math.round((count / maxRatingCount) * 100)}
                        />
                      );
                    })
                  )}
                </AdminSection>
                <AdminSection title="New users per day">
                  {userJoinedSeries.length === 0 ? (
                    <EmptyState>No user activity data yet.</EmptyState>
                  ) : (
                    userJoinedSeries.map((item) => (
                      <BarRow
                        key={item.date}
                        label={item.date.slice(5)}
                        value={item.count}
                        percent={Math.round((item.count / maxJoinCount) * 100)}
                      />
                    ))
                  )}
                </AdminSection>
              </div>
            ) : null}

            {tab === "reviews" ? (
              <AdminSection
                flush
                title="Reviews and ratings"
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
                          className={`min-h-11 flex-1 whitespace-nowrap rounded-md px-3 text-xs font-medium capitalize sm:min-h-8 sm:flex-none ${FOCUS_RING} ${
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
                  <div className="p-4 sm:p-5">
                    <EmptyState>No matching entries.</EmptyState>
                  </div>
                ) : (
                  <>
                    <div
                      aria-hidden="true"
                      className={`${REVIEW_COLS} hidden border-b border-(--line) bg-(--bg) px-5 py-2 text-xs font-medium text-(--muted) md:grid`}
                    >
                      <span>Faculty</span>
                      <span>Rating</span>
                      <span>Review</span>
                      <span>User / date</span>
                      <span />
                    </div>
                    <ul className="divide-y divide-(--line)">
                      {paginatedEntries.map((entry) => {
                        const facultyId = String(entry?.facultyId || "").trim();
                        const facultyName =
                          facultyNameMap[facultyId] ||
                          `Faculty ${facultyId || "N/A"}`;
                        const userId = String(entry?.userId || "").trim();
                        const review = String(entry?.review || "").trim();
                        const avg = getRowAverageRating(entry);
                        const when = entry?.updatedAt || entry?.createdAt;
                        return (
                          <li
                            key={entry.$id}
                            className={`${REVIEW_COLS} items-start gap-y-2 px-4 py-3 sm:px-5 md:items-center`}
                          >
                            <p
                              title={facultyName}
                              className="min-w-0 truncate text-sm font-medium text-(--text)"
                            >
                              {facultyName}
                            </p>
                            <div className="justify-self-end md:justify-self-start">
                              {Number.isFinite(avg) ? (
                                <Badge tone={ratingTone(avg)}>
                                  <span className="font-mono tabular-nums">
                                    {avg.toFixed(1)}
                                  </span>
                                </Badge>
                              ) : (
                                <span className="text-xs text-(--muted)">
                                  -
                                </span>
                              )}
                            </div>
                            <p className="col-span-2 line-clamp-2 min-w-0 break-words text-sm text-(--muted) md:col-span-1">
                              {review || "No written review"}
                            </p>
                            <div
                              title={formatDateTime(when)}
                              className="flex min-w-0 items-center gap-2 font-mono text-xs text-(--muted) md:flex-col md:items-start md:gap-0"
                            >
                              <span className="min-w-0 truncate">
                                {userId ? shortId(userId) : "N/A"}
                              </span>
                              <span>{formatDate(when)}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => requestDeleteEntry(entry)}
                              aria-label={`Delete entry for ${facultyName}`}
                              className={`${BTN_DANGER} justify-self-end`}
                            >
                              Delete
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <Pagination
                      page={entryPage}
                      totalPages={totalEntryPages}
                      total={filteredEntries.length}
                      perPage={ADMIN_ENTRIES_PER_PAGE}
                      onPrevious={() => setEntryPage((p) => Math.max(1, p - 1))}
                      onNext={() =>
                        setEntryPage((p) => Math.min(totalEntryPages, p + 1))
                      }
                    />
                  </>
                )}
              </AdminSection>
            ) : null}

            {tab === "site" ? (
              wfCount === 0 ? (
                <EmptyState>No website feedback submitted yet.</EmptyState>
              ) : (
                <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
                  <AdminSection title="Summary">
                    <p className="font-mono text-4xl font-medium tabular-nums text-(--text)">
                      {wfAvg.toFixed(1)}
                      <span className="text-lg text-(--muted)"> / 5</span>
                    </p>
                    <p className="mb-4 mt-1 text-sm text-(--muted)">
                      {wfCount} submission{wfCount === 1 ? "" : "s"},{" "}
                      {wfWithSuggestions} with suggestions
                    </p>
                    {wfDistribution.map(({ star, count }) => (
                      <BarRow
                        key={star}
                        label={`${star} ★`}
                        value={count}
                        percent={Math.round(
                          (count /
                            Math.max(...wfDistribution.map((d) => d.count), 1)) *
                            100,
                        )}
                        barClass="bg-(--warning)"
                      />
                    ))}
                  </AdminSection>
                  <AdminSection flush title="Submissions">
                    <ul className="divide-y divide-(--line)">
                      {pagedWf.map((fb) => {
                        const rating = Number(fb.rating) || 0;
                        const suggestion = String(fb.suggestions || "").trim();
                        const who =
                          fb.user_email ||
                          fb.app_user_id ||
                          fb.auth_user_id?.slice(0, 8);
                        return (
                          <li key={fb.id} className="min-w-0 space-y-1.5 px-4 py-3 sm:px-5">
                            <div className="flex items-center justify-between gap-3">
                              <span
                                role="img"
                                aria-label={`${rating} out of 5 stars`}
                                className="text-sm leading-none tracking-wider text-(--warning)"
                              >
                                {"★".repeat(rating)}
                                <span className="text-(--line)">
                                  {"★".repeat(Math.max(0, 5 - rating))}
                                </span>
                              </span>
                              <span className="font-mono text-xs text-(--muted)">
                                {formatDate(fb.created_at)}
                              </span>
                            </div>
                            {suggestion ? (
                              <p className="break-words text-sm text-(--text)">
                                {suggestion}
                              </p>
                            ) : null}
                            {who || fb.page_path ? (
                              <p className="flex min-w-0 flex-wrap gap-x-3 font-mono text-xs text-(--muted)">
                                {who ? (
                                  <span className="min-w-0 break-all">{who}</span>
                                ) : null}
                                {fb.page_path ? <span>{fb.page_path}</span> : null}
                              </p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                    <Pagination
                      page={safeWfPage}
                      totalPages={totalWfPages}
                      total={wfCount}
                      perPage={ADMIN_ENTRIES_PER_PAGE}
                      onPrevious={() =>
                        setWebsiteFeedbackPage((p) => Math.max(1, p - 1))
                      }
                      onNext={() =>
                        setWebsiteFeedbackPage((p) =>
                          Math.min(totalWfPages, p + 1),
                        )
                      }
                    />
                  </AdminSection>
                </div>
              )
            ) : null}

            {tab === "courses" ? (
              <AdminSection title="Upload course PDF">
                <form
                  onSubmit={handleSubmitCourse}
                  className="flex max-w-2xl flex-col gap-3"
                >
                  <p className="text-sm text-(--muted)">
                    Upload the course list PDF. Courses are parsed and merged
                    into the database; existing ones are updated.
                  </p>
                  <div className="flex flex-col gap-3 sm:flex-row">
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
                      className={`${INPUT_BASE} min-w-0 flex-1 cursor-pointer py-1.5 file:mr-3 file:rounded-md file:border file:border-(--line) file:bg-(--bg-elev) file:px-3 file:py-1 file:text-sm file:font-medium file:text-(--text)`}
                      required
                    />
                    <button
                      type="submit"
                      disabled={uploading}
                      className={`${BTN_PRIMARY} w-full sm:w-auto`}
                    >
                      {uploading ? "Parsing..." : "Parse and save"}
                    </button>
                  </div>
                  {uploadMessage ? (
                    <p
                      role="status"
                      className="break-words rounded-(--radius) bg-(--bg) px-3 py-2 text-sm text-(--muted)"
                    >
                      {uploadMessage}
                    </p>
                  ) : null}
                </form>
              </AdminSection>
            ) : null}
          </div>
        </>
      )}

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

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "reviews", label: "Reviews" },
  { id: "site", label: "Site feedback" },
  { id: "courses", label: "Courses" },
];

// Review rows: stacked on mobile (name + rating, review, user/date + delete), five columns from md up.
const REVIEW_COLS =
  "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 md:grid-cols-[minmax(0,1.1fr)_4rem_minmax(0,2fr)_8rem_5rem]";

const shortId = (id) => (id.length > 10 ? `${id.slice(0, 8)}…` : id);
const ratingTone = (avg) => (avg >= 4 ? "success" : avg >= 2.5 ? "warning" : "danger");

function formatDate(value) {
  if (!value) return "N/A";
  const date =
    typeof value?.toDate === "function" ? value.toDate() : new Date(value);
  if (!Number.isFinite(date?.getTime?.())) return "N/A";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Presentation tokens: 44px touch targets on mobile, 36px from sm up.
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--primary) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg-elev)";
const CONTROL_BASE =
  "min-h-11 rounded-(--radius) text-sm sm:min-h-9 " + FOCUS_RING;
const BTN_BASE = `inline-flex items-center justify-center gap-2 whitespace-nowrap px-4 font-medium disabled:cursor-not-allowed disabled:opacity-50 ${CONTROL_BASE}`;
const BTN_PRIMARY = `${BTN_BASE} bg-(--primary) text-white hover:opacity-90`;
const BTN_SECONDARY = `${BTN_BASE} border border-(--line) bg-(--panel) text-(--text) hover:border-(--muted)`;
const BTN_DANGER = `${BTN_BASE} border border-(--danger)/40 bg-transparent px-3 text-(--danger) hover:bg-(--danger-light)`;
const INPUT_BASE = `w-full border border-(--line) bg-(--panel) px-3 text-(--text) ${CONTROL_BASE}`;

const BADGE_TONES = {
  neutral: "border-(--line) bg-(--bg) text-(--muted)",
  success: "border-(--success)/30 bg-(--success-light) text-(--success)",
  warning: "border-(--warning)/30 bg-(--warning-light) text-(--warning)",
  danger: "border-(--danger)/30 bg-(--danger-light) text-(--danger)",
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

function AdminSection({ title, actions = null, flush = false, children }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-(--line) bg-(--bg-elev)">
      <div className="flex flex-col gap-3 border-b border-(--line) px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <h2 className="min-w-0 text-base font-medium text-(--text)">{title}</h2>
        {actions}
      </div>
      <div className={flush ? "" : "p-4 sm:p-5"}>{children}</div>
    </section>
  );
}

function BarRow({ label, value, percent, barClass = "bg-(--primary)" }) {
  return (
    <div className="flex min-w-0 items-center gap-3 py-1.5">
      <span className="w-14 shrink-0 font-mono text-xs text-(--muted)">
        {label}
      </span>
      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-(--panel)">
        <div
          className={`h-full rounded-full ${barClass}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-8 shrink-0 text-right font-mono text-xs font-medium tabular-nums text-(--text)">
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

function Pagination({ page, totalPages, total, perPage, onPrevious, onNext }) {
  if (totalPages <= 1) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-3 border-t border-(--line) px-4 py-3 sm:px-5"
    >
      <span className="font-mono text-xs tabular-nums text-(--muted)">
        {from}-{to} of {total}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onPrevious}
          disabled={page <= 1}
          className={BTN_SECONDARY}
        >
          Previous
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={page >= totalPages}
          className={BTN_SECONDARY}
        >
          Next
        </button>
      </div>
    </nav>
  );
}

export default AdminPanel;
