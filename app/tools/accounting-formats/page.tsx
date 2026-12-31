import type { Metadata } from "next";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs } from "@/components/study/StudyBits";
import { RelatedLinks, topicLink, type RelatedLink } from "@/components/study/RelatedLinks";
import { PrintButton } from "@/components/tools/PrintButton";
import { FORMULA_SHEETS } from "@/lib/formula-sheets";
import { mainPage } from "@/lib/near-copies";
import { breadcrumbLd, fitTitle } from "@/lib/seo";
import "./accounting-formats.css";

/**
 * Printable accounting formats for 0452 and 7707. The layouts, names and
 * figures are the ones in content/blog/igcse-o-level-accounting-formats.mdx:
 * change a figure in both places. On paper each format is one A4 page.
 */

const path = "/tools/accounting-formats";
const title = "Accounting Formats PDF: IGCSE 0452 and O Level 7707";
const description =
  "Print every accounting format for IGCSE 0452 and O Level 7707: income statement, financial position, partnership, manufacturing, club and company accounts.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: mainPage(path) },
  openGraph: { title, description, url: path, type: "website", images: ["/opengraph-image"] },
};

/* ---------- The layouts ---------- */

/** label, inner column, outer column, style: h heading, i indented, u line above the inner figure, s line above the outer figure, t final total. */
type Line = [label: string, inner: string, outer: string, style?: "h" | "i" | "u" | "s" | "t"];

function Statement({ title, sub, rows }: { title: string; sub: string; rows: Line[] }) {
  return (
    <table className="af-statement">
      <caption>
        <strong>{title}</strong>
        <span>{sub}</span>
      </caption>
      <thead>
        <tr>
          <th scope="col"><span className="sr-only">Item</span></th>
          <th scope="col">$</th>
          <th scope="col">$</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, inner, outer, style], k) => (
          <tr key={k} className={style ? `af-${style}` : undefined}>
            <td>{label}</td>
            <td>{inner && <span>{inner}</span>}</td>
            <td>{outer && <span>{outer}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Entry = [date: string, details: string, amount: string];
const BLANK: Entry = ["", "", ""];

function EntryCells({ entry: [date, details, amount], credit }: { entry: Entry; credit?: boolean }) {
  const year = /^(\d{4}) (.+)$/.exec(date);
  return (
    <>
      <td className={credit ? "af-credit" : undefined}>
        {year ? <><span className="af-year">{year[1]} </span><span className="af-day">{year[2]}</span></> : <span className="af-day">{date}</span>}
      </td>
      <td>{details}</td>
      <td className="af-money">{amount}</td>
    </>
  );
}

function TAccount({ title, dr, cr, total, after }: { title: string; dr: Entry[]; cr: Entry[]; total: string; after: { dr?: Entry; cr?: Entry } }) {
  return (
    <table className="af-taccount">
      <caption><strong>{title}</strong></caption>
      <colgroup>
        <col className="af-c-date" /><col /><col className="af-c-money" />
        <col className="af-c-date af-c-credit" /><col /><col className="af-c-money" />
      </colgroup>
      <thead>
        <tr>
          <th colSpan={2}>Debit</th><th className="af-money">$</th>
          <th colSpan={2} className="af-credit">Credit</th><th className="af-money">$</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: Math.max(dr.length, cr.length) }, (_, k) => (
          <tr key={k}>
            <EntryCells entry={dr[k] ?? BLANK} />
            <EntryCells entry={cr[k] ?? BLANK} credit />
          </tr>
        ))}
        <tr className="af-total">
          <td /><td /><td className="af-money"><span>{total}</span></td>
          <td className="af-credit" /><td /><td className="af-money"><span>{total}</span></td>
        </tr>
        <tr>
          <EntryCells entry={after.dr ?? BLANK} />
          <EntryCells entry={after.cr ?? BLANK} credit />
        </tr>
      </tbody>
    </table>
  );
}

