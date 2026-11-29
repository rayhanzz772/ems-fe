"use client";

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  getPaginationRange,
} from "@/components/ui/pagination";

type PagerProps = {
  page: number;
  pageCount: number;
  total: number;
  shown: number;
  noun: string;
  pageSize: number;
  onPage: (page: number) => void;
};

export function Pager({
  page,
  pageCount,
  total,
  shown,
  noun,
  pageSize,
  onPage,
}: PagerProps) {
  const pages = getPaginationRange(page, pageCount);

  return (
    <div className="flex flex-col gap-3 border-t border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">
        Showing {total ? (page - 1) * pageSize + 1 : 0}–
        {Math.min((page - 1) * pageSize + shown, total)} of {total} {noun}
      </p>
      <Pagination className="mx-0 w-auto justify-start sm:justify-end">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href="#"
              onClick={(event) => {
                event.preventDefault();
                onPage(Math.max(1, page - 1));
              }}
              disabled={page === 1}
            />
          </PaginationItem>
          {pages.map((item, index) =>
            item === "ellipsis" ? (
              <PaginationItem key={`ellipsis-${index}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={item}>
                <PaginationLink
                  href="#"
                  isActive={item === page}
                  onClick={(event) => {
                    event.preventDefault();
                    onPage(item);
                  }}
                >
                  {item}
                </PaginationLink>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <PaginationNext
              href="#"
              onClick={(event) => {
                event.preventDefault();
                onPage(Math.min(pageCount, page + 1));
              }}
              disabled={page === pageCount}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
