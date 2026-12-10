/** To compare texts ignoring case, accents and surrounding spaces. */
export function normalize(text: string): string {
  return text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Splits the text into lines of up to `max` characters, between words if possible. */
export function toLines(text: string, max: number): string[] {
  const lines = [''];
  for (let word of text.trim().split(/\s+/)) {
    const current = lines[lines.length - 1];
    if (current && current.length + 1 + word.length <= max) {
      lines[lines.length - 1] = `${current} ${word}`;
      continue;
    }
    if (current) lines.push('');
    for (; word.length > max; word = word.slice(max)) {
      lines.splice(-1, 0, word.slice(0, max));
    }
    lines[lines.length - 1] = word;
  }
  return lines;
}

/** Shortens the text to `max` characters at most, counting the final "…". */
export function truncate(text: string, max: number): string {
  const characters = [...text.trim()];
  if (characters.length <= max) return characters.join('');
  return (
    characters
      .slice(0, max - 1)
      .join('')
      .trimEnd() + '…'
  );
}
