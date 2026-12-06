// Client-format invoices are rendered from a template: HTML with {{placeholders}}.
// Every client can use the built-in English / Ukrainian template or carry its own.

import {
  DEFAULT_BILINGUAL_LINE,
  clientInvoiceFormat,
  clientInvoiceNumber,
  invoiceBillingProfile,
  invoiceServicePeriod,
} from './invoiceFormats.js';
import {
  entryAmount,
  entrySeconds,
  formatDate,
  formatDecimalHours,
  formatMoney,
  getClient,
  getProject,
  invoiceItemAmount,
} from './utils.js';
import {
  amountInEnglish,
  amountInUkrainian,
  currencyNameEnglish,
  currencyNameUkrainian,
  longDateEnglish,
  longDateUkrainian,
} from './words.js';

/* ---------- Template language ----------
   {{name}}            a value, HTML-escaped
   {{#name}}…{{/name}} repeats for each item of a list, or shows once when the value is not empty
   {{^name}}…{{/name}} shows only when the value is empty
   {{.}}               the current item inside a list of plain values                              */

const TAG = /\{\{\s*([#^/]?)\s*([\w.]+)\s*\}\}/g;

function parseTemplate(source) {
  const root = { children: [] };
  const stack = [root];
  let cursor = 0;
  for (const match of source.matchAll(TAG)) {
    const [raw, kind, name] = match;
    const parent = stack[stack.length - 1];
    if (match.index > cursor) parent.children.push({ text: source.slice(cursor, match.index) });
    cursor = match.index + raw.length;
    if (kind === '#' || kind === '^') {
      const section = { section: name, inverted: kind === '^', children: [] };
      parent.children.push(section);
      stack.push(section);
    } else if (kind === '/') {
      if (stack.length === 1 || parent.section !== name) {
        throw new Error(`{{/${name}}} closes a section that is not open${parent.section ? ` (expected {{/${parent.section}}})` : ''}.`);
      }
      stack.pop();
    } else {
      parent.children.push({ variable: name });
    }
  }
  if (stack.length > 1) throw new Error(`{{#${stack[stack.length - 1].section}}} is never closed.`);
  if (cursor < source.length) root.children.push({ text: source.slice(cursor) });
  return root.children;
}

function lookup(scopes, path) {
  if (path === '.') return scopes[scopes.length - 1];
  const parts = path.split('.');
  for (let index = scopes.length - 1; index >= 0; index -= 1) {
    let value = scopes[index];
    let found = true;
    for (const part of parts) {
      if (value !== null && typeof value === 'object' && part in value) {
        value = value[part];
      } else {
        found = false;
        break;
      }
    }
    if (found) return value;
  }
  return '';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isEmpty(value) {
  return value === null || value === undefined || value === false || value === '' || value === 0
    || (Array.isArray(value) && value.length === 0);
}

function renderNodes(nodes, scopes) {
  return nodes.map((node) => {
    if ('text' in node) return node.text;
    if ('variable' in node) return escapeHtml(lookup(scopes, node.variable));
    const value = lookup(scopes, node.section);
    if (node.inverted) return isEmpty(value) ? renderNodes(node.children, scopes) : '';
    if (isEmpty(value)) return '';
    if (Array.isArray(value)) {
      return value.map((item) => renderNodes(node.children, [...scopes, item])).join('');
    }
    return renderNodes(node.children, typeof value === 'object' ? [...scopes, value] : scopes);
  }).join('');
}

export function renderTemplate(source, context) {
  return renderNodes(parseTemplate(String(source || '')), [context]);
}

// Templates are written by the account owner, but invoice data flows through them and the
// result is printed, so anything that could run code or load outside resources is removed.
export function sanitizeTemplateHtml(html) {
  const documentFragment = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  documentFragment.body
    .querySelectorAll('script, iframe, object, embed, link, meta, base, form, input, button, textarea, select')
    .forEach((node) => node.remove());
  documentFragment.body.querySelectorAll('*').forEach((node) => {
    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      const isLink = name === 'href' || name === 'src' || name === 'xlink:href';
      if (name.startsWith('on') || (isLink && !value.startsWith('data:image/') && !value.startsWith('#'))) {
        node.removeAttribute(attribute.name);
      }
    });
  });
  return documentFragment.body.innerHTML;
}

function textLines(value) {
  return String(value || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

// "Label: value" lines split so a template can set the label in bold.
function labelledLines(value) {
  return textLines(value).map((line) => {
    const separator = line.indexOf(':');
    const hasLabel = separator > 0 && separator < 28;
    return {
      text: line,
      label: hasLabel ? line.slice(0, separator) : '',
      value: hasLabel ? line.slice(separator) : line,
    };
  });
}

// Everything a template can show for one invoice.
export function invoiceTemplateContext({ invoice, entries, clients, settings }) {
  const client = getClient(clients, invoice.clientId) || clients[0] || {};
  const format = clientInvoiceFormat(client);
  const profile = invoiceBillingProfile(invoice, settings);
  const currency = client.currency || settings.currency || 'USD';
  const period = invoiceServicePeriod(invoice);
  const money = (value) => formatMoney(value, currency);

  const invoiceEntries = invoice.entryIds?.length
    ? entries
      .filter((entry) => invoice.entryIds.includes(entry.id))
      .sort((a, b) => new Date(a.start) - new Date(b.start))
    : [];
  const additionalItems = invoice.additionalItems || [];
  const additionalTotal = additionalItems.reduce((sum, item) => sum + invoiceItemAmount(item), 0);
  const timeTotal = invoiceEntries.length
    ? invoiceEntries.reduce((sum, entry) => sum + entryAmount(entry, clients), 0)
    : Math.max(0, Number(invoice.subtotal || 0) - additionalTotal);
  const subtotal = timeTotal + additionalTotal;
  const taxRate = Number(invoice.taxRate ?? profile.taxRate) || 0;
  const tax = (subtotal * taxRate) / 100;
  const total = invoice.total ?? subtotal + tax;
  const seconds = invoiceEntries.reduce((sum, entry) => sum + entrySeconds(entry), 0);

  const lines = [];
  if (timeTotal > 0 || !additionalItems.length) {
    lines.push({ name: format.lineText || DEFAULT_BILINGUAL_LINE, amount: money(timeTotal) });
  }
  additionalItems.forEach((item) => {
    lines.push({ name: item.description, amount: money(invoiceItemAmount(item)) });
  });
  if (tax > 0) {
    lines.push({ name: `${profile.taxLabel || 'Tax'} ${taxRate}% / Податок ${taxRate}%`, amount: money(tax) });
  }

  return {
    invoice: {
      number: String(invoice.number ?? ''),
      clientNumber: clientInvoiceNumber(invoice),
      issued: invoice.issued ? formatDate(invoice.issued) : '',
      issuedEn: longDateEnglish(invoice.issued),
      issuedUk: longDateUkrainian(invoice.issued),
      due: invoice.due ? formatDate(invoice.due) : '',
      dueEn: longDateEnglish(invoice.due),
      dueUk: longDateUkrainian(invoice.due),
      periodStart: period.start ? formatDate(period.start) : '',
      periodStartEn: longDateEnglish(period.start),
      periodStartUk: longDateUkrainian(period.start),
      periodEnd: period.end ? formatDate(period.end) : '',
      periodEndEn: longDateEnglish(period.end),
      periodEndUk: longDateUkrainian(period.end),
      hours: invoiceEntries.length ? formatDecimalHours(seconds) : Number(invoice.hours || 0).toFixed(2),
      subtotal: money(subtotal),
      taxRate: taxRate ? String(taxRate) : '',
      tax: tax > 0 ? money(tax) : '',
      total: money(total),
      totalWordsEn: amountInEnglish(total, currency),
      totalWordsUk: amountInUkrainian(total, currency),
    },
    currency: {
      code: currency,
      nameEn: currencyNameEnglish(currency),
      nameUk: currencyNameUkrainian(currency),
    },
    provider: {
      nameEn: profile.legalNameEn || profile.legalName || '',
      nameUk: profile.legalNameUk || profile.legalName || '',
      addressEn: profile.registrationAddressEn || profile.registrationAddress || '',
      addressUk: profile.registrationAddressUk || profile.registrationAddress || '',
      iban: profile.iban || '',
      bankNameEn: profile.bankNameEn || profile.bankName || '',
      bankNameUk: profile.bankNameUk || profile.bankName || '',
      bankAddressEn: textLines(profile.bankAddressEn || profile.bankAddress),
      bankAddressUk: textLines(profile.bankAddressUk || profile.bankAddress),
      swift: profile.swiftBic || '',
      taxId: profile.taxId || '',
      email: profile.email || '',
      signature: profile.signature || '',
    },
    client: {
      name: format.legalName || client.name || '',
      contact: client.contact || '',
      address: textLines(client.address).join(', '),
      addressLines: textLines(client.address),
      representative: format.representative,
      representativeUk: format.representativeUk || format.representative,
      services: format.services || 'Professional services',
      servicesUk: format.servicesUk || format.services || 'Професійні послуги',
      agreement: format.agreement || format.agreementUk,
      agreementUk: format.agreementUk || format.agreement,
      bankDetails: labelledLines(format.bankDetails),
    },
    lines: lines.map((line, index) => ({ ...line, number: String(index + 1) })),
    entries: invoiceEntries.map((entry) => {
      const project = getProject(clients, entry.clientId, entry.projectId);
      return {
        date: formatDate(entry.start),
        task: entry.task || '',
        note: entry.description || '',
        project: project?.name || '',
        hours: formatDecimalHours(entrySeconds(entry)),
        rate: money(project?.rate || 0),
        amount: money(entryAmount(entry, clients)),
      };
    }),
  };
}

// Shown in the client profile as the reference for writing a custom layout.
export const TEMPLATE_FIELDS = [
  ['invoice.clientNumber', 'Client invoice number, e.g. 002'],
  ['invoice.number', 'Hours invoice number'],
  ['invoice.issued · issuedEn · issuedUk', 'Issue date: 30 Nov 2026 · November 30 2026 · 30-го Листопада 2026 р.'],
  ['invoice.due · dueEn · dueUk', 'Due date in the same three forms'],
  ['invoice.periodStart · periodEnd (+ En / Uk)', 'Service period dates'],
  ['invoice.subtotal · tax · taxRate · total', 'Amounts with the currency symbol; tax is empty when there is none'],
  ['invoice.totalWordsEn · totalWordsUk', 'Total spelled out in English and Ukrainian'],
  ['invoice.hours', 'Total tracked hours'],
  ['currency.code · nameEn · nameUk', 'USD · USD · Долар США'],
  ['provider.nameEn · nameUk · addressEn · addressUk', 'Your identity from the billing profile'],
  ['provider.iban · swift · bankNameEn · bankNameUk · taxId · email', 'Your payment account'],
  ['#provider.bankAddressEn · #provider.bankAddressUk', 'List of bank address lines; use {{.}} for each line'],
  ['provider.signature', 'Signature image, for <img src="{{provider.signature}}">'],
  ['client.name · address · contact', 'Client name as it should appear on the invoice, one-line address, billing email'],
  ['client.representative · representativeUk', 'Who represents the client'],
  ['client.services · servicesUk · agreement · agreementUk', 'Wording from this client profile'],
  ['#client.bankDetails', 'List of bank detail lines, each with label, value, and text'],
  ['#lines', 'Invoice lines, each with number, name, and amount'],
  ['#entries', 'Tracked time, each with date, task, note, project, hours, rate, and amount'],
];

export const DEFAULT_CLIENT_TEMPLATE = `<header class="bilingual-title">
  <p><strong>Invoice</strong> #{{invoice.clientNumber}}/<strong>Рахунок</strong> № {{invoice.clientNumber}}</p>
  <p>From <strong>{{invoice.issuedEn}}</strong>/ Від <strong>{{invoice.issuedUk}}</strong></p>
</header>

<table class="bilingual-table bilingual-table--parties">
  <tbody>
    <tr>
      <td>
        <p><strong>Service Provider: {{provider.nameEn}}</strong></p>
        <p>Legal and actual address: {{provider.addressEn}}</p>
        <p>Current account:</p>
        <p class="bilingual-mono">{{provider.iban}}</p>
        <p>
          <span class="bilingual-line">in the bank {{provider.bankNameEn}}</span>
          {{#provider.bankAddressEn}}<span class="bilingual-line">{{.}}</span>{{/provider.bankAddressEn}}
        </p>
        {{#provider.swift}}<p>SWIFT: {{provider.swift}}</p>{{/provider.swift}}
      </td>
      <td>
        <p><strong>Виконавець</strong>: <strong>{{provider.nameUk}}</strong></p>
        <p>Юридична та фактична адреса: {{provider.addressUk}}</p>
        <p>Розрахунковий рахунок:</p>
        <p class="bilingual-mono">{{provider.iban}}</p>
        <p>
          <span class="bilingual-line">в Банку {{provider.bankNameUk}}</span>
          {{#provider.bankAddressUk}}<span class="bilingual-line">{{.}}</span>{{/provider.bankAddressUk}}
        </p>
        {{#provider.swift}}<p>SWIFT: {{provider.swift}}</p>{{/provider.swift}}
      </td>
    </tr>
    <tr>
      <td>
        <p>
          <span class="bilingual-line"><strong>Customer</strong> {{client.name}}</span>
          <span class="bilingual-line"><strong>Address</strong>: {{client.address}}</span>
        </p>
        <p>
          {{#client.representative}}<span class="bilingual-line">Represented by {{client.representative}}</span>{{/client.representative}}
          {{#client.bankDetails.length}}<span class="bilingual-line"><strong>Bank Details:</strong></span>{{/client.bankDetails.length}}
          {{#client.bankDetails}}<span class="bilingual-line">{{#label}}<strong>{{label}}</strong>{{/label}}{{value}}</span>{{/client.bankDetails}}
        </p>
      </td>
      <td>
        <p>
          <span class="bilingual-line"><strong>Замовник</strong>: {{client.name}}</span>
          <span class="bilingual-line"><strong>Адреса</strong>: {{client.address}}</span>
        </p>
        <p>
          {{#client.representativeUk}}<span class="bilingual-line">В особі {{client.representativeUk}}</span>{{/client.representativeUk}}
          {{#client.bankDetails.length}}<span class="bilingual-line"><strong>Bank Details:</strong></span>{{/client.bankDetails.length}}
          {{#client.bankDetails}}<span class="bilingual-line">{{#label}}<strong>{{label}}</strong>{{/label}}{{value}}</span>{{/client.bankDetails}}
        </p>
      </td>
    </tr>
    <tr>
      <td><p><strong>Currency</strong>: {{currency.nameEn}}</p></td>
      <td><p><strong>Валюта</strong>: {{currency.nameUk}}</p></td>
    </tr>
    <tr>
      <td><p><strong>Description:</strong> {{client.services}} for the period of {{invoice.periodStartEn}} through {{invoice.periodEndEn}}</p></td>
      <td><p><strong>Опис:</strong> {{client.servicesUk}} за період з {{invoice.periodStartUk}} по {{invoice.periodEndUk}}</p></td>
    </tr>
    {{#client.agreement}}
    <tr>
      <td><p><strong>Basis:</strong> {{client.agreement}}</p></td>
      <td><p><strong>Підстава:</strong> {{client.agreementUk}}</p></td>
    </tr>
    {{/client.agreement}}
    <tr>
      <td>
        <p>
          <span class="bilingual-line"><strong>Terms of payments and acceptation:</strong></span>
          payment for the services. The services being rendered at the location of the Customer.
        </p>
      </td>
      <td>
        <p><strong>Умови оплати та передачі:</strong> оплата за послуги. Послуги надаються за місцем реєстрації Замовника.</p>
      </td>
    </tr>
  </tbody>
</table>

<table class="bilingual-table bilingual-table--items">
  <thead>
    <tr>
      <th class="bilingual-items__index">№</th>
      <th>Name/Імʼя</th>
      <th class="bilingual-items__amount">Amount, {{currency.nameEn}}/Сума, {{currency.nameUk}}</th>
    </tr>
  </thead>
  <tbody>
    {{#lines}}
    <tr>
      <td class="bilingual-items__index">{{number}}</td>
      <td>{{name}}</td>
      <td class="bilingual-items__amount">{{amount}}</td>
    </tr>
    {{/lines}}
    <tr>
      <td colspan="2">Total/Усього:</td>
      <td class="bilingual-items__amount">{{invoice.total}}</td>
    </tr>
    <tr>
      <td colspan="2"><strong>Total to pay/До сплати:</strong></td>
      <td class="bilingual-items__amount">{{invoice.totalWordsEn}}/<br>{{invoice.totalWordsUk}}</td>
    </tr>
  </tbody>
</table>

<div class="bilingual-terms">
  <p>If the Customer doesn’t object in writing towards the sums invoiced in this document within 5 business days of the receipt of the invoice via e-mail, all invoiced sums are considered to be undisputed, and all services provided by Service Provider, which are covered by this invoice, shall be treated as accepted in full by the Customer./ Якщо Замовник не заперечить суми, на які виставлено цей рахунок, в письмовому вигляді за допомогою електронної пошти протягом 5 робочих днів, всі суми, які включено в цей рахунок, вважаються неоскарженими, а послуги вважаються наданими Виконавцем та прийнятими Замовником в повному обсязі.</p>
  <p>In addition and without limiting the aforementioned, payment according hereto shall be considered to be the evidence of services delivered by Contractor in full scope, and also as an explicit and irrevocable acceptance thereof by the Customer. / Крім того і без обмеження вищесказаного, платіж за цим документом вважається підтвердженням того, що послуги надані Виконавцем в повному обсязі та прямо і безповоротно прийняті Замовником.</p>
  <p>From the date of payment the Services are considered handed-over to the Customer from the Contractor along with the respective transfer of copyrights according to the Contract between the Customer and the Contractor. / З дати платежу послуги вважаються переданими Замовнику Виконавцем разом з відповідною передачею авторських прав згідно з Договором між Замовником і Виконавцем</p>
</div>

<footer class="bilingual-signature">
  <p>
    <span class="bilingual-line">From Service Provider/Від Виконавця:</span>
    <span class="bilingual-line"><strong>{{provider.nameEn}}</strong> /</span>
    <span class="bilingual-line"><strong>{{provider.nameUk}}</strong></span>
  </p>
  {{#provider.signature}}<img class="bilingual-signature__image" src="{{provider.signature}}" alt="Signature">{{/provider.signature}}
</footer>
`;

export function clientTemplateSource(client) {
  const format = clientInvoiceFormat(client);
  return format.layout === 'custom' && format.customHtml.trim() ? format.customHtml : DEFAULT_CLIENT_TEMPLATE;
}

// Returns the finished document, or the reason the template could not be rendered.
export function renderClientInvoice({ invoice, entries, clients, settings }) {
  const client = getClient(clients, invoice.clientId) || clients[0] || {};
  try {
    const html = renderTemplate(clientTemplateSource(client), invoiceTemplateContext({ invoice, entries, clients, settings }));
    return { html: sanitizeTemplateHtml(html), error: '' };
  } catch (error) {
    return { html: '', error: error.message };
  }
}
