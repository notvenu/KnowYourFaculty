import { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "../components/ui/Link.jsx";
import { addToast } from "../store/uiSlice.js";
import { setShowLoginOverlay } from "../store/authSlice.js";
import { FontAwesomeIcon } from "../components/ui/Icon.jsx";
import {
  faChartBar,
  faPlus,
  faPoll,
  faVoteYea,
  faCheckCircle,
  faUser,
  faBook,
  faToggleOn,
  faToggleOff,
  faTrash,
  faEdit,
  faShareAlt,
} from "@fortawesome/free-solid-svg-icons";
import pollService from "../services/pollService.js";
import publicFacultyService from "../services/publicFacultyService.js";
import courseService from "../services/courseService.js";
import CreatePollOverlay from "../components/overlays/CreatePollOverlay.jsx";
import ConfirmOverlay from "../components/overlays/ConfirmOverlay.jsx";
import { PAGINATION_LIMITS } from "../config/pagination.js";
import Breadcrumbs from "../components/layout/Breadcrumbs.jsx";

const POLLS_PER_PAGE = PAGINATION_LIMITS.pollsPerPage;

const POLL_OPTIONS = {
  3: [
    { value: 1, label: "Rod", color: "red" },
    { value: 2, label: "Moderate", color: "yellow" },
    { value: 3, label: "Loose", color: "green" },
  ],
  5: [
    { value: 1, label: "Rod-God", color: "red" },
    { value: 2, label: "Rod", color: "orange" },
    { value: 3, label: "Moderate", color: "yellow" },
    { value: 4, label: "Loose", color: "lime" },
    { value: 5, label: "Loose-God", color: "green" },
  ],
};

function getPollOptions(pollType) {
  return POLL_OPTIONS[String(pollType)] || null;
}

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

function PollCardsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse py-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={`poll-skeleton-${index}`}
          className="rounded-xl border border-(--line) bg-(--bg-elev) p-4"
        >
          <div className="mb-3 h-4 w-2/3 rounded bg-(--panel)" />
          <div className="mb-4 h-3 w-1/2 rounded bg-(--panel)" />
          <div className="space-y-2">
            <div className="h-9 w-full rounded bg-(--panel)" />
            <div className="h-9 w-full rounded bg-(--panel)" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PollPage() {
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth.currentUser);
  const [activeTab, setActiveTab] = useState("active"); // active, my-polls
  const [polls, setPolls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [facultyList, setFacultyList] = useState([]);
  const [courseList, setCourseList] = useState([]);

  // Poll results state
  const [pollResults, setPollResults] = useState({});
  const [userVotes, setUserVotes] = useState({});
  const [votePendingByPoll, setVotePendingByPoll] = useState({});

  // My polls state
  const [myPolls, setMyPolls] = useState([]);
  const [myPollResults, setMyPollResults] = useState({});
  const [myPollFilter, setMyPollFilter] = useState("all"); // all, active, ended
  const [activePollPage, setActivePollPage] = useState(1);
  const [myPollPage, setMyPollPage] = useState(1);

  // Overlay states
  const [showCreateOverlay, setShowCreateOverlay] = useState(false);
  const [showEditOverlay, setShowEditOverlay] = useState(false);
  const [editingPoll, setEditingPoll] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingPoll, setDeletingPoll] = useState(null);

  const hasUser = Boolean(currentUser?.$id);
  const safePolls = Array.isArray(polls)
    ? polls.filter((poll) => poll && poll.$id)
    : [];
  const safeMyPolls = Array.isArray(myPolls)
    ? myPolls.filter((poll) => poll && poll.$id)
    : [];
  const filteredMyPolls = safeMyPolls.filter((poll) => {
    if (myPollFilter === "all") return true;
    const now = new Date();
    const endTime = new Date(poll?.pollEndTime);
    const startTime = poll?.pollStartTime ? new Date(poll.pollStartTime) : null;
    const active =
      poll?.isActive !== false &&
      (!startTime || now >= startTime) &&
      now < endTime;
    if (myPollFilter === "active") return active;
    if (myPollFilter === "ended") return !active;
    return true;
  });
  const totalActivePollPages = Math.max(
    1,
    Math.ceil(safePolls.length / POLLS_PER_PAGE),
  );
  const totalMyPollPages = Math.max(
    1,
    Math.ceil(filteredMyPolls.length / POLLS_PER_PAGE),
  );
  const paginatedActivePolls = safePolls.slice(
    (activePollPage - 1) * POLLS_PER_PAGE,
    activePollPage * POLLS_PER_PAGE,
  );
  const paginatedMyPolls = filteredMyPolls.slice(
    (myPollPage - 1) * POLLS_PER_PAGE,
    myPollPage * POLLS_PER_PAGE,
  );

  useEffect(() => {
    if (hasUser) {
      loadInitialData();
    }
  }, [hasUser, activeTab]);

  useEffect(() => {
    setActivePollPage(1);
  }, [activeTab]);

  useEffect(() => {
    if (activePollPage > totalActivePollPages) {
      setActivePollPage(totalActivePollPages);
    }
  }, [activePollPage, totalActivePollPages]);

  useEffect(() => {
    setMyPollPage(1);
  }, [myPollFilter, activeTab]);

  useEffect(() => {
    if (myPollPage > totalMyPollPages) {
      setMyPollPage(totalMyPollPages);
    }
  }, [myPollPage, totalMyPollPages]);

  const upsertRowsById = (currentRows = [], nextRows = []) => {
    const map = new Map(
      (currentRows || []).map((row) => [String(row?.$id || ""), row]),
    );
    (nextRows || []).forEach((row) => {
      const id = String(row?.$id || "");
      if (!id) return;
      map.set(id, row);
    });
    return [...map.values()];
  };

  const hydrateLookupDataForPolls = async (pollRows = []) => {
    const facultyIds = Array.from(
      new Set(
        (pollRows || [])
          .map((poll) => String(poll?.facultyId || "").trim())
          .filter(Boolean),
      ),
    );
    const courseIds = Array.from(
      new Set(
        (pollRows || [])
          .map((poll) => String(poll?.courseId || "").trim())
          .filter(Boolean),
      ),
    );

    const [facultyMap, courseMap] = await Promise.all([
      publicFacultyService.getFacultyByDocIdBatch(facultyIds),
      courseService.getCourseByIdBatch(courseIds),
    ]);

    const facultyRows = facultyIds
      .map((id) => facultyMap?.[id] || null)
      .filter(Boolean);
    const courseRows = courseIds.map((id) => courseMap?.[id] || null).filter(Boolean);

    setFacultyList((prev) => upsertRowsById(prev, facultyRows));
    setCourseList((prev) => upsertRowsById(prev, courseRows));
  };

  const loadInitialData = async () => {
    try {
      setLoading(true);

      if (activeTab === "active") {
        const activePolls = await pollService.getActivePolls();

        // Auto-deactivate ended polls in parallel to reduce round-trips.
        const now = new Date();
        const endedActivePolls = (activePolls || []).filter((poll) => {
          if (!poll?.isActive) return false;
          const endTime = new Date(poll.pollEndTime);
          return now >= endTime;
        });
        if (endedActivePolls.length > 0) {
          const ids = endedActivePolls
            .map((poll) => poll.$id)
            .filter(Boolean);
          await pollService.batchUpdatePollStatus(ids, false);
        }
        const endedPollIdSet = new Set(endedActivePolls.map((poll) => poll.$id));
        const normalizedActivePolls = (activePolls || []).map((poll) =>
          endedPollIdSet.has(poll?.$id) ? { ...poll, isActive: false } : poll,
        );

        const activePollIds = (normalizedActivePolls || [])
          .map((poll) => poll?.$id)
          .filter(Boolean);
        await hydrateLookupDataForPolls(normalizedActivePolls);
        setPolls(normalizedActivePolls);

        const resultsMap = await pollService.getPollResultsBulk(activePollIds);
        const votesMap = {};
        for (const pollId of activePollIds) {
          const votes = resultsMap?.[pollId]?.votes || [];
          const userVotesForPoll = votes.filter(
            (row) => String(row?.userId || "") === String(currentUser?.$id || ""),
          );
          if (userVotesForPoll.length === 0) {
            votesMap[pollId] = null;
            continue;
          }
          const latestVote = [...userVotesForPoll].sort(
            (a, b) =>
              toTimeMs(b?.updatedAt || b?.createdAt) -
              toTimeMs(a?.updatedAt || a?.createdAt),
          )[0];
          votesMap[pollId] = latestVote;
        }
        setPollResults(resultsMap || {});
        setUserVotes(votesMap || {});
      } else if (activeTab === "my-polls") {
        const userPolls = await pollService.getUserPolls(currentUser.$id);

        // Auto-deactivate ended polls in parallel to reduce round-trips.
        const now = new Date();
        const endedUserPolls = (userPolls || []).filter((poll) => {
          if (!poll?.isActive) return false;
          const endTime = new Date(poll.pollEndTime);
          return now >= endTime;
        });
        if (endedUserPolls.length > 0) {
          const ids = endedUserPolls
            .map((poll) => poll.$id)
            .filter(Boolean);
          await pollService.batchUpdatePollStatus(ids, false);
        }
        const endedPollIdSet = new Set(endedUserPolls.map((poll) => poll.$id));
        const normalizedUserPolls = (userPolls || []).map((poll) =>
          endedPollIdSet.has(poll?.$id) ? { ...poll, isActive: false } : poll,
        );

        const userPollIds = (normalizedUserPolls || [])
          .map((poll) => poll?.$id)
          .filter(Boolean);
        await hydrateLookupDataForPolls(normalizedUserPolls);
        setMyPolls(normalizedUserPolls);
        const resultsMap = await pollService.getPollResultsBulk(userPollIds);
        setMyPollResults(resultsMap || {});
      }
    } catch {
      dispatch(addToast({ message: "Failed to load polls", type: "error" }));
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async (pollId, vote) => {
    if (votePendingByPoll[pollId]) return;

    const previousVote = Number(userVotes?.[pollId]?.vote);
    const hasPreviousVote = Number.isFinite(previousVote);
    if (hasPreviousVote && previousVote === vote) {
      dispatch(
        addToast({ message: "You already selected this option", type: "info" }),
      );
      return;
    }

    const previousResults = pollResults[pollId] || {
      voteCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      totalVotes: 0,
    };

    const optimisticCounts = {
      1: Number(previousResults.voteCounts?.[1] || 0),
      2: Number(previousResults.voteCounts?.[2] || 0),
      3: Number(previousResults.voteCounts?.[3] || 0),
      4: Number(previousResults.voteCounts?.[4] || 0),
      5: Number(previousResults.voteCounts?.[5] || 0),
    };

    let optimisticTotal = Number(previousResults.totalVotes || 0);
    if (hasPreviousVote && optimisticCounts[previousVote] > 0) {
      optimisticCounts[previousVote] -= 1;
    } else if (!hasPreviousVote) {
      optimisticTotal += 1;
    }
    optimisticCounts[vote] += 1;

    setVotePendingByPoll((prev) => ({ ...prev, [pollId]: true }));
    setPollResults((prev) => ({
      ...prev,
      [pollId]: {
        ...previousResults,
        voteCounts: optimisticCounts,
        totalVotes: optimisticTotal,
      },
    }));
    setUserVotes((prev) => ({ ...prev, [pollId]: { vote } }));

    try {
      await pollService.submitVote({
        userId: currentUser.$id,
        pollId,
        vote,
      });

      // Refresh only aggregate results; selected user vote is already optimistically applied.
      const results = await pollService.getPollResults(pollId);

      setPollResults((prev) => ({ ...prev, [pollId]: results }));
      dispatch(
        addToast({ message: "Vote submitted", type: "success" }),
      );
    } catch (err) {
      setPollResults((prev) => ({ ...prev, [pollId]: previousResults }));
      setUserVotes((prev) => {
        const next = { ...prev };
        if (hasPreviousVote) {
          next[pollId] = { vote: previousVote };
        } else {
          delete next[pollId];
        }
        return next;
      });
      dispatch(
        addToast({
          message: err.message || "Failed to submit vote",
          type: "error",
        }),
      );
    } finally {
      setVotePendingByPoll((prev) => ({ ...prev, [pollId]: false }));
    }
  };

  const handleSharePoll = async (poll) => {
    const pollTitle = poll.facultyId
      ? getFacultyName(poll.facultyId)
      : getCourseName(poll.courseId);
    const shareUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/polls#poll-${poll.$id}`
        : "";
    const sharePayload = {
      title: `${pollTitle} Poll | KnowYourFaculty`,
      text: `Check this poll: ${pollTitle}`,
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
      dispatch(addToast({ message: "Poll link shared", type: "success" }));
    } catch (error) {
      if (error?.name === "AbortError") return;
      dispatch(
        addToast({
          message: error?.message || "Unable to share this poll",
          type: "error",
        }),
      );
    }
  };

  const handleTogglePollStatus = async (pollId, currentStatus, poll) => {
    try {
      // Check if poll has ended
      const now = new Date();
      const endTime = new Date(poll.pollEndTime);

      // Prevent activating an ended poll
      if (!currentStatus && now >= endTime) {
        dispatch(
          addToast({
            message:
              "Cannot activate a poll that has already ended. Please edit the end time first.",
            type: "warning",
            duration: 5000,
          }),
        );
        return;
      }

      await pollService.updatePollStatus(pollId, !currentStatus);
      dispatch(
        addToast({
          message: !currentStatus ? "Poll activated" : "Poll deactivated",
          type: "success",
        }),
      );

      // Reload polls to reflect the change
      await loadInitialData();
    } catch (err) {
      dispatch(
        addToast({
          message: err.message || "Failed to toggle poll status",
          type: "error",
        }),
      );
    }
  };

  const handleDeletePoll = async () => {
    if (!deletingPoll) return;

    try {
      await pollService.deletePoll(deletingPoll.$id);
      setShowDeleteConfirm(false);
      setDeletingPoll(null);
      dispatch(
        addToast({ message: "Poll deleted", type: "success" }),
      );

      // Reload polls
      await loadInitialData();
    } catch (err) {
      dispatch(
        addToast({
          message: err.message || "Failed to delete poll",
          type: "error",
        }),
      );
    }
  };

  const handleEditPoll = (poll) => {
    setEditingPoll(poll);
    setShowEditOverlay(true);
  };

  const handlePollCreatedOrUpdated = async () => {
    dispatch(addToast({ message: "Poll saved", type: "success" }));
    await loadInitialData();
  };

  const handleConfirmDelete = (poll) => {
    setDeletingPoll(poll);
    setShowDeleteConfirm(true);
  };

  const handleCancelDelete = () => {
    setDeletingPoll(null);
    setShowDeleteConfirm(false);
  };

  const getFacultyName = (facultyId) => {
    const faculty = facultyList.find((f) => f.$id === facultyId);
    return faculty ? faculty.name : "Unknown Faculty";
  };

  const getFacultyEmployeeId = (facultyId) => {
    const faculty = facultyList.find((f) => f.$id === facultyId);
    return faculty?.employeeId || facultyId;
  };

  const getCourseName = (courseId) => {
    const course = courseList.find((c) => c.$id === courseId);
    return course
      ? `${course.courseCode} - ${course.courseName}`
      : "Unknown Course";
  };

  const isPollActive = (poll) => {
    // Check database isActive status first
    if (poll.isActive === false) return false;

    const now = new Date();
    const endTime = new Date(poll.pollEndTime);
    const startTime = poll.pollStartTime ? new Date(poll.pollStartTime) : null;

    if (startTime && now < startTime) return false;
    return now < endTime;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    // Use user's local timezone automatically
    return date.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const renderPollCard = (poll) => {
    const results = pollResults[poll.$id];
    const userVote = userVotes[poll.$id];
    const options = getPollOptions(poll.pollType);
    const isActive = isPollActive(poll);
    const isVotePending = Boolean(votePendingByPoll[poll.$id]);

    return (
      <div
        key={poll.$id}
        id={`poll-${poll.$id}`}
        className="bg-(--card) rounded-2xl p-4 sm:p-6 border border-(--border)"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-0 mb-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <FontAwesomeIcon
                icon={poll.facultyId ? faUser : faBook}
                className="text-(--accent-text) text-sm sm:text-base"
              />
              <h3 className="break-words text-base sm:text-lg font-medium text-(--text)">
                {poll.facultyId
                  ? getFacultyName(poll.facultyId)
                  : getCourseName(poll.courseId)}
              </h3>
              {poll.courseType && (
                <span className="inline-block px-2 py-1 text-xs rounded bg-(--secondary) text-(--secondary-text)">
                  {poll.courseType}
                </span>
              )}
            </div>
            {poll.facultyId && poll.courseId && (
              <p className="text-xs sm:text-sm text-(--muted) mb-1">
                {getCourseName(poll.courseId)}
              </p>
            )}
            {poll.facultyId && (
              <Link
                to={`/faculty/${getFacultyEmployeeId(poll.facultyId)}`}
                className="text-xs sm:text-sm text-(--accent-text) hover:underline"
              >
                View Faculty Profile
              </Link>
            )}
          </div>
          <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-2 self-start">
            {isActive ? (
              <span className="flex items-center gap-2 whitespace-nowrap text-xs text-(--secondary-text)">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--success)" }}
                />
                Active
              </span>
            ) : (
              <span className="flex items-center gap-2 whitespace-nowrap text-xs text-(--secondary-text)">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--muted)" }}
                />
                Ended
              </span>
            )}
            <span className="text-xs text-(--muted) whitespace-nowrap">
              {formatDate(poll.pollEndTime)}
            </span>
          </div>
        </div>

        {/* Voting Options */}
        <div className="space-y-3 mb-4">
          {!options ? (
            <div className="rounded-lg border border-(--border) bg-(--panel) px-3 py-2 text-xs sm:text-sm text-(--muted)">
              Invalid poll configuration (type: {String(poll.pollType || "N/A")}).
            </div>
          ) : (
            options.map((option) => {
            const voteCount = results?.voteCounts?.[option.value] || 0;
            const totalVotes = results?.totalVotes || 0;
            const percentage =
              totalVotes > 0 ? (voteCount / totalVotes) * 100 : 0;
            const isUserVote = userVote?.vote === option.value;

            return (
              <button
                key={option.value}
                onClick={() => isActive && handleVote(poll.$id, option.value)}
                disabled={!isActive || isVotePending}
                className={`w-full relative overflow-hidden rounded-(--radius) border-2 transition-colors ${
                  isUserVote
                    ? "border-(--primary) bg-(--primary-soft)"
                    : "border-(--border) hover:border-(--muted)"
                } ${!isActive || isVotePending ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div
                  className="absolute inset-0 bg-(--primary) opacity-10 transition-[width] duration-500 ease-out"
                  style={{ width: `${percentage}%` }}
                />
                <div className="relative flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3">
                  <div className="flex items-center gap-2 sm:gap-3">
                    {isUserVote && (
                      <FontAwesomeIcon
                        icon={faCheckCircle}
                        className="text-(--accent-text) text-sm sm:text-base"
                      />
                    )}
                    <span className="font-medium text-(--text) text-sm sm:text-base">
                      {option.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3">
                    <span className="text-xs sm:text-sm text-(--muted)">
                      {voteCount} votes ({percentage.toFixed(1)}%)
                    </span>
                  </div>
                </div>
              </button>
            );
          })
          )}
        </div>

        <div className="text-xs sm:text-sm text-(--muted) flex items-center justify-between gap-2 pt-3 border-t border-(--border)">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <FontAwesomeIcon icon={faChartBar} className="text-xs sm:text-sm" />
            <span>
              Total votes: {results?.totalVotes || 0}
              {isVotePending ? " • Saving vote" : ""}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSharePoll(poll)}
              className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 justify-center px-2 sm:px-3 py-1 sm:py-1.5 rounded-(--radius) text-xs font-medium transition-colors hover:bg-(--secondary) flex items-center gap-1 sm:gap-2 shrink-0"
              title="Share poll"
            >
              <FontAwesomeIcon
                icon={faShareAlt}
                className="text-xs sm:text-sm"
              />
              <span className="hidden sm:inline">Share</span>
            </button>

            {/* Poll Management Buttons (only for poll creator) */}
            {poll.userId === currentUser.$id && (
              <button
                onClick={() =>
                  handleTogglePollStatus(poll.$id, poll.isActive, poll)
                }
                className="min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 justify-center px-2 sm:px-3 py-1 sm:py-1.5 rounded-(--radius) text-xs font-medium transition-colors hover:bg-(--secondary) flex items-center gap-1 sm:gap-2 shrink-0"
                title={poll.isActive ? "Deactivate poll" : "Activate poll"}
              >
                <FontAwesomeIcon
                  icon={poll.isActive ? faToggleOn : faToggleOff}
                  className={`text-xs sm:text-sm ${
                    poll.isActive ? "text-(--success)" : "text-(--muted)"
                  }`}
                />
                <span className="hidden sm:inline">
                  {poll.isActive ? "Active" : "Inactive"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderMyPollCard = (poll) => {
    const results = myPollResults[poll.$id];
    const options = getPollOptions(poll.pollType);
    const isActive = isPollActive(poll);

    return (
      <div
        key={poll.$id}
        id={`poll-${poll.$id}`}
        className="bg-(--card) rounded-2xl p-4 sm:p-6 border border-(--border)"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-0 mb-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <FontAwesomeIcon
                icon={poll.facultyId ? faUser : faBook}
                className="text-(--accent-text) text-sm sm:text-base"
              />
              <h3 className="break-words text-base sm:text-lg font-medium text-(--text)">
                {poll.facultyId
                  ? getFacultyName(poll.facultyId)
                  : getCourseName(poll.courseId)}
              </h3>
              {poll.courseType && (
                <span className="inline-block px-2 py-1 text-xs rounded bg-(--secondary) text-(--secondary-text)">
                  {poll.courseType}
                </span>
              )}
            </div>
            {poll.facultyId && poll.courseId && (
              <p className="text-xs sm:text-sm text-(--muted) mb-1">
                {getCourseName(poll.courseId)}
              </p>
            )}
            {poll.facultyId && (
              <Link
                to={`/faculty/${getFacultyEmployeeId(poll.facultyId)}`}
                className="text-xs sm:text-sm text-(--accent-text) hover:underline"
              >
                View Faculty Profile
              </Link>
            )}
          </div>
          <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-2 self-start">
            {isActive ? (
              <span className="flex items-center gap-2 whitespace-nowrap text-xs text-(--secondary-text)">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--success)" }}
                />
                Active
              </span>
            ) : (
              <span className="flex items-center gap-2 whitespace-nowrap text-xs text-(--secondary-text)">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--muted)" }}
                />
                Ended
              </span>
            )}
            <span className="text-xs text-(--muted) whitespace-nowrap">
              {formatDate(poll.pollEndTime)}
            </span>
          </div>
        </div>

        {/* Poll Results (non-interactive) */}
        <div className="space-y-3 mb-4">
          {!options ? (
            <div className="rounded-lg border border-(--border) bg-(--panel) px-3 py-2 text-xs sm:text-sm text-(--muted)">
              Invalid poll configuration (type: {String(poll.pollType || "N/A")}).
            </div>
          ) : (
            options.map((option) => {
            const voteCount = results?.voteCounts?.[option.value] || 0;
            const totalVotes = results?.totalVotes || 0;
            const percentage =
              totalVotes > 0 ? (voteCount / totalVotes) * 100 : 0;

            return (
              <div
                key={option.value}
                className="w-full relative overflow-hidden rounded-(--radius) border border-(--border)"
              >
                <div
                  className="absolute inset-0 bg-(--primary) opacity-10 transition-colors"
                  style={{ width: `${percentage}%` }}
                />
                <div className="relative flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3">
                  <span className="font-medium text-(--text) text-sm sm:text-base">
                    {option.label}
                  </span>
                  <span className="text-xs sm:text-sm text-(--muted)">
                    {voteCount} votes ({percentage.toFixed(1)}%)
                  </span>
                </div>
              </div>
            );
          })
          )}
        </div>

        {/* Poll Management Section */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-3 sm:gap-0 pt-3 border-t border-(--border)">
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-(--muted)">
            <FontAwesomeIcon icon={faChartBar} className="text-xs sm:text-sm" />
            <span>Total votes: {results?.totalVotes || 0}</span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap w-full sm:w-auto">
            {/* Toggle Active Status */}
            <button
              type="button"
              onClick={() => handleSharePoll(poll)}
              className="min-h-11 sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-(--radius) text-xs font-medium transition-colors bg-(--panel) text-(--text) hover:bg-(--secondary) flex items-center gap-1.5 sm:gap-2 flex-1 sm:flex-initial justify-center"
              title="Share poll"
            >
              <FontAwesomeIcon
                icon={faShareAlt}
                className="text-xs sm:text-sm"
              />
              <span className="hidden sm:inline">Share</span>
            </button>

            {/* Toggle Active Status */}
            <button
              onClick={() =>
                handleTogglePollStatus(poll.$id, poll.isActive, poll)
              }
              className={`min-h-11 sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-(--radius) text-xs font-medium transition-colors flex items-center gap-1.5 sm:gap-2 flex-1 sm:flex-initial justify-center ${
                poll.isActive
                  ? "bg-(--success-light) text-(--success) hover:bg-(--success-lighter)"
                  : "bg-(--secondary) text-(--text) hover:opacity-80"
              }`}
              title={poll.isActive ? "Deactivate poll" : "Activate poll"}
            >
              <FontAwesomeIcon
                icon={poll.isActive ? faToggleOn : faToggleOff}
                className="text-xs sm:text-sm"
              />
              <span className="hidden sm:inline">
                {poll.isActive ? "Active" : "Inactive"}
              </span>
            </button>

            {/* Edit Button */}
            <button
              onClick={() => handleEditPoll(poll)}
              className="min-h-11 sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-(--radius) text-xs font-medium transition-colors bg-(--primary) text-white hover:opacity-90 flex items-center gap-1.5 sm:gap-2 flex-1 sm:flex-initial justify-center"
              title="Edit poll"
            >
              <FontAwesomeIcon icon={faEdit} className="text-xs sm:text-sm" />
              <span className="hidden sm:inline">Edit</span>
            </button>

            {/* Delete Button */}
            <button
              onClick={() => handleConfirmDelete(poll)}
              className="min-h-11 sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-(--radius) text-xs font-medium transition-colors bg-(--danger) text-white hover:opacity-90 flex items-center gap-1.5 sm:gap-2 flex-1 sm:flex-initial justify-center"
              title="Delete poll"
            >
              <FontAwesomeIcon icon={faTrash} className="text-xs sm:text-sm" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!hasUser) {
    return (
      <div className="min-h-screen bg-(--background) flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-medium text-(--text) mb-4">
            Sign in to join the polls
          </h1>
          <p className="text-(--muted)">
            Please log in to view and participate in polls.
          </p>
          <button
            type="button"
            onClick={() => dispatch(setShowLoginOverlay(true))}
            className="btn-slide mt-6 inline-flex h-12 items-center rounded-(--radius) bg-(--primary) px-5 text-sm font-medium text-white"
            style={{ "--fill": "color-mix(in srgb, var(--primary), #000 35%)" }}
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-(--background) py-4 sm:py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <Breadcrumbs items={[{ label: "Polls" }]} />
        {/* Header */}
        <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row items-start sm:items-start sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-medium text-(--text) mb-1 sm:mb-2 flex items-center gap-2 sm:gap-3">
              <FontAwesomeIcon icon={faPoll} className="text-xl sm:text-2xl" />
              <span>Faculty & Course Polls</span>
            </h1>
            <p className="text-sm sm:text-base text-(--muted)">
              Vote on faculty strictness and course difficulty
            </p>
          </div>
          <div className="w-full sm:w-auto sm:ml-auto">
            <button
              onClick={() => setShowCreateOverlay(true)}
              className="min-h-11 w-full sm:w-auto px-4 py-2 bg-(--primary) text-white rounded-(--radius) font-medium hover:opacity-90 transition-opacity flex items-center justify-center gap-2 text-sm sm:text-base"
            >
              <FontAwesomeIcon icon={faPlus} />
              Create Poll
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 sm:gap-2 mb-4 sm:mb-6 border-b border-(--border) overflow-x-auto">
          <button
            onClick={() => setActiveTab("active")}
            className={`min-h-11 sm:min-h-0 px-4 sm:px-6 py-2 sm:py-3 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
              activeTab === "active"
                ? "text-(--accent-text) border-b-2 border-(--primary)"
                : "text-(--muted) hover:text-(--text)"
            }`}
          >
            <FontAwesomeIcon icon={faVoteYea} className="mr-1.5 sm:mr-2" />
            <span>Active Polls</span>
          </button>
          <button
            onClick={() => setActiveTab("my-polls")}
            className={`min-h-11 sm:min-h-0 px-4 sm:px-6 py-2 sm:py-3 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
              activeTab === "my-polls"
                ? "text-(--accent-text) border-b-2 border-(--primary)"
                : "text-(--muted) hover:text-(--text)"
            }`}
          >
            <FontAwesomeIcon icon={faUser} className="mr-1.5 sm:mr-2" />
            <span>My Polls</span>
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <PollCardsSkeleton />
        ) : (
          <>
            {/* Active Polls Tab */}
            {activeTab === "active" && (
              <div className="space-y-6">
                {safePolls.length === 0 ? (
                  <div className="text-center py-12 bg-(--card) rounded-2xl border border-(--border)">
                    <FontAwesomeIcon
                      icon={faPoll}
                      className="text-6xl text-(--muted) mb-4"
                    />
                    <p className="text-(--muted)">No active polls available.</p>
                    <button
                      onClick={() => setShowCreateOverlay(true)}
                      className="mt-4 min-h-11 px-6 py-2 bg-(--primary) text-white rounded-(--radius) hover:opacity-90 transition-opacity"
                    >
                      Create First Poll
                    </button>
                  </div>
                ) : (
                  <>
                    {totalActivePollPages > 1 ? (
                      <div className="flex flex-wrap items-center justify-center gap-3 pb-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActivePollPage((p) => Math.max(1, p - 1))
                          }
                          disabled={activePollPage <= 1}
                          className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                        >
                          Previous
                        </button>
                        <span className="text-xs sm:text-sm text-(--muted)">
                          Page {activePollPage} of {totalActivePollPages}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePollPage((p) =>
                              Math.min(totalActivePollPages, p + 1),
                            )
                          }
                          disabled={activePollPage >= totalActivePollPages}
                          className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                        >
                          Next
                        </button>
                      </div>
                    ) : null}
                    {paginatedActivePolls.map(renderPollCard)}
                    {totalActivePollPages > 1 ? (
                      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActivePollPage((p) => Math.max(1, p - 1))
                          }
                          disabled={activePollPage <= 1}
                          className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                        >
                          Previous
                        </button>
                        <span className="text-xs sm:text-sm text-(--muted)">
                          Page {activePollPage} of {totalActivePollPages}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePollPage((p) =>
                              Math.min(totalActivePollPages, p + 1),
                            )
                          }
                          disabled={activePollPage >= totalActivePollPages}
                          className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                        >
                          Next
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            )}

            {/* My Polls Tab */}
            {activeTab === "my-polls" && (
              <div className="space-y-6">
                {safeMyPolls.length === 0 ? (
                  <div className="text-center py-12 bg-(--card) rounded-2xl border border-(--border)">
                    <FontAwesomeIcon
                      icon={faPoll}
                      className="text-6xl text-(--muted) mb-4"
                    />
                    <p className="text-(--muted)">
                      You haven't created any polls yet.
                    </p>
                    <button
                      onClick={() => setShowCreateOverlay(true)}
                      className="mt-4 min-h-11 px-6 py-2 bg-(--primary) text-white rounded-(--radius) hover:opacity-90 transition-opacity"
                    >
                      Create Your First Poll
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Filter Tabs */}
                    <div className="flex gap-1 sm:gap-2 mb-4 border-b border-(--border) overflow-x-auto">
                      <button
                        onClick={() => setMyPollFilter("all")}
                        className={`min-h-11 sm:min-h-0 px-3 sm:px-4 py-2 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
                          myPollFilter === "all"
                            ? "border-(--primary) text-(--accent-text)"
                            : "border-transparent text-(--muted) hover:text-(--text)"
                        }`}
                      >
                        All
                      </button>
                      <button
                        onClick={() => setMyPollFilter("active")}
                        className={`min-h-11 sm:min-h-0 px-3 sm:px-4 py-2 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
                          myPollFilter === "active"
                            ? "border-(--primary) text-(--accent-text)"
                            : "border-transparent text-(--muted) hover:text-(--text)"
                        }`}
                      >
                        Active
                      </button>
                      <button
                        onClick={() => setMyPollFilter("ended")}
                        className={`min-h-11 sm:min-h-0 px-3 sm:px-4 py-2 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
                          myPollFilter === "ended"
                            ? "border-(--primary) text-(--accent-text)"
                            : "border-transparent text-(--muted) hover:text-(--text)"
                        }`}
                      >
                        Ended
                      </button>
                    </div>

                    {filteredMyPolls.length === 0 ? (
                      <div className="text-center py-12 bg-(--card) rounded-2xl border border-(--border)">
                        <p className="text-(--muted)">
                          No {myPollFilter} polls found.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {totalMyPollPages > 1 ? (
                          <div className="flex flex-wrap items-center justify-center gap-3 pb-2">
                            <button
                              type="button"
                              onClick={() =>
                                setMyPollPage((p) => Math.max(1, p - 1))
                              }
                              disabled={myPollPage <= 1}
                              className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                            >
                              Previous
                            </button>
                            <span className="text-xs sm:text-sm text-(--muted)">
                              Page {myPollPage} of {totalMyPollPages}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setMyPollPage((p) =>
                                  Math.min(totalMyPollPages, p + 1),
                                )
                              }
                              disabled={myPollPage >= totalMyPollPages}
                              className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                            >
                              Next
                            </button>
                          </div>
                        ) : null}
                        {paginatedMyPolls.map(renderMyPollCard)}
                        {totalMyPollPages > 1 ? (
                          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                            <button
                              type="button"
                              onClick={() =>
                                setMyPollPage((p) => Math.max(1, p - 1))
                              }
                              disabled={myPollPage <= 1}
                              className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                            >
                              Previous
                            </button>
                            <span className="text-xs sm:text-sm text-(--muted)">
                              Page {myPollPage} of {totalMyPollPages}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setMyPollPage((p) =>
                                  Math.min(totalMyPollPages, p + 1),
                                )
                              }
                              disabled={myPollPage >= totalMyPollPages}
                              className="min-h-11 sm:min-h-0 rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-2 text-xs sm:text-sm font-medium text-(--text) disabled:opacity-50"
                            >
                              Next
                            </button>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* Create Poll Overlay */}
        <CreatePollOverlay
          open={showCreateOverlay}
          onClose={() => setShowCreateOverlay(false)}
          currentUser={currentUser}
          onPollCreated={handlePollCreatedOrUpdated}
        />

        {/* Edit Poll Overlay */}
        <CreatePollOverlay
          open={showEditOverlay}
          onClose={() => {
            setShowEditOverlay(false);
            setEditingPoll(null);
          }}
          currentUser={currentUser}
          onPollCreated={handlePollCreatedOrUpdated}
          editMode={true}
          existingPoll={editingPoll}
        />

        {/* Delete Confirmation Overlay */}
        <ConfirmOverlay
          open={showDeleteConfirm}
          onConfirm={handleDeletePoll}
          onCancel={handleCancelDelete}
          message={`Are you sure you want to delete this poll? This action cannot be undone.`}
          confirmLabel="Delete"
          danger
          cancelLabel="Cancel"
        />
      </div>
    </div>
  );
}
