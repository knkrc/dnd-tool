/** Ids are lowercase ASCII letters, digits and single dashes, so they are safe as file names. */
export const ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

/** "Kayıp Madenin Şarkısı" becomes "kayip-madenin-sarkisi". */
export function slugify(name: string): string {
  const ascii = name
    .replace(/ı/g, "i")
    .replace(/İ/g, "i")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const slug = ascii
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return slug === "" ? "untitled" : slug;
}
