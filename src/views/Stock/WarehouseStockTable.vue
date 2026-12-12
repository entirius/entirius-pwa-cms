<template>
  <PageLayout class="fs-300 t-body">
    <template #header>
      <PageHeader :title="$t('stock.manage')">
        <template #meta>
          <StatusBadge
            v-if="isManual && dirtyCount > 0"
            tone="warning"
            :dot="false"
            :label="`${$t('stock.unsaved')}: ${dirtyCount}`"
          />
        </template>
        <!-- The picker is too wide for the meta beside the title (a 390 px phone squeezes the H1): it is the page's
             control, left of the ActionBar on desktop and under the title on a phone, out of the pinned actions. -->
        <template #controls>
          <StockWarehousePicker />
        </template>
        <template v-if="isManual" #actions>
          <ActionBar :actions="headerActions" />
        </template>
      </PageHeader>
    </template>

    <template #toolbar>
      <div class="list-toolbar stock-table__toolbar">
        <BasicInput
          v-model="search"
          :placeholder="$t('stock.search_sku')"
          :aria-label="$t('stock.search_sku')"
          icon="search"
          class="list-search stock-table__search"
          @input="debouncedFetch(onSearch)"
        />
        <div class="filter-chip-row" role="group" :aria-label="$t('stock.status')">
          <FilterChip
            v-for="filter in filters"
            :key="filter.key"
            :label="filter.label"
            :active="activeFilter === filter.key"
            @click="setFilter(filter.key)"
          />
        </div>
      </div>
    </template>

    <div
      v-if="!isManual"
      class="flex ai-ct gap-5 mb-8 p-8 bg-accent-subtle rounded t-strong fs-200"
    >
      <FontAwesomeIcon :icon="$icons.lock" />
      <span>{{ $t("stock.integration_readonly") }}</span>
    </div>

    <Loader v-if="loading" block />

    <DataTable
      v-else
      :columns="columns"
      :rows="products"
      row-key="sku"
      empty-size="md"
      :empty-text="$t('stock.no_stock')"
    >
      <template #cell-thumbnail="{ row }">
        <ProductThumb :src="labelOf(row.sku).thumbnail_url || ''" :alt="labelOf(row.sku).name || row.sku" />
      </template>
      <template #cell-name="{ row }">{{ labelOf(row.sku).name || "—" }}</template>
      <template #cell-sku="{ row }">
        <span :class="{ 't-negative': row.has_stock && row.quantity === 0 }">{{ row.sku }}</span>
      </template>
      <template #cell-quantity="{ row }">
        <NumberInput
          v-if="isManual"
          :model-value="getDisplayQty(row)"
          :min="0"
          :aria-label="`${$t('stock.quantity')}: ${row.sku}`"
          @update:model-value="(val) => onQtyChange(row.sku, val, row)"
        />
        <span v-else>{{ row.has_stock ? row.quantity : "—" }}</span>
      </template>
      <template #cell-dispatch_resolved="{ row }">
        <span v-if="row.dispatch_resolved != null">
          {{ $t("stock.dispatch_hours", { hours: row.dispatch_resolved }) }}
        </span>
        <span v-else class="t-muted fs-200">—</span>
      </template>
      <template #cell-status="{ row }">
        <StatusBadge v-if="isDirty(row.sku)" :label="$t('stock.unsaved')" tone="warning" />
        <StatusBadge v-else-if="!row.has_stock" :label="$t('stock.no_stock_label')" tone="neutral" />
      </template>
    </DataTable>

    <template v-if="totalCount > pageSize" #footer>
      <Pagination
        :page="currentPage"
        :pages="Math.ceil(totalCount / pageSize)"
        @update:page="onPageChange"
      />
    </template>

    <ImportCSVModal
      v-if="showImportModal"
      :warehouse-code="warehouse?.code"
      @close="showImportModal = false"
      @imported="onCsvImported"
    />
  </PageLayout>
</template>

<script>
import { useLoaderStore } from "@/stores/loader"
import { useNotifyStore } from "@/stores/notify"
import { useFormErrors } from "@/composables/useFormErrors"
import { notifyApiError } from "@/composables/useNotify"
import { GET_WarehouseProducts, PATCH_WarehouseStock } from "@/api/stock/api"
import { GET_Products } from "@/api/pim/api"
import { useMuninStore } from "@/stores/munin"
import { useAccessStore } from "@/stores/access"
import { AREAS } from "@/configs/areas"
import { usePimChannelStore } from "@/stores/pimChannel"
import { useSearchDebounce } from "@/composables/useSearchDebounce"
import ImportCSVModal from "./ImportCSVModal.vue"
import StockWarehousePicker from "./StockWarehousePicker.vue"

