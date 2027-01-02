/** Opaque worker session binding; never an API key, account ID or persisted in
 * the page. A stale tab cannot mutate another account after a connection switch. */
let current:string|undefined;
export const accountLease=()=>current;
export function setAccountLease(lease:string|undefined){current=lease;}
