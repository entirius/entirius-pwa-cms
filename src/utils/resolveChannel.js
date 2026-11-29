// One rule for "which channel does this screen use": the requested one (a `?channel=` deep link), else the store's
// active channel (picked earlier, else VUE_APP_CHANNEL, healed to a channel the backend lists).
export function resolveChannelIdx({ requested = "", activeIdx = "" } = {}) {
  return requested || activeIdx;
}
