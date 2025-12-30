import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const config: Config = {
  title: 'Multi-Agent System Scenarios',
  tagline: 'Real-world End-to-End Scenarios for MAS Design',
  favicon: 'img/favicon.ico',

  future: {
    v4: true,
  },

  url: 'https://mypalesong.github.io',
  baseUrl: '/mas-scenario/',

  organizationName: 'mypalesong',
  projectName: 'mas-scenario',

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'ko',
    locales: ['ko', 'en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl: 'https://github.com/mypalesong/mas-scenario/tree/guide/',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: 'img/mas-social-card.jpg',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'MAS Scenarios',
      logo: {
        alt: 'MAS Logo',
        src: 'img/logo.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'scenarioSidebar',
          position: 'left',
          label: 'Scenarios',
        },
        {
          href: 'https://github.com/mypalesong/mas-scenario',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {
              label: 'Scenarios',
              to: '/docs/intro',
            },
          ],
        },
        {
          title: 'Tech Stack',
          items: [
            {
              label: 'LangGraph',
              href: 'https://langchain-ai.github.io/langgraph/',
            },
            {
              label: 'FastAPI',
              href: 'https://fastapi.tiangolo.com/',
            },
            {
              label: 'Temporal',
              href: 'https://temporal.io/',
            },
          ],
        },
        {
          title: 'More',
          items: [
            {
              label: 'GitHub',
              href: 'https://github.com/mypalesong/mas-scenario',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} MAS Scenarios. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['python', 'typescript', 'yaml', 'json'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
