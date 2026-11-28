import posthog from 'posthog-js';
import { ElementKey, ElementStatus } from '../types/worklore';

let analyticsInitialized = false;
let lastIdentifiedUserId: string | null = null;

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
  };
  bullets_generated: undefined;
  bullet_edited: undefined;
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
    reason: 'timeout' | 'error';
  };
  tour_started: undefined;
  tour_step_viewed: {
    step: 1 | 2 | 3;
  };
  tour_skipped: {
    step: 1 | 2 | 3;
  };
  tour_completed: undefined;
}

export function initAnalytics(): void {
  if (analyticsInitialized || typeof window === 'undefined') {
    return;
  }

  const key = import.meta.env.VITE_POSTHOG_KEY?.trim();
  if (!key) {
    return;
  }

  posthog.init(key, {
    api_host: '/ingest',
    ui_host: 'https://eu.posthog.com',
    autocapture: false,
    capture_pageview: true,
    capture_pageleave: true,
    person_profiles: 'identified_only',
    session_recording: {
      maskAllInputs: true,
    },
  });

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
  if (properties !== undefined) {
    posthog.capture(eventName, properties);
  } else {
    posthog.capture(eventName);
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
