// Pin Edge Functions to the same region as the database to avoid cross-region latency.
export const EDGE_FUNCTION_REGION = 'ap-southeast-2'

export function withFunctionRegion(nameWithQuery: string): string {
  const sep = nameWithQuery.includes('?') ? '&' : '?'
  return `${nameWithQuery}${sep}forceFunctionRegion=${EDGE_FUNCTION_REGION}`
}
