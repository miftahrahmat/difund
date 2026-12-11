export function isOwner(
  email: string | null | undefined,
  ownerEmail: string,
): boolean {
  const a = email?.trim().toLowerCase();
  const b = ownerEmail.trim().toLowerCase();
  return !!a && !!b && a === b;
}
