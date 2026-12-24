// The page sits in an iframe on an RT page: tell the parent the height it
// needs so RT can size the frame (no inner scrollbar).
//   page -> parent  {type: 'call-record:height', height}   (to rt_origin)
export function reportHeight() {
  const rtOrigin = new URLSearchParams(window.location.search).get('rt_origin')
  if (window.parent === window || !rtOrigin) return
  let last = 0
  const send = () => {
    const h = Math.ceil(document.documentElement.scrollHeight)
    if (h !== last) {
      last = h
      window.parent.postMessage({ type: 'call-record:height', height: h }, rtOrigin)
    }
  }
  new ResizeObserver(send).observe(document.body)
  send()
}
