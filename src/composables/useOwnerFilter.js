import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { useAccessStore } from "@/stores/access";
import { defaultOwner } from "@/utils/leadsOutbound";

// The owner chips of Companies, Deals and the deal board (00015 T1). The owner is the URL's, else the last chip this
// user picked on this screen (localStorage, per user), else Mine (All for a read-only role, U18). A Mine nobody chose
// that comes back empty falls back to All once, so a new user never opens on an empty screen; `fellBack` says so.
const read = (key) => {
  try {
    return window.localStorage?.getItem(key) || "";
  } catch {
    return "";
  }
};

const write = (key, value) => {
  try {
    window.localStorage?.setItem(key, value);
  } catch {
    // storage denied or full: the choice lasts until the page closes
  }
};

export function useOwnerFilter(screen, readonly) {
  const route = useRoute();
  const access = useAccessStore();
  const key = computed(() => `leads:owner:${screen}:${access.me?.user?.id ?? ""}`);
  const stored = ref(read(key.value));
  const fellBack = ref(false);
  // the owner the screen opens on when the URL names none
  const ownerDefault = computed(() => (fellBack.value ? "all" : stored.value || defaultOwner(readonly.value)));
  const owner = computed(() => route.query.owner || ownerDefault.value);

  function remember(value) {
    fellBack.value = false;
    stored.value = value;
    write(key.value, value);
  }

  // After a read: true when it was an unchosen, empty Mine and the screen should read again on All.
  function fallBack(empty, filtered = false) {
    if (!empty || filtered || route.query.owner || stored.value || fellBack.value || owner.value !== "me") return false;
    fellBack.value = true;
    return true;
  }

  return { owner, ownerDefault, fellBack, remember, fallBack };
}
