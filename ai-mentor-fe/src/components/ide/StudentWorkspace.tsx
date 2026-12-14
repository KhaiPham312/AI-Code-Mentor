import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { localizeExercise } from '../../services/mockExercisesData.en';
import { User } from '../../types/auth';
import { Exercise, ExecutionResult, SubmissionRecord } from '../../types/exercise';
import {
  MOCK_EXERCISES,
  getExerciseById,
  runStudentCode,
  submitStudentCode,
  getSubmissionsForExercise,
} from '../../services/mockExerciseService';
import {
  fetchExerciseById,
  executeStudentCode,
  submitStudentCodeBackend,
  fetchSubmissionsForExercise,
} from '../../services/exerciseService';
import { CodeEditor } from './CodeEditor';
import {
  LanguageOption,
  getLanguageOptionsForContext,
} from '../../services/languageTracks';
import { ProblemDescription } from './ProblemDescription';
import { TerminalPanel } from './TerminalPanel';
import { FloatingAIMentorChat } from '../common/FloatingAIMentorChat';
import {
  Play,
  ArrowLeft,
  Check,
  CheckCircle2,
  Maximize2,
  Minimize2,
  GripVertical,
  GripHorizontal,
  Sun,
  Moon,
} from 'lucide-react';
import { ThemeMode } from '../dashboard/dashboardI18n';
import { Language, ideTranslations } from './ideI18n';
import {
  getUserStorageKey,
  getUserDraft,
  saveUserDraft,
  clearUserDraft,
  saveUserSubmission,
  markExerciseAsSolved,
} from '../../services/userStorage';

export const CORE_COURSES: Record<string, { vie: string; eng: string }> = {
  algorithms: { vie: 'Thuật toán', eng: 'Algorithms' },
  'data-structures': { vie: 'Cấu trúc dữ liệu', eng: 'Data Structures' },
  mathematics: { vie: 'Toán học', eng: 'Mathematics' },
  ai: { vie: 'Trí tuệ nhân tạo', eng: 'Artificial Intelligence' },
  c: { vie: 'Lập trình C', eng: 'C' },
  cpp: { vie: 'Lập trình C++', eng: 'C++' },
  java: { vie: 'Lập trình Java', eng: 'Java' },
  python: { vie: 'Lập trình Python', eng: 'Python' },
  sql: { vie: 'Cơ sở dữ liệu SQL', eng: 'SQL' },
};

interface StudentWorkspaceProps {
  user: User;
  onBackToDashboard: (trackId?: string) => void;
  initialExerciseId?: number;
  selectedCourseId?: string | null;
  currentTheme?: ThemeMode;
  onThemeToggle?: () => void;
  currentLang?: Language;
  onLanguageChange?: (l: Language) => void;
}