export default {
  name: "WarehouseStockTable",
  components: { ImportCSVModal, StockWarehousePicker },
  inject: ["activeWarehouse"],
  setup() {
    const loader = useLoaderStore()
    const notify = useNotifyStore()
    const formErrors = useFormErrors()
    const { debouncedFetch } = useSearchDebounce()
    const munin = useMuninStore()
    const pimChannel = usePimChannelStore()
    return { loader, notify, formErrors, debouncedFetch, munin, pimChannel }
  },
  data() {
    return {
      products: [],
      totalCount: 0,
      currentPage: 1,
      pageSize: 50, // at most 100: one PIM `sku__in` request takes 100 SKUs
      loading: false,
      dirtyItems: {},
      activeFilter: "all",
      search: "",
      showImportModal: false,
      // sku -> { name, thumbnail_url } of the page's products, from PIM
      labels: {},
    }
  },
  computed: {
    warehouse() {
      return this.activeWarehouse()
    },
    isManual() {
      return this.warehouse?.source_type === "manual"
    },
    dirtyCount() {
      return Object.keys(this.dirtyItems).length
    },
    filters() {
      return [
        { key: "all", label: this.$t("stock.filter_all") },
        { key: "with_stock", label: this.$t("stock.filter_with_stock") },
        { key: "no_stock", label: this.$t("stock.filter_no_stock") },
      ]
    },
    columns() {
      const named = Object.keys(this.labels).length > 0
      return [
        // The product's picture and name come from PIM (fetchLabels); a phone reads the SKU and the status under the name.
        // Without any name the SKU alone names the row.
        ...(named
          ? [
              { key: "thumbnail", label: "", width: "60px", mobile: "media" },
              { key: "name", label: this.$t("stock.product"), width: "2fr", truncate: true },
            ]
          : []),
        { key: "sku", label: this.$t("stock.sku"), width: "1fr", truncate: true, ...(named && { mobile: "sub" }) },
        { key: "quantity", label: this.$t("stock.quantity"), width: "160px" },
        { key: "dispatch_resolved", label: this.$t("stock.dispatch_time"), width: "max-content", priority: 2 },
        { key: "status", label: this.$t("stock.status"), width: "max-content", align: "right", mobile: "sub" },
      ]
    },
    headerActions() {
      return [
        { key: "import", label: this.$t("stock.import_csv"), role: "secondary", onClick: this.openImport },
        {
          key: "save",
          label: this.$t("stock.save_all"),
          role: "primary",
          disabled: this.dirtyCount === 0,
          onClick: this.saveAll,
        },
      ]
    },
  },
  watch: {
    warehouse: {
      handler(newVal) {
        if (newVal) {
          this.dirtyItems = {}
          this.currentPage = 1
          this.activeFilter = "all"
          this.fetchProducts()
        }
      },
      immediate: true,
    },
  },
  methods: {
    async fetchProducts() {
      if (!this.warehouse) return
      this.loading = true
      try {
        const params = { page: this.currentPage, page_size: this.pageSize }
        if (this.search) params.search = this.search
        if (this.activeFilter === "with_stock") params.has_stock = "true"
        if (this.activeFilter === "no_stock") params.has_stock = "false"

        const { data } = await GET_WarehouseProducts(this.warehouse.code, params)
        this.products = data.results || []
        this.totalCount = data.count || 0
        this.fetchLabels(this.products.map((row) => row.sku))
      } catch (err) {
        notifyApiError(this.notify, err, this.$t("notifications.error"))
      } finally {
        this.loading = false
      }
    },
    // One PIM request per page (`sku__in`, django-pim 3.12): names and pictures in the warehouse's channel. An
    // older PIM ignores the filter and answers other products: then no names at all, never a chance few. A failure is
    // silent: the SKUs alone still make the list. A role without PIM products asks nothing (a 403 would raise the
    // global "access denied" toast). The names of the last page stay until the new ones arrive (no "—" after a save).
    async fetchLabels(skus) {
      const request = (this.labelsRequest = (this.labelsRequest || 0) + 1)
      const channel = this.warehouse?.channel_idxs?.[0] || this.pimChannel.activeChannelIdx
      const canReadPim = this.munin.isPanelEnabled("pim") && useAccessStore().can(AREAS.PIM_PRODUCTS)
      if (!skus.length || !channel || !canReadPim) {
        this.labels = {}
        return
      }
      try {
        const { data } = await GET_Products(channel, { sku__in: skus.join(","), page_size: skus.length })
        // A later page asked again meanwhile: its answer wins.
        if (request !== this.labelsRequest) return
        const wanted = new Set(skus)
        const found = data.results || []
        const filtered = found.every((product) => wanted.has(product.sku))
        this.labels = filtered ? Object.fromEntries(found.map(({ sku, name, thumbnail_url }) => [sku, { name, thumbnail_url }])) : {}
      } catch {
        if (request === this.labelsRequest) this.labels = {}
      }
    },
    labelOf(sku) {
      return this.labels[sku] || {}
    },
    getDisplayQty(item) {
      if (item.sku in this.dirtyItems) return this.dirtyItems[item.sku]
      return item.has_stock ? item.quantity : 0
    },
    isDirty(sku) {
      return sku in this.dirtyItems
    },
    onQtyChange(sku, value, item) {
      const originalQty = item.has_stock ? item.quantity : null
      if (originalQty === value) {
        delete this.dirtyItems[sku]
      } else {
        this.dirtyItems[sku] = value
      }
      this.dirtyItems = { ...this.dirtyItems }
    },
    setFilter(filter) {
      this.activeFilter = filter
      this.currentPage = 1
      this.dirtyItems = {}
      this.fetchProducts()
    },
    onSearch() {
      this.currentPage = 1
      this.fetchProducts()
    },
    async saveAll() {
      if (this.dirtyCount === 0) return
      this.loader.loaderStart()
      try {
        const items = Object.entries(this.dirtyItems).map(([sku, quantity]) => ({
          sku,
          quantity,
        }))
        await PATCH_WarehouseStock(this.warehouse.code, { items })
        this.dirtyItems = {}
        this.notify.spawnNotification({ type: "positive", msg: this.$t("stock.saved") })
        this.fetchProducts()
      } catch (err) {
        this.formErrors.handleApiError(err)
        notifyApiError(this.notify, err, this.$t("notifications.save_error"))
      } finally {
        this.loader.loaderFinish()
      }
    },
    onPageChange(page) {
      this.currentPage = page
      this.dirtyItems = {}
      this.fetchProducts()
    },
    openImport() {
      this.showImportModal = true
    },
    onCsvImported() {
      this.showImportModal = false
      this.fetchProducts()
    },
  },
}
</script>
