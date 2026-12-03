import { useState } from 'react'
import { companyDomain } from '../logos'

interface Props {
  company: string
  link?: string | null
  domain?: string | null
  size?: number
}

// A company's favicon in a small paper tile, or its first letter when no logo is found.
export function CompanyLogo({ company, link, domain, size = 24 }: Props) {
  const site = companyDomain({ company, link, company_domain: domain })
  const [failedFor, setFailedFor] = useState<string | null>(null)
  const showLogo = site && failedFor !== site

  return (
    <span className="company-logo" style={{ width: size + 6, height: size + 6 }} aria-hidden="true">
      {showLogo ? (
        <img src={`/api/logo?domain=${encodeURIComponent(site)}`} width={size} height={size} alt="" loading="lazy" onError={() => setFailedFor(site)} />
      ) : (
        <span className="company-logo__letter" style={{ fontSize: Math.round(size * 0.7) }}>
          {company.trim().charAt(0).toUpperCase() || '?'}
        </span>
      )}
    </span>
  )
}
