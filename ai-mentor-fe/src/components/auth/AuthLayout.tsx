import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Language } from './i18n';

interface AuthLayoutProps {
  sidebar: React.ReactNode;
  children: React.ReactNode;
  currentLang: Language;
  onLanguageChange: (lang: Language) => void;
  currentTheme?: 'dark' | 'light';
  onThemeToggle?: () => void;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  sidebar,
  children,
  currentLang,
  onLanguageChange,
  currentTheme = 'light',
  onThemeToggle,
}) => {
  return (
    <div className="h-screen max-h-screen w-full flex bg-white dark:bg-[#0e141e] text-slate-900 dark:text-slate-100 overflow-hidden antialiased transition-colors duration-200">
      {/* LEFT COLUMN: BRANDING (55% on Desktop) */}
      {sidebar}

      {/* RIGHT COLUMN: BALANCED AUTH CARD (45% on Desktop, zero-scroll) */}
      <main className="relative w-full lg:w-[45%] h-full max-h-screen flex flex-col justify-center items-center py-4 px-6 sm:px-8 bg-white dark:bg-[#0e141e] overflow-hidden transition-colors duration-200">
        {/* Language & Theme Controls at Top-Right */}
        <div className="absolute top-4 sm:top-5 right-5 sm:right-7 z-20 flex items-center gap-2">
          <LanguageSwitcher currentLang={currentLang} onLanguageChange={onLanguageChange} />
          {onThemeToggle && (
            <button
              type="button"
              onClick={onThemeToggle}
              aria-label={currentTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={
                currentTheme === 'dark'
                  ? currentLang === 'vie'
                    ? 'Chuyển Theme Sáng'
                    : 'Light Mode'
                  : currentLang === 'vie'
                  ? 'Chuyển Theme Tối'
                  : 'Dark Mode'
              }
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 transition-colors cursor-pointer"
            >
              {currentTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          )}
        </div>

        {/* Auth Form Container */}
        {children}
      </main>
    </div>
  );
};
