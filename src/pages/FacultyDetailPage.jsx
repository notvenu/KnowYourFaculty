// eslint-disable tailwindcss/no-custom-classname
// eslint-disable no-irregular-whitespace
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import publicFacultyService from "../services/publicFacultyService.js";
import facultyFeedbackService from "../services/facultyFeedbackService.js";
import courseService from "../services/courseService.js";
import { addToast } from "../store/uiSlice.js";
import { setShowLoginOverlay } from "../store/authSlice.js";
import { applySeo, facultySeo } from "../lib/seo.js";
import { FontAwesomeIcon } from "../components/ui/Icon.jsx";
import {
  faChevronDown,
  faShareAlt,
} from "@fortawesome/free-solid-svg-icons";
import FacultyProfileCard from "../components/faculty/FacultyProfileCard.jsx";
import FacultyRatingsCard from "../components/faculty/FacultyRatingsCard.jsx";
import FacultyFaq from "../components/faculty/FacultyFaq.jsx";
import FeedbackList from "../components/feedback/FeedbackList.jsx";
import RatingSlider from "../components/feedback/RatingSlider.jsx";
import ConfirmOverlay from "../components/overlays/ConfirmOverlay.jsx";
import {
  RATING_FIELDS,
  RATING_LABELS,
  RATING_ORDER,
  RATING_SHORT_LABELS,
  THEORY_FIELDS,
  LAB_FIELDS,
  ECS_FIELDS,
  THEORY_NOTE_OPTIONS,
  LAB_NOTE_OPTIONS,
  getTierFromRating,
  getTierColor,
} from "../lib/ratingConfig.js";
import { validateReviewText } from "../lib/reviewFilter.js";
import Breadcrumbs from "../components/layout/Breadcrumbs.jsx";
import { departmentLabel, departmentPath } from "../lib/seo.js";

const INITIAL_FEEDBACK_FORM = {
  courseId: "",
  review: "",
  theoryNotes: false,
  theoryTeaching: 3,
  theoryAttendance: 3,
  theoryClass: 3,
  theoryCorrection: 3,
  labClass: 3,
  labCorrection: 3,
  labAttendance: 3,
  ecsCapstoneSDPReview: 3,
  ecsCapstoneSDPCorrection: 3,
  labNotes: "None",
};

const INITIAL_EXPANDED_SECTIONS = {
  theory: false,
  lab: false,
  ecs: false,
};

function parseRatingInput(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1 || n > 5) return 3;
  return n;
}

function RatingLegend() {
  return (
    <div className="sm:hidden flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-(--panel) px-3 py-2">
      {RATING_ORDER.map((rating) => (
        <span key={rating} className="flex items-center gap-1">
          <span className="text-sm font-medium" style={{ color: getTierColor(getTierFromRating(rating)) }}>
            {RATING_SHORT_LABELS[rating]}
          </span>
          <span className="text-xs text-(--muted)">{RATING_LABELS[rating]}</span>
        </span>
      ))}
    </div>
  );
}

function FacultyDetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between gap-2">
        <div className="h-4 w-40 rounded bg-(--panel)" />
        <div className="h-9 w-9 rounded-lg bg-(--panel) sm:h-9 sm:w-28" />
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="rounded-xl border border-(--line) bg-(--bg-elev) p-5">
            <div className="mb-3 h-5 w-2/3 rounded bg-(--panel)" />
            <div className="mb-2 h-3 w-full rounded bg-(--panel)" />
            <div className="h-3 w-4/5 rounded bg-(--panel)" />
          </div>
          <div className="rounded-xl border border-(--line) bg-(--bg-elev) p-5">
            <div className="mb-3 h-4 w-1/2 rounded bg-(--panel)" />
            <div className="space-y-2">
              <div className="h-3 w-full rounded bg-(--panel)" />
              <div className="h-3 w-5/6 rounded bg-(--panel)" />
              <div className="h-3 w-3/4 rounded bg-(--panel)" />
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-(--line) bg-(--bg-elev) p-5">
          <div className="mb-4 h-5 w-1/2 rounded bg-(--panel)" />
          <div className="space-y-3">
            <div className="h-8 w-full rounded bg-(--panel)" />
            <div className="h-8 w-full rounded bg-(--panel)" />
            <div className="h-8 w-full rounded bg-(--panel)" />
          </div>
        </div>
      </div>
    </div>
  );
}

