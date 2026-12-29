import { UUID_PATTERN } from '../people/people-schema'
import type { TableSchema } from '../table/table-params'

export type OverviewFilter = 'class' | 'days'

// Seven days is the default and stays out of the URL.
export const OVERVIEW_SCHEMA: TableSchema<OverviewFilter> = {
  filters: { class: (value) => UUID_PATTERN.test(value), days: (value) => value === '30' },
  sorts: [],
  defaultSort: '',
}
