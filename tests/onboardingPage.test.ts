/** Tests for OnboardingPage's step order and what each step screen renders. */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  initialOnboardingStep,
  nextOnboardingStep,
  onboardingBackTarget,
  OnboardingPage,
  ONBOARDING_STEPS,
  type OnboardingStep,
  previousOnboardingStep
} from '../src/product/components/OnboardingPage';

const render = (props: Partial<React.ComponentProps<typeof OnboardingPage>> = {}) =>
  renderToStaticMarkup(React.createElement(OnboardingPage, { onComplete: vi.fn(), ...props }));

describe('onboarding step order', () => {
  it('test_initial_step_is_name_for_new_learners_and_summary_when_editing', () => {
    expect(initialOnboardingStep(false)).toBe('name');
    expect(initialOnboardingStep(true)).toBe('start');
  });

  it('test_next_step_walks_every_screen_in_order_and_ends_on_start', () => {
    const visited: OnboardingStep[] = [ONBOARDING_STEPS[0]];
    let next = nextOnboardingStep(visited[0], false);
    while (next) {
      visited.push(next);
      next = nextOnboardingStep(next, false);
    }
    expect(visited).toEqual(['name', 'level', 'tutor', 'goal', 'start']);
  });

  it('test_next_step_returns_to_summary_after_an_edit', () => {
    expect(nextOnboardingStep('level', true)).toBe('start');
    expect(nextOnboardingStep('start', true)).toBeNull();
  });

  it('test_previous_step_returns_null_on_the_first_screen', () => {
    expect(previousOnboardingStep('name')).toBeNull();
    expect(previousOnboardingStep('level')).toBe('name');
    expect(previousOnboardingStep('start')).toBe('goal');
  });
});

describe('onboarding back target', () => {
  it('test_back_walks_steps_in_order_for_new_learners', () => {
    expect(onboardingBackTarget('name', false, false)).toBeNull();
    expect(onboardingBackTarget('tutor', false, false)).toBe('level');
    expect(onboardingBackTarget('start', false, false)).toBe('goal');
  });

  it('test_back_from_a_step_opened_by_edit_returns_to_summary', () => {
    expect(onboardingBackTarget('level', true, false)).toBe('start');
    expect(onboardingBackTarget('level', true, true)).toBe('start');
  });

  it('test_back_on_summary_leaves_onboarding_when_editing_a_profile', () => {
    expect(onboardingBackTarget('start', false, true)).toBeNull();
    expect(onboardingBackTarget('goal', false, true)).toBe('tutor');
  });
});

describe('OnboardingPage step screens', () => {
  it('test_name_step_shows_only_the_name_question_with_disabled_continue', () => {
    const html = render({ onLogin: vi.fn() });

    expect(html).toContain('Step 1 of 5');
    expect(html).toContain('id="learner-name-input"');
    expect(html).toContain('Log in');
    expect(html).toMatch(/<button type="submit" disabled=""[^>]*>.*Continue/);
    expect(html).not.toContain('Pick your Italian level');
    expect(html).not.toContain('aria-label="Back"');
  });

  it('test_later_steps_show_back_button_and_hide_log_in', () => {
    const html = render({ initialStep: 'level', onLogin: vi.fn() });

    expect(html).toContain('Step 2 of 5');
    expect(html).toContain('aria-label="Back"');
    expect(html).not.toContain('Log in');
    expect(html).not.toMatch(/<button type="submit" disabled=""/);
  });

  it('test_edited_profile_summary_shows_back_only_with_an_app_back_stack', () => {
    const initialProfile = { name: 'Marco', level: 'B1' as const, personaId: 'emmanuele' };
    const stepHistory = { push: vi.fn(), close: vi.fn(), back: vi.fn(() => true) };

    expect(render({ initialProfile })).not.toContain('aria-label="Back"');
    expect(render({ initialProfile, stepHistory })).toContain('aria-label="Back"');
  });

  it('test_draft_restores_answers_and_step_after_a_detour', () => {
    const html = render({
      draft: { name: 'Giulia', level: 'B2', habitGoal: 20, step: 'start' }
    });

    expect(html).toContain('Ready, Giulia?');
    expect(html).toContain('B2 · Upper-Intermediate');
    expect(html).toContain('Serious · 20 turns');
  });

  it('test_existing_profile_wins_over_a_draft', () => {
    const html = render({
      initialProfile: { name: 'Marco', level: 'A1', personaId: 'emmanuele' },
      draft: { name: 'Giulia', level: 'B2', habitGoal: 20, step: 'level' }
    });

    expect(html).toContain('Ready, Marco?');
    expect(html).toContain('A1 · Beginner');
    expect(html).toContain('Regular · 10 turns');
  });

  it('test_goal_step_is_marked_optional', () => {
    const html = render({ initialStep: 'goal' });

    expect(html).toContain('Set a daily practice goal');
    expect(html).toContain('Optional');
  });

  it('test_summary_lists_every_answer_with_an_edit_button', () => {
    const html = render({
      initialProfile: { name: 'Marco', level: 'B1', personaId: 'emmanuele' },
      initialHabitGoal: 20
    });

    expect(html).toContain('Ready, Marco?');
    expect(html).toContain('B1 · Intermediate');
    expect(html).toContain('Serious · 20 turns');
    for (const label of ['name', 'level', 'tutor', 'daily goal']) {
      expect(html).toContain(`aria-label="Edit ${label}"`);
    }
  });
});
