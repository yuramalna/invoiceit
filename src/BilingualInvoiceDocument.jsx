import React from 'react';
import {
  DEFAULT_BILINGUAL_LINE,
  clientInvoiceFormat,
  clientInvoiceNumber,
  invoiceBillingProfile,
  invoiceServicePeriod,
} from './invoiceFormats.js';
import {
  entryAmount,
  formatMoney,
  getClient,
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

function Lines({ text }) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => <span className="bilingual-line" key={`${line}-${index}`}>{line}</span>);
}

// Bank details are entered as "Label: value" lines; the label is set in bold like the client's template.
function BankDetails({ text }) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const separator = line.indexOf(':');
      const hasLabel = separator > 0 && separator < 28;
      return (
        <span className="bilingual-line" key={`${line}-${index}`}>
          {hasLabel ? <><strong>{line.slice(0, separator)}</strong>{line.slice(separator)}</> : line}
        </span>
      );
    });
}

function Missing({ children }) {
  return <span className="bilingual-missing">{children}</span>;
}

export default function BilingualInvoiceDocument({ invoice, entries, clients, settings, visible = false }) {
  const client = getClient(clients, invoice.clientId) || clients[0] || {};
  const format = clientInvoiceFormat(client);
  const profile = invoiceBillingProfile(invoice, settings);
  const currency = client.currency || settings.currency;
  const number = clientInvoiceNumber(invoice);
  const period = invoiceServicePeriod(invoice);

  const invoiceEntries = invoice.entryIds?.length
    ? entries.filter((entry) => invoice.entryIds.includes(entry.id))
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

  const rows = [];
  if (timeTotal > 0 || !additionalItems.length) {
    rows.push({ id: 'work', name: format.lineText || DEFAULT_BILINGUAL_LINE, amount: timeTotal });
  }
  additionalItems.forEach((item) => {
    rows.push({ id: item.id, name: item.description, amount: invoiceItemAmount(item) });
  });
  if (tax > 0) {
    rows.push({ id: 'tax', name: `${profile.taxLabel || 'Tax'} ${taxRate}% / Податок ${taxRate}%`, amount: tax });
  }

  // Each language can override the profile's base wording; otherwise the base value is used for both.
  const nameEn = profile.legalNameEn || profile.legalName;
  const nameUk = profile.legalNameUk || profile.legalName;
  const addressEn = profile.registrationAddressEn || profile.registrationAddress;
  const addressUk = profile.registrationAddressUk || profile.registrationAddress;
  const bankNameEn = profile.bankNameEn || profile.bankName;
  const bankNameUk = profile.bankNameUk || profile.bankName;
  const bankAddressEn = profile.bankAddressEn || profile.bankAddress;
  const bankAddressUk = profile.bankAddressUk || profile.bankAddress;
  const servicesEn = format.services || 'Professional services';
  const servicesUk = format.servicesUk || format.services || 'Професійні послуги';

  return (
    <section
      className={visible ? 'bilingual-frame bilingual-frame--visible' : 'bilingual-frame'}
      aria-label={`Client-format invoice ${number}`}
    >
      <article className="bilingual-sheet" lang="en">
        <header className="bilingual-title">
          <p><strong>Invoice</strong> #{number}/<strong lang="uk">Рахунок</strong> № {number}</p>
          <p>
            From <strong>{longDateEnglish(invoice.issued)}</strong>/{' '}
            <span lang="uk">Від <strong>{longDateUkrainian(invoice.issued)}</strong></span>
          </p>
        </header>

        <table className="bilingual-table bilingual-table--parties">
          <tbody>
            <tr>
              <td>
                <p><strong>Service Provider: {nameEn || <Missing>Add a legal name in Settings</Missing>}</strong></p>
                <p>Legal and actual address: {addressEn}</p>
                <p>Current account:</p>
                <p className="bilingual-mono">{profile.iban}</p>
                <p>
                  <span className="bilingual-line">in the bank {bankNameEn}</span>
                  <Lines text={bankAddressEn} />
                </p>
                {profile.swiftBic ? <p>SWIFT: {profile.swiftBic}</p> : null}
              </td>
              <td lang="uk">
                <p><strong>Виконавець</strong>: <strong>{nameUk}</strong></p>
                <p>Юридична та фактична адреса: {addressUk}</p>
                <p>Розрахунковий рахунок:</p>
                <p className="bilingual-mono">{profile.iban}</p>
                <p>
                  <span className="bilingual-line">в Банку {bankNameUk}</span>
                  <Lines text={bankAddressUk} />
                </p>
                {profile.swiftBic ? <p>SWIFT: {profile.swiftBic}</p> : null}
              </td>
            </tr>
            <tr>
              <td>
                <p>
                  <span className="bilingual-line"><strong>Customer</strong> {client.name}</span>
                  <span className="bilingual-line"><strong>Address</strong>: {String(client.address || '').replace(/\s*\n\s*/g, ', ')}</span>
                </p>
                <p>
                  {format.representative ? <span className="bilingual-line">Represented by {format.representative}</span> : null}
                  {format.bankDetails ? <span className="bilingual-line"><strong>Bank Details:</strong></span> : null}
                  <BankDetails text={format.bankDetails} />
                </p>
              </td>
              <td>
                <p>
                  <span className="bilingual-line" lang="uk"><strong>Замовник</strong>: {client.name}</span>
                  <span className="bilingual-line" lang="uk"><strong>Адреса</strong>: {String(client.address || '').replace(/\s*\n\s*/g, ', ')}</span>
                </p>
                <p>
                  {format.representativeUk || format.representative ? (
                    <span className="bilingual-line" lang="uk">В особі {format.representativeUk || format.representative}</span>
                  ) : null}
                  {format.bankDetails ? <span className="bilingual-line"><strong>Bank Details:</strong></span> : null}
                  <BankDetails text={format.bankDetails} />
                </p>
              </td>
            </tr>
            <tr>
              <td><p><strong>Currency</strong>: {currencyNameEnglish(currency)}</p></td>
              <td lang="uk"><p><strong>Валюта</strong>: {currencyNameUkrainian(currency)}</p></td>
            </tr>
            <tr>
              <td>
                <p>
                  <strong>Description:</strong> {servicesEn} for the period of{' '}
                  {longDateEnglish(period.start)} through {longDateEnglish(period.end)}
                </p>
              </td>
              <td lang="uk">
                <p>
                  <strong>Опис:</strong> {servicesUk} за період з{' '}
                  {longDateUkrainian(period.start)} по {longDateUkrainian(period.end)}
                </p>
              </td>
            </tr>
            {format.agreement || format.agreementUk ? (
              <tr>
                <td><p><strong>Basis:</strong> {format.agreement || format.agreementUk}</p></td>
                <td lang="uk"><p><strong>Підстава:</strong> {format.agreementUk || format.agreement}</p></td>
              </tr>
            ) : null}
            <tr>
              <td>
                <p>
                  <span className="bilingual-line"><strong>Terms of payments and acceptation:</strong></span>
                  payment for the services. The services being rendered at the location of the Customer.
                </p>
              </td>
              <td lang="uk">
                <p>
                  <strong>Умови оплати та передачі:</strong> оплата за послуги.
                  Послуги надаються за місцем реєстрації Замовника.
                </p>
              </td>
            </tr>
          </tbody>
        </table>

        <table className="bilingual-table bilingual-table--items">
          <thead>
            <tr>
              <th className="bilingual-items__index">№</th>
              <th>Name/<span lang="uk">Імʼя</span></th>
              <th className="bilingual-items__amount">
                Amount, {currencyNameEnglish(currency)}/<span lang="uk">Сума, {currencyNameUkrainian(currency)}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td className="bilingual-items__index">{index + 1}</td>
                <td>{row.name}</td>
                <td className="bilingual-items__amount">{formatMoney(row.amount, currency)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan="2">Total/<span lang="uk">Усього</span>:</td>
              <td className="bilingual-items__amount">{formatMoney(total, currency)}</td>
            </tr>
            <tr>
              <td colSpan="2"><strong>Total to pay/<span lang="uk">До сплати</span>:</strong></td>
              <td className="bilingual-items__amount bilingual-items__words">
                {amountInEnglish(total, currency)}/
                <br />
                <span lang="uk">{amountInUkrainian(total, currency)}</span>
              </td>
            </tr>
          </tbody>
        </table>

        <div className="bilingual-terms">
          <p>
            If the Customer doesn’t object in writing towards the sums invoiced in this document within 5 business days
            of the receipt of the invoice via e-mail, all invoiced sums are considered to be undisputed, and all services
            provided by Service Provider, which are covered by this invoice, shall be treated as accepted in full by the
            Customer./{' '}
            <span lang="uk">
              Якщо Замовник не заперечить суми, на які виставлено цей рахунок, в письмовому вигляді за допомогою
              електронної пошти протягом 5 робочих днів, всі суми, які включено в цей рахунок, вважаються
              неоскарженими, а послуги вважаються наданими Виконавцем та прийнятими Замовником в повному обсязі.
            </span>
          </p>
          <p>
            In addition and without limiting the aforementioned, payment according hereto shall be considered to be
            the evidence of services delivered by Contractor in full scope, and also as an explicit and irrevocable
            acceptance thereof by the Customer. /{' '}
            <span lang="uk">
              Крім того і без обмеження вищесказаного, платіж за цим документом вважається підтвердженням того, що
              послуги надані Виконавцем в повному обсязі та прямо і безповоротно прийняті Замовником.
            </span>
          </p>
          <p>
            From the date of payment the Services are considered handed-over to the Customer from the Contractor
            along with the respective transfer of copyrights according to the Contract between the Customer and the
            Contractor. /{' '}
            <span lang="uk">
              З дати платежу послуги вважаються переданими Замовнику Виконавцем разом з відповідною передачею
              авторських прав згідно з Договором між Замовником і Виконавцем
            </span>
          </p>
        </div>

        <footer className="bilingual-signature">
          <p>
            <span className="bilingual-line">From Service Provider/<span lang="uk">Від Виконавця</span>:</span>
            <span className="bilingual-line"><strong>{nameEn}</strong> /</span>
            <span className="bilingual-line" lang="uk"><strong>{nameUk}</strong></span>
          </p>
          {profile.signature ? (
            <img className="bilingual-signature__image" src={profile.signature} alt="Signature" />
          ) : null}
        </footer>
      </article>
    </section>
  );
}
