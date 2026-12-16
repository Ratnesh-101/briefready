export type TourSnapshotFields = {
  showSavedAnalysis: boolean;
  editedRequestFromHome: boolean;
  activeChatId: string | null;
  demoResultActive?: boolean;
};

export type TourVisibilityState<TSnap extends TourSnapshotFields> = {
  demoOpen: boolean;
  demoStepIndex: number;
  showSavedAnalysis: boolean;
  editedRequestFromHome: boolean;
  activeChatId: string | null;
  demoResultActive: boolean;
  preTourSnapshot: TSnap | null;
};

/**
 * Starts the guided tour while isolating `activeChatId` so finishing or
 * skipping the tour never overwrites the pre-tour saved chat.
 */
export function startDemoTourState<TSnap extends TourSnapshotFields>(
  snapshot: TSnap,
): TourVisibilityState<TSnap> {
  return {
    demoOpen: true,
    demoStepIndex: 0,
    showSavedAnalysis: false,
    editedRequestFromHome: snapshot.editedRequestFromHome,
    activeChatId: null,
    demoResultActive: true,
    preTourSnapshot: snapshot,
  };
}

/**
 * Steps 3-8 (0-based indices 2..7) inspect the analysis summary, points,
 * questions, reply, and v2 brief in the results workspace.
 */
export function shouldShowResultsInTourStep(stepIndex: number): boolean {
  return stepIndex >= 2;
}

/**
 * Completes the guided tour, leaving the demo results visible without
 * restoring the pre-tour `activeChatId` or persisting the demo as a saved chat.
 */
export function finishDemoTourState<TSnap extends TourSnapshotFields>(
  _currentActiveChatId: string | null,
  currentEditedRequestFromHome: boolean,
): TourVisibilityState<TSnap> {
  return {
    demoOpen: false,
    demoStepIndex: 0,
    showSavedAnalysis: true,
    editedRequestFromHome: currentEditedRequestFromHome,
    activeChatId: null,
    demoResultActive: true,
    preTourSnapshot: null,
  };
}

/**
 * Skips the guided tour and restores the pre-tour view flags and `activeChatId`.
 */
export function skipDemoTourState<TSnap extends TourSnapshotFields>(
  snapshot: TSnap | null,
): TourVisibilityState<TSnap> {
  return {
    demoOpen: false,
    demoStepIndex: 0,
    showSavedAnalysis: snapshot?.showSavedAnalysis ?? false,
    editedRequestFromHome: snapshot?.editedRequestFromHome ?? false,
    activeChatId: snapshot?.activeChatId ?? null,
    demoResultActive: snapshot?.demoResultActive ?? false,
    preTourSnapshot: null,
  };
}

/**
 * Assigns a new saved chat id only when re-analysis succeeded; cancelling or
 * failing keeps the current chat id intact.
 */
export function computeReanalysisChatId(
  currentChatId: string | null,
  ran: boolean,
  createId: () => string = () =>
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`,
): string | null {
  return ran ? createId() : currentChatId;
}
