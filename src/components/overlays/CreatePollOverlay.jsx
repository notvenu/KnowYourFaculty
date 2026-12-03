import { useState, useEffect, useMemo } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSearch, faTimes } from "@fortawesome/free-solid-svg-icons";
import Overlay from "./Overlay.jsx";
import pollService from "../../services/pollService.js";
import publicFacultyService from "../../services/publicFacultyService.js";
import courseService from "../../services/courseService.js";
import { fuzzyMatchAny } from "../../lib/fuzzySearch.js";

const COURSE_TYPES = ["Theory", "Lab", "ECS"];

export default function CreatePollOverlay({
  open,
  onClose,
  currentUser,
  onPollCreated,
  editMode = false,
  existingPoll = null,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [facultyList, setFacultyList] = useState([]);
  const [courseList, setCourseList] = useState([]);

  // Create poll form state
  const [createForm, setCreateForm] = useState({
    facultyId: "",
    courseId: "",
    courseType: "",
    pollType: 3,
    pollStartTime: "",
    pollEndTime: "",
  });

  // Search states
  const [facultySearch, setFacultySearch] = useState("");
  const [courseSearch, setCourseSearch] = useState("");
  const [showFacultyDropdown, setShowFacultyDropdown] = useState(false);
  const [showCourseDropdown, setShowCourseDropdown] = useState(false);
  const [selectedFaculty, setSelectedFaculty] = useState(null);
  const [selectedCourse, setSelectedCourse] = useState(null);

  // Load initial data when overlay opens
  useEffect(() => {
    if (open) {
      loadInitialData();
    }
  }, [open]);

  // Convert UTC datetime to local datetime-local format
  const convertUTCToLocal = (utcDateString) => {
    if (!utcDateString) return "";
    const date = new Date(utcDateString);
    // Format as datetime-local expects: YYYY-MM-DDTHH:MM
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  // Convert local datetime-local to ISO string (UTC)
  const convertLocalToUTC = (localDateString) => {
    if (!localDateString) return "";
    const date = new Date(localDateString);
    return date.toISOString();
  };

  // Initialize form with existing poll data in edit mode
  useEffect(() => {
    if (editMode && existingPoll && open) {
      setCreateForm({
        facultyId: existingPoll.facultyId || "",
        courseId: existingPoll.courseId || "",
        courseType: existingPoll.courseType || "",
        pollType: existingPoll.pollType || 3,
        pollStartTime: convertUTCToLocal(existingPoll.pollStartTime),
        pollEndTime: convertUTCToLocal(existingPoll.pollEndTime),
      });

      // Set selected faculty and course
      if (existingPoll.facultyId && facultyList.length > 0) {
        const faculty = facultyList.find(
          (f) => f.$id === existingPoll.facultyId,
        );
        if (faculty) {
          setSelectedFaculty(faculty);
          setFacultySearch(faculty.name);
        }
      }

      if (existingPoll.courseId && courseList.length > 0) {
        const course = courseList.find((c) => c.$id === existingPoll.courseId);
        if (course) {
          setSelectedCourse(course);
          const displayText = course.courseCode
            ? `${course.courseCode}${course.courseName ? ` - ${course.courseName}` : ""}`
            : course.courseName || course.$id;
          setCourseSearch(displayText);
        }
      }
    } else if (!editMode) {
      // Reset form for create mode
      resetForm();
    }
  }, [editMode, existingPoll, open, facultyList, courseList]);

  useEffect(() => {
    if (!open || editMode) return;
    const query = String(facultySearch || "").trim();
    if (!query || selectedFaculty) {
      setFacultyList([]);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const rows = await publicFacultyService.searchFacultySuggestions(query, 20);
        if (!active) return;
        setFacultyList(rows || []);
      } catch {
        if (active) setFacultyList([]);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, editMode, facultySearch, selectedFaculty]);

  useEffect(() => {
    if (!open) return;
    const query = String(courseSearch || "").trim();
    if (!query || selectedCourse) {
      setCourseList([]);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const rows = await courseService.searchCourses(query, 20);
        if (!active) return;
        setCourseList(rows || []);
      } catch {
        if (active) setCourseList([]);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, courseSearch, selectedCourse]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest(".faculty-search-container")) {
        setShowFacultyDropdown(false);
      }
      if (!e.target.closest(".course-search-container")) {
        setShowCourseDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      setError(null);
      if (editMode && existingPoll) {
        const [facultyMap, courseMap] = await Promise.all([
          existingPoll.facultyId
            ? publicFacultyService.getFacultyByDocIdBatch([existingPoll.facultyId])
            : Promise.resolve({}),
          existingPoll.courseId
            ? courseService.getCourseByIdBatch([existingPoll.courseId])
            : Promise.resolve({}),
        ]);
        setFacultyList(Object.values(facultyMap || {}).filter(Boolean));
        setCourseList(Object.values(courseMap || {}).filter(Boolean));
      } else {
        setFacultyList([]);
        setCourseList([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setCreateForm({
      facultyId: "",
      courseId: "",
      courseType: "",
      pollType: 3,
      pollStartTime: "",
      pollEndTime: "",
    });
    setFacultySearch("");
    setCourseSearch("");
    setSelectedFaculty(null);
    setSelectedCourse(null);
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);

      if (!createForm.facultyId) {
        throw new Error("Please select a faculty for the poll.");
      }

      if (!createForm.pollEndTime) {
        throw new Error("Please set an end time for the poll.");
      }

      if (editMode && existingPoll) {
        // Update existing poll
        const updates = {
          pollEndTime: convertLocalToUTC(createForm.pollEndTime),
          pollStartTime: createForm.pollStartTime
            ? convertLocalToUTC(createForm.pollStartTime)
            : "",
          courseType: createForm.courseType,
        };

        await pollService.updatePoll(existingPoll.$id, updates);
      } else {
        // Create new poll
        const payload = {
          userId: currentUser.$id,
          pollType: createForm.pollType,
          pollEndTime: convertLocalToUTC(createForm.pollEndTime),
          facultyId: createForm.facultyId,
        };

        if (createForm.pollStartTime) {
          payload.pollStartTime = convertLocalToUTC(createForm.pollStartTime);
        }

        if (createForm.courseId) {
          payload.courseId = createForm.courseId;
          if (createForm.courseType) {
            payload.courseType = createForm.courseType;
          }
        }

        await pollService.createPoll(payload);
      }

      resetForm();
      onPollCreated?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const filteredFaculty = useMemo(() => {
    const query = String(facultySearch || "").trim();
    if (!query) return facultyList;
    return facultyList.filter((faculty) =>
      fuzzyMatchAny([faculty.name, faculty.department], query),
    );
  }, [facultyList, facultySearch]);

  const filteredCourses = useMemo(() => {
    const query = String(courseSearch || "").trim();
    if (!query) return courseList;
    const queryLower = query.toLowerCase();
    const queryCompact = queryLower.replace(/[^a-z0-9]+/g, "");
    return courseList.filter((course) =>
      {
        const code = String(course?.courseCode || "").trim();
        const name = String(course?.courseName || "").trim();
        const codeLower = code.toLowerCase();
        const nameLower = name.toLowerCase();
        const codeCompact = codeLower.replace(/[^a-z0-9]+/g, "");
        const nameCompact = nameLower.replace(/[^a-z0-9]+/g, "");
        return (
          codeLower.includes(queryLower) ||
          nameLower.includes(queryLower) ||
          (queryCompact &&
            (codeCompact.includes(queryCompact) ||
              nameCompact.includes(queryCompact))) ||
          fuzzyMatchAny([course.courseCode, course.courseName], query)
        );
      },
    );
  }, [courseList, courseSearch]);

  return (
    <Overlay open={open} onClose={handleClose}>
      <div className="p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-medium text-(--text) sm:text-2xl mb-6">
          {editMode ? "Edit Poll" : "Create New Poll"}
        </h2>

        {error && (
          <div role="alert" className="mb-4 p-3 bg-(--danger-light) border border-(--danger) rounded-(--radius) text-(--danger) text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Faculty Selection - Required, disabled in edit mode */}
          <div className="faculty-search-container">
            <label htmlFor="poll-faculty-search" className="block text-sm font-medium text-(--text) mb-2">
              Select Faculty *
            </label>
            <div className="relative">
              <div className="relative">
                <FontAwesomeIcon
                  icon={faSearch}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-(--muted)"
                />
                <input
                  id="poll-faculty-search"
                  type="text"
                  value={facultySearch}
                  onChange={(e) => {
                    setFacultySearch(e.target.value);
                    setShowFacultyDropdown(true);
                  }}
                  onFocus={() => !editMode && setShowFacultyDropdown(true)}
                  placeholder="Search faculty by name or department..."
                  className="min-h-11 w-full pl-10 pr-10 py-2 border border-(--border) rounded-(--radius) bg-(--background) text-(--text) focus:outline-none focus:ring-2 focus:ring-(--primary) disabled:opacity-50 disabled:cursor-not-allowed"
                  required={!selectedFaculty}
                  disabled={editMode}
                />
                {selectedFaculty && !editMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFaculty(null);
                      setFacultySearch("");
                      setCreateForm({ ...createForm, facultyId: "" });
                    }}
                    className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-(--muted) hover:text-(--text)"
                    aria-label="Clear faculty"
                  >
                    <FontAwesomeIcon icon={faTimes} />
                  </button>
                )}
              </div>
              {selectedFaculty && (
                <div className="mt-2 px-3 py-2 bg-(--secondary) rounded border border-(--border)">
                  <span className="text-sm font-medium text-(--text)">
                    {selectedFaculty.name}
                  </span>
                  <span className="text-sm text-(--muted) ml-2">
                    ({selectedFaculty.department})
                  </span>
                </div>
              )}
              {showFacultyDropdown &&
                !selectedFaculty &&
                !editMode && (
                  <div className="absolute z-50 w-full mt-1 max-h-60 overflow-y-auto bg-(--bg-elev) border border-(--border) rounded-lg shadow-(--shadow-pop)">
                    {filteredFaculty.length > 0 ? (
                      filteredFaculty.map((faculty) => (
                          <button
                            key={faculty.$id}
                            type="button"
                            onClick={() => {
                              setSelectedFaculty(faculty);
                              setFacultySearch(faculty.name);
                              setCreateForm({
                                ...createForm,
                                facultyId: faculty.$id,
                              });
                              setShowFacultyDropdown(false);
                            }}
                            className="w-full px-4 py-2 text-left hover:bg-(--secondary) transition-colors"
                          >
                            <div className="font-medium text-(--text)">
                              {faculty.name}
                            </div>
                            {faculty.department && (
                              <div className="text-sm text-(--muted)">
                                {faculty.department}
                              </div>
                            )}
                          </button>
                        ))
                    ) : (
                      <div className="px-4 py-3 text-center text-(--muted)">
                        {String(facultySearch || "").trim()
                          ? "No faculty found"
                          : "Type to search faculty"}
                      </div>
                    )}
                  </div>
                )}
            </div>
          </div>

          {/* Course Selection - Optional */}
          <div className="course-search-container">
            <label htmlFor="poll-course-search" className="block text-sm font-medium text-(--text) mb-2">
              Select Course (Optional)
            </label>
            <div className="relative">
              <div className="relative">
                <FontAwesomeIcon
                  icon={faSearch}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-(--muted)"
                />
                <input
                  id="poll-course-search"
                  type="text"
                  value={courseSearch}
                  onChange={(e) => {
                    setCourseSearch(e.target.value);
                    setShowCourseDropdown(true);
                  }}
                  onFocus={() => setShowCourseDropdown(true)}
                  placeholder="Search course by code or name..."
                  className="min-h-11 w-full pl-10 pr-10 py-2 border border-(--border) rounded-(--radius) bg-(--background) text-(--text) focus:outline-none focus:ring-2 focus:ring-(--primary) disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {selectedCourse && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCourse(null);
                      setCourseSearch("");
                      setCreateForm({
                        ...createForm,
                        courseId: "",
                        courseType: "",
                      });
                    }}
                    className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-(--muted) hover:text-(--text)"
                    aria-label="Clear course"
                  >
                    <FontAwesomeIcon icon={faTimes} />
                  </button>
                )}
              </div>
              {selectedCourse && (
                <div className="mt-2 px-3 py-2 bg-(--secondary) rounded border border-(--border)">
                  <span className="text-sm font-medium text-(--text)">
                    {selectedCourse.courseCode || selectedCourse.$id}
                  </span>
                  {selectedCourse.courseName && (
                    <span className="text-sm text-(--muted) ml-2">
                      {selectedCourse.courseName}
                    </span>
                  )}
                </div>
              )}
              {showCourseDropdown &&
                !selectedCourse && (
                  <div className="absolute z-40 w-full mt-1 max-h-60 overflow-y-auto bg-(--bg-elev) border border-(--border) rounded-lg shadow-(--shadow-pop)">
                    {filteredCourses.length > 0 ? (
                      filteredCourses.map((course) => (
                          <button
                            key={course.$id}
                            type="button"
                            onClick={() => {
                              setSelectedCourse(course);
                              const displayText = course.courseCode
                                ? `${course.courseCode}${course.courseName ? ` - ${course.courseName}` : ""}`
                                : course.courseName || course.$id;
                              setCourseSearch(displayText);
                              setCreateForm({
                                ...createForm,
                                courseId: course.$id,
                              });
                              setShowCourseDropdown(false);
                            }}
                            className="w-full px-4 py-2 text-left hover:bg-(--secondary) transition-colors"
                          >
                            <div className="font-medium text-(--text)">
                              {course.courseCode || course.$id}
                            </div>
                            {course.courseName && (
                              <div className="text-sm text-(--muted)">
                                {course.courseName}
                              </div>
                            )}
                          </button>
                        ))
                    ) : (
                      <div className="px-4 py-3 text-center text-(--muted)">
                        {String(courseSearch || "").trim()
                          ? "No courses found"
                          : "Type to search courses"}
                      </div>
                    )}
                  </div>
                )}
            </div>
          </div>

          {/* Course Type - Only show if course is selected */}
          {(selectedCourse || createForm.courseId) && (
            <div>
              <label htmlFor="poll-course-type" className="block text-sm font-medium text-(--text) mb-2">
                Course Type (Optional)
              </label>
              <select
                id="poll-course-type"
                value={createForm.courseType}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    courseType: e.target.value,
                  })
                }
                className="min-h-11 w-full px-4 py-2 border border-(--border) rounded-(--radius) bg-(--bg-elev) text-(--text) focus:outline-none focus:ring-2 focus:ring-(--primary)"
              >
                <option value="" className="bg-(--bg-elev) text-(--text)">
                  -- Select Type --
                </option>
                {COURSE_TYPES.map((type) => (
                  <option
                    key={type}
                    value={type}
                    className="bg-(--bg-elev) text-(--text)"
                  >
                    {type}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Poll Type - disabled in edit mode */}
          {!editMode && (
            <div>
              <label className="block text-sm font-medium text-(--text) mb-2">
                Poll Type *
              </label>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <label className="flex min-h-11 items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    value={3}
                    checked={createForm.pollType === 3}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        pollType: Number(e.target.value),
                      })
                    }
                    className="w-4 h-4"
                  />
                  <span className="text-(--text)">
                    3 Options (Rod, Moderate, Loose)
                  </span>
                </label>
                <label className="flex min-h-11 items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    value={5}
                    checked={createForm.pollType === 5}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        pollType: Number(e.target.value),
                      })
                    }
                    className="w-4 h-4"
                  />
                  <span className="text-(--text)">
                    5 Options (Rod-God → Loose-God)
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Poll Start Time */}
          <div>
            <label htmlFor="poll-start-time" className="block text-sm font-medium text-(--text) mb-2">
              Start Time (Optional)
            </label>
            <input
              id="poll-start-time"
              type="datetime-local"
              value={createForm.pollStartTime}
              onChange={(e) =>
                setCreateForm({
                  ...createForm,
                  pollStartTime: e.target.value,
                })
              }
              className="min-h-11 w-full px-4 py-2 border border-(--border) rounded-(--radius) bg-(--background) text-(--text) focus:outline-none focus:ring-2 focus:ring-(--primary)"
            />
            <p className="mt-1 text-xs text-(--muted)">
              Time is in your local timezone
            </p>
          </div>

          {/* Poll End Time */}
          <div>
            <label htmlFor="poll-end-time" className="block text-sm font-medium text-(--text) mb-2">
              End Time *
            </label>
            <input
              id="poll-end-time"
              type="datetime-local"
              value={createForm.pollEndTime}
              onChange={(e) =>
                setCreateForm({
                  ...createForm,
                  pollEndTime: e.target.value,
                })
              }
              required
              className="min-h-11 w-full px-4 py-2 border border-(--border) rounded-(--radius) bg-(--background) text-(--text) focus:outline-none focus:ring-2 focus:ring-(--primary)"
            />
            <p className="mt-1 text-xs text-(--muted)">
              Time is in your local timezone
            </p>
          </div>

          {/* Submit Buttons */}
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-6 py-3 bg-(--primary) text-white rounded-(--radius) font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Saving..." : editMode ? "Update Poll" : "Create Poll"}
            </button>
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="px-6 py-3 border border-(--border) rounded-(--radius) font-medium text-(--text) hover:bg-(--secondary) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </Overlay>
  );
}
