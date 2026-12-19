import fs from "node:fs";
function rep(file, old, next, expected = 1) {
  let src = fs.readFileSync(file, "utf8");
  const count = src.split(old).length - 1;
  if (count !== expected) throw new Error(file + ": expected " + expected + " occurrence(s), found " + count + " of " + JSON.stringify(old.slice(0, 90)));
  src = src.split(old).join(next);
  fs.writeFileSync(file, src, "utf8");
}
const R = "\r\n";
rep("src/project_builder.jsx", "<h4>How would you like to create your project?</h4>", "<h4>{t('project_builder_mode_question')}</h4>");
rep("src/project_builder.jsx", "<strong>AI-Assisted Creation</strong>", "<strong>{t('project_builder_ai_assisted')}</strong>");
rep("src/project_builder.jsx", "<p>Have a conversation with AI to design your project</p>", "<p>{t('project_builder_ai_assisted_hint')}</p>");
rep("src/project_builder.jsx", '<span className="mode-badge new">New</span>', '<span className="mode-badge new">{t(\'project_builder_badge_new\')}</span>');
rep("src/project_builder.jsx", "<strong>Quick Create</strong>", "<strong>{t('project_builder_quick_create')}</strong>");
rep("src/project_builder.jsx", "<p>Fill a simple form and create project immediately</p>", "<p>{t('project_builder_quick_create_hint')}</p>");
rep("src/project_builder.jsx", '<span className="mode-badge">Classic</span>', '<span className="mode-badge">{t(\'project_builder_badge_classic\')}</span>');
rep("src/project_builder.jsx", "<h4>Tell me about your project idea</h4>", "<h4>{t('project_builder_idea_heading')}</h4>");
rep("src/project_builder.jsx", 'placeholder="Describe your project in a few sentences..."', "placeholder={t('project_builder_idea_placeholder')}");
rep("src/project_builder.jsx", "                      Back" + R, "                      {t('back')}" + R);
rep("src/project_builder.jsx", "{busy ? 'Starting...' : 'Start Conversation'}", "{busy ? t('project_builder_starting') : t('project_builder_start_conversation')}");
rep("src/project_builder.jsx", "throw new Error('Failed to start conversation');", "throw new Error(t('project_builder_start_failed'));");
rep("src/project_builder.jsx", "throw new Error('Failed to create project');", "throw new Error(t('project_builder_create_failed'));");
rep("src/project_builder.jsx", '<button type="button" className="sdlc-btn sdlc-btn-primary" onClick={close}>Close</button>', '<button type="button" className="sdlc-btn sdlc-btn-primary" onClick={close}>{t(\'project_builder_close\')}</button>');
console.log("project_builder ok");