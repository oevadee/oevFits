import type { NextConfig } from 'next';

const config: NextConfig = {
  // They ship TypeScript source.
  transpilePackages: ['oev-design-system', '@oevfits/core'],
  // AGENTS.md at the root is ours.
  agentRules: false,
};

export default config;
