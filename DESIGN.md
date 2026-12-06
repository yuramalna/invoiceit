# Hours design system

## Direction

Hours is an editorial work ledger: warm paper, warm near-black ink, hairline rules, and a dense but calm application frame. The editorial quality comes from typography and composition rather than decoration.

## Color

- Page and structural surfaces use the `paper` ramp from `--paper-25` through `--paper-300`.
- Text and rules use the `ink` ramp; pure black is not used.
- Pine is structural: primary actions, focus, selection, and historical chart data.
- Terracotta means time is actively running. It is not a general accent.
- Client colors appear only as small identity dots and progress fills.
- Status colors always accompany a text label.

The canonical values live in `Hours Design System/tokens/colors.css`.

## Typography

- Archivo carries display and interface text at regular, medium, and semibold weights.
- Martian Mono carries every duration, count, rate, amount, date-like figure, and file size.
- Product typography uses fixed sizes. Headings are tightly tracked but never tighter than the supplied token values.
- Labels are 10.5px uppercase with 0.1em tracking and are reserved for metadata, table headings, and compact section context.

## Spacing and layout

- The system uses a 4px base grid.
- Desktop uses a 232px sidebar, 60px top bar, 40px page gutter, and an optional 300px detail rail.
- Related controls use 8–16px gaps; major blocks use 32–64px separation.
- Data tables remain ledger-like on wide screens and become readable record groups on narrow screens. The Entries ledger keeps date as an explicit row field; day grouping is reserved for the Today timeline.
- Mobile replaces the sidebar with a persistent bottom navigation and keeps the timer within easy reach.

## Shape and elevation

- Controls use a 5px radius, cards 8px, dialogs 14px.
- Cards use a hairline border with no decorative shadow.
- Shadows are shallow and warm, reserved for floating timers, dialogs, toasts, and the invoice sheet.
- Pressed controls change color or shadow; they never scale.

## Motion

- Motion is limited to 80–280ms state transitions, a 4px fade-up for temporary UI, and the running timer pulse.
- No springs, bounce, page choreography, or skeleton shimmer.
- Reduced-motion preferences disable non-essential movement.

## Components

The production application consumes the canonical bundle in `Hours Design System/_ds_bundle.js` and the token entry point in `Hours Design System/styles.css`. Core patterns include Button, Input, Select, Dialog, Tabs, DataTable, Card, StatTile, ProgressBar, Timer, Duration, TimeEntryRow, SidebarNav, Toast, and Badge.

## Content

Use sentence case, short factual labels, and middle dots for metadata separation. Billing durations use decimal hours to two places; active tracking uses `HH:MM:SS`. Currency includes a symbol and two decimals. Empty states explain the next action without congratulating the user.

Billing settings avoid industry shorthand. Use “Payment due” instead of “Net days,” and “Monthly hour limit” instead of “Budget.” Both controls explain when they matter; the hour limit remains optional because not every engagement is a retainer or capped contract.

Invoice editing separates tracked time from additional items. Additional items use the familiar description, quantity, and unit-price pattern so equipment, expenses, licenses, and fixed fees can coexist with hourly work without changing the time ledger.

Entry duplication is review-first: “Duplicate” opens a prefilled new-entry dialog, while “Edit” continues to modify the original. A copy keeps the work details but receives a new identity and never inherits invoice linkage.

Work dates are a per-invoice presentation option and default to visible. They appear as a compact Date column for tracked-time rows in both preview and print; web-only navigation controls, including the skip link, are always excluded from printed invoices.

Invoices can be presented in two formats. The Hours format is the default. The client format is a plain two-column English / Ukrainian document for clients who require it: it deliberately leaves the Hours visual language (black rules, Arial, no accent color) because it must match what the client's accounting expects. The client format is rendered from a template, so each client can keep the built-in English / Ukrainian layout or carry a custom layout of its own: HTML with `{{placeholders}}`, edited in the client profile next to a live preview and a placeholder reference. A new custom layout starts as a copy of the built-in one. Scripts, form controls, and outside resources are stripped before a layout is shown or printed, and a layout with a mistake shows the reason instead of a broken document. Client-specific wording lives on the client; the sender's Ukrainian wording and signature image live on the billing profile, and the signature is never copied into invoice snapshots. The client format carries its own per-client invoice number and an optional service period that overrides the dates derived from tracked time.

Invoice downloads make the document purpose explicit. The PDF action offers the Hours format, the client format, both formats in one PDF, or a time report, and marks the format set on the invoice. Time reports preserve the invoice's historical sender identity and service period, then show only dated tracked work, project context, hours, and total hours; billing parties, payment accounts, rates, amounts, taxes, and non-time items remain exclusive to the invoice.

Entry forms protect in-progress work: backdrop clicks do not dismiss add, edit, or duplicate dialogs, while the explicit close and Cancel actions remain available. The entries ledger keeps Client and Project as separate sortable fields and filters by client, project, and date (this week, this month, last month, this year, or a custom range). It shows a total for the visible page and, when results span several pages, a second total for everything that matches. Monetary totals stay grouped by currency instead of combining unlike currencies.

The Entries ledger opens on Unbilled, because the next thing to do with work is bill it. Filters last for the browser session, so moving between screens keeps the current view while a fresh visit starts on Unbilled again; the page size is remembered on the device. A single “Clear filters” action appears only when a filter is active.

New entries start on the client and project used last time, and each client remembers its own last project. A client filter on the Entries ledger takes precedence, since adding work from a filtered ledger means work for that client. “Save and add another” keeps the dialog open with the client, project, date, and billable choice in place and moves the start time to where the saved entry ended.

The Entries calendar is a compact month ledger, not a scheduling surface. On desktop it belongs to the lower sidebar so the work ledger remains an uninterrupted reading surface; below the desktop navigation breakpoint it returns inline above the ledger controls. It mirrors the active tab, search, client, and project filters; filled dates use a restrained activity mark whose length reflects logged time within the visible month. Month navigation stays local to the calendar. Selecting any date begins a new entry with that date prefilled.

Entry forms preserve day context. A compact “already logged” ledger beneath the form lists the selected date’s existing tasks, time spans, and hours, with a daily total that updates whenever the date field changes. Editing excludes the current record from that context; duplication keeps the source visible because it would become an additional record.

Pagination supports 10, 25, 50, 100, and All where a ledger can grow indefinitely, with first, previous, numbered, next, and last page controls; narrow screens fall back to “Page x of y.” The Entries header checkbox selects the current visible page. Once anything is selected, a summary bar states the count, hours, and amount of the selection and offers “Select all N matching” as an explicit step, so records on unseen pages are never selected silently.

The invoice tracked-time picker keeps its compact eight-row default but can expand to 25, 50, 100, or All. Its optional project filter appears only when the selected client has eligible time in more than one project, and “Select page” always follows the currently visible search and project result.

The report’s Work completed ledger follows the same read pattern as Entries: consistent Date, Task, Client, Project, Hours, and Amount columns; two-way sorting; pagination; and visible-page totals. It remains read-only and inherits the report-level period and client filters.

Authentication is a single-account self-hosted flow. A new instance asks once for a username and password; returning sessions use the same compact ledger-opening surface. Account setup explicitly reassures existing installations that ledger data remains in SQLite. Password changes and sign-out live with instance settings, while secrets never appear in settings fields.

Client and project deletion protects the paper trail. Unused clients can be removed from the Clients ledger with confirmation and immediate undo. Clients referenced by entries or invoices remain visible, and the dialog explains the exact linked-record counts. Projects can be removed while editing a client only when no entry uses them and at least one project remains.
