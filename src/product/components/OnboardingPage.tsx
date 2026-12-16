/** Step-by-step learner onboarding: one question per screen, sized for phones first. */
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lock, MapPin, Sparkles } from 'lucide-react';
import { CefrLevel, LearnerProfile, Persona } from '../types';
import { CEFR_LEVEL_OPTIONS, TUTORS } from '../data/personas';
import { UserBadge } from './UserBadge';
import { ConsentCheckbox } from '../../platform/components/ConsentCheckbox';
import { LegalLinks } from '../../platform/components/LegalLinks';
import { PersonaProfileModal } from './PersonaProfileModal';
import { BRAND } from '../../config/brand';
import { TERMS_VERSION } from '../../config/legal';
import type { Consent, Tier } from '../../platform/server/accountStore';
import { submitConsent } from '../../platform/client/me';
import { GOAL_OPTIONS, HabitGoalSelector } from './HabitGoalSelector';
import type { HabitGoal } from '../server/habitStore';

export type TutorSelectOutcome =
  | { action: 'select'; tutorId: string }
  | { action: 'see-plans'; tutorId: string }
  | { action: 'noop' };

/**
 * Decide what happens when the learner selects a tutor card.
 *
 * Args:
 *   tutor: Tutor card tapped.
 *   tier: Current account tier.
 *   canUpgrade: Whether billing / plans screen is available.
 *
 * Returns:
 *   Whether to select the tutor, open plans for it, or ignore the tap.
 */
export function resolveTutorSelection(
  tutor: Pick<Persona, 'id' | 'isPremium'>,
  tier: Tier,
  canUpgrade: boolean
): TutorSelectOutcome {
  if (!tutor.isPremium || tier === 'premium') {
    return { action: 'select', tutorId: tutor.id };
  }
  if (!canUpgrade) {
    return { action: 'noop' };
  }
  return { action: 'see-plans', tutorId: tutor.id };
}

