# Statement import: design

**Why:** typing in every payment is slow, especially on a phone. Uploading a bank statement about once a month should replace most of it.

## What the user does

1. Activity → **Import statement** → choose a PDF or CSV (Meezan or HBL). A locked PDF asks for its password.
2. Reviews what was found. Ordinary purchases, bills and income are ticked. Everything else sits in labelled groups, unticked. Tap a row to change its description, category or direction.
3. Presses **Add N entries**. Nothing is saved before this. **Undo import** removes the whole batch, straight away or later from Settings.

```
Meezan · 1–31 Aug          ✓ Matches closing balance
Ready to add (41)                    [Select all]
 ☑ 12 Aug  Food Panda     Food & Dining    −2,850
 ☑ 14 Aug  Jazz Prepaid   Utilities          −500
▸ To and from people (6)             0 selected
▸ Between your own accounts, and cash (3)
▸ Already added? (2)
▸ Cancelled out (2)
            [ Add 41 entries ]
```

## Rules

- **Groups.** Each row lands in the first that matches:
  1. *Already added?*: imported before, or a hand-typed entry has the same direction and amount within 2 days.
  2. *Cancelled out*: a payment and its reversal.
  3. *Between your own accounts, and cash*: the other party has the account holder's name, or it is an ATM withdrawal or own cash deposit. Cash is entered by hand when spent, so counting the withdrawal would double it.
  4. *To and from people*: other person-to-person transfers and deposits.
  5. *Ready to add*: everything else, including credit-card bill payments, tax and bank charges.
- **Only group 5 starts ticked.** Large transfers to and from people would otherwise swamp the spending totals. Every group can be ticked whole or row by row.
- **Categories:** the user's latest entry with the same description wins, then a short keyword list, then Others / Other income.
- **Self-check:** opening balance + all rows must equal the closing balance. If not, warn at the top of the review.
- **Privacy:** the file is read in the browser and never uploaded. The password is never stored or logged. Only entries the user adds are saved.

## Goals, non-goals, anti-goals

- Goals: Meezan PDF and CSV, HBL PDF; fast on a phone; safe to import overlapping statements.
- Non-goals: bank emails (next project, same review screen), other banks, scanned PDFs, credit-card statements, automatic posting, currency conversion.
- Anti-goals: silent double counting, silently dropped rows, inflated spending.

## Findings that shaped this

- Sample statements parse completely, and their rows add up to the closing balance. Two printed running balances in the HBL sample are wrong, so the check uses totals and never individual running balances.
- The same Meezan transaction is recognisable across its CSV and PDF by date + amount + balance + description. Date + amount + balance alone is not unique.
- The app loads transactions in one request, which Supabase caps at 1,000 rows by default. A year of HBL is over 800, so loading must be paged or older entries would vanish from totals.
- The app reloads itself after a deploy unless a dialog is open. An open review must block that too.

## Approaches

| Approach | Trade-off |
|---|---|
| **Per-bank readers in the browser (chosen)** | Private, free, checkable against the balance. Each new bank needs a small reader. |
| AI reads the statement on a server | Handles any bank, but sends full statements to a third party, costs per use, and can misread amounts. |
| Bank emails first | Least effort later, but needs mailbox access or forwarding, and misses whatever the bank does not email. |

The user approved statement upload first, with emails later using the same review list.

## Left to the builder

Spacing, motion and icon choices within the existing "Ink & Saffron" look, dark mode first.
