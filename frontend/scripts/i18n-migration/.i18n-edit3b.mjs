import fs from "node:fs";
function rep(file, old, next, expected = 1) {
  let src = fs.readFileSync(file, "utf8");
  const count = src.split(old).length - 1;
  if (count !== expected) throw new Error(file + ": expected " + expected + " occurrence(s), found " + count + " of " + JSON.stringify(old.slice(0, 90)));
  src = src.split(old).join(next);
  fs.writeFileSync(file, src, "utf8");
}
const R = "\r\n";
rep("src/sdlc_dashboard.jsx", 'import { t, tf } from "./i18n";', 'import { t, tf, getDirection } from "./i18n";');
rep("src/sdlc_dashboard.jsx", 'role="tooltip"' + R + 'dir="rtl"' + R + 'className="sdlc-option-help-text"', 'role="tooltip"' + R + 'dir={getDirection()}' + R + 'className="sdlc-option-help-text"');
rep("src/sdlc_dashboard.jsx", '<div className="sdlc-dashboard" dir="rtl">', '<div className="sdlc-dashboard" dir={direction}>');
rep("src/sdlc_dashboard.jsx", 'title="Jira issue"', "title={t('create_task_jira_issue')}");
rep("src/sdlc_dashboard.jsx", "{repo.commit_sha && <span>commit {repo.commit_sha.slice(0, 8)}{repo.pushed ? ' (pushed)' : ''}</span>}", "{repo.commit_sha && <span>commit {repo.commit_sha.slice(0, 8)}{repo.pushed ? ` (${t('sdlc_pushed')})` : ''}</span>}");
rep("src/sdlc_dashboard.jsx", ">GitHub Repository URL</label>", ">{t('sdlc_github_repository_url')}</label>");
rep("src/sdlc_dashboard.jsx", "Create at https://github.com/settings/tokens (repo scope required)", "{t('sdlc_github_token_create_hint')}");
rep("src/sdlc_dashboard.jsx", '<span className="sdlc-tab-off-badge">off</span>', '<span className="sdlc-tab-off-badge">{t(\'sdlc_agent_off\')}</span>');
rep("src/sdlc_dashboard.jsx", "<h4>{label} Agent</h4>", "<h4>{tf('sdlc_agent_heading', label)}</h4>");
rep("src/sdlc_dashboard.jsx", ">Commit {t('and')} Push</button>", ">{t('sdlc_commit')} {t('and')} {t('sdlc_push')}</button>");
rep("src/sdlc_dashboard.jsx", "{agent.repository.provider === 'gitlab' ? 'Merge Request' : t('pull_request')}", "{agent.repository.provider === 'gitlab' ? t('sdlc_merge_request') : t('pull_request')}");
rep("src/release_management.jsx", 'import { t, tf } from "./i18n";', 'import { t, tf, getLanguage } from "./i18n";');
rep("src/release_management.jsx", "const formatDate = value => (value ? new Date(value).toLocaleString('fa-IR-u-nu-latn') : '—');", "const formatDate = value => (value ? new Date(value).toLocaleString(getLanguage() === 'fa' ? 'fa-IR-u-nu-latn' : 'en-US') : '—');");
rep("src/release_management.jsx", '<span className="dashboard-kicker">TASKLOOM / RELEASES</span>', '<span className="dashboard-kicker">{t(\'release_kicker\')}</span>');
rep("src/release_management.jsx", '{task.picks.length > 0 && <small dir="ltr"> — {task.picks.reduce((sum, pick) => sum + pick.files.length, 0)} file(s)</small>}', "{task.picks.length > 0 && <small dir=\"auto\"> — {tf('release_task_files_count', task.picks.reduce((sum, pick) => sum + pick.files.length, 0))}</small>}");
rep("src/release_management.jsx", "<small> {step.kind === 'setup' ? 'setup' : 'test'} · exit {step.exit_code ?? '—'} · {step.duration_seconds}s</small>", "<small> {step.kind === 'setup' ? t('release_step_setup') : t('release_step_test')} {tf('release_step_meta', step.exit_code ?? '—', step.duration_seconds)}</small>");
rep("src/create_task.jsx", "<small>runtime</small><b>{selectedCombo?.runtime || '—'}</b><small>provider</small><b>{selectedCombo?.provider || '—'}</b><small>model</small><b>{selectedCombo?.model || '—'}</b>", "<small>{t('create_task_combo_runtime')}</small><b>{selectedCombo?.runtime || '—'}</b><small>{t('provider')}</small><b>{selectedCombo?.provider || '—'}</b><small>{t('model')}</small><b>{selectedCombo?.model || '—'}</b>");
console.log("sdlc/release/create_task.jsx ok");