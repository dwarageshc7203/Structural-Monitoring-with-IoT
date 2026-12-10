"use client";

import { useState } from "react";

import {
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type PaginationState,
  type SortingState,
  useTable,
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, Search, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NODE_IDS } from "@/lib/bridge-telemetry/schema";
import { dataTableFeatures } from "@/lib/data-table-features";
import { useBridgeTelemetryStore } from "@/stores/bridge-telemetry/bridge-telemetry-store";

import { eventLogColumns } from "./event-log-columns";

const severityOptions = ["All", "Normal", "Warning", "Critical"] as const;
const nodeOptions = ["All", ...NODE_IDS, "SYSTEM"] as const;

export function EventLog() {
  const events = useBridgeTelemetryStore((state) => state.events);
  const clearEvents = useBridgeTelemetryStore((state) => state.clearEvents);

  const [sorting, setSorting] = useState<SortingState>([{ id: "timestamp", desc: true }]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({ search: false });
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 8 });

  const table = useTable({
    features: dataTableFeatures,
    data: events,
    columns: eventLogColumns,
    state: { sorting, columnFilters, columnVisibility, pagination },
    getRowId: (row) => row.id,
    autoResetPageIndex: false,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
  });

  const searchQuery = (table.getColumn("search")?.getFilterValue() as string | undefined) ?? "";
  const severityFilter = (table.getColumn("severity")?.getFilterValue() as string | undefined) ?? "All";
  const nodeFilter = (table.getColumn("nodeId")?.getFilterValue() as string | undefined) ?? "All";
  const pageCount = Math.max(table.getPageCount(), 1);
  const filteredCount = table.getFilteredRowModel().rows.length;
  const criticalCount = events.filter((event) => event.severity === "Critical").length;

  function setSelectFilter(columnId: string, value: string) {
    table.getColumn(columnId)?.setFilterValue(value === "All" ? undefined : value);
    table.setPageIndex(0);
  }

  return (
    <Card id="alert-history" className="min-w-0 scroll-mt-16">
      <CardHeader className="border-b has-data-[slot=card-action]:grid-cols-1 md:has-data-[slot=card-action]:grid-cols-[1fr_auto]">
        <CardTitle className="leading-none">Anomaly &amp; Event Log</CardTitle>
        <CardDescription>
          {events.length} events · <span className="text-destructive font-medium">{criticalCount} critical</span>
        </CardDescription>
        <CardAction className="col-start-1 row-start-auto flex w-full flex-wrap gap-2 justify-self-stretch md:col-start-2 md:row-span-2 md:row-start-1 md:w-auto md:justify-end md:justify-self-end">
          <InputGroup className="h-7 w-full md:w-56">
            <InputGroupAddon align="inline-start">
              <Search className="size-3.5" />
            </InputGroupAddon>
            <InputGroupInput
              className="h-7"
              placeholder="Search events..."
              value={searchQuery}
              onChange={(event) => {
                table.getColumn("search")?.setFilterValue(event.target.value || undefined);
                table.setPageIndex(0);
              }}
            />
          </InputGroup>
          <Select value={severityFilter} onValueChange={(value) => setSelectFilter("severity", value)}>
            <SelectTrigger size="sm">
              <span className="text-muted-foreground">Severity:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectGroup>
                {severityOptions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select value={nodeFilter} onValueChange={(value) => setSelectFilter("nodeId", value)}>
            <SelectTrigger size="sm">
              <span className="text-muted-foreground">Node:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectGroup>
                {nodeOptions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={clearEvents} disabled={events.length === 0}>
            <Trash2 /> Clear
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        <Table className="**:data-[slot='table-cell']:px-4 **:data-[slot='table-head']:px-4">
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id} className="py-3 font-normal">
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="py-3 align-middle">
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="text-muted-foreground h-24 text-center"
                >
                  No events yet. Switch the scenario to “Structural Damage (Mid-Span)” to trigger an alert.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <div className="text-muted-foreground flex items-center justify-between px-4 text-sm">
          <span>
            {filteredCount} shown · Page {Math.min(pagination.pageIndex + 1, pageCount)} of {pageCount}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
