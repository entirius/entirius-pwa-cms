// One rule for "which channel does this screen use": the requested one (a `?channel=` deep link), else the store's
// current channel (picked earlier, or the env one), else the first channel the backend lists. '' when there is none:
// the caller then shows its empty state instead of calling the API.
export function resolveChannelIdx({ requested = "", activeIdx = "", channels = [] } = {}) {
  return requested || activeIdx || channels[0]?.idx || "";
}
