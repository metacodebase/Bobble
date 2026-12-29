export function formatThemeDueLabel(dueAt?: string | null, dueDate?: string | null): string {
  if (dueDate) {
    const [year, month, day] = dueDate.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (Number.isNaN(date.getTime())) return 'No date';
    return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }
  if (!dueAt) return 'No date';
  const date = new Date(dueAt);
  if (Number.isNaN(date.getTime())) return 'No date';
  return `${date.toLocaleDateString(undefined, { weekday: 'short' })} · ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
