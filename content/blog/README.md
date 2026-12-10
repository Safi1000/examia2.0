# How to add an article

1. Copy `igcse-accounting-trial-balance.mdx` and rename it. The file name becomes the web address: `my-new-topic.mdx` → hamzateaches.com/blog/my-new-topic. Use lowercase and dashes.
2. Edit the `meta` block at the top: title, description (about 155 characters), subject (Accounting, Business or Economics), level (O Level / IGCSE, AS Level or A2 Level), code, type (Topic, Exam technique or Past paper) and date (yyyy-mm-dd).
3. Write in plain Markdown: `##` for headings, `-` for bullets, `**bold**`, tables with `|`.
4. Put `<BookingBox />` on its own line after the first main section. The end-of-article booking box is added automatically.
5. Optional: `<Tip>…</Tip>` for an exam tip box.
5b. Pictures: use the diagram kit below for every idea that has a shape. See `_kit-sample.mdx` for every part with real figures.
6. Files starting with `_` are drafts and are not published.

Past papers: quote question numbers and short extracts only, and link to the official paper. Never paste a full paper or mark scheme.

## The diagram kit (added 10 Dec 2026)

Pictures drawn the way they must look in the exam: original curves grey, the change gold. All of them work with JavaScript off. Code: `components/blog/kit/`. Live example of every part: `_kit-sample.mdx` (never published).

**Economics diagrams**

- `<Cross />` demand and supply crossing. Add values: `p1="$3" q1="600"`.
- `<Cross shift="down-right" p1="$3" q1="600" p2="$4" q2="800" />` a shift. `shift` is `down-right`, `down-left` (the falling curve: demand, AD) or `up-right`, `up-left` (the rising curve: supply, SRAS). Labels become D1, D2 by themselves.
- `<Cross x="Real GDP" y="Price level" down="AD" up="SRAS" shift="up-left" />` any two curve market: AD and AS, labour (`y="Wage rate"`), currencies.
- `<Cross gap high="$4" low="$2" />` surplus above and shortage below the equilibrium.
- `<Cross control="max" />` or `control="min"` a maximum or minimum price with its shortage or surplus. `controlLabel="Minimum wage"` renames it.
- `<Cross shift="up-left" marks />` the 4 mark diagram with numbered gold marks.
- `caption="..."` under any diagram; `label="..."` replaces the description read by screen readers.
- `<MoveVsShift />` (or `curve="supply"`) movement along vs shift, with extends, contracts, increases, decreases.
- `<FourShifts />` the four single shifts. For AD and AS: `x="Real GDP" y="Price level" down="AD" up="SRAS" downName="AD" upName="SRAS" price="Price level" quantity="real GDP"`.
- `<DrawSteps />` tap through the 8 drawing steps. Same `shift`, `x`, `y`, `down`, `up` options; `steps={["...8 lines..."]}` rewords them.
- `<PPC points="A:in B:on C:out" />` and `<PPC shift="out" />` production possibility curve.
- `<Elasticity />` steep vs flat demand with the same price rise; `kinds="perfectly-inelastic inelastic unitary elastic perfectly-elastic"` picks panels; `curve="supply"` for PES.

**Accounting**

- `<TAccount title="Rent payable account" dr={[["2025 Jul 1", "Balance b/d", "750"]]} cr={[...]} total="9 000" after={{ cr: [["2026 Jul 1", "Balance b/d", "1 500"]] }} />` a ledger account. Both sides line up, totals level.
- `<Statement title="Income statement" sub="for the year ended 30 June 2026" rows={[["Revenue", "", "48 000"], ["Less Cost of sales", "", "", "h"], ["Opening inventory", "3 000", "", "i"], ["Gross profit", "", "20 000", "s"], ["Profit for the year", "", "4 500", "t"]]} />` a statement in exam layout: two money columns; style h heading, i indented, si line above the inner figure, s line above the outer figure, t final total.
- `<Sum rows={[["July, paid last year", "750"]]} gold={[3]} total={["Rent for the year", "$9 000"]} />` a short working; `gold` picks out row numbers.
- `<Formula name="Current ratio" top="Current assets" bottom="Current liabilities" />`; add `times="100"` for a percentage, `note="..."` for a line under it.
- `<MonthStrip months="Jul Aug ... Jun" marks="p n n n n n n n n n g g" p="Paid last year" n="Paid this year" g="Not paid yet: accrual" />` one letter per month.
- `<Quadrant cols={["Late", "Early"]} rows={["Expense", "Income"]} cells={[{ title, note, tag, gold }, ...4]} />` a two by two idea.

**Any subject**

- `<Steps>` with `<Step title="...">text</Step>` inside: numbered worked example steps. `<Big>$4 and 800 kg</Big>` for the answer.
- `<Pair>` with two `<Half title="...">text</Half>`: two things side by side.
- `<Mistakes>` with `<Mistake wrong="..." right="..." source="0455 June 2025" />` rows: examiner report mistakes as wrong and right pairs.
- `<Answer>text</Answer>` after a practice question: hidden until the student taps "Show answer".

Leave a blank line before and after each block. Keep the FAQ as plain headings and text (Google reads it).
