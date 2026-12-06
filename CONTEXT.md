# Hours

Hours is a private work ledger that turns client work and direct charges into invoices.

## Language

**Time entry**:
A tracked span of work associated with a client and project.
_Avoid_: Task, time report

**Invoice item**:
A charge listed on an invoice.
_Avoid_: Row, record

**Time item**:
An invoice item generated from a billable time entry, with hours as its quantity.
_Avoid_: Time report

**Additional item**:
An invoice item entered directly on a draft for goods, expenses, licenses, or fixed fees; it has no time entry.
_Avoid_: Manual charge, expense

**Hours format**:
The default invoice document, laid out in the Hours visual language.
_Avoid_: Standard template, our template

**Client format**:
The invoice document laid out the way a particular client requires. It presents the same invoice as the Hours format, using either the built-in two-column English / Ukrainian layout or that client's custom layout.
_Avoid_: Custom template, bilingual template

**Client invoice number**:
The number printed on the client format, counted per client and kept separately from the Hours invoice number.

**Custom layout**:
A client's own template for the client format, written as HTML with placeholders and stored on the client.
_Avoid_: Custom invoice, invoice view
