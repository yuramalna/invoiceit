import React from 'react';
import { clientInvoiceNumber } from './invoiceFormats.js';
import { renderClientInvoice } from './invoiceTemplate.js';

// The client-format invoice: this client's own layout, or the built-in English / Ukrainian one.
export default function ClientInvoiceDocument({ invoice, entries, clients, settings, visible = false }) {
  const { html, error } = React.useMemo(
    () => renderClientInvoice({ invoice, entries, clients, settings }),
    [invoice, entries, clients, settings],
  );

  return (
    <section
      className={visible ? 'bilingual-frame bilingual-frame--visible' : 'bilingual-frame'}
      aria-label={`Client-format invoice ${clientInvoiceNumber(invoice)}`}
    >
      {error ? (
        <div className="bilingual-sheet">
          <p className="bilingual-missing" role="alert">
            This client’s custom layout has a mistake: {error} Fix it in the client profile.
          </p>
        </div>
      ) : (
        <article className="bilingual-sheet" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </section>
  );
}
