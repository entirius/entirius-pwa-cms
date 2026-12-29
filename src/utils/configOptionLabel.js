// The editor's name of a builder config option (`config_option.*` in the locales): `<prop>_<value>` first, for values
// that only mean something with their prop (margin "true" / "false"), then the value alone ("full_width",
// "section-text"). "" when neither is translated: the caller falls back to the config's own label or the raw value.
// `t` is the app's $t, which returns the key itself for a missing translation.
export function configOptionLabel(t, value, prop = null) {
  const keys = prop ? [`config_option.${prop}_${value}`, `config_option.${value}`] : [`config_option.${value}`];
  for (const key of keys) {
    const label = t(key);
    if (label !== key) return label;
  }
  return "";
}

// The label a config file gives an option of `prop`, for a value the locales do not know (a deployment's own section
// type). "" when the files do not list it.
export function configFileLabel(configs, value, prop) {
  const options = configs.filter((config) => config.prop === prop).flatMap(({ _for }) => Object.values(_for ?? {}).flat());
  return options.find((option) => option?.value === value)?.label || "";
}

// One item of a section's settings summary: "Wyrównanie kafelka: Lewo", but an option that already names its prop
// stands alone ("Szerokość treści", not "Szerokość: Szerokość treści"; "Z marginesem").
export function configSummaryItem(propLabel, valueLabel) {
  if (!propLabel) return valueLabel;
  return valueLabel.toLocaleLowerCase().includes(propLabel.toLocaleLowerCase()) ? valueLabel : `${propLabel}: ${valueLabel}`;
}
