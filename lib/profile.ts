/**
 * A student's own settings, set in the welcome flow and changeable later.
 * Stored on their sign-in account (Supabase user_metadata), so no database
 * change was needed. Hamza reads them through /api/admin/profiles.
 */

/** Weekly study goal outside class, in hours (Study timer counts towards it). */
export const WEEKLY_GOALS = [3, 5, 8, 12] as const;

export const TARGETS = ["A*", "A", "B", "C"] as const;
export type Target = (typeof TARGETS)[number];

export interface FocusStats {
  /** Days in a row with at least one finished focus session. */
  streak: number;
  /** YYYY-MM-DD (Pakistan) of the last finished session. */
  lastDay: string | null;
  /** Monday of the week the minutes below belong to. */
  weekOf: string | null;
  weekMinutes: number;
  bySubject: Record<string, number>;
  /** All-time minutes (for levels). */
  totalMinutes?: number;
  /** Minutes per day (YYYY-MM-DD), last ~4 months, for the study calendar. */
  days?: Record<string, number>;
}

export interface Profile {
  /** Low-stakes recording practice, latest attempt per class. */
  recordingChecks?: Record<string, { score: number; tries: number; at: number }>;
  avatar?: string;
  /** Target grade per subject name ("Accounting": "A"). */
  targets?: Record<string, Target>;
  weeklyGoal?: number;
  /** False when they switched off the "class starts" phone reminder. */
  notifyClasses?: boolean;
  /** Already asked once about notifications outside the welcome flow. */
  notifyAsked?: boolean;
  /** When the pop-up ask was last shown, and how many times (it comes back a few times, calmly). */
  notifyAskedAt?: number;
  notifyAskCount?: number;
  /** Finished (or skipped) the welcome flow. */
  onboarded?: boolean;
  focus?: FocusStats;
  /** Ids of the last study blocks already added, so a block re-sent after a weak signal is never counted twice. */
  focusSent?: string[];
  /** Groundwork: planned study times, with a reminder at each. */
  studySlots?: Array<{ day: number; time: string }>;
  /** Groundwork: study days a week to aim for (the weekly streak). */
  daysTarget?: number;
  /** Groundwork: the review queue, by topic key. */
  reviews?: Record<string, { step: number; due: string }>;
  /** Groundwork: today's one thing, from the start screen. */
  today?: { date: string; text: string; done?: boolean };
  /** Groundwork: the chosen photo scene. No longer offered (the 3D worlds replaced the photos); kept so old profiles still read. */
  scene?: string;
  /** Groundwork: the chosen 3D world (tower, bridge, summit, astar). Blank = The Summit. */
  world?: string;
  /** Monday of the last week the student reviewed on Sunday. */
  weekReviewed?: string;
  /** False when they switched off study time or missed recording reminders. */
  notifyStudy?: boolean;
  notifyRecordings?: boolean;
  /** Class recordings opened, by slot key (date|class|subject), newest last. */
  watched?: string[];
  /** Seconds each recording was open on screen inside the portal, by slot key. */
  watchSec?: Record<string, number>;
  /** Where they are in the newest few recordings, packed small (lib/watch-place.ts). */
  recAt?: Record<string, string>;
  /** Quick check after a note: the latest score per note id (lib/note-quiz.ts). */
  noteQuiz?: Record<string, { s: number; n: number; at: number; tries?: number }>;
}

/** Portal avatars (public/avatars/*.webp), cut from Hamza's illustrated set. */
export const AVATARS: Array<{ id: string; label: string }> = [
  { id: "pakol-boy", label: "Pakol" },
  { id: "dupatta-girl", label: "Dupatta" },
  { id: "glasses-boy", label: "Glasses" },
  { id: "ajrak-girl", label: "Ajrak" },
  { id: "turban-man", label: "Turban" },
  { id: "chitrali-girl", label: "Chitrali" },
  { id: "curly-boy", label: "Curls" },
  { id: "clown", label: "Clown" },
  { id: "hijab-girl", label: "Hijab" },
];