/** A table with a heading on every column. The last row is the total. */
function Columns({ title, sub, heads, rows, wide }: { title: string; sub?: string; heads: string[]; rows: string[][]; wide?: boolean }) {
  return (
    <table className={wide ? "af-columns af-wide" : "af-columns"}>
      <caption>
        <strong>{title}</strong>
        {sub && <span>{sub}</span>}
      </caption>
      <thead>
        <tr>{heads.map((h, k) => <th key={h} scope="col">{h}{k > 0 && <span>$</span>}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, k) => (
          <tr key={k} className={k === rows.length - 1 ? "af-total" : undefined}>
            {r.map((c, n) => <td key={n}>{n > 0 && c ? <span>{c}</span> : c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Working({ title, rows, total }: { title: string; rows: Array<[string, string]>; total: [string, string] }) {
  return (
    <table className="af-working">
      <caption><strong>{title}</strong></caption>
      <tbody>
        {rows.map(([l, v]) => <tr key={l}><td>{l}</td><td><span>{v}</span></td></tr>)}
        <tr className="af-total"><td>{total[0]}</td><td><span>{total[1]}</span></td></tr>
      </tbody>
    </table>
  );
}

/* ---------- One format, one page ---------- */

type Format = { id: string; name: string; intro: string; body: ReactNode; rules: string[] };

const FORMATS: Format[] = [
  {
    id: "income-statement",
    name: "Income statement",
    intro: "Zara runs a clothing shop. The usual adjustments are already made. From 2027 Cambridge calls this the statement of profit or loss. The layout is the same.",
    body: (
      <Statement
        title="Zara: Statement of profit or loss (income statement)"
        sub="for the year ended 31 March 2026"
        rows={[
          ["Revenue", "120 000", ""],
          ["Less Sales returns", "(2 000)", "118 000"],
          ["Less Cost of sales", "", "", "h"],
          ["Opening inventory", "9 000", "", "i"],
          ["Purchases", "70 000", "", "i"],
          ["Less Purchases returns", "(1 500)", "", "i"],
          ["Carriage inwards", "1 000", "", "i"],
          ["", "78 500", "", "u"],
          ["Less Closing inventory", "(10 500)", "(68 000)", "i"],
          ["Gross profit", "", "50 000", "s"],
          ["Add Other income", "", "", "h"],
          ["Discount received", "600", "", "i"],
          ["Rent received", "2 400", "3 000", "i"],
          ["", "", "53 000", "s"],
          ["Less Expenses", "", "", "h"],
          ["Wages", "18 000", "", "i"],
          ["Rent and rates", "6 000", "", "i"],
          ["Electricity", "2 080", "", "i"],
          ["Loan interest", "420", "", "i"],
          ["Carriage outwards", "800", "", "i"],
          ["Discount allowed", "700", "", "i"],
          ["Irrecoverable debts", "300", "", "i"],
          ["Increase in allowance for irrecoverable debts", "200", "", "i"],
          ["Depreciation: equipment", "2 000", "", "i"],
          ["Depreciation: motor vehicle", "3 000", "(33 500)", "i"],
          ["Profit for the year", "", "19 500", "t"],
        ]}
      />
    ),
    rules: [
      "Carriage inwards goes in cost of sales. Carriage outwards is an expense.",
      "A rise in the allowance is an expense. A fall is added to gross profit as income.",
      "A service business has no cost of sales and no gross profit. Start with fees.",
    ],
  },
  {
    id: "statement-of-financial-position",
    name: "Statement of financial position",
    intro: "This is Zara again, on the last day of the same year. Her profit goes into capital.",
    body: (
      <>
        <Statement
          title="Zara: Statement of financial position"
          sub="at 31 March 2026"
          rows={[
            ["Non-current assets", "", "", "h"],
            ["Equipment at cost", "20 000", "", "i"],
            ["Less Accumulated depreciation", "(6 000)", "14 000", "i"],
            ["Motor vehicle at cost", "15 000", "", "i"],
            ["Less Accumulated depreciation", "(6 000)", "9 000", "i"],
            ["", "", "23 000", "s"],
            ["Current assets", "", "", "h"],
            ["Inventory", "", "10 500", "i"],
            ["Trade receivables", "8 000", "", "i"],
            ["Less Allowance for irrecoverable debts", "(400)", "7 600", "i"],
            ["Other receivables", "", "500", "i"],
            ["Bank", "", "3 900", "i"],
            ["Cash", "", "200", "i"],
            ["", "", "22 700", "s"],
            ["Total assets", "", "45 700", "t"],
            ["Capital", "", "", "h"],
            ["Opening balance", "30 000", "", "i"],
            ["Add Profit for the year", "19 500", "", "i"],
            ["", "49 500", "", "u"],
            ["Less Drawings", "(15 000)", "34 500", "i"],
            ["Non-current liabilities", "", "", "h"],
            ["Bank loan, repayable 2030", "", "6 000", "i"],
            ["Current liabilities", "", "", "h"],
            ["Trade payables", "", "4 800", "i"],
            ["Other payables", "", "400", "i"],
            ["", "", "5 200", "s"],
            ["Total capital and liabilities", "", "45 700", "t"],
          ]}
        />
        <Columns
          title="Non-current assets in three columns"
          sub="You can use this in place of the first part. Head every column."
          heads={["Non-current assets", "Cost", "Accumulated depreciation", "Net book value"]}
          rows={[
            ["Equipment", "20 000", "6 000", "14 000"],
            ["Motor vehicle", "15 000", "6 000", "9 000"],
            ["", "35 000", "12 000", "23 000"],
          ]}
        />
      </>
    ),
    rules: [
      "Prepaid expenses are other receivables. Accrued expenses are other payables.",
      "A bank overdraft is a current liability. It is never a negative current asset.",
      "A loss for the year is taken off capital.",
    ],
  },
  {
    id: "partnership",
    name: "Partnership appropriation and current accounts",
    intro: "Ali and Bina share profits and losses in the ratio 3:2. Capital is $40 000 for Ali and $30 000 for Bina, with 5% interest on capital.",
    body: (
      <>
        <Statement
          title="Ali and Bina: Appropriation account"
          sub="for the year ended 30 June 2026"
          rows={[
            ["Profit for the year", "", "42 000"],
            ["Add Interest on drawings", "", "", "h"],
            ["Ali", "300", "", "i"],
            ["Bina", "200", "500", "i"],
            ["", "", "42 500", "s"],
            ["Less Interest on capital: Ali", "2 000", "", "i"],
            ["Interest on capital: Bina", "1 500", "", "i"],
            ["Salary: Bina", "8 000", "(11 500)", "i"],
            ["Residual profit", "", "31 000", "s"],
            ["Share of profit", "", "", "h"],
            ["Ali (3/5)", "18 600", "", "i"],
            ["Bina (2/5)", "12 400", "31 000", "i"],
          ]}
        />
        <TAccount
          title="Ali: Current account"
          dr={[
            ["2026 Jun 30", "Drawings", "15 000"],
            ["Jun 30", "Interest on drawings", "300"],
            ["Jun 30", "Balance c/d", "6 800"],
          ]}
          cr={[
            ["2025 Jul 1", "Balance b/d", "1 500"],
            ["2026 Jun 30", "Interest on capital", "2 000"],
            ["Jun 30", "Share of profit", "18 600"],
          ]}
          total="22 100"
          after={{ cr: ["2026 Jul 1", "Balance b/d", "6 800"] }}
        />
        <TAccount
          title="Bina: Current account"
          dr={[
            ["2025 Jul 1", "Balance b/d", "600"],
            ["2026 Jun 30", "Drawings", "12 000"],
            ["Jun 30", "Interest on drawings", "200"],
            ["Jun 30", "Balance c/d", "9 100"],
          ]}
          cr={[
            ["2026 Jun 30", "Interest on capital", "1 500"],
            ["Jun 30", "Salary", "8 000"],
            ["Jun 30", "Share of profit", "12 400"],
          ]}
          total="21 900"
          after={{ cr: ["2026 Jul 1", "Balance b/d", "9 100"] }}
        />
        <Statement
          title="Ali and Bina: Statement of financial position (extract)"
          sub="at 30 June 2026"
          rows={[
            ["Capital accounts", "", "", "h"],
            ["Ali", "40 000", "", "i"],
            ["Bina", "30 000", "70 000", "i"],
            ["Current accounts", "", "", "h"],
            ["Ali", "6 800", "", "i"],
            ["Bina", "9 100", "15 900", "i"],
            ["", "", "85 900", "t"],
          ]}
        />
      </>
    ),
    rules: [
      "Interest on a partner's loan is an expense. It does not go in the appropriation account.",
      "Bina starts with a debit balance. She had taken out more than she was owed.",
    ],
  },
  {
    id: "manufacturing-account",
    name: "Manufacturing account",
    intro: "Noor makes furniture. This account finds the cost of the goods made. That cost then takes the place of purchases in the trading section.",
    body: (
      <>
        <Statement
          title="Noor: Manufacturing account"
          sub="for the year ended 30 September 2026"
          rows={[
            ["Cost of raw materials consumed", "", "", "h"],
            ["Opening inventory of raw materials", "6 000", "", "i"],
            ["Purchases of raw materials", "52 000", "", "i"],
            ["Carriage inwards on raw materials", "1 000", "", "i"],
            ["", "59 000", "", "u"],
            ["Less Closing inventory of raw materials", "(7 000)", "52 000", "i"],
            ["Direct wages", "", "38 000", "i"],
            ["Direct expenses (royalties)", "", "2 000", "i"],
            ["Prime cost", "", "92 000", "s"],
            ["Add Factory overheads", "", "", "h"],
            ["Indirect wages", "14 000", "", "i"],
            ["Factory rent", "9 000", "", "i"],
            ["Factory power", "5 000", "", "i"],
            ["Depreciation of factory machinery", "6 000", "34 000", "i"],
            ["", "", "126 000", "s"],
            ["Adjustment for work in progress", "", "", "h"],
            ["Opening work in progress", "4 000", "", "i"],
            ["Less Closing work in progress", "(5 500)", "(1 500)", "i"],
            ["Cost of production", "", "124 500", "t"],
          ]}
        />
        <Statement
          title="Noor: Statement of profit or loss (trading section)"
          sub="for the year ended 30 September 2026"
          rows={[
            ["Revenue", "", "180 000"],
            ["Less Cost of sales", "", "", "h"],
            ["Opening inventory of finished goods", "12 000", "", "i"],
            ["Cost of production", "124 500", "", "i"],
            ["", "136 500", "", "u"],
            ["Less Closing inventory of finished goods", "(10 500)", "(126 000)", "i"],
            ["Gross profit", "", "54 000", "t"],
          ]}
        />
      </>
    ),
    rules: [
      "Prime cost is direct costs only.",
      "Raw materials and work in progress go in the manufacturing account. Finished goods go in the trading section.",
      "Split shared costs such as rent. Only the factory share goes here.",
    ],
  },
  {
    id: "club-accounts",
    name: "Club income and expenditure account",
    intro: "Work out the subscriptions and the refreshments first. Then put both in the main account.",
    body: (
      <>
        <TAccount
          title="Green Valley Cricket Club: Subscriptions account"
          dr={[
            ["2025 Sep 1", "Balance b/d", "300"],
            ["2026 Aug 31", "Income and expenditure", "5 400"],
            ["Aug 31", "Balance c/d", "500"],
          ]}
          cr={[
            ["2025 Sep 1", "Balance b/d", "200"],
            ["2026 Aug 31", "Bank", "5 600"],
            ["Aug 31", "Balance c/d", "400"],
          ]}
          total="6 200"
          after={{ dr: ["2026 Sep 1", "Balance b/d", "400"], cr: ["2026 Sep 1", "Balance b/d", "500"] }}
        />
        <Working
          title="Refreshments working"
          rows={[
            ["Refreshment sales", "4 200"],
            ["Less Cost: 300 opening + 2 400 purchases less 200 closing", "(2 500)"],
          ]}
          total={["Profit on refreshments", "$1 700"]}
        />
        <Statement
          title="Green Valley Cricket Club: Income and expenditure account"
          sub="for the year ended 31 August 2026"
          rows={[
            ["Income", "", "", "h"],
            ["Subscriptions", "5 400", "", "i"],
            ["Profit on refreshments", "1 700", "", "i"],
            ["Donations", "500", "7 600", "i"],
            ["Less Expenditure", "", "", "h"],
            ["Groundsman's wages", "3 600", "", "i"],
            ["Rent of ground", "1 800", "", "i"],
            ["Electricity", "650", "", "i"],
            ["Depreciation of equipment", "900", "", "i"],
            ["Insurance", "350", "(7 300)", "i"],
            ["Surplus for the year", "", "300", "t"],
          ]}
        />
        <Working
          title="Accumulated fund"
          rows={[
            ["Accumulated fund at 1 September 2025", "15 000"],
            ["Add Surplus for the year", "300"],
          ]}
          total={["Accumulated fund at 31 August 2026", "$15 300"]}
        />
      </>
    ),
    rules: [
      "A club has a surplus or a deficit, never a profit. Its capital is the accumulated fund.",
      "Use revenue items only. Adjust them for accruals and prepayments.",
    ],
  },
  {
    id: "limited-company",
    name: "Limited company",
    intro: "Rana Limited made a profit of $38 000. It paid a dividend of $16 000 and moved $10 000 to the general reserve.",
    body: (
      <>
        <Columns
          wide
          title="Rana Limited: Statement of changes in equity"
          sub="for the year ended 30 September 2026"
          heads={["Details", "Share capital", "General reserve", "Retained earnings", "Total"]}
          rows={[
            ["At 1 October 2025", "200 000", "30 000", "45 000", "275 000"],
            ["Profit for the year", "", "", "38 000", "38 000"],
            ["Dividends paid", "", "", "(16 000)", "(16 000)"],
            ["Transfer to general reserve", "", "10 000", "(10 000)", ""],
            ["At 30 September 2026", "200 000", "40 000", "57 000", "297 000"],
          ]}
        />
        <Statement
          title="Rana Limited: Statement of financial position (extract)"
          sub="at 30 September 2026"
          rows={[
            ["Equity", "", "", "h"],
            ["Ordinary share capital", "200 000", "", "i"],
            ["General reserve", "40 000", "", "i"],
            ["Retained earnings", "57 000", "297 000", "i"],
            ["Non-current liabilities", "", "", "h"],
            ["6% Debentures (2032)", "", "50 000", "i"],
          ]}
        />
      </>
    ),
    rules: [
      "The last row of the first table becomes the equity section of the second.",
      "Dividends are never an expense. They go in the statement of changes in equity.",
      "Debenture interest is an expense. It is $3 000 here. The debentures are a non-current liability.",
    ],
  },
];

/** Keeps a figure such as 40 000 on one line. */
const figures = (t: string) => t.replace(/(\d) (?=\d{3}\b)/g, "$1\u00a0");

/* ---------- Links ---------- */

/** One topic page per syllabus holds both the income statement and the statement of financial position questions. */
const soleTrader = (code: string, name: string): RelatedLink[] => {
  const l = topicLink(code, "5.1");
  return l ? [{ href: l.href, label: `${name} income statement and financial position questions` }] : [];
};

const LINKS: RelatedLink[] = [
  { href: "/blog/igcse-o-level-accounting-formats", label: "Accounting formats explained, with practice" },
  ...["0452", "7707"].flatMap((code) => FORMULA_SHEETS.filter((f) => f.code === code)).map((f) => ({ href: `/tools/formula-sheet/${f.slug}`, label: `${f.syllabus.name} formula sheet` })),
  ...soleTrader("0452", "IGCSE 0452"),
  ...soleTrader("7707", "O Level 7707"),
];

const pill =
  "inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-4 text-base font-semibold text-foreground transition-colors duration-200 hover:border-white/[0.28] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export default function AccountingFormatsPage() {
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: "Accounting formats", path }])} />
      <div className="af-page mx-auto max-w-3xl px-5 pb-20 pt-14 md:pt-20">
        <div className="af-noprint">
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Free tools", href: "/tools" }, { name: "Accounting formats" }]} />
        </div>

        <div className="af-sheet">
          <h1 className="mt-8 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">
            Accounting formats for IGCSE 0452 and O Level 7707
          </h1>
          <div className="af-noprint">
            <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
              Every layout you need, filled in with figures that add up. Print it and keep it next to you when you practise.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <PrintButton label="Print or save as PDF" what="accounting-formats" />
              <p className="web-only text-sm font-semibold text-muted-foreground">Six A4 pages, one for each format</p>
            </div>
            <nav aria-label="Formats on this page" className="mt-10">
              <ul className="flex flex-wrap gap-2">
                {FORMATS.map((f) => (
                  <li key={f.id}><a href={`#${f.id}`} className={pill}>{f.name}</a></li>
                ))}
              </ul>
            </nav>
          </div>

          {FORMATS.map((f, k) => (
            <section key={f.id} id={f.id} aria-labelledby={`${f.id}-h`} className="af-format">
              <h2 id={`${f.id}-h`}>{f.name}</h2>
              <p className="af-intro">{figures(f.intro)}</p>
              {f.body}
              <ul className="af-rules">
                {f.rules.map((r) => <li key={r}>{figures(r)}</li>)}
              </ul>
              <p className="af-foot">
                <span>hamzateaches.com</span>
                <span>Page {k + 1} of {FORMATS.length}</span>
              </p>
            </section>
          ))}
        </div>

        <div className="af-noprint">
          <RelatedLinks links={LINKS} chevron />
        </div>
      </div>
    </MarketingShell>
  );
}