function FacultyDetailPage({ currentUser }) {
  const dispatch = useDispatch();
  const { facultyId } = useParams();
  // The profile card renders twice (phone and desktop slots); only the visible one is the h1.
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  // Rows already in the directory cache render immediately, so the card photo can morph into the profile photo.
  const [faculty, setFaculty] = useState(() => publicFacultyService.peekFacultyById(facultyId));
  const [loading, setLoading] = useState(() => !publicFacultyService.peekFacultyById(facultyId));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [, setReviews] = useState([]);
  const [feedbackList, setFeedbackList] = useState([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [ratingSummary, setRatingSummary] = useState({
    totalRatings: 0,
    overallAverage: null,
    sectionAverages: {},
    sectionCounts: {},
    averages: {},
  });
  const [summaryLoaded, setSummaryLoaded] = useState(false);
  // Head tags follow the loaded profile; a missing profile must not be indexed (the shell answers 200 for any id).
  useEffect(() => {
    if (faculty && summaryLoaded) {
      applySeo(facultySeo(faculty, ratingSummary));
    } else if (!faculty && !loading && error) {
      applySeo({
        title: "Faculty not found | KnowYourFaculty",
        description: "This faculty profile does not exist.",
        path: `/faculty/${facultyId}`,
        noindex: true,
      });
    }
  }, [faculty, ratingSummary, summaryLoaded, loading, error, facultyId]);
  const [feedbackForm, setFeedbackForm] = useState(INITIAL_FEEDBACK_FORM);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [courseQuery, setCourseQuery] = useState("");
  const [courseSuggestions, setCourseSuggestions] = useState([]);
  const [courseLookup, setCourseLookup] = useState({});
  const [expandedSections, setExpandedSections] = useState(
    INITIAL_EXPANDED_SECTIONS,
  );
  const [editingReviewOnly, setEditingReviewOnly] = useState(false);
  const [reviewOnlyMode, setReviewOnlyMode] = useState("edit");
  const [editingRatingsOnly, setEditingRatingsOnly] = useState(false);
  const [currentEditingReviewId, setCurrentEditingReviewId] = useState(null);
  const [deletingRatingsOnly, setDeletingRatingsOnly] = useState(false);
  const [deletingReviewOnly, setDeletingReviewOnly] = useState(false);
  const [ratingsTimeFilter, setRatingsTimeFilter] = useState("all");
  const [ratingsCourseFilter, setRatingsCourseFilter] = useState("");
  const [reviewsCourseFilter, setReviewsCourseFilter] = useState("");
  const [reviewsTimeFilter, setReviewsTimeFilter] = useState("all");
  const [reviewsRatingBandFilter, setReviewsRatingBandFilter] = useState("all");

  const ratingsCourseOptions = useMemo(
    () =>
      [
        ...new Set(
          feedbackList.filter((row) => row.courseId).map((row) => row.courseId),
        ),
      ].map((courseId) => ({
        value: courseId,
        label: courseLookup[courseId]?.courseCode || courseId,
      })),
    [feedbackList, courseLookup],
  );

  const userIdCandidates = useMemo(
    () =>
      [...new Set([currentUser?.$id, currentUser?.uid].map((value) => String(value || "").trim()).filter(Boolean))],
    [currentUser?.$id, currentUser?.uid],
  );
  const primaryUserId = userIdCandidates[0] || "";
  const hasUser = userIdCandidates.length > 0;
  const facultyName = faculty?.name || "Faculty";
  const userFeedback = useMemo(
    () =>
      feedbackList.find(
        (row) => userIdCandidates.includes(String(row?.userId || "").trim()),
      ) || null,
    [feedbackList, userIdCandidates],
  );

  const userHasReview = String(userFeedback?.review || "").trim().length > 0;

  // Compute filtered ratings for ratings card based on active filters
  const filteredRatingSummary = useMemo(() => {
    let filtered = feedbackList;

    // Apply time filter
    if (ratingsTimeFilter !== "all") {
      const now = new Date();
      const cutoffTime = new Date();

      if (ratingsTimeFilter === "1week") {
        cutoffTime.setDate(now.getDate() - 7);
      } else if (ratingsTimeFilter === "1month") {
        cutoffTime.setMonth(now.getMonth() - 1);
      }

      filtered = filtered.filter((row) => {
        const createdSource = row.$createdAt || row.createdAt || null;
        const createdDate = createdSource ? new Date(createdSource) : null;
        return createdDate && createdDate >= cutoffTime;
      });
    }

    // Apply course filter
    if (ratingsCourseFilter && ratingsCourseFilter !== "") {
      filtered = filtered.filter((row) => row.courseId === ratingsCourseFilter);
    }

    // Build summary for filtered ratings
    const totals = {};
    const counts = {};

    for (const field of RATING_FIELDS) {
      totals[field.key] = 0;
      counts[field.key] = 0;
    }

    // For notes calculation
    let theoryNotesCount = 0;
    let totalTheoryNotes = 0;
    const labNotesCounts = {
      Soft: 0,
      Hard: 0,
      Both: 0,
      None: 0,
    };
    let totalLabNotes = 0;

    for (const row of filtered || []) {
      for (const field of RATING_FIELDS) {
        const value = Number(row?.[field.key]);
        if (!Number.isFinite(value) || value < 1 || value > 5) continue;
        totals[field.key] += value;
        counts[field.key] += 1;
      }

      // Count theory notes (majority-based: >= 50%)
      if (row.theoryNotes === true || row.theoryNotes === 1) {
        theoryNotesCount++;
      }
      totalTheoryNotes++;

      // Count lab notes
      if (row.labNotes && typeof row.labNotes === "string") {
        const noteType = row.labNotes.trim();
        if (Object.prototype.hasOwnProperty.call(labNotesCounts, noteType)) {
          labNotesCounts[noteType]++;
        }
        totalLabNotes++;
      }
    }

    const averages = {};
    let weightedTotal = 0;
    let weightedCount = 0;

    for (const field of RATING_FIELDS) {
      const count = counts[field.key];
      averages[field.key] =
        count > 0 ? Number((totals[field.key] / count).toFixed(2)) : null;
      if (count > 0) {
        weightedTotal += totals[field.key];
        weightedCount += count;
      }
    }

    const sectionAverages = {};
    const sectionCounts = {
      theory: 0,
      lab: 0,
      ecs: 0,
    };
    const sectionFields = {
      theory: [
        "theoryTeaching",
        "theoryAttendance",
        "theoryClass",
        "theoryCorrection",
      ],
      lab: ["labClass", "labCorrection", "labAttendance"],
      ecs: ["ecsCapstoneSDPReview", "ecsCapstoneSDPCorrection"],
    };

    for (const row of filtered || []) {
      for (const [sectionKey, fieldNames] of Object.entries(sectionFields)) {
        const hasSectionRating = fieldNames.some((fieldName) => {
          const value = Number(row?.[fieldName]);
          return Number.isFinite(value) && value >= 1 && value <= 5;
        });
        if (hasSectionRating) {
          sectionCounts[sectionKey] += 1;
        }
      }
    }

    for (const [sectionKey, fieldNames] of Object.entries(sectionFields)) {
      let sectionTotal = 0;
      let sectionCount = 0;
      for (const fieldName of fieldNames) {
        sectionTotal += totals[fieldName] || 0;
        sectionCount += counts[fieldName] || 0;
      }
      sectionAverages[sectionKey] =
        sectionCount > 0
          ? Number((sectionTotal / sectionCount).toFixed(2))
          : null;
    }

    // Calculate notes summary with majority-based logic (>=50%)
    const notesSummary = {};

    // Theory notes: show if >= 50% voted yes
    if (totalTheoryNotes > 0) {
      const percentage = Math.round(
        (theoryNotesCount / totalTheoryNotes) * 100,
      );
      if (percentage >= 50) {
        notesSummary.theoryNotes = {
          count: theoryNotesCount,
          total: totalTheoryNotes,
          percentage,
        };
      }
    }

    // Lab notes: show each type that has >= 50% (excluding "None")
    if (totalLabNotes > 0) {
      const labNotesData = {};
      for (const [noteType, count] of Object.entries(labNotesCounts)) {
        if (noteType !== "None" && count > 0) {
          const percentage = Math.round((count / totalLabNotes) * 100);
          if (percentage >= 50) {
            labNotesData[noteType] = {
              count,
              total: totalLabNotes,
              percentage,
            };
          }
        }
      }
      if (Object.keys(labNotesData).length > 0) {
        notesSummary.labNotes = labNotesData;
      }
    }

    return {
      totalRatings: filtered?.length || 0,
      overallAverage:
        weightedCount > 0
          ? Number((weightedTotal / weightedCount).toFixed(2))
          : null,
      sectionAverages,
      sectionCounts,
      averages,
      notesSummary: Object.keys(notesSummary).length > 0 ? notesSummary : null,
    };
  }, [feedbackList, ratingsTimeFilter, ratingsCourseFilter]);

  useEffect(() => {
    loadFaculty();
  }, [facultyId]);

  useEffect(() => {
    loadFeedback();
  }, [facultyId, hasUser, currentUser?.$id, currentUser?.uid]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const query = String(courseQuery || "").trim();
      const canSearchCourses = isEditing || editingRatingsOnly;
      if (!canSearchCourses || !query) {
        setCourseSuggestions([]);
        return;
      }
      try {
        const courses = await courseService.searchCourses(query, 8);
        if (!active) return;
        setCourseSuggestions(courses);
        setCourseLookup((prev) => {
          const merged = { ...prev };
          for (const course of courses) {
            if (course?.$id) merged[course.$id] = course;
          }
          return merged;
        });
      } catch {
        if (active) setCourseSuggestions([]);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [courseQuery, isEditing, editingRatingsOnly]);

  const loadFaculty = async () => {
    try {
      if (!publicFacultyService.peekFacultyById(facultyId)) setLoading(true);
      setError(null);
      const row = await publicFacultyService.getFacultyById(facultyId);
      if (!row) {
        setError("Faculty profile not found.");
      } else {
        setFaculty(row);
      }
    } catch (loadError) {
      setError(loadError?.message || "Failed to load faculty profile.");
    } finally {
      setLoading(false);
    }
  };

  const loadCourseLookup = async (courseIds = []) => {
    const uniqueIds = [
      ...new Set(
        courseIds.map((id) => String(id || "").trim()).filter(Boolean),
      ),
    ];
    if (uniqueIds.length === 0) return {};
    const entries = await Promise.all(
      uniqueIds.map(async (courseId) => {
        const course = await courseService.getCourseById(courseId);
        return [courseId, course];
      }),
    );
    const fetchedLookup = {};
    setCourseLookup((prev) => {
      const merged = { ...prev };
      for (const [courseId, course] of entries) {
        if (course) {
          merged[courseId] = course;
          fetchedLookup[courseId] = course;
        }
      }
      return merged;
    });
    return fetchedLookup;
  };

  const loadFeedback = async () => {
    try {
      const response =
        await facultyFeedbackService.getFacultyFeedback(facultyId);
      setReviews(response.reviews || []);
      setFeedbackList(response.ratings || []);
      setRatingSummary(
        response.ratingSummary || {
          totalRatings: 0,
          overallAverage: null,
          sectionAverages: {},
          sectionCounts: {},
          averages: {},
        },
      );
      setSummaryLoaded(true);
      const preloadedCourses = await loadCourseLookup([
        ...(response.reviews || []).map((row) => row.courseId),
        ...(response.ratings || []).map((row) => row.courseId),
      ]);

      if (hasUser) {
        const existing = (response.ratings || []).find(
          (row) =>
            userIdCandidates.includes(String(row?.userId || "").trim()),
        );
        if (existing) {
          setAlreadySubmitted(true);
          setIsEditing(false);

          // Determine which sections have ratings
          const hasTheoryRatings =
            existing.theoryTeaching ||
            existing.theoryAttendance ||
            existing.theoryClass ||
            existing.theoryCorrection;
          const hasLabRatings =
            existing.labClass ||
            existing.labCorrection ||
            existing.labAttendance;
          const hasEcsRatings =
            existing.ecsCapstoneSDPReview || existing.ecsCapstoneSDPCorrection;

          setExpandedSections({
            theory: Boolean(hasTheoryRatings),
            lab: Boolean(hasLabRatings),
            ecs: Boolean(hasEcsRatings),
          });

          setFeedbackForm({
            courseId: existing.courseId || "",
            review: existing.review || "",
            theoryNotes: Boolean(existing.theoryNotes),
            theoryTeaching: parseRatingInput(existing.theoryTeaching),
            theoryAttendance: parseRatingInput(existing.theoryAttendance),
            theoryClass: parseRatingInput(existing.theoryClass),
            theoryCorrection: parseRatingInput(existing.theoryCorrection),
            labClass: parseRatingInput(existing.labClass),
            labCorrection: parseRatingInput(existing.labCorrection),
            labAttendance: parseRatingInput(existing.labAttendance),
            ecsCapstoneSDPReview: parseRatingInput(
              existing.ecsCapstoneSDPReview,
            ),
            ecsCapstoneSDPCorrection: parseRatingInput(
              existing.ecsCapstoneSDPCorrection,
            ),
            labNotes: existing.labNotes || "None",
          });
          if (existing.courseId) {
            const course = preloadedCourses[existing.courseId] || null;
            if (course) {
              setCourseQuery(`${course.courseCode} - ${course.courseName}`);
              setCourseLookup((prev) => ({ ...prev, [course.$id]: course }));
            } else {
              setCourseQuery(existing.courseId);
            }
          } else {
            setCourseQuery("");
          }
        } else {
          setAlreadySubmitted(false);
          setIsEditing(true);
          setShowFeedbackForm(false);
          setFeedbackForm(INITIAL_FEEDBACK_FORM);
          setExpandedSections(INITIAL_EXPANDED_SECTIONS);
          setCourseQuery("");
        }
      } else {
        setAlreadySubmitted(false);
        setIsEditing(false);
        setShowFeedbackForm(false);
        setExpandedSections(INITIAL_EXPANDED_SECTIONS);
        setCourseQuery("");
      }
    } catch (loadError) {
      const code = Number(loadError?.code || 0);
      const unauthorized =
        code === 401 ||
        String(loadError?.message || "")
          .toLowerCase()
          .includes("not authorized");
      if (!unauthorized || hasUser) {
        setError(loadError?.message || "Failed to load feedback");
      }
      setSummaryLoaded(true);
    }
  };

  const submitFeedback = async (event) => {
    event.preventDefault();
    if (!hasUser) return;

    // Check if at least one section is expanded
    if (
      !expandedSections.theory &&
      !expandedSections.lab &&
      !expandedSections.ecs
    ) {
      setError("Please rate at least one section (Theory, Lab, or ECS)");
      return;
    }

    const reviewValidation = validateReviewText(feedbackForm.review);
    if (!reviewValidation.valid) {
      setError(reviewValidation.message || "Invalid review text.");
      return;
    }
    const reviewText = reviewValidation.text;
    try {
      setSaving(true);
      setError(null);

      // Build payload with only expanded sections
      const payload = {
        userId: String(userFeedback?.userId || primaryUserId),
        facultyId,
        courseId: feedbackForm.courseId,
      };

      // Only include review if not empty
      if (reviewText) {
        payload.review = reviewText;
      }

      // Include ratings only from expanded sections
      if (expandedSections.theory) {
        payload.theoryTeaching = feedbackForm.theoryTeaching;
        payload.theoryAttendance = feedbackForm.theoryAttendance;
        payload.theoryClass = feedbackForm.theoryClass;
        payload.theoryCorrection = feedbackForm.theoryCorrection;
        payload.theoryNotes = feedbackForm.theoryNotes;
      }

      if (expandedSections.lab) {
        payload.labClass = feedbackForm.labClass;
        payload.labCorrection = feedbackForm.labCorrection;
        payload.labAttendance = feedbackForm.labAttendance;
        payload.labNotes = feedbackForm.labNotes;
      }

      if (expandedSections.ecs) {
        payload.ecsCapstoneSDPReview = feedbackForm.ecsCapstoneSDPReview;
        payload.ecsCapstoneSDPCorrection =
          feedbackForm.ecsCapstoneSDPCorrection;
      }

      await facultyFeedbackService.submitFeedback(payload);
      setAlreadySubmitted(true);
      setIsEditing(false);
      setShowFeedbackForm(false);
      await loadFeedback();
    } catch (submitError) {
      setError(submitError?.message || "Failed to save feedback");
    } finally {
      setSaving(false);
    }
  };

  const getExistingFeedbackForUser = async () => {
    if (userFeedback) return userFeedback;
    for (const userId of userIdCandidates) {
      const existing = await facultyFeedbackService.getUserFacultyFeedback(
        userId,
        facultyId,
      );
      if (existing) return existing;
    }
    return null;
  };

  const deleteReviewOnly = async () => {
    if (!hasUser) return;
    try {
      setDeleting(true);
      setError(null);
      const existingFeedback = await getExistingFeedbackForUser();
      if (existingFeedback) {
        await facultyFeedbackService.submitFeedback({
          ...existingFeedback,
          userId: String(existingFeedback.userId || primaryUserId),
          facultyId,
          review: "",
        });
      }
      setShowDeleteConfirm(false);
      setEditingReviewOnly(false);
      setCurrentEditingReviewId(null);
      setShowFeedbackForm(false);
      await loadFeedback();
    } catch (deleteError) {
      setError(deleteError?.message || "Failed to delete review");
    } finally {
      setDeleting(false);
    }
  };

  const editReviewOnly = async (reviewId) => {
    if (!hasUser) return;
    try {
      const existingFeedback = await getExistingFeedbackForUser();
      if (existingFeedback) {
        setCurrentEditingReviewId(reviewId);
        setEditingReviewOnly(true);
        setReviewOnlyMode(
          String(existingFeedback.review || "").trim() ? "edit" : "add",
        );
        setFeedbackForm((prev) => ({
          ...prev,
          review: existingFeedback.review || "",
        }));
      }
    } catch (error) {
      setError(error?.message || "Failed to load review");
    }
  };

  const submitReviewOnly = async (event) => {
    event.preventDefault();
    if (!hasUser || !currentEditingReviewId) return;

    const reviewValidation = validateReviewText(feedbackForm.review);
    if (!reviewValidation.valid) {
      setError(reviewValidation.message || "Invalid review text.");
      return;
    }
    const reviewText = reviewValidation.text;
    try {
      setSaving(true);
      setError(null);

      const existingFeedback = await getExistingFeedbackForUser();
      if (existingFeedback) {
        const isFirstReviewAdd =
          !String(existingFeedback.review || "").trim() &&
          String(reviewText || "").trim().length > 0;

        if (isFirstReviewAdd) {
          await facultyFeedbackService.deleteUserFacultyFeedback(
            String(existingFeedback.userId || primaryUserId),
            facultyId,
          );
        }

        await facultyFeedbackService.submitFeedback({
          ...existingFeedback,
          userId: String(existingFeedback.userId || primaryUserId),
          facultyId,
          review: reviewText,
        });
      }

      setEditingReviewOnly(false);
      setReviewOnlyMode("edit");
      setCurrentEditingReviewId(null);
      setShowFeedbackForm(false);
      await loadFeedback();
    } catch (submitError) {
      setError(submitError?.message || "Failed to save review");
    } finally {
      setSaving(false);
    }
  };

  const editRatingsOnly = async (reviewId) => {
    if (!hasUser) return;
    try {
      const existingFeedback = await getExistingFeedbackForUser();
      if (existingFeedback) {
        const hasTheoryRatings =
          existingFeedback.theoryTeaching ||
          existingFeedback.theoryAttendance ||
          existingFeedback.theoryClass ||
          existingFeedback.theoryCorrection;
        const hasLabRatings =
          existingFeedback.labClass ||
          existingFeedback.labCorrection ||
          existingFeedback.labAttendance;
        const hasEcsRatings =
          existingFeedback.ecsCapstoneSDPReview ||
          existingFeedback.ecsCapstoneSDPCorrection;

        setCurrentEditingReviewId(reviewId);
        setEditingRatingsOnly(true);
        setExpandedSections({
          theory: Boolean(hasTheoryRatings),
          lab: Boolean(hasLabRatings),
          ecs: Boolean(hasEcsRatings),
        });
        setFeedbackForm({
          courseId: existingFeedback.courseId || "",
          review: existingFeedback.review || "",
          theoryNotes: existingFeedback.theoryNotes ?? false,
          theoryTeaching: parseRatingInput(existingFeedback.theoryTeaching),
          theoryAttendance: parseRatingInput(existingFeedback.theoryAttendance),
          theoryClass: parseRatingInput(existingFeedback.theoryClass),
          theoryCorrection: parseRatingInput(existingFeedback.theoryCorrection),
          labClass: parseRatingInput(existingFeedback.labClass),
          labCorrection: parseRatingInput(existingFeedback.labCorrection),
          labAttendance: parseRatingInput(existingFeedback.labAttendance),
          ecsCapstoneSDPReview: parseRatingInput(
            existingFeedback.ecsCapstoneSDPReview,
          ),
          ecsCapstoneSDPCorrection: parseRatingInput(
            existingFeedback.ecsCapstoneSDPCorrection,
          ),
          labNotes: existingFeedback.labNotes || "None",
        });
        const course = await courseService.getCourseById(
          existingFeedback.courseId,
        );
        if (course) {
          setCourseQuery(`${course.courseCode} - ${course.courseName}`);
        }
      }
    } catch (error) {
      setError(error?.message || "Failed to load ratings");
    }
  };

  const submitRatingsOnly = async (event) => {
    event.preventDefault();
    if (!hasUser || !currentEditingReviewId) return;

    try {
      setSaving(true);
      setError(null);

      const existingFeedback = await getExistingFeedbackForUser();
      if (existingFeedback) {
        const payload = {
          userId: String(existingFeedback.userId || primaryUserId),
          facultyId,
          courseId: feedbackForm.courseId,
        };

        if (expandedSections.theory) {
          payload.theoryNotes = feedbackForm.theoryNotes;
          payload.theoryTeaching = feedbackForm.theoryTeaching;
          payload.theoryAttendance = feedbackForm.theoryAttendance;
          payload.theoryClass = feedbackForm.theoryClass;
          payload.theoryCorrection = feedbackForm.theoryCorrection;
        }

        if (expandedSections.lab) {
          payload.labClass = feedbackForm.labClass;
          payload.labCorrection = feedbackForm.labCorrection;
          payload.labAttendance = feedbackForm.labAttendance;
          payload.labNotes = feedbackForm.labNotes;
        }

        if (expandedSections.ecs) {
          payload.ecsCapstoneSDPReview = feedbackForm.ecsCapstoneSDPReview;
          payload.ecsCapstoneSDPCorrection =
            feedbackForm.ecsCapstoneSDPCorrection;
        }

        await facultyFeedbackService.submitFeedback(payload);
      }

      setEditingRatingsOnly(false);
      setCurrentEditingReviewId(null);
      setShowFeedbackForm(false);
      await loadFeedback();
    } catch (submitError) {
      setError(submitError?.message || "Failed to save ratings");
    } finally {
      setSaving(false);
    }
  };

  const deleteRatingsOnly = async () => {
    if (!hasUser) return;
    try {
      setDeleting(true);
      setError(null);
      const existingFeedback = await getExistingFeedbackForUser();

      if (existingFeedback) {
        // Delete the entire feedback row (ratings + review)
        await facultyFeedbackService.deleteUserFacultyFeedback(
          String(existingFeedback.userId || primaryUserId),
          facultyId,
        );
      }
      setShowDeleteConfirm(false);
      setShowFeedbackForm(false);
      setIsEditing(false);
      await loadFeedback();
    } catch (deleteError) {
      setError(deleteError?.message || "Failed to delete ratings");
    } finally {
      setDeleting(false);
    }
  };

  const selectCourse = (course) => {
    setFeedbackForm((prev) => ({ ...prev, courseId: course.$id }));
    setCourseQuery(`${course.courseCode} - ${course.courseName}`);
    setCourseSuggestions([]);
    setCourseLookup((prev) => ({ ...prev, [course.$id]: course }));
  };

  const handleShareFacultyPage = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const sharePayload = {
      title: `${facultyName} | KnowYourFaculty`,
      text: `Check ratings and student reviews for ${facultyName}.`,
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
        addToast({ message: "Faculty page link shared", type: "success" }),
      );
    } catch (shareError) {
      if (shareError?.name === "AbortError") return;
      dispatch(
        addToast({
          message: shareError?.message || "Unable to share this page",
          type: "error",
        }),
      );
    }
  };

  const handleShareFeedbackClick = () => {
    if (!hasUser) {
      dispatch(setShowLoginOverlay(true));
      dispatch(
        addToast({
          message: "Please sign in to share feedback",
          type: "info",
        }),
      );
      return;
    }

    setShowFeedbackForm(true);
    setIsEditing(true);
    setEditingReviewOnly(false);
    setEditingRatingsOnly(false);
    setCurrentEditingReviewId(null);
    setExpandedSections(INITIAL_EXPANDED_SECTIONS);
    setFeedbackForm(INITIAL_FEEDBACK_FORM);
    setCourseQuery("");
  };

  if (loading) return <FacultyDetailSkeleton />;
  if (!faculty)
    return (
      <p className="rounded-xl bg-(--danger-light) p-4 text-sm text-(--danger)">
        {error || "Faculty not found."}
      </p>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumbs
          className="mb-0 flex-1"
          items={[
            { label: "Faculty", to: "/faculty" },
            ...(faculty.department
              ? [{ label: departmentLabel(faculty.department), to: departmentPath(faculty.department) }]
              : []),
            { label: faculty.name },
          ]}
        />
        <button
          type="button"
          onClick={handleShareFacultyPage}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-(--line) bg-(--panel) p-0 text-xs font-medium text-(--text) btn-slide sm:h-auto sm:w-auto sm:gap-2 sm:px-3 sm:py-2"
          style={{ "--fill": "var(--panel-dark)" }}
          aria-label="Share page"
          title="Share page"
        >
          <FontAwesomeIcon icon={faShareAlt} className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Share Page</span>
        </button>
      </div>

      {error ? (
        <p className="mb-4 rounded-lg bg-(--danger-light) p-3 text-xs text-(--danger)">
          {error}
        </p>
      ) : null}

      {/* Main Layout: Fixed Grid Layout */}
      <div className="mb-3 lg:hidden">
        <FacultyProfileCard faculty={faculty} headingAs={isDesktop ? "p" : "h1"} />
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="order-2 space-y-3 lg:order-1">
          <div className="hidden lg:block">
            <FacultyProfileCard faculty={faculty} headingAs={isDesktop ? "h1" : "p"} />
          </div>

          {/* What students say */}
          {!showFeedbackForm &&
            feedbackList.some(
              (row) => String(row.review || "").trim().length > 0,
            ) && (
              <FeedbackList
                feedbackList={feedbackList}
                courseLookup={courseLookup}
                maxItems={20}
                hasUser={hasUser}
                currentUser={currentUser}
                courseFilter={reviewsCourseFilter}
                setCourseFilter={setReviewsCourseFilter}
                timeFilter={reviewsTimeFilter}
                setTimeFilter={setReviewsTimeFilter}
                ratingFilter={reviewsRatingBandFilter}
                setRatingFilter={setReviewsRatingBandFilter}
                onDeleteReview={(reviewId) => {
                  setCurrentEditingReviewId(reviewId);
                  setShowDeleteConfirm(true);
                  setDeletingReviewOnly(true);
                  setDeletingRatingsOnly(false);
                }}
                onEditReview={(reviewId) => {
                  editReviewOnly(reviewId);
                  setShowFeedbackForm(true);
                }}
                deleting={deleting}
              />
            )}
        </div>

        <div className="order-1 lg:order-2">
          {!showFeedbackForm ? (
            <div className="mb-0 lg:mb-8">
              <FacultyRatingsCard
                ratingSummary={filteredRatingSummary}
                sectionAverages={{
                  theory: filteredRatingSummary.sectionAverages?.theory ?? null,
                  lab: filteredRatingSummary.sectionAverages?.lab ?? null,
                  ecs: filteredRatingSummary.sectionAverages?.ecs ?? null,
                }}
                sectionCounts={{
                  theory: filteredRatingSummary.sectionCounts?.theory ?? 0,
                  lab: filteredRatingSummary.sectionCounts?.lab ?? 0,
                  ecs: filteredRatingSummary.sectionCounts?.ecs ?? 0,
                }}
                averages={filteredRatingSummary.averages || {}}
                notesSummary={filteredRatingSummary.notesSummary || null}
                timeFilter={ratingsTimeFilter}
                setTimeFilter={setRatingsTimeFilter}
                courseFilter={ratingsCourseFilter}
                setCourseFilter={setRatingsCourseFilter}
                courseOptions={ratingsCourseOptions}
                hasUser={hasUser}
                alreadySubmitted={alreadySubmitted}
                canAddReview={Boolean(
                  hasUser && alreadySubmitted && !userHasReview,
                )}
                onAddReview={() => {
                  if (userFeedback?.$id) {
                    editReviewOnly(userFeedback.$id);
                    setShowFeedbackForm(true);
                  }
                }}
                onShareFeedback={handleShareFeedbackClick}
                onEditRating={() => {
                  if (userFeedback?.$id) {
                    editRatingsOnly(userFeedback.$id);
                    setShowFeedbackForm(true);
                  }
                }}
                onDeleteRating={() => {
                  setShowDeleteConfirm(true);
                  setDeletingRatingsOnly(true);
                  setEditingReviewOnly(false);
                }}
                deleting={deleting}
              />
            </div>
          ) : null}
          {showFeedbackForm && editingReviewOnly && hasUser ? (
            <div className="mb-8 rounded-xl border border-(--line) bg-(--bg-elev) p-4 sm:p-5 md:p-6">
              <form onSubmit={submitReviewOnly} className="space-y-6">
                <div className="border-b-2 border-(--line) pb-3">
                  <h2 className="mb-1 text-2xl font-medium text-(--text)">
                    {reviewOnlyMode === "add"
                      ? "Add Review"
                      : "Edit Your Review"}
                  </h2>
                  <p className="text-sm text-(--muted)">
                    {reviewOnlyMode === "add"
                      ? `Share your feedback for ${facultyName}`
                      : `Update your feedback for ${facultyName}`}
                  </p>
                  <div className="mt-2 rounded-lg border border-(--line) bg-(--panel) px-3 py-2">
                    <p className="text-xs font-medium text-(--text)">
                      Note
                    </p>
                    <p className="mt-1 text-xs text-(--muted)">
                      Ratings are optional. Share only the sections
                      (Theory/Lab/ECS) you have actually experienced.
                    </p>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="faculty-review-text" className="block text-sm font-medium text-(--text)">
                      Your Review
                    </label>
                    <span className="text-xs text-(--muted)">
                      {feedbackForm.review.length}/500
                    </span>
                  </div>
                  <textarea
                    id="faculty-review-text"
                    value={feedbackForm.review}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value.length <= 500) {
                        setFeedbackForm((prev) => ({ ...prev, review: value }));
                      }
                    }}
                    rows={4}
                    maxLength={500}
                    placeholder={`Tell us about ${facultyName}: teaching style, grading fairness, and accessibility.`}
                    className="w-full rounded-2xl border border-(--line) bg-(--panel) px-4 py-3 text-sm text-(--text) outline-none"
                  />
                </div>

                <div className="flex justify-center sm:justify-end gap-3 border-t border-(--line) pt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingReviewOnly(false);
                      setReviewOnlyMode("edit");
                      setCurrentEditingReviewId(null);
                      setShowFeedbackForm(false);
                    }}
                    className="rounded-(--radius) border border-(--line) px-6 py-3 text-sm font-medium text-(--text) hover:bg-(--panel)"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-(--radius) bg-(--primary) px-8 py-3 text-sm font-medium text-white disabled:opacity-60"
                  >
                    {saving
                      ? "Saving..."
                      : reviewOnlyMode === "add"
                        ? "Add Review"
                        : "Save Review"}
                  </button>
                </div>
              </form>
            </div>
          ) : editingRatingsOnly && hasUser ? (
            <div className="mb-8 rounded-xl border border-(--line) bg-(--bg-elev) p-4 sm:p-5 md:p-6">
              <form onSubmit={submitRatingsOnly} className="space-y-6">
                <div className="border-b-2 border-(--line) pb-3">
                  <h2 className="mb-1 text-2xl font-medium text-(--text)">
                    Edit Your Ratings
                  </h2>
                  <p className="text-sm text-(--muted)">
                    Update your ratings for {facultyName}
                  </p>
                  <div className="mt-2 rounded-lg border border-(--line) bg-(--panel) px-3 py-2">
                    <p className="text-xs font-medium text-(--text)">
                      Note
                    </p>
                    <p className="mt-1 text-xs text-(--muted)">
                      Ratings are optional. Share only the sections
                      (Theory/Lab/ECS) you have actually experienced.
                    </p>
                  </div>
                </div>

                {/* Theory Section */}
                <div className="rounded-xl border border-(--line) overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSections((prev) => ({
                        ...prev,
                        theory: !prev.theory,
                      }))
                    }
                    aria-expanded={expandedSections.theory}
                    className="flex w-full items-center justify-between bg-(--panel) px-4 py-3 transition-colors hover:bg-(--bg-elev)"
                  >
                    <span className="font-medium text-(--text)">Theory</span>
                    <span className="text-(--muted)">
                      <FontAwesomeIcon
                        icon={faChevronDown}
                        className={`h-3 w-3 transition-transform duration-200 ${
                          expandedSections.theory ? "rotate-180" : "rotate-0"
                        }`}
                      />
                    </span>
                  </button>
                  {expandedSections.theory && (
                    <div className="bg-(--bg-elev) p-4 space-y-4">
                      <RatingLegend />
                      {THEORY_FIELDS.map((field) => (
                        <RatingSlider
                          key={field.key}
                          label={field.label}
                          value={feedbackForm[field.key] ?? 3}
                          onChange={(value) =>
                            setFeedbackForm((prev) => ({
                              ...prev,
                              [field.key]: value,
                            }))
                          }
                          name={field.key}
                        />
                      ))}
                      <div>
                        <p className="mb-3 text-sm font-medium text-(--text)">
                          Theory Notes Required?
                        </p>
                        <div className="relative flex h-14 items-center rounded-2xl border border-(--line) bg-(--panel) px-2 py-1">
                          <div
                            className="absolute h-10 rounded-xl border-2 border-(--bg-elev) bg-(--primary) transition-[left] duration-200 ease-out"
                            style={{
                              width: "calc((100% - 1rem) / 2)",
                              left: `calc(0.5rem + (100% - 1rem) * ${
                                feedbackForm.theoryNotes ? 0.5 : 0
                              })`,
                            }}
                          />
                          <div className="relative z-2 grid h-full flex-1 grid-cols-2 items-center gap-0">
                            {THEORY_NOTE_OPTIONS.map((label, idx) => (
                              <span
                                key={label}
                                className={`select-none text-center text-xs font-medium transition-colors duration-150 ${
                                  (feedbackForm.theoryNotes ? 1 : 0) === idx
                                    ? "opacity-100 text-white"
                                    : "text-(--muted)"
                                }`}
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={1}
                            value={feedbackForm.theoryNotes ? 1 : 0}
                            onChange={(e) =>
                              setFeedbackForm((prev) => ({
                                ...prev,
                                theoryNotes: Number(e.target.value) === 1,
                              }))
                            }
                            className="absolute inset-0 z-3 m-0 w-full cursor-pointer opacity-0"
                            aria-label="Theory notes required"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Lab Section */}
                <div className="rounded-xl border border-(--line) overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSections((prev) => ({
                        ...prev,
                        lab: !prev.lab,
                      }))
                    }
                    aria-expanded={expandedSections.lab}
                    className="flex w-full items-center justify-between bg-(--panel) px-4 py-3 transition-colors hover:bg-(--bg-elev)"
                  >
                    <span className="font-medium text-(--text)">Lab</span>
                    <span className="text-(--muted)">
                      <FontAwesomeIcon
                        icon={faChevronDown}
                        className={`h-3 w-3 transition-transform duration-200 ${
                          expandedSections.lab ? "rotate-180" : "rotate-0"
                        }`}
                      />
                    </span>
                  </button>
                  {expandedSections.lab && (
                    <div className="bg-(--bg-elev) p-4 space-y-4">
                      <RatingLegend />
                      {LAB_FIELDS.map((field) => (
                        <RatingSlider
                          key={field.key}
                          label={field.label}
                          value={feedbackForm[field.key] ?? 3}
                          onChange={(value) =>
                            setFeedbackForm((prev) => ({
                              ...prev,
                              [field.key]: value,
                            }))
                          }
                          name={field.key}
                        />
                      ))}
                      <div>
                        <p className="mb-3 text-sm font-medium text-(--text)">
                          Lab Observation/Notes Type?
                        </p>
                        <div className="relative flex h-14 items-center rounded-2xl border border-(--line) bg-(--panel) px-2 py-1">
                          <div
                            className="absolute h-10 rounded-xl border-2 border-(--bg-elev) bg-(--primary) transition-[left] duration-200 ease-out"
                            style={{
                              width: "calc((100% - 1rem) / 4)",
                              left: `calc(0.5rem + (100% - 1rem) * ${
                                Math.max(
                                  0,
                                  LAB_NOTE_OPTIONS.findIndex(
                                    (opt) =>
                                      opt.value === feedbackForm.labNotes,
                                  ),
                                ) / 4
                              })`,
                            }}
                          />
                          <div className="relative z-2 grid h-full flex-1 grid-cols-4 items-center gap-0">
                            {LAB_NOTE_OPTIONS.map((opt, idx) => (
                              <span
                                key={opt.value}
                                className={`select-none text-center text-xs font-medium transition-colors duration-150 ${
                                  Math.max(
                                    0,
                                    LAB_NOTE_OPTIONS.findIndex(
                                      (item) =>
                                        item.value === feedbackForm.labNotes,
                                    ),
                                  ) === idx
                                    ? "opacity-100 text-white"
                                    : "text-(--muted)"
                                }`}
                              >
                                <span className="hidden sm:inline">{opt.label}</span>
                                <span className="sm:hidden">{opt.shortLabel}</span>
                              </span>
                            ))}
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={3}
                            step={1}
                            value={Math.max(
                              0,
                              LAB_NOTE_OPTIONS.findIndex(
                                (opt) => opt.value === feedbackForm.labNotes,
                              ),
                            )}
                            onChange={(e) =>
                              setFeedbackForm((prev) => ({
                                ...prev,
                                labNotes:
                                  LAB_NOTE_OPTIONS[Number(e.target.value)]
                                    ?.value || "None",
                              }))
                            }
                            className="absolute inset-0 z-3 m-0 w-full cursor-pointer opacity-0"
                            aria-label="Lab Observation/Notes Type"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* ECS Section */}
                <div className="rounded-xl border border-(--line) overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSections((prev) => ({
                        ...prev,
                        ecs: !prev.ecs,
                      }))
                    }
                    aria-expanded={expandedSections.ecs}
                    className="flex w-full items-center justify-between bg-(--panel) px-4 py-3 transition-colors hover:bg-(--bg-elev)"
                  >
                    <span className="font-medium text-(--text)">
                      ECS / Capstone
                    </span>
                    <span className="text-(--muted)">
                      <FontAwesomeIcon
                        icon={faChevronDown}
                        className={`h-3 w-3 transition-transform duration-200 ${
                          expandedSections.ecs ? "rotate-180" : "rotate-0"
                        }`}
                      />
                    </span>
                  </button>
                  {expandedSections.ecs && (
                    <div className="bg-(--bg-elev) p-4 space-y-4">
                      <RatingLegend />
                      {ECS_FIELDS.map((field) => (
                        <RatingSlider
                          key={field.key}
                          label={field.label}
                          value={feedbackForm[field.key] ?? 3}
                          onChange={(value) =>
                            setFeedbackForm((prev) => ({
                              ...prev,
                              [field.key]: value,
                            }))
                          }
                          name={field.key}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative border-t border-(--line) pt-6">
                  <label htmlFor="faculty-course" className="mb-2 block text-sm font-medium text-(--text)">
                    Which Course? (Optional)
                  </label>
                  <div className="relative">
                  <input
                    type="text"
                    id="faculty-course"
                    placeholder="Type to search and select a course (optional)..."
                    value={courseQuery}
                    onChange={(e) => {
                      const value = e.target.value;
                      setCourseQuery(value);
                      setFeedbackForm((prev) => ({ ...prev, courseId: "" }));
                    }}
                    className="w-full rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-3 pr-12 text-sm outline-none"
                  />
                  {String(courseQuery || "").trim() || feedbackForm.courseId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseQuery("");
                        setFeedbackForm((prev) => ({ ...prev, courseId: "" }));
                        setCourseSuggestions([]);
                      }}
                      className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-base text-(--muted) hover:text-(--text)"
                      aria-label="Clear course search"
                    >
                      ×
                    </button>
                  ) : null}
                  </div>
                  {courseSuggestions.length > 0 ? (
                    <div className="absolute z-10 mt-1 max-h-40 w-full overflow-auto rounded-2xl border border-(--line) bg-(--bg) shadow-(--shadow-pop)">
                      {courseSuggestions.map((course) => (
                        <button
                          key={course.$id}
                          type="button"
                          onClick={() => selectCourse(course)}
                          className="block min-h-11 w-full border-b border-(--line) px-4 py-2 text-left text-xs hover:bg-(--panel) last:border-b-0"
                        >
                          {course.courseCode} - {course.courseName}
                        </button>
                      ))}
                    </div>
                  ) : courseQuery.trim() && !feedbackForm.courseId ? (
                    <div className="absolute z-10 mt-1 w-full rounded-2xl border border-(--line) bg-(--bg) p-3 shadow-(--shadow-pop)">
                      <p className="text-xs text-(--muted)">
                        No courses found. Keep typing to search...
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="flex justify-center sm:justify-end gap-3 border-t border-(--line) pt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRatingsOnly(false);
                      setCurrentEditingReviewId(null);
                      setShowFeedbackForm(false);
                    }}
                    className="rounded-(--radius) border border-(--line) px-6 py-3 text-sm font-medium text-(--text) hover:bg-(--panel)"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-(--radius) bg-(--primary) px-8 py-3 text-sm font-medium text-white disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save Ratings"}
                  </button>
                </div>
              </form>
            </div>
          ) : hasUser && isEditing && showFeedbackForm ? (
            <div className="mb-8 rounded-xl border border-(--line) bg-(--bg-elev) p-4 sm:p-5 md:p-6">
              <form onSubmit={submitFeedback} className="space-y-6">
                <div className="border-b-2 border-(--line) pb-3">
                  <h2 className="mb-1 text-2xl font-medium text-(--text)">
                    Share Your Experience
                  </h2>
                  <p className="text-sm text-(--muted)">
                    Help fellow students by rating your time with {facultyName}
                  </p>
                  <div className="mt-2 rounded-lg border border-(--line) bg-(--panel) px-3 py-2">
                    <p className="text-xs font-medium text-(--text)">
                      Note
                    </p>
                    <p className="mt-1 text-xs text-(--muted)">
                      Ratings are optional. Share only the sections
                      (Theory/Lab/ECS) you have actually experienced.
                    </p>
                  </div>
                </div>

                {/* Theory Section */}
                <div className="rounded-xl border border-(--line) overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSections((prev) => ({
                        ...prev,
                        theory: !prev.theory,
                      }))
                    }
                    aria-expanded={expandedSections.theory}
                    className="flex w-full items-center justify-between bg-(--panel) px-4 py-3 transition-colors hover:bg-(--bg-elev)"
                  >
                    <span className="font-medium text-(--text)">Theory</span>
                    <span className="text-(--muted)">
                      <FontAwesomeIcon
                        icon={faChevronDown}
                        className={`h-3 w-3 transition-transform duration-200 ${
                          expandedSections.theory ? "rotate-180" : "rotate-0"
                        }`}
                      />
                    </span>
                  </button>
                  {expandedSections.theory && (
                    <div className="bg-(--bg-elev) p-4 space-y-4">
                      <RatingLegend />
                      {THEORY_FIELDS.map((field) => (
                        <RatingSlider
                          key={field.key}
                          label={field.label}
                          value={feedbackForm[field.key] ?? 3}
                          onChange={(value) =>
                            setFeedbackForm((prev) => ({
                              ...prev,
                              [field.key]: value,
                            }))
                          }
                          name={field.key}
                        />
                      ))}
                      <div>
                        <p className="mb-3 text-sm font-medium text-(--text)">
                          Theory Notes Required?
                        </p>
                        <div className="relative flex h-14 items-center rounded-2xl border border-(--line) bg-(--panel) px-2 py-1">
                          <div
                            className="absolute h-10 rounded-xl border-2 border-(--bg-elev) bg-(--primary) transition-[left] duration-200 ease-out"
                            style={{
                              width: "calc((100% - 1rem) / 2)",
                              left: `calc(0.5rem + (100% - 1rem) * ${
                                feedbackForm.theoryNotes ? 0.5 : 0
                              })`,
                            }}
                          />
                          <div className="relative z-2 grid h-full flex-1 grid-cols-2 items-center gap-0">
                            {THEORY_NOTE_OPTIONS.map((label, idx) => (
                              <span
                                key={label}
                                className={`select-none text-center text-xs font-medium transition-colors duration-150 ${
                                  (feedbackForm.theoryNotes ? 1 : 0) === idx
                                    ? "opacity-100 text-white"
                                    : "text-(--muted)"
                                }`}
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={1}
                            value={feedbackForm.theoryNotes ? 1 : 0}
                            onChange={(e) =>
                              setFeedbackForm((prev) => ({
                                ...prev,
                                theoryNotes: Number(e.target.value) === 1,
                              }))
                            }
                            className="absolute inset-0 z-3 m-0 w-full cursor-pointer opacity-0"
                            aria-label="Theory notes required"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Lab Section */}
                <div className="rounded-xl border border-(--line) overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSections((prev) => ({
                        ...prev,
                        lab: !prev.lab,
                      }))
                    }
                    aria-expanded={expandedSections.lab}
                    className="flex w-full items-center justify-between bg-(--panel) px-4 py-3 transition-colors hover:bg-(--bg-elev)"
                  >
                    <span className="font-medium text-(--text)">Lab</span>
                    <span className="text-(--muted)">
                      <FontAwesomeIcon
                        icon={faChevronDown}
                        className={`h-3 w-3 transition-transform duration-200 ${
                          expandedSections.lab ? "rotate-180" : "rotate-0"
                        }`}
                      />
                    </span>
                  </button>
                  {expandedSections.lab && (
                    <div className="bg-(--bg-elev) p-4 space-y-4">
                      <RatingLegend />
                      {LAB_FIELDS.map((field) => (
                        <RatingSlider
                          key={field.key}
                          label={field.label}
                          value={feedbackForm[field.key] ?? 3}
                          onChange={(value) =>
                            setFeedbackForm((prev) => ({
                              ...prev,
                              [field.key]: value,
                            }))
                          }
                          name={field.key}
                        />
                      ))}
                      <div>
                        <p className="mb-3 text-sm font-medium text-(--text)">
                          Lab Observation/Notes Type?
                        </p>
                        <div className="relative flex h-14 items-center rounded-2xl border border-(--line) bg-(--panel) px-2 py-1">
                          <div
                            className="absolute h-10 rounded-xl border-2 border-(--bg-elev) bg-(--primary) transition-[left] duration-200 ease-out"
                            style={{
                              width: "calc((100% - 1rem) / 4)",
                              left: `calc(0.5rem + (100% - 1rem) * ${
                                Math.max(
                                  0,
                                  LAB_NOTE_OPTIONS.findIndex(
                                    (opt) =>
                                      opt.value === feedbackForm.labNotes,
                                  ),
                                ) / 4
                              })`,
                            }}
                          />
                          <div className="relative z-2 grid h-full flex-1 grid-cols-4 items-center gap-0">
                            {LAB_NOTE_OPTIONS.map((opt, idx) => (
                              <span
                                key={opt.value}
                                className={`select-none text-center text-xs font-medium transition-colors duration-150 ${
                                  Math.max(
                                    0,
                                    LAB_NOTE_OPTIONS.findIndex(
                                      (item) =>
                                        item.value === feedbackForm.labNotes,
                                    ),
                                  ) === idx
                                    ? "opacity-100 text-white"
                                    : "text-(--muted)"
                                }`}
                              >
                                <span className="hidden sm:inline">{opt.label}</span>
                                <span className="sm:hidden">{opt.shortLabel}</span>
                              </span>
                            ))}
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={3}
                            step={1}
                            value={Math.max(
                              0,
                              LAB_NOTE_OPTIONS.findIndex(
                                (opt) => opt.value === feedbackForm.labNotes,
                              ),
                            )}
                            onChange={(e) =>
                              setFeedbackForm((prev) => ({
                                ...prev,
                                labNotes:
                                  LAB_NOTE_OPTIONS[Number(e.target.value)]
                                    ?.value || "None",
                              }))
                            }
                            className="absolute inset-0 z-3 m-0 w-full cursor-pointer opacity-0"
                            aria-label="Lab Observation/Notes Type"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* ECS Section */}
                <div className="rounded-xl border border-(--line) overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSections((prev) => ({
                        ...prev,
                        ecs: !prev.ecs,
                      }))
                    }
                    aria-expanded={expandedSections.ecs}
                    className="flex w-full items-center justify-between bg-(--panel) px-4 py-3 transition-colors hover:bg-(--bg-elev)"
                  >
                    <span className="font-medium text-(--text)">
                      ECS / Capstone
                    </span>
                    <span className="text-(--muted)">
                      <FontAwesomeIcon
                        icon={faChevronDown}
                        className={`h-3 w-3 transition-transform duration-200 ${
                          expandedSections.ecs ? "rotate-180" : "rotate-0"
                        }`}
                      />
                    </span>
                  </button>
                  {expandedSections.ecs && (
                    <div className="bg-(--bg-elev) p-4 space-y-4">
                      <RatingLegend />
                      {ECS_FIELDS.map((field) => (
                        <RatingSlider
                          key={field.key}
                          label={field.label}
                          value={feedbackForm[field.key] ?? 3}
                          onChange={(value) =>
                            setFeedbackForm((prev) => ({
                              ...prev,
                              [field.key]: value,
                            }))
                          }
                          name={field.key}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative border-t border-(--line) pt-6">
                  <label htmlFor="faculty-course" className="mb-2 block text-sm font-medium text-(--text)">
                    Which Course? (Optional)
                  </label>
                  <div className="relative">
                  <input
                    type="text"
                    id="faculty-course"
                    placeholder="Type to search and select a course (optional)..."
                    value={courseQuery}
                    onChange={(e) => {
                      const value = e.target.value;
                      setCourseQuery(value);
                      setFeedbackForm((prev) => ({ ...prev, courseId: "" }));
                    }}
                    className="w-full rounded-(--radius) border border-(--line) bg-(--panel) px-4 py-3 pr-12 text-sm outline-none"
                  />
                  {String(courseQuery || "").trim() || feedbackForm.courseId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseQuery("");
                        setFeedbackForm((prev) => ({ ...prev, courseId: "" }));
                        setCourseSuggestions([]);
                      }}
                      className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-base text-(--muted) hover:text-(--text)"
                      aria-label="Clear course search"
                    >
                      ×
                    </button>
                  ) : null}
                  </div>
                  {courseSuggestions.length > 0 ? (
                    <div className="absolute z-10 mt-1 max-h-40 w-full overflow-auto rounded-2xl border border-(--line) bg-(--bg) shadow-(--shadow-pop)">
                      {courseSuggestions.map((course) => (
                        <button
                          key={course.$id}
                          type="button"
                          onClick={() => selectCourse(course)}
                          className="block min-h-11 w-full border-b border-(--line) px-4 py-2 text-left text-xs hover:bg-(--panel) last:border-b-0"
                        >
                          {course.courseCode} - {course.courseName}
                        </button>
                      ))}
                    </div>
                  ) : courseQuery.trim() && !feedbackForm.courseId ? (
                    <div className="absolute z-10 mt-1 w-full rounded-2xl border border-(--line) bg-(--bg) p-3 shadow-(--shadow-pop)">
                      <p className="text-xs text-(--muted)">
                        No courses found. Keep typing to search...
                      </p>
                    </div>
                  ) : null}
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="faculty-review-text" className="block text-sm font-medium text-(--text)">
                      Your Review
                    </label>
                    <span className="text-xs text-(--muted)">
                      {feedbackForm.review.length}/500
                    </span>
                  </div>
                  <textarea
                    id="faculty-review-text"
                    value={feedbackForm.review}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value.length <= 500) {
                        setFeedbackForm((prev) => ({ ...prev, review: value }));
                      }
                    }}
                    rows={4}
                    maxLength={500}
                    placeholder={`Tell us about ${facultyName}: teaching style, grading fairness, and accessibility.`}
                    className="w-full rounded-2xl border border-(--line) bg-(--panel) px-4 py-3 text-sm text-(--text) outline-none"
                  />
                </div>

                <div className="flex justify-center sm:justify-end gap-3 border-t border-(--line) pt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFeedbackForm(false);
                      setIsEditing(false);
                    }}
                    className="rounded-(--radius) border border-(--line) px-6 py-3 text-sm font-medium text-(--text) hover:bg-(--panel)"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-(--radius) bg-(--primary) px-8 py-3 text-sm font-medium text-white disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save Feedback"}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      </div>

      {!showFeedbackForm && summaryLoaded ? (
        <FacultyFaq faculty={faculty} summary={ratingSummary} />
      ) : null}

      <ConfirmOverlay
        open={showDeleteConfirm}
        title={
          deletingRatingsOnly
            ? "Delete your feedback"
            : deletingReviewOnly
              ? "Delete your review"
              : "Delete your feedback"
        }
        message={
          deletingRatingsOnly
            ? "Are you sure you want to remove your ratings? Your review will also be removed."
            : deletingReviewOnly
              ? "Are you sure you want to remove your review? Your ratings will be kept."
              : "Are you sure you want to remove your feedback for this faculty? This cannot be undone."
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (deletingRatingsOnly) {
            deleteRatingsOnly();
            setDeletingRatingsOnly(false);
          } else if (deletingReviewOnly && currentEditingReviewId) {
            deleteReviewOnly(currentEditingReviewId);
            setDeletingReviewOnly(false);
          }
        }}
        onCancel={() => {
          setShowDeleteConfirm(false);
          setCurrentEditingReviewId(null);
          setDeletingRatingsOnly(false);
          setDeletingReviewOnly(false);
        }}
        loading={deleting}
        danger
      />
    </div>
  );
}

export default FacultyDetailPage;



