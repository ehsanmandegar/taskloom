import fs from "node:fs";
const R = "\r\n";
function edit(file, pairs) {
  let src = fs.readFileSync(file, "utf8");
  for (const [old, next, expected = 1] of pairs) {
    const count = src.split(old).length - 1;
    if (count !== expected) throw new Error(file + ": expected " + expected + " found " + count + " for " + JSON.stringify(old.slice(0, 90)));
    src = src.split(old).join(next);
  }
  fs.writeFileSync(file, src, "utf8");
}

edit("src/sdlc_dashboard.jsx", [
  ['import { t, tf, getDirection } from "./i18n";', 'import { t, tf, getDirection, formatNumber } from "./i18n";'],
  ["  const { t, direction } = useTranslation();", "  const { t, direction, language } = useTranslation();"],
  ["  const formatDate = (dateString) => {" + R + "    const date = new Date(dateString);" + R + "    return new Intl.DateTimeFormat('fa-IR-u-nu-latn', {" + R + "      dateStyle: 'short'," + R + "      timeStyle: 'short'" + R + "    }).format(date);" + R + "  };", "  const formatDate = (dateString) => {" + R + "    const date = new Date(dateString);" + R + "    return new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US', {" + R + "      dateStyle: 'short'," + R + "      timeStyle: 'short'" + R + "    }).format(date);" + R + "  };"],
  ["stats.total.toLocaleString('fa-IR')", "formatNumber(stats.total, language)"],
  ["stats.active.toLocaleString('fa-IR')", "formatNumber(stats.active, language)"],
  ["stats.pendingHuman.toLocaleString('fa-IR')", "formatNumber(stats.pendingHuman, language)"],
  ["stats.completed.toLocaleString('fa-IR')", "formatNumber(stats.completed, language)"],
  ["stats.failed.toLocaleString('fa-IR')", "formatNumber(stats.failed, language)"],
  ["stats.revisions.toLocaleString('fa-IR')", "formatNumber(stats.revisions, language)"],
  ["{stageTasks.length.toLocaleString('fa-IR')}", "{formatNumber(stageTasks.length, language)}", 2],
  ["{(currentIndex + 1).toLocaleString('fa-IR')}", "{formatNumber(currentIndex + 1, language)}"],
]);

edit("src/sdlc_pipeline_view.jsx", [
  ["  const { t, direction } = useTranslation();", "  const { t, direction, language, formatNumber } = useTranslation();"],
  ["{stageTasks.length.toLocaleString('fa-IR')}", "{formatNumber(stageTasks.length)}"],
  ["new Date(visibleTask.created_at).toLocaleString('fa-IR-u-nu-latn', {", "new Date(visibleTask.created_at).toLocaleString(language === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US', {"],
  ["{(taskIndex + 1).toLocaleString('fa-IR')} / {stageTasks.length.toLocaleString('fa-IR')}", "{formatNumber(taskIndex + 1)} / {formatNumber(stageTasks.length)}"],
]);

edit("src/sdlc_stats_summary.jsx", [
  ["  const { t } = useTranslation();", "  const { t, formatNumber } = useTranslation();"],
  ["stats.total.toLocaleString('fa-IR')", "formatNumber(stats.total)"],
  ["stats.running.toLocaleString('fa-IR')", "formatNumber(stats.running)"],
  ["stats.needsApproval.toLocaleString('fa-IR')", "formatNumber(stats.needsApproval)"],
  ["stats.done.toLocaleString('fa-IR')", "formatNumber(stats.done)"],
  ["stats.failed.toLocaleString('fa-IR')", "formatNumber(stats.failed)"],
  ["stats.revisions.toLocaleString('fa-IR')", "formatNumber(stats.revisions)"],
]);

edit("src/sdlc_automation.jsx", [
  ["export function Timeline({events}) {" + R + "  const { t } = useTranslation();", "export function Timeline({events}) {" + R + "  const { t, language } = useTranslation();"],
  ["new Date(event.at).toLocaleTimeString('fa-IR-u-nu-latn')", "new Date(event.at).toLocaleTimeString(language === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US')"],
]);

edit("src/runtime_status.jsx", [
  ["import { t, tf } from './i18n';", "import { t, tf, getLanguage } from './i18n';"],
  ["lastRefresh.toLocaleTimeString('fa-IR-u-nu-latn')", "lastRefresh.toLocaleTimeString(getLanguage() === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US')", 2],
]);

edit("src/project_builder.js", [
  ["import { t, tf } from './i18n.ts';", "import { t, tf, formatNumber } from './i18n.ts';"],
  ["stage.files.length.toLocaleString('fa-IR')", "formatNumber(stage.files.length)"],
]);

edit("src/project_builder.jsx", [
  ["  const { language } = useTranslation();", "  const { language, formatNumber } = useTranslation();"],
  ["result.files_written.toLocaleString('fa-IR')", "formatNumber(result.files_written)", 2],
  ["Object.keys(result.folders).length.toLocaleString('fa-IR')", "formatNumber(Object.keys(result.folders).length)", 2],
]);
console.log("batch 8 ok");