import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// The site's public address. Change this one line if you move to your own domain.
export const SITE_URL = 'https://fortnitehub.vercel.app'

interface PageMeta {
  title: string
  description: string
  // Keep search engines out of pages that shouldn't be listed (e.g. 404).
  noindex?: boolean
}

const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

// Sets the browser-tab / Google title, the description Google shows under it,
// the canonical address (without ?filters), and the social preview text.
export const usePageMeta = ({ title, description, noindex = false }: PageMeta) => {
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = title
    setMeta('meta[name="description"]', 'name', 'description', description)
    setMeta('meta[property="og:title"]', 'property', 'og:title', title)
    setMeta('meta[property="og:description"]', 'property', 'og:description', description)
    setMeta('meta[property="og:url"]', 'property', 'og:url', `${SITE_URL}${pathname}`)
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title)
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description)
    setMeta('meta[name="robots"]', 'name', 'robots', noindex ? 'noindex' : 'index, follow')

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = `${SITE_URL}${pathname}`
  }, [title, description, noindex, pathname])
}
