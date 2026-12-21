import posthog from 'posthog-js';
import { BulletType, ElementKey, ElementStatus } from '../types/worklore';

let analyticsInitialized = false;
let lastIdentifiedUserId: string | null = null;
let pendingInternalToast: string | null = null;

function processInternalQueryParam(): '1' | '0' | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const param = url.searchParams.get('internal');
  if (param !== '1' && param !== '0') {
    return null;
  }

  url.searchParams.delete('internal');
  const nextSearch = url.searchParams.toString();
  const cleanUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
  window.history.replaceState(window.history.state, '', cleanUrl);

  pendingInternalToast =
    param === '1' ? 'Analytics off on this browser.' : 'Analytics on.';
  return param;
}

export function consumeInternalAnalyticsToast(): string | null {
  const message = pendingInternalToast;
  pendingInternalToast = null;
  return message;
}

export interface AnalyticsEventMap {
  interview_started: undefined;
  question_answered: {
    element: ElementKey;
    status: ElementStatus;
  };
  question_skipped: {
    element: ElementKey;
  };
  followup_asked: {
    element: ElementKey;
    source: 'ai' | 'rules';
  };
  detail_recovered: {
    element: ElementKey;
  };
  record_completed: {
    story_strength: number;
    questions_asked?: number;
  };
  bullets_generated: undefined;
  bullet_edited: undefined;
  bullet_feedback: {
    bullet_type: BulletType;
    rating: 'up' | 'down';
    reasons: string[];
  };
  bullets_copied: undefined;
  save_clicked: {
    signed_in: boolean;
  };
  signup_completed: {
    method: 'google' | 'email';
  };
  project_saved: undefined;
  waitlist_joined: undefined;
  ai_fallback_used: {
    reason: 'timeout' | 'rate_limit' | 'error';
  };
  tour_started: undefined;
  voice_input_started: undefined;
  tour_step_viewed: {
    step: 1 | 2 | 3;
  };
  tour_skipped: {
    step: 1 | 2 | 3;
  };
  tour_completed: undefined;
  second_project_started: {
    saved_projects: number;
  };
  interview_answers_tapped: undefined;
  ask_teammate_opened: {
    element: ElementKey;
  };
  ask_teammate_sent: {
    element: ElementKey;
    channel: 'copy' | 'whatsapp' | 'linkedin';
  };
  ask_teammate_answer_added: {
    element: ElementKey;
  };
  guardrail_blocked: {
    reason: 'number' | 'hidden_name' | 'leadership' | 'first_person' | 'scale';
  };
  interview_answers_generated: {
    count: number;
    rejected: number;
  };
  interview_answers_failed: {
    reason: 'timeout' | 'rate_limit' | 'error' | 'all_rejected';
  };
  interview_answer_copied: {
    index: number;
  };
}

export function initAnalytics(): void {
  if (analyticsInitialized || typeof window === 'undefined') {
    return;
  }

  const internalSwitch = processInternalQueryParam();

  const key = import.meta.env.VITE_POSTHOG_KEY?.trim();
  if (!key) {
    return;
  }

  posthog.init(key, {
    api_host: '/ingest',
    ui_host: 'https://eu.posthog.com',
    autocapture: false,
    capture_pageview: internalSwitch !== '1',
    capture_pageleave: true,
    person_profiles: 'identified_only',
    session_recording: {
      maskAllInputs: true,
    },
    loaded: (ph) => {
      if (internalSwitch === '1') {
        ph.opt_out_capturing();
      } else if (internalSwitch === '0') {
        ph.opt_in_capturing();
      }
    },
  });

  if (internalSwitch === '1') {
    posthog.opt_out_capturing();
  } else if (internalSwitch === '0') {
    posthog.opt_in_capturing();
  }

  analyticsInitialized = true;
}

export function identifyUser(userId: string): void {
  if (!analyticsInitialized || !userId || lastIdentifiedUserId === userId) {
    return;
  }
  posthog.identify(userId);
  lastIdentifiedUserId = userId;
}

export function resetAnalytics(): void {
  if (!analyticsInitialized || lastIdentifiedUserId === null) {
    return;
  }
  posthog.reset();
  lastIdentifiedUserId = null;
}

export function trackEvent<K extends keyof AnalyticsEventMap>(
  eventName: K,
  ...args: AnalyticsEventMap[K] extends undefined
    ? []
    : [properties: AnalyticsEventMap[K]]
): void {
  if (!analyticsInitialized) {
    return;
  }

  const properties = args[0];
  try {
    if (properties !== undefined) {
      posthog.capture(eventName, properties);
    } else {
      posthog.capture(eventName);
    }
  } catch {
    // Ignore analytics errors so tracking can never break app behavior
  }
}

const PENDING_OAUTH_PROVIDER_KEY = 'worklore.pendingOAuthProvider';

export function markPendingOAuthSignIn(provider: 'google'): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PENDING_OAUTH_PROVIDER_KEY, provider);
}

export function consumePendingOAuthSignIn(): 'google' | null {
  if (typeof window === 'undefined') return null;
  const value = window.localStorage.getItem(PENDING_OAUTH_PROVIDER_KEY);
  if (value) {
    window.localStorage.removeItem(PENDING_OAUTH_PROVIDER_KEY);
  }
  return value === 'google' ? 'google' : null;
}
