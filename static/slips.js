// Is one word the other one with a single slip: a letter too much, missing, wrong, or two in the wrong order? For the messages about typing mistakes.
const without = (word, i) => word.slice(0, i) + word.slice(i + 1), sorted = word => [...word].sort().join('');
export const near = (a, b) => a !== b && a.length > 2 && b.length > 1 && (sorted(a) === sorted(b) || [...a].some((_, i) => without(a, i) === b || (a.length === b.length && without(a, i) === without(b, i))) || [...b].some((_, i) => without(b, i) === a));
