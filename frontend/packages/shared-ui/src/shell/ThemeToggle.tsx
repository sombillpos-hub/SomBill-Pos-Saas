import { Moon, Sun } from 'lucide-react';
import type { SbThemeMode } from '@sombill/shared-hooks/useSbTheme';

interface Props {
  mode: SbThemeMode;
  onToggle: () => void;
}

/** Light / dark orbital switch for the topbar (matched to SomBill website). A toggle button: the label stays "Dark mode" and aria-pressed carries the state. */
export function ThemeToggle({ mode, onToggle }: Props) {
  const dark = mode === 'dark';
  return (
    <button
      type="button"
      className={`sb-theme-crazy ${!dark ? 'sb-theme-crazy--light' : ''}`}
      onClick={onToggle}
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      data-mode={mode}
    >
      <span className="sb-tc-bg" aria-hidden />
      <span className="sb-tc-track" aria-hidden>
        <span className="sb-tc-orb">
          {dark ? (
            <Moon className="h-3 w-3 text-white drop-shadow-[0_0_4px_#f97316]" aria-hidden />
          ) : (
            <Sun className="h-3 w-3 text-white drop-shadow-[0_0_4px_#fef08a]" aria-hidden />
          )}
          <span className="sb-tc-ring ring-1" />
          <span className="sb-tc-ring ring-2" />
        </span>
      </span>
      <span className="sb-tc-icon sb-tc-moon" aria-hidden>
        <Moon className="h-3 w-3" />
      </span>
      <span className="sb-tc-icon sb-tc-sun" aria-hidden>
        <Sun className="h-3 w-3" />
      </span>
    </button>
  );
}
