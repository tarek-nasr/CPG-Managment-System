import { IconArrowRight } from './icons';

interface PaginationProps {
  page: number;
  pageSize: number;
  /** Total matching records, when known (e.g. from a server-side count). */
  totalCount?: number;
  /** Number of rows on the current page — used to detect the last page when neither totalCount nor hasNextPage is available. */
  rowCount: number;
  /** Explicit "is there a next page" signal (e.g. a server-returned skipToken/cursor). Takes priority over the totalCount/rowCount heuristics. */
  hasNextPage?: boolean;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  /** Selectable page sizes. When provided along with onPageSizeChange, shows a "Rows per page" selector. */
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
}

export function Pagination({
  page, pageSize, totalCount, rowCount, hasNextPage, onPageChange, disabled, pageSizeOptions, onPageSizeChange,
}: PaginationProps) {
  const totalPages = totalCount !== undefined ? Math.max(1, Math.ceil(totalCount / pageSize)) : undefined;
  const hasNext = hasNextPage !== undefined ? hasNextPage : totalPages !== undefined ? page < totalPages : rowCount === pageSize;
  const hasPrev = page > 1;

  return (
    <div className="pagination-bar">
      <div className="pagination-info">
        {totalCount !== undefined
          ? `Page ${page} of ${totalPages} · ${totalCount} total`
          : `Page ${page}`}
      </div>
      <div className="pagination-actions">
        {pageSizeOptions && onPageSizeChange && (
          <div className="pagination-size">
            <label htmlFor="pagination-size-select">Rows per page</label>
            <select
              id="pagination-size-select"
              className="field-select"
              value={pageSize}
              disabled={disabled}
              onChange={e => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>
        )}
        <button className="btn btn-outline btn-sm" disabled={disabled || !hasPrev} onClick={() => onPageChange(page - 1)}>
          <span style={{ display: 'inline-block', transform: 'rotate(180deg)' }}><IconArrowRight /></span> Previous
        </button>
        <button className="btn btn-outline btn-sm" disabled={disabled || !hasNext} onClick={() => onPageChange(page + 1)}>
          Next <IconArrowRight />
        </button>
      </div>
    </div>
  );
}
