/**
 * Official Cambridge International grade thresholds (minimum marks for each
 * grade), every series from March 2024 to June 2026, for the grade threshold
 * pages and the grade predictor.
 *
 * Generated from the published grade threshold tables (each session's
 * `source` is the PDF it came from). Do not edit numbers by hand: when the
 * next session is published, regenerate and add it here
 * (`python3 tools/ht.py thresholds`).
 *
 * Not every syllabus has every session. Cambridge publishes no March table for
 * O Level (7707, 2281, 7115), and its March tables hold variant 2 only.
 *
 * Only plain options are kept: one variant for every paper, all sat in one
 * series. Mixed variants (12 with 21) and staged A Levels (AS marks carried
 * forward) have their own rows in the source PDF.
 *
 * `factors` turn raw paper marks into Cambridge's weighted total. They come
 * from Cambridge's own table, "Syllabus component weighting factors, November
 * 2025, March 2026 and June 2026" (read on 25 December 2026):
 * https://www.cambridgeinternational.org/Images/206341-syllabus-component-weighting-factors.pdf
 * 0452 and 7707: Paper 1 is 35 marks weighted to 43, Paper 2 stays 100.
 * 9706: Paper 1 is 30 marks weighted to 35, Papers 2, 3 and 4 stay as they are.
 * 0455 and 2281: Paper 1 is 30 weighted to 45, Paper 2 is 90 weighted to 105.
 * Business (0450, 7115, 9609) and AS/A Level Economics (9708) are plain sums.
 * Never work a factor out from percentages: look it up in that table.
 */
export type Qualification = "O Level" | "IGCSE" | "AS Level" | "A Level";

export interface ThresholdSet {
  /** Maximum weighted total. */
  max: number;
  /** Minimum weighted total for each grade, highest grade first. */
  thresholds: Record<string, number>;
}

export interface SyllabusThresholds {
  code: string;
  subject: "Accounting" | "Business" | "Economics";
  qualification: Qualification;
  /** Maximum raw mark of Paper 1, Paper 2, ... */
  papers: number[];
  /** Multiplier for each paper's raw mark to get the weighted total. */
  factors: number[];
  max: number;
  /** Keyed by session, then by paper variant ("1", "2", "3", "4"). */
  sessions: Record<string, { source: string; variants: Record<string, ThresholdSet> }>;
}

/**
 * Newest first. Results day: put the new session name at the front of this
 * list and add its tables to each syllabus below (same shape as the others).
 * That is the whole edit; every page, title and snippet updates from it, and
 * the "not out yet" note for NEXT_SESSION disappears on its own. A syllabus
 * without the new session keeps its own newest one: never read SESSIONS[0] as
 * "the latest", use sessionsOf(syllabus)[0].
 * How to: seo/results-day-runbook.md.
 */
export const SESSIONS = ["June 2026", "March 2026", "November 2025", "June 2025", "March 2025", "November 2024", "June 2024", "March 2024"] as const;

/**
 * The next series whose thresholds Cambridge has not published yet, shown as
 * a dated note on each syllabus page until its tables are added above.
 * Results days checked on 24 November 2026 against Cambridge's "Key dates for
 * November 2026 series (International)" (`source`). Cambridge only says it
 * publishes thresholds "after each exam series", so the note never promises
 * a threshold date. After results day, move this to the following series
 * (June 2027) once Cambridge publishes its key dates, or set it to null.
 */
export const NEXT_SESSION: {
  name: string;
  /** Results day per qualification, exactly as Cambridge lists it. */
  resultsDay: Record<Qualification, string>;
  checked: string;
  source: string;
} | null = {
  name: "November 2026",
  resultsDay: {
    "AS Level": "7 January 2027",
    "A Level": "7 January 2027",
    IGCSE: "14 January 2027",
    "O Level": "14 January 2027",
  },
  checked: "24 November 2026",
  source: "https://www.cambridgeinternational.org/Images/746006-key-dates-for-november-2026-series-international-.pdf",
};

