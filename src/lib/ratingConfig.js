/**
 * Shared rating field and label config (must match facultyFeedbackService SECTION_FIELDS).
 */

export const THEORY_FIELDS = [
  { key: "theoryTeaching", label: "Teaching experience" },
  { key: "theoryAttendance", label: "Attendance strictness" },
  { key: "theoryClass", label: "Class quality" },
  { key: "theoryCorrection", label: "Correction fairness" },
];

export const LAB_FIELDS = [
  { key: "labClass", label: "Lab class support" },
  { key: "labCorrection", label: "Lab correction" },
  { key: "labAttendance", label: "Lab attendance" },
];

export const ECS_FIELDS = [
  { key: "ecsCapstoneSDPReview", label: "ECS / Capstone   / SDP review" },
  { key: "ecsCapstoneSDPCorrection", label: "ECS / Capstone / SDP marking" },
];

export const RATING_FIELDS = [...THEORY_FIELDS, ...LAB_FIELDS, ...ECS_FIELDS];

// Tier-based rating system mapped to 1-5 naming scale
export const TIER_SYSTEM = {
  S: {
    value: 5,
    label: "Loose-God",
    shortLabel: "L-G",
    color: "#16a34a",
    description: "Loose-God",
  },
  A: { value: 4, label: "Loose", shortLabel: "L", color: "#65a30d", description: "Loose" },
  B: {
    value: 3,
    label: "Moderate",
    shortLabel: "M",
    color: "#ca8a04",
    description: "Moderate",
  },
  C: { value: 2, label: "Rod", shortLabel: "R", color: "#ea580c", description: "Rod" },
  D: {
    value: 1,
    label: "Rod-God",
    shortLabel: "R-G",
    color: "#dc2626",
    description: "Rod-God",
  },
};

// Legacy support - map numeric ratings to tiers
export const RATING_LABELS = {
  1: "Rod-God",
  2: "Rod",
  3: "Moderate",
  4: "Loose",
  5: "Loose-God",
};

// Abbreviated labels for compact display (e.g., mobile)
export const RATING_SHORT_LABELS = Object.fromEntries(
  Object.values(TIER_SYSTEM).map(({ value, shortLabel }) => [value, shortLabel])
);

export const RATING_ORDER = [1, 2, 3, 4, 5];

// Convert numeric rating to tier
export function getTierFromRating(rating) {
  const num = Math.round(Number(rating));
  if (num >= 4.5) return "S";
  if (num >= 3.5) return "A";
  if (num >= 2.5) return "B";
  if (num >= 1.5) return "C";
  return "D";
}

// Convert tier to numeric rating
export function getRatingFromTier(tier) {
  return TIER_SYSTEM[tier]?.value || 3;
}

// Get tier color
export function getTierColor(tier) {
  return TIER_SYSTEM[tier]?.color || TIER_SYSTEM.B.color;
}

// Tier colours are bright (good for dots and bars) but fail contrast as text on a light ground.
// Mixing toward the ink colour keeps the hue and passes AA in both themes.
export function getTierTextColor(tier) {
  return `color-mix(in srgb, ${getTierColor(tier)} 62%, var(--text))`;
}

// Text on a solid tier-coloured badge: white only where it reaches WCAG AA 4.5:1 (Rod-God #dc2626 = 4.83),
// otherwise ink #1f1c18 (S 5.15, L 5.49, M 5.78, R 4.77 on their colours; white is 3.3 to 3.6 on those).
export function getTierBadgeTextColor(tier) {
  return tier === "D" ? "#ffffff" : "#1f1c18";
}

export function getTierLabel(tier) {
  return TIER_SYSTEM[tier]?.label || TIER_SYSTEM.B.label;
}

export function getTierShortLabel(tier) {
  return TIER_SYSTEM[tier]?.shortLabel || TIER_SYSTEM.B.shortLabel;
}

export const THEORY_NOTE_OPTIONS = ["No", "Yes"];

export const LAB_NOTE_OPTIONS = [
  { value: "None", label: "None", shortLabel: "None" },
  { value: "Soft", label: "Soft Copy", shortLabel: "Soft" },
  { value: "Hard", label: "Hard Copy", shortLabel: "Hard" },
  { value: "Both", label: "Both", shortLabel: "Both" },
];
