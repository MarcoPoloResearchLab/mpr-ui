// @ts-check
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const yaml = require('js-yaml');

const repoRoot = join(__dirname, '..');
const packageJson = JSON.parse(
  readFileSync(join(repoRoot, 'package.json'), 'utf8'),
);
const packageLockJson = JSON.parse(
  readFileSync(join(repoRoot, 'package-lock.json'), 'utf8'),
);
const makefile = readFileSync(join(repoRoot, 'Makefile'), 'utf8');
const workflowDirectory = join(repoRoot, '.github', 'workflows');
const unitTestWorkflowFile = 'unit-tests.yml';
const unitTestCommand = 'make test';
const defaultBranch = 'master';
const forbiddenWorkflowCommand = /\bmake\s+(ci|deploy|release|publish)\b/;
const readme = readFileSync(join(repoRoot, 'README.md'), 'utf8');
const integrationGuide = readFileSync(
  join(repoRoot, 'docs', 'integration-guide.md'),
  'utf8',
);

test('MU-435: package.json defines combined Node and browser coverage scripts', () => {
  const coverageScript = packageJson.scripts && packageJson.scripts['test:coverage'];
  const nodeCoverageScript = packageJson.scripts && packageJson.scripts['test:coverage:node'];
  const browserCoverageScript = packageJson.scripts && packageJson.scripts['test:coverage:browser'];
  assert.equal(
    typeof coverageScript,
    'string',
    'Expected package.json to define test:coverage',
  );
  assert.equal(
    coverageScript,
    'npm run test:coverage:node && npm run test:coverage:browser',
    'Expected test:coverage to combine the Node and browser coverage runs',
  );
  assert.equal(
    typeof nodeCoverageScript,
    'string',
    'Expected package.json to define test:coverage:node',
  );
  assert.equal(
    typeof browserCoverageScript,
    'string',
    'Expected package.json to define test:coverage:browser',
  );
  assert.match(
    nodeCoverageScript,
    /\bc8\b/,
    'Expected test:coverage:node to use c8 so the coverage gate works on the GitHub Actions Node 20 runner',
  );
  assert.match(
    nodeCoverageScript,
    /--check-coverage/,
    'Expected test:coverage:node to enable coverage threshold enforcement',
  );
  assert.match(
    nodeCoverageScript,
    /--lines 100/,
    'Expected test:coverage:node to enforce 100% line coverage',
  );
  assert.match(
    nodeCoverageScript,
    /--functions 100/,
    'Expected test:coverage:node to enforce 100% function coverage',
  );
  assert.match(
    nodeCoverageScript,
    /--branches 100/,
    'Expected test:coverage:node to enforce 100% branch coverage',
  );
  assert.match(
    nodeCoverageScript,
    /--include=mpr-ui-config\.js/,
    'Expected test:coverage:node to include mpr-ui-config.js',
  );
  [
    'mpr-ui.js',
    'demo/demo.js',
    'demo/entity-workspace.js',
    'demo/status-panel.js',
    'demo/tauth-settings-modal.js',
  ].forEach((sourcePath) => {
    assert.doesNotMatch(
      nodeCoverageScript,
      new RegExp(`--test-coverage-include=${sourcePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
      `Expected test:coverage:node to avoid claiming Node coverage for ${sourcePath}`,
    );
  });
  assert.equal(
    browserCoverageScript,
    'node scripts/run-browser-coverage.js',
    'Expected test:coverage:browser to route through the browser coverage runner',
  );
});

test('MU-435: make ci runs the coverage gate before e2e', () => {
  assert.match(
    makefile,
    /^\.PHONY:\s+test test-unit test-coverage test-e2e lint format ci$/m,
    'Expected Makefile to declare the test-coverage target',
  );
  assert.match(
    makefile,
    /^test-coverage:\n\t.*npm run test:coverage$/m,
    'Expected Makefile test-coverage target to run npm run test:coverage',
  );
  assert.match(
    makefile,
    /^ci:\s+lint format test-coverage test-e2e test-pages$/m,
    'Expected make ci to enforce the coverage gate before e2e',
  );
});

test('GitHub Actions runs the unit suite with make test for every pull request', () => {
  assert.deepEqual(
    readdirSync(workflowDirectory),
    [unitTestWorkflowFile],
    `Expected ${unitTestWorkflowFile} to be the only GitHub Actions workflow`,
  );
  const workflow = yaml.load(
    readFileSync(join(workflowDirectory, unitTestWorkflowFile), 'utf8'),
  );
  assert.deepEqual(
    Object.keys(workflow.on).sort(),
    ['pull_request', 'push'],
    'Expected the unit-test workflow to run only for pull requests and pushes',
  );
  assert.equal(
    workflow.on.pull_request,
    null,
    'Expected the unit-test workflow to run for every pull request without filters',
  );
  assert.deepEqual(
    workflow.on.push,
    { branches: [defaultBranch] },
    `Expected the unit-test workflow to run for every push to ${defaultBranch}`,
  );
  assert.deepEqual(
    workflow.permissions,
    { contents: 'read' },
    'Expected the unit-test workflow to grant only read access to repository contents',
  );

  const jobs = Object.values(workflow.jobs);
  assert.equal(jobs.length, 1, 'Expected the unit-test workflow to declare one job');
  const [job] = jobs;
  ['permissions', 'if', 'continue-on-error'].forEach((key) => {
    assert.equal(job[key], undefined, `Expected the unit-test job to omit ${key}`);
  });
  const commands = job.steps.filter((step) => 'run' in step);
  const unitTestSteps = commands.filter((step) => step.run === unitTestCommand);
  assert.equal(unitTestSteps.length, 1, `Expected the unit-test job to run ${unitTestCommand} once`);
  assert.equal(
    commands[commands.length - 1],
    unitTestSteps[0],
    `Expected ${unitTestCommand} to be the last command of the unit-test job`,
  );
  ['if', 'continue-on-error'].forEach((key) => {
    assert.equal(unitTestSteps[0][key], undefined, `Expected the ${unitTestCommand} step to omit ${key}`);
  });
  commands.forEach((step) => {
    assert.doesNotMatch(
      step.run,
      forbiddenWorkflowCommand,
      'Expected the unit-test workflow to leave make ci, release, publish, and deploy to local and Gateway operations',
    );
  });
});

test('release metadata stays aligned and MPR Lab docs use the current CDN contract', () => {
  const packageVersion = packageJson.version;

  assert.match(
    packageVersion,
    /^\d+\.\d+\.\d+$/,
    'Expected package.json version to stay on plain semver so release tags can prepend v consistently',
  );
  assert.equal(
    packageLockJson.version,
    packageVersion,
    'Expected package-lock.json top-level version to match package.json',
  );
  assert.equal(
    packageLockJson.packages[''].version,
    packageVersion,
    'Expected package-lock.json root package version to match package.json',
  );
  [readme, integrationGuide].forEach((documentText, index) => {
    const documentLabel = index === 0 ? 'README.md' : 'docs/integration-guide.md';
    assert.match(
      documentText,
      /MarcoPoloResearchLab\/mpr-ui@latest\/mpr-ui\.css/,
      `Expected ${documentLabel} to use the current MPR Lab CDN stylesheet contract`,
    );
    assert.match(
      documentText,
      /MarcoPoloResearchLab\/mpr-ui@latest\/mpr-ui\.js/,
      `Expected ${documentLabel} to use the current MPR Lab CDN bundle contract`,
    );
  });
});
