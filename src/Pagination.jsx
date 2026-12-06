import React from 'react';

const {
  IconButton,
  Select,
} = window.HoursDesignSystem_76f0a9;

export function pageCount(total, pageSize) {
  if (pageSize === 'all') return 1;
  return Math.max(1, Math.ceil(total / Math.max(1, Number(pageSize) || 1)));
}

export function pageSlice(items, page, pageSize) {
  if (pageSize === 'all') return items;
  const resolvedPageSize = Math.max(1, Number(pageSize) || 1);
  const start = (page - 1) * resolvedPageSize;
  return items.slice(start, start + resolvedPageSize);
}

// Page numbers to show: always the first and last, plus a window around the current page.
// Gaps are returned as null so the caller can render an ellipsis.
export function pageWindow(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  let start = Math.max(2, Math.min(page - 1, totalPages - 4));
  let end = Math.min(totalPages - 1, Math.max(page + 1, 5));
  // An ellipsis that would hide a single page shows that page instead.
  if (start === 3) start = 2;
  if (end === totalPages - 2) end = totalPages - 1;
  const pages = [1];
  if (start > 2) pages.push(null);
  for (let value = start; value <= end; value += 1) pages.push(value);
  if (end < totalPages - 1) pages.push(null);
  pages.push(totalPages);
  return pages;
}

export default function Pagination({
  page,
  pageSize,
  total,
  label = 'items',
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100, 'all'],
}) {
  if (!total) return null;

  const resolvedPageSize = pageSize === 'all' ? total : Math.max(1, Number(pageSize) || 1);
  const totalPages = pageCount(total, pageSize);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const first = ((safePage - 1) * resolvedPageSize) + 1;
  const last = Math.min(safePage * resolvedPageSize, total);

  return (
    <nav className="pagination" aria-label={`${label} pagination`}>
      <span className="pagination__summary">
        <span className="pagination__range">{first}–{last}</span> of {total} {label}
      </span>
      <div className="pagination__settings">
        {onPageSizeChange ? (
          <label className="pagination__size">
            <span>Per page</span>
            <Select
              size="sm"
              aria-label={`${label} per page`}
              value={String(pageSize)}
              onChange={(event) => onPageSizeChange(
                event.target.value === 'all' ? 'all' : Number(event.target.value),
              )}
              options={pageSizeOptions.map((value) => ({
                value: String(value),
                label: value === 'all' ? 'All' : String(value),
              }))}
            />
          </label>
        ) : null}
        {totalPages > 1 ? (
          <div className="pagination__controls">
            <IconButton
              icon="ChevronsLeft"
              size="sm"
              outlined
              label={`First ${label} page`}
              disabled={safePage <= 1}
              onClick={() => onPageChange(1)}
            />
            <IconButton
              icon="ChevronLeft"
              size="sm"
              outlined
              label={`Previous ${label} page`}
              disabled={safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
            />
            <span className="pagination__pages">
              {pageWindow(safePage, totalPages).map((value, index) => (value === null ? (
                <span key={`gap-${index}`} className="pagination__gap" aria-hidden="true">…</span>
              ) : (
                <button
                  key={value}
                  type="button"
                  className={value === safePage ? 'pagination__number pagination__number--current' : 'pagination__number'}
                  aria-label={`${label} page ${value}`}
                  aria-current={value === safePage ? 'page' : undefined}
                  onClick={() => onPageChange(value)}
                >
                  {value}
                </button>
              )))}
            </span>
            <span className="pagination__page">Page {safePage} of {totalPages}</span>
            <IconButton
              icon="ChevronRight"
              size="sm"
              outlined
              label={`Next ${label} page`}
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(safePage + 1)}
            />
            <IconButton
              icon="ChevronsRight"
              size="sm"
              outlined
              label={`Last ${label} page`}
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(totalPages)}
            />
          </div>
        ) : null}
      </div>
    </nav>
  );
}
