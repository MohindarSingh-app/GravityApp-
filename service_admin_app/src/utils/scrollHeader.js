export function headerVisibilityIntent(offset, direction, revealAtTopOnly = false) {
  if (offset <= 0) return true;
  if (direction > 0) return false;
  if (direction < 0 && !revealAtTopOnly) return true;
  return null;
}
