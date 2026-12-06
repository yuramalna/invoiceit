import React from 'react';
import { CURRENCY_OPTIONS } from './data.js';
import {
  INVOICE_FORMAT_OPTIONS,
  DEFAULT_BILINGUAL_LINE,
  clientInvoiceFormat,
  emptyClientInvoiceFormat,
  nextClientInvoiceNumber,
} from './invoiceFormats.js';
import ClientInvoiceDocument from './ClientInvoiceDocument.jsx';
import { DEFAULT_CLIENT_TEMPLATE, TEMPLATE_FIELDS } from './invoiceTemplate.js';
import Pagination, { pageCount, pageSlice } from './Pagination.jsx';
import {
  additionalItemsSubtotal,
  currencySymbol,
  defaultEntryTarget,
  entryAmount,
  entrySeconds,
  formatDate,
  formatDecimalHours,
  formatMoney,
  formatTime,
  getBillingProfile,
  getClient,
  getProject,
  readLastEntryTarget,
  rememberEntryTarget,
  uid,
} from './utils.js';

const { Button, Checkbox, Dialog, Field, Input, Select } = window.HoursDesignSystem_76f0a9;

function localDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value ? new Date(value) : new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function localTime(value, fallback) {
  const date = value ? new Date(value) : new Date();
  if (!value && fallback) return fallback;
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function combineDateTime(date, time) {
  return new Date(`${date}T${time}:00`).toISOString();
}

function addHoursToTime(time, hours) {
  const [hour, minute] = time.split(':').map(Number);
  const total = Math.round(((hour * 60) + minute + (Number(hours) || 0) * 60)) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function EntryDialog({
  entry,
  duplicate = false,
  initialDate,
  preferred,
  clients,
  entries = [],
  defaultBillable,
  onClose,
  onSave,
}) {
  const isNew = !entry;
  // New entries start on the client and project used last time, so logging a run of
  // tasks for one engagement does not mean re-choosing them for every entry.
  const [form, setForm] = React.useState(() => {
    const target = entry
      ? { clientId: entry.clientId, projectId: entry.projectId }
      : defaultEntryTarget(clients, preferred);
    return {
      clientId: target.clientId || '',
      projectId: target.projectId || '',
      task: entry?.task || '',
      description: entry?.description || '',
      date: localDate(entry?.start || initialDate),
      start: localTime(entry?.start, '09:00'),
      end: localTime(entry?.end, '10:00'),
      hours: formatDecimalHours(entry ? entrySeconds(entry) : 3600),
      billable: entry?.billable ?? defaultBillable,
    };
  });
  const [error, setError] = React.useState('');
  const [addedCount, setAddedCount] = React.useState(0);
  const client = getClient(clients, form.clientId) || clients[0];
  const project = getProject(clients, form.clientId, form.projectId) || client?.projects[0];
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const dayEntries = entries
    .filter((item) => localDate(item.start) === form.date && (duplicate || item.id !== entry?.id))
    .sort((a, b) => new Date(a.start) - new Date(b.start));
  const daySeconds = dayEntries.reduce((sum, item) => sum + entrySeconds(item), 0);

  const save = ({ addAnother = false } = {}) => {
    if (!form.task.trim()) {
      setError('Name the task before saving.');
      return;
    }
    if (!client || !project) {
      setError('Choose a client and project.');
      return;
    }
    const start = combineDateTime(form.date, form.start);
    const seconds = Math.max(60, Math.round(Number(form.hours) * 3600));
    const end = new Date(new Date(start).getTime() + seconds * 1000).toISOString();
    rememberEntryTarget(client.id, project.id);
    if (addAnother) {
      // Keep the client, project, date, and billable choice; continue from where this entry ended.
      setForm((current) => ({
        ...current,
        clientId: client.id,
        projectId: project.id,
        task: '',
        description: '',
        start: addHoursToTime(current.start, seconds / 3600),
      }));
      setAddedCount((count) => count + 1);
      setError('');
    }
    onSave({
      ...entry,
      id: duplicate ? uid('entry') : entry?.id || uid('entry'),
      clientId: client.id,
      projectId: project.id,
      task: form.task.trim(),
      description: form.description.trim(),
      start,
      end,
      seconds,
      billable: form.billable,
      invoiced: duplicate ? false : entry?.invoiced || false,
      running: false,
    }, { duplicated: duplicate, keepOpen: addAnother });
  };

  return (
    <Dialog
      wide
      closeOnBackdrop={false}
      title={duplicate ? 'Duplicate entry' : entry ? 'Edit entry' : 'Add entry'}
      subtitle={`${formatDate(form.date)} · ${client?.name || 'Choose a client'}`}
      onClose={onClose}
      footer={
        <>
          {addedCount ? (
            <span className="dialog-footer-note" role="status">
              {addedCount} {addedCount === 1 ? 'entry' : 'entries'} added
            </span>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onClose}>{addedCount ? 'Done' : 'Cancel'}</Button>
          {isNew ? (
            <Button size="sm" icon="Plus" onClick={() => save({ addAnother: true })}>
              Save and add another
            </Button>
          ) : null}
          <Button variant="primary" size="sm" onClick={() => save()}>
            {duplicate ? 'Create copy' : 'Save entry'}
          </Button>
        </>
      }
    >
      <Field label="Task" error={error}>
        <Input
          key={addedCount}
          autoFocus
          value={form.task}
          placeholder="What did you work on?"
          onChange={(event) => {
            update('task', event.target.value);
            if (error) setError('');
          }}
        />
      </Field>
      <div className="form-grid form-grid--two">
        <Field label="Client">
          <Select
            value={form.clientId}
            onChange={(event) => {
              const next = getClient(clients, event.target.value);
              const lastProjectId = readLastEntryTarget().projects[event.target.value];
              setForm((current) => ({
                ...current,
                clientId: event.target.value,
                projectId: next?.projects.some((item) => item.id === lastProjectId)
                  ? lastProjectId
                  : next?.projects[0]?.id || '',
              }));
            }}
            options={clients.map((item) => ({ value: item.id, label: item.name }))}
            dotColor={client?.color}
          />
        </Field>
        <Field label="Project">
          <Select
            value={form.projectId}
            onChange={(event) => update('projectId', event.target.value)}
            options={(client?.projects || []).map((item) => ({ value: item.id, label: item.name }))}
          />
        </Field>
      </div>
      <div className="form-grid form-grid--four">
        <Field label="Date"><Input type="date" value={form.date} onChange={(event) => update('date', event.target.value)} /></Field>
        <Field label="Start"><Input numeric type="time" value={form.start} onChange={(event) => update('start', event.target.value)} /></Field>
        <Field label="Hours"><Input numeric align="right" suffix="h" value={form.hours} onChange={(event) => update('hours', event.target.value)} /></Field>
        <Field label="Rate" hint="Applied from project">
          <Input numeric align="right" prefix={currencySymbol(client?.currency)} value={Number(project?.rate || 0).toFixed(2)} disabled />
        </Field>
      </div>
      <section className="day-work-summary" aria-label={`Work already logged on ${formatDate(form.date)}`}>
        <header className="day-work-summary__header">
          <div>
            <strong>{entry && !duplicate ? 'Other work this day' : 'Already logged this day'}</strong>
            <span>{formatDate(form.date, { weekday: 'long', day: '2-digit', month: 'short' })}</span>
          </div>
          <div className="day-work-summary__total">
            <strong>{formatDecimalHours(daySeconds)} h</strong>
            <span>{dayEntries.length} {dayEntries.length === 1 ? 'entry' : 'entries'}</span>
          </div>
        </header>
        {dayEntries.length ? (
          <div className="day-work-summary__list">
            {dayEntries.map((item) => {
              const itemClient = getClient(clients, item.clientId);
              const itemProject = getProject(clients, item.clientId, item.projectId);
              return (
                <div className="day-work-summary__row" key={item.id}>
                  <span className="day-work-summary__identity">
                    <strong title={item.task}>{item.task}</strong>
                    <small>{itemClient?.name || 'Unknown client'} · {itemProject?.name || 'Unknown project'}</small>
                  </span>
                  <span className="day-work-summary__time">
                    {formatTime(item.start)}–{item.running ? 'now' : formatTime(item.end)}
                  </span>
                  <strong className="day-work-summary__hours">{formatDecimalHours(entrySeconds(item))} h</strong>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="day-work-summary__empty">
            {entry && !duplicate ? 'No other work is logged on this date.' : 'No work is logged on this date yet.'}
          </p>
        )}
      </section>
      <Field label="Note" optional hint="Shown in the detailed time log">
        <Input
          multiline
          rows={3}
          value={form.description}
          placeholder="Anything the client should see on the invoice"
          onChange={(event) => update('description', event.target.value)}
        />
      </Field>
      <Checkbox
        checked={form.billable}
        onChange={(event) => update('billable', event.target.checked)}
        label="Billable"
        note="Included on the next invoice for this client"
      />
    </Dialog>
  );
}

export function ClientDialog({
  client,
  clients,
  entries = [],
  invoices = [],
  settings,
  defaultCurrency,
  defaultRate,
  onClose,
  onSave,
}) {
  const color = client?.color || `var(--client-${(clients.length % 6) + 1})`;
  const parsedDefaultRate = Number(defaultRate);
  const initialRate = Number.isFinite(parsedDefaultRate) ? Math.max(0, parsedDefaultRate) : 100;
  const [form, setForm] = React.useState(() => ({
    id: client?.id || uid('client'),
    name: client?.name || '',
    contact: client?.contact || '',
    address: client?.address || '',
    currency: client?.currency || defaultCurrency || 'USD',
    terms: client?.terms ?? 14,
    invoiceFormat: { ...emptyClientInvoiceFormat, ...(client?.invoiceFormat || {}) },
    color,
    projects: client?.projects?.map((project) => ({ ...project })) || [
      { id: uid('project'), name: '', rate: initialRate, budget: '' },
    ],
  }));
  const [error, setError] = React.useState('');
  const projectRows = React.useRef(new Map());
  const pendingProjectId = React.useRef(null);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateFormat = (key, value) => setForm((current) => ({
    ...current,
    invoiceFormat: { ...current.invoiceFormat, [key]: value },
  }));
  const [formatOpen, setFormatOpen] = React.useState(
    () => clientInvoiceFormat(client).defaultTemplate !== 'standard',
  );
  const [previewOpen, setPreviewOpen] = React.useState(false);
  // The preview uses this client's latest invoice, or a small sample when there is none yet.
  const previewInvoice = React.useMemo(() => {
    const latest = invoices.find((invoice) => invoice.clientId === form.id);
    if (latest) return latest;
    const today = localDate();
    return {
      id: 'preview',
      number: 1,
      clientNumber: '001',
      clientId: form.id,
      entryIds: [],
      additionalItems: [],
      issued: today,
      due: today,
      subtotal: 1250,
      total: 1250,
      taxRate: 0,
      billingProfileId: settings?.defaultBillingProfileId,
    };
  }, [invoices, form.id, settings?.defaultBillingProfileId]);
  const updateProject = (id, key, value) => {
    setForm((current) => ({
      ...current,
      projects: current.projects.map((project) => project.id === id ? { ...project, [key]: value } : project),
    }));
  };
  React.useEffect(() => {
    if (!pendingProjectId.current) return;
    projectRows.current.get(pendingProjectId.current)?.scrollIntoView({ block: 'nearest' });
    pendingProjectId.current = null;
  }, [form.projects.length]);
  const addProject = () => {
    const project = { id: uid('project'), name: '', rate: initialRate, budget: '' };
    pendingProjectId.current = project.id;
    update('projects', [...form.projects, project]);
  };
  const save = () => {
    if (!form.name.trim()) {
      setError('Name the client before saving.');
      return;
    }
    if (!form.projects.some((project) => project.name.trim())) {
      setError('Add at least one named project.');
      return;
    }
    onSave({
      ...form,
      name: form.name.trim(),
      terms: Number(form.terms),
      invoiceFormat: Object.fromEntries(
        Object.entries(form.invoiceFormat).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
      ),
      projects: form.projects
        .filter((project) => project.name.trim())
        .map((project) => ({
          ...project,
          name: project.name.trim(),
          rate: Number(project.rate),
          budget: project.budget === '' ? 0 : Number(project.budget),
        })),
    });
  };

  return (
    <Dialog
      wide
      title={client ? 'Edit client' : 'New client'}
      subtitle="Set billing details once, then add one or more projects"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="primary" size="sm" onClick={save}>Save client</Button>
        </>
      }
    >
      <Field label="Client name" error={error}>
        <Input
          autoFocus
          value={form.name}
          placeholder="Studio or company"
          onChange={(event) => {
            update('name', event.target.value);
            if (error) setError('');
          }}
        />
      </Field>
      <div className="form-grid form-grid--two">
        <Field label="Billing email">
          <Input type="email" value={form.contact} onChange={(event) => update('contact', event.target.value)} />
        </Field>
        <div className="form-grid form-grid--two">
          <Field label="Currency">
            <Select
              value={form.currency}
              onChange={(event) => update('currency', event.target.value)}
              options={CURRENCY_OPTIONS}
            />
          </Field>
          <Field label="Payment due" hint="How long the client has to pay after an invoice is issued">
            <Select
              value={String(form.terms)}
              onChange={(event) => update('terms', Number(event.target.value))}
              options={[
                { value: '0', label: 'On receipt' },
                { value: '7', label: 'Within 7 days' },
                { value: '14', label: 'Within 14 days' },
                { value: '30', label: 'Within 30 days' },
              ]}
            />
          </Field>
        </div>
      </div>
      <Field label="Billing address">
        <Input multiline rows={2} value={form.address} onChange={(event) => update('address', event.target.value)} />
      </Field>
      <section className="client-format">
        <header className="client-format__head">
          <div className="project-editor__heading">
            <span className="label">Client invoice format</span>
            <p>
              For clients who need the two-column English / Ukrainian invoice.
              Your own details and signature come from the billing profile in Settings.
            </p>
          </div>
          <Button size="sm" variant="ghost" icon={formatOpen ? 'ChevronUp' : 'ChevronDown'} onClick={() => setFormatOpen((open) => !open)}>
            {formatOpen ? 'Hide' : 'Set up'}
          </Button>
        </header>
        {formatOpen ? (
          <div className="client-format__fields">
            <Field label="Default format for new invoices">
              <Select
                value={form.invoiceFormat.defaultTemplate}
                onChange={(event) => updateFormat('defaultTemplate', event.target.value)}
                options={INVOICE_FORMAT_OPTIONS}
              />
            </Field>
            <Field label="Name on invoice" optional hint="The client’s legal name, when it differs from the name used in Hours">
              <Input
                value={form.invoiceFormat.legalName}
                placeholder={form.name}
                onChange={(event) => updateFormat('legalName', event.target.value)}
              />
            </Field>
            <div className="form-grid form-grid--two">
              <Field label="Represented by" optional hint="English, e.g. Jane Doe, CEO">
                <Input value={form.invoiceFormat.representative} onChange={(event) => updateFormat('representative', event.target.value)} />
              </Field>
              <Field label="В особі" optional hint="Ukrainian, in the genitive case">
                <Input lang="uk" value={form.invoiceFormat.representativeUk} onChange={(event) => updateFormat('representativeUk', event.target.value)} />
              </Field>
              <Field label="Services" hint="English; the period is added automatically">
                <Input
                  multiline
                  rows={2}
                  value={form.invoiceFormat.services}
                  placeholder="Software development, testing, and consulting"
                  onChange={(event) => updateFormat('services', event.target.value)}
                />
              </Field>
              <Field label="Послуги" hint="Ukrainian wording of the same services">
                <Input
                  multiline
                  rows={2}
                  lang="uk"
                  value={form.invoiceFormat.servicesUk}
                  placeholder="Розробка програмного забезпечення, тестування та консалтинг"
                  onChange={(event) => updateFormat('servicesUk', event.target.value)}
                />
              </Field>
              <Field label="Basis" optional hint="English, e.g. Development Services Agreement dated …">
                <Input multiline rows={2} value={form.invoiceFormat.agreement} onChange={(event) => updateFormat('agreement', event.target.value)} />
              </Field>
              <Field label="Підстава" optional hint="Ukrainian, e.g. Договір про надання послуг від …">
                <Input multiline rows={2} lang="uk" value={form.invoiceFormat.agreementUk} onChange={(event) => updateFormat('agreementUk', event.target.value)} />
              </Field>
            </div>
            <Field label="Client bank details" optional hint="One detail per line, e.g. Bank: …, SWIFT: …. Shown under the customer in both columns.">
              <Input multiline rows={5} value={form.invoiceFormat.bankDetails} onChange={(event) => updateFormat('bankDetails', event.target.value)} />
            </Field>
            <Field
              label="Layout"
              hint="A custom layout replaces the built-in document for this client only"
            >
              <Select
                value={form.invoiceFormat.layout}
                onChange={(event) => {
                  const layout = event.target.value;
                  setForm((current) => ({
                    ...current,
                    invoiceFormat: {
                      ...current.invoiceFormat,
                      layout,
                      // A new custom layout starts as a copy of the built-in one, ready to adjust.
                      customHtml: layout === 'custom' && !current.invoiceFormat.customHtml.trim()
                        ? DEFAULT_CLIENT_TEMPLATE
                        : current.invoiceFormat.customHtml,
                    },
                  }));
                }}
                options={[
                  { value: 'builtin', label: 'Built-in · two-column English / Ukrainian' },
                  { value: 'custom', label: 'Custom layout for this client' },
                ]}
              />
            </Field>
            {form.invoiceFormat.layout === 'custom' ? (
              <div className="template-editor">
                <div className="template-editor__head">
                  <div className="project-editor__heading">
                    <span className="label">Custom layout</span>
                    <p>
                      HTML with placeholders such as {'{{invoice.total}}'}. Add a {'<style>'} block for your own
                      styling. Scripts and outside resources are removed.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="RefreshCw"
                    onClick={() => {
                      if (window.confirm('Replace this layout with a fresh copy of the built-in English / Ukrainian one?')) {
                        updateFormat('customHtml', DEFAULT_CLIENT_TEMPLATE);
                      }
                    }}
                  >
                    Start over
                  </Button>
                </div>
                <textarea
                  className="template-editor__code"
                  aria-label="Custom invoice layout"
                  spellCheck={false}
                  rows={16}
                  value={form.invoiceFormat.customHtml}
                  onChange={(event) => updateFormat('customHtml', event.target.value)}
                />
                <details className="template-editor__reference">
                  <summary>Placeholders you can use</summary>
                  <p>
                    Write {'{{name}}'} for a value. Wrap a block in {'{{#name}}'} … {'{{/name}}'} to repeat it for
                    each item of a list or to show it only when the value is filled in; {'{{^name}}'} shows a block
                    only when the value is empty.
                  </p>
                  <dl>
                    {TEMPLATE_FIELDS.map(([name, description]) => (
                      <React.Fragment key={name}>
                        <dt>{name}</dt>
                        <dd>{description}</dd>
                      </React.Fragment>
                    ))}
                  </dl>
                </details>
              </div>
            ) : null}
            <div className="template-preview">
              <Button
                size="sm"
                icon={previewOpen ? 'ChevronUp' : 'ChevronDown'}
                onClick={() => setPreviewOpen((open) => !open)}
              >
                {previewOpen ? 'Hide preview' : 'Preview this client’s invoice'}
              </Button>
              {previewOpen && settings ? (
                <ClientInvoiceDocument
                  visible
                  invoice={{ ...previewInvoice, clientId: form.id }}
                  entries={entries}
                  clients={[{ ...form, projects: form.projects }]}
                  settings={settings}
                />
              ) : null}
            </div>
            <Field label="Work line" optional hint="The single line that carries the tracked-time amount">
              <Input
                multiline
                rows={2}
                value={form.invoiceFormat.lineText}
                placeholder={DEFAULT_BILINGUAL_LINE}
                onChange={(event) => updateFormat('lineText', event.target.value)}
              />
            </Field>
          </div>
        ) : null}
      </section>
      <div className="project-editor">
        <div className="project-editor__head">
          <div className="project-editor__heading">
            <span className="label">Projects and rates</span>
            <p>Give each project its own hourly rate. Monthly limits are optional.</p>
          </div>
          <Button
            size="sm"
            icon="Plus"
            onClick={addProject}
          >
            Add project
          </Button>
        </div>
        {form.projects.map((project, index) => (
          (() => {
            const linkedEntryCount = entries.filter((entry) => (
              entry.clientId === form.id && entry.projectId === project.id
            )).length;
            const removalBlocked = form.projects.length === 1 || linkedEntryCount > 0;
            const removalLabel = linkedEntryCount
              ? `${linkedEntryCount} ${linkedEntryCount === 1 ? 'entry uses' : 'entries use'} this project`
              : form.projects.length === 1 ? 'A client needs at least one project' : '';
            return (
              <section
                className="project-row"
                key={project.id}
                ref={(node) => {
                  if (node) projectRows.current.set(project.id, node);
                  else projectRows.current.delete(project.id);
                }}
              >
                <header className="project-row__head">
                  <span className="project-row__title">
                    Project {index + 1}
                    {project.name.trim() ? <strong>{project.name}</strong> : null}
                  </span>
                  <span className="project-row__actions">
                    {removalLabel ? <small>{removalLabel}</small> : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="Trash2"
                      aria-label={`Remove ${project.name || `project ${index + 1}`}`}
                      disabled={removalBlocked}
                      title={removalLabel || `Remove ${project.name || `project ${index + 1}`}`}
                      onClick={() => update('projects', form.projects.filter((item) => item.id !== project.id))}
                    >
                      Remove
                    </Button>
                  </span>
                </header>
                <div className="project-row__fields">
                  <Field label="Project name">
                    <Input value={project.name} placeholder="e.g. Website redesign" onChange={(event) => updateProject(project.id, 'name', event.target.value)} />
                  </Field>
                  <Field label="Hourly rate">
                    <Input
                      numeric
                      prefix={currencySymbol(form.currency)}
                      align="right"
                      value={project.rate}
                      onChange={(event) => updateProject(project.id, 'rate', event.target.value)}
                    />
                  </Field>
                  <Field
                    label="Monthly hour limit"
                    optional
                  >
                    <Input
                      numeric
                      suffix="h"
                      align="right"
                      value={project.budget || ''}
                      placeholder="No limit"
                      onChange={(event) => updateProject(project.id, 'budget', event.target.value)}
                    />
                  </Field>
                </div>
              </section>
            );
          })()
        ))}
      </div>
    </Dialog>
  );
}

export function InvoiceDialog({
  invoice,
  clients,
  entries,
  invoices = [],
  settings,
  selectedIds = [],
  onClose,
  onSubmit,
}) {
  const currentEntryIds = invoice?.entryIds || [];
  const eligible = entries.filter((entry) =>
    !entry.running
    && (currentEntryIds.includes(entry.id) || (entry.billable && !entry.invoiced)),
  );
  const selectedClient = invoice?.clientId
    || eligible.find((entry) => selectedIds.includes(entry.id))?.clientId
    || eligible[0]?.clientId
    || clients[0]?.id;
  const initialIssued = invoice?.issued || localDate();
  const initialClient = getClient(clients, selectedClient);
  const initialDue = invoice?.due || (() => {
    const due = new Date(`${initialIssued}T12:00:00`);
    due.setDate(due.getDate() + (initialClient?.terms ?? 14));
    return localDate(due);
  })();
  const [clientId, setClientId] = React.useState(selectedClient);
  const [billingProfileId, setBillingProfileId] = React.useState(
    invoice?.billingProfileId
      || settings.defaultBillingProfileId
      || settings.billingProfiles?.[0]?.id
      || '',
  );
  const [picked, setPicked] = React.useState(() =>
    (invoice?.entryIds || selectedIds).filter((id) => eligible.some((entry) => entry.id === id)),
  );
  const [additionalItems, setAdditionalItems] = React.useState(() =>
    (invoice?.additionalItems || []).map((item) => ({
      ...item,
      quantity: String(item.quantity ?? 1),
      unitPrice: String(item.unitPrice ?? ''),
    })),
  );
  const [issued, setIssued] = React.useState(initialIssued);
  const [due, setDue] = React.useState(initialDue);
  const [showEntryDates, setShowEntryDates] = React.useState(invoice?.showEntryDates !== false);
  const [template, setTemplate] = React.useState(
    invoice?.template || clientInvoiceFormat(initialClient).defaultTemplate,
  );
  const [clientNumber, setClientNumber] = React.useState(
    invoice?.clientNumber || nextClientInvoiceNumber(invoices.filter((item) => item.id !== invoice?.id), selectedClient),
  );
  const [servicePeriodStart, setServicePeriodStart] = React.useState(invoice?.servicePeriodStart || '');
  const [servicePeriodEnd, setServicePeriodEnd] = React.useState(invoice?.servicePeriodEnd || '');
  const [error, setError] = React.useState('');
  const [taskQuery, setTaskQuery] = React.useState('');
  const [taskProjectFilter, setTaskProjectFilter] = React.useState('all');
  const [taskPage, setTaskPage] = React.useState(1);
  const [taskPageSize, setTaskPageSize] = React.useState(8);
  const client = getClient(clients, clientId);
  const billingProfile = getBillingProfile(settings, billingProfileId);
  const clientEntries = eligible
    .filter((entry) => entry.clientId === clientId)
    .sort((a, b) => new Date(b.start) - new Date(a.start));
  const invoiceProjectOptions = (client?.projects || [])
    .filter((project) => clientEntries.some((entry) => entry.projectId === project.id))
    .map((project) => ({ value: project.id, label: project.name }));
  const matchingEntries = clientEntries.filter((entry) => {
    const project = getProject(clients, entry.clientId, entry.projectId);
    if (taskProjectFilter !== 'all' && entry.projectId !== taskProjectFilter) return false;
    return `${entry.task} ${entry.description || ''} ${project?.name || ''}`
      .toLowerCase()
      .includes(taskQuery.trim().toLowerCase());
  });
  const taskPages = pageCount(matchingEntries.length, taskPageSize);
  const pagedEntries = pageSlice(matchingEntries, Math.min(taskPage, taskPages), taskPageSize);
  React.useEffect(() => {
    setPicked((current) => current.filter((id) => clientEntries.some((entry) => entry.id === id)));
    setTaskProjectFilter('all');
  }, [clientId]);
  React.useEffect(() => {
    setTaskPage(1);
  }, [clientId, taskQuery, taskProjectFilter, taskPageSize]);
  React.useEffect(() => {
    setTaskPage((current) => Math.min(current, taskPages));
  }, [taskPages]);

  const timeSubtotal = clientEntries
    .filter((entry) => picked.includes(entry.id))
    .reduce((sum, entry) => sum + entryAmount(entry, clients), 0);
  const subtotal = timeSubtotal + additionalItemsSubtotal(additionalItems);
  const taxRate = Number(billingProfile?.taxRate) || 0;
  const total = subtotal + ((subtotal * taxRate) / 100);

  const updateAdditionalItem = (itemId, key, value) => {
    setAdditionalItems((current) => current.map((item) =>
      item.id === itemId ? { ...item, [key]: value } : item));
    if (error) setError('');
  };

  const addAdditionalItem = () => {
    setAdditionalItems((current) => [
      ...current,
      {
        id: uid('invoice-item'),
        description: '',
        quantity: '1',
        unitPrice: '',
      },
    ]);
    if (error) setError('');
  };

  const submit = () => {
    if (!picked.length && !additionalItems.length) {
      setError('Select tracked time or add an additional item.');
      return;
    }
    const invalidItem = additionalItems.find((item) => {
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      return !item.description.trim()
        || !Number.isFinite(quantity)
        || quantity <= 0
        || item.unitPrice === ''
        || !Number.isFinite(unitPrice)
        || unitPrice < 0;
    });
    if (invalidItem) {
      setError('Complete each additional item with a description, positive quantity, and unit price.');
      return;
    }
    if (!issued || !due) {
      setError('Choose an issue date and due date.');
      return;
    }
    if (due < issued) {
      setError('The due date cannot be before the issue date.');
      return;
    }
    if (Boolean(servicePeriodStart) !== Boolean(servicePeriodEnd)) {
      setError('Set both service period dates, or leave both empty to use the tracked time.');
      return;
    }
    if (servicePeriodStart && servicePeriodEnd < servicePeriodStart) {
      setError('The service period cannot end before it starts.');
      return;
    }
    onSubmit({
      id: invoice?.id,
      clientId,
      entryIds: picked,
      additionalItems: additionalItems.map((item) => ({
        id: item.id,
        description: item.description.trim(),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      })),
      billingProfileId,
      issued,
      due,
      showEntryDates,
      template,
      clientNumber: clientNumber.trim(),
      servicePeriodStart,
      servicePeriodEnd,
    });
  };

  return (
    <Dialog
      wide
      title={invoice ? `Edit draft #${invoice.number}` : 'New invoice'}
      subtitle={invoice ? 'Update its time, additional items, dates, and payment account' : 'Add tracked time, additional items, or both'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            size="sm"
            icon="Receipt"
            disabled={!picked.length && !additionalItems.length}
            onClick={submit}
          >
            {invoice
              ? `Save changes · ${formatMoney(total, client?.currency)}`
              : `Create draft · ${formatMoney(total, client?.currency)}`}
          </Button>
        </>
      }
    >
      {clients.length ? (
        <>
          <div className="form-grid form-grid--two">
            <Field label="Client">
              <Select
                value={clientId}
                onChange={(event) => {
                  const nextClient = getClient(clients, event.target.value);
                  setClientId(event.target.value);
                  if (!invoice && issued) {
                    const nextDue = new Date(`${issued}T12:00:00`);
                    nextDue.setDate(nextDue.getDate() + (nextClient?.terms ?? 14));
                    setDue(localDate(nextDue));
                  }
                  if (!invoice) {
                    setTemplate(clientInvoiceFormat(nextClient).defaultTemplate);
                    setClientNumber(nextClientInvoiceNumber(invoices, event.target.value));
                  }
                  setError('');
                }}
                options={clients.map((item) => ({ value: item.id, label: item.name }))}
                dotColor={client?.color}
              />
            </Field>
            <Field label="Bill from" hint="The profile is saved with this invoice">
              <Select
                value={billingProfileId}
                onChange={(event) => setBillingProfileId(event.target.value)}
                options={(settings.billingProfiles || []).map((profile) => ({
                  value: profile.id,
                  label: `${profile.name} · ${profile.currency}`,
                }))}
              />
            </Field>
          </div>
          <div className="form-grid form-grid--two">
            <Field label="Issue date">
              <Input
                type="date"
                value={issued}
                onChange={(event) => {
                  setIssued(event.target.value);
                  if (error) setError('');
                }}
              />
            </Field>
            <Field label="Due date">
              <Input
                type="date"
                value={due}
                onChange={(event) => {
                  setDue(event.target.value);
                  if (error) setError('');
                }}
              />
            </Field>
          </div>
          <div className="form-grid form-grid--two">
            <Field label="Service period from" optional hint="Leave both empty to use the dates of the selected time">
              <Input
                type="date"
                value={servicePeriodStart}
                onChange={(event) => {
                  setServicePeriodStart(event.target.value);
                  if (error) setError('');
                }}
              />
            </Field>
            <Field label="Service period to" optional>
              <Input
                type="date"
                value={servicePeriodEnd}
                onChange={(event) => {
                  setServicePeriodEnd(event.target.value);
                  if (error) setError('');
                }}
              />
            </Field>
          </div>
          <div className="form-grid form-grid--two">
            <Field label="Document format" hint="Either format can still be downloaded later">
              <Select
                value={template}
                onChange={(event) => setTemplate(event.target.value)}
                options={INVOICE_FORMAT_OPTIONS}
              />
            </Field>
            {template !== 'standard' ? (
              <Field label="Client invoice number" hint="Printed on the client format, e.g. 002">
                <Input
                  numeric
                  value={clientNumber}
                  onChange={(event) => setClientNumber(event.target.value)}
                />
              </Field>
            ) : null}
          </div>
          <Checkbox
            checked={showEntryDates}
            onChange={(event) => setShowEntryDates(event.target.checked)}
            label="Show work dates on invoice"
            note="Adds a Date column to tracked-time rows in the invoice and PDF"
          />
          {error ? <p className="dialog-error" role="alert">{error}</p> : null}
          {billingProfile && client?.currency !== billingProfile.currency ? (
            <p className="dialog-notice">
              This invoice is in {client?.currency}, while the selected payment account is in {billingProfile.currency}.
              Confirm that the account can receive this currency.
            </p>
          ) : null}
          <section className="invoice-editor-section">
            <header className="invoice-editor-section__head">
              <div>
                <h3>Tracked time</h3>
                <p>Select completed billable entries for this client.</p>
              </div>
              <span className="invoice-picker-toolbar__count">{picked.length} selected</span>
            </header>
            {clientEntries.length ? (
              <>
                <div className="invoice-picker-toolbar">
                  <div className="invoice-picker-search">
                    <Input
                      icon="Search"
                      aria-label="Search invoice tasks"
                      placeholder="Search tasks or projects"
                      value={taskQuery}
                      onChange={(event) => setTaskQuery(event.target.value)}
                    />
                  </div>
                  {invoiceProjectOptions.length > 1 ? (
                    <div className="invoice-picker-project">
                      <Select
                        size="sm"
                        aria-label="Filter invoice tasks by project"
                        value={taskProjectFilter}
                        onChange={(event) => setTaskProjectFilter(event.target.value)}
                        options={[
                          { value: 'all', label: 'All projects' },
                          ...invoiceProjectOptions,
                        ]}
                      />
                    </div>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!pagedEntries.length || pagedEntries.every((entry) => picked.includes(entry.id))}
                    onClick={() => setPicked((current) => [
                      ...new Set([...current, ...pagedEntries.map((entry) => entry.id)]),
                    ])}
                  >
                    Select page
                  </Button>
                </div>
                <div className="invoice-entry-picker">
                  {pagedEntries.map((entry) => {
                    const project = getProject(clients, entry.clientId, entry.projectId);
                    return (
                      <label className="invoice-entry-option" key={entry.id}>
                        <Checkbox
                          checked={picked.includes(entry.id)}
                          onChange={(event) => setPicked((current) =>
                            event.target.checked ? [...current, entry.id] : current.filter((id) => id !== entry.id),
                          )}
                        />
                        <span className="invoice-entry-option__main">
                          <strong>{entry.task}</strong>
                          <small>{formatDate(entry.start)} · {project?.name}</small>
                        </span>
                        <span className="invoice-entry-option__hours">{formatDecimalHours(entrySeconds(entry))}h</span>
                        <span className="invoice-entry-option__amount">{formatMoney(entryAmount(entry, clients), client?.currency)}</span>
                      </label>
                    );
                  })}
                  {!pagedEntries.length ? (
                    <div className="invoice-entry-picker__empty">
                      No tasks match this search.
                    </div>
                  ) : null}
                </div>
                <Pagination
                  page={taskPage}
                  pageSize={taskPageSize}
                  total={matchingEntries.length}
                  label="tasks"
                  onPageChange={setTaskPage}
                  onPageSizeChange={setTaskPageSize}
                  pageSizeOptions={[8, 25, 50, 100, 'all']}
                />
              </>
            ) : (
              <div className="invoice-editor-section__empty">
                No unbilled time entries for this client.
              </div>
            )}
          </section>

          <section className="invoice-editor-section">
            <header className="invoice-editor-section__head">
              <div>
                <h3>Additional items</h3>
                <p>Add equipment, expenses, licenses, or fixed fees.</p>
              </div>
              <Button size="sm" icon="Plus" onClick={addAdditionalItem}>Add item</Button>
            </header>
            {additionalItems.length ? (
              <div className="invoice-additional-items">
                {additionalItems.map((item, index) => (
                  <section className="invoice-additional-item" key={item.id}>
                    <header>
                      <strong>Item {index + 1}</strong>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon="Trash2"
                        aria-label={`Remove additional item ${index + 1}`}
                        onClick={() => setAdditionalItems((current) =>
                          current.filter((candidate) => candidate.id !== item.id))}
                      >
                        Remove
                      </Button>
                    </header>
                    <div className="invoice-additional-item__fields">
                      <Field label="Description">
                        <Input
                          value={item.description}
                          placeholder="e.g. Laptop reimbursement"
                          onChange={(event) => updateAdditionalItem(item.id, 'description', event.target.value)}
                        />
                      </Field>
                      <Field label="Quantity">
                        <Input
                          numeric
                          align="right"
                          value={item.quantity}
                          onChange={(event) => updateAdditionalItem(item.id, 'quantity', event.target.value)}
                        />
                      </Field>
                      <Field label="Unit price">
                        <Input
                          numeric
                          prefix={currencySymbol(client?.currency)}
                          align="right"
                          value={item.unitPrice}
                          placeholder="0.00"
                          onChange={(event) => updateAdditionalItem(item.id, 'unitPrice', event.target.value)}
                        />
                      </Field>
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="invoice-editor-section__empty">
                No additional items on this invoice.
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="dialog-empty">
          <strong>Add a client before creating an invoice.</strong>
          <span>Invoices need a client for billing details and currency.</span>
        </div>
      )}
    </Dialog>
  );
}

export function DeleteInvoiceDialog({ invoice, entryCount, onClose, onConfirm }) {
  return (
    <Dialog
      title={`Delete invoice #${invoice.number}?`}
      subtitle="Remove this invoice from your records"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="danger" size="sm" icon="Trash2" onClick={onConfirm}>Delete invoice</Button>
        </>
      }
    >
      <p>
        {entryCount
          ? `${entryCount} ${entryCount === 1 ? 'time entry' : 'time entries'} will return to Unbilled so you can invoice them again.`
          : 'This invoice has no linked time entries.'}
      </p>
    </Dialog>
  );
}

export function DeleteClientDialog({ client, entryCount, invoiceCount, onClose, onConfirm }) {
  const blocked = entryCount > 0 || invoiceCount > 0;
  return (
    <Dialog
      title={blocked ? `Keep ${client.name}` : `Delete ${client.name}?`}
      subtitle={blocked ? 'Historical records still use this client' : 'Remove this client and its projects'}
      onClose={onClose}
      footer={blocked ? (
        <Button size="sm" onClick={onClose}>Close</Button>
      ) : (
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="danger" size="sm" icon="Trash2" onClick={onConfirm}>Delete client</Button>
        </>
      )}
    >
      {blocked ? (
        <div className="delete-usage">
          <p>Deleting this client would leave historical work without its client or project.</p>
          <ul>
            {entryCount ? <li>{entryCount} linked {entryCount === 1 ? 'entry' : 'entries'}</li> : null}
            {invoiceCount ? <li>{invoiceCount} linked {invoiceCount === 1 ? 'invoice' : 'invoices'}</li> : null}
          </ul>
          <p>Remove those records first, then return here to delete the client.</p>
        </div>
      ) : (
        <p>This removes the client and {client.projects.length} {client.projects.length === 1 ? 'project' : 'projects'}. This action can be undone immediately.</p>
      )}
    </Dialog>
  );
}

export function PasswordDialog({ onClose, onSave }) {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [nextPassword, setNextPassword] = React.useState('');
  const [confirmation, setConfirmation] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const save = async () => {
    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (nextPassword.length < 10 || nextPassword.length > 128) {
      setError('The new password must be between 10 and 128 characters.');
      return;
    }
    if (nextPassword !== confirmation) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await onSave({ currentPassword, nextPassword });
    if (!result?.ok) {
      setBusy(false);
      setError(result?.message || 'Hours could not update the password.');
    }
  };

  return (
    <Dialog
      closeOnBackdrop={false}
      title="Change password"
      subtitle="Other signed-in browsers will need to sign in again"
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button variant="primary" size="sm" disabled={busy} onClick={save}>
            {busy ? 'Updating…' : 'Update password'}
          </Button>
        </>
      }
    >
      <Field label="Current password" htmlFor="current-account-password">
        <Input
          id="current-account-password"
          autoFocus
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
      </Field>
      <Field label="New password" hint="10–128 characters" htmlFor="new-account-password">
        <Input
          id="new-account-password"
          type="password"
          autoComplete="new-password"
          value={nextPassword}
          onChange={(event) => setNextPassword(event.target.value)}
        />
      </Field>
      <Field label="Confirm new password" htmlFor="new-account-password-confirmation">
        <Input
          id="new-account-password-confirmation"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
      </Field>
      {error ? <p className="dialog-error" role="alert">{error}</p> : null}
    </Dialog>
  );
}

export function ResetDialog({ onClose, onConfirm }) {
  return (
    <Dialog
      title="Clear workspace"
      subtitle="Remove every client, project, time entry, invoice, and billing profile"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="danger" size="sm" onClick={onConfirm}>Clear everything</Button>
        </>
      }
    >
      <p>This cannot be undone. Export a backup first if there is anything you may want to restore.</p>
    </Dialog>
  );
}