/** Onboarding screens in the order the learner sees them; `start` holds consent and the CTA. */
export const ONBOARDING_STEPS = ['name', 'level', 'tutor', 'goal', 'start'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/**
 * Pick the screen onboarding opens on.
 *
 * A learner editing an existing profile lands on the summary, where each answer
 * has its own Edit button, instead of walking through every screen again.
 *
 * Args:
 *   hasProfile: Whether the learner already finished onboarding once.
 *
 * Returns:
 *   The first step to show.
 */
export function initialOnboardingStep(hasProfile: boolean): OnboardingStep {
  return hasProfile ? 'start' : 'name';
}

/**
 * Work out the step after `step` when the learner taps Continue.
 *
 * Args:
 *   step: Current step.
 *   returnToSummary: Whether the learner came here from the summary's Edit button.
 *
 * Returns:
 *   The next step, or null on the last step (the caller submits instead).
 */
export function nextOnboardingStep(
  step: OnboardingStep,
  returnToSummary: boolean
): OnboardingStep | null {
  if (step === 'start') return null;
  if (returnToSummary) return 'start';
  return ONBOARDING_STEPS[ONBOARDING_STEPS.indexOf(step) + 1];
}

/**
 * Work out the step before `step` for the Back button.
 *
 * Args:
 *   step: Current step.
 *
 * Returns:
 *   The previous step, or null on the first one.
 */
export function previousOnboardingStep(step: OnboardingStep): OnboardingStep | null {
  const index = ONBOARDING_STEPS.indexOf(step);
  return index > 0 ? ONBOARDING_STEPS[index - 1] : null;
}

/** The app's back stack, so the system back button steps back through onboarding. */
export interface StepHistory {
  /** Add an entry; `onPop` runs when the system back button removes it. */
  push: (id: string, onPop: () => void) => void;
  /** Remove an entry without running its `onPop`. */
  close: (id: string) => void;
  /** Go back one entry, as the system back button would; false when there is none. */
  back: () => boolean;
}

/**
 * Work out where Back leads from the current step.
 *
 * A step opened from the summary goes back to it; otherwise Back walks the
 * steps in order. Editing a profile opens on the summary, so Back there
 * leaves onboarding instead.
 *
 * Args:
 *   step: Current step.
 *   returnToSummary: Whether the summary's Edit button opened this step.
 *   isEditingProfile: Whether the learner already has a profile.
 *
 * Returns:
 *   The step Back shows, or null when Back should leave onboarding.
 */
export function onboardingBackTarget(
  step: OnboardingStep,
  returnToSummary: boolean,
  isEditingProfile: boolean
): OnboardingStep | null {
  if (returnToSummary) return 'start';
  if (isEditingProfile && step === 'start') return null;
  return previousOnboardingStep(step);
}

const BACK_ENTRY_ID = 'onboarding-step';

/** Unfinished onboarding answers, kept by the app while the learner is on another screen. */
export interface OnboardingDraft {
  name: string;
  level: CefrLevel;
  habitGoal: HabitGoal;
  step: OnboardingStep;
}

export interface OnboardingPageProps {
  initialProfile?: LearnerProfile | null;
  initialTutorId?: string;
  initialConsentAccepted?: boolean;
  initialHabitGoal?: HabitGoal;
  /** Screen to open on; defaults to the summary when editing, else the name. */
  initialStep?: OnboardingStep;
  /** Answers from an earlier visit, e.g. before a premium tutor sent the learner to sign in. */
  draft?: OnboardingDraft | null;
  /** Called whenever the answers or the step change, so the app can keep them. */
  onDraftChange?: (draft: OnboardingDraft) => void;
  tier?: Tier;
  canUpgrade?: boolean;
  onSeePlans?: (tutorId: string) => void;
  tutors?: readonly Persona[];
  /** App back stack; without it Back only moves between steps inside the page. */
  stepHistory?: StepHistory;
  onComplete: (profile: LearnerProfile, consent?: Consent, habitGoal?: HabitGoal) => void;
  onLogin?: () => void;
}

const STEP_HEADING_ID = 'onboarding-step-heading';

export const OnboardingPage: React.FC<OnboardingPageProps> = ({
  initialProfile,
  initialTutorId,
  initialConsentAccepted = false,
  initialHabitGoal = 10,
  initialStep,
  draft,
  onDraftChange,
  tier = 'free',
  canUpgrade = false,
  onSeePlans,
  tutors = TUTORS,
  stepHistory,
  onComplete,
  onLogin
}) => {
  const [step, setStep] = useState<OnboardingStep>(
    initialStep ?? (initialProfile ? initialOnboardingStep(true) : (draft?.step ?? initialOnboardingStep(false)))
  );
  // Set when an Edit button on the summary opened this step, so Continue goes back there
  const [returnToSummary, setReturnToSummary] = useState<boolean>(false);
  const [name, setName] = useState<string>(initialProfile?.name ?? draft?.name ?? '');
  const [level, setLevel] = useState<CefrLevel>(initialProfile?.level ?? draft?.level ?? 'A2');
  const [habitGoal, setHabitGoal] = useState<HabitGoal>(
    initialProfile ? initialHabitGoal : (draft?.habitGoal ?? initialHabitGoal)
  );
  const [selectedTutorId, setSelectedTutorId] = useState<string>(
    initialTutorId ?? initialProfile?.personaId ?? tutors[0].id
  );
  const [profileModalTutor, setProfileModalTutor] = useState<Persona | null>(null);
  const [hasConsented, setHasConsented] = useState<boolean>(initialConsentAccepted);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const scrollRef = useRef<HTMLElement | null>(null);
  const isFirstRender = useRef<boolean>(true);
  const backTarget = onboardingBackTarget(step, returnToSummary, Boolean(initialProfile));
  // At most one back-stack entry at a time: the system back button pops it, the
  // step changes, and the effect below adds a new one if Back can go further.
  // One entry means leaving onboarding never has to undo several history steps.
  const backEntryOpen = useRef<boolean>(false);
  const backTargetRef = useRef<OnboardingStep | null>(backTarget);
  backTargetRef.current = backTarget;

  const closeBackEntry = () => {
    if (!backEntryOpen.current) return;
    backEntryOpen.current = false;
    stepHistory?.close(BACK_ENTRY_ID);
  };

  useEffect(() => {
    if (!stepHistory) return;
    if (backTarget && !backEntryOpen.current) {
      backEntryOpen.current = true;
      stepHistory.push(BACK_ENTRY_ID, () => {
        backEntryOpen.current = false;
        const target = backTargetRef.current;
        if (target) {
          setReturnToSummary(false);
          setStep(target);
        }
      });
    } else if (!backTarget) {
      closeBackEntry();
    }
  }, [step, backTarget, stepHistory]);

  // Leaving onboarding any other way must not leave its entry on the back stack
  useEffect(() => () => closeBackEntry(), []);

  useEffect(() => {
    if (initialTutorId) setSelectedTutorId(initialTutorId);
  }, [initialTutorId]);

  useEffect(() => {
    onDraftChange?.({ name, level, habitGoal, step });
  }, [name, level, habitGoal, step, onDraftChange]);

  // On every step change after the first: scroll to the top and move focus to the
  // new heading so screen readers announce it (the name step focuses its input).
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    scrollRef.current?.scrollTo({ top: 0 });
    if (step !== 'name') headingRef.current?.focus();
  }, [step]);

  const trimmedName = name.trim();
  const learnerInitial = (trimmedName.charAt(0) || '?').toUpperCase();
  const fallbackTutor: Persona = tutors.find((t) => !t.isPremium) ?? tutors[0];
  const candidateTutor = tutors.find((t) => t.id === selectedTutorId);
  const selectedTutor: Persona =
    candidateTutor && (!candidateTutor.isPremium || tier === 'premium')
      ? candidateTutor
      : fallbackTutor;
  const selectedLevel = CEFR_LEVEL_OPTIONS.find((o) => o.level === level);
  const selectedGoal = GOAL_OPTIONS.find((o) => o.value === habitGoal);

  const stepIndex = ONBOARDING_STEPS.indexOf(step);
  const isLastStep = step === 'start';
  // On the summary an empty name does not disable the button: submitting sends the learner to fix it
  const canContinue = isLastStep
    ? hasConsented && !isSubmitting
    : step !== 'name' || Boolean(trimmedName);

  const goToStep = (target: OnboardingStep, fromSummary = false) => {
    setReturnToSummary(fromSummary);
    setStep(target);
  };

  // With an app back stack this goes through history, so it matches the system
  // back button (and leaves onboarding when there is no step to go back to).
  const handleBack = () => {
    if (stepHistory) {
      stepHistory.back();
    } else if (backTarget) {
      goToStep(backTarget);
    }
  };

  const handleTutorSelect = (tutor: Persona) => {
    const outcome = resolveTutorSelection(tutor, tier, canUpgrade);
    if (outcome.action === 'select') {
      setSelectedTutorId(outcome.tutorId);
    } else if (outcome.action === 'see-plans') {
      closeBackEntry();
      onSeePlans?.(outcome.tutorId);
    }
  };

  const finish = async () => {
    let savedConsent: Consent | undefined;
    if (!initialConsentAccepted) {
      setIsSubmitting(true);
      setConsentError(null);
      const consent = await submitConsent(TERMS_VERSION);
      setIsSubmitting(false);
      if (!consent) {
        setConsentError('Could not save your confirmation. Please try again.');
        return;
      }
      savedConsent = consent;
    }

    closeBackEntry();
    onComplete(
      { name: trimmedName, level, personaId: selectedTutor.id },
      savedConsent,
      habitGoal
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canContinue) return;
    if (isLastStep && !trimmedName) {
      goToStep('name', true);
      return;
    }
    const next = nextOnboardingStep(step, returnToSummary);
    if (next) {
      goToStep(next);
    } else {
      void finish();
    }
  };

  const headingProps = {
    id: STEP_HEADING_ID,
    ref: headingRef,
    tabIndex: -1,
    className: 'font-display text-[28px] sm:text-4xl leading-tight font-semibold text-ink tracking-tight focus:outline-none'
  };

  const aiDisclosure = (
    <p className="text-sm text-ink-soft">
      {selectedTutor.name} is an AI character.{' '}
      {selectedTutor.voiceGender === 'female' ? 'Her' : 'His'} replies can contain mistakes.
    </p>
  );

  return (
    <div className="h-dvh w-full bg-canvas text-ink flex flex-col">
      <header className="shrink-0 border-b border-line bg-canvas pt-[env(safe-area-inset-top)]">
        <div className="h-14 grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 sm:px-6">
          <div className="flex items-center">
            {backTarget || (stepHistory && stepIndex > 0) ? (
              <button
                type="button"
                onClick={handleBack}
                disabled={isSubmitting}
                aria-label="Back"
                className="w-11 h-11 rounded-full flex items-center justify-center text-ink hover:bg-surface transition-colors disabled:opacity-50"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="pl-3 font-display text-2xl leading-none font-semibold tracking-tight text-cobalt">
                {BRAND.shortName}
              </span>
            )}
          </div>
          <span className="text-xs font-medium text-ink-muted font-mono-data">
            Step {stepIndex + 1} of {ONBOARDING_STEPS.length}
          </span>
          <div className="flex items-center justify-end">
            {onLogin && step === 'name' && (
              <button
                type="button"
                onClick={onLogin}
                className="min-h-11 text-sm font-semibold text-cobalt hover:underline px-3 rounded-lg hover:bg-cobalt-tint transition-colors"
              >
                <span className="hidden sm:inline">Already have an account? </span>Log in
              </button>
            )}
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="Onboarding progress"
          aria-valuemin={1}
          aria-valuemax={ONBOARDING_STEPS.length}
          aria-valuenow={stepIndex + 1}
          className="h-1 bg-line"
        >
          <div
            className="h-full bg-cobalt transition-[width] duration-300"
            style={{ width: `${((stepIndex + 1) / ONBOARDING_STEPS.length) * 100}%` }}
          />
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        aria-labelledby={STEP_HEADING_ID}
        className="flex-1 min-h-0 flex flex-col"
      >
        <main ref={scrollRef} className="flex-1 overflow-y-auto px-5 sm:px-6 pt-8 pb-6">
          <div className="max-w-xl mx-auto space-y-6">
            {step === 'name' && (
              <>
                <div className="space-y-3">
                  <p lang="it" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cobalt-tint text-cobalt text-xs font-semibold tracking-[0.06em] uppercase">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Benvenuto
                  </p>
                  <h1 {...headingProps}>
                    <span lang="it">Come ti chiami?</span>
                  </h1>
                  <p className="text-base text-ink-muted">
                    What is your name? Your tutor will use it in conversation.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label htmlFor="learner-name-input" className="sr-only">
                    Your name
                  </label>
                  <input
                    id="learner-name-input"
                    type="text"
                    required
                    maxLength={40}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your first name"
                    autoComplete="given-name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                    autoFocus
                    className="flex-1 min-w-0 h-14 px-4 rounded-2xl bg-surface border-[1.5px] border-line text-lg text-ink placeholder:text-ink/40 focus:outline-none focus:border-cobalt transition-colors"
                  />
                  <UserBadge initial={learnerInitial} />
                </div>
              </>
            )}

            {step === 'level' && (
              <>
                <div className="space-y-2">
                  <h1 {...headingProps}>Pick your Italian level</h1>
                  <p className="text-base text-ink-muted">
                    Your tutor adapts vocabulary, idioms and sentence length to it. You can change it later.
                  </p>
                </div>
                <div role="radiogroup" aria-labelledby={STEP_HEADING_ID} className="space-y-2.5">
                  {CEFR_LEVEL_OPTIONS.map((option) => {
                    const isSelected = level === option.level;
                    return (
                      <button
                        key={option.level}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setLevel(option.level)}
                        className={`w-full text-left p-4 rounded-[20px] border-[1.5px] transition-all flex items-start gap-3 ${
                          isSelected
                            ? 'bg-cobalt-tint border-cobalt shadow-soft'
                            : 'bg-surface border-line hover:border-cobalt/40'
                        }`}
                      >
                        <span
                          className={`mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-semibold font-mono-data shrink-0 ${
                            isSelected ? 'bg-cobalt text-canvas' : 'bg-canvas border border-line text-ink'
                          }`}
                        >
                          {option.level}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block font-display text-base font-semibold text-ink">
                            {option.title}
                          </span>
                          <span className="block text-xs leading-relaxed text-ink-soft mt-0.5">
                            {option.vocabularyHint}
                          </span>
                        </span>
                        {isSelected && (
                          <span
                            className="w-5 h-5 rounded-full bg-cobalt text-canvas flex items-center justify-center shrink-0"
                            aria-hidden="true"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {step === 'tutor' && (
              <>
                <div className="space-y-2">
                  <h1 {...headingProps}>Choose your tutor</h1>
                  {aiDisclosure}
                  {tutors.length <= 1 && (
                    <p className="text-xs text-ink-muted">More regional tutors coming soon</p>
                  )}
                </div>
                <div role="radiogroup" aria-labelledby={STEP_HEADING_ID} className="space-y-3">
                  {tutors.map((tutor) => (
                    <TutorCard
                      key={tutor.id}
                      tutor={tutor}
                      isSelected={selectedTutor.id === tutor.id}
                      isLocked={Boolean(tutor.isPremium) && tier !== 'premium'}
                      canUpgrade={canUpgrade}
                      onSelect={() => handleTutorSelect(tutor)}
                      onShowProfile={() => setProfileModalTutor(tutor)}
                    />
                  ))}
                </div>
              </>
            )}

            {step === 'goal' && (
              <>
                <div className="space-y-2">
                  <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-ink-muted bg-surface px-2 py-0.5 rounded-full border border-line">
                    Optional
                  </span>
                  <h1 {...headingProps}>Set a daily practice goal</h1>
                  <p className="text-base text-ink-muted">
                    Practice a little every day at your own pace. You can change this anytime.
                  </p>
                </div>
                <HabitGoalSelector
                  labelId={STEP_HEADING_ID}
                  value={habitGoal}
                  onChange={setHabitGoal}
                />
              </>
            )}

            {step === 'start' && (
              <>
                <div className="space-y-2">
                  <h1 {...headingProps}>
                    {trimmedName ? `Ready, ${trimmedName}?` : 'Ready to start?'}
                  </h1>
                  {aiDisclosure}
                </div>
                <dl className="rounded-[20px] bg-surface border border-line divide-y divide-line">
                  <SummaryRow label="Name" value={trimmedName || '—'} onEdit={() => goToStep('name', true)} />
                  <SummaryRow
                    label="Level"
                    value={selectedLevel ? `${level} · ${selectedLevel.title}` : level}
                    onEdit={() => goToStep('level', true)}
                  />
                  <SummaryRow label="Tutor" value={selectedTutor.fullName} onEdit={() => goToStep('tutor', true)} />
                  <SummaryRow
                    label="Daily goal"
                    value={selectedGoal ? `${selectedGoal.label} · ${selectedGoal.turns}` : `${habitGoal} turns`}
                    onEdit={() => goToStep('goal', true)}
                  />
                </dl>
                <div className="p-4 rounded-[20px] bg-surface border border-line space-y-3">
                  <ConsentCheckbox
                    id="onboarding-consent-checkbox"
                    checked={hasConsented}
                    disabled={isSubmitting}
                    onChange={setHasConsented}
                  />
                  {consentError && (
                    <p
                      role="alert"
                      className="text-xs text-red-700 bg-red-50 p-2.5 rounded-xl border border-red-200"
                    >
                      {consentError}
                    </p>
                  )}
                </div>
              </>
            )}

            <LegalLinks className="pt-4" />
          </div>
        </main>

        <div className="shrink-0 border-t border-line bg-canvas px-5 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="max-w-xl mx-auto">
            <button
              type="submit"
              disabled={!canContinue}
              className="w-full h-13 px-8 rounded-full bg-cobalt hover:bg-cobalt-strong text-canvas text-base font-medium flex items-center justify-center gap-2 shadow-soft transition-colors disabled:opacity-50 disabled:hover:bg-cobalt"
            >
              <span>
                {!isLastStep ? (
                  returnToSummary ? 'Done' : 'Continue'
                ) : isSubmitting ? (
                  'Starting…'
                ) : (
                  <>
                    <span lang="it">Inizia a parlare</span>
                    {/* The tutor's name wraps the button onto two lines on small phones */}
                    <span className="hidden min-[400px]:inline">{` with ${selectedTutor.name}`}</span>
                  </>
                )}
              </span>
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>

      {profileModalTutor && (
        <PersonaProfileModal
          persona={profileModalTutor}
          isOpen={true}
          onClose={() => setProfileModalTutor(null)}
        />
      )}
    </div>
  );
};

interface TutorCardProps {
  tutor: Persona;
  isSelected: boolean;
  isLocked: boolean;
  canUpgrade: boolean;
  onSelect: () => void;
  onShowProfile: () => void;
}

/** One selectable tutor, with its Premium / Coming soon tag and an About button. */
const TutorCard: React.FC<TutorCardProps> = ({
  tutor,
  isSelected,
  isLocked,
  canUpgrade,
  onSelect,
  onShowProfile
}) => {
  const isUnavailable = isLocked && !canUpgrade;
  return (
    <div
      className={`w-full p-4 rounded-[20px] border-[1.5px] transition-all ${
        isSelected
          ? 'bg-cobalt-tint/60 border-cobalt shadow-soft'
          : isUnavailable
            ? 'bg-surface border-line opacity-75'
            : 'bg-surface border-line hover:border-cobalt/40'
      }`}
    >
      <button
        type="button"
        role="radio"
        aria-checked={isSelected}
        aria-disabled={isUnavailable || undefined}
        onClick={onSelect}
        className={`w-full text-left flex items-start gap-4 focus:outline-none ${
          isUnavailable ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <img
          src={tutor.avatar.idle}
          alt=""
          className="w-16 h-20 rounded-2xl object-cover object-top bg-[#fbf3e6] shrink-0 ring-2 ring-cobalt"
        />
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-display text-lg font-semibold text-ink">{tutor.fullName}</h2>
            {isSelected && (
              <Check className="w-4 h-4 text-mint-strong" aria-hidden="true" />
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-cobalt-tint border border-cobalt/20 text-cobalt text-[11px] font-semibold">
              AI tutor
            </span>
            {isUnavailable ? (
              <span className="px-2 py-0.5 rounded-full bg-canvas border border-line text-ink-muted text-[11px] font-semibold">
                Coming soon
              </span>
            ) : tutor.isPremium ? (
              <span
                aria-label="Premium tutor"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-coral-tint border border-coral/30 text-ink text-[11px] font-semibold"
              >
                <Lock className="w-3 h-3 text-coral" aria-hidden="true" />
                Premium
              </span>
            ) : null}
          </div>
          <p className="text-xs text-ink-muted flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-coral shrink-0" aria-hidden="true" />
            <span>
              {tutor.role} · {tutor.city}, {tutor.region}
            </span>
          </p>
          <p className="text-sm text-ink-soft leading-relaxed line-clamp-3">{tutor.bio}</p>
        </div>
      </button>

      <div className="pt-2 mt-3 border-t border-line/60 flex justify-end">
        <button
          type="button"
          onClick={onShowProfile}
          className="min-h-11 text-sm font-semibold text-cobalt hover:underline px-3 rounded-lg hover:bg-cobalt-tint transition-colors"
        >
          About {tutor.name}
        </button>
      </div>
    </div>
  );
};

interface SummaryRowProps {
  label: string;
  value: string;
  onEdit: () => void;
}

/** One answer on the summary screen with a button to jump back and change it. */
const SummaryRow: React.FC<SummaryRowProps> = ({ label, value, onEdit }) => (
  <div className="flex items-center gap-3 pl-4 pr-2 py-2">
    <div className="flex-1 min-w-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-sm font-medium text-ink truncate">{value}</dd>
    </div>
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Edit ${label.toLowerCase()}`}
      className="min-h-11 px-3 text-sm font-semibold text-cobalt rounded-lg hover:bg-cobalt-tint transition-colors"
    >
      Edit
    </button>
  </div>
);