export const StudentWorkspace: React.FC<StudentWorkspaceProps> = ({
  user,
  onBackToDashboard,
  initialExerciseId = 1,
  selectedCourseId,
  currentTheme = 'dark',
  onThemeToggle,
  currentLang = 'vie',
  onLanguageChange,
}) => {
  const t = ideTranslations[currentLang];
  const userKey = getUserStorageKey(user);

  // 1. Current Exercise State
  const [currentExercise, setCurrentExercise] = useState<Exercise>(
    getExerciseById(initialExerciseId) || MOCK_EXERCISES[0]
  );

  const localizedExercise = useMemo(
    () => localizeExercise(currentExercise, currentLang),
    [currentExercise, currentLang]
  );

  // Active language option for HackerRank multi-language selection
  const [currentLanguageOption, setCurrentLanguageOption] = useState<LanguageOption | null>(() => {
    try {
      const savedLangId = localStorage.getItem(`ai_mentor_active_lang_${initialExerciseId}`);
      if (savedLangId) {
        const initialEx = getExerciseById(initialExerciseId) || MOCK_EXERCISES[0];
        const options = getLanguageOptionsForContext(
          undefined,
          initialEx.category,
          initialEx.language,
          initialEx.trackIds
        );
        return options.find((o) => o.id === savedLangId) || null;
      }
    } catch {
      // Ignore
    }
    return null;
  });

  const [code, setCode] = useState<string>(() => {
    try {
      const initialEx = getExerciseById(initialExerciseId) || MOCK_EXERCISES[0];
      const savedLangId =
        localStorage.getItem(`ai_mentor_active_lang_${userKey}_${initialExerciseId}`) ||
        localStorage.getItem(`ai_mentor_active_lang_${initialExerciseId}`);
      if (savedLangId) {
        const savedLangDraft = getUserDraft(userKey, initialExerciseId, savedLangId);
        if (savedLangDraft) return savedLangDraft;
      }
      const savedDraft = getUserDraft(userKey, initialExerciseId);
      if (savedDraft) return savedDraft;
      return initialEx.boilerplateCode;
    } catch {
      return (getExerciseById(initialExerciseId) || MOCK_EXERCISES[0]).boilerplateCode;
    }
  });

  const [submissions, setSubmissions] = useState<SubmissionRecord[]>(
    getSubmissionsForExercise(currentExercise.id, userKey)
  );

  // 2. Execution & Submission States
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [executionResult, setExecutionResult] = useState<ExecutionResult | null>(null);
  const [submitNotice, setSubmitNotice] = useState<{
    passed: boolean;
    passedTests: number;
    totalTests: number;
    score: number;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 3. 2-Pane Resizable Layout States (Standard HackerRank)
  // Left: Problem Description (42%) | Right: Code Editor (top) + Terminal (bottom)
  const [leftWidth, setLeftWidth] = useState(42); // 42%
  const [editorHeight, setEditorHeight] = useState(60); // 60% top, 40% bottom drawer

  // Dragging states
  const [isDraggingVertical, setIsDraggingVertical] = useState(false);
  const [isDraggingHorizontal, setIsDraggingHorizontal] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Sync with Backend on mount or when initialExerciseId changes
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      // Immediately synchronize with local mock exercise data so language and boilerplate match the exercise instantly
      const localEx = getExerciseById(initialExerciseId);
      if (localEx && isMounted) {
        setCurrentExercise(localEx);
        const savedLangId =
          localStorage.getItem(`ai_mentor_active_lang_${userKey}_${localEx.id}`) ||
          localStorage.getItem(`ai_mentor_active_lang_${localEx.id}`);
        let activeOpt: LanguageOption | null = null;
        if (savedLangId) {
          const opts = getLanguageOptionsForContext(
            undefined,
            localEx.category,
            localEx.language,
            localEx.trackIds
          );
          activeOpt = opts.find((o) => o.id === savedLangId) || null;
          setCurrentLanguageOption(activeOpt);
        }

        const savedDraft = getUserDraft(userKey, localEx.id, activeOpt?.id);

        if (savedDraft) {
          setCode(savedDraft);
        } else {
          setCode(localEx.boilerplateCode);
        }
        setExecutionResult(null);
        setSubmissions(getSubmissionsForExercise(localEx.id, userKey));
      }

      try {
        const beEx = await fetchExerciseById(initialExerciseId);
        if (isMounted && beEx) {
          setCurrentExercise(beEx);
          setCode((prev) => (localEx && prev === localEx.boilerplateCode ? beEx.boilerplateCode : (prev || beEx.boilerplateCode)));
        }
      } catch (err) {
        console.warn('Fallback to mock exercise data:', err);
      }

      try {
        const beSubs = await fetchSubmissionsForExercise(initialExerciseId);
        if (isMounted && beSubs && beSubs.length > 0) {
          setSubmissions(beSubs);
        }
      } catch {
        // Fallback to existing mock submissions
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [initialExerciseId]);

  // Code change with auto-save to localStorage
  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    saveUserDraft(userKey, currentExercise.id, newCode, currentLanguageOption?.id);
  };

  // Language switch with automatic template loading
  const handleLanguageChange = (newOption: LanguageOption) => {
    setCurrentLanguageOption(newOption);
    try {
      localStorage.setItem(`ai_mentor_active_lang_${userKey}_${currentExercise.id}`, newOption.id);
      // Check if student has a saved draft for this language on this exercise
      const savedDraftForLang = getUserDraft(userKey, currentExercise.id, newOption.id);
      if (savedDraftForLang) {
        setCode(savedDraftForLang);
        return;
      }
      // If language matches exercise default
      if (
        newOption.monacoLang === currentExercise.language ||
        (newOption.id.startsWith('c') && currentExercise.language === 'c') ||
        (newOption.id.startsWith('cpp') && currentExercise.language === 'cpp') ||
        (newOption.id.startsWith('py') && currentExercise.language === 'python') ||
        (newOption.id === 'postgresql' && currentExercise.language === 'sql') ||
        (newOption.id === 'bash' && currentExercise.language === 'bash')
      ) {
        setCode(currentExercise.boilerplateCode);
        return;
      }
      // Otherwise, supply canonical HackerRank starter code for this version
      setCode(newOption.starterCode);
    } catch {
      // Ignore
    }
  };

  // Reset boilerplate
  const handleResetBoilerplate = () => {
    if (window.confirm(t.confirmResetCode || t.resetConfirm)) {
      if (currentLanguageOption && currentLanguageOption.monacoLang !== currentExercise.language) {
        setCode(currentLanguageOption.starterCode);
      } else {
        setCode(currentExercise.boilerplateCode);
      }
      clearUserDraft(userKey, currentExercise.id, currentLanguageOption?.id);
    }
  };

  // Run Code (Sample Test Cases)
  const handleRunCode = async () => {
    if (isRunning || isSubmitting) return;
    setIsRunning(true);
    setSubmitNotice(null);

    const activeLang = currentLanguageOption?.monacoLang || currentExercise.language || 'python';

    try {
      let result: ExecutionResult;
      try {
        result = await executeStudentCode(
          currentExercise.id,
          code,
          activeLang,
          undefined,
          currentLang
        );
      } catch (beErr) {
        console.warn('Backend run failed, fallback to mock runner:', beErr);
        result = await runStudentCode(currentExercise, code);
        result.isOfflineEvaluator = true;
      }
      setExecutionResult(result);
    } catch {
      setExecutionResult({
        status: 'error',
        totalTests: currentExercise.sampleTestCases.length,
        passedTests: 0,
        executionTimeMs: 0,
        errorMessage: t.compilerInitError,
        results: [],
      });
    } finally {
      setIsRunning(false);
    }
  };

  // Submit Code (Official Evaluation)
  const handleSubmitCode = async () => {
    if (isRunning || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitNotice(null);

    const activeLang = currentLanguageOption?.monacoLang || currentExercise.language || 'python';

    try {
      let subRecord: SubmissionRecord;
      try {
        subRecord = await submitStudentCodeBackend(
          currentExercise.id,
          code,
          activeLang,
          undefined,
          currentLang
        );
      } catch (beErr) {
        console.warn('Backend submit failed, fallback to mock submit:', beErr);
        subRecord = await submitStudentCode(currentExercise, code, user);
        subRecord.isOfflineEvaluator = true;
      }

      // Refresh submissions list
      try {
        const beSubs = await fetchSubmissionsForExercise(currentExercise.id, currentLang);
        if (beSubs.length > 0) setSubmissions(beSubs);
        else setSubmissions(getSubmissionsForExercise(currentExercise.id, userKey));
      } catch {
        setSubmissions(getSubmissionsForExercise(currentExercise.id, userKey));
      }

      const isAllPassed = subRecord.status === 'passed';
      const resolvedResults =
        subRecord.results !== undefined
          ? subRecord.results
          : currentExercise.sampleTestCases.map((tc, idx) => {
              const passed = isAllPassed || idx < subRecord.passedTests;
              return {
                testCaseId: tc.id,
                input: tc.input,
                expectedOutput: tc.expectedOutput,
                actualOutput: passed
                  ? tc.expectedOutput
                  : currentLang === 'eng'
                  ? 'Output did not match expected result'
                  : 'Kết quả không khớp kỳ vọng',
                passed,
                executionTimeMs: 14 + idx * 5,
              };
            });

      setExecutionResult({
        status: subRecord.status,
        executionTimeMs: subRecord.executionTimeMs,
        passedTests: subRecord.passedTests,
        totalTests: subRecord.totalTests,
        results: resolvedResults,
        errorMessage: subRecord.errorMessage,
        stdout:
          subRecord.stdout ||
          `[SUBMISSION SCORING] ${subRecord.passedTests}/${subRecord.totalTests} test cases passed. Status: ${subRecord.status.toUpperCase()}`,
        isOfflineEvaluator: subRecord.isOfflineEvaluator,
      });

      const finalScore = isAllPassed ? 10 : Math.round((subRecord.passedTests / Math.max(1, subRecord.totalTests)) * 10);
      const studentIdStr = user.studentId ? String(user.studentId) : user.id ? String(user.id) : undefined;
      const cleanStudentName = user.name ? user.name.replace(/\s*\([^)]*\)/g, '').trim() : t.studentDefaultName;
      const submittedAtISO = subRecord.submittedAtISO || new Date().toISOString();

      saveUserSubmission(userKey, {
        id: subRecord.id,
        exerciseId: currentExercise.id,
        exerciseTitle: currentExercise.title,
        category: currentExercise.category,
        submittedAt: subRecord.submittedAt,
        submittedAtISO,
        status: subRecord.status,
        verdict: subRecord.verdict,
        passedTests: subRecord.passedTests,
        totalTests: subRecord.totalTests,
        executionTimeMs: subRecord.executionTimeMs,
        code: code,
        language: currentLanguageOption?.label || currentExercise.language || 'Python 3',
        score: finalScore,
        studentKey: userKey,
        studentName: cleanStudentName,
        studentEmail: user.email,
        studentId: studentIdStr,
        memoryMb: 14.1,
      });

      // Luôn lưu key bài nộp mới nhất của sinh viên cho bài tập này (cả đạt và chưa đạt)
      try {
        localStorage.setItem(
          `ai_mentor_latest_user_submission_${userKey}_${currentExercise.id}`,
          JSON.stringify({
            id: subRecord.id,
            name: cleanStudentName,
            studentId: studentIdStr || userKey,
            studentEmail: user.email,
            studentKey: userKey,
            exerciseId: currentExercise.id,
            exerciseTitle: currentExercise.title,
            score: finalScore,
            executionTimeMs: subRecord.executionTimeMs || 28,
            memoryMb: 14.1,
            language: currentLanguageOption?.label || currentExercise.language || 'Python 3',
            timeAgo: t.justNow,
            submittedAtISO,
            submittedCode: code,
            status: subRecord.status,
            verdict: subRecord.verdict,
            passedTests: subRecord.passedTests,
            totalTests: subRecord.totalTests,
          })
        );
      } catch {
        // ignore
      }

      setSubmissions(getSubmissionsForExercise(currentExercise.id, userKey));

      if (isAllPassed) {
        try {
          markExerciseAsSolved(userKey, currentExercise.id);
        } catch {
          // ignore
        }
        setSubmitNotice({
          passed: true,
          passedTests: subRecord.passedTests,
          totalTests: subRecord.totalTests,
          score: currentExercise.score || 100,
        });
      } else {
        setSubmitNotice({
          passed: false,
          passedTests: subRecord.passedTests,
          totalTests: subRecord.totalTests,
          score: currentExercise.score || 100,
        });
      }
    } catch {
      setExecutionResult({
        status: 'error',
        totalTests: currentExercise.sampleTestCases.length + currentExercise.hiddenTestCaseCount,
        passedTests: 0,
        executionTimeMs: 0,
        errorMessage: t.gradingServerError,
        results: [],
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  // Resizing mouse listeners
  const handleMouseDownVerticalDivider = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingVertical(true);
  };

  const handleMouseDownHorizontalDivider = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingHorizontal(true);
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();

      if (isDraggingVertical) {
        const newLeftWidth = ((e.clientX - rect.left) / rect.width) * 100;
        if (newLeftWidth >= 22 && newLeftWidth <= 68) {
          setLeftWidth(newLeftWidth);
        }
      }

      if (isDraggingHorizontal) {
        const newHeight = ((e.clientY - rect.top) / rect.height) * 100;
        if (newHeight >= 25 && newHeight <= 80) {
          setEditorHeight(newHeight);
        }
      }
    },
    [isDraggingVertical, isDraggingHorizontal]
  );

  const handleMouseUp = useCallback(() => {
    setIsDraggingVertical(false);
    setIsDraggingHorizontal(false);
  }, []);

  useEffect(() => {
    if (isDraggingVertical || isDraggingHorizontal) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = isDraggingHorizontal ? 'row-resize' : 'col-resize';
      document.body.style.userSelect = 'none';
    } else {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDraggingVertical, isDraggingHorizontal, handleMouseMove, handleMouseUp]);

  // Resolve core course trackId and display name for Breadcrumb
  const activeTrackId = useMemo(() => {
    if (selectedCourseId && CORE_COURSES[selectedCourseId]) {
      return selectedCourseId;
    }
    const matched = currentExercise.trackIds?.find((id) => CORE_COURSES[id]);
    if (matched) return matched;

    const lang = (currentExercise.language || '').toLowerCase();
    if (lang === 'c') return 'c';
    if (lang === 'cpp' || lang === 'c++') return 'cpp';
    if (lang === 'java') return 'java';
    if (lang === 'python') return 'python';
    if (lang === 'sql') return 'sql';

    return 'algorithms';
  }, [selectedCourseId, currentExercise]);

  const courseDisplayName = useMemo(() => {
    const course = CORE_COURSES[activeTrackId] || CORE_COURSES.algorithms;
    return currentLang === 'vie' ? course.vie : course.eng;
  }, [activeTrackId, currentLang]);

  const isDark = currentTheme === 'dark';

  const submitNoticeText = submitNotice
    ? submitNotice.passed
      ? t.submitSuccessToast(localizedExercise.title, submitNotice.score)
      : t.submitResultPartial(submitNotice.passedTests, submitNotice.totalTests)
    : null;

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden select-none antialiased ${
        isDark ? 'dark bg-[#0e141e] text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* ================= 1. HACKERRANK 1:1 SITE HEADER (TINH GỌN) ================= */}
      <header
        className={`h-14 border-b px-3 sm:px-5 flex items-center justify-between z-20 shrink-0 transition-colors ${
          isDark
            ? 'bg-[#161b22] border-slate-800 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* LEFT: Logo + Breadcrumbs (AI CODE MENTOR | Prepare > Track > Problem) */}
        <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
          {/* Logo */}
          <div
            onClick={() => onBackToDashboard()}
            className="flex items-center gap-2 cursor-pointer flex-shrink-0"
            title={t.backToPractice}
          >
            <div className="w-8 h-8 rounded bg-[#1BA94C] flex items-center justify-center font-bold text-white shadow-sm flex-shrink-0">
              <span className="font-mono text-lg font-extrabold tracking-tighter">H</span>
            </div>
            <span
              className={`hidden lg:inline text-xs font-bold tracking-tight uppercase font-sans ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              AI Code Mentor
            </span>
          </div>

          <div className={`h-4 w-px hidden sm:block flex-shrink-0 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />

          {/* Clean Breadcrumb Navigation: AI CODE MENTOR | Prepare > [Topic] > [Problem] */}
          <nav
            aria-label="Breadcrumb"
            className={`flex items-center space-x-1.5 text-xs truncate ${
              isDark ? 'text-slate-400' : 'text-slate-600'
            }`}
          >
            <span
              onClick={() => onBackToDashboard()}
              className={`cursor-pointer font-semibold transition-colors ${
                isDark ? 'hover:text-emerald-400' : 'hover:text-emerald-600'
              }`}
            >
              {t.prepare}
            </span>
            <span>&gt;</span>
            <span
              onClick={() => onBackToDashboard(activeTrackId)}
              className={`cursor-pointer font-medium transition-colors truncate max-w-[140px] sm:max-w-[200px] ${
                isDark ? 'hover:text-emerald-400' : 'hover:text-emerald-600'
              }`}
              title={currentLang === 'vie' ? `Xem khóa học: ${courseDisplayName}` : `View course: ${courseDisplayName}`}
            >
              {courseDisplayName}
            </span>
            <span>&gt;</span>
            <span
              className={`font-bold truncate max-w-[160px] sm:max-w-[280px] lg:max-w-[360px] ${
                isDark ? 'text-slate-100' : 'text-slate-950'
              }`}
            >
              {localizedExercise.title}
            </span>
          </nav>
        </div>

        {/* RIGHT: Run Code, Submit Code, Theme Toggle, Fullscreen & Back */}
        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* Run Code Button */}
          <button
            type="button"
            onClick={handleRunCode}
            disabled={isRunning || isSubmitting}
            title={t.runCodeTooltip}
            className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg border text-xs font-semibold transition active:scale-95 disabled:opacity-50 ${
              isDark
                ? 'bg-[#21262d] hover:bg-slate-700 text-slate-200 border-slate-600/80'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            <Play
              className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-400 fill-emerald-400' : 'text-emerald-600 fill-emerald-600'} ${
                isRunning ? 'animate-spin' : ''
              }`}
            />
            <span className="hidden sm:inline">{isRunning ? t.running : t.runCode}</span>
          </button>

          {/* Submit Code Button (HackerRank Green) */}
          <button
            type="button"
            onClick={handleSubmitCode}
            disabled={isRunning || isSubmitting}
            title={t.submitCodeTooltip}
            className="flex items-center space-x-1.5 px-4 py-1.5 rounded-lg bg-[#1BA94C] hover:bg-[#15893d] text-white text-xs font-semibold transition active:scale-95 shadow-sm shadow-emerald-900/40 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{isSubmitting ? t.scoring : t.submitCode}</span>
          </button>

          <div className={`h-5 w-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

          {/* Language Switcher Pill (VIE | ENG) */}
          {onLanguageChange && (
            <div
              role="group"
              aria-label="Language Selector"
              className={`inline-flex items-center p-0.5 rounded-full border text-[11px] font-semibold ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700/80'
                  : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => onLanguageChange('vie')}
                className={`px-2 py-0.5 rounded-full transition-all duration-150 ${
                  currentLang === 'vie'
                    ? 'bg-[#1BA94C] text-white shadow-sm font-bold'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                VIE
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('eng')}
                className={`px-2 py-0.5 rounded-full transition-all duration-150 ${
                  currentLang === 'eng'
                    ? 'bg-[#1BA94C] text-white shadow-sm font-bold'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ENG
              </button>
            </div>
          )}

          {/* Theme Toggle Button */}
          {onThemeToggle && (
            <button
              type="button"
              onClick={onThemeToggle}
              title={isDark ? t.themeToggleToLight : t.themeToggleToDark}
              className={`p-1.5 rounded-lg transition-colors ${
                isDark
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
          )}

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? t.exitFullscreen : t.fullscreen}
            className={`p-1.5 rounded-lg transition-colors ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Back to Dashboard */}
          <button
            type="button"
            onClick={() => onBackToDashboard()}
            title={t.backToDashboard}
            className={`p-1.5 rounded-lg transition-colors ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Submission Notice Banner */}
      {submitNoticeText && (
        <div
          className={`px-4 py-2 border-b text-xs flex items-center justify-between shrink-0 ${
            submitNotice?.passed
              ? isDark
                ? 'bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-900 border-emerald-800 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : isDark
              ? 'bg-amber-950/50 border-amber-800/80 text-amber-300'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center space-x-2">
            <CheckCircle2
              className={`w-4 h-4 ${
                submitNotice?.passed
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-emerald-600'
                  : isDark
                  ? 'text-amber-400'
                  : 'text-amber-600'
              }`}
            />
            <span className="font-medium">{submitNoticeText}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitNotice(null)}
            className={`font-mono text-xs ${
              isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ✕
          </button>
        </div>
      )}

      {/* ================= 2. 2-PANE RESIZABLE WORKSPACE (HACKERRANK 1:1) ================= */}
      <div ref={containerRef} className="flex-1 flex overflow-hidden relative">
        {/* PANE 1: PROBLEM DESCRIPTION (LEFT) */}
        <div
          style={{ width: `${leftWidth}%` }}
          className="h-full shrink-0 flex flex-col overflow-hidden min-w-[280px] max-w-[70%]"
        >
          <ProblemDescription
            exercise={localizedExercise}
            submissions={submissions}
            theme={currentTheme}
            currentLang={currentLang}
            user={user}
          />
        </div>

        {/* VERTICAL DRAGGABLE RESIZER HANDLE (Between Left Problem & Right Editor) */}
        <div
          onMouseDown={handleMouseDownVerticalDivider}
          className={`w-2 hover:w-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-[#1BA94C] dark:hover:bg-[#1BA94C] transition-all cursor-col-resize flex items-center justify-center group z-10 ${
            isDraggingVertical ? 'bg-[#1BA94C]' : ''
          }`}
          title={t.resizerVerticalTooltip}
        >
          <GripVertical className="w-3 h-3 text-slate-400 dark:text-slate-500 group-hover:text-white" />
        </div>

        {/* PANE 2: RIGHT SIDE (CODE EDITOR + CONSOLE DRAWER) */}
        <div className="flex-1 flex flex-col h-full overflow-hidden min-w-[340px]">
          {/* Top: Code Editor */}
          <div style={{ height: `${editorHeight}%` }} className="overflow-hidden">
            <CodeEditor
              code={code}
              onChange={handleCodeChange}
              onRun={handleRunCode}
              exerciseLanguage={currentExercise.language}
              category={currentExercise.category}
              trackIds={currentExercise.trackIds}
              courseId={activeTrackId}
              selectedLanguageId={currentLanguageOption?.id}
              onLanguageChange={handleLanguageChange}
              onResetBoilerplate={handleResetBoilerplate}
              systemTheme={currentTheme}
              onThemeToggle={onThemeToggle}
              currentLang={currentLang}
            />
          </div>

          {/* HORIZONTAL DRAGGABLE RESIZER HANDLE */}
          <div
            onMouseDown={handleMouseDownHorizontalDivider}
            className={`h-2 hover:h-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-[#1BA94C] dark:hover:bg-[#1BA94C] transition-all cursor-row-resize flex items-center justify-center group z-10 ${
              isDraggingHorizontal ? 'bg-[#1BA94C]' : ''
            }`}
            title={t.resizerHorizontalTooltip}
          >
            <GripHorizontal className="w-3 h-3 text-slate-400 dark:text-slate-500 group-hover:text-white" />
          </div>

          {/* Bottom: Terminal & Test Cases Drawer */}
          <div style={{ height: `${100 - editorHeight}%` }} className="overflow-hidden min-h-[160px]">
            <TerminalPanel
              result={executionResult}
              isRunning={isRunning}
              theme={currentTheme}
              currentLang={currentLang}
            />
          </div>
        </div>
      </div>

      {/* ================= 3. FLOATING AI MENTOR CHAT BUBBLE ================= */}
      <FloatingAIMentorChat
        exerciseTitle={localizedExercise.title}
        category={localizedExercise.category}
        codeContext={code}
        errorContext={
          executionResult?.status === 'error'
            ? executionResult.errorMessage
            : undefined
        }
        theme={currentTheme}
        currentLang={currentLang}
      />
    </div>
  );
};
