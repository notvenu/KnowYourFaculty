// Pure aggregation shared by the browser (facultyFeedbackService) and the build (scripts/prerender.js),
// so the precomputed /data/ratings.json and the live numbers can never drift apart. No DOM or Vite imports.
export const RATING_FIELDS = [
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

export const SECTION_FIELDS = {
  theory: [
    "theoryTeaching",
    "theoryAttendance",
    "theoryClass",
    "theoryCorrection",
  ],
  lab: ["labClass", "labCorrection", "labAttendance"],
  ecs: ["ecsCapstoneSDPReview", "ecsCapstoneSDPCorrection"],
};

/** rows: review rows with facultyId, courseId, userId and the rating fields. */
export function buildRatingsSummary(rows) {
  const ratingAgg = {};
  const byFacultyTypeAgg = {};
  const byFacultyCourseAgg = {};
  const byFacultyCourseTypeAgg = {};
  const courseLookup = {};
  const facultyCounts = {};
  const userSet = new Set();

  const extractRatingStats = (row) => {
    let scoreSum = 0;
    let scoreCount = 0;
    for (const field of RATING_FIELDS) {
      const value = Number(row?.[field]);
      if (Number.isFinite(value) && value >= 1 && value <= 5) {
        scoreSum += value;
        scoreCount += 1;
      }
    }
    return { scoreSum, scoreCount };
  };

  const extractSectionStats = (row) => {
    const stats = {};
    for (const [sectionKey, fields] of Object.entries(SECTION_FIELDS)) {
      let scoreSum = 0;
      let scoreCount = 0;
      for (const field of fields) {
        const value = Number(row?.[field]);
        if (Number.isFinite(value) && value >= 1 && value <= 5) {
          scoreSum += value;
          scoreCount += 1;
        }
      }
      stats[sectionKey] = { scoreSum, scoreCount };
    }
    return stats;
  };

  for (const row of rows || []) {
    const facultyId = String(row.facultyId || "").trim();
    if (row.userId) userSet.add(String(row.userId));
    if (facultyId) {
      facultyCounts[facultyId] = (facultyCounts[facultyId] || 0) + 1;
    }
    if (!facultyId) continue;

    const { scoreSum, scoreCount } = extractRatingStats(row);
    const sectionStats = extractSectionStats(row);
    if (scoreCount > 0) {
      if (!ratingAgg[facultyId]) {
        ratingAgg[facultyId] = { scoreSum: 0, scoreCount: 0, rowCount: 0 };
      }
      ratingAgg[facultyId].scoreSum += scoreSum;
      ratingAgg[facultyId].scoreCount += scoreCount;
      ratingAgg[facultyId].rowCount += 1;
    }

    for (const [sectionKey, stats] of Object.entries(sectionStats)) {
      if (stats.scoreCount <= 0) continue;
      if (!byFacultyTypeAgg[facultyId]) byFacultyTypeAgg[facultyId] = {};
      if (!byFacultyTypeAgg[facultyId][sectionKey]) {
        byFacultyTypeAgg[facultyId][sectionKey] = {
          scoreSum: 0,
          scoreCount: 0,
          rowCount: 0,
        };
      }
      byFacultyTypeAgg[facultyId][sectionKey].scoreSum += stats.scoreSum;
      byFacultyTypeAgg[facultyId][sectionKey].scoreCount += stats.scoreCount;
      byFacultyTypeAgg[facultyId][sectionKey].rowCount += 1;
    }

    const courseId = String(row.courseId || "").trim();
    if (courseId) {
      if (!courseLookup[courseId]) courseLookup[courseId] = new Set();
      courseLookup[courseId].add(facultyId);

      if (scoreCount > 0) {
        if (!byFacultyCourseAgg[facultyId])
          byFacultyCourseAgg[facultyId] = {};
        if (!byFacultyCourseAgg[facultyId][courseId]) {
          byFacultyCourseAgg[facultyId][courseId] = {
            scoreSum: 0,
            scoreCount: 0,
            rowCount: 0,
          };
        }
        byFacultyCourseAgg[facultyId][courseId].scoreSum += scoreSum;
        byFacultyCourseAgg[facultyId][courseId].scoreCount += scoreCount;
        byFacultyCourseAgg[facultyId][courseId].rowCount += 1;
      }

      for (const [sectionKey, stats] of Object.entries(sectionStats)) {
        if (stats.scoreCount <= 0) continue;
        if (!byFacultyCourseTypeAgg[facultyId])
          byFacultyCourseTypeAgg[facultyId] = {};
        if (!byFacultyCourseTypeAgg[facultyId][courseId]) {
          byFacultyCourseTypeAgg[facultyId][courseId] = {};
        }
        if (!byFacultyCourseTypeAgg[facultyId][courseId][sectionKey]) {
          byFacultyCourseTypeAgg[facultyId][courseId][sectionKey] = {
            scoreSum: 0,
            scoreCount: 0,
            rowCount: 0,
          };
        }
        byFacultyCourseTypeAgg[facultyId][courseId][sectionKey].scoreSum +=
          stats.scoreSum;
        byFacultyCourseTypeAgg[facultyId][courseId][sectionKey].scoreCount +=
          stats.scoreCount;
        byFacultyCourseTypeAgg[facultyId][courseId][sectionKey].rowCount += 1;
      }
    }
  }

  const ratings = {};
  const counts = {};
  const byFacultyCourse = {};
  const byFacultyType = {};
  const byFacultyCourseType = {};

  for (const [fid, item] of Object.entries(ratingAgg)) {
    ratings[fid] =
      item.scoreCount > 0
        ? Number((item.scoreSum / item.scoreCount).toFixed(2))
        : null;
    counts[fid] = item.rowCount || 0;
  }

  for (const [fid, courseMap] of Object.entries(byFacultyCourseAgg)) {
    byFacultyCourse[fid] = {};
    for (const [courseId, item] of Object.entries(courseMap)) {
      byFacultyCourse[fid][courseId] = {
        average:
          item.scoreCount > 0
            ? Number((item.scoreSum / item.scoreCount).toFixed(2))
            : null,
        rowCount: item.rowCount || 0,
      };
    }
  }

  for (const [fid, sectionMap] of Object.entries(byFacultyTypeAgg)) {
    byFacultyType[fid] = {};
    for (const [sectionKey, item] of Object.entries(sectionMap)) {
      byFacultyType[fid][sectionKey] = {
        average:
          item.scoreCount > 0
            ? Number((item.scoreSum / item.scoreCount).toFixed(2))
            : null,
        rowCount: item.rowCount || 0,
      };
    }
  }

  for (const [fid, courseMap] of Object.entries(byFacultyCourseTypeAgg)) {
    byFacultyCourseType[fid] = {};
    for (const [courseId, sectionMap] of Object.entries(courseMap)) {
      byFacultyCourseType[fid][courseId] = {};
      for (const [sectionKey, item] of Object.entries(sectionMap)) {
        byFacultyCourseType[fid][courseId][sectionKey] = {
          average:
            item.scoreCount > 0
              ? Number((item.scoreSum / item.scoreCount).toFixed(2))
              : null,
          rowCount: item.rowCount || 0,
        };
      }
    }
  }

  return {
    ratings,
    counts,
    byFacultyType,
    byFacultyCourse,
    byFacultyCourseType,
    courseLookup,
    facultyCounts,
    totalReviews: (rows || []).length,
    uniqueUserCount: userSet.size,
  };
}
