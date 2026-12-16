import test from 'node:test';
import assert from 'node:assert/strict';
import { gitlabRepositorySelection } from './gitlab.js';

test('selecting a GitLab project binds its instance, clone URL and default branch without retaining credentials', () => {
  const patch = gitlabRepositorySelection({ id: 71, path_with_namespace: 'team/DTNBackend',
    url: 'https://gitlab.example.test/team/DTNBackend.git', default_branch: 'develop' }, 'https://gitlab.example.test');
  assert.equal(patch.provider, 'gitlab');
  assert.equal(patch.mode, 'existing');
  assert.equal(patch.gitlab_project_id, 71);
  assert.equal(patch.default_branch, 'develop');
  assert.equal(patch.prepare_on_save, true);
  assert.equal(patch.install_on_prepare, true);
  assert.equal(patch.start_after_prepare, false);
  assert.equal(patch.github_token, '');
  assert.equal(patch.gitlab_url, 'https://gitlab.example.test');
});

test('report-only stages can prepare a documentation repository without running installation commands', () => {
  const patch = gitlabRepositorySelection({ id: 72, path_with_namespace: 'team/docs',
    url: 'https://gitlab.example.test/team/docs.git', default_branch: 'main' }, 'https://gitlab.example.test', { install: false });
  assert.equal(patch.prepare_on_save, true);
  assert.equal(patch.install_on_prepare, false);
  assert.equal(patch.start_after_prepare, false);
});
