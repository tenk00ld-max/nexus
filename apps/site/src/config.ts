/** Everything the owner fills in before launch. Empty means "not known": the site then says so. */
export const SITE = {
  /** "owner/name" of the GitHub repository whose releases hold the Windows installer. */
  repository: (import.meta.env.VITE_GITHUB_REPOSITORY as string | undefined) ?? '',
  contactEmail: '',
  publisher: '',
  /** Known only when the GitHub Pages workflow builds the site. */
  host: import.meta.env.VITE_ON_PAGES ? 'GitHub Pages. GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, United States.' : ''
}
