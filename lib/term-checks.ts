// Original classroom examples. The question changes one condition before the answer is shown.
export const termChecks: Record<string, [string, string, string]> = {
  "opportunity-cost": [
    "You have one free hour. You choose football. Your second choice was to earn $8 tutoring and your third was to watch a film. The tutoring is what you gave up.",
    "What if the pupil cancels before you choose?",
    "The film becomes the next best available alternative. The $8 was no longer available."
  ],
  gdp: [
    "A local farmer sells wheat for $40 to a local baker. The baker sells the bread to households for $100 in the same year. Together they add $100 to GDP, assuming no other inputs.",
    "Why would $140 be too high?",
    "The $100 already includes the wheat. Add $40 of farm output to $60 of value added by the baker."
  ],
  "economies-of-scale": [
    "A bakery doubles its long-run output from 500 to 1,000 loaves. Its weekly cost rises from $600 to $900. Cost per loaf falls from $1.20 to $0.90.",
    "What if the new cost is $1,300?",
    "Each loaf now costs $1.30. With input prices unchanged, the higher long-run average cost shows diseconomies of scale."
  ],
  monopoly: [
    "Only one company supplies piped water in a town. Another supplier would have to build a second network of pipes. That cost makes entry difficult.",
    "Can the supplier sell any quantity at any price?",
    "No. A higher price may reduce the quantity customers demand. The firm still faces a demand curve."
  ],
  externalities: [
    "A delivery costs a shop $6. Its van also delays other drivers, costing them $2 in lost time. The social cost is $8 if there are no other costs.",
    "Which part is the external cost?",
    "The $2 falls on drivers outside the transaction. The shop already bears the $6."
  ],
  "division-of-labour": [
    "Three workers used to make whole shirts. Now one cuts cloth, one sews and one packs. Output rises from 24 to 36 shirts in the same shift.",
    "How much did output per worker rise?",
    "From 8 to 12 shirts. The increase is 4 ÷ 8 × 100 = 50%."
  ],
  "monetary-policy": [
    "After a central bank rate rise, a bank raises the interest rate on a variable-rate business loan. Borrowing to buy new machinery now costs more.",
    "Why might investment stay unchanged?",
    "The business may have already fixed its borrowing rate or may expect enough extra revenue to cover the higher cost."
  ],
  "supply-side-policy": [
    "Training helps a repair shop finish six jobs per worker each day instead of five. With the same workforce it can now produce more.",
    "Does that guarantee more repairs are sold?",
    "No. Productive capacity has risen, but the shop still needs customers to place orders."
  ],
  "money-supply": [
    "An economy holds $300 in currency outside banks and $700 in current accounts. A measure that includes just these two items totals $1,000.",
    "What happens when someone deposits $50 of that cash?",
    "Cash falls to $250 and deposits rise to $750. The total stays at $1,000 before any further transactions."
  ],
  liquidity: [
    "A shop has $6,000 in inventory and $2,000 in cash. It owes suppliers $4,000 this month. Its current ratio is 2 to 1.",
    "What if none of the inventory sells in time?",
    "Cash covers only half the bill. The liquid ratio is $2,000 ÷ $4,000 = 0.5 to 1."
  ],
  "working-capital": [
    "A café has current assets of $9,000 and current liabilities of $5,500. Working capital is $3,500.",
    "It pays a supplier $1,000 from the bank. What changes?",
    "Both figures fall by $1,000. Working capital stays at $3,500 because $8,000 − $4,500 = $3,500."
  ],
  "market-segmentation": [
    "A bus company offers a weekday pass to commuters and a weekend pass to visitors. It groups passengers by how they use the service.",
    "What evidence would justify the weekend pass?",
    "Ticket records showing many visitors make several weekend trips would support the offer. The company should also check what they will pay."
  ],
  stakeholders: [
    "A factory adds a night shift. Owners may earn more from extra output, while nearby residents face noise after midnight.",
    "How could the factory address the conflict?",
    "Move noisy loading to daylight hours. Residents get quieter nights while indoor production can continue."
  ],
  franchise: [
    "A café owner pays a brand a royalty of 5% of monthly sales. Sales reach $12,000, so the royalty is $600.",
    "What if profit before the royalty is only $400?",
    "The royalty still depends on sales. Paying $600 turns the $400 profit into a $200 loss."
  ],
  "limited-liability": [
    "In a classroom example, a shareholder pays $800 in full for shares. The company fails owing $5,000. The shares become worthless.",
    "How much of the investment is lost?",
    "The full $800. Assuming no personal guarantee, the shareholder does not have to cover the remaining company debts."
  ],
  "just-in-time": [
    "A bakery arranges for flour to arrive just before each morning shift. It uses less storage space and ties up less cash in inventory.",
    "Why might a two-hour delivery delay be expensive?",
    "Without spare flour the ovens stand idle. The bakery may miss the morning rush even if every loaf is baked later."
  ],
  "sole-trader": [
    "One person owns a florist and employs four assistants. The owner keeps the profit and makes the final decisions.",
    "Does hiring a fifth assistant change the ownership?",
    "No. There is still one owner. An employee earns wages without becoming a partner."
  ],
  contribution: [
    "", "Using the mug example, how many extra sales cover another $300 of fixed costs?",
    "Each extra mug contributes $3. Selling 100 more covers $300, assuming the price and variable cost per unit stay the same."
  ],
  goodwill: [
    "A buyer pays $90,000 for a business. Identifiable assets have a fair value of $100,000 and liabilities are $25,000. Net assets are $75,000. Goodwill is $15,000.",
    "What if the same assets are revalued upwards by $4,000 before purchase?",
    "With the price unchanged, net assets become $79,000. Goodwill falls to $11,000."
  ],
  "net-book-value": [
    "A van cost $18,000. Accumulated depreciation is $7,500. Its net book value is $10,500.",
    "The van sells for $9,800 today. Profit or loss?",
    "A $700 loss on disposal. Compare the proceeds with $10,500, the carrying amount at the date of sale."
  ],
  "net-realisable-value": [
    "A damaged desk could sell for $110 after $15 of repairs. Selling it costs another $5. Its net realisable value is $90.",
    "What amount goes into inventory if the desk cost $96?",
    "Use $90, the lower of cost and net realisable value. The write-down is $6."
  ],
  "credit-note-and-debit-note": [
    "A shop returns $60 of damaged goods from a $500 credit purchase. It sends the supplier a debit note requesting a reduction. The supplier accepts and issues a credit note.",
    "How much does the shop now owe?",
    "The credit note reduces the amount payable to $440. The two documents refer to one return, so deduct $60 once."
  ],
  "direct-and-indirect-costs": [
    "A tailor uses $30 of cloth for one suit. The workshop rent of $900 covers all jobs. The cloth can be traced to that suit. The rent is shared.",
    "Is a supervisor’s salary direct labour for that suit?",
    "If the supervisor oversees every job and the time cannot be traced to one suit, treat the salary as indirect labour."
  ],
  "fixed-and-variable-costs": [
    "A kitchen pays $600 monthly rent and spends $2 on ingredients per meal. At 300 meals, total cost is $1,200.",
    "What is the average cost at 600 meals?",
    "Total cost is $600 + $1,200 = $1,800. Divide by 600 to get $3 per meal. Rent per meal has halved."
  ],
  "mark-up-and-margin": [
    "A bag costs $80 and sells for $100. Gross profit is $20. Mark-up is $20 ÷ $80 = 25%. Margin is $20 ÷ $100 = 20%.",
    "What selling price gives a 20% mark-up on the same bag?",
    "Add 20% of $80 to the cost. The selling price is $96, giving $16 gross profit."
  ],
  "bonus-issue-and-rights-issue": [
    "An investor owns 400 shares. A one-for-four bonus issue gives the investor 100 extra shares without payment.",
    "What if the company instead offers one right for every four shares at $2 per new share?",
    "Taking up all 100 new shares costs $200. The rights issue brings cash into the company."
  ],
  "time-value-of-money": [
    "At a discount rate of 10% a year, $121 received in two years is worth $121 ÷ 1.10² = $100 today.",
    "What is the net present value if the project costs $95 today?",
    "With no other cash flows, subtract the initial investment from the present value. NPV = $100 − $95 = $5."
  ]
};