export const THRESHOLDS: SyllabusThresholds[] = [
  {
    "code": "0452",
    "subject": "Accounting",
    "qualification": "IGCSE",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/762815-accounting-0452-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 143,
            "thresholds": {
              "A*": 100,
              "A": 80,
              "B": 60,
              "C": 40,
              "D": 34,
              "E": 29,
              "F": 23,
              "G": 17
            }
          },
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 111,
              "A": 88,
              "B": 65,
              "C": 42,
              "D": 35,
              "E": 29,
              "F": 23,
              "G": 17
            }
          },
          "3": {
            "max": 143,
            "thresholds": {
              "A*": 100,
              "A": 80,
              "B": 60,
              "C": 40,
              "D": 34,
              "E": 29,
              "F": 23,
              "G": 17
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758452-accounting-0452-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 108,
              "A": 87,
              "B": 66,
              "C": 46,
              "D": 39,
              "E": 33,
              "F": 26,
              "G": 19
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/750654-accounting-0452-november-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 107,
              "A": 87,
              "B": 67,
              "C": 48,
              "D": 40,
              "E": 32,
              "F": 25,
              "G": 18
            }
          },
          "3": {
            "max": 143,
            "thresholds": {
              "A*": 109,
              "A": 88,
              "B": 67,
              "C": 47,
              "D": 39,
              "E": 32,
              "F": 24,
              "G": 16
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/741347-accounting-0452-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 143,
            "thresholds": {
              "A*": 99,
              "A": 79,
              "B": 59,
              "C": 40,
              "D": 34,
              "E": 29,
              "F": 23,
              "G": 17
            }
          },
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 105,
              "A": 83,
              "B": 61,
              "C": 40,
              "D": 34,
              "E": 29,
              "F": 23,
              "G": 17
            }
          },
          "3": {
            "max": 143,
            "thresholds": {
              "A*": 99,
              "A": 79,
              "B": 59,
              "C": 40,
              "D": 34,
              "E": 29,
              "F": 23,
              "G": 17
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/734991-accounting-0452-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 115,
              "A": 93,
              "B": 71,
              "C": 50,
              "D": 43,
              "E": 36,
              "F": 29,
              "G": 22
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/728807-accounting-0452-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 143,
            "thresholds": {
              "A*": 111,
              "A": 88,
              "B": 65,
              "C": 43,
              "D": 36,
              "E": 29,
              "F": 22,
              "G": 15
            }
          },
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 111,
              "A": 88,
              "B": 65,
              "C": 43,
              "D": 36,
              "E": 29,
              "F": 22,
              "G": 15
            }
          },
          "3": {
            "max": 143,
            "thresholds": {
              "A*": 111,
              "A": 88,
              "B": 65,
              "C": 43,
              "D": 36,
              "E": 29,
              "F": 22,
              "G": 15
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/716094-accounting-0452-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 143,
            "thresholds": {
              "A*": 93,
              "A": 74,
              "B": 55,
              "C": 37,
              "D": 31,
              "E": 26,
              "F": 21,
              "G": 16
            }
          },
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 109,
              "A": 86,
              "B": 63,
              "C": 40,
              "D": 34,
              "E": 29,
              "F": 23,
              "G": 17
            }
          },
          "3": {
            "max": 143,
            "thresholds": {
              "A*": 109,
              "A": 86,
              "B": 63,
              "C": 40,
              "D": 34,
              "E": 29,
              "F": 23,
              "G": 17
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711739-accounting-0452-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 119,
              "A": 101,
              "B": 83,
              "C": 65,
              "D": 54,
              "E": 43,
              "F": 33,
              "G": 23
            }
          }
        }
      }
    },
    "papers": [
      35,
      100
    ],
    "factors": [
      1.228571,
      1
    ],
    "max": 143
  },
  {
    "code": "0450",
    "subject": "Business",
    "qualification": "IGCSE",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/762814-business-studies-0450-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 95,
              "A": 80,
              "B": 65,
              "C": 50,
              "D": 42,
              "E": 34,
              "F": 26,
              "G": 18
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 105,
              "A": 89,
              "B": 73,
              "C": 57,
              "D": 48,
              "E": 39,
              "F": 29,
              "G": 19
            }
          },
          "3": {
            "max": 160,
            "thresholds": {
              "A*": 97,
              "A": 80,
              "B": 63,
              "C": 46,
              "D": 39,
              "E": 32,
              "F": 26,
              "G": 20
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758455-business-studies-0450-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 100,
              "A": 84,
              "B": 68,
              "C": 53,
              "D": 44,
              "E": 35,
              "F": 26,
              "G": 17
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/750666-business-studies-0450-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 99,
              "A": 81,
              "B": 63,
              "C": 46,
              "D": 38,
              "E": 31,
              "F": 24,
              "G": 17
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 105,
              "A": 87,
              "B": 69,
              "C": 52,
              "D": 42,
              "E": 33,
              "F": 25,
              "G": 17
            }
          },
          "3": {
            "max": 160,
            "thresholds": {
              "A*": 106,
              "A": 87,
              "B": 68,
              "C": 49,
              "D": 40,
              "E": 32,
              "F": 24,
              "G": 16
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/741357-business-studies-0450-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 97,
              "A": 81,
              "B": 65,
              "C": 49,
              "D": 40,
              "E": 32,
              "F": 25,
              "G": 18
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 106,
              "A": 89,
              "B": 72,
              "C": 56,
              "D": 47,
              "E": 38,
              "F": 28,
              "G": 18
            }
          },
          "3": {
            "max": 160,
            "thresholds": {
              "A*": 104,
              "A": 87,
              "B": 70,
              "C": 54,
              "D": 45,
              "E": 37,
              "F": 28,
              "G": 19
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/734990-business-studies-0450-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 108,
              "A": 92,
              "B": 76,
              "C": 60,
              "D": 50,
              "E": 41,
              "F": 33,
              "G": 25
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/728830-business-studies-0450-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 102,
              "A": 83,
              "B": 64,
              "C": 46,
              "D": 39,
              "E": 32,
              "F": 24,
              "G": 16
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 102,
              "A": 85,
              "B": 68,
              "C": 52,
              "D": 43,
              "E": 35,
              "F": 27,
              "G": 19
            }
          },
          "3": {
            "max": 160,
            "thresholds": {
              "A*": 102,
              "A": 83,
              "B": 64,
              "C": 45,
              "D": 37,
              "E": 30,
              "F": 24,
              "G": 18
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/716093-business-studies-0450-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 91,
              "A": 75,
              "B": 59,
              "C": 44,
              "D": 37,
              "E": 30,
              "F": 24,
              "G": 18
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 105,
              "A": 87,
              "B": 69,
              "C": 52,
              "D": 43,
              "E": 34,
              "F": 26,
              "G": 18
            }
          },
          "3": {
            "max": 160,
            "thresholds": {
              "A*": 93,
              "A": 77,
              "B": 61,
              "C": 45,
              "D": 38,
              "E": 31,
              "F": 25,
              "G": 19
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711743-business-studies-0450-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 103,
              "A": 88,
              "B": 73,
              "C": 59,
              "D": 50,
              "E": 41,
              "F": 33,
              "G": 25
            }
          }
        }
      }
    },
    "papers": [
      80,
      80
    ],
    "factors": [
      1,
      1
    ],
    "max": 160
  },
  {
    "code": "0455",
    "subject": "Economics",
    "qualification": "IGCSE",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/762817-economics-0455-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 118,
              "A": 102,
              "B": 86,
              "C": 71,
              "D": 62,
              "E": 54,
              "F": 44,
              "G": 34
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 115,
              "A": 97,
              "B": 79,
              "C": 62,
              "D": 52,
              "E": 43,
              "F": 35,
              "G": 27
            }
          },
          "3": {
            "max": 150,
            "thresholds": {
              "A*": 122,
              "A": 103,
              "B": 84,
              "C": 66,
              "D": 57,
              "E": 49,
              "F": 40,
              "G": 31
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758458-cambridge-igcse-economics-0455-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 130,
              "A": 111,
              "B": 91,
              "C": 72,
              "D": 60,
              "E": 48,
              "F": 38,
              "G": 28
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/750676-economics-0455-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 126,
              "A": 108,
              "B": 90,
              "C": 72,
              "D": 59,
              "E": 47,
              "F": 36,
              "G": 25
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 126,
              "A": 105,
              "B": 84,
              "C": 64,
              "D": 52,
              "E": 41,
              "F": 31,
              "G": 21
            }
          },
          "3": {
            "max": 150,
            "thresholds": {
              "A*": 122,
              "A": 105,
              "B": 88,
              "C": 71,
              "D": 59,
              "E": 48,
              "F": 36,
              "G": 24
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/741372-economics-0455-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 114,
              "A": 97,
              "B": 80,
              "C": 63,
              "D": 55,
              "E": 47,
              "F": 37,
              "G": 27
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 125,
              "A": 106,
              "B": 87,
              "C": 68,
              "D": 58,
              "E": 48,
              "F": 38,
              "G": 28
            }
          },
          "3": {
            "max": 150,
            "thresholds": {
              "A*": 115,
              "A": 98,
              "B": 81,
              "C": 65,
              "D": 56,
              "E": 47,
              "F": 37,
              "G": 27
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/734992-cambridge-igcse-economics-0455-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 125,
              "A": 108,
              "B": 91,
              "C": 75,
              "D": 65,
              "E": 55,
              "F": 43,
              "G": 31
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/728840-economics-0455-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 122,
              "A": 103,
              "B": 84,
              "C": 65,
              "D": 54,
              "E": 44,
              "F": 33,
              "G": 22
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 124,
              "A": 107,
              "B": 90,
              "C": 73,
              "D": 62,
              "E": 52,
              "F": 41,
              "G": 31
            }
          },
          "3": {
            "max": 150,
            "thresholds": {
              "A*": 123,
              "A": 105,
              "B": 87,
              "C": 69,
              "D": 57,
              "E": 45,
              "F": 34,
              "G": 23
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/716096-economics-0455-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 112,
              "A": 97,
              "B": 82,
              "C": 67,
              "D": 57,
              "E": 47,
              "F": 37,
              "G": 27
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 122,
              "A": 103,
              "B": 84,
              "C": 66,
              "D": 56,
              "E": 46,
              "F": 36,
              "G": 26
            }
          },
          "3": {
            "max": 150,
            "thresholds": {
              "A*": 120,
              "A": 101,
              "B": 82,
              "C": 64,
              "D": 55,
              "E": 46,
              "F": 36,
              "G": 26
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711747-cambridge-igcse-economics-0455-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 125,
              "A": 109,
              "B": 93,
              "C": 77,
              "D": 66,
              "E": 55,
              "F": 44,
              "G": 33
            }
          }
        }
      }
    },
    "papers": [
      30,
      90
    ],
    "factors": [
      1.5,
      1.166667
    ],
    "max": 150
  },
  {
    "code": "7707",
    "subject": "Accounting",
    "qualification": "O Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/762889-accounting-7707-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 143,
            "thresholds": {
              "A*": 100,
              "A": 80,
              "B": 60,
              "C": 40,
              "D": 34,
              "E": 29
            }
          },
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 111,
              "A": 88,
              "B": 65,
              "C": 42,
              "D": 35,
              "E": 29
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/750792-accounting-7707-november-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 107,
              "A": 87,
              "B": 67,
              "C": 48,
              "D": 40,
              "E": 32
            }
          },
          "3": {
            "max": 143,
            "thresholds": {
              "A*": 109,
              "A": 88,
              "B": 67,
              "C": 47,
              "D": 39,
              "E": 32
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/741485-accounting-7707-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 143,
            "thresholds": {
              "A*": 99,
              "A": 79,
              "B": 59,
              "C": 40,
              "D": 34,
              "E": 29
            }
          },
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 105,
              "A": 83,
              "B": 61,
              "C": 40,
              "D": 34,
              "E": 29
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/728747-accounting-7707-november-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 111,
              "A": 88,
              "B": 65,
              "C": 43,
              "D": 36,
              "E": 29
            }
          },
          "3": {
            "max": 143,
            "thresholds": {
              "A*": 111,
              "A": 88,
              "B": 65,
              "C": 43,
              "D": 36,
              "E": 29
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/716043-business-studies-7115-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 143,
            "thresholds": {
              "A*": 93,
              "A": 74,
              "B": 55,
              "C": 37,
              "D": 31,
              "E": 26
            }
          },
          "2": {
            "max": 143,
            "thresholds": {
              "A*": 109,
              "A": 86,
              "B": 63,
              "C": 40,
              "D": 34,
              "E": 29
            }
          }
        }
      }
    },
    "papers": [
      35,
      100
    ],
    "factors": [
      1.228571,
      1
    ],
    "max": 143
  },
  {
    "code": "7115",
    "subject": "Business",
    "qualification": "O Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/762897-business-studies-7115-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 95,
              "A": 80,
              "B": 65,
              "C": 50,
              "D": 42,
              "E": 34
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 105,
              "A": 89,
              "B": 73,
              "C": 57,
              "D": 48,
              "E": 39
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/750798-business-studies-7115-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 99,
              "A": 81,
              "B": 63,
              "C": 46,
              "D": 38,
              "E": 31
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 105,
              "A": 87,
              "B": 69,
              "C": 52,
              "D": 42,
              "E": 33
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/741493-business-studies-7115-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 97,
              "A": 81,
              "B": 65,
              "C": 49,
              "D": 40,
              "E": 32
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 106,
              "A": 89,
              "B": 72,
              "C": 56,
              "D": 47,
              "E": 38
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/728752-business-studies-7115-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 102,
              "A": 83,
              "B": 64,
              "C": 46,
              "D": 39,
              "E": 32
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 102,
              "A": 85,
              "B": 68,
              "C": 52,
              "D": 43,
              "E": 35
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/716041-business-studies-7115-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 160,
            "thresholds": {
              "A*": 91,
              "A": 75,
              "B": 59,
              "C": 44,
              "D": 37,
              "E": 30
            }
          },
          "2": {
            "max": 160,
            "thresholds": {
              "A*": 105,
              "A": 87,
              "B": 69,
              "C": 52,
              "D": 43,
              "E": 34
            }
          }
        }
      }
    },
    "papers": [
      80,
      80
    ],
    "factors": [
      1,
      1
    ],
    "max": 160
  },
  {
    "code": "2281",
    "subject": "Economics",
    "qualification": "O Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/762902-economics-2281-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 118,
              "A": 102,
              "B": 86,
              "C": 71,
              "D": 62,
              "E": 54
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 115,
              "A": 97,
              "B": 79,
              "C": 62,
              "D": 52,
              "E": 43
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/750803-economics-2281-november-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 126,
              "A": 105,
              "B": 84,
              "C": 64,
              "D": 52,
              "E": 41
            }
          },
          "3": {
            "max": 150,
            "thresholds": {
              "A*": 122,
              "A": 105,
              "B": 88,
              "C": 71,
              "D": 59,
              "E": 48
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/741498-economics-2281-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 114,
              "A": 97,
              "B": 80,
              "C": 63,
              "D": 55,
              "E": 47
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 125,
              "A": 106,
              "B": 87,
              "C": 68,
              "D": 58,
              "E": 48
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/728758-economics-2281-november-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 124,
              "A": 107,
              "B": 90,
              "C": 73,
              "D": 62,
              "E": 52
            }
          },
          "3": {
            "max": 150,
            "thresholds": {
              "A*": 123,
              "A": 105,
              "B": 87,
              "C": 69,
              "D": 57,
              "E": 45
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/716013-economics-2281-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 150,
            "thresholds": {
              "A*": 112,
              "A": 97,
              "B": 82,
              "C": 67,
              "D": 57,
              "E": 47
            }
          },
          "2": {
            "max": 150,
            "thresholds": {
              "A*": 122,
              "A": 103,
              "B": 84,
              "C": 66,
              "D": 56,
              "E": 46
            }
          }
        }
      }
    },
    "papers": [
      30,
      90
    ],
    "factors": [
      1.5,
      1.166667
    ],
    "max": 150
  },
  {
    "code": "9706",
    "subject": "Accounting",
    "qualification": "AS Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/761528-accounting-9706-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 125,
            "thresholds": {
              "A": 85,
              "B": 70,
              "C": 57,
              "D": 44,
              "E": 32
            }
          },
          "2": {
            "max": 125,
            "thresholds": {
              "A": 85,
              "B": 71,
              "C": 58,
              "D": 46,
              "E": 34
            }
          },
          "3": {
            "max": 125,
            "thresholds": {
              "A": 85,
              "B": 70,
              "C": 57,
              "D": 44,
              "E": 32
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758518-accounting-9706-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 125,
            "thresholds": {
              "A": 96,
              "B": 85,
              "C": 71,
              "D": 57,
              "E": 44
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/749690-accounting-9706-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 125,
            "thresholds": {
              "A": 84,
              "B": 71,
              "C": 59,
              "D": 47,
              "E": 35
            }
          },
          "2": {
            "max": 125,
            "thresholds": {
              "A": 82,
              "B": 66,
              "C": 55,
              "D": 44,
              "E": 33
            }
          },
          "3": {
            "max": 125,
            "thresholds": {
              "A": 86,
              "B": 71,
              "C": 59,
              "D": 47,
              "E": 35
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/740281-accounting-9706-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 125,
            "thresholds": {
              "A": 86,
              "B": 70,
              "C": 57,
              "D": 45,
              "E": 33
            }
          },
          "2": {
            "max": 125,
            "thresholds": {
              "A": 89,
              "B": 74,
              "C": 60,
              "D": 46,
              "E": 33
            }
          },
          "3": {
            "max": 125,
            "thresholds": {
              "A": 86,
              "B": 70,
              "C": 57,
              "D": 45,
              "E": 33
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/735043-accounting-9706-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 125,
            "thresholds": {
              "A": 86,
              "B": 71,
              "C": 60,
              "D": 49,
              "E": 38
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/727969-accounting-9706-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 125,
            "thresholds": {
              "A": 80,
              "B": 65,
              "C": 54,
              "D": 43,
              "E": 33
            }
          },
          "2": {
            "max": 125,
            "thresholds": {
              "A": 83,
              "B": 67,
              "C": 55,
              "D": 43,
              "E": 32
            }
          },
          "3": {
            "max": 125,
            "thresholds": {
              "A": 82,
              "B": 66,
              "C": 55,
              "D": 44,
              "E": 33
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/715947-accounting-9706-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 125,
            "thresholds": {
              "A": 87,
              "B": 71,
              "C": 57,
              "D": 44,
              "E": 31
            }
          },
          "2": {
            "max": 125,
            "thresholds": {
              "A": 87,
              "B": 71,
              "C": 57,
              "D": 44,
              "E": 31
            }
          },
          "3": {
            "max": 125,
            "thresholds": {
              "A": 87,
              "B": 71,
              "C": 57,
              "D": 44,
              "E": 31
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711719-accounting-9706-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 125,
            "thresholds": {
              "A": 86,
              "B": 73,
              "C": 62,
              "D": 51,
              "E": 40
            }
          }
        }
      }
    },
    "papers": [
      30,
      90
    ],
    "factors": [
      1.166667,
      1
    ],
    "max": 125
  },
  {
    "code": "9706",
    "subject": "Accounting",
    "qualification": "A Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/761528-accounting-9706-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 250,
            "thresholds": {
              "A*": 192,
              "A": 164,
              "B": 136,
              "C": 114,
              "D": 92,
              "E": 70
            }
          },
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 189,
              "A": 162,
              "B": 135,
              "C": 113,
              "D": 91,
              "E": 69
            }
          },
          "3": {
            "max": 250,
            "thresholds": {
              "A*": 192,
              "A": 164,
              "B": 136,
              "C": 114,
              "D": 92,
              "E": 70
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758518-accounting-9706-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 198,
              "A": 178,
              "B": 158,
              "C": 131,
              "D": 105,
              "E": 79
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/749690-accounting-9706-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 250,
            "thresholds": {
              "A*": 182,
              "A": 164,
              "B": 146,
              "C": 121,
              "D": 97,
              "E": 73
            }
          },
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 185,
              "A": 158,
              "B": 131,
              "C": 109,
              "D": 87,
              "E": 65
            }
          },
          "3": {
            "max": 250,
            "thresholds": {
              "A*": 188,
              "A": 166,
              "B": 144,
              "C": 119,
              "D": 95,
              "E": 71
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/740281-accounting-9706-june-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 197,
              "A": 169,
              "B": 141,
              "C": 119,
              "D": 97,
              "E": 75
            }
          },
          "3": {
            "max": 250,
            "thresholds": {
              "A*": 195,
              "A": 166,
              "B": 137,
              "C": 116,
              "D": 95,
              "E": 75
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/735043-accounting-9706-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 194,
              "A": 169,
              "B": 144,
              "C": 119,
              "D": 95,
              "E": 71
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/727969-accounting-9706-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 250,
            "thresholds": {
              "A*": 179,
              "A": 156,
              "B": 133,
              "C": 110,
              "D": 88,
              "E": 66
            }
          },
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 183,
              "A": 159,
              "B": 135,
              "C": 111,
              "D": 88,
              "E": 65
            }
          },
          "3": {
            "max": 250,
            "thresholds": {
              "A*": 182,
              "A": 158,
              "B": 134,
              "C": 111,
              "D": 88,
              "E": 66
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/715947-accounting-9706-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 250,
            "thresholds": {
              "A*": 188,
              "A": 160,
              "B": 132,
              "C": 110,
              "D": 88,
              "E": 67
            }
          },
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 188,
              "A": 160,
              "B": 132,
              "C": 110,
              "D": 88,
              "E": 67
            }
          },
          "3": {
            "max": 250,
            "thresholds": {
              "A*": 188,
              "A": 160,
              "B": 132,
              "C": 110,
              "D": 88,
              "E": 67
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711719-accounting-9706-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 250,
            "thresholds": {
              "A*": 191,
              "A": 169,
              "B": 147,
              "C": 123,
              "D": 99,
              "E": 76
            }
          }
        }
      }
    },
    "papers": [
      30,
      90,
      75,
      50
    ],
    "factors": [
      1.166667,
      1,
      1,
      1
    ],
    "max": 250
  },
  {
    "code": "9609",
    "subject": "Business",
    "qualification": "AS Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/761507-business-9609-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 100,
            "thresholds": {
              "A": 78,
              "B": 72,
              "C": 64,
              "D": 56,
              "E": 48
            }
          },
          "2": {
            "max": 100,
            "thresholds": {
              "A": 77,
              "B": 71,
              "C": 64,
              "D": 57,
              "E": 50
            }
          },
          "3": {
            "max": 100,
            "thresholds": {
              "A": 75,
              "B": 69,
              "C": 61,
              "D": 54,
              "E": 47
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758524-business-9609-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 100,
            "thresholds": {
              "A": 81,
              "B": 71,
              "C": 64,
              "D": 57,
              "E": 51
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/749697-business-9609-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 100,
            "thresholds": {
              "A": 84,
              "B": 78,
              "C": 71,
              "D": 64,
              "E": 57
            }
          },
          "2": {
            "max": 100,
            "thresholds": {
              "A": 78,
              "B": 73,
              "C": 66,
              "D": 59,
              "E": 52
            }
          },
          "3": {
            "max": 100,
            "thresholds": {
              "A": 80,
              "B": 74,
              "C": 67,
              "D": 60,
              "E": 54
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/740287-business-9609-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 100,
            "thresholds": {
              "A": 75,
              "B": 68,
              "C": 61,
              "D": 54,
              "E": 47
            }
          },
          "2": {
            "max": 100,
            "thresholds": {
              "A": 81,
              "B": 74,
              "C": 67,
              "D": 60,
              "E": 53
            }
          },
          "3": {
            "max": 100,
            "thresholds": {
              "A": 81,
              "B": 74,
              "C": 67,
              "D": 60,
              "E": 53
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/735036-business-9609-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 100,
            "thresholds": {
              "A": 85,
              "B": 77,
              "C": 69,
              "D": 61,
              "E": 54
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/727976-business-9609-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 100,
            "thresholds": {
              "A": 80,
              "B": 74,
              "C": 66,
              "D": 59,
              "E": 52
            }
          },
          "2": {
            "max": 100,
            "thresholds": {
              "A": 80,
              "B": 73,
              "C": 65,
              "D": 57,
              "E": 50
            }
          },
          "3": {
            "max": 100,
            "thresholds": {
              "A": 80,
              "B": 75,
              "C": 68,
              "D": 62,
              "E": 56
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/715950-business-9609-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 100,
            "thresholds": {
              "A": 78,
              "B": 72,
              "C": 66,
              "D": 60,
              "E": 54
            }
          },
          "2": {
            "max": 100,
            "thresholds": {
              "A": 78,
              "B": 70,
              "C": 62,
              "D": 54,
              "E": 46
            }
          },
          "3": {
            "max": 100,
            "thresholds": {
              "A": 75,
              "B": 69,
              "C": 61,
              "D": 54,
              "E": 47
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711722-business-9609-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 100,
            "thresholds": {
              "A": 83,
              "B": 75,
              "C": 67,
              "D": 60,
              "E": 53
            }
          }
        }
      }
    },
    "papers": [
      40,
      60
    ],
    "factors": [
      1,
      1
    ],
    "max": 100
  },
  {
    "code": "9609",
    "subject": "Business",
    "qualification": "A Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/761507-business-9609-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 200,
            "thresholds": {
              "A*": 157,
              "A": 146,
              "B": 135,
              "C": 119,
              "D": 104,
              "E": 89
            }
          },
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 153,
              "A": 143,
              "B": 133,
              "C": 120,
              "D": 107,
              "E": 94
            }
          },
          "3": {
            "max": 200,
            "thresholds": {
              "A*": 155,
              "A": 143,
              "B": 131,
              "C": 116,
              "D": 102,
              "E": 88
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758524-business-9609-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 167,
              "A": 150,
              "B": 133,
              "C": 117,
              "D": 101,
              "E": 86
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/749697-business-9609-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 200,
            "thresholds": {
              "A*": 164,
              "A": 153,
              "B": 142,
              "C": 125,
              "D": 108,
              "E": 91
            }
          },
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 156,
              "A": 146,
              "B": 136,
              "C": 122,
              "D": 108,
              "E": 95
            }
          },
          "3": {
            "max": 200,
            "thresholds": {
              "A*": 159,
              "A": 149,
              "B": 139,
              "C": 124,
              "D": 109,
              "E": 95
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/740287-business-9609-june-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 200,
            "thresholds": {
              "A*": 154,
              "A": 143,
              "B": 132,
              "C": 116,
              "D": 101,
              "E": 86
            }
          },
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 154,
              "A": 143,
              "B": 132,
              "C": 119,
              "D": 106,
              "E": 94
            }
          },
          "3": {
            "max": 200,
            "thresholds": {
              "A*": 161,
              "A": 150,
              "B": 139,
              "C": 124,
              "D": 109,
              "E": 95
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/735036-business-9609-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 168,
              "A": 153,
              "B": 138,
              "C": 121,
              "D": 105,
              "E": 89
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/727976-business-9609-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 200,
            "thresholds": {
              "A*": 159,
              "A": 146,
              "B": 133,
              "C": 117,
              "D": 101,
              "E": 86
            }
          },
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 153,
              "A": 140,
              "B": 127,
              "C": 113,
              "D": 99,
              "E": 85
            }
          },
          "3": {
            "max": 200,
            "thresholds": {
              "A*": 161,
              "A": 151,
              "B": 141,
              "C": 127,
              "D": 114,
              "E": 101
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/715950-business-9609-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 200,
            "thresholds": {
              "A*": 164,
              "A": 152,
              "B": 140,
              "C": 126,
              "D": 112,
              "E": 98
            }
          },
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 149,
              "A": 137,
              "B": 125,
              "C": 111,
              "D": 98,
              "E": 85
            }
          },
          "3": {
            "max": 200,
            "thresholds": {
              "A*": 161,
              "A": 149,
              "B": 137,
              "C": 121,
              "D": 105,
              "E": 89
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711722-business-9609-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 200,
            "thresholds": {
              "A*": 164,
              "A": 149,
              "B": 134,
              "C": 118,
              "D": 102,
              "E": 86
            }
          }
        }
      }
    },
    "papers": [
      40,
      60,
      60,
      40
    ],
    "factors": [
      1,
      1,
      1,
      1
    ],
    "max": 200
  },
  {
    "code": "9708",
    "subject": "Economics",
    "qualification": "AS Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/761529-economics-9708-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 90,
            "thresholds": {
              "A": 49,
              "B": 43,
              "C": 36,
              "D": 30,
              "E": 24
            }
          },
          "2": {
            "max": 90,
            "thresholds": {
              "A": 48,
              "B": 42,
              "C": 36,
              "D": 30,
              "E": 25
            }
          },
          "3": {
            "max": 90,
            "thresholds": {
              "A": 51,
              "B": 43,
              "C": 36,
              "D": 30,
              "E": 24
            }
          },
          "4": {
            "max": 90,
            "thresholds": {
              "A": 49,
              "B": 43,
              "C": 37,
              "D": 31,
              "E": 25
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758527-economics-9708-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 90,
            "thresholds": {
              "A": 56,
              "B": 50,
              "C": 43,
              "D": 37,
              "E": 31
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/749706-economics-9708-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 90,
            "thresholds": {
              "A": 50,
              "B": 46,
              "C": 39,
              "D": 33,
              "E": 27
            }
          },
          "2": {
            "max": 90,
            "thresholds": {
              "A": 47,
              "B": 42,
              "C": 36,
              "D": 31,
              "E": 26
            }
          },
          "3": {
            "max": 90,
            "thresholds": {
              "A": 49,
              "B": 43,
              "C": 36,
              "D": 29,
              "E": 23
            }
          },
          "4": {
            "max": 90,
            "thresholds": {
              "A": 49,
              "B": 44,
              "C": 37,
              "D": 31,
              "E": 25
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/740318-economics-9708-june-2025-grade-threshold-table.pdf",
        "variants": {
          "4": {
            "max": 90,
            "thresholds": {
              "A": 48,
              "B": 41,
              "C": 35,
              "D": 29,
              "E": 23
            }
          },
          "1": {
            "max": 90,
            "thresholds": {
              "A": 48,
              "B": 41,
              "C": 34,
              "D": 27,
              "E": 21
            }
          },
          "2": {
            "max": 90,
            "thresholds": {
              "A": 49,
              "B": 43,
              "C": 36,
              "D": 30,
              "E": 24
            }
          },
          "3": {
            "max": 90,
            "thresholds": {
              "A": 48,
              "B": 40,
              "C": 33,
              "D": 26,
              "E": 20
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/735044-economics-9708-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 90,
            "thresholds": {
              "A": 52,
              "B": 46,
              "C": 39,
              "D": 33,
              "E": 27
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/727986-economics-9708-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 90,
            "thresholds": {
              "A": 48,
              "B": 42,
              "C": 36,
              "D": 30,
              "E": 24
            }
          },
          "2": {
            "max": 90,
            "thresholds": {
              "A": 47,
              "B": 42,
              "C": 35,
              "D": 29,
              "E": 23
            }
          },
          "3": {
            "max": 90,
            "thresholds": {
              "A": 49,
              "B": 43,
              "C": 36,
              "D": 30,
              "E": 24
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/715953-economics-9708-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 90,
            "thresholds": {
              "A": 50,
              "B": 42,
              "C": 34,
              "D": 26,
              "E": 19
            }
          },
          "2": {
            "max": 90,
            "thresholds": {
              "A": 46,
              "B": 40,
              "C": 34,
              "D": 28,
              "E": 23
            }
          },
          "3": {
            "max": 90,
            "thresholds": {
              "A": 48,
              "B": 40,
              "C": 33,
              "D": 26,
              "E": 20
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711725-economics-9708-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 90,
            "thresholds": {
              "A": 53,
              "B": 47,
              "C": 40,
              "D": 34,
              "E": 28
            }
          }
        }
      }
    },
    "papers": [
      30,
      60
    ],
    "factors": [
      1,
      1
    ],
    "max": 90
  },
  {
    "code": "9708",
    "subject": "Economics",
    "qualification": "A Level",
    "sessions": {
      "June 2026": {
        "source": "https://www.cambridgeinternational.org/Images/761529-economics-9708-june-2026-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 180,
            "thresholds": {
              "A*": 124,
              "A": 109,
              "B": 94,
              "C": 82,
              "D": 70,
              "E": 59
            }
          },
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 119,
              "A": 106,
              "B": 93,
              "C": 82,
              "D": 71,
              "E": 60
            }
          },
          "3": {
            "max": 180,
            "thresholds": {
              "A*": 128,
              "A": 111,
              "B": 94,
              "C": 82,
              "D": 70,
              "E": 59
            }
          },
          "4": {
            "max": 180,
            "thresholds": {
              "A*": 119,
              "A": 107,
              "B": 95,
              "C": 83,
              "D": 72,
              "E": 61
            }
          }
        }
      },
      "March 2026": {
        "source": "https://www.cambridgeinternational.org/Images/758527-economics-9708-march-2026-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 131,
              "A": 118,
              "B": 105,
              "C": 91,
              "D": 78,
              "E": 65
            }
          }
        }
      },
      "November 2025": {
        "source": "https://www.cambridgeinternational.org/Images/749706-economics-9708-november-2025-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 180,
            "thresholds": {
              "A*": 126,
              "A": 111,
              "B": 96,
              "C": 85,
              "D": 74,
              "E": 63
            }
          },
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 124,
              "A": 109,
              "B": 94,
              "C": 83,
              "D": 72,
              "E": 61
            }
          },
          "3": {
            "max": 180,
            "thresholds": {
              "A*": 126,
              "A": 110,
              "B": 94,
              "C": 81,
              "D": 68,
              "E": 55
            }
          },
          "4": {
            "max": 180,
            "thresholds": {
              "A*": 128,
              "A": 111,
              "B": 94,
              "C": 82,
              "D": 70,
              "E": 59
            }
          }
        }
      },
      "June 2025": {
        "source": "https://www.cambridgeinternational.org/Images/740318-economics-9708-june-2025-grade-threshold-table.pdf",
        "variants": {
          "4": {
            "max": 180,
            "thresholds": {
              "A*": 115,
              "A": 103,
              "B": 91,
              "C": 80,
              "D": 69,
              "E": 58
            }
          },
          "1": {
            "max": 180,
            "thresholds": {
              "A*": 120,
              "A": 105,
              "B": 90,
              "C": 78,
              "D": 67,
              "E": 56
            }
          },
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 120,
              "A": 107,
              "B": 94,
              "C": 82,
              "D": 71,
              "E": 60
            }
          },
          "3": {
            "max": 180,
            "thresholds": {
              "A*": 121,
              "A": 105,
              "B": 89,
              "C": 77,
              "D": 66,
              "E": 55
            }
          }
        }
      },
      "March 2025": {
        "source": "https://www.cambridgeinternational.org/Images/735044-economics-9708-march-2025-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 123,
              "A": 110,
              "B": 97,
              "C": 83,
              "D": 70,
              "E": 57
            }
          }
        }
      },
      "November 2024": {
        "source": "https://www.cambridgeinternational.org/Images/727986-economics-9708-november-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 180,
            "thresholds": {
              "A*": 125,
              "A": 109,
              "B": 93,
              "C": 82,
              "D": 71,
              "E": 60
            }
          },
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 127,
              "A": 110,
              "B": 93,
              "C": 80,
              "D": 67,
              "E": 55
            }
          },
          "3": {
            "max": 180,
            "thresholds": {
              "A*": 126,
              "A": 110,
              "B": 94,
              "C": 81,
              "D": 68,
              "E": 56
            }
          }
        }
      },
      "June 2024": {
        "source": "https://www.cambridgeinternational.org/Images/715953-economics-9708-june-2024-grade-threshold-table.pdf",
        "variants": {
          "1": {
            "max": 180,
            "thresholds": {
              "A*": 129,
              "A": 112,
              "B": 95,
              "C": 81,
              "D": 68,
              "E": 55
            }
          },
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 116,
              "A": 104,
              "B": 92,
              "C": 81,
              "D": 70,
              "E": 59
            }
          },
          "3": {
            "max": 180,
            "thresholds": {
              "A*": 127,
              "A": 110,
              "B": 93,
              "C": 80,
              "D": 68,
              "E": 56
            }
          }
        }
      },
      "March 2024": {
        "source": "https://www.cambridgeinternational.org/Images/711725-economics-9708-march-2024-grade-threshold-table.pdf",
        "variants": {
          "2": {
            "max": 180,
            "thresholds": {
              "A*": 123,
              "A": 110,
              "B": 97,
              "C": 83,
              "D": 70,
              "E": 57
            }
          }
        }
      }
    },
    "papers": [
      30,
      60,
      30,
      60
    ],
    "factors": [
      1,
      1,
      1,
      1
    ],
    "max": 180
  }
];
