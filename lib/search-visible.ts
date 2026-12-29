/**
 * Which past paper pages Google is asked to show. Every page stays open to
 * students; the ones below are only kept out of search ("noindex, follow") and
 * out of the sitemap, so the strong pages get the attention.
 *
 * Decided 29 Dec 2026 from Search Console (22 Oct to 26 Dec 2026):
 * - 2020 and 2021 papers: 272 pages, 4 clicks, about half never crawled.
 * - Exam series pages for the same two years.
 * - Topic pages with five questions or fewer: too little on the page to be the
 *   best answer for anyone. A topic comes back by itself once it has six.
 * To put a year back, change FIRST_YEAR_IN_SEARCH. Plan: seo/upgrade-plan-2026-12-29.md.
 */
import type { Metadata } from "next";

export const FIRST_YEAR_IN_SEARCH = 2022;
export const MIN_TOPIC_QUESTIONS = 6;

/** For a paper's session or an exam series. */
export const sessionInSearch = (x: { y: number }) => x.y >= FIRST_YEAR_IN_SEARCH;
export const topicInSearch = (e: { questions: readonly unknown[] }) => e.questions.length >= MIN_TOPIC_QUESTIONS;

/** Spread into a page's metadata: {} when it belongs in search. */
export const searchRobots = (visible: boolean): Pick<Metadata, "robots"> => (visible ? {} : { robots: { index: false, follow: true } });
