import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_equalsString,
  filterFn_includesString,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_datetime,
  tableFeatures,
} from '@tanstack/react-table'

import { useQuery } from '@tanstack/react-query'

import { StatusPill } from './status'
import { adminFrontsQuery } from '@/hooks/api/admin/fronts'
import { BUSINESS_TIME_ZONE } from '@/lib/utils'
import type { Inquiry } from '@/types'

export const inquiryFeatures = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  rowPaginationFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, datetime: sortFn_datetime },
  filterFns: { includesString: filterFn_includesString, equalsString: filterFn_equalsString },
})

const col = createColumnHelper<typeof inquiryFeatures, Inquiry>()

const timeFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: BUSINESS_TIME_ZONE })

export const formatReceived = (iso: string) => timeFmt.format(new Date(iso))

/** Filter value for messages with no front recorded (sent before fronts, or from a deleted front). */
export const NO_FRONT = '__none'
/** Filter value for "All fronts". Like NO_FRONT, it can never be a front's short name (those start with a letter). */
export const ALL_FRONTS = '__all'

/** The name of the front a message came from. */
export function useFrontName() {
  const { data: fronts } = useQuery(adminFrontsQuery())
  return (slug: string | null) => (slug ? (fronts?.find((f) => f.slug === slug)?.name ?? slug) : 'Not recorded')
}

function FrontName({ slug }: { slug: string | null }) {
  const name = useFrontName()
  return <span className="truncate text-mute">{name(slug)}</span>
}

export const inquiryColumns = col.columns([
  col.accessor('name', {
    header: 'From',
    sortFn: 'alphanumeric',
    cell: ({ row }) => (
      <div className="min-w-0">
        <p className={row.original.status === 'new' ? 'truncate font-semibold' : 'truncate'}>{row.original.name}</p>
        <p className="truncate text-xs text-mute">{row.original.company || row.original.email}</p>
      </div>
    ),
  }),
  col.accessor((r) => r.projectType ?? '', {
    id: 'projectType',
    header: 'Project',
    sortFn: 'alphanumeric',
    cell: ({ row }) => (
      <div className="min-w-0">
        <p className="truncate">{row.original.projectType || 'Not specified'}</p>
        {row.original.budget ? <p className="truncate text-xs text-mute">{row.original.budget}</p> : null}
      </div>
    ),
  }),
  col.accessor((r) => r.front ?? NO_FRONT, {
    id: 'front',
    header: 'Front',
    filterFn: 'equalsString',
    cell: ({ row }) => <FrontName slug={row.original.front} />,
  }),
  col.accessor('status', {
    header: 'Status',
    filterFn: 'equalsString',
    cell: ({ getValue }) => <StatusPill status={getValue()} />,
  }),
  col.accessor((r) => new Date(r.createdAt), {
    id: 'createdAt',
    header: 'Received',
    sortFn: 'datetime',
    cell: ({ row }) => <span className="whitespace-nowrap text-mute">{formatReceived(row.original.createdAt)}</span>,
  }),
  // Hidden column that feeds the search box.
  col.accessor((r) => [r.name, r.email, r.company, r.projectType, r.budget, r.timeline, r.message].filter(Boolean).join(' '), {
    id: 'search',
    filterFn: 'includesString',
  }),
])
