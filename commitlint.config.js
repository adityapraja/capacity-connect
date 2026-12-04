export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'docs',
        'test',
        'refactor',
        'chore',
        'ci',
        'build',
        'style',
        'perf',
        'revert',
      ],
    ],
    'subject-case': [0],
  },
};
