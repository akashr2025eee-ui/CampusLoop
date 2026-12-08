export function formatRelativeTime(date) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date)) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

export function formatCampusDate(date) {
  return new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
