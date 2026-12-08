export interface DocumentIdentityInput {
  name: string;
  size?: number;
  base64: string;
}

export function createDocumentIdentity({ name, size = 0, base64 }: DocumentIdentityInput): string {
  return [
    name.trim().toLowerCase(),
    String(size),
    String(base64.length),
    base64.slice(0, 96),
    base64.slice(-96),
  ].join('|');
}

export function isDuplicateDocumentIdentity(
  identity: string,
  identities: Record<string, string>,
): boolean {
  return Object.values(identities).some((savedIdentity) => savedIdentity === identity);
}
