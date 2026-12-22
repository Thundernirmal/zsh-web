// One navigation/section map shared by extraction and the custom documentation.
export const guideOverview = {
  slug: 'index', title: 'Guide', navigationTitle: 'Overview',
  description: 'How to install and use the configuration, and how its commands operate.',
};

export function guideUrl(slug) {
  return slug === 'index' ? '/docs/' : `/docs/${slug}/`;
}

export const guideTopics = [
  { slug: 'installation', title: 'Installation and requirements', description: 'Install the configuration and the tools that it uses.', sections: ['Setup and scope', 'Dependencies'] },
  { slug: 'shell-basics', title: 'Shell basics', description: 'The history, the completion and the aliases.', sections: ['Shell options and history', 'Completion', 'Aliases'] },
  { slug: 'finders', title: 'Navigation and pickers', description: 'Go to a directory, and use the fzf pickers.', sections: ['Zoxide and fzf'] },
  { slug: 'commands', title: 'Find and use commands', description: 'Find a command, and read what each command does.', sections: ['Command discovery', 'Function reference'] },
  { slug: 'packages', title: 'Packages', description: 'Search, upgrade and clean packages with upkg.', sections: ['Package manager: upkg'] },
  { slug: 'nix', title: 'Nix profiles', description: 'Change profiles, select packages and compare outputs with npkg.', sections: ['Nix profile manager: npkg'] },
  { slug: 'credentials', title: 'Credentials', description: 'Store credentials, and load them into a shell with cgm.', sections: ['Credential manager: cgm'] },
  { slug: 'themes', title: 'Themes and output', description: 'Select colors, glyphs and picker layouts.', sections: ['Terminal output modes'] },
  { slug: 'safety', title: 'Limits and safety', description: 'Read these limits before a command changes your shell.', sections: ['Gotchas and safety boundaries'] },
  { slug: 'maintenance', title: 'Maintenance and checks', description: 'Find the modules, and check your changes to the configuration.', sections: ['Module layout', 'Maintenance and verification'] },
];

export const guidePages = [guideOverview, ...guideTopics];

export function guideNavigationTitle(page) {
  return page.slug === guideOverview.slug ? guideOverview.navigationTitle : page.title;
}

export function validateGuideSlugs(slugs) {
  const registered = new Set(guidePages.map((page) => page.slug));
  const unknown = slugs.filter((slug) => !registered.has(slug));
  const present = new Set(slugs);
  const missing = guidePages.filter((page) => !present.has(page.slug)).map((page) => page.slug);
  const errors = [];
  if (unknown.length) errors.push(`Unknown guide topics: ${unknown.join(', ')}. Register them in src/lib/guide-topics.mjs.`);
  if (missing.length) errors.push(`Missing guide topics: ${missing.join(', ')}. Regenerate the guide with npm run sync.`);
  if (errors.length) throw new Error(errors.join(' '));
}
