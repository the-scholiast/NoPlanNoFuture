// Key that ignores case, spaces, hyphens and underscores, so "comp3717" matches "COMP 3717".
// A separator between two digits is kept, so "lab 1-1" does not match "lab 11".
export const taskNameKey = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim()
    .replace(/(\d) (?=\d)/g, '$1_')
    .replace(/ /g, '') || title.trim();

// Most used spelling for each name key. On a tie, the first one in the list wins.
export const getPreferredNames = (titles: string[]): Map<string, string> => {
  const counts = new Map<string, number>();
  titles.forEach(title => {
    const name = title.trim();
    if (name) counts.set(name, (counts.get(name) || 0) + 1);
  });

  const preferred = new Map<string, string>();
  for (const [name, count] of counts) {
    const key = taskNameKey(name);
    const current = preferred.get(key);
    if (!current || count > counts.get(current)!) preferred.set(key, name);
  }
  return preferred;
};

// Course code at the start of a name: "comp3522 lab" -> "COMP 3522"
export const getCourseCode = (title: string): string | undefined => {
  const match = title.trim().match(/^([a-z]{2,4})[\s_-]*(\d{3,4})(?!\d)/i);
  return match ? `${match[1].toUpperCase()} ${match[2]}` : undefined;
};
