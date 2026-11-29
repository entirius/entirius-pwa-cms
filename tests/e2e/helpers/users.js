/**
 * The zeno seed's superuser (todo/access README § Contract): a dev default, never real; a run can name another
 * (`ACCESS_SUPERUSER_*`, fixtures/dataset.js). The access specs log in with it explicitly: `login(page)` alone falls
 * back to `VUE_APP_*` or the seed's `admin`, and every wrong attempt counts toward the 10-attempt lockout of `api/token/`.
 */
const { STAFF } = require('../../fixtures/dataset');

const SUPERUSER = STAFF.admin;

module.exports = { SUPERUSER };
