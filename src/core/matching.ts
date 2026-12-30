export function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Allow a missing, extra, substituted or transposed character in longer words.
function near(word: string, target: string) {
  if (word.length < 4 || Math.abs(word.length - target.length) > 1) return false;
  let i = 0;
  while (i < word.length && word[i] === target[i]) i++;
  if (word.length !== target.length) {
    return word.length > target.length
      ? word.slice(i + 1) === target.slice(i)
      : word.slice(i) === target.slice(i + 1);
  }
  return (
    word.slice(i + 1) === target.slice(i + 1) ||
    (word[i] === target[i + 1] &&
      word[i + 1] === target[i] &&
      word.slice(i + 2) === target.slice(i + 2))
  );
}

export function matchWords(tokens: string[], words: string[]) {
  let rank = 2;
  tokens: for (const token of tokens) {
    for (const word of words) if (word.startsWith(token)) continue tokens;
    if (token.length < 4 || !words.some((word) => near(token, word))) return 0;
    rank = 1;
  }
  return rank;
}
