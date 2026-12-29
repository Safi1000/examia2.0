/**
 * The heading shown at the top of an article. Titles are written for Google and run
 * long (median 103 characters), so the page shows the part before the first ": ".
 * Where that part is still over 60 characters, a short one is written here: same
 * search words, no new claim. Title tag, description, lists and Google data keep
 * the full title.
 */
const H1: Record<string, string> = {
  "a-level-a-star-marks-9706-9708-9609": "How many marks do you need for an A*? Grade thresholds",
  "a-level-accounting-9706-international-accounting-standards": "International Accounting Standards for A Level 9706",
  "a-level-accounting-9706-statement-of-cash-flows": "Statement of cash flows for A Level Accounting 9706",
  "a-level-accounting-depreciation-questions": "Depreciation questions for A Level Accounting 9706",
  "as-level-accounting-9706-control-accounts-bank-reconciliation": "Control accounts and bank reconciliation for AS 9706",
  "as-level-accounting-9706-correction-of-errors-suspense": "Correction of errors and suspense accounts for AS 9706",
  "as-level-accounting-9706-marginal-costing-break-even": "Marginal costing and break even for AS Accounting 9706",
  "as-level-economics-9708-8-and-12-mark-answers": "How to write 8 and 12 mark answers in AS Economics 9708",
  "as-level-economics-9708-current-account-balance-of-payments": "Current account of the balance of payments for AS 9708",
  "as-level-economics-9708-price-controls-taxes-subsidies": "Maximum and minimum prices, taxes and subsidies for 9708",
  "as-level-economics-9708-yed-xed-income-cross-elasticity": "YED and XED formulas for AS Economics 9708",
  "cambridge-remark-review-of-marking-is-it-worth-it": "Should you ask for a Cambridge remark?",
  "how-to-get-a-star-igcse-o-level-accounting": "How to get an A* in IGCSE and O Level Accounting",
  "igcse-accounting-partnership-accounts": "Partnership accounts for IGCSE and O Level Accounting",
  "igcse-business-0450-past-papers-for-0264": "Can I use 0450 and 7115 past papers for 0264 and 7081?",
  "igcse-economics-market-failure": "What is market failure? IGCSE 0455 and O Level 2281",
  "igcse-o-level-accounting-capital-and-revenue-expenditure-0452-7707": "Capital and revenue expenditure for IGCSE and O Level",
  "igcse-o-level-accounting-depreciation-and-disposal-0452-7707": "Depreciation and disposal for IGCSE 0452 and O Level 7707",
  "igcse-o-level-accounting-ethics-technology-sustainability-0452-7707": "Ethics, technology and sustainability for 0452 and 7707",
  "igcse-o-level-accounting-income-statement-format": "Income statement format for O Level and IGCSE Accounting",
  "igcse-o-level-accounting-interpreting-ratios-0452-7707": "How to comment on accounting ratios in 0452 and 7707",
  "igcse-o-level-accounting-irrecoverable-debts-allowance-0452-7707": "Irrecoverable debts and the allowance: 0452 and 7707",
  "igcse-o-level-accounting-manufacturing-accounts": "Manufacturing accounts for IGCSE 0452 and O Level 7707",
  "igcse-o-level-accounting-statement-of-financial-position-format": "Statement of financial position format: 0452 and 7707",
  "igcse-o-level-business-application-marks": "How to get application marks in Business 0264 and 7081",
  "igcse-o-level-business-enterprise-growth-and-size-0264-7081": "Enterprise, business growth and size for 0264 and 7081",
  "igcse-o-level-business-recruitment-selection-training-0264-7081": "Recruitment, selection and training for 0264 and 7081",
  "igcse-o-level-economics-current-account-balance-of-payments-0455-2281": "Current account of the balance of payments: 0455 and 2281",
  "igcse-o-level-economics-demand-and-supply": "Demand and supply for IGCSE and O Level Economics",
  "igcse-o-level-economics-production-possibility-curve-0455-2281": "Production possibility curve for IGCSE 0455 and O Level 2281",
  "igcse-o-level-economics-trade-restrictions-globalisation-0455-2281": "Globalisation and trade restrictions for 0455 and 2281",
  "o-level-to-a-level-accounting-business-economics": "O Level to A Level: why your old method stops working",
};

/** The heading on the page: hand written where the title is long, else the title before its first ": ". */
export const articleH1 = (a: { slug: string; title: string }): string => H1[a.slug] ?? a.title.split(": ")[0];

/** The same, without the level and code at the end: "Price elasticity of supply". For links that say what comes next. */
export const articleTopic = (a: { slug: string; title: string }): string =>
  articleH1(a).replace(/(?: for (?:(?:the )?IGCSE|O Level|A Level|AS|AS Level|Business|0\d{3}|[279]\d{3})\b.*| in 0452 and 7707|: \d{4} and \d{4}|\? IGCSE .*)$/, (m) => (m[0] === "?" ? "?" : ""));
