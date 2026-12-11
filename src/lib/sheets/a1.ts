/** Kutip nama tab untuk notasi A1: 'Bob''s Tab'. */
export function quoteTab(tab: string): string {
  return `'${tab.replace(/'/g, "''")}'`;
}
