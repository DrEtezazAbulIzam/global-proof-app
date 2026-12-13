import { Box, alpha } from '@mui/material';

/**
 * The marked error inside a sentence. Tiny errors (a space, "..", a comma) get a clear box
 * and a visible ␣ for spaces, so they never look like a stray symbol.
 */
export default function ErrorMark({ text, color }: { text: string; color: string }) {
  const space = text.trim() === '';
  const tiny = space || text.trim().length <= 2;
  const shown = space ? '␣'.repeat(Math.max(1, Math.min(3, text.length))) : text;
  return (
    <Box component="mark" sx={{
      color: 'inherit', bgcolor: alpha(color, 0.14),
      ...(tiny
        ? { border: `1.5px solid ${color}`, borderRadius: '4px', px: 0.5, mx: 0.25, fontWeight: 800, color, letterSpacing: 1 }
        : { borderBottom: `2px solid ${color}`, borderRadius: '2px', px: 0.25 }),
    }}>
      {shown}
    </Box>
  );
}

/** How a suggestion reads: '' after a space means "remove the space". */
export function suggestionText(problem: string, suggestion: string, labels: { remove: string; removeSpace: string; space: string }) {
  if (suggestion === '') return problem.trim() === '' ? labels.removeSpace : labels.remove;
  if (suggestion.trim() === '') return labels.space;
  return suggestion;
}
