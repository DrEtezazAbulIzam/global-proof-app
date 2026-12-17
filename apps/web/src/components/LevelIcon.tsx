import SpellcheckIcon from '@mui/icons-material/SpellcheckRounded';
import RuleIcon from '@mui/icons-material/RuleRounded';
import AutoFixIcon from '@mui/icons-material/AutoFixHighRounded';
import type { Level } from '@global-proof/core';

/** One picture per kind of checking, so the three are told apart at a glance (no numbers to learn). */
export default function LevelIcon({ level, size = 20 }: { level: Level; size?: number }) {
  const sx = { fontSize: size };
  if (level === 1) return <SpellcheckIcon sx={sx} />;
  if (level === 2) return <RuleIcon sx={sx} />;
  return <AutoFixIcon sx={sx} />;
}
