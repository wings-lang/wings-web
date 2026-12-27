type Revision = (node: HTMLElement) => { instance: number; version: number }

export function applySnapshot(target: string, html: string, revision: Revision) {
  const current = document.getElementById(target)
  const template = document.createElement("template")
  template.innerHTML = html.trim()
  const next = template.content.firstElementChild
  if (!current || !(next instanceof HTMLElement) || next.id !== target || template.content.childNodes.length !== 1) return null
  const { instance, version } = revision(next)
  const previous = revision(current)
  if (![instance, version, previous.instance, previous.version].every(value => Number.isSafeInteger(value) && value >= 0)) return null
  if (instance < previous.instance || (instance === previous.instance && version <= previous.version)) return null
  current.replaceWith(next)
  return next
}

export function connectSse(url: string, event: string, update: (html: string) => void) {
  const source = new EventSource(url)
  source.addEventListener(event, message => update((message as MessageEvent<string>).data))
  return source
}
