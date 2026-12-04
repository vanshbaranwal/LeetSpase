import { useEffect, useMemo, useRef, useState } from "react";
import { useAuthStore } from "../store/useAuthStore";
import { Link } from "react-router-dom";
import { Check, ChevronDown, LockKeyhole, LogIn, PencilIcon, Search, TrashIcon, UserPlus, X } from "lucide-react";
import { useActions } from "../store/useAction";
import AddToPlaylistModal from "./AddToPlaylist";
import CreatePlaylistModal from "./CreatePlaylistModal";
import { usePlaylistStore } from "../store/usePlaylistStore";


const ProblemsTable = ({
  problems,
  numberingProblems = problems,
  searchQuery = "",
  onSearchChange,
  selectedTag = "ALL",
  title = "Problems",
  showSaveToPlaylist = true,
  emptyMessage = "No problems found.",
}) => {
  const { authUser } = useAuthStore();
  const isAdmin = authUser?.role === "ADMIN";
  const showActions = isAdmin || showSaveToPlaylist;
  const { onDeleteProblem, isDeletingProblem } = useActions();
  const { createPlaylist } = usePlaylistStore();
  const [difficulty, setDifficulty] = useState("ALL");
  const [isDifficultyOpen, setIsDifficultyOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAddToPlaylistModalOpen, setIsAddToPlaylistModalOpen] = useState(false);
  const [isAuthPromptOpen, setIsAuthPromptOpen] = useState(false);
  const [authPromptAction, setAuthPromptAction] = useState("solve");
  const authPromptRef = useRef(null);
  const authPromptTriggerRef = useRef(null);
  const [selectedProblemId, setSelectedProblemId] = useState(null);
  const [problemPendingDeletion, setProblemPendingDeletion] = useState(null);
  const difficultyMenuRef = useRef(null);

  useEffect(() => {
    if (isAuthPromptOpen && !authPromptRef.current?.open) {
      authPromptRef.current?.showModal();
    }
  }, [isAuthPromptOpen]);

  const openAuthPrompt = (action, trigger) => {
    authPromptTriggerRef.current = trigger;
    setAuthPromptAction(action);
    setIsAuthPromptOpen(true);
  };

  const closeAuthPrompt = () => authPromptRef.current?.close();

  const handleAuthPromptClose = () => {
    setIsAuthPromptOpen(false);
    authPromptTriggerRef.current?.focus();
  };

  const authPromptCopy = {
    solve: {
      title: "Sign in to solve this problem",
      description: "Browse problems freely. Sign in to open the editor and save your progress.",
    },
    save: {
      title: "Sign in to save this problem",
      description: "Sign in or create an account to add this problem to a playlist.",
    },
    create: {
      title: "Sign in to create a playlist",
      description: "Sign in or create an account to organize problems in your own playlists.",
    },
  }[authPromptAction];

  // Define allowed difficulties
  const difficulties = ["EASY", "MEDIUM", "HARD"];
  const difficultyOptions = ["ALL", ...difficulties];

  useEffect(() => {
    const closeDifficultyMenu = (event) => {
      if (!difficultyMenuRef.current?.contains(event.target)) {
        setIsDifficultyOpen(false);
      }
    };

    const closeDifficultyMenuOnEscape = (event) => {
      if (event.key === "Escape") setIsDifficultyOpen(false);
    };

    document.addEventListener("mousedown", closeDifficultyMenu);
    document.addEventListener("keydown", closeDifficultyMenuOnEscape);

    return () => {
      document.removeEventListener("mousedown", closeDifficultyMenu);
      document.removeEventListener("keydown", closeDifficultyMenuOnEscape);
    };
  }, []);

  const sortedProblems = useMemo(() => {
    return [...(problems || [])].sort((firstProblem, secondProblem) =>
      firstProblem.title.localeCompare(secondProblem.title, undefined, {
        sensitivity: "base",
        numeric: true,
      })
    );
  }, [problems]);

  const problemNumberById = useMemo(() => {
    const sortedNumberingProblems = [...(numberingProblems || [])].sort(
      (firstProblem, secondProblem) =>
        firstProblem.title.localeCompare(secondProblem.title, undefined, {
          sensitivity: "base",
          numeric: true,
        })
    );

    return new Map(
      sortedNumberingProblems.map((problem, index) => [problem.id, index + 1])
    );
  }, [numberingProblems]);

  // Filter problems based on search, difficulty, and tags
  const filteredProblems = useMemo(() => {
    return sortedProblems
      .filter((problem) =>
        problem.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
      .filter((problem) =>
        difficulty === "ALL" ? true : problem.difficulty === difficulty
      )
      .filter((problem) =>
        selectedTag === "ALL"
          ? true
          : problem.tags?.some(
              (tag) => tag.toLowerCase() === selectedTag.toLowerCase()
            )
      );
  }, [sortedProblems, searchQuery, difficulty, selectedTag]);

  const handleDelete = (problem) => {
    setProblemPendingDeletion(problem);
  };

  const confirmDelete = async () => {
    const wasDeleted = await onDeleteProblem(problemPendingDeletion.id);

    if (wasDeleted) setProblemPendingDeletion(null);
  };

  const handleCreatePlaylist = async (data) => {
    await createPlaylist(data);
  };

  const handleAddToPlaylist = (problemId, trigger) => {
    if (!authUser) {
      openAuthPrompt("save", trigger);
      return;
    }

    setSelectedProblemId(problemId);
    setIsAddToPlaylistModalOpen(true);
  };

  const handleCreatePlaylistClick = (event) => {
    if (!authUser) {
      openAuthPrompt("create", event.currentTarget);
      return;
    }

    setIsCreateModalOpen(true);
  };

  return (
    <div className="w-full">
      {/* Header */}
      <div className="mb-6">
        <div>
          <h2 className="text-2xl font-bold">{title}</h2>
          <p className="mt-1 text-xs text-white/35">{filteredProblems.length} problems</p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="grid w-full min-w-0 grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-2 sm:flex sm:w-auto sm:items-center sm:gap-3">
          <div ref={difficultyMenuRef} className="relative w-full sm:w-44 sm:shrink-0">
            <button
              type="button"
              onClick={() => setIsDifficultyOpen((isOpen) => !isOpen)}
              aria-haspopup="listbox"
              aria-expanded={isDifficultyOpen}
              className="flex h-10 w-full items-center gap-2 rounded-full border border-white/10 bg-base-200 px-3 text-sm font-medium text-white/75 outline-none transition-colors hover:border-white/20 hover:text-white focus:border-white/10 focus:outline-none sm:px-4"
            >
              <span className="flex-1 text-left">Difficulty</span>
              <ChevronDown className={`h-4 w-4 text-white/45 transition-transform ${isDifficultyOpen ? "rotate-180" : ""}`} />
            </button>

            {isDifficultyOpen && (
              <div
                role="listbox"
                aria-label="Filter problems by difficulty"
                className="absolute left-0 top-[calc(100%+0.55rem)] z-40 w-48 overflow-hidden rounded-2xl border border-white/10 bg-[#1b2029] p-2 shadow-2xl shadow-black/60"
              >
                {difficultyOptions.map((option) => {
                  const isSelected = difficulty === option;
                  const label = option === "ALL"
                    ? "All"
                    : option.charAt(0) + option.slice(1).toLowerCase();
                  const optionColor = option === "EASY"
                    ? "text-emerald-400"
                    : option === "MEDIUM"
                      ? "text-orange-400"
                      : option === "HARD"
                        ? "text-red-400"
                        : "text-white/55";

                  return (
                    <button
                      key={option}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setDifficulty(option);
                        setIsDifficultyOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition-colors ${optionColor} ${
                        isSelected
                          ? "bg-white/[0.08]"
                          : "hover:bg-white/[0.05]"
                      }`}
                    >
                      <span className={`grid h-5 w-5 place-items-center rounded border ${
                        isSelected
                          ? "border-white/70 bg-white text-black"
                          : "border-white/20 bg-transparent"
                      }`}>
                        {isSelected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label className="flex h-10 w-full min-w-0 items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.07] px-3.5 focus-within:border-[#3b82f6]/65 focus-within:bg-white/[0.09] focus-within:ring-1 focus-within:ring-[#3b82f6]/25 sm:w-56">
            <Search className="h-4 w-4 shrink-0 text-white/45" />
            <input
              type="search"
              value={searchQuery}
              onChange={onSearchChange}
              placeholder="Search problems"
              aria-label="Search problems by name"
              className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none focus-visible:outline-none! placeholder:text-white/30"
            />
          </label>
        </div>
        <button
          type="button"
          className="inline-flex h-10 w-full items-center justify-center rounded-full border border-[#3b82f6] bg-[#3b82f6] px-5 text-sm font-semibold text-black shadow-sm shadow-black/30 transition-all hover:-translate-y-0.5 hover:border-[#93c5fd] hover:bg-[#93c5fd] active:translate-y-0 sm:w-auto"
          onClick={handleCreatePlaylistClick}
        >
          Create Playlist
        </button>
      </div>

      {/* Table */}
      <div className="problem-records overflow-x-auto rounded-xl shadow-md">
        <table role="table" className="table table-zebra table-lg bg-base-200 text-base-content">
          <thead role="rowgroup" className="bg-base-300 text-center">
            <tr>
              <th>#</th>
              <th>Solved</th>
              <th>Title</th>
              <th>Tags</th>
              <th>Difficulty</th>
              {showActions && <th>Actions</th>}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {filteredProblems.length > 0 ? (
              filteredProblems.map((problem) => {
                const isSolved = problem.solvedBy?.some(
                  (user) => user.userId === authUser?.id
                ) ?? false;
                return (
                  <tr role="row" key={problem.id}>
                    <td role="cell" className="text-center font-mono text-sm text-white/45">
                      {problemNumberById.get(problem.id) ?? "—"}
                    </td>
                    <td role="cell" className="text-center">
                      <input
                        type="checkbox"
                        checked={isSolved}
                        readOnly
                        aria-label={isSolved ? "Solved" : "Unsolved"}
                        className="checkbox checkbox-sm"
                      />
                    </td>
                    <td role="cell" className="text-center">
                      {authUser ? (
                        <Link to={`/problem/${problem.id}`} className="group inline-flex items-center justify-center gap-2.5 font-semibold no-underline transition-colors hover:text-white/65 hover:no-underline">
                          <span className="no-underline">{problem.title}</span>
                          {problem.isDemo && (
                            <span className="inline-flex h-5 items-center rounded-full border border-sky-400/20 bg-sky-400/[0.08] px-2 text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-sky-300 no-underline transition-colors group-hover:border-sky-400/30 group-hover:bg-sky-400/10">
                              Demo
                            </span>
                          )}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={(event) => openAuthPrompt("solve", event.currentTarget)}
                          className="group inline-flex items-center justify-center gap-2.5 font-semibold text-white no-underline transition-colors hover:text-white/65 hover:no-underline"
                        >
                          <LockKeyhole className="h-4 w-4 text-white/40" aria-hidden="true" />
                          <span>{problem.title}</span>
                          {problem.isDemo && (
                            <span className="inline-flex h-5 items-center rounded-full border border-sky-400/20 bg-sky-400/[0.08] px-2 text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-sky-300 no-underline transition-colors group-hover:border-sky-400/30 group-hover:bg-sky-400/10">
                              Demo
                            </span>
                          )}
                        </button>
                      )}
                    </td>
                    <td role="cell" className="text-center">
                      <div className="flex flex-wrap justify-center gap-x-2 gap-y-1">
                        {(problem.tags || []).map((tag, idx) => (
                          <span
                            key={idx}
                            className="text-xs font-semibold text-white/55 after:ml-2 after:text-white/15 after:content-['•'] last:after:hidden"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td role="cell" className="text-center">
                      <span
                        className={`text-xs font-semibold ${
                          problem.difficulty === "EASY"
                            ? "text-emerald-400"
                            : problem.difficulty === "MEDIUM"
                            ? "text-orange-400"
                            : "text-red-400"
                        }`}
                      >
                        {problem.difficulty}
                      </span>
                    </td>
                    {showActions && (
                      <td role="cell" className="text-center">
                        <div className="flex flex-col items-center justify-center gap-2 md:flex-row">
                          {isAdmin && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleDelete(problem)}
                                title="Delete problem"
                                aria-label={`Delete ${problem.title}`}
                                className="grid h-10 w-10 place-items-center rounded-lg border border-red-400/25 bg-red-500/15 text-red-400 shadow-sm shadow-red-950/20 transition-all duration-200 hover:border-red-400/45 hover:bg-red-500/25 hover:text-red-300"
                              >
                                <TrashIcon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                              </button>
                              <button
                                type="button"
                                disabled
                                title="Problem editing is not available yet"
                                aria-label="Edit problem unavailable"
                                className="grid h-10 w-10 cursor-not-allowed place-items-center rounded-lg border border-amber-400/25 bg-amber-400/15 text-amber-300 opacity-65 shadow-sm shadow-amber-950/20"
                              >
                                <PencilIcon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                              </button>
                            </div>
                          )}
                          {showSaveToPlaylist && (
                            <button
                              type="button"
                              className="btn btn-sm rounded-full border border-white/10 bg-[#13161d] text-[#FFFFFF] hover:border-white/20 hover:bg-[#13161d] hover:text-[#FFFFFF]"
                              onClick={(event) => handleAddToPlaylist(problem.id, event.currentTarget)}
                            >
                              <span>Save to Playlist</span>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            ) : (
              <tr role="row">
                <td role="cell" colSpan={showActions ? 6 : 5} className="text-center py-6 text-gray-500">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modals */}
      {problemPendingDeletion && (
        <div
          className="fixed inset-0 z-[110] grid place-items-center bg-black/75 px-4 backdrop-blur-sm"
          role="presentation"
          onClick={() => !isDeletingProblem && setProblemPendingDeletion(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-problem-title"
            className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#13161d] p-7 text-left shadow-2xl shadow-black sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setProblemPendingDeletion(null)}
              disabled={isDeletingProblem}
              aria-label="Close delete confirmation"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border border-white/10 text-white/45 transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-400/70">
              Delete problem
            </p>
            <h3 id="delete-problem-title" className="mt-4 pr-10 text-2xl font-semibold tracking-[-0.03em] text-white">
              Are you sure you want to delete the problem?
            </h3>
            <p className="mt-3 text-sm leading-6 text-white/50">
              <span className="font-semibold text-white/75">{problemPendingDeletion.title}</span> and its related data will be permanently removed. This action cannot be undone.
            </p>

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setProblemPendingDeletion(null)}
                disabled={isDeletingProblem}
                className="h-10 rounded-full border border-white/10 px-5 text-sm font-semibold text-white/65 transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeletingProblem}
                className="h-10 rounded-full bg-red-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeletingProblem ? "Deleting..." : "Delete problem"}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAuthPromptOpen && (
        <dialog
          ref={authPromptRef}
          aria-labelledby="auth-required-title"
          aria-describedby="auth-required-description"
          onClose={handleAuthPromptClose}
          className="fixed inset-0 z-[100] m-0 h-dvh max-h-none w-full max-w-none border-0 bg-transparent p-4 text-white backdrop:bg-black/75 backdrop:backdrop-blur-sm"
        >
          <div
            className="grid h-full place-items-center"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeAuthPrompt();
            }}
          >
            <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#13161d] p-7 shadow-2xl shadow-black sm:p-8">
              <button
                type="button"
                onClick={closeAuthPrompt}
                aria-label="Close sign-in prompt"
                className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-lg border border-red-500/35 bg-red-500/10 text-red-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
              >
                <X className="h-5 w-5" />
              </button>

              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/35">Account required</p>
              <h3 id="auth-required-title" className="mt-4 pr-10 text-2xl font-semibold tracking-[-0.03em] text-white">
                {authPromptCopy.title}
              </h3>
              <p id="auth-required-description" className="mt-3 text-sm leading-6 text-white/50">
                {authPromptCopy.description}
              </p>

              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                <Link to="/login" className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-4 py-3 text-sm font-semibold text-black transition-colors hover:bg-[#93c5fd]">
                  <LogIn className="h-4 w-4" /> Log in
                </Link>
                <Link to="/signup" className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-3 text-sm font-semibold text-white transition-colors hover:border-white/30 hover:bg-white/[0.05]">
                  <UserPlus className="h-4 w-4" /> Sign up
                </Link>
              </div>
            </div>
          </div>
        </dialog>
      )}

      {authUser && (
        <>
          <CreatePlaylistModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
            onSubmit={handleCreatePlaylist}
          />
          <AddToPlaylistModal
            isOpen={showSaveToPlaylist && isAddToPlaylistModalOpen}
            onClose={() => setIsAddToPlaylistModalOpen(false)}
            problemId={selectedProblemId}
          />
        </>
      )}
    </div>
  );
};

export default ProblemsTable;
