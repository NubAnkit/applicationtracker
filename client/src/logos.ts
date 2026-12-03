// Guesses a company's website from its job link or name, for showing its logo.

// Job boards and applicant-tracking hosts that say nothing about the employer by themselves.
const NOT_THE_COMPANY = /(^|\.)(oraclecloud\.com|linkedin\.com|indeed\.com|glassdoor\.com|joinhandshake\.com|wellfound\.com|ziprecruiter\.com|example\.com|google\.com\/search)$/

const LEGAL_SUFFIXES = /\b(inc|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|group|holdings|technologies|technology)\b\.?/g

// The employer's slug in an applicant-tracking URL: jobs.lever.co/palantir → palantir.
function atsSlug(url: URL): string | null {
  const host = url.hostname.toLowerCase()
  const first = url.pathname.split('/').filter(Boolean)[0]
  if (host.endsWith('.myworkdayjobs.com')) return host.split('.')[0]
  if (host === 'jobs.lever.co' || host === 'jobs.ashbyhq.com' || host === 'jobs.smartrecruiters.com') return first ?? null
  if (host.endsWith('greenhouse.io')) return url.searchParams.get('for') ?? (first && first !== 'embed' ? first : null)
  if (host.endsWith('.icims.com')) return host.split('.')[0].replace(/^(careers|jobs)-/, '')
  return null
}

// careers.google.com → google.com, jobs.example.co.uk → example.co.uk
function registrableDomain(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.')
  const twoPartTld = parts.length > 2 && /^(co|com|org|net|ac)$/.test(parts.at(-2)!) && parts.at(-1)!.length === 2
  return parts.slice(twoPartTld ? -3 : -2).join('.')
}

function fromLink(link: string | null | undefined): string | null {
  if (!link) return null
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`)
  } catch {
    return null
  }
  const slug = atsSlug(url)
  if (slug) return `${slug.toLowerCase().replace(/[^a-z0-9-]/g, '')}.com`
  if (NOT_THE_COMPANY.test(url.hostname.toLowerCase()) || /\b(myworkdayjobs|lever|ashbyhq|smartrecruiters|icims|greenhouse)\b/.test(url.hostname)) return null
  return registrableDomain(url.hostname)
}

function fromName(company: string | null | undefined): string | null {
  const base = (company ?? '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(LEGAL_SUFFIXES, '')
    .replace(/[^a-z0-9]/g, '')
  return base ? `${base}.com` : null
}

const cleanDomain = (d: string) =>
  d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0] || null

/** The website to fetch a logo for: an explicit override, else a guess from the link, else from the name. */
export function companyDomain(a: { company?: string | null; link?: string | null; company_domain?: string | null }): string | null {
  if (a.company_domain) return cleanDomain(a.company_domain)
  return fromLink(a.link) ?? fromName(a.company)
}
