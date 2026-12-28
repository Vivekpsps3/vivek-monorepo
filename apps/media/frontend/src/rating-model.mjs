export function ratingOptions() {
  return Array.from({ length: 21 }, (_, index) => {
    const value = index / 2;
    return {
      value,
      label: String(value),
      ariaLabel: value + " out of 10",
    };
  });
}

export function segmentValue(r) {
  if (typeof r !== "number" || !Number.isFinite(r) || r < 0 || r > 10) return null;
  const doubled = r * 2;
  if (Math.abs(doubled - Math.round(doubled)) > 1e-6) return null;
  return Math.round(doubled) / 2;
}

export function halfNote(r) {
  return typeof r === "number" && segmentValue(r) === null && r >= 0 && r <= 10
    ? "Current rating: " + r + ". Pick a half-point to change it."
    : "";
}
