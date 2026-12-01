import React from 'react';

const POINTED = 'polygon(7% 0, 93% 0, 100% 50%, 93% 100%, 7% 100%, 0 50%)';

/** The pointed plank button used on every menu screen. */
export const MenuButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'dark' | 'light' }
> = ({ tone = 'dark', className = '', children, ...props }) => (
  // The outline sits on the wrapper because clip-path would cut it off the button
  <span className="block rounded-lg focus-within:outline-2 focus-within:outline-amber-400 focus-within:outline-offset-2">
    <button
      {...props}
      style={{ clipPath: POINTED }}
      className={`w-full min-h-12 px-8 py-2 text-lg font-light tracking-wide cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        tone === 'dark'
          ? 'bg-slate-900/90 text-white hover:bg-slate-700'
          : 'bg-slate-200 text-slate-900 hover:bg-white'
      } ${className}`}
    >
      {children}
    </button>
  </span>
);
