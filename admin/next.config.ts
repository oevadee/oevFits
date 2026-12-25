import type { NextConfig } from 'next';

const config: NextConfig = {
  // It ships TypeScript source.
  transpilePackages: ['oev-design-system'],
  // AGENTS.md at the root is ours.
  agentRules: false,
};

export default config;
