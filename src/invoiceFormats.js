// Invoice document formats. "standard" is the Hours layout; "bilingual" is the client
// format: the client's own layout, or the built-in English / Ukrainian one.

import { getBillingProfile } from './utils.js';

export const INVOICE_FORMAT_OPTIONS = [
  { value: 'standard', label: 'Hours format' },
  { value: 'bilingual', label: 'Client format' },
  { value: 'both', label: 'Both formats' },
];

export const DEFAULT_BILINGUAL_LINE = 'Виконані роботи згідно переліку завдань клієнта / Completed work according to the client’s backlog.';

export const emptyClientInvoiceFormat = {
  defaultTemplate: 'standard',
  layout: 'builtin',
  customHtml: '',
  legalName: '',
  representative: '',
  representativeUk: '',
  bankDetails: '',
  agreement: '',
  agreementUk: '',
  services: '',
  servicesUk: '',
  lineText: '',
};

export function clientInvoiceFormat(client) {
  return { ...emptyClientInvoiceFormat, ...(client?.invoiceFormat || {}) };
}

export function invoiceTemplate(invoice, client) {
  const template = invoice?.template || clientInvoiceFormat(client).defaultTemplate;
  return INVOICE_FORMAT_OPTIONS.some((option) => option.value === template) ? template : 'standard';
}

// The number printed on the client-format invoice. Clients usually count their own
// sequence, so it is stored separately from the Hours invoice number.
export function clientInvoiceNumber(invoice) {
  const custom = String(invoice?.clientNumber || '').trim();
  return custom || String(invoice?.number ?? '').padStart(3, '0');
}

export function nextClientInvoiceNumber(invoices, clientId) {
  const clientInvoices = invoices.filter((invoice) => invoice.clientId === clientId);
  // Numbers entered by hand continue their own sequence; otherwise count this client's invoices.
  const entered = clientInvoices
    .map((invoice) => Number.parseInt(String(invoice.clientNumber || '').trim(), 10))
    .filter(Number.isFinite);
  const next = entered.length ? Math.max(...entered) + 1 : clientInvoices.length + 1;
  return String(next).padStart(3, '0');
}

// Invoices keep a snapshot of the billing profile. Details added to the profile later
// (Ukrainian wording, for example) fill the gaps without overriding the snapshot.
export function invoiceBillingProfile(invoice, settings) {
  const live = (settings?.billingProfiles || []).find((profile) => profile.id === invoice?.billingProfileId)
    || getBillingProfile(settings, invoice?.billingProfileId)
    || {};
  const snapshot = invoice?.billingProfile || {};
  const merged = { ...live };
  Object.entries(snapshot).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) merged[key] = value;
  });
  // The signature image is never copied into invoices; it always comes from the profile.
  merged.signature = live.signature || '';
  return merged;
}

// Billing profile fields saved with an invoice. The signature image stays out of the
// snapshot so the ledger does not grow by one image per invoice.
export function billingProfileSnapshot(profile) {
  if (!profile) return null;
  const { signature, ...rest } = JSON.parse(JSON.stringify(profile));
  return rest;
}

export function invoiceServicePeriod(invoice) {
  return {
    start: invoice?.servicePeriodStart || invoice?.periodStart || invoice?.issued,
    end: invoice?.servicePeriodEnd || invoice?.periodEnd || invoice?.issued,
  };
}
